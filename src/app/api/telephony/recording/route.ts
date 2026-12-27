import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { statusKeyValid } from "@/lib/telephony/provider";

/** Plivo posts here when a recording is ready. Same per-call secret link as the status callback. */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const callId = url.searchParams.get("call") ?? "";
  if (!/^[0-9a-f-]{36}$/.test(callId) || !statusKeyValid(process.env.VOICE_WORKER_SECRET ?? "", callId, url.searchParams.get("k") ?? "")) {
    return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  }
  const ct = req.headers.get("content-type") ?? "";
  const raw = await req.text();
  let p: Record<string, string> = {};
  try { p = ct.includes("json") ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw)); } catch { return NextResponse.json({ error: "bad body" }, { status: 400 }); }
  const recordUrl = String(p.record_url ?? p.RecordUrl ?? p.recording_url ?? "");
  if (!/^https:\/\//.test(recordUrl)) return NextResponse.json({ error: "no recording address" }, { status: 422 });
  const secs = Math.round(Number(p.recording_duration ?? p.RecordingDuration ?? 0)) || null;
  const admin = createAdminClient();
  const { data: call } = await admin.from("calls").select("id, provider").eq("id", callId).maybeSingle();
  if (!call || call.provider !== "plivo") return NextResponse.json({ error: "unknown call" }, { status: 404 });
  const { error } = await admin.from("calls").update({ recording_url: recordUrl, recording_seconds: secs }).eq("id", callId);
  return error ? NextResponse.json({ error: "could not save" }, { status: 500 }) : NextResponse.json({ ok: true });
}
