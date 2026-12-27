import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ActionForm } from "@/components/simple-form";
import { CarrierFields } from "@/components/carrier-fields";
import { Badge, Card, Notice, PageHeader, input, label } from "@/components/ui";
import { saveTelephony, testPhoneLine } from "../../actions";

export default async function ClientLinePage({ params }: { params: Promise<{ orgId: string }> }) {
  await requireRole("super_admin");
  const { orgId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(orgId)) notFound();
  const supabase = await createClient();
  const [{ data: org }, { data: l }, { data: assigns }, { data: kbs }] = await Promise.all([
    supabase.from("organizations").select("id, name").eq("id", orgId).maybeSingle(),
    supabase.from("org_telephony").select("provider, mode, caller_id, kyc_status").eq("org_id", orgId).maybeSingle(),
    supabase.from("project_assignments").select("org_id, project_id, projects(name)").eq("org_id", orgId),
    supabase.from("project_kb_versions").select("project_id").eq("status", "approved"),
  ]);
  if (!org) notFound();
  const { data: logins } = await createAdminClient().from("org_carrier_logins").select("provider, caller_id, credentials_enc").eq("org_id", orgId);
  const saved: Record<string, string> = Object.fromEntries((logins ?? []).filter((x) => x.credentials_enc).map((x) => [x.provider as string, String(x.caller_id ?? "")]));
  const approved = new Set((kbs ?? []).map((k) => k.project_id));
  const projects = (assigns ?? []).filter((a) => approved.has(a.project_id)).map((a) => ({ id: a.project_id as string, name: String((Array.isArray(a.projects) ? a.projects[0] : a.projects)?.name ?? "Project") }));
  return (
    <>
      <PageHeader title={org.name} subtitle="Phone line. Credentials are encrypted and can never be read back." actions={<Link className="text-sm underline" href="/admin/telephony">← All clients</Link>} />
      <div className="space-y-3">
        <Card title="Line">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
            <Badge tone={l?.kyc_status === "verified" ? "green" : l ? "amber" : "slate"}>{l ? `KYC ${l.kyc_status}` : "No line yet"}</Badge>
            {l && <span>{l.provider === "vobiz" ? "Vobiz" : l.provider === "plivo" ? "Plivo" : "Exotel"} · {l.caller_id}</span>}
          </div>
          <ActionForm key={`${l?.provider}-${l?.caller_id}-${l?.kyc_status}-${l?.mode}`} action={saveTelephony} submit="Save" className="grid gap-2 sm:grid-cols-3">
            <input type="hidden" name="org_id" value={org.id} />
            <CarrierFields provider={l?.provider ?? "plivo"} callerId={l?.caller_id ?? ""} saved={saved} />
            <div><label className={label} htmlFor="kyc">KYC</label><select id="kyc" name="kyc_status" defaultValue={l?.kyc_status ?? "pending"} className={input}><option value="pending">Pending</option><option value="verified">Verified</option><option value="rejected">Rejected</option></select></div>
            <div><label className={label} htmlFor="mode">Whose account</label><select id="mode" name="mode" defaultValue={l?.mode ?? "platform"} className={input}><option value="platform">CallWale account</option><option value="byot">Client&apos;s own account</option></select></div>
          </ActionForm>
        </Card>
        {l?.kyc_status === "verified" && (
          <Card title="Test this line">
            <p className="mb-3 text-xs text-slate-500">Rings one number through the <b>saved</b> carrier ({l.provider === "vobiz" ? "Vobiz" : l.provider === "plivo" ? "Plivo" : "Exotel"}, {l.caller_id}), with the project&apos;s agent. To test another carrier, pick it above and press Save first. Billed like a real call.</p>
            {projects.length === 0 ? <Notice tone="amber">No project with an approved knowledge base is assigned to this client yet.</Notice> : (
              <ActionForm action={testPhoneLine} submit="Call this number now" className="grid gap-2 sm:grid-cols-3">
                <input type="hidden" name="org_id" value={org.id} />
                <div><label className={label} htmlFor="tp">Project (agent)</label><select id="tp" name="project_id" className={input} defaultValue={projects[0].id}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
                <div><label className={label} htmlFor="tn">Number to call</label><input id="tn" name="phone" className={input} placeholder="98765 43210" inputMode="tel" autoComplete="off" /></div>
                <div><label className={label} htmlFor="tm">Name (what the agent calls them)</label><input id="tm" name="name" className={input} placeholder="Test" /></div>
                <label className="col-span-full flex items-center gap-2 text-sm"><input type="checkbox" name="own_number" /> This is my own number, or the person agreed to a test call.</label>
              </ActionForm>
            )}
          </Card>
        )}
      </div>
    </>
  );
}
