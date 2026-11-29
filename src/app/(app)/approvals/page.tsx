import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { dt } from "@/lib/format";
import { loadApprovals, waitingLabel, type Group } from "@/lib/approvals";

const GROUPS: Group[] = ["super_admin", "partner_team", "invitee"];
const STEPS: [string, string][] = [
  ["Facts are added", "The Super Admin types the facts from the brochure."],
  ["Submitted for review", "A second look: the facts are checked against the source."],
  ["Approved", "The Super Admin approves. Who and when is recorded."],
  ["Riya can call", "Only approved facts are ever given to Riya."],
];

export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ on?: string }> }) {
  const s = await requireRole("super_admin", "partner_admin", "partner_employee");
  const { on } = await searchParams;
  const supabase = await createClient();
  const all = await loadApprovals(supabase, s.role);
  const filter = GROUPS.find((g) => g === on);
  const shown = filter ? all.filter((i) => i.group === filter) : all;
  const count = (g: Group) => all.filter((i) => i.group === g).length;

  return (
    <>
      <PageHeader title="Approvals" subtitle="What is waiting, and whose turn it is." />

      <Card title="How approval works">
        <ol className="grid gap-3 sm:grid-cols-4">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="rounded-[10px] border border-[var(--border-default)] p-3 text-sm">
              <div className="mb-1 flex items-center gap-2 font-medium"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--brand-soft)] text-xs text-[var(--brand)]">{i + 1}</span>{t}</div>
              <p className="text-xs text-slate-600">{d}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-slate-600">Site visits follow a similar rule: the AI only <em>requests</em> a visit, and a person on the partner team confirms it. Invitations wait for the invited person to accept.</p>
      </Card>

      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter by whose turn">
        <Link href="/approvals" className={`rounded-full border px-3 py-1.5 text-sm ${!filter ? "border-[var(--brand)] bg-[var(--brand-soft)] font-medium text-[var(--brand)]" : "border-[var(--border-default)] bg-white"}`}>All ({all.length})</Link>
        {GROUPS.map((g) => (
          <Link key={g} href={`/approvals?on=${g}`} className={`rounded-full border px-3 py-1.5 text-sm ${filter === g ? "border-[var(--brand)] bg-[var(--brand-soft)] font-medium text-[var(--brand)]" : "border-[var(--border-default)] bg-white"}`}>
            Waiting on {waitingLabel(g, s.role)} ({count(g)})
          </Link>
        ))}
      </div>

      <div className="mt-4"><Card title={filter ? `Waiting on ${waitingLabel(filter, s.role)}` : "Everything pending"}>
        {shown.length === 0 ? <Empty>Nothing is waiting. You are all caught up.</Empty> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {shown.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><Badge tone="slate">{i.kind}</Badge><Link href={i.href} className="font-medium text-indigo-700">{i.title}</Link></div>
                  <div className="mt-1">{i.status}</div>
                  <div className="text-xs text-slate-500">{i.note}{i.since ? ` Since ${dt(i.since)}.` : ""}</div>
                </div>
                <div className="flex items-center gap-2"><Badge tone="amber">Waiting on {waitingLabel(i.group, s.role)}</Badge><Link href={i.href} className="text-sm font-medium text-indigo-700">Open</Link></div>
              </li>
            ))}
          </ul>
        )}
      </Card></div>
    </>
  );
}
