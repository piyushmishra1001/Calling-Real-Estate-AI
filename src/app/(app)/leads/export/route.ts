import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { industryOfCategory, PROFILES, rawValue, statusWord } from "@/lib/industry-profiles";
import { words } from "@/components/ui";
import { toCsv } from "@/lib/lead-input";

export const dynamic = "force-dynamic";

/** Downloads the organisation's leads as CSV. Partner admins only; row-level security scopes the data. */
export async function GET() {
  const s = await getSession();
  if (!s || s.role !== "partner_admin") return new NextResponse("Not allowed", { status: 403 });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("leads")
    .select("name, phone, email, source, status, enquiry_type, preferred_config, preferred_location, budget, purchase_timeline, details, consent_status, next_follow_up_at, last_interaction_at, created_at, projects(name, category), profiles:assigned_to(full_name, email)")
    .order("created_at", { ascending: false })
    .limit(50_000);
  if (error) return new NextResponse("Could not export", { status: 500 });

  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);
  type Proj = { name: string; category: string | null };
  const rows = (data ?? []).map((l) => ({ l, p: one(l.projects as Proj | Proj[] | null), o: one(l.profiles as { full_name: string | null; email: string | null } | { full_name: string | null; email: string | null }[] | null) }));
  // One column per field of every industry present in the file, in the order first seen, so nothing is lost.
  const cols: { key: string; label: string; industry: string }[] = [];
  const seen = new Set<string>();
  for (const { p } of rows) {
    const ind = industryOfCategory(p?.category);
    if (seen.has(ind)) continue;
    seen.add(ind);
    for (const f of PROFILES[ind].fields) if (!cols.some((c) => c.key === f.key && c.label === f.label)) cols.push({ key: f.key, label: f.label, industry: ind });
  }
  const csv = toCsv(
    ["Name", "Phone", "Email", "Source", "Project", "Status", "Owner", ...cols.map((c) => c.label), "Consent", "Next follow-up", "Last interaction", "Created"],
    rows.map(({ l, p, o }) => {
      const ind = industryOfCategory(p?.category);
      const fields = PROFILES[ind].fields;
      return [l.name, l.phone, l.email, l.source, p?.name, statusWord(ind, l.status, words), o?.full_name ?? o?.email,
        ...cols.map((c) => { const f = fields.find((x) => x.key === c.key && x.label === c.label); return f ? rawValue(l, f) ?? "" : ""; }),
        l.consent_status, l.next_follow_up_at, l.last_interaction_at, l.created_at];
    }),
  );
  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "no-store",
    },
  });
}
