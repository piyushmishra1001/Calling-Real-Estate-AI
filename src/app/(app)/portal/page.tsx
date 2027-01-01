import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, LEAD_TONE, PageHeader, Stat, words } from "@/components/ui";
import { dt } from "@/lib/format";

// Client view. Reads ONLY the three client_* views; the database decides which projects are visible.
export default async function PortalPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  await requireRole("client_viewer");
  const { project } = await searchParams;
  const supabase = await createClient();
  const [{ data: projects }, { data: leads }] = await Promise.all([
    supabase.from("client_projects").select("id, name, location").order("name"),
    supabase.from("client_leads").select("id, project_id, name, status, source, last_interaction_at, next_follow_up_at, created_at").order("created_at", { ascending: false }).limit(500),
  ]);
  const names = new Map((projects ?? []).map((p) => [p.id, p.name]));
  const shown = (leads ?? []).filter((l) => !project || l.project_id === project);
  const counts = new Map<string, number>();
  for (const l of shown) counts.set(l.status, (counts.get(l.status) ?? 0) + 1);
  return (
    <>
      <PageHeader title="Your projects" subtitle="Every lead on your project and how the work on it is going." />
      {(projects ?? []).length === 0 ? (
        <Card><Empty>No project has been shared with you yet. Ask your account manager.</Empty></Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap gap-2 text-sm">
            <Link href="/portal" className={`rounded-full border px-3 py-1 ${!project ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-slate-200"}`}>All</Link>
            {projects!.map((p) => (
              <Link key={p.id} href={`/portal?project=${p.id}`} className={`rounded-full border px-3 py-1 ${project === p.id ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-slate-200"}`}>{p.name}</Link>
            ))}
          </div>
          <div className="mb-4 strip">
            <Stat label="Leads" value={shown.length} />
            {[...counts.entries()].slice(0, 3).map(([k, v]) => <Stat key={k} label={words(k)} value={v} />)}
          </div>
          <Card title="Leads">
            {shown.length === 0 ? <Empty>No leads yet.</Empty> : (
              <table className="stack">
                <thead><tr><th>Lead</th><th>Project</th><th>Status</th><th>Last activity</th></tr></thead>
                <tbody>
                {shown.map((l) => (
                  <tr key={l.id}>
                    <td><Link href={`/portal/leads/${l.id}`} className="font-medium text-[var(--brand)]">{l.name}</Link></td>
                    <td data-label="Project">{names.get(l.project_id)}</td>
                    <td data-label="Status"><Badge tone={LEAD_TONE[l.status] ?? "slate"}>{words(l.status)}</Badge></td>
                    <td data-label="Last activity">{l.last_interaction_at ? dt(l.last_interaction_at) : "None yet"}</td>
                  </tr>
                ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </>
  );
}
