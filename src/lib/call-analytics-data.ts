import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TEST_PROJECT, dateWindow, toRow, type AnalyticsCall, type Filters, type Row } from "./call-analytics";

export const MAX_ROWS = 5000;

/** Loads the filtered calls (the database's row-level security already limits partners to their own organisation). */
export async function loadRows(f: Filters, withCost: boolean): Promise<{ rows: Row[]; truncated: boolean; error?: string }> {
  // Row-level security shows the Super Admin no calls at all (by design, for privacy), so the platform owner's view reads with the server-side client. Only the Super Admin page passes withCost.
  const supabase = withCost ? createAdminClient() : await createClient();
  const w = dateWindow(f);
  let q = supabase.from("calls").select("id, org_id, project_id, campaign_id, lead_id, provider, status, connected, started_at, duration_seconds, outcome").gte("started_at", w.from).order("started_at", { ascending: false }).limit(MAX_ROWS);
  if (w.to) q = q.lte("started_at", w.to);
  if (f.org && withCost) q = q.eq("org_id", f.org);
  if (f.project && f.project !== TEST_PROJECT) q = q.eq("project_id", f.project);
  if (f.project === TEST_PROJECT) q = q.is("campaign_id", null);
  if (f.campaign) q = q.eq("campaign_id", f.campaign);
  if (f.answered === "yes") q = q.eq("connected", true);
  if (f.answered === "no") q = q.eq("connected", false);
  const { data, error } = await q;
  if (error) return { rows: [], truncated: false, error: error.message };
  let rows = ((data ?? []) as AnalyticsCall[]).map((c) => toRow(c, withCost));
  if (f.project && f.project !== TEST_PROJECT) rows = rows.filter((r) => !r.isTest);
  if (f.outcome) rows = rows.filter((r) => r.outcome === f.outcome);
  return { rows, truncated: (data ?? []).length >= MAX_ROWS };
}
