import { normalizePhone } from "./phone";
import { parseFieldValue, profileFor, splitValues, type Column } from "./industry-profiles";
import type { Industry } from "./product-industries";

export type LeadFields = {
  name: string;
  email: string | null;
  source: string | null;
} & Partial<Record<Column, string | number | null>>;

export type LeadFormResult = { ok: true; phone: string | null; fields: LeadFields; details: Record<string, string | number | null> } | { ok: false; error: string };

type Getter = (key: string) => string;

const clean = (v: string, max: number) => {
  const t = v.trim().slice(0, max);
  return t === "" ? null : t;
};

/**
 * Validates the add-lead and edit-lead forms for the lead's industry. The server is the authority; the browser only helps.
 * Real estate always returns all five generic columns (a blank box clears them); other industries return only their own fields.
 */
export function parseLeadForm(get: Getter, opts: { requirePhone: boolean; industry?: Industry }): LeadFormResult {
  const name = clean(get("name"), 120);
  if (!name) return { ok: false, error: "Enter the lead's name." };

  let phone: string | null = null;
  if (opts.requirePhone) {
    phone = normalizePhone(get("phone"));
    if (!phone) return { ok: false, error: "Enter a valid phone number, for example 98765 43210." };
  }

  const email = clean(get("email"), 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Enter a valid email address, or leave it blank." };

  const profile = profileFor(opts.industry ?? "real_estate");
  const values: Record<string, string | number | null> = {};
  for (const f of profile.fields) {
    const r = parseFieldValue(f, get(f.key));
    if (!r.ok) return { ok: false, error: r.error };
    values[f.key] = r.value;
  }
  const { columns, details } = splitValues(profile, values);

  return { ok: true, phone, fields: { name, email, source: clean(get("source"), 80), ...columns }, details };
}

/** Escapes one CSV cell, and neutralises spreadsheet formulas (a cell starting with = + - @ would run in Excel). */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\r\n") + "\r\n";
}
