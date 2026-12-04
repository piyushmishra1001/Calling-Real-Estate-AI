import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { ActionForm } from "@/components/simple-form";
import { addProject } from "./actions";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, input, label } from "@/components/ui";

export default async function ProjectsPage() {
  const session = await requireRole("partner_admin", "partner_employee");
  const supabase = await createClient();
  const [{ data: projects }, { data: kbs }] = await Promise.all([
    supabase.from("projects").select("id, name, developer, location, category, configurations, possession, site_visit_address, status").order("name"),
    supabase.from("project_kb_versions").select("project_id, version, facts, faqs"), // RLS: approved versions only
  ]);
  const kbByProject = new Map((kbs ?? []).map((k) => [k.project_id, k]));
  return (
    <>
      <PageHeader title="Products & projects" subtitle="Manage each client’s products, services and property projects separately." />
      {session.role === "partner_admin" && (
        <div className="mb-6">
          <Card title="Add a product, service or project">
            <ActionForm action={addProject} submit="Create & continue" className="grid gap-3 sm:grid-cols-2">
              <div><label className={label}>Product or project name</label><input name="name" required className={input} placeholder="e.g. ACCA, Personal Loan, Sunrise Heights" /></div>
              <div><label className={label}>Industry</label><select name="industry" className={input} defaultValue="real_estate">{[["real_estate","Real estate"],["education","Education"],["finance","Financial services"],["support","Customer support"],["retail","Retail / e-commerce"],["recruitment","Recruitment"],["healthcare","Healthcare appointments"],["other","Other products / services"]].map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></div>
              <div><label className={label}>Location</label><input name="location" className={input} placeholder="Optional" /></div>
              <div><label className={label}>Client / brand / developer</label><input name="developer" className={input} placeholder="Required for non-property products" /></div>
              <details className="sm:col-span-2"><summary className="cursor-pointer text-sm font-medium">Enter knowledge manually (optional)</summary><div className="mt-3"><label className={label}>Approved product information</label><textarea name="product_info" rows={5} maxLength={10000} className={input} placeholder="What the product does, eligibility, pricing, FAQs, and who handles follow-ups. Do not include customer personal data."/><label className="mt-2 flex gap-2 text-sm"><input type="checkbox" name="verified"/>I confirm these product facts are accurate and authorized for customer conversations.</label></div></details>
            </ActionForm>
          </Card>
        </div>
      )}
      {/* BROCHURE_UPLOAD_SLOT: the "Upload a brochure" card is added here by the brochure feature. */}
      {(projects ?? []).length === 0 ? <Card><Empty>No projects yet.{session.role === "partner_admin" ? " Add your first one above, then add leads to it." : " Your admin will add one soon."}</Empty></Card> : (
        <div className="grid gap-4 md:grid-cols-2">
          {projects!.map((p) => {
            const kb = kbByProject.get(p.id);
            const generic = p.category?.startsWith("industry:");
            return (
              <Card key={p.id} title={p.name} action={session.callingEnabled ? (kb ? <Badge tone="green">Riya is ready</Badge> : <Badge tone="amber">Riya needs the facts</Badge>) : undefined}>
                <dl className="space-y-1 text-sm text-slate-700">
                  <div><dt className="inline text-slate-500">Client / brand: </dt><dd className="inline">{p.developer ?? "—"}</dd></div>
                  <div><dt className="inline text-slate-500">Location: </dt><dd className="inline">{p.location ?? "—"}</dd></div>
                  {generic ? <div><dt className="inline text-slate-500">Industry: </dt><dd className="inline">{p.category!.slice(9).replace(/_/g," ")}</dd></div> : <>
                  <div><dt className="inline text-slate-500">Configurations: </dt><dd className="inline">{p.configurations?.join(", ") || "—"}</dd></div>
                  <div><dt className="inline text-slate-500">Possession: </dt><dd className="inline">{p.possession ?? "—"}</dd></div>
                  <div><dt className="inline text-slate-500">Where visitors go: </dt><dd className="inline">{p.site_visit_address ?? "—"}</dd></div></>}
                </dl>
                {session.role === "partner_admin" && (
                  <p className="mt-3 text-sm">{kb ? <Link href={`/projects/${p.id}/brochure`} className="font-medium text-[var(--brand)] underline">Update knowledge (PDF)</Link> : <><span className="text-amber-700">Riya needs to learn this project. </span><Link href={`/projects/${p.id}/brochure`} className="font-medium text-[var(--brand)] underline">Upload PDF to train agent</Link></>}</p>
                )}
                {session.callingEnabled && !kb && session.role === "partner_employee" && <p className="mt-3 text-xs text-amber-700">Riya cannot call for this project yet. Your admin needs to upload its product document.</p>}
                {session.callingEnabled && kb && (
                  <details className="mt-3"><summary className="cursor-pointer text-xs text-[var(--brand)]">Approved product knowledge</summary>
                    <ul className="mt-2 list-disc pl-5 text-xs text-slate-700">
                      {Object.entries(kb.facts as Record<string, string>).map(([k, v]) => <li key={k}><strong>{k}:</strong> {String(v)}</li>)}
                    </ul>
                  </details>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
