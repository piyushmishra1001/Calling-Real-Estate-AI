import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Empty, Notice, PageHeader, btn, input, label } from "@/components/ui";
import { LANGS } from "@/lib/training";
import { startTestCall } from "../../leads/actions";

/** Super admin: start a live browser call with any agent in any language, using any lead's approved project. No phone call is made. */
export default async function LiveTestPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole("super_admin");
  const error = (await searchParams).error;
  // The super admin login deliberately cannot read client leads, so this list is read on the server and only names are shown.
  const supabase = createAdminClient();
  const [{ data: leads }, { data: orgs }] = await Promise.all([
    supabase.from("leads").select("id, name, org_id, projects(name)").neq("status", "do_not_contact").order("created_at", { ascending: false }).limit(100),
    supabase.from("organizations").select("id, name"),
  ]);
  const orgName = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  return (
    <>
      <PageHeader title="Live test call" subtitle="Talk to an agent in your browser in any language. No phone call is made and nothing is dialled." />
      {error && <Notice tone="red">{error}</Notice>}
      <Card title="Start a live test">
        {(leads ?? []).length === 0 ? <Empty>No leads exist on the platform yet. Add a lead to a project first.</Empty> : (
          <form action={startTestCall} className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="from" value="admin" />
            <div className="sm:col-span-2">
              <label className={label} htmlFor="lead">Lead and project</label>
              <select id="lead" name="id" className={input} required>
                {(leads ?? []).map((l) => {
                  const p = Array.isArray(l.projects) ? l.projects[0] : l.projects;
                  return <option key={l.id} value={l.id}>{orgName.get(l.org_id) ?? "Org"} · {p?.name ?? "Project"} · {l.name}</option>;
                })}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="language">Language</label>
              <select id="language" name="language" className={input} defaultValue="mr-IN">
                <option value="project">Project default</option>
                {LANGS.map(([code, name]) => <option key={code} value={code}>{name}{code === "hi-IN" ? " / Hinglish" : ""}</option>)}
              </select>
            </div>
            <div className="flex items-end"><button className={btn} type="submit">Start live test call</button></div>
            <p className="text-xs text-slate-500 sm:col-span-2">The agent is the one set in the project&apos;s training. Practice calls use the same costs as real ones.</p>
          </form>
        )}
      </Card>
    </>
  );
}
