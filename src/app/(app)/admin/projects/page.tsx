import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { IndustryProductFields } from "@/components/industry-product-fields";
import { industryOf, industryLabel } from "@/lib/product-industries";
import { ActionForm } from "@/components/simple-form";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";
import { createProject } from "../actions";

export default async function AdminProjectsPage() {
  await requireRole("super_admin");
  const supabase = await createClient();
  const [{ data: projects }, { data: assigns }, { data: kbs }] = await Promise.all([
    supabase.from("projects").select("id, name, developer, location, category").order("created_at", { ascending: false }),
    supabase.from("project_assignments").select("project_id"),
    supabase.from("project_kb_versions").select("project_id, status"),
  ]);
  return (
    <>
      <PageHeader title="Products & projects" subtitle="Create products or services, assign them to partners and approve agent knowledge." />
      <Card title="New product, service or project">
        <ActionForm action={createProject} submit="Create & continue" className="space-y-5"><IndustryProductFields/></ActionForm>
      </Card>
      <div className="mt-6"><Card title="Your products and projects">
        {(projects ?? []).length === 0 ? <Empty>No projects yet.</Empty> : (
          <ul className="divide-y divide-slate-100 text-sm">
            {projects!.map((p) => {
              const approved = (kbs ?? []).some((k) => k.project_id === p.id && k.status === "approved");
              const pending = (kbs ?? []).filter((k) => k.project_id === p.id && k.status === "pending_review").length;
              return (
                <li key={p.id} className="flex items-center justify-between py-2">
                  <div><Link href={`/admin/projects/${p.id}`} className="font-medium text-[var(--brand)]">{p.name}</Link><div className="text-xs text-slate-500">{industryLabel(industryOf(p.category))} · {p.developer} · {p.location} · assigned to {(assigns ?? []).filter((a) => a.project_id === p.id).length} partner(s)</div></div>
                  <div className="flex gap-2">{pending > 0 && <Badge tone="amber">{pending} to review</Badge>}<Badge tone={approved ? "green" : "slate"}>{approved ? "Knowledge ready" : "Not trained"}</Badge></div>
                </li>
              );
            })}
          </ul>
        )}
      </Card></div>
    </>
  );
}
