import { NextResponse } from "next/server";
import Papa from "papaparse";
import { authenticateApiKey } from "@/lib/api-keys";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseLeadCsv, MAX_IMPORT_ROWS } from "@/lib/csv-import";
import { emitWebhook } from "@/lib/webhooks";
import { industryOfCategory, profileFor } from "@/lib/industry-profiles";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
const UNAUTH = () => json({ error: "Invalid or missing API key. Send 'Authorization: Bearer cw_live_…'." }, 401);
const BASE_FIELDS = ["name", "phone", "email", "source", "consent"] as const;
/** Older real-estate names that integrations already send. */
const LEGACY: Record<string, string> = { type: "enquiry_type", configuration: "preferred_config", location: "preferred_location", timeline: "purchase_timeline" };

async function ownsProject(orgId: string, projectId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return false;
  const { data } = await createAdminClient().from("project_assignments").select("project_id").eq("org_id", orgId).eq("project_id", projectId).maybeSingle();
  return !!data;
}

/** Add leads from any CRM. Uses the same validation as the CSV importer: phone format, duplicates, opt-outs, consent. */
export async function POST(req: Request) {
  const auth = await authenticateApiKey(req);
  if (!auth) return UNAUTH();
  let body: { project_id?: string; leads?: Record<string, unknown>[] } & Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Body must be JSON." }, 400); }
  // One flat lead is accepted too (Zapier, Make, Pabbly and Meta lead-form exports send it that way), with Meta's field names.
  const flat = !Array.isArray(body.leads) && (body.phone || body.phone_number) ? [body as Record<string, unknown>] : [];
  const leads: Record<string, unknown>[] = (Array.isArray(body.leads) ? body.leads : flat).map((l) => ({ ...l, name: l.name ?? l.full_name, phone: l.phone ?? l.phone_number, source: l.source ?? "api" }));
  if (!body.project_id || leads.length === 0) return json({ error: "Send { project_id, leads: [{ name, phone, … }] }." }, 400);
  if (leads.length > MAX_IMPORT_ROWS) return json({ error: `At most ${MAX_IMPORT_ROWS} leads per request.` }, 400);
  if (!(await ownsProject(auth.orgId, body.project_id))) return json({ error: "That project is not assigned to your organisation." }, 403);

  const admin = createAdminClient();
  const { data: proj } = await admin.from("projects").select("category").eq("id", body.project_id).maybeSingle();
  const industry = industryOfCategory(proj?.category);
  // Each industry has its own fields (loan_type, crop, program, ...), sent by their key or their older real-estate name.
  const fieldKeys = [...BASE_FIELDS, ...profileFor(industry).fields.map((f) => f.key)];
  const legacyFor = (key: string) => Object.entries(LEGACY).filter(([, to]) => to === key).map(([from]) => from);
  const csv = Papa.unparse({ fields: fieldKeys, data: leads.map((l) => fieldKeys.map((f) => { const v = l[f] ?? legacyFor(f).map((a) => l[a]).find((x) => x != null); return v == null ? "" : String(v); })) });
  const [{ data: existing }, { data: optOuts }] = await Promise.all([
    admin.from("leads").select("phone").eq("project_id", body.project_id).limit(50_000),
    admin.from("opt_outs").select("phone").eq("org_id", auth.orgId).limit(50_000),
  ]);
  const result = parseLeadCsv(csv, { industry, existingPhones: new Set((existing ?? []).map((r) => r.phone)), optedOutPhones: new Set((optOuts ?? []).map((r) => r.phone)) });
  if (result.fatal) return json({ error: result.fatal }, 400);

  let inserted = 0;
  const rows = result.valid.map((r) => ({ ...r, org_id: auth.orgId, project_id: body.project_id! }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error, count } = await admin.from("leads").insert(rows.slice(i, i + 500), { count: "exact" });
    if (error) return json({ error: `Stopped after ${inserted} leads. Please retry the rest.`, inserted }, 500);
    inserted += count ?? 0;
  }
  if (inserted > 0) await emitWebhook(auth.orgId, "lead.created", { project_id: body.project_id, count: inserted });
  return json({ inserted, rejected: result.rejected.slice(0, 200).map((r) => ({ index: r.row - 2, reason: r.reason })), rejected_count: result.rejected.length, consent_unknown: result.summary.consentUnknown, note: "Leads without consent=granted are saved but never called." });
}

export async function GET(req: Request) {
  const auth = await authenticateApiKey(req);
  if (!auth) return UNAUTH();
  const url = new URL(req.url);
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 50));
  const projectId = url.searchParams.get("project_id");
  let q = createAdminClient().from("leads").select("id, name, phone, email, status, source, project_id, consent_status, created_at").eq("org_id", auth.orgId).order("created_at", { ascending: false }).limit(limit);
  if (projectId) q = q.eq("project_id", projectId);
  const { data, error } = await q;
  if (error) return json({ error: "Could not load leads." }, 500);
  return json({ leads: data });
}
