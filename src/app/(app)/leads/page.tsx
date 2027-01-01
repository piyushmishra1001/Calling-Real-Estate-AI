import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, Pager, btn, btnGhost, input, LEAD_TONE, words } from "@/components/ui";
import { daysAgoIso, dt } from "@/lib/format";
import { loadPriceFloors } from "@/lib/insights/price";
import { BAND_LABEL, BAND_TONE, scoreLead, strongestVisitStatus } from "@/lib/insights/score";
import { bulkAssign } from "./actions";
import { industryOfCategory, statusWord, summaryLine, profileFor } from "@/lib/industry-profiles";

const PAGE = 20;
const STATUSES = ["new", "queued", "calling", "connected", "interested", "callback_requested", "visit_requested", "visit_confirmed", "visit_attended", "converted", "not_interested", "wrong_number", "do_not_contact"];

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ [k: string]: string | string[] | undefined }> }) {
  const s = await requireRole("partner_admin", "partner_employee");
  const sp = await searchParams;
  const status = typeof sp.status === "string" && STATUSES.includes(sp.status) ? sp.status : "";
  const project = typeof sp.project === "string" ? sp.project : "";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 60) : "";
  const page = Math.max(1, Number(sp.page) || 1);

  const supabase = await createClient();
  let query = supabase
    .from("leads")
    .select("id, name, project_id, phone, status, consent_status, budget, purchase_timeline, source, created_at, last_interaction_at, next_follow_up_at, enquiry_type, preferred_config, preferred_location, details, projects(name, category), profiles:assigned_to(full_name, email)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE, page * PAGE - 1);
  if (status) query = query.eq("status", status);
  if (project) query = query.eq("project_id", project);
  if (q) query = query.or(`name.ilike.%${q.replace(/[%,()]/g, "")}%,phone.ilike.%${q.replace(/[%,()]/g, "")}%`);

  const [{ data: leads, count }, { data: projects }, { data: employees }] = await Promise.all([
    query,
    supabase.from("projects").select("id, name").order("name"),
    s.role === "partner_admin" ? supabase.from("profiles").select("id, full_name, email").eq("role", "partner_employee").eq("is_active", true) : Promise.resolve({ data: [] as { id: string; full_name: string | null; email: string | null }[] }),
  ]);

  // Scores for the leads on this page only: two small lookups, not the whole pipeline.
  const ids = (leads ?? []).map((l) => l.id);
  const [{ data: acts }, { data: vis }] = ids.length
    ? await Promise.all([
        supabase.from("lead_activities").select("lead_id").in("lead_id", ids).gte("created_at", daysAgoIso(30)),
        supabase.from("site_visits").select("lead_id, status").in("lead_id", ids),
      ])
    : [{ data: [] as { lead_id: string }[] }, { data: [] as { lead_id: string; status: string }[] }];
  const floors = await loadPriceFloors(supabase, (leads ?? []).map((l) => l.project_id));
  const actCount = new Map<string, number>();
  for (const a of acts ?? []) actCount.set(a.lead_id, (actCount.get(a.lead_id) ?? 0) + 1);
  const visitsBy = new Map<string, string[]>();
  for (const v of vis ?? []) visitsBy.set(v.lead_id, [...(visitsBy.get(v.lead_id) ?? []), v.status]);
  const industryOf = (l: NonNullable<typeof leads>[number]) => {
    const pr = Array.isArray(l.projects) ? l.projects[0] : l.projects;
    return industryOfCategory(pr?.category);
  };
  const scoreOf = (l: NonNullable<typeof leads>[number]) =>
    scoreLead({
      industry: industryOf(l), details: l.details,
      price_floor: floors.get(l.project_id) ?? null,
      status: l.status, budget: l.budget == null ? null : Number(l.budget), purchase_timeline: l.purchase_timeline, source: l.source,
      created_at: l.created_at, last_interaction_at: l.last_interaction_at, next_follow_up_at: l.next_follow_up_at,
      recent_activity_count: actCount.get(l.id) ?? 0, visit_status: strongestVisitStatus(visitsBy.get(l.id) ?? []),
    });
  const isAdmin = s.role === "partner_admin";
  const total = count ?? 0;
  const qs = (p: number) => new URLSearchParams({ ...(status && { status }), ...(project && { project }), ...(q && { q }), page: String(p) }).toString();

  return (
    <>
      <PageHeader
        title="Leads"
        subtitle={s.role === "partner_admin" ? "Everyone who has enquired about your projects." : "The leads assigned to you."}
        actions={isAdmin ? (
          <div className="flex flex-wrap gap-2">
            {/* A file download, not a page: a plain link is correct here. */}
            <Link href="/leads/new" className={btn}>Add a lead</Link>
            <Link href="/leads/import" className={btnGhost}>Upload a list</Link>
            <a href="/leads/export" download className={btnGhost + " !hidden sm:!inline-flex"}>Download list</a>
          </div>
        ) : undefined}
      />
      <form className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:gap-3 sm:flex-wrap sm:items-center">
        <input name="q" defaultValue={q} placeholder="Search by name or phone" className={input + " col-span-2 sm:max-w-xs"} />
        <select name="status" defaultValue={status} className={input + " sm:max-w-[12rem]"}>
          <option value="">Any status</option>
          {STATUSES.map((x) => <option key={x} value={x}>{words(x)}</option>)}
        </select>
        <select name="project" defaultValue={project} className={input + " sm:max-w-[13rem]"}>
          <option value="">All projects</option>
          {(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <button className={btnGhost + " col-span-2"}>Search</button>
      </form>
      <Card>
        {(leads ?? []).length === 0 ? <Empty>No leads here yet. <Link href="/leads/new" className="font-medium text-[var(--brand)]">Click here to add one</Link>, or <Link href="/leads/import" className="font-medium text-[var(--brand)]">click here to upload a list</Link>.</Empty> : (
          <form action={bulkAssign}>
          {isAdmin && (
            <div className="mb-3 hidden flex-wrap items-center gap-2 text-sm sm:flex">
              <span className="text-slate-600">For the leads you tick:</span>
              <select name="assigned_to" className={input + " max-w-[13rem]"}>
                <option value="">Take off the team member</option>
                {(employees ?? []).map((e) => <option key={e.id} value={e.id}>Assign to {e.full_name ?? e.email}</option>)}
              </select>
              <button className={btnGhost}>Save</button>
            </div>
          )}
          {/* Phones: two lines per lead, and the whole row opens it. */}
          <ul className="-m-4 divide-y divide-[var(--border-subtle)] sm:hidden">
            {leads!.map((l) => {
              const r = scoreOf(l);
              return (
                <li key={l.id}>
                  <Link href={`/leads/${l.id}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3">
                    <span className="truncate font-medium">{l.name}</span>
                    <span className="justify-self-end"><Badge tone={LEAD_TONE[l.status] ?? "slate"}>{statusWord(industryOf(l), l.status, words)}</Badge></span>
                    <span className="truncate text-sm text-[var(--text-body)]">{l.phone}{r.band === "excluded" ? "" : ` · ${BAND_LABEL[r.band]}`}</span>
                    <span className="text-right text-xs text-[var(--text-body)]">{l.next_follow_up_at ? dt(l.next_follow_up_at) : "No follow-up"}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="hidden sm:block">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs font-medium uppercase tracking-wide text-slate-500">{isAdmin && <th className="w-8 pb-3" />}<th className="pb-3">Lead</th><th className="pb-3">Priority</th><th className="pb-3">Key details</th><th className="pb-3">Where they are</th><th className="pb-3">Looked after by</th><th className="pb-3">Next follow-up</th></tr></thead>
              <tbody>
                {leads!.map((l) => {
                  const owner = Array.isArray(l.profiles) ? l.profiles[0] : l.profiles;
                  const r = scoreOf(l);
                  return (
                    <tr key={l.id} className="border-t border-[var(--border-subtle)] hover:bg-[var(--surface-sunken)]">
                      {isAdmin && <td className="py-3 pr-2"><input type="checkbox" name="ids" value={l.id} aria-label={`Select ${l.name}`} /></td>}
                      <td className="py-3 pr-4"><Link href={`/leads/${l.id}`} className="block font-medium text-[var(--text-title)] hover:text-[var(--brand-accent)]">{l.name}</Link><span className="t-sub">{l.phone}</span></td>
                      <td className="py-3 pr-4 badge-cell">{r.band === "excluded" ? <span className="text-slate-400">—</span> : <span title={r.reasons.map((x) => `${x.label}: ${x.points}/${x.max}`).join("\n")}><Badge tone={BAND_TONE[r.band]}>{BAND_LABEL[r.band]}</Badge></span>}</td>
                      <td className="py-3 pr-4 text-slate-600">{summaryLine(profileFor(industryOf(l)), l) || "—"}</td>
                      <td className="py-3 pr-4 badge-cell"><Badge tone={LEAD_TONE[l.status] ?? "slate"}>{statusWord(industryOf(l), l.status, words)}</Badge></td>
                      <td className="py-3 pr-4 text-slate-600">{owner?.full_name ?? owner?.email ?? "No one yet"}</td>
                      <td className="py-3 text-slate-600">{dt(l.next_follow_up_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </form>
        )}
      </Card>
      <Pager page={page} pageSize={PAGE} total={total} href={(p) => `/leads?${qs(p)}`} />
    </>
  );
}
