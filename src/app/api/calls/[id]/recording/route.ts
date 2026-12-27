import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PlivoProvider, type PlivoCreds } from "@/lib/telephony/provider";
import { decryptJson } from "@/lib/telephony/crypto";

/** Plays a call recording to someone who may see that call. The carrier's link is never given to the browser. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const supabase = await createClient();
  const { data: call } = await supabase.from("calls").select("id, org_id, recording_url").eq("id", id).maybeSingle(); // row security: only calls this person may see
  if (!call?.recording_url) return NextResponse.json({ error: "no recording" }, { status: 404 });
  const admin = createAdminClient();
  const { data: tel } = await admin.from("org_telephony").select("provider, credentials_enc").eq("org_id", call.org_id).maybeSingle();
  if (tel?.provider !== "plivo" || !tel.credentials_enc) return NextResponse.json({ error: "recording unavailable" }, { status: 404 });
  const upstream = await new PlivoProvider(decryptJson<PlivoCreds>(tel.credentials_enc)).fetchRecording(call.recording_url, req.headers.get("range"));
  if (!upstream?.body) return NextResponse.json({ error: "recording unavailable" }, { status: 502 });
  const h = new Headers({ "content-type": upstream.headers.get("content-type") ?? "audio/mpeg", "cache-control": "private, max-age=300", "accept-ranges": "bytes" });
  for (const k of ["content-length", "content-range"]) { const v = upstream.headers.get(k); if (v) h.set(k, v); }
  return new Response(upstream.body, { status: upstream.status, headers: h });
}
