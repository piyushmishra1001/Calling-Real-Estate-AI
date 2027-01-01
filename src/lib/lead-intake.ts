import Papa from "papaparse";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseLeadCsv, MAX_IMPORT_ROWS } from "@/lib/csv-import";
import { emitWebhook } from "@/lib/webhooks";
import { industryOfCategory, profileFor } from "@/lib/industry-profiles";

const BASE_FIELDS = ["name", "phone", "email", "source", "consent"] as const;
/** Older real-estate names that integrations already send. */
const LEGACY: Record<string, string> = { type: "enquiry_type", configuration: "preferred_config", location: "preferred_location", timeline: "purchase_timeline" };

export async function ownsProject(orgId: string, projectId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return false;
  const { data } = await createAdminClient().from("project_assignments").select("project_id").eq("org_id", orgId).eq("project_id", projectId).maybeSingle();
  return !!data;
}

export type IntakeResult =
  | { ok: true; inserted: number; rejected: { index: number; reason: string }[]; rejectedCount: number; consentUnknown: number }
  | { ok: false; status: number; error: string; inserted?: number };

/** Add leads from any source (API, Meta lead ads). Same validation as the CSV importer: phone format, duplicates, opt-outs, consent. */
export async function intakeLeads(orgId: string, projectId: string, leads: Record<string, unknown>[]): Promise<IntakeResult> {
  if (leads.length > MAX_IMPORT_ROWS) return { ok: false, status: 400, error: `At most ${MAX_IMPORT_ROWS} leads per request.` };
  const admin = createAdminClient();
  const { data: proj } = await admin.from("projects").select("category").eq("id", projectId).maybeSingle();
  const industry = industryOfCategory(proj?.category);
  // Each industry has its own fields (loan_type, crop, program, ...), sent by their key or their older real-estate name.
  const fieldKeys = [...BASE_FIELDS, ...profileFor(industry).fields.map((f) => f.key)];
  const legacyFor = (key: string) => Object.entries(LEGACY).filter(([, to]) => to === key).map(([from]) => from);
  const csv = Papa.unparse({ fields: fieldKeys, data: leads.map((l) => fieldKeys.map((f) => { const v = l[f] ?? legacyFor(f).map((a) => l[a]).find((x) => x != null); return v == null ? "" : String(v); })) });
  const [{ data: existing }, { data: optOuts }] = await Promise.all([
    admin.from("leads").select("phone").eq("project_id", projectId).limit(50_000),
    admin.from("opt_outs").select("phone").eq("org_id", orgId).limit(50_000),
  ]);
  const result = parseLeadCsv(csv, { industry, existingPhones: new Set((existing ?? []).map((r) => r.phone)), optedOutPhones: new Set((optOuts ?? []).map((r) => r.phone)) });
  if (result.fatal) return { ok: false, status: 400, error: result.fatal };

  let inserted = 0;
  const rows = result.valid.map((r) => ({ ...r, org_id: orgId, project_id: projectId }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error, count } = await admin.from("leads").insert(rows.slice(i, i + 500), { count: "exact" });
    if (error) return { ok: false, status: 500, error: `Stopped after ${inserted} leads. Please retry the rest.`, inserted };
    inserted += count ?? 0;
  }
  if (inserted > 0) await emitWebhook(orgId, "lead.created", { project_id: projectId, count: inserted });
  return { ok: true, inserted, rejected: result.rejected.slice(0, 200).map((r) => ({ index: r.row - 2, reason: r.reason })), rejectedCount: result.rejected.length, consentUnknown: result.summary.consentUnknown };
}
