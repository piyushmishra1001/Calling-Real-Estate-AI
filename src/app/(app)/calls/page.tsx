import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { LiveCalls } from "@/components/live-calls";
import { Badge, Card, Empty, PageHeader, Pager, btnRow, words } from "@/components/ui";
import { dt } from "@/lib/format";

type Outcome = { outcome?: string; end_reason?: string; callback_requested?: { preferred_time?: string } | null; visit_requested?: { preferred_time?: string } | null } | null;

/** Every call the AI agent made for this business: who, when, how long, what happened. Customers never need to ask us. */
const PAGE = 20;

export default async function CallLogPage({ searchParams }: { searchParams: Promise<{ page?: string; dir?: string }> }) {
  await requireRole("partner_admin", "partner_employee");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const dir = sp.dir === "inbound" || sp.dir === "outbound" ? sp.dir : "";
  const supabase = await createClient();
  let query = supabase
    .from("calls")
    .select("id, direction, started_at, duration_seconds, provider, status, connected, outcome, recording_url, leads(id, name, phone), projects(name)", { count: "exact" })
    .order("started_at", { ascending: false });
  if (dir) query = query.eq("direction", dir);
  const { data: calls, count } = await query.range((page - 1) * PAGE, page * PAGE - 1);
  const rows = calls ?? [];
  return (
    <>
      <PageHeader title="Call log" subtitle="Every call your AI agent has made, with what the customer said and what was agreed." />
      <div className="mb-4"><LiveCalls supabase={supabase} /></div>
      <div className="mb-3 flex gap-2 text-sm">
        {([["", "All calls"], ["inbound", "Inbound"], ["outbound", "Outbound"]] as const).map(([v, label]) => (
          <Link key={v} href={v ? `/calls?dir=${v}` : "/calls"} className={"rounded-lg border px-3 py-1.5 " + (dir === v ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]" : "border-[var(--border-subtle)] text-[var(--text-title)]")}>{label}</Link>
        ))}
      </div>
      <Card>
        {rows.length === 0 ? <Empty>No calls yet. They appear here as soon as your agent starts calling.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left"><th>When</th><th>Lead</th><th>Project</th><th>Length</th><th>Result</th><th>Next step</th><th>Recording</th><th></th></tr></thead>
              <tbody>
                {rows.map((c) => {
                  const lead = Array.isArray(c.leads) ? c.leads[0] : c.leads;
                  const proj = Array.isArray(c.projects) ? c.projects[0] : c.projects;
                  const o = c.outcome as Outcome;
                  const next = o?.visit_requested?.preferred_time ? `Visit: ${o.visit_requested.preferred_time}` : o?.callback_requested?.preferred_time ? `Callback: ${o.callback_requested.preferred_time}` : "—";
                  return (
                    <tr key={c.id}>
                      <td>{dt(c.started_at)}{c.direction === "inbound" && <span className="t-sub">Inbound</span>}</td>
                      <td><Link href={`/leads/${lead?.id}`} className="font-medium text-[var(--brand)]">{lead?.name}</Link><span className="t-sub nowrap">{lead?.phone}</span></td>
                      <td>{proj?.name}</td>
                      <td className="nowrap">{c.duration_seconds}s</td>
                      <td className="badge-cell"><Badge tone={c.connected ? "green" : "slate"}>{c.provider === "browser_test" ? "Practice" : c.connected ? "Spoke" : words(c.status)}</Badge>{o?.outcome && <span className="t-sub">{words(o.outcome)}</span>}</td>
                      <td className="min-w-[10rem]">{next}</td>
                      <td className="nowrap">{c.recording_url ? <audio controls preload="none" src={`/api/calls/${c.id}/recording`} className="h-8 w-44" /> : "—"}</td>
                      <td className="acts"><div><Link href={`/calls/${c.id}`} className={btnRow}>Open</Link></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Pager page={page} pageSize={PAGE} total={count ?? 0} href={(p) => `/calls?${dir ? `dir=${dir}&` : ""}page=${p}`} />
    </>
  );
}
