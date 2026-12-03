import Link from "next/link";
import { requireCalling } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, btn, words } from "@/components/ui";
import { dt } from "@/lib/format";

const TONE: Record<string, "green" | "amber" | "red" | "slate" | "blue"> = { draft: "slate", running: "green", paused: "amber", stopped: "slate", completed: "blue" };

export default async function CampaignsPage() {
  await requireCalling("partner_admin");
  const supabase = await createClient();
  const { data: campaigns } = await supabase.from("campaigns").select("id, name, status, created_at, projects(name)").order("created_at", { ascending: false });
  return (
    <>
      <PageHeader title="AI calling" subtitle="Each round is a group of leads that Riya calls for one project." actions={<Link href="/campaigns/new" className={btn}>Start a calling round</Link>} />
      <Card>
        {(campaigns ?? []).length === 0 ? <Empty>No calling rounds yet. <Link href="/campaigns/new" className="font-medium text-[var(--brand)] underline">Click here to start your first one</Link>.</Empty> : (
          <table className="stack w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500"><th className="pb-2">Round</th><th>Project</th><th>Status</th><th>Started</th></tr></thead>
            <tbody>
              {campaigns!.map((c) => { const p = Array.isArray(c.projects) ? c.projects[0] : c.projects; return (
                <tr key={c.id} className="border-t border-slate-100"><td className="py-2"><Link href={`/campaigns/${c.id}`} className="font-medium text-[var(--brand)]">{c.name}</Link></td><td data-label="Project">{p?.name}</td><td data-label="Status"><Badge tone={TONE[c.status]}>{words(c.status)}</Badge></td><td data-label="Started" className="text-slate-500">{dt(c.created_at)}</td></tr>
              ); })}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
