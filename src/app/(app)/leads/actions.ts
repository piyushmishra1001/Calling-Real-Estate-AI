"use server";

import { friendlyError } from "@/lib/friendly-error";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { signBody } from "@/lib/voice/worker-events";
import { validIndustry, isPropertyCategory, hasApprovedPropertyFacts, type Industry } from "@/lib/product-industries";
import { parseLeadCsv, type RejectedRow } from "@/lib/csv-import";
import { MANUAL_STATUSES } from "@/lib/lead-status";
import { parseLeadForm } from "@/lib/lead-input";
import { toWorker } from "@/lib/training";

export type ImportState =
  | undefined
  | { error: string }
  | { done: true; inserted: number; rejected: RejectedRow[]; optedOut: number; consentUnknown: number };

const CHUNK = 500;

export async function importLeads(_: ImportState, form: FormData): Promise<ImportState> {
  const s = await requireRole("partner_admin");
  const projectId = String(form.get("project_id") ?? "");
  const csv = String(form.get("csv") ?? "");
  const assignTo = String(form.get("assign_to") ?? "");
  if (!projectId) return { error: "Choose a project." };
  if (!csv.trim()) return { error: "Choose a CSV file." };

  const supabase = await createClient();
  // RLS already restricts this to projects assigned to the caller's organisation.
  const { data: project } = await supabase.from("projects").select("id, name").eq("id", projectId).maybeSingle();
  if (!project) return { error: "That project is not assigned to your organisation." };

  const [{ data: existing }, { data: optOuts }, { data: employees }] = await Promise.all([
    supabase.from("leads").select("phone").eq("project_id", projectId).limit(50_000),
    supabase.from("opt_outs").select("phone").limit(50_000),
    supabase.from("profiles").select("id").eq("role", "partner_employee").eq("is_active", true),
  ]);

  // Authoritative validation happens here, on the server, regardless of what the browser previewed.
  const result = parseLeadCsv(csv, {
    existingPhones: new Set((existing ?? []).map((r) => r.phone)),
    optedOutPhones: new Set((optOuts ?? []).map((r) => r.phone)),
  });
  if (result.fatal) return { error: result.fatal };
  if (result.valid.length === 0) return { done: true, inserted: 0, rejected: result.rejected, optedOut: 0, consentUnknown: 0 };

  const staff = (employees ?? []).map((e) => e.id);
  if (assignTo && assignTo !== "unassigned" && assignTo !== "distribute" && !staff.includes(assignTo)) {
    return { error: "That employee is not in your organisation." };
  }

  const rows = result.valid.map((r, i) => ({
    ...r,
    org_id: s.orgId!,
    project_id: projectId,
    assigned_to:
      assignTo === "distribute" && staff.length > 0 ? staff[i % staff.length] : assignTo && !["unassigned", "distribute"].includes(assignTo) ? assignTo : null,
  }));

  let inserted = 0;
  for (let i = 0; i < rows.length; i += CHUNK) {
    const { error, count } = await supabase.from("leads").insert(rows.slice(i, i + CHUNK), { count: "exact" });
    if (error) {
      return { error: `Import stopped after ${inserted} leads: ${friendlyError(error, "a problem saving")}` };
    }
    inserted += count ?? 0;
  }
  await audit(s, "leads.import", "project", projectId, { inserted, rejected: result.rejected.length });
  revalidatePath("/leads");
  return { done: true, inserted, rejected: result.rejected, optedOut: result.summary.optedOut, consentUnknown: result.summary.consentUnknown };
}

export async function updateLead(form: FormData) {
  const s = await requireRole("partner_admin", "partner_employee");
  const id = String(form.get("id"));
  const status = String(form.get("status") ?? "");
  const notes = String(form.get("notes") ?? "");
  const followUp = String(form.get("next_follow_up_at") ?? "");
  if (!(MANUAL_STATUSES as readonly string[]).includes(status)) return;

  const supabase = await createClient();
  const patch: Record<string, unknown> = { status, notes: notes || null, next_follow_up_at: followUp ? new Date(followUp).toISOString() : null };
  const { data, error } = await supabase.from("leads").update(patch).eq("id", id).select("id").maybeSingle();
  if (error || !data) return; // RLS: not your lead
  await supabase.from("lead_activities").insert({
    org_id: s.orgId!, lead_id: id, actor_id: s.userId, kind: "update", payload: { notes: notes || null, next_follow_up_at: patch.next_follow_up_at },
  });
  revalidatePath(`/leads/${id}`);
  revalidatePath("/leads");
}

export async function addNote(form: FormData) {
  const s = await requireRole("partner_admin", "partner_employee");
  const id = String(form.get("id"));
  const note = String(form.get("note") ?? "").trim();
  if (!note) return;
  const supabase = await createClient();
  const { data } = await supabase.from("leads").select("id").eq("id", id).maybeSingle();
  if (!data) return;
  await supabase.from("lead_activities").insert({ org_id: s.orgId!, lead_id: id, actor_id: s.userId, kind: "note", payload: { note } });
  await supabase.from("leads").update({ last_interaction_at: new Date().toISOString() }).eq("id", id);
  revalidatePath(`/leads/${id}`);
}

export async function assignLead(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id"));
  const to = String(form.get("assigned_to") ?? "");
  const supabase = await createClient();
  if (to) {
    const { data: emp } = await supabase.from("profiles").select("id").eq("id", to).eq("is_active", true).maybeSingle();
    if (!emp) return;
  }
  const { error } = await supabase.from("leads").update({ assigned_to: to || null }).eq("id", id);
  if (error) return;
  await supabase.from("lead_activities").insert({ org_id: s.orgId!, lead_id: id, actor_id: s.userId, kind: "assigned", payload: { assigned_to: to || null } });
  await audit(s, "lead.assign", "lead", id, { assigned_to: to || null });
  revalidatePath(`/leads/${id}`);
}

/** Records an opt-out: a database trigger then flips the lead to do-not-contact and denied consent. */
export async function recordOptOut(form: FormData) {
  const s = await requireRole("partner_admin", "partner_employee");
  const id = String(form.get("id"));
  const supabase = await createClient();
  const { data: lead } = await supabase.from("leads").select("phone").eq("id", id).maybeSingle();
  if (!lead) return;
  await supabase.from("opt_outs").upsert({ org_id: s.orgId!, phone: lead.phone, reason: "recorded by staff" }, { onConflict: "org_id,phone", ignoreDuplicates: true });
  await audit(s, "lead.opt_out", "lead", id);
  revalidatePath(`/leads/${id}`);
  revalidatePath("/leads");
}

export async function createCallback(form: FormData) {
  const s = await requireRole("partner_admin", "partner_employee");
  const id = String(form.get("id"));
  const due = String(form.get("due_at") ?? "");
  const notes = String(form.get("notes") ?? "");
  const supabase = await createClient();
  const { data: lead } = await supabase.from("leads").select("id, assigned_to").eq("id", id).maybeSingle();
  if (!lead) return;
  await supabase.from("callback_tasks").insert({
    org_id: s.orgId!, lead_id: id, assigned_to: lead.assigned_to ?? s.userId, due_at: due ? new Date(due).toISOString() : null, notes: notes || null,
  });
  revalidatePath(`/leads/${id}`);
  revalidatePath("/tasks");
}

export async function requestVisit(form: FormData) {
  const s = await requireRole("partner_admin", "partner_employee");
  const id = String(form.get("id"));
  const preferred = String(form.get("preferred_at") ?? "");
  const supabase = await createClient();
  const { data: lead } = await supabase.from("leads").select("id, project_id, status").eq("id", id).maybeSingle();
  if (!lead) return;
  const { error } = await supabase.from("site_visits").insert({
    org_id: s.orgId!, lead_id: id, project_id: lead.project_id, preferred_at: preferred ? new Date(preferred).toISOString() : null, status: "requested",
  });
  if (error) return;
  await supabase.from("leads").update({ status: "visit_requested" }).eq("id", id);
  revalidatePath(`/leads/${id}`);
  revalidatePath("/visits");
}

export type FormState = { error?: string; message?: string } | undefined;

/** Adds one lead by hand. Partner admins only (the database enforces the same rule). */
export async function createLead(_: FormState, form: FormData): Promise<FormState> {
  const s = await requireRole("partner_admin");
  const parsed = parseLeadForm((k) => String(form.get(k) ?? ""), { requirePhone: true });
  if (!parsed.ok) return { error: parsed.error };

  const projectId = String(form.get("project_id") ?? "");
  const assignTo = String(form.get("assigned_to") ?? "");
  if (!projectId) return { error: "Choose a project." };

  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id").eq("id", projectId).maybeSingle();
  if (!project) return { error: "That project is not assigned to your organisation." };

  let assignedTo: string | null = null;
  if (assignTo) {
    const { data: emp } = await supabase.from("profiles").select("id").eq("id", assignTo).eq("role", "partner_employee").eq("is_active", true).maybeSingle();
    if (!emp) return { error: "That employee is not in your organisation." };
    assignedTo = emp.id;
  }

  // A number that opted out stays blocked, even when someone adds it again by hand.
  const { data: optOut } = await supabase.from("opt_outs").select("phone").eq("phone", parsed.phone!).maybeSingle();

  const { data: lead, error } = await supabase
    .from("leads")
    .insert({
      ...parsed.fields,
      phone: parsed.phone!,
      org_id: s.orgId!,
      project_id: projectId,
      assigned_to: assignedTo,
      status: optOut ? "do_not_contact" : "new",
      consent_status: optOut ? "denied" : "unknown",
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { error: "This phone number is already a lead in that project." };
    return { error: "Could not add the lead. Please try again." };
  }
  await audit(s, "lead.create", "lead", lead.id);
  revalidatePath("/leads");
  redirect(`/leads/${lead.id}`);
}

/** Edits the facts about a lead that drive its score: budget, timeline, preferences. */
export async function updateLeadDetails(_: FormState, form: FormData): Promise<FormState> {
  const s = await requireRole("partner_admin", "partner_employee");
  const id = String(form.get("id") ?? "");
  const parsed = parseLeadForm((k) => String(form.get(k) ?? ""), { requirePhone: false });
  if (!parsed.ok) return { error: parsed.error };

  const supabase = await createClient();
  const { data, error } = await supabase.from("leads").update(parsed.fields).eq("id", id).select("id").maybeSingle();
  if (error || !data) return { error: "Could not save. This lead may no longer be assigned to you." };
  await supabase.from("lead_activities").insert({ org_id: s.orgId!, lead_id: id, actor_id: s.userId, kind: "details_updated", payload: {} });
  revalidatePath(`/leads/${id}`);
  revalidatePath("/leads");
  revalidatePath("/insights");
  return { message: "Details saved." };
}

/** Assigns many leads to one employee (or unassigns them) in a single step. */
export async function bulkAssign(form: FormData) {
  const s = await requireRole("partner_admin");
  const ids = form.getAll("ids").map(String).filter(Boolean).slice(0, 500);
  const to = String(form.get("assigned_to") ?? "");
  if (ids.length === 0) return;

  const supabase = await createClient();
  if (to) {
    const { data: emp } = await supabase.from("profiles").select("id").eq("id", to).eq("role", "partner_employee").eq("is_active", true).maybeSingle();
    if (!emp) return;
  }
  const { data: changed, error } = await supabase.from("leads").update({ assigned_to: to || null }).in("id", ids).select("id");
  if (error || !changed?.length) return;
  await supabase.from("lead_activities").insert(
    changed.map((l) => ({ org_id: s.orgId!, lead_id: l.id, actor_id: s.userId, kind: "assigned", payload: { assigned_to: to || null, bulk: true } })),
  );
  await audit(s, "lead.bulk_assign", "lead", null, { count: changed.length, assigned_to: to || null });
  revalidatePath("/leads");
}

/** Deletes a lead and its notes, tasks and visits. Partner Admin only (enforced by RLS too). Leads with call records are kept. */
export async function deleteLead(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id") ?? "");
  const supabase = await createClient();
  const { data: lead } = await supabase.from("leads").select("id, name").eq("id", id).maybeSingle();
  if (!lead) redirect("/leads");
  const { error } = await supabase.from("leads").delete().eq("id", id);
  if (error) {
    redirect(`/leads/${id}?error=${encodeURIComponent("This lead has call records, so it can't be deleted. Mark it Do not contact instead.")}`);
  }
  await audit(s, "lead.delete", "lead", id, { name: lead.name });
  revalidatePath("/leads");
  redirect("/leads");
}


const ENQUIRY = ["residential", "commercial"] as const;

/**
 * Starts a browser test call with Riya for one lead: no phone call is placed and nothing is dialled.
 * It uses the project's APPROVED knowledge base, records a call row, hands the context to the voice worker
 * (signed, single use), then opens the worker's call page. The worker reports the result back to /api/voice/events.
 */
export async function startTestCall(form: FormData) {
  const s = await requireRole("partner_admin", "partner_employee");
  const id = String(form.get("id") ?? "");
  const language = form.get("language") === "hi-IN" ? "hi-IN" : "en-IN";
  const back = (msg: string): never => redirect(`/leads/${id}?error=${encodeURIComponent(msg)}`);

  const base = (process.env.VOICE_WORKER_URL ?? "").replace(/\/$/, "");
  const secret = process.env.VOICE_WORKER_SECRET ?? "";
  if (!base || !secret) back("Test calls are not set up yet: the voice worker address or secret is missing.");

  const supabase = await createClient();
  const { data: lead } = await supabase.from("leads").select("id, org_id, name, status, project_id, enquiry_type, preferred_config, projects(name, category, developer)").eq("id", id).maybeSingle();
  if (!lead) redirect("/leads");
  if (lead.status === "do_not_contact") back("This lead asked not to be contacted, so no call can be started.");
  const proj = Array.isArray(lead.projects) ? lead.projects[0] : lead.projects;

  // RLS only returns approved versions to partners. No approved facts means Riya has nothing safe to say.
  const { data: kb } = await supabase.from("project_kb_versions").select("facts, faqs").eq("project_id", lead.project_id).eq("status", "approved").maybeSingle();
  if (!kb) back("This project has no approved knowledge base yet. Add and approve the project facts first.");

  const asText = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));
  const facts = Object.fromEntries(Object.entries((kb!.facts ?? {}) as Record<string, unknown>).map(([k, v]) => [k, asText(v)]));
  const faqs = Array.isArray(kb!.faqs) ? (kb!.faqs as { q?: unknown; a?: unknown }[]).filter((f) => f.q && f.a).map((f) => ({ q: asText(f.q), a: asText(f.a) })) : [];

  // Do not silently fall back to property sales for missing or legacy industry values.
  // Product information is an explicitly approved general-product knowledge field.
  if (!proj?.name) back("This lead has no accessible product. Check its product assignment.");
  const category = String(proj?.category ?? "").trim();
  const declared = category.startsWith("industry:") ? category.slice(9) : null;
  const hasGeneralKnowledge = !!facts.product_information?.trim();
  const hasPropertyKnowledge = ["configurations", "possession", "siteVisitAddress"].some(k => !!facts[k]?.trim());
  let industry: Industry;
  if (declared !== null) {
    if (!validIndustry(declared)) return back("This product has an invalid industry. Ask Super Admin to correct it.");
    industry = declared;
    if (industry === "real_estate" && hasGeneralKnowledge) return back("The approved knowledge is for a general product but this project is marked real estate. Correct the industry before calling.");
    if (industry === "real_estate" && !hasApprovedPropertyFacts(facts)) return back("This property has no usable approved property facts. Review its knowledge before calling.");
    if (industry !== "real_estate" && !hasGeneralKnowledge) return back("This product needs approved general product information before a call. Upload or approve the correct product knowledge.");
  } else if (hasGeneralKnowledge && !hasPropertyKnowledge) {
    // Older products may lack an industry marker, but have approved non-property knowledge.
    industry = "other";
  } else if (!hasGeneralKnowledge && hasApprovedPropertyFacts(facts) && isPropertyCategory(category)) {
    industry = "real_estate";
  } else {
    return back("This product needs a confirmed industry and matching approved knowledge. Ask Super Admin to open this exact product and confirm its industry. Your other projects are unaffected. No call was started.");
  }
  const admin = createAdminClient();
  const { data: trainingRow } = await admin.from("agent_training").select("intro_line, tone_notes, dos, donts, pricing_reply, handover_line, meeting_options, hours_start, hours_end, cutoff_minutes, examples").eq("org_id", lead.org_id).eq("project_id", lead.project_id).maybeSingle();
  const { data: call, error: callErr } = await admin.from("calls").insert({ org_id: lead.org_id, lead_id: lead.id, project_id: lead.project_id, provider: "browser_test", status: "initiated" }).select("id").single();
  if (callErr || !call) back("Could not record the call. Try again.");

  const session = {
    call_id: call!.id, org_id: lead.org_id, lead_id: lead.id, project_id: lead.project_id,
    customer_name: lead.name, company_name: proj?.developer || proj?.name || "the company", project_name: proj!.name,
    language, kb_status: "approved", facts: industry === "real_estate" ? facts : Object.fromEntries(Object.entries(facts).filter(([k]) => k === "product_information" || k === "qualification_criteria")), faqs,
    industry,
    client_brand: proj?.developer ?? null,
    training: toWorker(trainingRow),
    enquiry_type: industry === "real_estate" ? ENQUIRY.find((e) => e === lead.enquiry_type) ?? null : null, configuration: industry === "real_estate" ? lead.preferred_config ?? null : null,
  };
  const body = JSON.stringify(session);
  const ts = String(Math.floor(Date.now() / 1000));

  let token = "";
  let failure = "";
  try {
    const res = await fetch(`${base}/v1/calls`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-timestamp": ts, "x-signature": signBody(secret, ts, body) },
      body, cache: "no-store", signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) token = String(((await res.json()) as { token?: string }).token ?? "");
    else failure = `The voice worker refused the call (${res.status}).`;
  } catch {
    failure = "The voice worker did not respond. Check that it is running.";
  }
  if (!token) {
    await admin.from("calls").update({ status: "failed" }).eq("id", call!.id);
    back(failure || "The voice worker did not return a call.");
  }
  await audit(s, "call.test_started", "lead", lead.id, { call_id: call!.id, language, industry, project_id: lead.project_id });
  redirect(`${base}/test/call?token=${encodeURIComponent(token)}`);
}
