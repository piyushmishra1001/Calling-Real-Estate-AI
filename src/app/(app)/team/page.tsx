import { realName, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/simple-form";
import { Badge, Card, Empty, PageHeader, btnGhost, input, label, words } from "@/components/ui";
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
      <PageHeader title="Team" subtitle={`${active} of ${ent?.seats ?? "—"} seats used on the ${ent?.plan ?? ""} plan.`} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card title="Members">
            <ul className="divide-y divide-[var(--border-subtle)]">
              {(members ?? []).map((m) => (
                <li key={m.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-6">
                  <div className="min-w-0">
                    <div className="t-h3 truncate">{m.full_name ?? m.email}</div>
                    <div className="mt-0.5 break-all text-sm text-[var(--text-body)]">{m.email}</div>
                    <div className="text-sm text-[var(--text-body)]">{words(m.role)}</div>
                  </div>
                  <div className="flex items-center gap-3 sm:justify-end">
                    <span className="flex min-w-[7rem] justify-center"><Badge tone={m.is_active ? "green" : "slate"}>{m.is_active ? "Active" : "Deactivated"}</Badge></span>
                    <span className="flex w-32 justify-end">
                      {m.role === "partner_employee" ? (
                        <form action={setEmployeeActive} className="w-full"><input type="hidden" name="id" value={m.id} /><input type="hidden" name="active" value={String(!m.is_active)} />
                          <button className={btnGhost + " w-full"}>{m.is_active ? "Deactivate" : "Reactivate"}</button></form>
                      ) : null}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
          <div className="mt-4"><Card title="Pending invitations">
            {(invites ?? []).length === 0 ? <Empty>None.</Empty> : (
              <ul className="divide-y divide-[var(--border-subtle)]">{invites!.map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0"><span className="break-all">{i.email}</span><span className="text-sm text-[var(--text-body)]">Expires {dt(i.expires_at)}</span></li>)}</ul>
            )}
          </Card></div>
        </div>
        <div className="space-y-4">
        <Card title="Your name">
          <ActionForm action={updateMyName} submit="Save name">
            <div><label className={label} htmlFor="full_name">Name shown in greetings</label><input id="full_name" name="full_name" defaultValue={realName(s.fullName, s.email) ?? ""} placeholder="e.g. Piyush Mishra" required className={input} /></div>
          </ActionForm>
        </Card>
        <Card title="Invite an employee">
          <ActionForm action={inviteEmployee} submit="Send invitation">
            <div><label className={label} htmlFor="email">Email</label><input id="email" name="email" type="email" required className={input} /></div>
            <p className="text-xs text-slate-500">They get an email link to set a password. Employees see only the leads assigned to them.</p>
          </ActionForm>
        </Card>
        </div>
      </div>
    </>
  );
}
