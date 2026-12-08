import type { SupabaseClient } from "@supabase/supabase-js";
import { validIndustry, type Industry } from "@/lib/product-industries";
import { toWorker } from "@/lib/training";

const ENQUIRY = ["residential", "commercial"] as const;
const TRAINING_COLS = "intro_line, tone_notes, dos, donts, pricing_reply, handover_line, meeting_options, hours_start, hours_end, cutoff_minutes, examples, agent, language";

export type PreparedCall =
  | { ok: false; error: string }
  | { ok: true; lead: { id: string; org_id: string; project_id: string; phone: string; status: string }; session: (callId: string) => Record<string, unknown> };

/**
 * Builds the context Riya is allowed to use for ONE lead: that lead's project, its APPROVED knowledge only, nothing from other projects.
 * Used by both the browser test call and the real dialer so the two can never disagree about what is safe to say.
 * `db` reads the lead and knowledge (RLS client for a person, admin client for the dialer); `admin` reads the training row.
 */
export async function prepareCallSession(db: SupabaseClient, admin: SupabaseClient, leadId: string, language: string): Promise<PreparedCall> {
  const { data: lead } = await db.from("leads").select("id, org_id, name, phone, status, project_id, enquiry_type, preferred_config, projects(name, category, developer)").eq("id", leadId).maybeSingle();
  if (!lead) return { ok: false, error: "Lead not found." };
  if (lead.status === "do_not_contact") return { ok: false, error: "This lead asked not to be contacted, so no call can be started." };
  const proj = Array.isArray(lead.projects) ? lead.projects[0] : lead.projects;

  // Only an approved version may be spoken from. No approved facts means Riya has nothing safe to say.
  const { data: kb } = await db.from("project_kb_versions").select("facts, faqs").eq("project_id", lead.project_id).eq("status", "approved").maybeSingle();
  if (!kb) return { ok: false, error: "This project has no approved knowledge base yet. Add and approve the project facts first." };

  const asText = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));
  const facts = Object.fromEntries(Object.entries((kb.facts ?? {}) as Record<string, unknown>).map(([k, v]) => [k, asText(v)]));
  const faqs = Array.isArray(kb.faqs) ? (kb.faqs as { q?: unknown; a?: unknown }[]).filter((f) => f.q && f.a).map((f) => ({ q: asText(f.q), a: asText(f.a) })) : [];

  // Never silently fall back to property sales for missing or legacy industry values.
  if (!proj?.name) return { ok: false, error: "This lead has no accessible product. Check its product assignment." };
  const category = String(proj.category ?? "").trim();
  const declared = category.startsWith("industry:") ? category.slice(9) : null;
  const hasGeneralKnowledge = !!facts.product_information?.trim();
  const hasPropertyKnowledge = ["configurations", "possession", "siteVisitAddress"].some((k) => !!facts[k]?.trim());
  let industry: Industry;
  if (declared !== null) {
    if (!validIndustry(declared)) return { ok: false, error: "This product has an invalid industry. Ask Super Admin to correct it." };
    industry = declared;
    if (industry === "real_estate" && hasGeneralKnowledge) return { ok: false, error: "The approved knowledge is for a general product but this project is marked real estate. Correct the industry before calling." };
    if (industry !== "real_estate" && !hasGeneralKnowledge) return { ok: false, error: "This product needs approved general product information before a call. Upload or approve the correct product knowledge." };
  } else if (hasGeneralKnowledge && !hasPropertyKnowledge) {
    industry = "other";
  } else if (!hasGeneralKnowledge && hasPropertyKnowledge && /^(residential|commercial|mixed use|mixed-use|real estate|real_estate|property)$/i.test(category)) {
    industry = "real_estate";
  } else {
    return { ok: false, error: "The industry or approved product knowledge is ambiguous. Ask Super Admin to confirm the product industry and approve the correct facts. No call was started." };
  }

  const { data: trainingRow } = await admin.from("agent_training").select(TRAINING_COLS).eq("org_id", lead.org_id).eq("project_id", lead.project_id).maybeSingle();
  const NEW_LANGS = ["mr-IN", "kn-IN", "gu-IN", "bn-IN"];
  // The project's configured language wins for the four newer languages; English/Hindi follow the caller's choice as before.
  const callLanguage = NEW_LANGS.includes(String(trainingRow?.language)) ? String(trainingRow?.language) : language;
  const session = (callId: string) => ({
    call_id: callId, org_id: lead.org_id, lead_id: lead.id, project_id: lead.project_id,
    customer_name: lead.name, company_name: proj.developer || proj.name || "the company", project_name: proj.name,
    language: callLanguage, agent: ["riya", "arjun", "meera"].includes(String(trainingRow?.agent)) ? trainingRow?.agent : "riya", kb_status: "approved",
    facts: industry === "real_estate" ? facts : Object.fromEntries(Object.entries(facts).filter(([k]) => k === "product_information" || k === "qualification_criteria")),
    faqs, industry, client_brand: proj.developer ?? null, training: toWorker(trainingRow),
    enquiry_type: industry === "real_estate" ? ENQUIRY.find((e) => e === lead.enquiry_type) ?? null : null,
    configuration: industry === "real_estate" ? lead.preferred_config ?? null : null,
  });
  return { ok: true, lead: { id: lead.id, org_id: lead.org_id, project_id: lead.project_id, phone: lead.phone, status: lead.status }, session };
}
