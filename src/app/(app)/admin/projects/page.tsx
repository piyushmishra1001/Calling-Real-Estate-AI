import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { IndustryProductFields } from "@/components/industry-product-fields";
import { industryOf, industryLabel } from "@/lib/product-industries";
import { ActionForm } from "@/components/simple-form";
import { Pop } from "@/components/pop";
import { Badge, Card, Empty, PageHeader, btn } from "@/components/ui";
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
      <PageHeader title="Products & projects" subtitle="Create products or services, assign them to partners and approve agent knowledge."
        actions={<Pop label="Add a product" title="New product, service or project" className={btn} icon="ri-add-line"><ActionForm action={createProject} submit="Create & continue" className="space-y-5"><IndustryProductFields/></ActionForm></Pop>} />
      <Card>
        {(projects ?? []).length === 0 ? <Empty>No projects yet.</Empty> : (
          <div className="overflow-x-auto"><table className="stack">
            <thead><tr><th>Product or project</th><th>Industry</th><th>Client / brand</th><th>Location</th><th className="text-right">Partners</th><th>Knowledge</th></tr></thead>
            <tbody>
            {projects!.map((p) => {
              const approved = (kbs ?? []).some((k) => k.project_id === p.id && k.status === "approved");
              const pending = (kbs ?? []).filter((k) => k.project_id === p.id && k.status === "pending_review").length;
              return (
                <tr key={p.id}>
                  <td><Link href={`/admin/projects/${p.id}`} className="font-medium text-[var(--brand)]">{p.name}</Link></td>
                  <td data-label="Industry">{industryLabel(industryOf(p.category))}</td>
                  <td data-label="Client / brand">{p.developer ?? "—"}</td>
                  <td data-label="Location">{p.location ?? "—"}</td>
                  <td data-label="Partners" className="text-right">{(assigns ?? []).filter((a) => a.project_id === p.id).length}</td>
                  <td data-label="Knowledge"><span className="inline-flex flex-wrap gap-1.5"><Badge tone={approved ? "green" : "slate"}>{approved ? "Ready" : "Not trained"}</Badge>{pending > 0 && <Badge tone="amber">{pending} to review</Badge>}</span></td>
                </tr>
              );
            })}
            </tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
