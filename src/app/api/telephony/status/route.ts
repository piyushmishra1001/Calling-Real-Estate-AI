import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseCarrierStatus, statusKeyValid } from "@/lib/telephony/provider";

export const runtime = "nodejs";

/**
 * The carrier's final report for a call. This is the ONLY source of billable duration.
 * The link carries a per-call key (the carrier cannot sign), so a stranger cannot settle or charge a call.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const callId = url.searchParams.get("call") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(callId) || !statusKeyValid(process.env.VOICE_WORKER_SECRET ?? "", callId, url.searchParams.get("k") ?? "")) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  const admin = createAdminClient();
  const { data: call } = await admin.from("calls").select("id, campaign_id, scheduled_call_id, lead_id, provider, outcome, ended_at").eq("id", callId).maybeSingle();
  if (!call || !call.provider || call.provider === "browser_test") return NextResponse.json({ error: "unknown call" }, { status: 404 });
  // Exotel posts a form; Vobiz may post a form or JSON. Read either into one flat record of strings.
  const flat = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v ?? "")]));
  const payload = (req.headers.get("content-type") ?? "").includes("json")
    ? flat(((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>)
    : flat(Object.fromEntries((await req.formData().catch(() => new FormData())).entries()));
  // Keep only the non-personal fields that explain how the call ended, so a surprising carrier report can be diagnosed.
  const carrierFields = Object.fromEntries(Object.entries(payload).filter(([k]) => /status|duration|cause|reason|hangup|state|end|answer|direction/i.test(k)).map(([k, v]) => [k, v.slice(0, 80)]));
  console.info(`[telephony] status callback provider=${call.provider} keys=${Object.keys(payload).join(",")} fields=${JSON.stringify(carrierFields)}`);
  const { result, durationSeconds } = parseCarrierStatus(call.provider, payload);
  const prior = (call.outcome ?? {}) as Record<string, unknown>;
  if (prior.duration_source === "carrier_cdr") return NextResponse.json({ ok: true, repeat: true });

  const answered = result === "answered";
  const status = answered ? "completed" : result === "no_answer" ? "no_response" : result;
  const { error } = await admin.from("calls").update({
    status, connected: answered, duration_seconds: durationSeconds, ended_at: call.ended_at ?? new Date().toISOString(),
    outcome: { ...prior, duration_source: "carrier_cdr", carrier_result: result, carrier_fields: carrierFields },
  }).eq("id", callId);
  if (error) return NextResponse.json({ error: "could not save" }, { status: 500 });

  if (answered) await admin.rpc("wallet_charge_call", { p_call: callId });
  if (call.campaign_id) await admin.rpc("finish_campaign_lead", { p_campaign: call.campaign_id, p_lead: call.lead_id, p_result: result, p_call: callId });
  if (call.scheduled_call_id) await admin.rpc("finish_scheduled_call", { p_call: callId, p_result: result });
  return NextResponse.json({ ok: true });
}
