import { createAdminClient } from "@/lib/supabase/admin";
import { isWithinWindow, leadEligibility, type CallableLead } from "@/lib/campaign-safety";
import { decryptJson } from "@/lib/telephony/crypto";
import { ExotelProvider, PlivoProvider, VobizProvider, statusKey, type ExotelCreds, type PlivoCreds, type TelephonyProvider, type VobizCreds } from "@/lib/telephony/provider";
import { prepareCallSession, type FollowupContext } from "@/lib/voice/session-builder";
import { registerWithWorker } from "@/lib/voice/worker-client";

export const MAX_CALL_SECONDS = 600; // hard cap: no single call runs longer than 10 minutes
const PER_TICK = 5;
const FOLLOWUPS_PER_TICK = 8;

export type TickReport = { campaigns: number; placed: number; followups: number; skipped: Record<string, number> };

function providerFor(row: { provider: string; credentials_enc: string | null }): TelephonyProvider | null {
  if (!row.credentials_enc) return null;
  if (row.provider === "exotel") return new ExotelProvider(decryptJson<ExotelCreds>(row.credentials_enc));
  if (row.provider === "vobiz") return new VobizProvider(decryptJson<VobizCreds>(row.credentials_enc));
  if (row.provider === "plivo") return new PlivoProvider(decryptJson<PlivoCreds>(row.credentials_enc));
  return null;
}


export type PlaceLeadCallInput = {
  admin: ReturnType<typeof createAdminClient>; orgId: string; projectId: string; campaignId: string | null; leadId: string; phone: string;
  callerId: string; providerName: string; provider: TelephonyProvider; site: string; secret: string;
  /** "project" uses the project's saved language; otherwise one of the supported language codes. */
  language?: string;
  /** One-off choices for a single call (the test call): the agent picked on screen and the name to use, without changing the lead or the saved project. */
  agent?: string; customerName?: string;
  autoCallback?: boolean;
  /** Set when this is a call back or reminder from the scheduled_calls queue. */
  scheduledCallId?: string; followup?: FollowupContext;
};
export type PlaceLeadCallResult = { ok: true; callId: string } | { ok: false; why: string; callId?: string; detail?: string };

/**
 * Prepares the lead's approved-knowledge session, records the call, registers it with the voice worker and asks the carrier to dial.
 * Shared by the campaign dialer and the "test this phone line" button so both take exactly the same path. Callers do their own safety checks first.
 */
export async function placeLeadCall(i: PlaceLeadCallInput): Promise<PlaceLeadCallResult> {
  const { admin } = i;
  const prepared = await prepareCallSession(admin, admin, i.leadId, i.language ?? "project", { agent: i.agent, customerName: i.customerName, autoCallback: i.autoCallback, followup: i.followup });
  if (!prepared.ok) return { ok: false, why: "not_ready" };

  const { data: call, error: callErr } = await admin.from("calls").insert({ org_id: i.orgId, lead_id: i.leadId, project_id: i.projectId, campaign_id: i.campaignId, provider: i.providerName, status: "initiated", ...(i.scheduledCallId ? { scheduled_call_id: i.scheduledCallId } : {}) }).select("id").single();
  if (callErr || !call) return { ok: false, why: "call_row_refused" }; // includes "already a live call for this lead"
  const fail = async (why: string, detail?: string): Promise<PlaceLeadCallResult> => {
    await admin.from("calls").update({ status: "failed", ended_at: new Date().toISOString(), outcome: { duration_source: "none", error: why, ...(detail ? { carrier_error: detail } : {}) } }).eq("id", call.id);
    return { ok: false, why, callId: call.id, detail };
  };

  const session = prepared.session(call.id);
  const reg = await registerWithWorker(session);
  if (!reg.ok) return fail("worker_unavailable");
  // Vobiz cuts the stream address at ~1,000 characters, so its audio connection carries only the call id; the worker fetches this (once) over a signed request.
  if (i.providerName === "vobiz" || i.providerName === "plivo") await admin.from("calls").update({ outcome: { worker_session: session } }).eq("id", call.id);
  const placed = await i.provider.placeCall({
    to: i.phone, callerId: i.callerId, callId: call.id, streamToken: reg.token, maxSeconds: MAX_CALL_SECONDS,
    statusUrl: `${i.site.replace(/\/$/, "")}/api/telephony/status?call=${call.id}&k=${statusKey(i.secret, call.id)}`,
  });
  if (!placed.ok) return fail("carrier_refused", placed.error);
  await admin.from("calls").update({ provider_call_id: placed.providerCallId }).eq("id", call.id);
  return { ok: true, callId: call.id };
}

export function providerFromRow(row: { provider: string; credentials_enc: string | null }): TelephonyProvider | null {
  return providerFor(row);
}

type FollowupRow = { id: string; org_id: string; lead_id: string; project_id: string; campaign_id: string | null; kind: "callback" | "reminder"; appointment_at: string | null; visit_id: string | null; note: string | null };

/** Places the call backs and reminders that are due. The database decides what is due; every calling safety check runs again here before dialling. */
async function runFollowups(admin: ReturnType<typeof createAdminClient>, now: Date, site: string, secret: string, skip: (why: string) => void): Promise<number> {
  const { data: due, error } = await admin.rpc("claim_scheduled_calls", { p_max: FOLLOWUPS_PER_TICK, p_now: now.toISOString() });
  if (error) { console.error("[followup] claim failed", error.message); return 0; }
  let placed = 0;
  for (const f of (due ?? []) as FollowupRow[]) {
    const release = async (why: string) => { skip(`followup_${why}`); await admin.rpc("release_scheduled_call", { p_id: f.id, p_reason: why }); };
    try {
      const gate = ((await admin.rpc("can_start_call", { p_org: f.org_id })).data ?? { allowed: false, reason: "unknown" }) as { allowed: boolean; reason: string };
      if (!gate.allowed) { await release(gate.reason); continue; }
      const { data: tel } = await admin.from("org_telephony").select("provider, caller_id, kyc_status, credentials_enc").eq("org_id", f.org_id).maybeSingle();
      if (!tel || tel.kyc_status !== "verified") { await release("telephony_not_verified"); continue; }
      let provider: TelephonyProvider | null = null;
      try { provider = providerFor(tel); } catch { /* wrong key or damaged credentials */ }
      if (!provider) { await release("telephony_credentials_unusable"); continue; }

      const { data: lead } = await admin.from("leads").select("id, phone, status, consent_status, org_id, project_id").eq("id", f.lead_id).maybeSingle();
      const { data: opt } = lead ? await admin.from("opt_outs").select("phone").eq("org_id", f.org_id).eq("phone", lead.phone).maybeSingle() : { data: null };
      const elig = lead && lead.org_id === f.org_id && lead.project_id === f.project_id ? leadEligibility(lead as CallableLead, new Set(opt ? [lead.phone] : [])) : { eligible: false as const, reason: "scope_mismatch" };
      if (!lead || !elig.eligible) {
        skip(`followup_${elig.eligible ? "no_lead" : elig.reason}`);
        await admin.from("scheduled_calls").update({ state: "cancelled", last_result: elig.eligible ? "no_lead" : elig.reason }).eq("id", f.id);
        continue;
      }
      const { data: c } = f.campaign_id ? await admin.from("campaigns").select("language, auto_callback").eq("id", f.campaign_id).maybeSingle() : { data: null };
      const r = await placeLeadCall({
        admin, orgId: f.org_id, projectId: f.project_id, campaignId: f.campaign_id, language: String(c?.language ?? "project"), autoCallback: c ? c.auto_callback === true : undefined,
        leadId: lead.id, phone: lead.phone, callerId: tel.caller_id, providerName: tel.provider, provider, site, secret,
        scheduledCallId: f.id, followup: { kind: f.kind, appointmentAt: f.appointment_at, isVisit: !!f.visit_id, note: f.note },
      });
      if (r.ok) { placed++; continue; }
      // Refused by the carrier uses up a try; anything on our side does not.
      if (r.why === "carrier_refused" && r.callId) { skip("followup_carrier_refused"); await admin.rpc("finish_scheduled_call", { p_call: r.callId, p_result: "failed" }); }
      else await release(r.why);
    } catch (e) {
      console.error(`[followup] ${f.id} failed`, e instanceof Error ? e.message : e);
      await release("error");
    }
  }
  return placed;
}

/** One pass of the dialer. Run every minute by the scheduler. It only places calls for campaigns that are running, inside their window, funded and consented. */
export async function runDialerTick(now = new Date(), site = process.env.NEXT_PUBLIC_SITE_URL ?? ""): Promise<TickReport> {
  const admin = createAdminClient();
  const report: TickReport = { campaigns: 0, placed: 0, followups: 0, skipped: {} };
  const skip = (why: string) => { report.skipped[why] = (report.skipped[why] ?? 0) + 1; };
  const secret = process.env.VOICE_WORKER_SECRET ?? "";

  // People who were promised a time come before new leads. A problem here must never hold up the campaigns.
  try { report.followups = await runFollowups(admin, now, site, secret, skip); } catch (e) { console.error("[followup] pass failed", e instanceof Error ? e.message : e); skip("followups_error"); }

  const { data: campaigns } = await admin.from("campaigns").select("id, org_id, project_id, window_start, window_end, language, auto_callback").eq("status", "running");
  for (const c of campaigns ?? []) {
    report.campaigns++;
    if (!isWithinWindow(now, String(c.window_start).slice(0, 5), String(c.window_end).slice(0, 5))) { skip("outside_window"); continue; }
    const gate = async () => ((await admin.rpc("can_start_call", { p_org: c.org_id })).data ?? { allowed: false, reason: "unknown" }) as { allowed: boolean; reason: string };
    const g = await gate();
    if (!g.allowed) { skip(g.reason); continue; }
    const { data: tel } = await admin.from("org_telephony").select("provider, caller_id, kyc_status, credentials_enc").eq("org_id", c.org_id).maybeSingle();
    if (!tel || tel.kyc_status !== "verified") { skip("telephony_not_verified"); continue; }
    let provider: TelephonyProvider | null = null;
    try { provider = providerFor(tel); } catch { /* wrong key or damaged credentials */ }
    if (!provider) { skip("telephony_credentials_unusable"); continue; }

    const { data: claimed } = await admin.rpc("claim_campaign_leads", { p_campaign: c.id, p_max: PER_TICK });
    for (const row of (claimed ?? []) as { lead_id: string }[]) {
      const finish = (result: string, callId?: string) => admin.rpc("finish_campaign_lead", { p_campaign: c.id, p_lead: row.lead_id, p_result: result, p_call: callId ?? null });

      // Fresh checks right before dialling: consent, do-not-contact and opt-outs can change after a campaign starts.
      const { data: lead } = await admin.from("leads").select("id, phone, status, consent_status, org_id, project_id").eq("id", row.lead_id).maybeSingle();
      const { data: opt } = lead ? await admin.from("opt_outs").select("phone").eq("org_id", c.org_id).eq("phone", lead.phone).maybeSingle() : { data: null };
      if (!lead || lead.org_id !== c.org_id || lead.project_id !== c.project_id) { await finish("failed"); skip("scope_mismatch"); continue; }
      const elig = leadEligibility(lead as CallableLead, new Set(opt ? [lead.phone] : []));
      if (!elig.eligible) { await finish("rejected"); skip(elig.reason); continue; }
      if (!(await gate()).allowed) { await finish("failed"); skip("gate_closed"); continue; }

      const r = await placeLeadCall({ admin, orgId: c.org_id, projectId: c.project_id, campaignId: c.id, language: String(c.language ?? "project"), autoCallback: c.auto_callback === true, leadId: lead.id, phone: lead.phone, callerId: tel.caller_id, providerName: tel.provider, provider, site, secret });
      if (!r.ok) { await finish("failed", r.callId); skip(r.why); continue; }
      report.placed++;
    }
  }
  return report;
}
