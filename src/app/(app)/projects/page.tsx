import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { IndustryProductFields } from "@/components/industry-product-fields";
import { industryOf, industryLabel } from "@/lib/product-industries";
import { ActionForm } from "@/components/simple-form";
import { addProject, deleteProject, setProjectAgent } from "./actions";
import { DeleteButton } from "@/components/delete-button";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader } from "@/components/ui";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const session = await requireRole("partner_admin", "partner_employee");
  const supabase = await createClient();
  const [{ data: projects }, { data: kbs }] = await Promise.all([
    supabase.from("projects").select("id, name, developer, location, category, configurations, possession, site_visit_address, status").order("name"),
    supabase.from("project_kb_versions").select("project_id, version, facts, faqs"), // RLS: approved versions only
  ]);
  const tally = async (table: string) => { const m = new Map<string, number>(); for (const r of (await supabase.from(table).select("project_id").limit(20000)).data ?? []) m.set(r.project_id, (m.get(r.project_id) ?? 0) + 1); return m; };
  const [leadN, campN, callN] = await Promise.all([tally("leads"), tally("campaigns"), tally("calls")]);
  const agentByProject = new Map(((await supabase.from("agent_training").select("project_id, agent")).data ?? []).map((a) => [a.project_id, a.agent as string]));
  const kbByProject = new Map((kbs ?? []).map((k) => [k.project_id, k]));
  return (
    <>
      <PageHeader title="Products & projects" subtitle="Manage each client’s products, services and property projects separately." />
      {notice && <p role="status" className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">{notice.slice(0, 300)}</p>}
      {session.role === "partner_admin" && (
        <div className="mb-6">
          <Card title="Add a product, service or project">
            <ActionForm action={addProject} submit="Create & continue" className="space-y-5"><IndustryProductFields partner/></ActionForm>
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
              <Card key={p.id} title={p.name} action={<div className="flex items-center gap-2">{session.callingEnabled ? (kb ? <Badge tone="green">Riya is ready</Badge> : <Badge tone="amber">Riya needs the facts</Badge>) : null}{session.role === "partner_admin" && <DeleteButton action={deleteProject} id={p.id} label="Delete project" confirm={callN.get(p.id) ? `${p.name} has ${callN.get(p.id)} call records, so it cannot be deleted (call history is kept for billing). Press OK to try anyway and see why.` : `Delete ${p.name}? This permanently deletes the project${leadN.get(p.id) ? `, its ${leadN.get(p.id)} lead${leadN.get(p.id) === 1 ? "" : "s"}` : ""}${campN.get(p.id) ? ` and its ${campN.get(p.id)} calling round${campN.get(p.id) === 1 ? "" : "s"}` : ""}. This cannot be undone.`} />}</div>}>
                <dl className="space-y-1 text-sm text-slate-700">
                  <div><dt className="inline text-slate-500">Client / brand: </dt><dd className="inline">{p.developer ?? "—"}</dd></div>
                  <div><dt className="inline text-slate-500">Location: </dt><dd className="inline">{p.location ?? "—"}</dd></div>
                  {generic ? <div><dt className="inline text-slate-500">Industry: </dt><dd className="inline">{industryLabel(industryOf(p.category))}</dd></div> : <>
                  <div><dt className="inline text-slate-500">Configurations: </dt><dd className="inline">{p.configurations?.join(", ") || "—"}</dd></div>
                  <div><dt className="inline text-slate-500">Possession: </dt><dd className="inline">{p.possession ?? "—"}</dd></div>
                  <div><dt className="inline text-slate-500">Where visitors go: </dt><dd className="inline">{p.site_visit_address ?? "—"}</dd></div></>}
                </dl>
                {session.role === "partner_admin" && (
                  <form action={setProjectAgent} className="mt-3 flex items-center gap-2 text-sm">
                    <input type="hidden" name="id" value={p.id} />
                    <label htmlFor={`agent-${p.id}`} className="text-slate-500">Calling agent:</label>
                    <select id={`agent-${p.id}`} name="agent" defaultValue={agentByProject.get(p.id) ?? "riya"} className="rounded-lg border border-[var(--border-subtle)] bg-white px-2 py-1">
                      <option value="riya">Riya (woman)</option><option value="meera">Meera (woman)</option><option value="arjun">Arjun (man)</option>
                    </select>
                    <button type="submit" className="rounded-lg border border-[var(--border-subtle)] px-3 py-1 font-medium text-[var(--brand)] hover:bg-slate-50">Change</button>
                  </form>
                )}
                {session.role === "partner_admin" && (
                  <div><p className="mt-3 text-sm">{kb ? <Link href={`/projects/${p.id}/brochure`} className="font-medium text-[var(--brand)] underline">Update knowledge (PDF)</Link> : <><span className="text-amber-700">Riya needs to learn this project. </span><Link href={`/projects/${p.id}/brochure`} className="font-medium text-[var(--brand)] underline">Upload PDF to train agent</Link></>}</p>
                  <p className="mt-2 text-sm"><Link href={`/projects/${p.id}/edit`} className="font-medium text-[var(--brand)] underline">Edit company name &amp; details</Link></p>
                  <p className="mt-2 text-sm"><Link href={`/projects/${p.id}/training`} className="font-medium text-[var(--brand)] underline">Train how Riya talks</Link></p></div>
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
