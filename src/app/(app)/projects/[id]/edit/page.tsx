import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/simple-form";
import { Card, Notice, PageHeader, btnGhost, input, label } from "@/components/ui";
import { updateProject } from "./actions";

export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole("partner_admin");
  const { id } = await params;
  const supabase = await createClient();
  const { data: p } = await supabase.from("projects").select("id, name, developer, location, category, configurations, possession, site_visit_address").eq("id", id).maybeSingle();
  if (!p) notFound();
  const generic = String(p.category ?? "").startsWith("industry:");
  return (
    <>
      <PageHeader title={`Edit ${p.name}`} subtitle="Fix the company name or other details. Riya says the company name on every call, so check it here." actions={<Link href="/projects" className={btnGhost}>Back to projects</Link>} />
      <div className="max-w-2xl space-y-6">
        <Notice tone="blue">The company name is what Riya says when she introduces herself (“this is Riya from …”). To change how she talks or her first line, use “Train how Riya talks” on the project card.</Notice>
        <Card>
          <ActionForm action={updateProject} submit="Save changes">
            <input type="hidden" name="project_id" value={p.id} />
            <div><label className={label} htmlFor="developer">Company / client name (spoken on calls)</label><input id="developer" name="developer" defaultValue={p.developer ?? ""} maxLength={120} className={input} /></div>
            <div><label className={label} htmlFor="name">Product, service or project name</label><input id="name" name="name" required defaultValue={p.name} maxLength={120} className={input} /></div>
            <div><label className={label} htmlFor="location">Location</label><input id="location" name="location" defaultValue={p.location ?? ""} maxLength={120} className={input} /></div>
            {!generic && <>
              <div><label className={label} htmlFor="configurations">Configurations (comma separated)</label><input id="configurations" name="configurations" defaultValue={(p.configurations ?? []).join(", ")} className={input} /></div>
              <div><label className={label} htmlFor="possession">Possession</label><input id="possession" name="possession" defaultValue={p.possession ?? ""} maxLength={120} className={input} /></div>
              <div><label className={label} htmlFor="site_visit_address">Where visitors go</label><input id="site_visit_address" name="site_visit_address" defaultValue={p.site_visit_address ?? ""} maxLength={300} className={input} /></div>
            </>}
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
