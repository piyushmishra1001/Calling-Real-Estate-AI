import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { DeleteButton } from "@/components/delete-button";
import { ActionForm } from "@/components/simple-form";
import { Badge, Card, Notice, PageHeader, btnDanger, btnGhost, input, label, words } from "@/components/ui";
import { readMinuteRates } from "@/lib/minute-rate-store";
import { dt } from "@/lib/format";
import { PLAN_PRESETS } from "@/lib/plans";
import { setWhiteLabel, createPartner, deletePartner, reinvitePartnerAdmin, setPartnerStatus, updateEntitlements, setClientMinuteRate } from "../actions";

export default async function PartnersPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error: pageError } = await searchParams;
  await requireRole("super_admin");
  const supabase = await createClient();
  const [{ data: orgs }, { data: ents }, { data: profiles }] = await Promise.all([
    supabase.from("organizations").select("id, name, status").order("created_at", { ascending: false }),
    supabase.from("org_entitlements").select("*"),
    supabase.from("profiles").select("org_id, role, email, is_active"),
  ]);
  // Read separately so this page still works before the white-label migration is applied.
  const { data: wl } = await supabase.from("organizations").select("id, white_label_enabled, hide_powered_by");
  const wlBy = new Map((wl ?? []).map((w) => [w.id, w]));
  const rateRows = await Promise.all((orgs??[]).map(async o=>[o.id,await readMinuteRates(o.id)] as const));
  const rateBy = new Map(rateRows);
  const entBy = new Map((ents ?? []).map((e) => [e.org_id, e]));
  return (
    <>
      <PageHeader title="Partners" subtitle="Manage client accounts, minute rates, usage limits and access." />
      {pageError && <div className="mb-4"><Notice tone="red">{pageError}</Notice></div>}
      <Card title="Add a partner">
        <ActionForm action={createPartner} submit="Create and invite" className="grid gap-3 sm:grid-cols-4 sm:items-end">
          <div><label className={label}>Partner name</label><input name="name" required className={input} /></div>
          <div><label className={label}>Partner Admin email</label><input name="admin_email" type="email" required className={input} /></div>
          <div><label className={label}>Plan</label>
            <select name="plan" className={input} defaultValue="crm">{Object.entries(PLAN_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}{p.priceInr ? ` · ₹${p.priceInr.toLocaleString("en-IN")}/mo` : ""}</option>)}</select></div>
        </ActionForm>
      </Card>
      <div className="mt-6 space-y-4">
        {(orgs ?? []).map((o) => {
          const e = entBy.get(o.id);
          const rates = rateBy.get(o.id);
          const current = rates?.versions[0];
          const members = (profiles ?? []).filter((p) => p.org_id === o.id);
          const admins = members.filter((m) => m.role === "partner_admin");
          return (
            <Card key={o.id} title={o.name} action={<div className="flex items-center gap-2"><Badge tone={o.status === "active" ? "green" : "red"}>{words(o.status)}</Badge><DeleteButton action={deletePartner} id={o.id} label="Delete partner" confirm={`Delete ${o.name}? All its leads, users and call records will be removed permanently.`} /></div>}>
              <p className="mb-3 text-xs text-slate-500">{members.filter((m) => m.is_active).length} active users · Admin: {admins.map((a) => a.email).join(", ") || "not yet accepted"}</p>
              {e && (
                <ActionForm action={updateEntitlements} submit="Save limits" className="grid gap-3 sm:grid-cols-5 sm:items-end">
                  <input type="hidden" name="org_id" value={o.id} />
                  <div><label className={label}>Plan</label><select name="plan" defaultValue={e.plan} className={input}>{Object.entries(PLAN_PRESETS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}</select></div>
                  <div><label className={label}>Monthly minutes</label><input name="monthly_minute_limit" type="number" min={0} defaultValue={e.monthly_minute_limit} className={input} /></div>
                  <div><label className={label}>Daily calls</label><input name="daily_call_limit" type="number" min={0} defaultValue={e.daily_call_limit} className={input} /></div>
                  <div><label className={label}>Seats</label><input name="seats" type="number" min={1} defaultValue={e.seats} className={input} /></div>
                </ActionForm>
              )}
              <div className="mt-4 rounded-xl border border-[var(--border-subtle)] p-4">
                <h3 className="font-semibold">Calling price</h3>
                <p className="mt-1 text-sm text-[var(--text-body)]">{rates?.error?"Rate history unavailable.":current?`Current rate ₹${(current.paise/100).toFixed(2)} / min · Effective ${dt(current.effectiveAt)}`:"No agreed per-minute rate set."}</p>
                {!rates?.error && <ActionForm action={setClientMinuteRate} submit="Save minute rate" className="mt-3 grid gap-3 sm:grid-cols-2">
                  <input type="hidden" name="org_id" value={o.id}/>
                  <div><label className={label}>Client rate (₹ / minute)</label><input name="minute_rate" required type="number" min="0" max="10000" step="0.01" defaultValue={current?(current.paise/100).toFixed(2):undefined} placeholder="e.g. 5.00" className={input}/></div>
                </ActionForm>}
                <p className="mt-2 text-xs text-[var(--text-body)]">Negotiated rate for subsequent verified calling minutes. Earlier calls retain their effective rate. Practice calls and lead outcomes are not charged. This does not change plan limits or subscription terms.</p>
                {!!rates?.versions.length && <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium">Rate history</summary><ul className="mt-2 space-y-1">{rates.versions.map((v,i)=><li key={i}>₹{(v.paise/100).toFixed(2)} / min · {dt(v.effectiveAt)}</li>)}</ul></details>}
              </div>
              {wlBy.has(o.id) && (
                <form action={setWhiteLabel} className="mt-3 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-sm">
                  <input type="hidden" name="id" value={o.id} />
                  <label className="flex items-center gap-2"><input type="checkbox" name="enabled" defaultChecked={wlBy.get(o.id)?.white_label_enabled} />White label</label>
                  <label className="flex items-center gap-2"><input type="checkbox" name="hide" defaultChecked={wlBy.get(o.id)?.hide_powered_by} />Hide &quot;Powered by&quot;</label>
                  <button className={btnGhost}>Save</button>
                </form>
              )}
              <div className="mt-3 flex flex-wrap items-start gap-2 border-t border-slate-100 pt-3">
                <form action={setPartnerStatus}><input type="hidden" name="id" value={o.id} />
                  {o.status === "active" ? <button name="status" value="suspended" className={btnDanger}>Suspend</button> : <button name="status" value="active" className={btnGhost}>Reactivate</button>}</form>
                <ActionForm action={reinvitePartnerAdmin} submit="Invite admin" className="flex items-center gap-2"><input type="hidden" name="org_id" value={o.id} /><input name="email" type="email" placeholder="admin@partner.com" className={input + " w-56"} /></ActionForm>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
