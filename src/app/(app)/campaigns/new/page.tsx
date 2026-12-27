import { requireCalling } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/simple-form";
import { Card, Notice, PageHeader, input, label } from "@/components/ui";
import { LANGS } from "@/lib/training";
import { FollowupOptions } from "@/components/followup-options";
import { createCampaign } from "../actions";

export default async function NewCampaignPage() {
  await requireCalling("partner_admin");
  const supabase = await createClient();
  const { data: projects } = await supabase.from("projects").select("id, name").order("name");
  return (
    <>
      <PageHeader title="New campaign" subtitle="Choose a product or project and calling rules. Non-property campaigns can be prepared but are not enabled for live calling yet." />
      {(projects ?? []).length === 0 ? <Notice>No projects are assigned to you yet.</Notice> : (
        <div className="max-w-xl"><Card>
          <ActionForm action={createCampaign} submit="Create campaign">
            <div><label className={label}>Name</label><input name="name" required className={input} placeholder="e.g. December follow-up" /></div>
            <div><label className={label}>Product / project</label>
              <select name="project_id" required className={input}><option value="">Select…</option>{projects!.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div><label className={label} htmlFor="language">Language of the calls</label>
              <select id="language" name="language" defaultValue="project" className={input}><option value="project">Project default</option>{LANGS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select>
              <p className="mt-1.5 text-xs text-slate-500">The agent opens in this language and follows the customer if they switch to Hindi or English.</p></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className={label}>Calling window start</label><input type="time" name="window_start" defaultValue="10:00" className={input} /></div>
              <div><label className={label}>Calling window end</label><input type="time" name="window_end" defaultValue="19:00" className={input} /></div>
            </div>
            <p className="text-xs text-slate-500">Times are IST.</p>
            <FollowupOptions />
            <div className="grid grid-cols-2 gap-3">
              <div><label className={label}>Retries per lead (0–3)</label><input type="number" name="max_retries" min={0} max={3} defaultValue={1} className={input} /></div>
              <div><label className={label}>Concurrent calls (1–20)</label><input type="number" name="concurrency" min={1} max={20} defaultValue={1} className={input} /></div>
              <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" name="auto_enroll" className="mt-1" /><span><b>Always on: call every new lead within a minute.</b> Leads that arrive from your CRM, Meta lead forms or the API are called as soon as they come in, inside the calling window. The campaign keeps running until you stop it.</span></label>
            </div>
          </ActionForm>
        </Card></div>
      )}
    </>
  );
}
