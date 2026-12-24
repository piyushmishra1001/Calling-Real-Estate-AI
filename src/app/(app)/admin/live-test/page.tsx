import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Empty, Notice, PageHeader, btn, input, label } from "@/components/ui";
import { LANGS } from "@/lib/training";
import { startLiveTest } from "./actions";

/** Super admin: start a live browser call with any agent in any language, using any lead's approved project. No phone call is made. */
export default async function LiveTestPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await requireRole("super_admin");
  const error = (await searchParams).error;
  // The super admin login deliberately cannot read client leads, so this list is read on the server and only names are shown.
  const supabase = createAdminClient();
  const [{ data: projectRows }, { data: assigns }, { data: orgs }] = await Promise.all([
    supabase.from("projects").select("id, name").order("name"),
    supabase.from("project_assignments").select("project_id, org_id"),
    supabase.from("organizations").select("id, name"),
  ]);
  // A project is tested as one of the clients it is assigned to, so each (project, client) pair is one choice.
  const projectName = new Map((projectRows ?? []).map((p) => [p.id, p.name]));
  const projects = (assigns ?? []).filter((a) => projectName.has(a.project_id)).map((a) => ({ id: a.project_id, org_id: a.org_id, name: projectName.get(a.project_id)! })).sort((a, b) => a.name.localeCompare(b.name));
  const orgName = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  return (
    <>
      <PageHeader title="Live test call" subtitle="Talk to an agent in your browser in any language. No phone call is made and nothing is dialled." />
      {error && <Notice tone="red">{error}</Notice>}
      <Card title="Start a live test">
        {projects.length === 0 ? <Empty>No project is assigned to a client yet. Assign one under Products &amp; projects.</Empty> : (
          <form action={startLiveTest} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <div>
              <label className={label} htmlFor="project">Project</label>
              <select id="project" name="project_id" className={input} required>
                {projects.map((p) => <option key={`${p.id}|${p.org_id}`} value={`${p.id}|${p.org_id}`}>{p.name}{(orgs ?? []).length > 1 ? ` (${orgName.get(p.org_id) ?? "Client"})` : ""}</option>)}
              </select>
            </div>
            <div><label className={label} htmlFor="name">Name</label><input id="name" name="name" className={input} required maxLength={80} placeholder="Person's name" autoComplete="off" /></div>
            <div>
              <label className={label} htmlFor="language">Language</label>
              <select id="language" name="language" className={input} defaultValue="mr-IN">
                <option value="project">Project default</option>
                {LANGS.map(([code, name]) => <option key={code} value={code}>{name}{code === "hi-IN" ? " / Hinglish" : ""}</option>)}
              </select>
            </div>
            <div><label className={label} htmlFor="phone">Number</label><input id="phone" name="phone" className={input} required inputMode="tel" placeholder="98XXXXXXXX" autoComplete="off" /></div>
            <div className="sm:col-span-2 lg:col-span-4"><button className={btn} type="submit">Start live test call</button><span className="ml-3 text-xs text-slate-500">Talks in your browser. No phone call is made. Billed like a practice call.</span></div>
          </form>
        )}
      </Card>
    </>
  );
}
