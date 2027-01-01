import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { IndustryProductFields } from "@/components/industry-product-fields";
import { industryOf, industryLabel } from "@/lib/product-industries";
import { ActionForm } from "@/components/simple-form";
import { addProject, deleteProject, setProjectAgent } from "./actions";
import { DeleteButton } from "@/components/delete-button";
import { createClient } from "@/lib/supabase/server";
import { Pop } from "@/components/pop";
import { num } from "@/lib/format";
import { Badge, Card, Empty, Notice, PageHeader, btn, btnGhost, btnRow, input, label, pretty } from "@/components/ui";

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
  const admin = session.role === "partner_admin";
  return (
    <>
      <PageHeader title="Products & projects" subtitle="Each client’s products, services and property projects, kept separate."
        actions={admin && <Pop label="Add a product" title="Add a product, service or project" className={btn} icon="ri-add-line"><ActionForm action={addProject} submit="Create & continue" className="space-y-5"><IndustryProductFields partner/></ActionForm></Pop>} />
      {notice && <div role="status" className="mb-4"><Notice tone="blue">{notice.slice(0, 300)}</Notice></div>}
      {/* BROCHURE_UPLOAD_SLOT: the "Upload a brochure" card is added here by the brochure feature. */}
      <Card>
        {(projects ?? []).length === 0 ? <Empty>No projects yet.{admin ? " Add your first one above, then add leads to it." : " Your admin will add one soon."}</Empty> : (
          <div className="overflow-x-auto"><table className="stack">
            <thead><tr><th>Product or project</th><th>Client / brand</th><th>Location</th><th>Agent</th><th className="text-right">Leads</th>{session.callingEnabled && <th>Calling</th>}<th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {projects!.map((p) => {
                const kb = kbByProject.get(p.id);
                const generic = p.category?.startsWith("industry:");
                const agent = agentByProject.get(p.id) ?? "riya";
                const kind = generic ? industryLabel(industryOf(p.category)) : p.configurations?.join(", ");
                const details: [string, string][] = generic ? [] : [["Configurations", p.configurations?.join(", ") || "—"], ["Possession", p.possession ?? "—"], ["Where visitors go", p.site_visit_address ?? "—"]];
                return (
                  <tr key={p.id}>
                    <td><span className="font-medium">{p.name}</span>{kind && <span className="t-sub">{kind}</span>}</td>
                    <td data-label="Client / brand">{p.developer ?? "—"}</td>
                    <td data-label="Location">{p.location ?? "—"}</td>
                    <td data-label="Agent">{pretty(agent)}</td>
                    <td data-label="Leads" className="text-right">{num(leadN.get(p.id) ?? 0)}</td>
                    {session.callingEnabled && <td data-label="Calling">{kb ? <Badge tone="green">Ready</Badge> : <Badge tone="amber">Needs the facts</Badge>}</td>}
                    <td className="acts"><div>
                      {(admin || details.length > 0 || (session.callingEnabled && kb)) && <Pop label={admin ? "Manage" : "Details"} title={p.name} className={btnRow}>
                        {details.length > 0 && <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">{details.map(([k, v]) => <div key={k} className="contents"><dt className="text-[var(--text-body)]">{k}</dt><dd>{v}</dd></div>)}</dl>}
                        {session.callingEnabled && !kb && !admin && <p className="mt-4 text-sm text-amber-800">Calls cannot start for this project yet. Your admin needs to upload its product document.</p>}
                        {admin && (
                          <form action={setProjectAgent} data-close className="mt-4 flex items-end gap-2">
                            <input type="hidden" name="id" value={p.id} />
                            <div className="min-w-0 flex-1"><label htmlFor={`agent-${p.id}`} className={label}>Calling agent</label>
                              <select id={`agent-${p.id}`} name="agent" defaultValue={agent} className={input}>
                                <option value="riya">Riya (woman)</option><option value="meera">Meera (woman)</option><option value="arjun">Arjun (man)</option>
                              </select></div>
                            <button type="submit" className={btnGhost}>Change</button>
                          </form>
                        )}
                        {admin && (
                          <div className="mt-4 flex flex-wrap gap-2">
                            <Link href={`/projects/${p.id}/brochure`} className={kb ? btnGhost : btn}>{kb ? "Update knowledge (PDF)" : "Upload PDF to train the agent"}</Link>
                            <Link href={`/projects/${p.id}/edit`} className={btnGhost}>Edit details</Link>
                            <Link href={`/projects/${p.id}/training`} className={btnGhost}>Train how it talks</Link>
                          </div>
                        )}
                        {session.callingEnabled && kb && (
                          <div className="pop-part"><h3>Approved product knowledge</h3>
                            <dl className="space-y-2 text-sm">{Object.entries(kb.facts as Record<string, string>).map(([k, v]) => <div key={k}><dt className="text-[var(--text-body)]">{k}</dt><dd>{String(v)}</dd></div>)}</dl>
                          </div>
                        )}
                      </Pop>}
                      {admin && <DeleteButton action={deleteProject} id={p.id} label="Delete project" confirm={callN.get(p.id) ? `${p.name} has ${callN.get(p.id)} call records, so it cannot be deleted (call history is kept for billing). Press OK to try anyway and see why.` : `Delete ${p.name}? This permanently deletes the project${leadN.get(p.id) ? `, its ${leadN.get(p.id)} lead${leadN.get(p.id) === 1 ? "" : "s"}` : ""}${campN.get(p.id) ? ` and its ${campN.get(p.id)} calling round${campN.get(p.id) === 1 ? "" : "s"}` : ""}. This cannot be undone.`} />}
                    </div></td>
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
