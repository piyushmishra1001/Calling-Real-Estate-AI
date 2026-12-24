import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Badge, Card, Notice, PageHeader, Pager, Stat, btn, btnGhost, input } from "@/components/ui";
import { OUTCOMES, RANGES, TEST_PROJECT, daily, groupBy, kpis, parseFilters, dateWindow, type Group } from "@/lib/call-analytics";
import { loadRows } from "@/lib/call-analytics-data";

const PAGE = 20;
const inr = (n: number | null, d = 2) => (n === null ? "—" : `₹${n.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d })}`);
const pc = (n: number | null) => (n === null ? "—" : `${(n * 100).toFixed(1)}%`);
const mins = (s: number) => (s >= 3600 ? `${(s / 3600).toFixed(1)} h` : `${(s / 60).toFixed(1)} min`);
const dur = (s: number | null) => (s === null ? "—" : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`);
const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
const sel = `${input} py-1.5 text-sm`;

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireRole("super_admin", "partner_admin", "partner_employee");
  const sp = await searchParams;
  const f = parseFilters(sp);
  const admin = s.role === "super_admin";
  const supabase = await createClient();
  const [{ rows, truncated, error }, { data: projects }, { data: orgs }, { data: campaigns }] = await Promise.all([
    loadRows(f, admin),
    supabase.from("projects").select("id, name").order("name"),
    admin ? supabase.from("organizations").select("id, name").order("name") : Promise.resolve({ data: [] as { id: string; name: string }[] }),
    supabase.from("campaigns").select("id, name").order("created_at", { ascending: false }).limit(200),
  ]);
  if (error) return <Notice tone="red">Could not load calls: {error}</Notice>;

  const pn = new Map<string, string>([[TEST_PROJECT, "Test calls"], ...(projects ?? []).map((p) => [p.id, p.name] as [string, string])]), on = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  const k = kpis(rows, admin);
  const trend = daily(rows, dateWindow(f).from);
  const maxDay = Math.max(1, ...trend.map((d) => d.dials));
  const byProject = groupBy(rows, (r) => (r.isTest ? TEST_PROJECT : r.projectId ?? "—"), admin);
  const byOutcome = groupBy(rows, (r) => r.outcome, admin);
  const byOrg = admin ? groupBy(rows, (r) => r.orgId, true) : [];
  const byHour = groupBy(rows.filter((r) => r.provider !== "browser_test"), (r) => String(r.hour).padStart(2, "0"), false).sort((a, b) => a.key.localeCompare(b.key));
  const maxHour = Math.max(1, ...byHour.map((h) => h.answered));
  const totalPlaced = trend.reduce((x, d) => x + d.dials, 0), totalAnswered = trend.reduce((x, d) => x + d.answered, 0);
  const busiestDay = trend.reduce<(typeof trend)[number] | null>((best, d) => (!best || d.dials > best.dials ? d : best), null);
  const bestHour = byHour.reduce<(typeof byHour)[number] | null>((best, h) => (!best || h.answered > best.answered ? h : best), null);
  const page = Math.min(f.page, Math.max(1, Math.ceil(rows.length / PAGE)));
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const leadIds = [...new Set(shown.map((r) => r.leadId).filter(Boolean) as string[])];
  const { data: leadRows } = leadIds.length ? await (admin ? createAdminClient() : supabase).from("leads").select("id, name").in("id", leadIds) : { data: [] as { id: string; name: string }[] };
  const ln = new Map((leadRows ?? []).map((l) => [l.id, l.name]));
  const qs = (over: Record<string, string>) => new URLSearchParams(Object.entries({ ...sp, ...over }).filter(([, v]) => v) as [string, string][]).toString();
  const exportQs = new URLSearchParams(Object.entries(sp).filter(([key, v]) => v && key !== "page") as [string, string][]).toString();

  const table = (title: string, groups: Group[], name: (key: string) => string) => (
    <Card title={title}>
      <div className="overflow-x-auto px-4 pb-3"><table className="w-full min-w-[420px] text-left text-sm">
        <thead><tr className="border-b text-xs text-slate-500"><th className="py-2 pr-3">&nbsp;</th><th className="pr-3 text-right">Calls</th><th className="pr-3 text-right">Answered</th><th className="pr-3 text-right">Talks</th><th className="pr-3 text-right">Interested</th>{admin && <th className="text-right">Spend</th>}</tr></thead>
        <tbody>{groups.map((g) => <tr key={g.key} className="border-b last:border-0"><td className="py-2 pr-3">{name(g.key)}</td><td className="pr-3 text-right">{g.dials}</td><td className="pr-3 text-right">{g.dials ? `${Math.round((g.answered / g.dials) * 100)}%` : "—"}</td><td className="pr-3 text-right">{g.conversations}</td><td className="pr-3 text-right">{g.interested + g.callbacks}</td>{admin && <td className="text-right">{inr(g.spend)}</td>}</tr>)}
          {groups.length === 0 && <tr><td colSpan={6} className="py-4 text-center text-slate-500">No calls.</td></tr>}</tbody></table></div>
    </Card>
  );

  return (
    <>
      <PageHeader title="Analytics" subtitle={admin ? "Every client's calling performance and cost. Filter by client, project, result and date." : "How your calling is performing. Filter by project, result and date."} actions={<a href={`/api/analytics/export?${exportQs}`} className={btnGhost}>Export CSV</a>} />
      <form method="get" className="mb-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-3 md:grid-cols-4 xl:grid-cols-8">
        <label className="text-xs text-slate-500">Date<select name="range" defaultValue={f.range} className={sel}>{Object.entries(RANGES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className="text-xs text-slate-500">From (custom)<input type="date" name="from" defaultValue={f.from} className={sel} /></label>
        <label className="text-xs text-slate-500">To (custom)<input type="date" name="to" defaultValue={f.to} className={sel} /></label>
        {admin && <label className="text-xs text-slate-500">Client<select name="org" defaultValue={f.org} className={sel}><option value="">All clients</option>{(orgs ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
        <label className="text-xs text-slate-500">Project<select name="project" defaultValue={f.project} className={sel}><option value="">All projects</option><option value={TEST_PROJECT}>Test calls</option>{(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label className="text-xs text-slate-500">Calling round<select name="campaign" defaultValue={f.campaign} className={sel}><option value="">All rounds</option>{(campaigns ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="text-xs text-slate-500">Result<select name="outcome" defaultValue={f.outcome} className={sel}><option value="">Any result</option>{Object.entries(OUTCOMES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="not_answered">Not answered</option></select></label>
        <label className="text-xs text-slate-500">Answered<select name="answered" defaultValue={f.answered} className={sel}><option value="">Any</option><option value="yes">Answered</option><option value="no">Not answered</option></select></label>
        <div className="flex items-end gap-2"><button className={btn}>Apply</button><Link href="/analytics" className={btnGhost}>Reset</Link></div>
      </form>
      {truncated && <div className="mb-3"><Notice tone="amber">Showing the latest 5,000 calls for these filters. Narrow the dates for exact totals.</Notice></div>}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Calls placed" value={k.dials} hint={`${k.answered} answered`} />
        <Stat label="Answer rate" value={pc(k.answerRate)} hint="Answered ÷ calls placed" />
        <Stat label="Conversations" value={k.conversations} hint={`${mins(k.talkSeconds)} talk time · avg ${dur(k.avgTalk)}`} />
        <Stat label="Interested or callback" value={k.interested + k.callbacks} hint={`${pc(k.conversion)} of conversations · ${k.optOuts} opted out`} />
      </div>
      {admin && <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total spend" value={inr(k.spend)} hint="Estimated, excludes GST" />
        <Stat label="Cost per conversation" value={inr(k.perConversation)} />
        <Stat label="Cost per talk minute" value={inr(k.perTalkMinute)} />
        <Stat label="Wasted on non-conversations" value={inr(k.wasted)} />
      </div>}
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card title="Calls per day">
          <p className="mb-2 text-sm text-[var(--text-body)]">{totalPlaced} call{totalPlaced === 1 ? "" : "s"} placed, {totalAnswered} answered{busiestDay && busiestDay.dials ? `. Busiest day: ${dayLabel(busiestDay.day)} (${busiestDay.dials}).` : "."}</p>
          <Bars
            items={trend.map((d, i) => ({ key: d.day, label: dayLabel(d.day), show: trend.length <= 10 || i % Math.ceil(trend.length / 8) === 0, value: d.dials, inner: d.answered, tip: `${dayLabel(d.day)}: ${d.dials} placed, ${d.answered} answered` }))}
            max={maxDay}
          />
          <div className="mt-2 flex gap-4 text-xs text-slate-500"><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-[var(--brand)]" />Answered</span><span><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-slate-300" />Not answered</span><span>Number on top = calls placed</span></div>
        </Card>
        <Card title="Best time to call (answered calls by hour, IST)">
          <p className="mb-2 text-sm text-[var(--text-body)]">{bestHour && bestHour.answered ? `Most calls were answered around ${hourLabel(bestHour.key)} (${bestHour.answered} of ${bestHour.dials}).` : "No answered calls in this period yet."}</p>
          <Bars
            items={byHour.map((h, i) => ({ key: h.key, label: hourLabel(h.key), show: byHour.length <= 12 || i % 2 === 0, value: h.answered, tip: `${hourLabel(h.key)}: ${h.answered} answered of ${h.dials} placed`, highlight: bestHour?.key === h.key && h.answered > 0 }))}
            max={maxHour}
            single
          />
          <div className="mt-2 text-xs text-slate-500">Number on top = calls answered in that hour.</div>
        </Card>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {table("By project", byProject, (key) => pn.get(key) ?? "—")}
        {table("By result", byOutcome, (key) => OUTCOMES[key] ?? (key === "not_answered" ? "Not answered" : key))}
      </div>
      {admin && <div className="mt-3">{table("By client", byOrg, (key) => on.get(key) ?? "—")}</div>}
      <div className="mt-3">
        <Card title={`Calls (${rows.length})`}>
          <div className="overflow-x-auto px-4 pb-3">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead><tr className="border-b text-xs text-slate-500"><th className="py-2 pr-3">When (IST)</th>{admin && <th className="pr-3">Client</th>}<th className="pr-3">Project</th><th className="pr-3">Lead</th><th className="pr-3">Result</th><th className="pr-3 text-right">Talk</th>{admin && <th className="text-right">Cost</th>}</tr></thead>
              <tbody>{shown.map((r) => <tr key={r.id} className="border-b last:border-0"><td className="py-2 pr-3 whitespace-nowrap">{ist(r.at)}</td>{admin && <td className="pr-3">{on.get(r.orgId) ?? "—"}</td>}<td className="pr-3">{r.isTest ? <>Test calls{r.projectId && pn.get(r.projectId) ? <span className="text-slate-500"> · {pn.get(r.projectId)}</span> : null}</> : pn.get(r.projectId ?? "") ?? "—"}</td><td className="pr-3">{r.leadId ? <Link href={`/leads/${r.leadId}`} className="text-[var(--brand)] underline">{ln.get(r.leadId) ?? "View"}</Link> : "—"}</td>
                <td className="pr-3"><Badge tone={r.outcome === "interested" || r.outcome === "callback_requested" ? "green" : r.answered ? "amber" : "slate"}>{OUTCOMES[r.outcome] ?? "Not answered"}</Badge></td><td className="pr-3 text-right">{r.talk}s</td>{admin && <td className="text-right">{inr(r.cost)}</td>}</tr>)}
                {rows.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-slate-500">No calls match these filters.</td></tr>}</tbody>
            </table>
            <Pager page={page} pageSize={PAGE} total={rows.length} href={(p) => `/analytics?${qs({ page: String(p) })}`} />
          </div>
        </Card>
      </div>
    </>
  );
}

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const hourLabel = (h: string) => { const n = Number(h); return `${n % 12 === 0 ? 12 : n % 12}${n < 12 ? "am" : "pm"}`; };

/** Simple labelled bar chart: the value sits on each bar, the label under it, so it reads without hovering. */
function Bars({ items, max, single = false }: { items: { key: string; label: string; show: boolean; value: number; inner?: number; tip: string; highlight?: boolean }[]; max: number; single?: boolean }) {
  const H = 96;
  if (items.length === 0) return <p className="py-6 text-center text-sm text-slate-500">No calls in this period.</p>;
  return (
    <div className="flex items-end gap-1" role="img" aria-label="Bar chart">
      {items.map((d) => {
        const h = d.value ? Math.max(4, Math.round((d.value / max) * H)) : 2;
        const ih = d.inner && d.value ? Math.round((d.inner / d.value) * h) : 0;
        return (
          <div key={d.key} className="flex min-w-0 flex-1 flex-col items-center" title={d.tip}>
            <div className="mb-0.5 text-[11px] font-medium leading-4 text-[var(--text-title)]">{d.value || ""}</div>
            <div className="flex w-full max-w-9 flex-col justify-end" style={{ height: H }}>
              <div className={`flex w-full flex-col justify-end rounded-t ${single ? (d.highlight ? "bg-[var(--brand)]" : "bg-emerald-300") : "bg-slate-300"} ${d.value ? "" : "bg-slate-200"}`} style={{ height: h }}>
                {!single && ih > 0 && <div className="w-full rounded-t bg-[var(--brand)]" style={{ height: ih }} />}
              </div>
            </div>
            <div className="mt-1 h-4 whitespace-nowrap text-[11px] leading-4 text-slate-500">{d.show ? d.label : ""}</div>
          </div>
        );
      })}
    </div>
  );
}
