import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/simple-form";
import { Pop } from "@/components/pop";
import { Badge, Card, Empty, PageHeader, btn, btnRow, input, label } from "@/components/ui";
import { inviteClient, setClientActive, setClientProjects } from "./actions";

export default async function ClientsPage() {
  const s = await requireRole("partner_admin");
  const supabase = await createClient();
  const [{ data: clients }, { data: grants }, { data: projects }, { data: invites }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, is_active").eq("role", "client_viewer").order("created_at"),
    supabase.from("client_project_access").select("user_id, project_id"),
    supabase.from("projects").select("id, name").order("name"),
    supabase.from("invitations").select("id, email, project_ids").eq("role", "client_viewer").is("accepted_at", null),
  ]);
  const byUser = new Map<string, Set<string>>();
  for (const g of grants ?? []) byUser.set(g.user_id, (byUser.get(g.user_id) ?? new Set()).add(g.project_id));
  const pName = new Map((projects ?? []).map((p) => [p.id, p.name]));
  void s;
  return (
    <>
      <PageHeader title="Client access" subtitle="A login for each end-client that shows only their own products’ leads. It does not use a seat."
        actions={<Pop label="Invite a client" title="Invite a client" className={btn} icon="ri-add-line"><ActionForm action={inviteClient} submit="Send invitation">
            <div><label className={label} htmlFor="email">Email</label><input id="email" name="email" type="email" required className={input} /></div>
            <fieldset><legend className={label}>Products and projects they can see</legend>
              {(projects ?? []).map((p) => <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="project" value={p.id} />{p.name}</label>)}
            </fieldset>
            <p className="text-xs text-slate-500">They see leads, status and the activity timeline for these projects only. No notes, transcripts, costs or other projects.</p>
          </ActionForm></Pop>} />
      <Card title="Client users">
        {(clients ?? []).length === 0 ? <Empty>No client users yet.</Empty> : (
          <div className="overflow-x-auto"><table className="stack">
            <thead><tr><th>Client</th><th>Can see</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {clients!.map((c) => (
                <tr key={c.id}>
                  <td><span className="font-medium">{c.full_name ?? c.email}</span>{c.full_name && <span className="t-sub">{c.email}</span>}</td>
                  <td data-label="Can see">{[...(byUser.get(c.id) ?? [])].map((id) => pName.get(id)).filter(Boolean).join(", ") || "Nothing yet"}</td>
                  <td data-label="Status"><Badge tone={c.is_active ? "green" : "slate"}>{c.is_active ? "Active" : "Deactivated"}</Badge></td>
                  <td className="acts"><div>
                    <Pop label="Change access" title={`What ${c.full_name ?? c.email} can see`} className={btnRow}>
                      <form action={setClientProjects} data-close className="space-y-4">
                        <input type="hidden" name="user_id" value={c.id} />
                        <div className="space-y-2">{(projects ?? []).map((p) => (
                          <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="project" value={p.id} defaultChecked={byUser.get(c.id)?.has(p.id)} />{p.name}</label>
                        ))}</div>
                        <button className={btn}>Save access</button>
                      </form>
                    </Pop>
                    <form action={setClientActive}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={String(!c.is_active)} /><button className={btnRow}>{c.is_active ? "Deactivate" : "Reactivate"}</button></form>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Card>
      {(invites ?? []).length > 0 && <div className="mt-4"><Card title="Pending client invitations">
        <table className="stack"><thead><tr><th>Email</th><th>Will see</th></tr></thead>
          <tbody>{invites!.map((i) => <tr key={i.id}><td className="break-all">{i.email}</td><td data-label="Will see">{(i.project_ids ?? []).map((id: string) => pName.get(id)).filter(Boolean).join(", ") || "—"}</td></tr>)}</tbody></table>
      </Card></div>}
    </>
  );
}
