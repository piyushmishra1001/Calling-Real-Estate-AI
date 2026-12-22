import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, words } from "@/components/ui";
import { dt } from "@/lib/format";

type Outcome = { outcome?: string; end_reason?: string; callback_requested?: { preferred_time?: string } | null; visit_requested?: { preferred_time?: string } | null } | null;

/** Every call the AI agent made for this business: who, when, how long, what happened. Customers never need to ask us. */
export default async function CallLogPage() {
  await requireRole("partner_admin", "partner_employee");
  const supabase = await createClient();
  const { data: calls } = await supabase
    .from("calls")
    .select("id, started_at, duration_seconds, provider, status, connected, outcome, leads(id, name, phone), projects(name)")
    .order("started_at", { ascending: false })
    .limit(300);
  const rows = calls ?? [];
  return (
    <>
      <PageHeader title="Call log" subtitle="Every call your AI agent has made, with what the customer said and what was agreed." />
      <Card>
        {rows.length === 0 ? <Empty>No calls yet. They appear here as soon as your agent starts calling.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left"><th>When</th><th>Lead</th><th>Project</th><th>Length</th><th>Result</th><th>Next step</th><th></th></tr></thead>
              <tbody>
                {rows.map((c) => {
                  const lead = Array.isArray(c.leads) ? c.leads[0] : c.leads;
                  const proj = Array.isArray(c.projects) ? c.projects[0] : c.projects;
                  const o = c.outcome as Outcome;
                  const next = o?.visit_requested?.preferred_time ? `Visit: ${o.visit_requested.preferred_time}` : o?.callback_requested?.preferred_time ? `Callback: ${o.callback_requested.preferred_time}` : "—";
                  return (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap">{dt(c.started_at)}</td>
                      <td><Link href={`/leads/${lead?.id}`} className="font-medium text-[var(--brand)]">{lead?.name}</Link><div className="text-xs text-slate-500">{lead?.phone}</div></td>
                      <td>{proj?.name}</td>
                      <td className="whitespace-nowrap">{c.duration_seconds}s</td>
                      <td><Badge tone={c.connected ? "green" : "slate"}>{c.provider === "browser_test" ? "Practice" : c.connected ? "Spoke" : words(c.status)}</Badge>{o?.outcome && <div className="mt-1 text-xs text-slate-500">{words(o.outcome)}</div>}</td>
                      <td>{next}</td>
                      <td><Link href={`/calls/${c.id}`} className="text-[var(--brand)]">Open</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
