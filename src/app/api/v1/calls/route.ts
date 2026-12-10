import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/lib/api-keys";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(req: Request) {
  const auth = await authenticateApiKey(req);
  if (!auth) return NextResponse.json({ error: "Invalid or missing API key." }, { status: 401 });
  const url = new URL(req.url);
  const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 50));
  let q = createAdminClient().from("calls").select("id, lead_id, project_id, campaign_id, status, connected, started_at, ended_at, duration_seconds, outcome").eq("org_id", auth.orgId).or("provider.is.null,provider.neq.browser_test").order("started_at", { ascending: false }).limit(limit);
  const since = url.searchParams.get("since");
  if (since && !Number.isNaN(Date.parse(since))) q = q.gte("started_at", since);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: "Could not load calls." }, { status: 500 });
  const calls = (data ?? []).map((c) => { const o = (c.outcome ?? {}) as Record<string, unknown>; return { ...c, outcome: { result: o.outcome ?? null, end_reason: o.end_reason ?? null } }; });
  return NextResponse.json({ calls }, { headers: { "cache-control": "no-store" } });
}
