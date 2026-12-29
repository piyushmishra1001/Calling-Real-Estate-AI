import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Where one call stands right now, for the person who started it. Plain words only: nothing from the carrier is passed through raw. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "sign in" }, { status: 401 });
  let { data: call } = await supabase.from("calls").select("id, status, connected, duration_seconds, ended_at, outcome").eq("id", id).maybeSingle(); // row security
  if (!call) { // a platform owner may follow any client's call
    const { data: p } = await supabase.from("profiles").select("role").eq("id", auth.user.id).maybeSingle();
    if (p?.role === "super_admin") ({ data: call } = await createAdminClient().from("calls").select("id, status, connected, duration_seconds, ended_at, outcome").eq("id", id).maybeSingle());
  }
  if (!call) return NextResponse.json({ error: "not found" }, { status: 404 });
  const o = (call.outcome ?? {}) as Record<string, unknown>;
  const f = (o.carrier_fields ?? {}) as Record<string, unknown>;
  const cause = String(f.HangupCause ?? o.carrier_error ?? "").slice(0, 60);
  let state: "dialling" | "talking" | "done" | "not_answered" | "rejected" | "failed";
  if (call.status === "failed" || o.error === "carrier_refused") state = "failed";
  else if (call.status === "initiated" || call.status === "ringing") state = "dialling"; // placed, not answered yet
  else if (call.status === "in_progress") state = "talking"; // the voice session only starts once the phone is picked up
  else if (call.connected || call.status === "completed") state = "done";
  else if (/REJECT/i.test(cause)) state = "rejected";
  else state = "not_answered";
  return NextResponse.json({ state, seconds: call.duration_seconds ?? 0, cause });
}
