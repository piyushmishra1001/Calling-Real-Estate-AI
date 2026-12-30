import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { liveState } from "@/lib/call-state";

/** Public: lets a website visitor see whether their "call me now" call was picked up. Only calls to website visitors, and only the state, nothing else. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ error: "not found" }, { status: 404 });
  const admin = createAdminClient();
  const { data: call } = await admin.from("calls").select("status, connected, outcome, lead_id").eq("id", id).maybeSingle();
  if (!call) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { data: lead } = await admin.from("leads").select("source").eq("id", call.lead_id).maybeSingle();
  if (lead?.source !== "website_callback") return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ state: liveState(call).state }, { headers: { "Cache-Control": "no-store" } });
}
