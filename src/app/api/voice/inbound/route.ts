import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifySignature } from "@/lib/voice/worker-events";
import { normalizePhone } from "@/lib/phone";
import { prepareCallSession } from "@/lib/voice/session-builder";

export const runtime = "nodejs";

/**
 * The voice worker asks, signed, what to do with a call that a customer placed to one of our numbers.
 * The hook key in the carrier's address identifies the line (and so the client, project and voice). We check the client can still take calls
 * (funded, not paused), find or create the lead for the caller, record the call, and hand back the session the worker speaks from.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifySignature(process.env.VOICE_WORKER_SECRET ?? "", req.headers.get("x-timestamp") ?? "", raw, req.headers.get("x-signature") ?? "")) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  let b: { key?: unknown; from?: unknown; provider_call_id?: unknown };
  try { b = JSON.parse(raw); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  const key = String(b.key ?? "");
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(key)) return NextResponse.json({ error: "bad key" }, { status: 400 });

  const admin = createAdminClient();
  const { data: line } = await admin.from("inbound_lines").select("id, org_id, project_id, agent, active").eq("hook_key", key).maybeSingle();
  if (!line || !line.active) return NextResponse.json({ error: "no such line" }, { status: 404 });

  const gate = ((await admin.rpc("can_start_call", { p_org: line.org_id })).data ?? { allowed: false, reason: "unknown" }) as { allowed: boolean; reason: string };
  if (!gate.allowed) return NextResponse.json({ error: "not allowed", reason: gate.reason }, { status: 402 });

  const digits = String(b.from ?? "").replace(/\D/g, "");
  const caller = digits ? normalizePhone(`+${digits}`) : null;
  if (!caller) return NextResponse.json({ error: "caller number hidden or invalid" }, { status: 422 });

  // The caller becomes a lead of this project (an existing one is reused). They reached out to us, so they are not a cold contact.
  let { data: lead } = await admin.from("leads").select("id, status").eq("org_id", line.org_id).eq("project_id", line.project_id).eq("phone", caller).maybeSingle();
  if (!lead) {
    const { data: created, error } = await admin.from("leads").insert({ org_id: line.org_id, project_id: line.project_id, name: "Inbound caller", phone: caller, source: "inbound_call", consent_status: "granted" }).select("id, status").single();
    if (error || !created) return NextResponse.json({ error: "lead could not be saved" }, { status: 500 });
    lead = created;
  }

  const prepared = await prepareCallSession(admin, admin, lead.id, "project", { agent: line.agent, customerName: "" });
  if (!prepared.ok) return NextResponse.json({ error: prepared.error }, { status: 409 });

  const { data: call, error: callErr } = await admin.from("calls").insert({
    org_id: line.org_id, lead_id: lead.id, project_id: line.project_id, provider: "inbound", provider_call_id: String(b.provider_call_id ?? "").slice(0, 120) || null, status: "initiated", direction: "inbound",
  }).select("id").single();
  if (callErr || !call) return NextResponse.json({ error: "call could not be recorded" }, { status: 500 });

  return NextResponse.json({ ...prepared.session(call.id), inbound: true, customer_name: "" });
}
