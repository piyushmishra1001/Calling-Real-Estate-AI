import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DeleteButton } from "@/components/delete-button";
import { ActionForm } from "@/components/simple-form";
import { Pop } from "@/components/pop";
import { num } from "@/lib/format";
import { Badge, Card, Empty, Notice, PageHeader, btn, btnGhost, btnRow, input, label, words } from "@/components/ui";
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
      <PageHeader title="Partners" subtitle="Partner organisations, their limits and their access. Only you can change limits."
        actions={<Pop label="Add a client" title="Add a client" className={btn} icon="ri-add-line">
        <p className="mb-4 text-sm text-slate-600">One form: create the organisation, invite its admin, set the price per minute and add opening credit. Choose <strong>AI calling only</strong> for a client who just wants the calling agent and no CRM.</p>
        <ActionForm action={createPartner} submit="Create and invite" className="grid gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="pname">Company name</label><input id="pname" name="name" required className={input} placeholder="e.g. Sunrise Realty" /></div>
          <div><label className={label} htmlFor="pemail">Admin email</label><input id="pemail" name="admin_email" type="email" required className={input} placeholder="owner@company.com" /></div>
          <div><label className={label} htmlFor="pplan">Plan</label>
            <select id="pplan" name="plan" className={input} defaultValue="calling">{Object.entries(PLAN_PRESETS).map(([k, p]) => <option key={k} value={k}>{planOptionLabel(p)}</option>)}</select></div>
          <div><label className={label} htmlFor="pprice">Price per minute (₹) <span className="font-normal text-slate-400">optional</span></label><input id="pprice" name="price_per_min" inputMode="decimal" className={input} placeholder="e.g. 3.50" /></div>
          <div><label className={label} htmlFor="pcredit">Opening credit (₹) <span className="font-normal text-slate-400">optional</span></label><input id="pcredit" name="opening_credit" inputMode="decimal" className={input} placeholder="e.g. 5000" /></div>
        </ActionForm>
      </Pop>} />
      {pageError && <div className="mb-4"><Notice tone="red">{pageError}</Notice></div>}
      <Card>
        {(orgs ?? []).length === 0 ? <Empty>No partners yet. Add your first client above.</Empty> : (
        <div className="overflow-x-auto"><table className="stack">
          <thead><tr><th>Partner</th><th>Status</th><th>Plan</th><th className="text-right">Minutes a month</th><th className="text-right">Calls a day</th><th className="text-right">Seats</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
        {(orgs ?? []).map((o) => {
          const e = entBy.get(o.id);
          const people = (profiles ?? []).filter((p) => p.org_id === o.id && !(p.email ?? "").endsWith("@removed.callwale.invalid"));
          const admins = people.filter((m) => m.role === "partner_admin");
          // Client logins do not use a seat.
          const seated = people.filter((m) => m.is_active && m.role !== "client_viewer").length;
          return (
            <tr key={o.id}>
              <td><span className="font-medium">{o.name}</span><span className="t-sub">{admins.map((a) => a.email).join(", ") || "Admin has not joined yet"}</span></td>
              <td data-label="Status"><Badge tone={o.status === "active" ? "green" : "red"}>{words(o.status)}</Badge></td>
              <td data-label="Plan">{e ? PLAN_PRESETS[e.plan as keyof typeof PLAN_PRESETS]?.label ?? e.plan : "—"}</td>
              <td data-label="Minutes a month" className="text-right">{e ? num(e.monthly_minute_limit) : "—"}</td>
              <td data-label="Calls a day" className="text-right">{e ? num(e.daily_call_limit) : "—"}</td>
              <td data-label="Seats" className="text-right">{seated} of {e?.seats ?? "—"}</td>
              <td className="acts"><div>
                <Pop label="Manage" title={o.name} className={btnRow}>
                  {e && <ActionForm action={updateEntitlements} submit="Save limits" className="grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="org_id" value={o.id} />
                  <div><label className={label}>Plan</label><select name="plan" defaultValue={e.plan} className={input}>{Object.entries(PLAN_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</select></div>
                  <div><label className={label}>Monthly minutes</label><input name="monthly_minute_limit" type="number" min={0} defaultValue={e.monthly_minute_limit} className={input} /></div>
                  <div><label className={label}>Daily calls</label><input name="daily_call_limit" type="number" min={0} defaultValue={e.daily_call_limit} className={input} /></div>
                  <div><label className={label}>Seats</label><input name="seats" type="number" min={1} defaultValue={e.seats} className={input} /></div>
                </ActionForm>}
                  <div className="pop-part"><h3>People</h3>
                    {people.length === 0 ? <p className="text-sm text-[var(--text-body)]">No one has joined yet.</p> : (
                      <ul className="divide-y divide-slate-100 rounded-[10px] border border-slate-200 text-sm">
                    {people.map((m) => (
                      <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0"><div className="truncate font-medium">{m.full_name || m.email}</div>{m.full_name ? <div className="truncate text-xs text-slate-500">{m.email}</div> : null}</div>
                        <div className="flex items-center gap-2"><Badge tone="slate">{m.role === "partner_admin" ? "Admin" : m.role === "partner_employee" ? "Team member" : "Client"}</Badge>{!m.is_active && <Badge tone="amber">Inactive</Badge>}
                          <DeleteButton action={removePartnerUser} id={m.id} label="Remove access" confirm={`Remove ${m.email}? They will lose access, and this email can be invited again.`} /></div>
                      </li>
                    ))}
                  </ul>
                    )}
                    <div className="mt-3"><ActionForm action={reinvitePartnerAdmin} submit="Send invite" className="flex flex-wrap items-center gap-2 [&>div:last-child]:shrink-0"><input type="hidden" name="org_id" value={o.id} /><span className="text-sm font-medium text-[var(--text-title)]">Invite an admin</span><input name="email" type="email" required placeholder="admin@partner.com" className={input + " min-w-0 flex-1 sm:max-w-sm"} /></ActionForm></div>
                  </div>
                  {wlBy.has(o.id) && <div className="pop-part"><h3>Branding</h3><form data-close action={setWhiteLabel} className="flex flex-wrap items-center gap-4 text-sm [&_button]:h-9 [&_button]:min-h-0">
                  <input type="hidden" name="id" value={o.id} />
                  <label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={wlBy.get(o.id)?.white_label_enabled} />White label</label>
                  <label className="flex items-center gap-2"><input type="checkbox" name="hide" defaultChecked={wlBy.get(o.id)?.hide_powered_by} />Hide &quot;Powered by&quot;</label>
                  <button className={btnGhost}>Save</button>
                </form></div>}
                  <div className="pop-part flex flex-wrap items-center justify-between gap-3"><h3 className="!mb-0">Access</h3><form data-close action={setPartnerStatus}><input type="hidden" name="id" value={o.id} />{o.status === "active" ? <button name="status" value="suspended" className="inline-flex h-9 items-center rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 transition-colors hover:bg-red-50">Suspend</button> : <button name="status" value="active" className="inline-flex h-9 items-center rounded-lg border border-[var(--border-default)] bg-white px-3 text-sm font-medium text-[var(--text-title)] transition-colors hover:bg-[var(--surface-sunken)]">Reactivate</button>}</form></div>
                </Pop>
                <DeleteButton action={deletePartner} id={o.id} label="Delete partner" confirm={`Delete ${o.name}? All its leads, users and call records will be removed permanently.`} />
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
