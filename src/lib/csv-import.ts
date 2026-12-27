import Papa from "papaparse";
import { normalizePhone } from "./phone";
import { parseFieldValue, parseMoney, profileFor, type Column } from "./industry-profiles";
import type { Industry } from "./product-industries";

export const MAX_IMPORT_ROWS = 5000;

export type ImportRow = {
  name: string;
  phone: string;
  email: string | null;
  source: string | null;
  enquiry_type: string | null;
  preferred_config: string | null;
  preferred_location: string | null;
  budget: number | null;
  purchase_timeline: string | null;
  /** The industry's other fields (loan type, crop, programme, ...). */
  details: Record<string, string | number>;
  consent_status: "granted" | "denied" | "unknown";
  /** 'do_not_contact' when the number is already on the organisation's opt-out list. */
  status: "new" | "do_not_contact";
};

export type RejectedRow = { row: number; reason: string; raw: Record<string, string> };

export type ImportResult = {
  fatal: string | null;
  valid: ImportRow[];
  rejected: RejectedRow[];
  summary: { total: number; valid: number; rejected: number; optedOut: number; consentUnknown: number };
};

const BASE_ALIASES: Record<string, string[]> = {
  name: ["name", "customername", "fullname", "leadname", "client", "clientname", "businessname", "business", "company", "companyname", "organisation", "organization", "firm", "shopname", "contactname", "person"],
  phone: ["phone", "mobile", "mobilenumber", "phonenumber", "contact", "contactnumber", "whatsapp", "cell", "telephone", "tel", "phoneno", "mobileno", "mobilephone", "primaryphone", "whatsappnumber"],
  email: ["email", "emailid", "emailaddress"],
  source: ["source", "leadsource", "enquirysource"],
  consent: ["consent", "consentstatus", "optin", "permission"],
};

const squash = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

function aliasesFor(industry: Industry): Record<string, string[]> {
  const out: Record<string, string[]> = { ...BASE_ALIASES };
  for (const f of profileFor(industry).fields) out[f.key] = [f.key.replace(/[^a-z0-9]/g, ""), f.label.toLowerCase().replace(/[^a-z0-9]/g, ""), ...(f.aliases ?? [])];
  return out;
}

export function mapHeaders(headers: string[], industry: Industry = "real_estate"): Record<string, string> {
  const ALIASES = aliasesFor(industry);
  const map: Record<string, string> = {};
  for (const h of headers) {
    const key = squash(h);
    for (const [field, names] of Object.entries(ALIASES)) {
      if (names.includes(key) && !(field in map)) map[field] = h;
    }
  }
  // Fallback for headers we have not listed: any header that contains "name", or a phone-like word.
  const used = new Set(Object.values(map));
  if (!map.name) { const h = headers.find((x) => !used.has(x) && /name/.test(squash(x)) && !/(file|user)name/.test(squash(x))); if (h) map.name = h; }
  if (!map.phone) { const h = headers.find((x) => !used.has(x) && /(phone|mobile|whatsapp|contactno|tel)/.test(squash(x))); if (h) map.phone = h; }
  return map;
}

export function parseBudget(raw: string | undefined): number | null {
  return parseMoney(raw ?? null);
}

function parseEnquiryType(raw: string | undefined): string | null {
  if (!raw) return null;
  const s = raw.toLowerCase();
  if (/(resi|home|flat|apartment|villa|bhk|house)/.test(s)) return "residential";
  if (/(comm|office|shop|retail|showroom|warehouse)/.test(s)) return "commercial";
  return null;
}

function parseConsent(raw: string | undefined): ImportRow["consent_status"] {
  if (!raw) return "unknown";
  const s = raw.trim().toLowerCase();
  if (["yes", "y", "true", "1", "granted", "opted in", "opt-in", "optin"].includes(s)) return "granted";
  if (["no", "n", "false", "0", "denied", "opted out", "opt-out", "dnd"].includes(s)) return "denied";
  return "unknown";
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Validates an uploaded lead CSV. Nothing is inserted here: the caller decides what to do with
 * the valid rows. Every rejected row carries its row number and a human-readable reason.
 */
export function parseLeadCsv(
  text: string,
  opts: { existingPhones?: Set<string>; optedOutPhones?: Set<string>; industry?: Industry } = {},
): ImportResult {
  const industry = opts.industry ?? "real_estate";
  const profile = profileFor(industry);
  const existing = opts.existingPhones ?? new Set<string>();
  const optedOut = opts.optedOutPhones ?? new Set<string>();
  const empty = (fatal: string): ImportResult => ({
    fatal,
    valid: [],
    rejected: [],
    summary: { total: 0, valid: 0, rejected: 0, optedOut: 0, consentUnknown: 0 },
  });

  const parsed = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  });

  const headers = parsed.meta.fields ?? [];
  const cols = mapHeaders(headers, industry);
  if (!cols.name || !cols.phone) {
    return empty(
      `Could not find ${!cols.name ? "a name" : "a phone"} column. Pick which column holds the name and which holds the phone number.`,
    );
  }
  if (parsed.data.length === 0) return empty("The file has no data rows.");
  if (parsed.data.length > MAX_IMPORT_ROWS) {
    return empty(`The file has ${parsed.data.length} rows. The limit is ${MAX_IMPORT_ROWS} per import; please split it.`);
  }

  const valid: ImportRow[] = [];
  const rejected: RejectedRow[] = [];
  const seen = new Map<string, number>();
  let optedOutCount = 0;
  let consentUnknown = 0;

  parsed.data.forEach((raw, i) => {
    const rowNo = i + 2; // header is row 1
    const get = (field: string) => (cols[field] ? (raw[cols[field]] ?? "").trim() : "");
    const reject = (reason: string) => rejected.push({ row: rowNo, reason, raw });

    const name = get("name");
    if (!name) return reject("Missing name");
    const phone = normalizePhone(get("phone"));
    if (!phone) return reject(`Invalid phone number "${get("phone")}"`);
    const email = get("email");
    if (email && !EMAIL.test(email)) return reject(`Invalid email "${email}"`);
    const firstSeen = seen.get(phone);
    if (firstSeen) return reject(`Duplicate of row ${firstSeen} in this file`);
    if (existing.has(phone)) return reject("Lead with this phone already exists for this project");
    seen.set(phone, rowNo);

    const isOptedOut = optedOut.has(phone);
    if (isOptedOut) optedOutCount++;
    const consent = isOptedOut ? "denied" : parseConsent(get("consent"));
    if (consent === "unknown") consentUnknown++;

    const columns: Record<Column, string | number | null> = { enquiry_type: null, preferred_config: null, preferred_location: null, budget: null, purchase_timeline: null };
    const details: Record<string, string | number> = {};
    for (const f of profile.fields) {
      const rawValue = get(f.key);
      if (!rawValue) continue;
      // Real estate keeps its old forgiving reading of "flat", "office" and so on.
      const parsedValue = f.key === "enquiry_type" ? { ok: true as const, value: parseEnquiryType(rawValue) } : parseFieldValue(f, rawValue);
      if (!parsedValue.ok || parsedValue.value === null) continue; // an unreadable optional value is dropped, the lead is still imported
      if (f.column) columns[f.column] = parsedValue.value;
      else details[f.key] = parsedValue.value;
    }
    valid.push({
      name,
      phone,
      email: email || null,
      source: get("source") || null,
      enquiry_type: columns.enquiry_type as string | null,
      preferred_config: columns.preferred_config as string | null,
      preferred_location: columns.preferred_location as string | null,
      budget: columns.budget as number | null,
      purchase_timeline: columns.purchase_timeline as string | null,
      details,
      consent_status: consent,
      status: isOptedOut ? "do_not_contact" : "new",
    });
  });

  return {
    fatal: null,
    valid,
    rejected,
    summary: {
      total: parsed.data.length,
      valid: valid.length,
      rejected: rejected.length,
      optedOut: optedOutCount,
      consentUnknown,
    },
  };
}

/** The fields a person can match to a column of their own file, with the header the importer expects for each. */
export function matchFields(industry: Industry = "real_estate"): { field: string; header: string; label: string; required?: boolean }[] {
  return [
    { field: "name", header: "Name", label: "Name", required: true },
    { field: "phone", header: "Phone", label: "Phone number", required: true },
    { field: "email", header: "Email", label: "Email" },
    { field: "consent", header: "Consent", label: "Consent (yes / no)" },
    { field: "source", header: "Source", label: "Source" },
    ...profileFor(industry).fields.map((f) => ({ field: f.key, header: f.label, label: f.label })),
  ];
}
export const MATCH_FIELDS = matchFields("real_estate");

/** The column names in a file, and our best guess at which one is which. */
export function detectColumns(text: string, industry: Industry = "real_estate"): { headers: string[]; map: Record<string, string> } {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: "greedy", preview: 1, transformHeader: (h) => h.trim() });
  const headers = (parsed.meta.fields ?? []).filter(Boolean);
  return { headers, map: mapHeaders(headers, industry) };
}

/** Rewrites a file so each matched column carries the header the importer expects. Unmatched columns are dropped. */
export function remapCsv(text: string, map: Record<string, string>, industry: Industry = "real_estate"): string {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), { header: true, skipEmptyLines: "greedy", transformHeader: (h) => h.trim() });
  const used = matchFields(industry).filter((f) => map[f.field]);
  // The importer reads each column by its field key, so headers are the keys, not the labels.
  return Papa.unparse({ fields: used.map((f) => f.field), data: parsed.data.map((r) => used.map((f) => r[map[f.field]] ?? "")) });
}
