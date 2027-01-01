import { realName, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/simple-form";
import { Pop } from "@/components/pop";
import { Badge, Card, PageHeader, btn, btnRow, input, label, words } from "@/components/ui";
import { dt } from "@/lib/format";
import { inviteEmployee, setEmployeeActive, updateMyName } from "./actions";

export default async function TeamPage() {
  const s = await requireRole("partner_admin");
  const supabase = await createClient();
  const [{ data: members }, { data: invites }, { data: ent }] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, role, is_active").neq("role", "client_viewer").order("created_at"),
    supabase.from("invitations").select("id, email, expires_at, accepted_at").neq("role", "client_viewer").is("accepted_at", null),
    supabase.from("org_entitlements").select("seats, plan").eq("org_id", s.orgId!).maybeSingle(),
  ]);
  const active = (members ?? []).filter((m) => m.is_active).length;
  return (
    <>
      <PageHeader title="Team" subtitle={`${active} of ${ent?.seats ?? "—"} seats used on the ${ent?.plan ?? ""} plan.`}
        actions={<div className="flex flex-wrap gap-2"><Pop label="Change my name" title="Your name"><ActionForm action={updateMyName} submit="Save name">
            <div><label className={label} htmlFor="full_name">Name shown in greetings</label><input id="full_name" name="full_name" defaultValue={realName(s.fullName, s.email) ?? ""} placeholder="e.g. Piyush Mishra" required className={input} /></div>
          </ActionForm></Pop>
          <Pop label="Invite an employee" title="Invite an employee" className={btn} icon="ri-add-line"><ActionForm action={inviteEmployee} submit="Send invitation">
            <div><label className={label} htmlFor="email">Email</label><input id="email" name="email" type="email" required className={input} /></div>
            <p className="text-xs text-slate-500">They get an email link to set a password. Employees see only the leads assigned to them.</p>
          </ActionForm></Pop></div>} />
      <Card title="Members">
        <div className="overflow-x-auto"><table className="stack">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {(members ?? []).map((m) => (
              <tr key={m.id}>
                <td className="font-medium">{m.full_name ?? m.email}</td>
                <td data-label="Email" className="break-all">{m.email}</td>
                <td data-label="Role">{words(m.role)}</td>
                <td data-label="Status"><Badge tone={m.is_active ? "green" : "slate"}>{m.is_active ? "Active" : "Deactivated"}</Badge></td>
                <td className="acts">{m.role === "partner_employee" && <div><form action={setEmployeeActive}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="active" value={String(!m.is_active)} /><button className={btnRow}>{m.is_active ? "Deactivate" : "Reactivate"}</button></form></div>}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </Card>
      {(invites ?? []).length > 0 && <div className="mt-4"><Card title="Pending invitations">
        <table className="stack"><thead><tr><th>Email</th><th className="text-right">Expires</th></tr></thead>
          <tbody>{invites!.map((i) => <tr key={i.id}><td className="break-all">{i.email}</td><td data-label="Expires" className="text-right">{dt(i.expires_at)}</td></tr>)}</tbody></table>
      </Card></div>}
    </>
  );
}
