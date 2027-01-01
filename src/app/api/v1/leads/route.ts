import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/api-keys";
import { createAdminClient } from "@/lib/supabase/admin";
import { intakeLeads, ownsProject } from "@/lib/lead-intake";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });
const UNAUTH = () => json({ error: "Invalid or missing API key. Send 'Authorization: Bearer cw_live_…'." }, 401);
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
  if (!(await ownsProject(auth.orgId, body.project_id))) return json({ error: "That project is not assigned to your organisation." }, 403);

  const r = await intakeLeads(auth.orgId, body.project_id, leads);
  if (!r.ok) return json({ error: r.error, ...(r.inserted != null ? { inserted: r.inserted } : {}) }, r.status);
  return json({ inserted: r.inserted, rejected: r.rejected, rejected_count: r.rejectedCount, consent_unknown: r.consentUnknown, note: "Leads without consent=granted are saved but never called." });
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
