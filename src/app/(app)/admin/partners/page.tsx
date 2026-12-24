import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DeleteButton } from "@/components/delete-button";
import { ActionForm } from "@/components/simple-form";
import { Badge, Card, Notice, PageHeader, btnDanger, btnGhost, input, label, words } from "@/components/ui";
import { PLAN_PRESETS, planOptionLabel } from "@/lib/plans";
import { setWhiteLabel, createPartner, deletePartner, reinvitePartnerAdmin, removePartnerUser, setPartnerStatus, updateEntitlements } from "../actions";

export default async function PartnersPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error: pageError } = await searchParams;
  await requireRole("super_admin");
  const supabase = await createClient();
  const [{ data: orgs }, { data: ents }, { data: profiles }] = await Promise.all([
    supabase.from("organizations").select("id, name, status").order("created_at", { ascending: false }),
    supabase.from("org_entitlements").select("*"),
    supabase.from("profiles").select("id, org_id, role, email, full_name, is_active"),
  ]);
  // Read separately so this page still works before the white-label migration is applied.
  const { data: wl } = await supabase.from("organizations").select("id, white_label_enabled, hide_powered_by");
  const wlBy = new Map((wl ?? []).map((w) => [w.id, w]));
  const entBy = new Map((ents ?? []).map((e) => [e.org_id, e]));
  return (
    <>
      <PageHeader title="Partners" subtitle="Create partner organisations, set their limits and suspend access. Only you can change limits." />
      {pageError && <div className="mb-4"><Notice tone="red">{pageError}</Notice></div>}
      <Card title="Add a client">
        <p className="mb-4 text-sm text-slate-600">One form: create the organisation, invite its admin, set the price per minute and add opening credit. Choose <strong>AI calling only</strong> for a client who just wants the calling agent and no CRM.</p>
        <ActionForm action={createPartner} submit="Create and invite" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:items-end">
          <div><label className={label} htmlFor="pname">Company name</label><input id="pname" name="name" required className={input} placeholder="e.g. Sunrise Realty" /></div>
          <div><label className={label} htmlFor="pemail">Admin email</label><input id="pemail" name="admin_email" type="email" required className={input} placeholder="owner@company.com" /></div>
          <div><label className={label} htmlFor="pplan">Plan</label>
            <select id="pplan" name="plan" className={input} defaultValue="calling">{Object.entries(PLAN_PRESETS).map(([k, p]) => <option key={k} value={k}>{planOptionLabel(p)}</option>)}</select></div>
          <div><label className={label} htmlFor="pprice">Price per minute (₹) <span className="font-normal text-slate-400">optional</span></label><input id="pprice" name="price_per_min" inputMode="decimal" className={input} placeholder="e.g. 3.50" /></div>
          <div><label className={label} htmlFor="pcredit">Opening credit (₹) <span className="font-normal text-slate-400">optional</span></label><input id="pcredit" name="opening_credit" inputMode="decimal" className={input} placeholder="e.g. 5000" /></div>
        </ActionForm>
      </Card>
      <div className="mt-4 space-y-3">
        {(orgs ?? []).map((o) => {
          const e = entBy.get(o.id);
          const members = (profiles ?? []).filter((p) => p.org_id === o.id);
          const admins = members.filter((m) => m.role === "partner_admin");
          return (
            <Card key={o.id} title={o.name} action={<div className="flex items-center gap-2"><Badge tone={o.status === "active" ? "green" : "red"}>{words(o.status)}</Badge><form action={setPartnerStatus}><input type="hidden" name="id" value={o.id} />{o.status === "active" ? <button name="status" value="suspended" className="inline-flex h-9 items-center rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 transition-colors hover:bg-red-50">Suspend</button> : <button name="status" value="active" className="inline-flex h-9 items-center rounded-lg border border-[var(--border-default)] bg-white px-3 text-sm font-medium text-[var(--text-title)] transition-colors hover:bg-[var(--surface-sunken)]">Reactivate</button>}</form><DeleteButton action={deletePartner} id={o.id} label="Delete partner" confirm={`Delete ${o.name}? All its leads, users and call records will be removed permanently.`} /></div>}>
              <p className="mb-2 text-xs text-slate-500">{members.filter((m) => m.is_active).length} active users · Admin: {admins.map((a) => a.email).filter((x) => !(x ?? "").endsWith("@removed.callwale.invalid")).join(", ") || "not yet accepted"}</p>
              {e && (
                <ActionForm action={updateEntitlements} submit="Save limits" className="grid gap-3 sm:grid-cols-5 sm:items-end">
                  <input type="hidden" name="org_id" value={o.id} />
                  <div><label className={label}>Plan</label><select name="plan" defaultValue={e.plan} className={input}>{Object.entries(PLAN_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</select></div>
                  <div><label className={label}>Monthly minutes</label><input name="monthly_minute_limit" type="number" min={0} defaultValue={e.monthly_minute_limit} className={input} /></div>
                  <div><label className={label}>Daily calls</label><input name="daily_call_limit" type="number" min={0} defaultValue={e.daily_call_limit} className={input} /></div>
                  <div><label className={label}>Seats</label><input name="seats" type="number" min={1} defaultValue={e.seats} className={input} /></div>
                </ActionForm>
              )}
              {wlBy.has(o.id) && (
                <form action={setWhiteLabel} className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-sm [&_button]:h-9 [&_button]:min-h-0">
                  <input type="hidden" name="id" value={o.id} />
                  <label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={wlBy.get(o.id)?.white_label_enabled} />White label</label>
                  <label className="flex items-center gap-2"><input type="checkbox" name="hide" defaultChecked={wlBy.get(o.id)?.hide_powered_by} />Hide &quot;Powered by&quot;</label>
                  <button className={btnGhost}>Save</button>
                </form>
              )}
              <div className="mt-3 border-t border-slate-100 pt-3">
                <div className="mb-1.5 text-sm font-medium">People</div>
                {members.filter((m) => !(m.email ?? "").endsWith("@removed.callwale.invalid")).length === 0 ? <p className="text-sm text-slate-500">No one has joined yet.</p> : (
                  <ul className="divide-y divide-slate-100 rounded-[10px] border border-slate-200 text-sm">
                    {members.filter((m) => !(m.email ?? "").endsWith("@removed.callwale.invalid")).map((m) => (
                      <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0"><div className="truncate font-medium">{m.full_name || m.email}</div>{m.full_name ? <div className="truncate text-xs text-slate-500">{m.email}</div> : null}</div>
                        <div className="flex items-center gap-2"><Badge tone="slate">{m.role === "partner_admin" ? "Admin" : m.role === "partner_employee" ? "Team member" : "Client"}</Badge>{!m.is_active && <Badge tone="amber">Inactive</Badge>}
                          <DeleteButton action={removePartnerUser} id={m.id} label="Remove access" confirm={`Remove ${m.email}? They will lose access, and this email can be invited again.`} /></div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="mt-3 border-t border-slate-100 pt-3">
                <ActionForm action={reinvitePartnerAdmin} submit="Send invite" className="flex flex-wrap items-center gap-2 [&>div:last-child]:shrink-0"><input type="hidden" name="org_id" value={o.id} /><span className="text-sm font-medium text-[var(--text-title)]">Invite an admin</span><input name="email" type="email" required placeholder="admin@partner.com" className={input + " min-w-0 flex-1 sm:max-w-sm"} /></ActionForm>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
