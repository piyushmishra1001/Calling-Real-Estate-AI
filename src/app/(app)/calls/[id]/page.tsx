import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, PageHeader, words } from "@/components/ui";
import { dt } from "@/lib/format";

type Turn = { speaker?: string; text?: string };
type Outcome = { outcome?: string; end_reason?: string; callback_requested?: { reason?: string; preferred_time?: string } | null; visit_requested?: { preferred_time?: string } | null } | null;

export default async function CallDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("partner_admin", "partner_employee");
  const { id } = await params;
  const supabase = await createClient();
  const { data: c } = await supabase.from("calls").select("id, direction, started_at, duration_seconds, provider, status, connected, transcript, outcome, recording_url, leads(id, name, phone), projects(name)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const lead = Array.isArray(c.leads) ? c.leads[0] : c.leads;
  const proj = Array.isArray(c.projects) ? c.projects[0] : c.projects;
  const o = c.outcome as Outcome;
  const turns = (Array.isArray(c.transcript) ? c.transcript : []) as Turn[];
  return (
    <>
      <PageHeader title={`${c.direction === "inbound" ? "Inbound call from" : "Call with"} ${lead?.name ?? "lead"}`} subtitle={`${dt(c.started_at)} · ${c.duration_seconds}s · ${proj?.name ?? ""}`} />
      <div className="mb-4 flex flex-wrap gap-2"><Badge tone={c.connected ? "green" : "slate"}>{c.provider === "browser_test" ? "Practice" : c.connected ? "Spoke" : words(c.status)}</Badge>{o?.outcome && <Badge>{words(o.outcome)}</Badge>}<Link href={lead?.id ? `/leads/${lead.id}` : "/leads"} className="text-sm text-[var(--brand)]">Open lead</Link><Link href="/calls" className="text-sm text-[var(--brand)]">Back to call log</Link></div>
      {(o?.callback_requested || o?.visit_requested || o?.end_reason) && (
        <div className="mb-4"><Card title="What was agreed">
          <ul className="space-y-1 text-sm">
            {o?.callback_requested && <li><b>Callback:</b> {o.callback_requested.preferred_time}{o.callback_requested.reason ? ` · ${o.callback_requested.reason}` : ""}</li>}
            {o?.visit_requested && <li><b>Visit:</b> {o.visit_requested.preferred_time}</li>}
            {o?.end_reason && <li><b>Summary:</b> {o.end_reason}</li>}
          </ul>
        </Card></div>
      )}
      {c.recording_url && <div className="mb-4"><Card title="Recording"><audio controls preload="none" src={`/api/calls/${c.id}/recording`} className="w-full" /></Card></div>}
      <Card title="Conversation">
        {turns.length === 0 ? <p className="text-sm text-slate-500">No transcript was saved for this call.</p> : (
          <ul className="space-y-3 text-sm">
            {turns.map((t, i) => {
              const agent = !!t.speaker && ["riya", "arjun", "meera", "agent", "assistant"].includes(t.speaker);
              return <li key={i} className={agent ? "" : "pl-6"}><span className="text-xs font-semibold uppercase tracking-wide text-slate-500">{agent ? "Agent" : "Customer"}</span><p className="break-words">{t.text}</p></li>;
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
