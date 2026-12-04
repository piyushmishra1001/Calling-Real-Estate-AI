import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/simple-form";
import { Badge, Card, Empty, PageHeader, btn, btnGhost, input, label } from "@/components/ui";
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
      <PageHeader title="Client access" subtitle="Give each end-client a login that shows only their assigned products’ leads and progress. Client logins do not use a seat." />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title="Client users">
            {(clients ?? []).length === 0 ? <Empty>No client users yet.</Empty> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {clients!.map((c) => (
                  <li key={c.id} className="py-3">
                    <div className="flex items-center justify-between">
                      <div><div className="font-medium">{c.full_name ?? c.email}</div><div className="text-xs text-slate-500">{c.email}</div></div>
                      <div className="flex items-center gap-2">
                        <Badge tone={c.is_active ? "green" : "slate"}>{c.is_active ? "Active" : "Deactivated"}</Badge>
                        <form action={setClientActive}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={String(!c.is_active)} /><button className={btnGhost}>{c.is_active ? "Deactivate" : "Reactivate"}</button></form>
                      </div>
                    </div>
                    <form action={setClientProjects} className="mt-2 flex flex-wrap items-center gap-3">
                      <input type="hidden" name="user_id" value={c.id} />
                      {(projects ?? []).map((p) => (
                        <label key={p.id} className="flex items-center gap-1 text-xs"><input type="checkbox" name="project" value={p.id} defaultChecked={byUser.get(c.id)?.has(p.id)} />{p.name}</label>
                      ))}
                      <button className={btn}>Save access</button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Pending client invitations">
            {(invites ?? []).length === 0 ? <Empty>None.</Empty> : (
              <ul className="text-sm">{invites!.map((i) => <li key={i.id} className="py-1">{i.email} <span className="text-slate-500">· {(i.project_ids ?? []).map((id: string) => pName.get(id)).filter(Boolean).join(", ")}</span></li>)}</ul>
            )}
          </Card>
        </div>
        <Card title="Invite a client">
          <ActionForm action={inviteClient} submit="Send invitation">
            <div><label className={label} htmlFor="email">Email</label><input id="email" name="email" type="email" required className={input} /></div>
            <fieldset><legend className={label}>Products and projects they can see</legend>
              {(projects ?? []).map((p) => <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="project" value={p.id} />{p.name}</label>)}
            </fieldset>
            <p className="text-xs text-slate-500">They see leads, status and the activity timeline for these projects only. No notes, transcripts, costs or other projects.</p>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
