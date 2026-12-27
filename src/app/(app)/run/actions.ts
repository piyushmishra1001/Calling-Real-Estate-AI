"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { audit, requireCalling, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { startCampaignCore } from "@/lib/campaign-start";
import { validIndustry } from "@/lib/product-industries";
import { AGENTS, LANGS } from "@/lib/training";
import { validateWindow } from "@/lib/campaign-safety";
import { placeLeadCall, providerFromRow } from "@/lib/dialer";
import { friendlyError } from "@/lib/friendly-error";

export type NewProject = { ok: true; id: string; name: string; needsBrochure: boolean } | { ok: false; error: string };

/** Quick project for the Start calling flow. Real estate still needs a brochure PDF afterwards; other industries need the facts the agent may use. */
export async function addProjectInline(form: FormData): Promise<NewProject> {
  const s = await requireRole("partner_admin");
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const brand = String(form.get("brand") ?? "").trim().slice(0, 120) || null;
  const industry = String(form.get("industry") ?? "");
  const info = String(form.get("info") ?? "").trim().slice(0, 10000);
  if (!name) return { ok: false, error: "Enter a project or product name." };
  if (!validIndustry(industry)) return { ok: false, error: "Choose an industry." };
  const realEstate = industry === "real_estate";
  if (!realEstate && !brand) return { ok: false, error: "Enter the company or brand name the agent will speak for." };
  if (!realEstate && !info) return { ok: false, error: "Tell the agent what it may say: your offer, prices, eligibility, hours. It will not invent facts." };
  if (!realEstate && form.get("verified") !== "on") return { ok: false, error: "Please confirm the information is accurate." };

  const admin = createAdminClient();
  const { data: project, error } = await admin.from("projects").insert({ name, developer: brand, category: realEstate ? "industry:real_estate" : `industry:${industry}` }).select("id").single();
  if (error || !project) return { ok: false, error: "Could not add the project." };
  const { error: aErr } = await admin.from("project_assignments").insert({ project_id: project.id, org_id: s.orgId! });
  if (aErr) { await admin.from("projects").delete().eq("id", project.id); return { ok: false, error: "Could not add the project." }; }
  if (!realEstate) {
    const facts = { product_information: info };
    const supabase = await createClient();
    const { error: kbError } = await supabase.rpc("publish_brochure_kb", { p_project: project.id, p_facts: facts, p_source: "Client-verified product information", p_hash: createHash("sha256").update(JSON.stringify(facts)).digest("hex"), p_held: {}, p_notes: {}, p_changes: {} });
    if (kbError) { await admin.from("projects").delete().eq("id", project.id); return { ok: false, error: "Could not save the product information. Please try again." }; }
  }
  await audit(s, "project.create", "project", project.id, { name, industry, via: "run" });
  revalidatePath("/run"); revalidatePath("/projects");
  return { ok: true, id: project.id, name, needsBrochure: realEstate };
}

export type RunState = { error?: string; blockers?: string[]; campaignId?: string; queued?: number } | undefined;

/** Save the agent for the project, create the calling round, and run every safety check before queueing. */
export async function startCalling(_: RunState, form: FormData): Promise<RunState> {
  const s = await requireCalling("partner_admin");
  const projectId = String(form.get("project_id") ?? "");
  const agent = String(form.get("agent") ?? "");
  const start = String(form.get("window_start") ?? "10:00");
  const end = String(form.get("window_end") ?? "19:00");
  const concurrency = Math.min(20, Math.max(1, Number(form.get("concurrency") ?? 2) || 2));
  const language = String(form.get("language") ?? "project");
  if (language !== "project" && !LANGS.some(([code]) => code === language)) return { error: "Choose one of the listed languages." };
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return { error: "Choose a project first." };
  if (!(AGENTS as readonly string[]).includes(agent)) return { error: "Choose an agent." };
  const windowError = validateWindow(start, end);
  if (windowError) return { error: windowError };

  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, name").eq("id", projectId).maybeSingle();
  if (!project) return { error: "That project is not assigned to your organisation." };

  const followups = { auto_callback: form.get("auto_callback") === "yes", auto_reminder: form.get("auto_reminder") === "yes" };
  const { error: tErr } = await supabase.from("agent_training").upsert({ org_id: s.orgId!, project_id: projectId, agent, ...followups, updated_by: s.userId, updated_at: new Date().toISOString() }, { onConflict: "org_id,project_id" });
  if (tErr) return { error: "Could not save the agent choice. Please try again." };

  const stamp = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  const { data: c, error } = await supabase.from("campaigns").insert({ org_id: s.orgId!, project_id: projectId, name: `${project.name} · ${stamp}`, window_start: start, window_end: end, max_retries: 1, concurrency, language, ...followups, created_by: s.userId }).select("id").single();
  if (error || !c) return { error: "Could not create the calling round." };
  await audit(s, "campaign.create", "campaign", c.id, { projectId, agent, ...followups, via: "run" });

  const r = await startCampaignCore(s, supabase, c.id);
  revalidatePath("/campaigns");
  if (!r.ok) return { blockers: r.blockers, campaignId: c.id };
  return { campaignId: c.id, queued: r.queued };
}


export type TestCallState = { error?: string; message?: string; callId?: string } | undefined;

function normalisePhone(raw: string): string {
  const d = raw.replace(/[^\d+]/g, "");
  const n = d.startsWith("+") ? d : d.length === 10 ? `+91${d}` : d.length === 12 && d.startsWith("91") ? `+${d}` : "";
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : "";
}

const TEST_CALLS_PER_DAY = 10;

/**
 * A real phone call through the organisation's own carrier line, to a number the person types (normally their own).
 * Same path as campaign calls, so it proves the line, the voice and the agent end to end. It uses talktime like any call.
 */
export async function startCarrierTestCall(_: TestCallState, form: FormData): Promise<TestCallState> {
  const s = await requireCalling("partner_admin");
  const orgId = s.orgId!;
  const projectId = String(form.get("project_id") ?? "");
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  const name = String(form.get("name") ?? "").trim().slice(0, 80) || "Test";
  const language = String(form.get("language") ?? "project");
  const agent = String(form.get("agent") ?? "");
  if (language !== "project" && !LANGS.some(([code]) => code === language)) return { error: "Choose one of the listed languages." };
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return { error: "Choose a project first." };
  if (!phone) return { error: "Enter a full mobile number, like 98765 43210." };
  if (form.get("own_number") !== "on") return { error: "Tick the box to confirm this is your own number, or that the person agreed to a test call." };

  const supabase = await createClient();
  const admin = createAdminClient();
  const { data: project } = await supabase.from("projects").select("id").eq("id", projectId).maybeSingle();
  if (!project) return { error: "That project is not assigned to your organisation." };

  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const [{ data: tel }, { data: gate }, { data: opt }, { count: today }] = await Promise.all([
    admin.from("org_telephony").select("provider, caller_id, kyc_status, credentials_enc").eq("org_id", orgId).maybeSingle(),
    admin.rpc("can_start_call", { p_org: orgId }),
    admin.from("opt_outs").select("phone").eq("org_id", orgId).eq("phone", phone).maybeSingle(),
    admin.from("calls").select("id", { count: "exact", head: true }).eq("org_id", orgId).is("campaign_id", null).is("scheduled_call_id", null).neq("provider", "browser_test").gte("started_at", since),
  ]);
  if (!tel || tel.kyc_status !== "verified") return { error: "Your phone line is not verified yet, so carrier calls cannot start. Our team will tell you when it is ready." };
  const g = (gate ?? { allowed: false, reason: "unknown" }) as { allowed: boolean; reason: string };
  if (!g.allowed) return { error: g.reason === "kill_switch" ? "AI calling is paused for everyone right now." : g.reason === "no_balance" || g.reason === "insufficient_balance" ? "Your talktime is used up. Add credits on the Billing page." : `Calling is blocked: ${g.reason}.` };
  if (opt) return { error: "This number has opted out, so it cannot be called." };
  if ((today ?? 0) >= TEST_CALLS_PER_DAY) return { error: `You have reached ${TEST_CALLS_PER_DAY} test calls in 24 hours. Try again tomorrow.` };

  let provider = null;
  try { provider = providerFromRow(tel); } catch { /* damaged credentials */ }
  if (!provider) return { error: "The saved phone line login cannot be used. Please contact support." };

  let { data: lead } = await admin.from("leads").select("id, status").eq("org_id", orgId).eq("project_id", projectId).eq("phone", phone).maybeSingle();
  if (lead?.status === "do_not_contact") return { error: "This number is marked do-not-contact." };
  if (!lead) {
    const ins = await admin.from("leads").insert({ org_id: orgId, project_id: projectId, name, phone, source: "live_test", consent_status: "granted", status: "new", notes: "Created by a live test call." }).select("id, status").single();
    if (ins.error || !ins.data) return { error: friendlyError(ins.error, "Could not prepare the test number.") };
    lead = ins.data;
  } else {
    await admin.from("leads").update({ consent_status: "granted" }).eq("id", lead.id).eq("consent_status", "unknown");
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://callwale.com";
  const r = await placeLeadCall({ admin, orgId, projectId, campaignId: null, language, agent: (AGENTS as readonly string[]).includes(agent) ? agent : undefined, customerName: name === "Test" && !String(form.get("name") ?? "").trim() ? undefined : name, leadId: lead.id, phone, callerId: tel.caller_id, providerName: tel.provider, provider, site, secret: process.env.VOICE_WORKER_SECRET ?? "" });
  await audit(s, r.ok ? "run.test_call" : "run.test_call_failed", "organization", orgId, { project_id: projectId, call_id: r.callId ?? null, why: r.ok ? null : r.why });
  if (!r.ok) {
    const why: Record<string, string> = {
      not_ready: "This project has no approved information for the agent yet, so there is nothing safe for it to say.",
      call_row_refused: "A call to this number is already in progress.",
      worker_unavailable: "The voice service did not respond. Nothing was dialled.",
      carrier_refused: "The carrier did not accept the call. Please contact support.",
    };
    return { error: (why[r.why] ?? `The call could not be started (${r.why}).`) + (r.detail && s.role === "super_admin" ? ` Carrier said: ${r.detail}` : "") };
  }
  revalidatePath("/calls");
  return { message: `Calling ${phone} now. Pick up in a few seconds. When it ends, the conversation appears in your Call log.`, callId: r.callId };
}
