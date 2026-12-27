"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { inviteUser } from "@/lib/invite";
import { PLAN_PRESETS } from "@/lib/plans";
import { validIndustry, propertyCategory, hasApprovedPropertyFacts, hasApprovedFaqs, hasKnowledgeValue } from "@/lib/product-industries";
import { friendlyError } from "@/lib/friendly-error";
import { encryptJson } from "@/lib/telephony/crypto";
import { placeLeadCall, providerFromRow } from "@/lib/dialer";
import { MAX_TOPUP_PAISE, paiseToInr, rupeesToPaise } from "@/lib/wallet";

export type AdminState = { error?: string; message?: string; callId?: string } | undefined;

export async function createPartner(_: AdminState, form: FormData): Promise<AdminState> {
  const s = await requireRole("super_admin");
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("admin_email") ?? "").trim();
  const plan = String(form.get("plan") ?? "crm");
  if (!name) return { error: "Enter the partner's name." };
  if (!email) return { error: "Enter the Partner Admin's email." };
  const preset = PLAN_PRESETS[plan];
  if (!preset) return { error: "Unknown plan." };

  const supabase = await createClient();
  const { data: org, error } = await supabase.from("organizations").insert({ name }).select("id").single();
  if (error || !org) return { error: friendlyError(error, "Could not create the partner.") };
  await supabase.from("org_entitlements").update({ plan, included_minutes: preset.minutes, seats: preset.seats, monthly_minute_limit: preset.minutes, daily_call_limit: preset.dailyCalls }).eq("org_id", org.id);

  // Optional one-form onboarding: price per minute and opening credit (both can be set later under Client wallets).
  const price = rupeesToPaise(String(form.get("price_per_min") ?? "")) ;
  const credit = rupeesToPaise(String(form.get("opening_credit") ?? ""));
  const admin = createAdminClient();
  const notes: string[] = [];
  if (price && price > 0 && price <= 100000) {
    const { error: pe } = await admin.rpc("wallet_set_price", { p_org: org.id, p_price_paise: price, p_low_paise: price * 20 });
    if (pe) notes.push("The price per minute could not be saved: set it under Client wallets."); 
    else if (credit && credit > 0 && credit <= MAX_TOPUP_PAISE) {
      const { error: ce } = await admin.rpc("wallet_credit", { p_org: org.id, p_amount_paise: credit, p_kind: "topup", p_note: "Opening credit", p_by: s.userId });
      if (ce) notes.push("The opening credit could not be added: record it under Client wallets.");
    }
  } else if (credit) notes.push("Opening credit was not added because no price per minute was given. Set both under Client wallets.");

  const r = await inviteUser({ orgId: org.id, email, role: "partner_admin", invitedBy: s.userId, shareLinkIfEmailFails: true });
  await audit(s, "partner.create", "organization", org.id, { name, plan, invited: r.ok, price_paise: price ?? null, credit_paise: credit ?? null });
  revalidatePath("/admin/partners");
  if (!r.ok) return { error: `${name} was created, but the invitation did not go out. ${r.error}` };
  const extra = notes.length ? " " + notes.join(" ") : "";
  if (r.link) return { message: `${name} created. The email could not be sent, so send ${email} this invitation link yourself (it works once): ${r.link}${extra}` };
  return { message: `${name} created and ${email} invited as Partner Admin.${extra}` };
}

export async function reinvitePartnerAdmin(_: AdminState, form: FormData): Promise<AdminState> {
  const s = await requireRole("super_admin");
  const orgId = String(form.get("org_id"));
  const r = await inviteUser({ orgId, email: String(form.get("email") ?? ""), role: "partner_admin", invitedBy: s.userId, shareLinkIfEmailFails: true });
  if (!r.ok) return { error: r.error };
  await audit(s, "partner.invite_admin", "organization", orgId, { emailed: !r.link });
  revalidatePath("/admin/partners");
  if (r.link) return { message: `The email could not be sent, so send them this invitation link yourself (it works once): ${r.link}` };
  return { message: "Invitation sent." };
}

export async function setPartnerStatus(form: FormData) {
  const s = await requireRole("super_admin");
  const id = String(form.get("id"));
  const status = String(form.get("status"));
  if (!["active", "suspended", "deactivated"].includes(status)) return;
  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update({ status }).eq("id", id);
  if (error) return;
  if (status !== "active") {
    // Stop anything running for a partner that is no longer active.
    const admin = createAdminClient();
    await admin.from("campaigns").update({ status: "stopped", stopped_by: s.userId }).eq("org_id", id).in("status", ["running", "paused", "draft"]);
  }
  await audit(s, `partner.${status}`, "organization", id);
  revalidatePath("/admin/partners");
}

export async function updateEntitlements(_: AdminState, form: FormData): Promise<AdminState> {
  const s = await requireRole("super_admin");
  const orgId = String(form.get("org_id"));
  const n = (k: string) => Math.max(0, Math.floor(Number(form.get(k)) || 0));
  const patch = { plan: String(form.get("plan") ?? "crm"), included_minutes: n("monthly_minute_limit"), monthly_minute_limit: n("monthly_minute_limit"), daily_call_limit: n("daily_call_limit"), seats: Math.max(1, n("seats")), updated_at: new Date().toISOString() };
  const supabase = await createClient();
  const { error } = await supabase.from("org_entitlements").update(patch).eq("org_id", orgId);
  if (error) return { error: friendlyError(error, "Could not save the limits.") };
  await audit(s, "entitlements.update", "organization", orgId, patch);
  revalidatePath("/admin/partners");
  return { message: "Saved." };
}

export async function setKillSwitch(form: FormData) {
  const s = await requireRole("super_admin");
  const on = String(form.get("on")) === "true";
  const supabase = await createClient();
  const { error } = await supabase.from("platform_settings").update({ calling_kill_switch: on, updated_by: s.userId, updated_at: new Date().toISOString() }).eq("id", 1);
  if (error) return;
  await audit(s, on ? "kill_switch.on" : "kill_switch.off", "platform", "1");
  revalidatePath("/", "layout");
}

export async function stopAnyCampaign(form: FormData) {
  const s = await requireRole("super_admin");
  const id = String(form.get("id"));
  const supabase = await createClient();
  const { error } = await supabase.from("campaigns").update({ status: "stopped" }).eq("id", id); // stopped_by is set by a database trigger
  if (error) return;
  // Releasing queued leads touches partner data, which the super admin cannot do directly: use the service role, narrowly.
  const admin = createAdminClient();
  const { data: queued } = await admin.from("campaign_leads").select("lead_id").eq("campaign_id", id).eq("state", "queued");
  const ids = (queued ?? []).map((q) => q.lead_id);
  if (ids.length) await admin.from("leads").update({ status: "new" }).in("id", ids).eq("status", "queued");
  await admin.from("campaign_leads").update({ state: "cancelled" }).eq("campaign_id", id).eq("state", "queued");
  await audit(s, "campaign.stop_by_admin", "campaign", id);
  revalidatePath("/admin/calling");
}

// ---------------------------------------------------------------- projects and knowledge base
const list = (v: FormDataEntryValue | null) => String(v ?? "").split(",").map((x) => x.trim()).filter(Boolean);

export async function createProject(_: AdminState, form: FormData): Promise<AdminState> {
  const s = await requireRole("super_admin");
  const name = String(form.get("name") ?? "").trim();
  if (!name) return { error: "Enter a product, service or project name." };
  const industry = String(form.get("industry") ?? "");
  if (!validIndustry(industry)) return { error: "Choose a valid industry." };
  if (industry !== "real_estate" && !String(form.get("developer") ?? "").trim()) return { error: "Enter the client or brand name." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").insert({
    name, developer: String(form.get("developer") ?? "") || null, location: String(form.get("location") ?? "") || null,
    category: industry === "real_estate" ? propertyCategory(form.get("category")) : `industry:${industry}`, configurations: industry === "real_estate" ? list(form.get("configurations")) : [],
    possession: industry === "real_estate" ? String(form.get("possession") ?? "") || null : null, site_visit_address: industry === "real_estate" ? String(form.get("site_visit_address") ?? "") || null : null, created_by: s.userId,
  }).select("id").single();
  if (error || !data) return { error: friendlyError(error, "Could not create the project.") };
  await audit(s, "project.create", "project", data.id, { name, industry });
  redirect(`/admin/projects/${data.id}`);
}

export async function setAssignment(form: FormData) {
  const s = await requireRole("super_admin");
  const projectId = String(form.get("project_id"));
  const orgId = String(form.get("org_id"));
  const assign = String(form.get("assign")) === "true";
  const supabase = await createClient();
  const { error } = assign
    ? await supabase.from("project_assignments").upsert({ project_id: projectId, org_id: orgId }, { onConflict: "project_id,org_id", ignoreDuplicates: true })
    : await supabase.from("project_assignments").delete().eq("project_id", projectId).eq("org_id", orgId);
  if (error) return;
  await audit(s, assign ? "project.assign" : "project.unassign", "project", projectId, { orgId });
  revalidatePath(`/admin/projects/${projectId}`);
}

const FACT_FIELDS = ["qualification_criteria", "product_information", "location", "configurations", "pricing", "paymentPlans", "possession", "amenities", "connectivity", "siteVisitAddress"] as const;

/** Creates a new DRAFT knowledge-base version from what a person typed in. Nothing is auto-approved. */
export async function createKbDraft(_: AdminState, form: FormData): Promise<AdminState> {
  const s = await requireRole("super_admin");
  const projectId = String(form.get("project_id"));
  const facts: Record<string, string> = {};
  for (const f of FACT_FIELDS) {
    const v = String(form.get(f) ?? "").trim();
    if (v) facts[f] = v;
  }
  if (Object.keys(facts).length === 0) return { error: "Enter at least one verified fact." };
  const faqs = String(form.get("faqs") ?? "").split("\n").map((l) => l.split("|")).filter((p) => p.length >= 2 && p[0].trim() && p.slice(1).join("|").trim()).map((p) => ({ q: p[0].trim(), a: p.slice(1).join("|").trim() }));

  const supabase = await createClient();
  const { data: last } = await supabase.from("project_kb_versions").select("version").eq("project_id", projectId).order("version", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from("project_kb_versions").insert({
    project_id: projectId, version: (last?.version ?? 0) + 1, facts, faqs, status: "draft", source_document: String(form.get("source") ?? "") || "entered manually",
  }).select("id").single();
  if (error || !data) return { error: friendlyError(error, "Could not save.") };
  await audit(s, "kb.draft", "project_kb_versions", data.id, { projectId });
  revalidatePath(`/admin/projects/${projectId}`);
  return { message: "Draft saved. Submit it for review when the facts are checked against the source." };
}

/** One step for the Super Admin: save the facts, submit them and approve them. The database function still records who approved and when. */
export async function saveAndApproveKb(_: AdminState, form: FormData): Promise<AdminState> {
  const s = await requireRole("super_admin");
  const projectId = String(form.get("project_id"));
  const facts: Record<string, string> = {};
  for (const f of FACT_FIELDS) {
    const v = String(form.get(f) ?? "").trim();
    if (v) facts[f] = v;
  }
  if (Object.keys(facts).length === 0) return { error: "Enter at least one verified fact." };
  const faqs = String(form.get("faqs") ?? "").split("\n").map((l) => l.split("|")).filter((p) => p.length >= 2 && p[0].trim() && p.slice(1).join("|").trim()).map((p) => ({ q: p[0].trim(), a: p.slice(1).join("|").trim() }));

  const supabase = await createClient();
  const { data: last } = await supabase.from("project_kb_versions").select("version").eq("project_id", projectId).order("version", { ascending: false }).limit(1).maybeSingle();
  const { data, error } = await supabase.from("project_kb_versions").insert({
    project_id: projectId, version: (last?.version ?? 0) + 1, facts, faqs, status: "pending_review", source_document: String(form.get("source") ?? "") || "entered manually",
  }).select("id").single();
  if (error || !data) return { error: friendlyError(error, "Could not save.") };
  await audit(s, "kb.draft", "project_kb_versions", data.id, { projectId });
  const { error: approveErr } = await supabase.rpc("approve_kb_version", { p_id: data.id });
  revalidatePath(`/admin/projects/${projectId}`);
  revalidatePath("/admin/projects");
  revalidatePath("/approvals");
  if (approveErr) return { error: `Saved, but approval failed: ${approveErr.message}. You can approve it from the version list.` };
  return { message: "Saved and approved. Riya can now use these facts for this project." };
}

export async function submitKbForReview(form: FormData) {
  const s = await requireRole("super_admin");
  const id = String(form.get("id"));
  const supabase = await createClient();
  const { error } = await supabase.from("project_kb_versions").update({ status: "pending_review" }).eq("id", id).eq("status", "draft");
  if (error) return;
  await audit(s, "kb.submit", "project_kb_versions", id);
  revalidatePath("/admin/projects/[id]", "page");
}

export async function decideKb(form: FormData) {
  await requireRole("super_admin");
  const id = String(form.get("id"));
  const decision = String(form.get("decision"));
  const supabase = await createClient();
  // The database function records the reviewer, supersedes the old version and writes the audit row atomically.
  await supabase.rpc(decision === "approve" ? "approve_kb_version" : "reject_kb_version", { p_id: id });
  revalidatePath("/admin/projects/[id]", "page");
}

const PARTNER_TABLES = ["calls", "campaign_leads", "site_visits", "callback_tasks", "lead_activities", "leads", "opt_outs", "campaigns", "invitations"] as const;

/** Permanently deletes a partner: its data, its login accounts and the organisation. Super Admin only; the UI asks to confirm. */
export async function deletePartner(form: FormData) {
  const s = await requireRole("super_admin");
  const id = String(form.get("id") ?? "");
  const supabase = await createClient();
  const { data: org } = await supabase.from("organizations").select("id, name").eq("id", id).maybeSingle();
  if (!org) { revalidatePath("/admin/partners"); return; }

  const admin = createAdminClient();
  let userIds: string[] = [];
  let failure: string | null = null;

  // Preferred: one database function. Fallback: the same deletes, in order, so it works before migration 0006 is run.
  const rpc = await admin.rpc("delete_partner_data", { p_org: org.id });
  if (!rpc.error) {
    userIds = (rpc.data as { user_ids?: string[] } | null)?.user_ids ?? [];
  } else {
    const { data: members } = await admin.from("profiles").select("id").eq("org_id", org.id);
    userIds = (members ?? []).map((m) => m.id);
    for (const t of PARTNER_TABLES) {
      const { error } = await admin.from(t).delete().eq("org_id", org.id);
      if (error) { failure = `${t}: ${error.message}`; break; }
    }
    if (!failure) {
      const r1 = await admin.from("profiles").delete().eq("org_id", org.id);
      const r2 = r1.error ? r1 : await admin.from("organizations").delete().eq("id", org.id);
      if (r2.error) failure = r2.error.message;
    }
  }
  if (failure) redirect(`/admin/partners?error=${encodeURIComponent("Could not delete this partner: " + failure)}`);

  // Remove the login accounts too, so the same emails can be invited again.
  for (const uid of userIds) await admin.auth.admin.deleteUser(uid);
  await audit(s, "partner.delete", "organization", org.id, { name: org.name, users_removed: userIds.length });
  revalidatePath("/admin/partners");
  redirect("/admin/partners");
}

// Only the platform owner decides who gets white label and whether "Powered by" is hidden.
export async function setWhiteLabel(form: FormData) {
  const s = await requireRole("super_admin");
  const id = String(form.get("id"));
  const enabled = form.get("enabled") === "on";
  const hide = enabled && form.get("hide") === "on";
  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update({ white_label_enabled: enabled, hide_powered_by: hide }).eq("id", id);
  if (error) return;
  await audit(s, "partner.white_label", "organization", id, { enabled, hide });
  revalidatePath("/admin/partners");
}


/** Correct a misclassified product before any knowledge or campaigns are attached. */
export async function updateProjectIndustry(_: AdminState, form: FormData): Promise<AdminState> {
  const s=await requireRole("super_admin");
  const id=String(form.get("project_id")??"");
  const industry=String(form.get("industry")??"");
  if (!validIndustry(industry)) return {error:"Select the correct industry."};
  const supabase=await createClient();
  const {data:project,error}=await supabase.from("projects").select("id,category,developer").eq("id",id).maybeSingle();
  if(error||!project)return {error:"Product not found."};
  if(industry!=="real_estate"&&!project.developer?.trim())return {error:"This product needs a client or brand name before its industry can change."};
  // An admin may confirm an older property in place; never convert an active generic product.
  if (industry === "real_estate" && !String(project.category ?? "").startsWith("industry:") && form.get("confirm_legacy_property") === "on") {
    const { data: kb, error: kbError } = await supabase.from("project_kb_versions").select("facts,faqs").eq("project_id", id).eq("status", "approved").maybeSingle();
    if (kbError || !kb || hasKnowledgeValue(kb.facts?.product_information) || !(hasApprovedPropertyFacts(kb.facts ?? {}) || hasApprovedFaqs(kb.faqs))) {
      return { error: "Confirming real estate requires published property facts or FAQs and no general-product information. Review the live knowledge first." };
    }
    const category = "industry:real_estate";
    let query = supabase.from("projects").update({ category }).eq("id", id);
    query = project.category === null ? query.is("category", null) : query.eq("category", project.category);
    const { data: updated, error: ue } = await query.select("id").maybeSingle();
    if (ue || !updated) return { error: "Could not confirm the classification. Reload the project and try again." };
    await audit(s, "project.industry_update", "project", id, { from: project.category, to: category, confirmation: "legacy_property" });
    revalidatePath("/admin/projects"); revalidatePath("/projects"); revalidatePath(`/projects/${id}/brochure`); revalidatePath(`/admin/projects/${id}`);
    return { message: "Real estate confirmed. Existing leads, campaigns and published knowledge were preserved. Start a fresh test call." };
  }
  const [{count:versions,error:ve},{count:campaigns,error:ce},{count:leads,error:le}]=await Promise.all([
    supabase.from("project_kb_versions").select("id",{count:"exact",head:true}).eq("project_id",id),
    supabase.from("campaigns").select("id",{count:"exact",head:true}).eq("project_id",id),
    supabase.from("leads").select("id",{count:"exact",head:true}).eq("project_id",id),
  ]);
  if(ve||ce||le)return {error:"Unable to verify that this product can be safely reclassified."};
  if(versions||campaigns||leads)return {error:"This product already has knowledge, leads or campaigns. Create a new product in the correct industry to avoid changing existing call behaviour."};
  const category=industry==="real_estate"?propertyCategory(project.category):`industry:${industry}`;
  const {error:ue}=await supabase.from("projects").update({category}).eq("id",id);
  if(ue)return {error:"Could not update the industry."};
  await audit(s,"project.industry_update","project",id,{from:project.category,to:category});
  revalidatePath("/admin/projects");revalidatePath("/projects");revalidatePath(`/projects/${id}/brochure`);revalidatePath(`/admin/projects/${id}`);
  return {message:"Industry updated. The correct document reader is now selected."};
}

/** Sets a client's price per minute (turns wallet enforcement on) and an optional low-balance warning level. */
export async function setWalletPrice(_: AdminState, form: FormData): Promise<AdminState> {
  const s = await requireRole("super_admin");
  const orgId = String(form.get("org_id"));
  const price = rupeesToPaise(String(form.get("price") ?? ""));
  const low = rupeesToPaise(String(form.get("low") ?? "0")) ?? 0;
  if (!price || price <= 0 || price > 100000) return { error: "Enter a price per minute in rupees, for example 2.75." };
  const admin = createAdminClient();
  const { error } = await admin.rpc("wallet_set_price", { p_org: orgId, p_price_paise: price, p_low_paise: low });
  if (error) return { error: friendlyError(error, "Could not save the price.") };
  await audit(s, "wallet.set_price", "organization", orgId, { price_paise: price, low_paise: low });
  revalidatePath("/admin/wallets");
  return { message: "Price saved. Calls now need a balance." };
}

/** Records a payment the client made (UPI/bank/etc.). Money only enters the wallet through this, by the platform owner. */
export async function topUpWallet(_: AdminState, form: FormData): Promise<AdminState> {
  const s = await requireRole("super_admin");
  const orgId = String(form.get("org_id"));
  const paise = rupeesToPaise(String(form.get("amount") ?? ""));
  const ref = String(form.get("reference") ?? "").trim().slice(0, 120);
  if (!paise || paise <= 0) return { error: "Enter the amount received in rupees." };
  if (paise > MAX_TOPUP_PAISE) return { error: "That amount looks too large. Check for a typo." };
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("wallet_credit", { p_org: orgId, p_amount_paise: paise, p_kind: "topup", p_note: ref || "top-up", p_by: s.userId });
  if (error) return { error: friendlyError(error, "Could not add the money.") };
  await audit(s, "wallet.topup", "organization", orgId, { amount_paise: paise, reference: ref || null });
  revalidatePath("/admin/wallets");
  return { message: `Added. New balance ${paiseToInr(data as number)}.` };
}

/** Saves a client's phone-line account. Credentials are encrypted here and can never be read back by any browser. */
export async function saveTelephony(_: AdminState, form: FormData): Promise<AdminState> {
  const s = await requireRole("super_admin");
  const orgId = String(form.get("org_id"));
  const f = (k: string) => String(form.get(k) ?? "").trim();
  const rawCaller = f("caller_id").replace(/[\s-]/g, "");
  if (!/^\+?[0-9]{8,15}$/.test(rawCaller)) return { error: "Enter the caller number (the KYC-verified number or ExoPhone) with digits only." };
  // Carriers want +91XXXXXXXXXX: "08064264631", "8064264631" and "918064264631" all become +918064264631 (Vobiz rejected the "0" form as +8064264631).
  const callerId = (() => {
    const d = rawCaller.replace(/\D/g, "");
    if (rawCaller.startsWith("+")) return rawCaller;
    if (d.length === 10) return `+91${d}`;
    if (d.length === 11 && d.startsWith("0")) return `+91${d.slice(1)}`;
    if (d.length === 12 && d.startsWith("91")) return `+${d}`;
    return rawCaller;
  })();
  const kyc = ["pending", "verified", "rejected"].includes(f("kyc_status")) ? f("kyc_status") : "pending";
  const mode = f("mode") === "byot" ? "byot" : "platform";
  const provider = f("provider") === "vobiz" ? "vobiz" : f("provider") === "plivo" ? "plivo" : "exotel";
  const row: Record<string, unknown> = { org_id: orgId, provider, mode, caller_id: callerId, kyc_status: kyc, updated_at: new Date().toISOString() };
  // Credentials are optional on later edits: leave them blank to keep what is saved. Entered here only, stored encrypted, never shown again.
  if ((provider === "vobiz" || provider === "plivo") && !f("vobiz_token") && (f("vobiz_auth_id") || f("worker_url"))) {
    return { error: "The Auth ID and worker address are saved together with the Auth token. Enter all three, or leave all three blank to keep what is saved. Nothing was changed." };
  }
  try {
    if ((provider === "vobiz" || provider === "plivo") && f("vobiz_token")) {
      if (!f("vobiz_auth_id") || !f("worker_url")) return { error: "To change the carrier credentials fill the Auth ID, Auth token and the voice worker address together." };
      try { new URL(f("worker_url")); } catch { return { error: "The voice worker address must be a full URL, like https://worker.example.com." }; }
      row.credentials_enc = encryptJson({ authId: f("vobiz_auth_id"), authToken: f("vobiz_token"), workerUrl: f("worker_url") });
    } else if (provider === "exotel" && f("api_token")) {
      if (!f("account_sid") || !f("api_key") || !f("flow_url")) return { error: "To change credentials fill account SID, API key, API token and the voice flow URL together." };
      row.credentials_enc = encryptJson({ accountSid: f("account_sid"), apiKey: f("api_key"), apiToken: f("api_token"), subdomain: f("subdomain") || undefined, flowUrl: f("flow_url") });
    }
  } catch {
    return { error: "The server has no encryption key yet (TELEPHONY_ENC_KEY). Nothing was saved." };
  }
  const admin = createAdminClient();
  const [{ data: active }, { data: saved }] = await Promise.all([
    admin.from("org_telephony").select("provider, credentials_enc").eq("org_id", orgId).maybeSingle(),
    admin.from("org_carrier_logins").select("caller_id, credentials_enc").eq("org_id", orgId).eq("provider", provider).maybeSingle(),
  ]);
  const newLogin = !!row.credentials_enc;
  if (!row.credentials_enc) {
    // No new login typed: keep the active one if the carrier is unchanged, otherwise switch to this carrier's saved login.
    if (active?.provider === provider) row.credentials_enc = active.credentials_enc;
    else if (saved?.credentials_enc) row.credentials_enc = saved.credentials_enc;
    else return { error: `No ${provider === "plivo" ? "Plivo" : provider === "vobiz" ? "Vobiz" : "Exotel"} login is saved for this client yet. Enter its login fields too. Nothing was changed.` };
  }
  const { error } = await admin.from("org_telephony").upsert(row, { onConflict: "org_id" });
  if (error) return { error: friendlyError(error, "Could not save the phone line.") };
  await admin.from("org_carrier_logins").upsert({ org_id: orgId, provider, caller_id: callerId, credentials_enc: row.credentials_enc, updated_at: new Date().toISOString() }, { onConflict: "org_id,provider" });
  await audit(s, "telephony.save", "organization", orgId, { provider, mode, kyc, credentials_changed: newLogin });
  revalidatePath("/admin/telephony", "layout");
  return { message: "Saved." };
}

/** Turns what someone types ("98765 43210", "+91 98765 43210", "919876543210") into +919876543210. Returns "" when it is not a usable number. */
function normalisePhone(raw: string): string {
  const d = raw.replace(/[^\d+]/g, "");
  const n = d.startsWith("+") ? d : d.length === 10 ? `+91${d}` : d.length === 12 && d.startsWith("91") ? `+${d}` : "";
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : "";
}

/**
 * "Test this phone line": rings one number through the real carrier path, with no lead, campaign or timer to set up first.
 * Still honours the safety rules that protect real people: verified line, platform pause switch, wallet gate, opt-outs,
 * and an explicit "this is my own number / they agreed" tick. No per-day cap: only a super admin can run this.
 */
export async function testPhoneLine(_: AdminState, form: FormData): Promise<AdminState> {
  const s = await requireRole("super_admin");
  const f = (k: string) => String(form.get(k) ?? "").trim();
  const orgId = f("org_id"), projectId = f("project_id");
  const phone = normalisePhone(f("phone"));
  const name = f("name").slice(0, 80) || "Test";
  if (!projectId) return { error: "Choose the project whose agent should speak." };
  if (!phone) return { error: "Enter a full mobile number, like 98765 43210 or +91 98765 43210." };
  if (form.get("own_number") !== "on") return { error: "Tick the box to confirm this is your own number, or that the person agreed to a test call." };

  const admin = createAdminClient();
  const [{ data: tel }, { data: assigned }, { data: gate }, { data: opt }] = await Promise.all([
    admin.from("org_telephony").select("provider, caller_id, kyc_status, credentials_enc").eq("org_id", orgId).maybeSingle(),
    admin.from("project_assignments").select("project_id").eq("org_id", orgId).eq("project_id", projectId).maybeSingle(),
    admin.rpc("can_start_call", { p_org: orgId }),
    admin.from("opt_outs").select("phone").eq("org_id", orgId).eq("phone", phone).maybeSingle(),
  ]);
  if (!tel || tel.kyc_status !== "verified") return { error: "This client's phone line is not marked Verified yet." };
  if (!assigned) return { error: "That project is not assigned to this client." };
  const g = (gate ?? { allowed: false, reason: "unknown" }) as { allowed: boolean; reason: string };
  if (!g.allowed) return { error: g.reason === "kill_switch" ? "AI calling is paused for everyone right now (the platform switch is off)." : `Calling is blocked: ${g.reason}.` };
  if (opt) return { error: "This number has opted out, so it cannot be called." };

  let provider = null;
  try { provider = providerFromRow(tel); } catch { /* wrong key or damaged credentials */ }
  if (!provider) return { error: "The saved carrier login cannot be used. Re-enter it and save." };

  // A test number becomes a lead marked granted for this number only, because the person running the test confirmed it above.
  let { data: lead } = await admin.from("leads").select("id, status").eq("org_id", orgId).eq("project_id", projectId).eq("phone", phone).maybeSingle();
  if (lead?.status === "do_not_contact") return { error: "This number is marked do-not-contact." };
  if (!lead) {
    const ins = await admin.from("leads").insert({ org_id: orgId, project_id: projectId, name, phone, source: "phone_line_test", consent_status: "granted", status: "new", notes: "Created by the phone line test." }).select("id, status").single();
    if (ins.error || !ins.data) return { error: friendlyError(ins.error, "Could not prepare the test number.") };
    lead = ins.data;
  } else {
    await admin.from("leads").update({ consent_status: "granted" }).eq("id", lead.id).eq("consent_status", "unknown");
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://callwale.com";
  const r = await placeLeadCall({ admin, orgId, projectId, campaignId: null, leadId: lead.id, phone, callerId: tel.caller_id, providerName: tel.provider, provider, site, secret: process.env.VOICE_WORKER_SECRET ?? "" });
  await audit(s, r.ok ? "telephony.test_call" : "telephony.test_call_failed", "organization", orgId, { project_id: projectId, call_id: r.ok ? r.callId : r.callId ?? null, why: r.ok ? null : r.why });
  if (!r.ok) {
    const why: Record<string, string> = {
      not_ready: "The project has no approved knowledge base yet, so there is nothing safe for the agent to say.",
      call_row_refused: "A call to this number is already in progress.",
      worker_unavailable: "The voice worker did not respond. Nothing was dialled.",
      carrier_refused: "The carrier refused the call. Check the Auth ID, token and caller number.",
    };
    return { error: (why[r.why] ?? `The call could not be started (${r.why}).`) + (r.detail ? ` Carrier said: ${r.detail}` : "") };
  }
  revalidatePath("/admin/telephony", "layout");
  return { message: `Calling ${phone} now. Pick up in a few seconds. Afterwards the result is on the lead: ${site}/leads/${lead.id}`, callId: r.callId };
}

/**
 * Takes one person's access away and frees their email for a new invitation.
 * The login is not deleted (their past work and the audit trail stay intact): it is renamed to a placeholder address and blocked.
 */
export async function removePartnerUser(form: FormData) {
  const s = await requireRole("super_admin");
  const id = String(form.get("id") ?? "");
  const admin = createAdminClient();
  const { data: p } = await admin.from("profiles").select("id, email, org_id, role").eq("id", id).maybeSingle();
  if (!p || !p.org_id || p.role === "super_admin") redirect(`/admin/partners?error=${encodeURIComponent("That person cannot be removed here.")}`);
  const tomb = `removed-${p.id}@removed.callwale.invalid`;
  const { error: authError } = await admin.auth.admin.updateUserById(p.id, { email: tomb, email_confirm: true, ban_duration: "876000h" });
  if (authError) redirect(`/admin/partners?error=${encodeURIComponent("Could not remove this login. Please try again.")}`);
  await admin.from("profiles").update({ email: tomb, is_active: false }).eq("id", p.id);
  if (p.email) await admin.from("invitations").delete().eq("org_id", p.org_id).ilike("email", p.email).is("accepted_at", null);
  await audit(s, "partner.remove_user", "profile", p.id, { email: p.email, org_id: p.org_id });
  revalidatePath("/admin/partners");
  redirect("/admin/partners");
}
