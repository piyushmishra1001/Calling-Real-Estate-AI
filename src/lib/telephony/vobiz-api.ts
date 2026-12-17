import { createAdminClient } from "@/lib/supabase/admin";
import { decryptJson } from "./crypto";
import type { VobizCreds } from "./provider";

/**
 * Reads Vobiz's own records (account details and call detail records) with the login saved on the Phone lines page, so costs are not guessed.
 * Credentials are decrypted here on the server and sent only to api.vobiz.ai. They are never returned, logged or stored anywhere else.
 */
const BASE = "https://api.vobiz.ai/api/v1/Account";
const COSTY = /cost|charge|price|amount|rate|bill|balance|credit|currency|duration/i;

async function get(c: VobizCreds, path: string): Promise<{ status: number; json: unknown }> {
  try {
    const res = await fetch(`${BASE}/${encodeURIComponent(c.authId)}${path}`, { headers: { "X-Auth-ID": c.authId, "X-Auth-Token": c.authToken, accept: "application/json" }, signal: AbortSignal.timeout(20_000), cache: "no-store" });
    return { status: res.status, json: await res.json().catch(() => null) };
  } catch {
    return { status: 0, json: null };
  }
}

/** Flat key -> short value for fields that look like money, time or balance (and nothing else), for display and debugging. */
export function costFields(o: unknown, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  if (!o || typeof o !== "object") return out;
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) Object.assign(out, costFields(v, key));
    else if ((typeof v === "number" || typeof v === "string") && COSTY.test(k) && !/token|secret|password|key/i.test(k)) out[key] = String(v).slice(0, 60);
  }
  return out;
}

const allStrings = (o: unknown, acc: Set<string> = new Set()): Set<string> => {
  if (typeof o === "string") acc.add(o);
  else if (o && typeof o === "object") for (const v of Object.values(o as object)) allStrings(v, acc);
  return acc;
};

export type VobizSyncReport = { orgs: number; accountStatus?: number; account?: Record<string, string>; cdrStatus?: number; cdrCount?: number; cdrKeys?: string[]; sample?: Record<string, string>; matched: number; note?: string };

/** Pulls recent call records from Vobiz and attaches each one to our call row (outcome.vobiz_cdr), matched by Vobiz's call id. */
export async function syncVobiz(limit = 100): Promise<VobizSyncReport> {
  const admin = createAdminClient();
  const { data: lines } = await admin.from("org_telephony").select("org_id, credentials_enc").eq("provider", "vobiz").not("credentials_enc", "is", null);
  const report: VobizSyncReport = { orgs: lines?.length ?? 0, matched: 0 };
  for (const l of lines ?? []) {
    let creds: VobizCreds;
    try { creds = decryptJson<VobizCreds>(String(l.credentials_enc)); } catch { report.note = "Could not decrypt a saved Vobiz login."; continue; }
    const acct = await get(creds, "/");
    report.accountStatus = acct.status;
    report.account = costFields(acct.json);
    const cdr = await get(creds, `/cdr/recent?limit=${limit}`);
    report.cdrStatus = cdr.status;
    const list = (() => {
      const j = cdr.json as Record<string, unknown> | unknown[] | null;
      if (Array.isArray(j)) return j as Record<string, unknown>[];
      for (const k of ["data", "cdrs", "results", "items", "records"]) { const v = (j as Record<string, unknown> | null)?.[k]; if (Array.isArray(v)) return v as Record<string, unknown>[]; }
      return [] as Record<string, unknown>[];
    })();
    report.cdrCount = list.length;
    if (list[0]) { report.cdrKeys = Object.keys(list[0]); report.sample = costFields(list[0]); }
    const { data: calls } = await admin.from("calls").select("id, provider_call_id, outcome").eq("org_id", l.org_id).eq("provider", "vobiz").not("provider_call_id", "is", null).order("started_at", { ascending: false }).limit(300);
    const byProviderId = new Map((calls ?? []).map((c) => [String(c.provider_call_id), c]));
    for (const rec of list) {
      const hit = [...allStrings(rec)].map((s) => byProviderId.get(s)).find(Boolean);
      if (!hit) continue;
      await admin.from("calls").update({ outcome: { ...((hit.outcome as object) ?? {}), vobiz_cdr: rec } }).eq("id", hit.id);
      report.matched++;
    }
  }
  return report;
}
