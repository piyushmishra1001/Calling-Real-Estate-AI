import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifySignature } from "@/lib/voice/worker-events";

export const runtime = "nodejs";

/**
 * The voice worker asks for one call's context when the carrier's audio connection arrives (signed, like the events route).
 * The context is handed over once and then removed from the call row, and only for a call that was placed in the last 10 minutes and has not ended.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const secret = process.env.VOICE_WORKER_SECRET ?? "";
  if (!verifySignature(secret, req.headers.get("x-timestamp") ?? "", raw, req.headers.get("x-signature") ?? "")) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  let callId = "";
  try { callId = String((JSON.parse(raw) as { call_id?: unknown }).call_id ?? ""); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }
  if (!/^[0-9a-f-]{36}$/i.test(callId)) return NextResponse.json({ error: "bad call id" }, { status: 400 });

  const admin = createAdminClient();
  const { data: call } = await admin.from("calls").select("id, outcome, ended_at, started_at").eq("id", callId).maybeSingle();
  const outcome = (call?.outcome ?? {}) as Record<string, unknown>;
  const session = outcome.worker_session;
  if (!call || call.ended_at || !session || Date.now() - new Date(String(call.started_at)).getTime() > 10 * 60_000) return NextResponse.json({ error: "no session" }, { status: 404 });
  const { worker_session: _used, ...rest } = outcome;
  void _used;
  await admin.from("calls").update({ outcome: rest }).eq("id", callId);
  return NextResponse.json(session);
}
