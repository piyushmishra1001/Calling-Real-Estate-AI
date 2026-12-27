import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/simple-form";
import { Badge, Card, Notice, PageHeader, input, label } from "@/components/ui";
import { saveTelephony, testPhoneLine } from "../actions";

export default async function TelephonyPage() {
  await requireRole("super_admin");
  const supabase = await createClient();
  const [{ data: orgs }, { data: lines, error }] = await Promise.all([
    supabase.from("organizations").select("id, name").order("name"),
    supabase.from("org_telephony").select("org_id, provider, mode, caller_id, kyc_status"),
  ]);
  if (error) return <Notice tone="amber">Run migration 0015_dialer.sql in Supabase, then refresh.</Notice>;
  const by = new Map((lines ?? []).map((l) => [l.org_id, l]));
  const [{ data: assigns }, { data: kbs }] = await Promise.all([
    supabase.from("project_assignments").select("org_id, project_id, projects(name)"),
    supabase.from("project_kb_versions").select("project_id").eq("status", "approved"),
  ]);
  const approved = new Set((kbs ?? []).map((k) => k.project_id));
  const testable = (orgId: string) => (assigns ?? []).filter((a) => a.org_id === orgId && approved.has(a.project_id)).map((a) => ({ id: a.project_id as string, name: String((Array.isArray(a.projects) ? a.projects[0] : a.projects)?.name ?? "Project") }));
  return (
    <>
      <PageHeader title="Phone lines" subtitle="The Exotel or Vobiz line each client calls from. Credentials are encrypted and cannot be read back. A line only dials once its KYC is marked Verified." />
      <div className="space-y-4">
        {(orgs ?? []).map((o) => {
          const l = by.get(o.id);
          return (
            <Card key={o.id} title={o.name}>
              <div className="mb-3 flex gap-2 text-sm"><Badge tone={l?.kyc_status === "verified" ? "green" : l ? "amber" : "slate"}>{l ? `KYC ${l.kyc_status}` : "No line yet"}</Badge>{l && <span>{l.provider === "vobiz" ? "Vobiz" : l.provider === "plivo" ? "Plivo" : "Exotel"} · {l.caller_id} · {l.mode === "byot" ? "client\u2019s own account" : "CallWale account"}</span>}</div>
              <ActionForm key={`${o.id}-${l?.provider}-${l?.caller_id}-${l?.kyc_status}`} action={saveTelephony} submit="Save" className="grid gap-2 sm:grid-cols-3">
                <input type="hidden" name="org_id" value={o.id} />
                <div><label className={label}>Carrier</label><select name="provider" defaultValue={l?.provider ?? "exotel"} className={input}><option value="exotel">Exotel</option><option value="vobiz">Vobiz</option><option value="plivo">Plivo</option></select></div>
                <div><label className={label}>Caller number / ExoPhone</label><input name="caller_id" defaultValue={l?.caller_id ?? ""} className={input} /></div>
                <div><label className={label}>KYC</label><select name="kyc_status" defaultValue={l?.kyc_status ?? "pending"} className={input}><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></div>
                <div><label className={label}>Whose account</label><select name="mode" defaultValue={l?.mode ?? "platform"} className={input}><option value="platform">CallWale account</option><option value="byot">Client&apos;s own account</option></select></div>
                <div><label className={label}>Exotel account SID</label><input name="account_sid" className={input} autoComplete="off" /></div>
                <div><label className={label}>API key</label><input name="api_key" className={input} autoComplete="off" /></div>
                <div><label className={label}>API token</label><input name="api_token" type="password" className={input} autoComplete="new-password" placeholder={l ? "leave blank to keep" : ""} /></div>
                <div><label className={label}>Subdomain (optional)</label><input name="subdomain" className={input} placeholder="api.exotel.com" /></div>
                <div className="sm:col-span-2"><label className={label}>Voice flow URL</label><input name="flow_url" className={input} placeholder="http://my.exotel.com/…/exoml/start_voice/…" /></div>
                <div className="sm:col-span-3 border-t pt-2 text-xs text-slate-500">Vobiz or Plivo (leave the Exotel fields above blank; for Plivo the Auth ID and Auth token from the Plivo console): enter these at most once, never in chat or email.</div>
                <div><label className={label}>Auth ID (Vobiz / Plivo)</label><input name="vobiz_auth_id" className={input} autoComplete="off" placeholder="MA_…" /></div>
                <div><label className={label}>Auth token (Vobiz / Plivo)</label><input name="vobiz_token" type="password" className={input} autoComplete="new-password" placeholder={l ? "leave blank to keep" : ""} /></div>
                <div><label className={label}>Voice worker address</label><input name="worker_url" className={input} placeholder="https://your-worker.example.com" /></div>
              </ActionForm>
              {l?.kyc_status === "verified" && (
                <div className="mt-4 border-t pt-4">
                  <div className="mb-2 text-sm font-semibold">Test this phone line</div>
                  <p className="mb-3 text-xs text-slate-500">Rings one number through this line right now, with the project&apos;s agent. Billed like a real call.</p>
                  {testable(o.id).length === 0 ? <Notice tone="amber">No project with an approved knowledge base is assigned to this client yet.</Notice> : (
                    <ActionForm action={testPhoneLine} submit="Call this number now" className="grid gap-2 sm:grid-cols-3">
                      <input type="hidden" name="org_id" value={o.id} />
                      <div><label className={label}>Project (agent)</label><select name="project_id" className={input} defaultValue={testable(o.id)[0].id}>{testable(o.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
                      <div><label className={label}>Number to call</label><input name="phone" className={input} placeholder="98765 43210" inputMode="tel" autoComplete="off" /></div>
                      <div><label className={label}>Name (what the agent calls them)</label><input name="name" className={input} placeholder="Test" /></div>
                      <label className="col-span-full flex items-center gap-2 text-sm"><input type="checkbox" name="own_number" /> This is my own number, or the person agreed to a test call.</label>
                    </ActionForm>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
