import { emitWebhook } from "@/lib/webhooks";
import { after, NextResponse } from "next/server";
import { PlivoProvider, statusKey, type PlivoCreds } from "@/lib/telephony/provider";
import { decryptJson } from "@/lib/telephony/crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { industryOfCategory, mergeDetails, profileFor, captureFields, splitValues, valuesFromAgent } from "@/lib/industry-profiles";
import { deliverPaymentLink, recordPaymentLinkRequest } from "@/lib/voice/closing";
import { leadFieldsFromQualification, istToIso, leadStatusForCallEnd, PROTECTED_LEAD_STATUSES, verifySignature, workerEvent } from "@/lib/voice/worker-events";

export const runtime = "nodejs";

/**
 * Receives signed reports from the voice worker. The worker only REPORTS; this route is the system of record.
 * It never marks a site visit confirmed, never trusts the ids in a payload without checking them against the call row,
 * and treats an event it has already applied as a no-op.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.VOICE_WORKER_SECRET ?? "";
  if (!verifySignature(secret, req.headers.get("x-timestamp") ?? "", raw, req.headers.get("x-signature") ?? "")) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  let parsed;
  try {
    parsed = workerEvent.safeParse(JSON.parse(raw));
  } catch {
    return NextResponse.json({ error: "bad json" }, { status: 400 });
  }
  if (!parsed.success) return NextResponse.json({ error: "invalid event" }, { status: 422 });
  const ev = parsed.data;

  const admin = createAdminClient();
  // The call row must already exist and match every id the worker claims.
  const { data: call } = await admin.from("calls").select("id, org_id, lead_id, project_id, ended_at, provider, provider_call_id, outcome, duration_seconds, connected, status").eq("id", ev.call_id).maybeSingle();
  if (!call) return NextResponse.json({ error: "unknown call" }, { status: 404 });
  if (call.org_id !== ev.org_id || call.lead_id !== ev.lead_id || call.project_id !== ev.project_id) {
    return NextResponse.json({ error: "call does not match" }, { status: 409 });
  }
  const { data: lead } = await admin.from("leads").select("id, phone, status, assigned_to, details, projects(category)").eq("id", call.lead_id).maybeSingle();
  if (!lead) return NextResponse.json({ error: "unknown lead" }, { status: 404 });

  // Practice conversations are recorded for testing, never as real prospect actions.
  const practice = call.provider === "browser_test";
  if (practice && ev.type !== "call_ended") return NextResponse.json({ ok: true, practice: true });
  switch (ev.type) {
    case "call_started": {
      // The customer picked up: show the call as live until the carrier or the worker reports its end.
      if (!call.ended_at) await admin.from("calls").update({ status: "in_progress" }).eq("id", call.id).in("status", ["initiated", "calling", "ringing"]);
      // Plivo calls are recorded by the carrier. A recording problem never affects the call.
      if (call.provider === "plivo" && call.provider_call_id) {
        try {
          const { data: tel } = await admin.from("org_telephony").select("provider, credentials_enc").eq("org_id", call.org_id).maybeSingle();
          if (tel?.provider === "plivo" && tel.credentials_enc) {
            const secret = process.env.VOICE_WORKER_SECRET ?? "";
            const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://callwale.com").replace(/\/$/, "");
            const r = await new PlivoProvider(decryptJson<PlivoCreds>(tel.credentials_enc)).startRecording(call.provider_call_id, `${site}/api/telephony/recording?call=${call.id}&k=${statusKey(secret, call.id)}`);
            if (!r.ok) await admin.from("calls").update({ outcome: { ...((call.outcome ?? {}) as Record<string, unknown>), recording_error: r.error } }).eq("id", call.id);
          }
        } catch { /* recording is best effort */ }
      }
      break;
    }
    case "opt_out": {
      // The database trigger flips the lead to do_not_contact and records consent denied.
      const { error } = await admin.from("opt_outs").upsert({ org_id: call.org_id, phone: lead.phone, reason: "stated on AI call" }, { onConflict: "org_id,phone", ignoreDuplicates: true });
      if (error) return NextResponse.json({ error: "could not record" }, { status: 500 });
      break;
    }
    case "callback_requested": {
      const notes = `AI call: ${ev.reason}${ev.preferred_time ? ` (preferred: ${ev.preferred_time})` : ""}`;
      const { data: dup, error: lookupError } = await admin.from("callback_tasks").select("id").eq("org_id", call.org_id).eq("lead_id", lead.id).eq("status", "open").eq("notes", notes).limit(1).maybeSingle();
      if (lookupError) return NextResponse.json({ error: "callback lookup failed" }, { status: 500 });
      if (!dup) {
        const { error: saveError } = await admin.from("callback_tasks").insert({ org_id: call.org_id, lead_id: lead.id, assigned_to: lead.assigned_to, notes });
        if (saveError) return NextResponse.json({ error: "callback could not be saved" }, { status: 500 });
      }
      break;
    }
    case "visit_requested": {
      const preferred = istToIso(ev.date, ev.time);
      const { data: dup } = await admin.from("site_visits").select("id").eq("lead_id", lead.id).eq("status", "requested").eq("preferred_at", preferred ?? "").maybeSingle();
      // Always 'requested': only a person or the scheduler can confirm a visit.
      if (!dup) {
        // Two customers can pick the same time on calls at once: flag it for the team instead of hiding it.
        let clash = false;
        if (preferred) {
          const t = Date.parse(preferred);
          const { data: near } = await admin.from("site_visits").select("id").eq("org_id", call.org_id).eq("project_id", call.project_id)
            .in("status", ["requested", "pending_confirmation", "confirmed", "rescheduled"]).gt("preferred_at", new Date(t - 59 * 60000).toISOString()).lt("preferred_at", new Date(t + 59 * 60000).toISOString()).limit(1);
          clash = (near?.length ?? 0) > 0;
        }
        await admin.from("site_visits").insert({ org_id: call.org_id, lead_id: lead.id, project_id: call.project_id, preferred_at: preferred, status: "requested", notes: clash ? "Same time as another visit: confirm or reschedule." : null });
      }
      break;
    }
    case "payment_link_requested": {
      const r = await recordPaymentLinkRequest(admin, call, lead, ev.plan);
      if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
      // Does nothing unless a payment provider is configured; runs after the reply so the live call never waits for it.
      if (r.first) after(async () => { await deliverPaymentLink(admin, call, lead, r.plan); });
      break;
    }
    case "call_ended": {
      // Already applied by an earlier report from the worker? (The carrier may have closed the call record first; that is not "applied".)
      const prior = (call.outcome ?? {}) as Record<string, unknown>;
      if (prior.qualification_review) break;
      const carrierSettled = prior.duration_source === "carrier_cdr";
      const spoke = ev.outcome !== "no_response";
      const q = ev.qualification;
      const qualified = ev.outcome === "interested" && q.interest === "yes" && q.fit === "match" && q.handoff_agreed === true && typeof q.evidence === "string" && !!q.evidence.trim();
      if (qualified && !practice && !["do_not_contact","wrong_number","not_interested"].includes(lead.status)) {
        const notes = `AI-qualified lead — review and contact customer (call ${call.id})`;
        const { data: existing, error: lookupError } = await admin.from("callback_tasks").select("id").eq("org_id", call.org_id).eq("lead_id", lead.id).eq("notes",notes).maybeSingle();
        if (lookupError) return NextResponse.json({error:"handoff lookup failed"},{status:500});
        if (!existing) {
          const { error } = await admin.from("callback_tasks").insert({org_id:call.org_id,lead_id:lead.id,assigned_to:lead.assigned_to,notes,due_at:new Date().toISOString()});
          if (error) return NextResponse.json({error:"handoff could not be saved"},{status:500});
        }
      }
      // What the customer said they want goes onto the lead, so the team sees it without reading the transcript.
      if (!practice && !["do_not_contact", "wrong_number"].includes(lead.status)) {
        const leadProj = Array.isArray(lead.projects) ? lead.projects[0] : lead.projects;
        const industry = industryOfCategory(leadProj?.category);
        let fields: Record<string, unknown>;
        if (industry === "real_estate") fields = leadFieldsFromQualification(q);
        else {
          // Other industries: keep only the questions the agent was allowed to ask, then split them into columns and details.
          const profile = profileFor(industry);
          const allowed = new Set(captureFields(profile).map((f) => f.key));
          const heard = Object.fromEntries(Object.entries(valuesFromAgent(profile, q)).filter(([k]) => allowed.has(k)));
          const { columns, details } = splitValues(profile, heard);
          fields = { ...columns };
          if (Object.keys(details).length) fields.details = mergeDetails(lead.details, details);
        }
        // A conversation is a contact: keep "last contact" and the recency part of the score current.
        if (spoke) fields.last_interaction_at = new Date().toISOString();
        if (Object.keys(fields).length) await admin.from("leads").update(fields).eq("id", lead.id);
      }
      // Measured costs are saved only for parts whose rate is configured; an unknown cost stays 0 here and null in the usage record.
      const costColumns = ev.usage ? { stt_cost_inr: ev.usage.stt_cost_inr ?? 0, tts_cost_inr: ev.usage.tts_cost_inr ?? 0, llm_cost_inr: ev.usage.llm_cost_inr ?? 0 } : {};
      const outcomeJson = { ...prior, ...(ev.usage ? { usage: ev.usage } : {}), outcome: ev.outcome, end_reason: ev.end_reason ?? null, qualification: ev.qualification, visit_requested: ev.visit_requested ?? null, callback_requested: ev.callback_requested ?? null, ...(ev.payment_link_requested ? { payment_link_requested: ev.payment_link_requested } : {}), duration_source: carrierSettled ? "carrier_cdr" : practice ? "browser_test" : "worker_clock", qualification_review: qualified ? "suggested_match" : "not_validated" };
      // When the carrier already recorded the real duration and result, keep those; the worker only adds the transcript and what was said.
      const patch = carrierSettled
        ? { transcript: ev.transcript, outcome: outcomeJson, ...costColumns }
        : { ...costColumns, status: spoke ? "completed" : "no_response", connected: spoke, ended_at: new Date().toISOString(), duration_seconds: ev.duration_seconds, transcript: ev.transcript, outcome: outcomeJson };
      const { error: saveError } = await admin.from("calls").update(patch).eq("id", call.id);
      if (saveError) return NextResponse.json({error:"call record could not be saved"},{status:500});
      // Real calls are charged only once the carrier has confirmed the duration; practice calls are charged on the worker's measured time. The wallet function never charges twice.
      // Voicemail, a network message or a silent line is never billed to the client; if the carrier's report already charged it, give it back.
      if (["voicemail", "no_speech"].includes(String(ev.end_reason ?? ""))) await admin.rpc("wallet_refund_call", { p_call: call.id });
      else await admin.rpc("wallet_charge_call", { p_call: call.id });
      if (practice) break;
      await emitWebhook(call.org_id, "call.completed", { call_id: call.id, lead_id: lead.id, project_id: call.project_id, outcome: ev.outcome, duration_seconds: ev.duration_seconds, connected: spoke });
      await admin.from("lead_activities").insert({ org_id: call.org_id, lead_id: lead.id, kind: "ai_call", payload: { outcome: ev.outcome, duration_seconds: ev.duration_seconds } });
      const next = leadStatusForCallEnd(ev);
      if (next && !PROTECTED_LEAD_STATUSES.includes(lead.status) && next !== lead.status) {
        await admin.from("leads").update({ status: next }).eq("id", lead.id);
      }
      break;
    }
  }
  return NextResponse.json({ ok: true });
}
