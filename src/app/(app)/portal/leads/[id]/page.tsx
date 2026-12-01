import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, LEAD_TONE, PageHeader, pretty } from "@/components/ui";
import { dt } from "@/lib/format";

export default async function PortalLead({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("client_viewer");
  const { id } = await params;
  const supabase = await createClient();
  const { data: lead } = await supabase.from("client_leads").select("*").eq("id", id).maybeSingle();
  if (!lead) notFound(); // not visible to this client (or does not exist)
  const { data: events } = await supabase.from("client_timeline").select("at, kind, from_status, to_status, detail").eq("lead_id", id).order("at", { ascending: false });
  const describe = (e: { kind: string; from_status: string | null; to_status: string | null; detail: string | null }) =>
    e.kind === "status_change" ? `Status changed from ${pretty(e.from_status ?? "new")} to ${pretty(e.to_status ?? "")}`
    : e.kind === "call" ? `AI call: ${e.detail}`
    : e.kind === "site_visit" ? `Site visit ${e.detail ? `(${pretty(e.detail)})` : ""}`
    : "AI call";
  return (
    <>
      <PageHeader title={lead.name} subtitle={`${lead.phone ?? ""}${lead.email ? " · " + lead.email : ""}`} actions={<Link href="/portal" className="text-sm underline">Back</Link>} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Lead">
          <dl className="space-y-2 text-sm">
            <div><dt className="text-xs text-slate-500">Status</dt><dd><Badge tone={LEAD_TONE[lead.status] ?? "slate"}>{pretty(lead.status)}</Badge></dd></div>
            {[["Source", lead.source], ["Looking for", lead.preferred_config], ["Preferred location", lead.preferred_location], ["Timeline", lead.purchase_timeline]].map(([k, v]) => v ? <div key={k as string}><dt className="text-xs text-slate-500">{k}</dt><dd>{String(v)}</dd></div> : null)}
            <div><dt className="text-xs text-slate-500">Next follow-up</dt><dd>{lead.next_follow_up_at ? dt(lead.next_follow_up_at) : "Not scheduled"}</dd></div>
          </dl>
        </Card>
        <div className="lg:col-span-2">
          <Card title="How the work is going">
            {(events ?? []).length === 0 ? <Empty>Nothing has happened on this lead yet.</Empty> : (
              <ol className="space-y-3 text-sm">
                {events!.map((e, i) => <li key={i} className="flex justify-between gap-3"><span>{describe(e)}</span><span className="shrink-0 text-xs text-slate-500">{dt(e.at)}</span></li>)}
              </ol>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
