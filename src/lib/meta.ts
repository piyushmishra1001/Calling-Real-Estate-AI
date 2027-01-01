import { createAdminClient } from "@/lib/supabase/admin";
import { decryptJson } from "@/lib/telephony/crypto";
import { intakeLeads } from "@/lib/lead-intake";

export const GRAPH = "https://graph.facebook.com/v27.0";
export const META_SCOPES = ["pages_show_list", "pages_manage_metadata", "pages_read_engagement", "pages_manage_ads", "leads_retrieval"];

export function metaConfigured() {
  return !!(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

export async function graph<T = Record<string, unknown>>(path: string, opts: { token?: string; method?: "GET" | "POST"; params?: Record<string, string> } = {}): Promise<T> {
  const url = new URL(`${GRAPH}/${path}`);
  for (const [k, v] of Object.entries(opts.params ?? {})) url.searchParams.set(k, v);
  const res = await fetch(url, { method: opts.method ?? "GET", headers: opts.token ? { authorization: `Bearer ${opts.token}` } : undefined, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
  if (!res.ok) throw new Error(body.error?.message ?? `Meta returned ${res.status}`);
  return body as T;
}

type FieldData = { name: string; values?: string[] }[];

/** Turn a Meta lead's answers into our lead fields. Unknown questions are passed by name so industry-specific fields can match. */
export function mapMetaLead(field_data: FieldData): Record<string, unknown> {
  const f: Record<string, string> = {};
  for (const d of field_data) f[d.name.toLowerCase()] = (d.values?.[0] ?? "").trim();
  const name = f.full_name || [f.first_name, f.last_name].filter(Boolean).join(" ") || f.name || "";
  const phone = (f.phone_number || f.phone || "").replace(/^p:/i, "").replace(/\s+/g, "");
  return { ...f, name, phone, email: f.email ?? "", source: "meta_lead_ad", consent: "granted" };
}

/** Fetch one lead from Meta and save it to the client's project. Safe to call twice: only events still 'received' are processed. */
export async function processLeadEvent(leadgenId: string) {
  const admin = createAdminClient();
  const { data: ev } = await admin.from("meta_lead_events").select("id, page_id, form_id, status").eq("leadgen_id", leadgenId).maybeSingle();
  if (!ev || ev.status !== "received") return;
  const done = (status: "imported" | "skipped" | "failed", note: string) => admin.from("meta_lead_events").update({ status, note }).eq("id", ev.id);
  const { data: conn } = await admin.from("meta_connections").select("id, org_id, project_id, active, token_enc").eq("page_id", ev.page_id ?? "").maybeSingle();
  if (!conn || !conn.active || !conn.project_id) return void (await done("skipped", "Page is not connected to a project."));
  try {
    const token = decryptJson<{ token: string }>(conn.token_enc).token;
    const lead = await graph<{ field_data?: FieldData }>(leadgenId, { token, params: { fields: "field_data,created_time" } });
    const r = await intakeLeads(conn.org_id, conn.project_id, [mapMetaLead(lead.field_data ?? [])]);
    if (!r.ok) throw new Error(r.error);
    if (r.inserted === 0) return void (await done("skipped", r.rejected[0]?.reason ?? "Lead was not added."));
    await admin.from("meta_connections").update({ last_lead_at: new Date().toISOString(), last_error: null }).eq("id", conn.id);
    await done("imported", "Added to CRM.");
  } catch (e) {
    const msg = e instanceof Error ? e.message.slice(0, 300) : "Unknown error";
    await admin.from("meta_connections").update({ last_error: msg }).eq("id", conn.id);
    await done("failed", msg);
  }
}
