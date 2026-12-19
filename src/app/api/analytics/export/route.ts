import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { csvEscape, parseFilters, OUTCOMES } from "@/lib/call-analytics";
import { loadRows } from "@/lib/call-analytics-data";

export const runtime = "nodejs";

/** The same filtered calls as the Analytics page, as a CSV. Costs are included for the Super Admin only. */
export async function GET(req: Request) {
  const s = await requireRole("super_admin", "partner_admin", "partner_employee");
  const sp = Object.fromEntries(new URL(req.url).searchParams.entries());
  const f = parseFilters(sp);
  const withCost = s.role === "super_admin";
  const { rows } = await loadRows(f, withCost);
  const supabase = await createClient();
  const [{ data: projects }, { data: orgs }] = await Promise.all([supabase.from("projects").select("id, name"), withCost ? supabase.from("organizations").select("id, name") : Promise.resolve({ data: [] as { id: string; name: string }[] })]);
  const pn = new Map((projects ?? []).map((p) => [p.id, p.name])), on = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  const head = ["Started (IST)", ...(withCost ? ["Client"] : []), "Project", "Answered", "Result", "Talk seconds", ...(withCost ? ["AI cost INR", "Telephony cost INR", "Total cost INR"] : [])];
  const lines = [head.join(",")];
  for (const r of rows) {
    const ist = new Date(new Date(r.at).getTime() + 5.5 * 3600_000).toISOString().replace("T", " ").slice(0, 19);
    lines.push([ist, ...(withCost ? [on.get(r.orgId) ?? ""] : []), r.isTest ? "Test calls" : pn.get(r.projectId ?? "") ?? "", r.answered ? "yes" : "no", OUTCOMES[r.outcome] ?? (r.outcome === "not_answered" ? "Not answered" : r.outcome), r.talk,
      ...(withCost ? [r.aiCost?.toFixed(2), r.telCost?.toFixed(2), r.cost?.toFixed(2)] : [])].map(csvEscape).join(","));
  }
  return new NextResponse(lines.join("\n"), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="calls-${new Date().toISOString().slice(0, 10)}.csv"` } });
}
