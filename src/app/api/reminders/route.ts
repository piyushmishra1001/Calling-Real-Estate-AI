import { industryOfCategory, profileFor } from "@/lib/industry-profiles";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

/** What the signed-in team member should be reminded about right now: callbacks due within 10 minutes (or overdue) and visits starting within 30 minutes. */
export async function GET() {
  const s = await getSession();
  if (!s || !(s.role === "partner_admin" || s.role === "partner_employee")) return NextResponse.json({ items: [] });
  const supabase = await createClient();
  const now = Date.now();
  const iso = (ms: number) => new Date(ms).toISOString();
  const [{ data: cbs }, { data: visits }] = await Promise.all([
    supabase.from("callback_tasks").select("id, due_at, notes, leads(id, name, phone)").eq("status", "open").not("due_at", "is", null).lte("due_at", iso(now + 10 * 60_000)).order("due_at").limit(10),
    supabase.from("site_visits").select("id, scheduled_at, leads(id, name, phone), projects(name, category)").eq("status", "confirmed").gte("scheduled_at", iso(now - 15 * 60_000)).lte("scheduled_at", iso(now + 30 * 60_000)).order("scheduled_at").limit(10),
  ]);
  const noun = (c: string | null | undefined) => profileFor(industryOfCategory(c)).appointment?.name ?? "Appointment";
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v);
  const items = [
    ...(cbs ?? []).map((t) => { const l = one(t.leads); return { key: `cb:${t.id}:${t.due_at}`, kind: "callback", title: `Call back ${l?.name ?? "lead"}`, detail: [l?.phone, t.notes].filter(Boolean).join(" · "), when: t.due_at, href: "/tasks" }; }),
    ...(visits ?? []).map((v) => { const l = one(v.leads); const p = one(v.projects); return { key: `visit:${v.id}:${v.scheduled_at}`, kind: "visit", noun: noun(p?.category), title: `${noun(p?.category)} with ${l?.name ?? "lead"}`, detail: [p?.name, l?.phone].filter(Boolean).join(" · "), when: v.scheduled_at, href: "/visits" }; }),
  ];
  return NextResponse.json({ items }, { headers: { "cache-control": "no-store" } });
}
