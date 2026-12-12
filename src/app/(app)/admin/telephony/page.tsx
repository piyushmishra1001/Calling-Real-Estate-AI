import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/simple-form";
import { Badge, Card, Notice, PageHeader, input, label } from "@/components/ui";
import { saveTelephony } from "../actions";

export default async function TelephonyPage() {
  await requireRole("super_admin");
  const supabase = await createClient();
  const [{ data: orgs }, { data: lines, error }] = await Promise.all([
    supabase.from("organizations").select("id, name").order("name"),
    supabase.from("org_telephony").select("org_id, provider, mode, caller_id, kyc_status"),
  ]);
  if (error) return <Notice tone="amber">Run migration 0015_dialer.sql in Supabase, then refresh.</Notice>;
  const by = new Map((lines ?? []).map((l) => [l.org_id, l]));
  return (
    <>
      <PageHeader title="Phone lines" subtitle="The Exotel line each client calls from. Credentials are encrypted and cannot be read back. A line only dials once its KYC is marked Verified." />
      <div className="space-y-4">
        {(orgs ?? []).map((o) => {
          const l = by.get(o.id);
          return (
            <Card key={o.id} title={o.name}>
              <div className="mb-3 flex gap-2 text-sm"><Badge tone={l?.kyc_status === "verified" ? "green" : l ? "amber" : "slate"}>{l ? `KYC ${l.kyc_status}` : "No line yet"}</Badge>{l && <span>{l.caller_id} · {l.mode === "byot" ? "client's own account" : "CallWale account"}</span>}</div>
              <ActionForm action={saveTelephony} submit="Save" className="grid gap-2 sm:grid-cols-3">
                <input type="hidden" name="org_id" value={o.id} />
                <div><label className={label}>Caller number / ExoPhone</label><input name="caller_id" defaultValue={l?.caller_id ?? ""} className={input} /></div>
                <div><label className={label}>KYC</label><select name="kyc_status" defaultValue={l?.kyc_status ?? "pending"} className={input}><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></div>
                <div><label className={label}>Whose account</label><select name="mode" defaultValue={l?.mode ?? "platform"} className={input}><option value="platform">CallWale account</option><option value="byot">Client's own account</option></select></div>
                <div><label className={label}>Exotel account SID</label><input name="account_sid" className={input} autoComplete="off" /></div>
                <div><label className={label}>API key</label><input name="api_key" className={input} autoComplete="off" /></div>
                <div><label className={label}>API token</label><input name="api_token" type="password" className={input} autoComplete="new-password" placeholder={l ? "leave blank to keep" : ""} /></div>
                <div><label className={label}>Subdomain (optional)</label><input name="subdomain" className={input} placeholder="api.exotel.com" /></div>
                <div className="sm:col-span-2"><label className={label}>Voice flow URL</label><input name="flow_url" className={input} placeholder="http://my.exotel.com/…/exoml/start_voice/…" /></div>
              </ActionForm>
            </Card>
          );
        })}
      </div>
    </>
  );
}
