"use server";

import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured, sendEmail } from "@/lib/email";
import { CONSENT_TEXT, MAX_PER_IP_PER_HOUR, hashIp, validatePilotRequest } from "@/lib/pilot-request";
import { placeLeadCall, providerFromRow } from "@/lib/dialer";
import { isWithinWindow } from "@/lib/campaign-safety";
import { WEB_CALL_AGENTS, WEB_CALL_CONSENT, WEB_CALL_LANGS, WEB_CALL_MAX_PER_DAY, WEB_CALL_MAX_PER_IP_PER_HOUR, WEB_CALL_MAX_PER_PHONE_PER_DAY, WEB_CALL_ORG_ID, WEB_CALL_PROJECT_ID } from "@/lib/web-callback";

// Channels a demo request can be credited to (from ?utm_source=). Anything else counts as "website".
const SOURCES = new Set(["cold_email", "linkedin", "instagram", "youtube", "quora", "facebook", "google_business", "indiamart", "justdial", "blog", "ig_reel", "ig_brochure", "yt_short", "li_news", "li_brochure", "li_outreach", "meta_ad", "whatsapp"]);

export type PilotState = { error?: string; done?: { name: string } } | undefined;

export async function requestPilot(_: PilotState, form: FormData): Promise<PilotState> {
  const name = String(form.get("name") ?? "");
  // Honeypot: real people never see this field. Pretend it worked so bots learn nothing.
  if (String(form.get("website") ?? "").trim() !== "") return { done: { name: name.split(" ")[0] || "there" } };

  const check = validatePilotRequest({ name, phone: form.get("phone"), interest: form.get("interest") });
  if (!check.ok) return { error: check.error };

  const rawSource = String(form.get("source") ?? "").trim().toLowerCase();
  const source = SOURCES.has(rawSource) ? rawSource : "website";

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  const ipHash = hashIp(ip);

  const line = `${check.value.name} · ${check.value.phone}${check.value.interest ? ` · ${check.value.interest}` : ""}${source !== "website" ? ` · via ${source}` : ""}`;
  const notify = process.env.NOTIFY_EMAIL;
  let saved = false;
  try {
    const admin = createAdminClient();
    const since = new Date(Date.now() - 3_600_000).toISOString();
    const { count } = await admin.from("pilot_requests").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since);
    if ((count ?? 0) >= MAX_PER_IP_PER_HOUR) return { error: "That is a lot of requests in a short time. Please try again in a little while." };

    const { error } = await admin.from("pilot_requests").insert({
      name: check.value.name, phone: check.value.phone, interest: check.value.interest,
      source, consent_text: CONSENT_TEXT, ip_hash: ipHash,
    });
    if (error) console.error("[pilot_requests] insert failed:", error.message);
    else saved = true;
  } catch (e) {
    console.error("[pilot_requests] save failed:", e instanceof Error ? e.message : e);
  }

  if (!saved) {
    // The database is not reachable or not set up. Do not lose the lead: send it by email if we can, otherwise tell the visitor honestly.
    // Visitors never see internal setup messages.
    let mailed = false;
    if (notify && emailConfigured()) {
      const r = await sendEmail({ to: notify, subject: "New demo request (not saved to database)", text: line, html: `<p>New demo request (database save failed):</p><p>${line.replace(/[<>&]/g, "")}</p>` });
      mailed = r.ok;
    }
    if (!mailed) return { error: "Sorry, we could not send your request just now. Please try again in a few minutes." };
    return { done: { name: check.value.name.split(" ")[0] } };
  }

  if (notify && emailConfigured()) {
    void sendEmail({ to: notify, subject: "New pilot request", text: line, html: `<p>New pilot request:</p><p>${line.replace(/[<>&]/g, "")}</p>` }).catch(() => {});
  }
  return { done: { name: check.value.name.split(" ")[0] } };
}

export type CallNowState = { error?: string; calling?: { callId: string; name: string; agent: string }; later?: boolean } | undefined;

/**
 * "Get a call in 60 seconds": a visitor types their number and the agent rings them right away, on the platform owner's own line.
 * Guards: honeypot, one call per number per day cap, per-visitor and whole-site caps, 9 am to 9 pm IST only, opt-outs, balance and kill switch.
 * Every request is saved as a demo request first, so nobody is lost when a call cannot be placed.
 */
export async function requestCallNow(_: CallNowState, form: FormData): Promise<CallNowState> {
  const name = String(form.get("name") ?? "");
  if (String(form.get("website") ?? "").trim() !== "") return { later: true }; // bots learn nothing
  const check = validatePilotRequest({ name, phone: form.get("phone"), interest: form.get("interest") });
  if (!check.ok) return { error: check.error };
  const agent = WEB_CALL_AGENTS.some(([a]) => a === form.get("agent")) ? String(form.get("agent")) : "riya";
  const language = WEB_CALL_LANGS.some(([l]) => l === form.get("language")) ? String(form.get("language")) : "hi-IN";
  const rawSource = String(form.get("source") ?? "").trim().toLowerCase();
  const source = SOURCES.has(rawSource) ? `call_now:${rawSource}` : "call_now";

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  const ipHash = hashIp(ip);
  const admin = createAdminClient();
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const dayAgo = new Date(Date.now() - 86_400_000).toISOString();

  const [{ count: byIp }, { count: byPhone }, { count: today }] = await Promise.all([
    admin.from("pilot_requests").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).like("source", "call_now%").gte("created_at", hourAgo),
    admin.from("pilot_requests").select("id", { count: "exact", head: true }).eq("phone", check.value.phone).like("source", "call_now%").gte("created_at", dayAgo),
    admin.from("pilot_requests").select("id", { count: "exact", head: true }).like("source", "call_now%").gte("created_at", dayAgo),
  ]);
  if ((byIp ?? 0) >= WEB_CALL_MAX_PER_IP_PER_HOUR) return { error: "That is a lot of requests in a short time. Please try again in a little while." };
  if ((byPhone ?? 0) >= WEB_CALL_MAX_PER_PHONE_PER_DAY) return { error: "We have already called this number today. Book a demo and we will call you personally." };

  const { error: saveErr } = await admin.from("pilot_requests").insert({ name: check.value.name, phone: check.value.phone, interest: check.value.interest, source, consent_text: WEB_CALL_CONSENT, ip_hash: ipHash });
  if (saveErr) console.error("[call_now] save failed:", saveErr.message);

  const notify = process.env.NOTIFY_EMAIL;
  const tell = (line: string) => { if (notify && emailConfigured()) void sendEmail({ to: notify, subject: "Website call-me request", text: line, html: `<p>${line.replace(/[<>&]/g, "")}</p>` }).catch(() => {}); };
  const line = `${check.value.name} · ${check.value.phone} · wants a call from ${agent} in ${language}`;

  // Outside 9 am to 9 pm IST, or over the whole-site cap: keep the request and say honestly when we will call.
  if (!isWithinWindow(new Date(), "09:00", "21:00") || (today ?? 0) >= WEB_CALL_MAX_PER_DAY) { tell(`${line} (saved, not called now)`); return { later: true }; }

  const [{ data: tel }, { data: gate }, { data: opt }] = await Promise.all([
    admin.from("org_telephony").select("provider, caller_id, kyc_status, credentials_enc").eq("org_id", WEB_CALL_ORG_ID).maybeSingle(),
    admin.rpc("can_start_call", { p_org: WEB_CALL_ORG_ID }),
    admin.from("opt_outs").select("phone").eq("org_id", WEB_CALL_ORG_ID).eq("phone", check.value.phone).maybeSingle(),
  ]);
  if (opt) return { error: "This number has asked not to be called. Book a demo and we will reach you another way." };
  const g = (gate ?? { allowed: false }) as { allowed: boolean };
  let provider = null;
  try { if (tel) provider = providerFromRow(tel); } catch { /* damaged credentials */ }
  if (!tel || tel.kyc_status !== "verified" || !g.allowed || !provider) { tell(`${line} (could not call: line or balance not ready)`); return { later: true }; }

  let { data: lead } = await admin.from("leads").select("id, status").eq("org_id", WEB_CALL_ORG_ID).eq("project_id", WEB_CALL_PROJECT_ID).eq("phone", check.value.phone).maybeSingle();
  if (lead?.status === "do_not_contact") return { error: "This number has asked not to be called. Book a demo and we will reach you another way." };
  if (!lead) {
    const ins = await admin.from("leads").insert({ org_id: WEB_CALL_ORG_ID, project_id: WEB_CALL_PROJECT_ID, name: check.value.name, phone: check.value.phone, source: "website_callback", consent_status: "granted", status: "new", notes: "Asked for a call on the website." }).select("id, status").single();
    if (ins.error || !ins.data) { tell(`${line} (could not prepare the lead)`); return { later: true }; }
    lead = ins.data;
  } else {
    await admin.from("leads").update({ consent_status: "granted", source: "website_callback" }).eq("id", lead.id);
  }

  const r = await placeLeadCall({ admin, orgId: WEB_CALL_ORG_ID, projectId: WEB_CALL_PROJECT_ID, campaignId: null, language, agent, customerName: check.value.name, leadId: lead.id, phone: check.value.phone, callerId: tel.caller_id, providerName: tel.provider, provider, site: process.env.NEXT_PUBLIC_SITE_URL || "https://callwale.com", secret: process.env.VOICE_WORKER_SECRET ?? "" });
  if (!r.ok) { tell(`${line} (call failed: ${r.why})`); return { later: true }; }
  tell(`${line} (calling now)`);
  return { calling: { callId: r.callId, name: check.value.name.split(" ")[0], agent: WEB_CALL_AGENTS.find(([a]) => a === agent)![1] } };
}
