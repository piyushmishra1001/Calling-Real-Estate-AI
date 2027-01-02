import Papa from "papaparse";
import { createAdminClient } from "@/lib/supabase/admin";
import { intakeLeads } from "@/lib/lead-intake";
import { rowToLead } from "@/lib/sheet-parse";

export type SheetSyncResult = { ok: boolean; imported: number; error?: string };

/** Reads the sheet and adds the rows it has not seen before (it remembers how many rows it has done). Duplicates and do-not-call numbers are skipped by the shared intake. */
export async function syncSheet(id: string): Promise<SheetSyncResult> {
  const admin = createAdminClient();
  const { data: s } = await admin.from("sheet_imports").select("id, org_id, project_id, csv_url, kind, rows_done, active").eq("id", id).maybeSingle();
  if (!s || !s.active) return { ok: false, imported: 0, error: "Not active" };
  const fail = async (error: string): Promise<SheetSyncResult> => { await admin.from("sheet_imports").update({ last_error: error, last_synced_at: new Date().toISOString() }).eq("id", s.id); return { ok: false, imported: 0, error }; };
  let text: string;
  try {
    const res = await fetch(s.csv_url, { signal: AbortSignal.timeout(20_000), redirect: "follow", headers: { accept: "text/csv" } });
    if (!res.ok) return fail("Could not open the sheet. Share it as \"Anyone with the link can view\".");
    text = await res.text();
  } catch { return fail("Could not reach Google Sheets. Will retry."); }
  if (/^\s*<(!doctype|html)/i.test(text)) return fail("The sheet is private. Share it as \"Anyone with the link can view\".");
  const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
  const rows = parsed.data;
  // If rows were deleted, start again from the top; duplicates are skipped anyway.
  const from = s.rows_done <= rows.length ? s.rows_done : 0;
  const fresh = rows.slice(from, from + 1000);
  let imported = 0;
  if (fresh.length) {
    const r = await intakeLeads(s.org_id, s.project_id, fresh.map((x) => rowToLead(x, s.kind as "meta" | "other")).filter((l) => l.phone));
    if (!r.ok) return fail(r.error);
    imported = r.inserted;
  }
  await admin.from("sheet_imports").update({ rows_done: from + fresh.length, last_synced_at: new Date().toISOString(), last_imported: imported, last_error: null }).eq("id", s.id);
  return { ok: true, imported };
}

/** Called by the one-minute tick: syncs each active sheet at most every 5 minutes. */
export async function syncDueSheets(): Promise<{ sheets: number; imported: number }> {
  const admin = createAdminClient();
  const cutoff = new Date(Date.now() - 5 * 60_000).toISOString();
  const { data } = await admin.from("sheet_imports").select("id").eq("active", true).or(`last_synced_at.is.null,last_synced_at.lt.${cutoff}`).limit(20);
  let imported = 0;
  for (const s of data ?? []) imported += (await syncSheet(s.id)).imported;
  return { sheets: data?.length ?? 0, imported };
}
