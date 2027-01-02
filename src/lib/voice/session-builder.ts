import type { SupabaseClient } from "@supabase/supabase-js";
import { captureFields, knownFields, profileFor } from "@/lib/industry-profiles";
import { resolveCallIndustry } from "@/lib/product-industries";
import { closerForWorker, toWorker, LANGS, DEFAULTS } from "@/lib/training";
import { openWindows } from "@/lib/availability";

const ENQUIRY = ["residential", "commercial"] as const;
const TRAINING_COLS = "intro_line, tone_notes, dos, donts, pricing_reply, handover_line, meeting_options, hours_start, hours_end, cutoff_minutes, examples, agent, language";

const agentFor = (v: unknown): string | null => (["riya", "arjun", "meera"].includes(String(v)) ? String(v) : null);

export type PreparedCall =
  | { ok: false; error: string }
  | { ok: true; lead: { id: string; org_id: string; project_id: string; phone: string; status: string }; session: (callId: string) => Record<string, unknown> };

/**
 * Builds the context Riya is allowed to use for ONE lead: that lead's project, its APPROVED knowledge only, nothing from other projects.
 * Used by both the browser test call and the real dialer so the two can never disagree about what is safe to say.
 * `db` reads the lead and knowledge (RLS client for a person, admin client for the dialer); `admin` reads the training row.
 */
export async function prepareCallSession(db: SupabaseClient, admin: SupabaseClient, leadId: string, language: string, override: { agent?: string; customerName?: string } = {}): Promise<PreparedCall> {
  const { data: lead } = await db.from("leads").select("id, org_id, name, phone, status, project_id, enquiry_type, preferred_config, preferred_location, budget, purchase_timeline, details, projects(name, category, developer)").eq("id", leadId).maybeSingle();
  if (!lead) return { ok: false, error: "Lead not found." };
  if (lead.status === "do_not_contact") return { ok: false, error: "This lead asked not to be contacted, so no call can be started." };
  const proj = Array.isArray(lead.projects) ? lead.projects[0] : lead.projects;

  // Only an approved version may be spoken from. No approved facts means Riya has nothing safe to say.
  const { data: kb } = await db.from("project_kb_versions").select("facts, faqs").eq("project_id", lead.project_id).eq("status", "approved").maybeSingle();
  if (!kb) return { ok: false, error: "This project has no approved knowledge base yet. Add and approve the project facts first." };

  const asText = (v: unknown): string => (typeof v === "string" ? v : JSON.stringify(v) ?? "");
  const facts = Object.fromEntries(Object.entries((kb.facts ?? {}) as Record<string, unknown>).map(([k, v]) => [k, asText(v)]));
  const faqs = Array.isArray(kb.faqs) ? (kb.faqs as { q?: unknown; a?: unknown }[]).filter((f) => f.q && f.a).map((f) => ({ q: asText(f.q), a: asText(f.a) })) : [];

  // Resolve against this lead's project and published knowledge only; never a client-wide default.
  if (!proj?.name) return { ok: false, error: "This lead has no accessible product. Check its product assignment." };
  const resolution = resolveCallIndustry(proj.category, (kb.facts ?? {}) as Record<string, unknown>, kb.faqs);
  if (!resolution.ok) return resolution;
  const industry = resolution.industry;

  // The closer settings are read on their own: before migration 0038 that read fails, and the call simply goes ahead as a validator.
  const [{ data: trainingRow }, { data: closerRow }] = await Promise.all([
    admin.from("agent_training").select(TRAINING_COLS).eq("org_id", lead.org_id).eq("project_id", lead.project_id).maybeSingle(),
    admin.from("agent_training").select("agent_role, closer_plans").eq("org_id", lead.org_id).eq("project_id", lead.project_id).maybeSingle(),
  ]);
  // Explicit practice selection wins; project-default uses the saved training language.
  const callLanguage = LANGS.some(([code]) => code === language) ? language :
    LANGS.some(([code]) => code === trainingRow?.language) ? String(trainingRow?.language) : "en-IN";
  // Real open times: the team's hours minus visits already requested or confirmed for this project.
  const nowMs = Date.now();
  const { data: booked } = await admin.from("site_visits").select("preferred_at, scheduled_at").eq("org_id", lead.org_id).eq("project_id", lead.project_id)
    .in("status", ["requested", "pending_confirmation", "confirmed", "rescheduled"]).gte("preferred_at", new Date(nowMs - 3600000).toISOString()).limit(500);
  const busy = (booked ?? []).flatMap((v) => [v.scheduled_at ?? v.preferred_at].filter(Boolean) as string[]);
  const open_windows = openWindows(nowMs, busy, Number(trainingRow?.hours_start ?? DEFAULTS.hours_start), Number(trainingRow?.hours_end ?? DEFAULTS.hours_end));
  const profile = profileFor(industry);
  const extra = industry === "real_estate" ? {} : { capture_fields: captureFields(profile), known_fields: knownFields(profile, lead), appointment_noun: profile.appointment?.name ?? null };
  const session = (callId: string) => ({
    ...extra, open_windows, ...closerForWorker(closerRow),
    call_id: callId, org_id: lead.org_id, lead_id: lead.id, project_id: lead.project_id,
    customer_name: override.customerName || lead.name, company_name: proj.developer || proj.name || "the company", project_name: proj.name,
    language: callLanguage, agent: agentFor(override.agent) ?? agentFor(trainingRow?.agent) ?? "riya", kb_status: "approved",
    facts: industry === "real_estate" ? facts : Object.fromEntries(Object.entries(facts).filter(([k]) => k === "product_information" || k === "qualification_criteria")),
    faqs, industry, client_brand: proj.developer ?? null, training: toWorker(trainingRow),
    enquiry_type: industry === "real_estate" ? ENQUIRY.find((e) => e === lead.enquiry_type) ?? null : null,
    configuration: industry === "real_estate" ? lead.preferred_config ?? null : null,
  });
  return { ok: true, lead: { id: lead.id, org_id: lead.org_id, project_id: lead.project_id, phone: lead.phone, status: lead.status }, session };
}
