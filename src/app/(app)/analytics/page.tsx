import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Badge, Card, Notice, PageHeader, Pager, Stat, btnGhost } from "@/components/ui";
import { FilterBar } from "@/components/filter-bar";
import { TrendChart } from "@/components/trend-chart";
import { OUTCOMES, RANGES, TEST_PROJECT, daily, groupBy, kpis, parseFilters, dateWindow, type Group } from "@/lib/call-analytics";
import { loadRows } from "@/lib/call-analytics-data";

const PAGE = 20;
const inr = (n: number | null, d = 2) => (n === null ? "—" : `₹${n.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d })}`);
const pc = (n: number | null) => (n === null ? "—" : `${(n * 100).toFixed(1)}%`);
const mins = (s: number) => (s >= 3600 ? `${(s / 3600).toFixed(1)} h` : `${(s / 60).toFixed(1)} min`);
const dur = (s: number | null) => (s === null ? "—" : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`);
const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });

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
  const byProject = groupBy(rows, (r) => (r.isTest ? TEST_PROJECT : r.projectId ?? "—"), admin);
  const byOutcome = groupBy(rows, (r) => r.outcome, admin);
  const byOrg = admin ? groupBy(rows, (r) => r.orgId, true) : [];
  const byHour = groupBy(rows.filter((r) => r.provider !== "browser_test"), (r) => String(r.hour).padStart(2, "0"), false).sort((a, b) => a.key.localeCompare(b.key));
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
      <table>
        <thead><tr><th>{title.replace(/^By /, "").replace(/^\w/, (c) => c.toUpperCase())}</th><th className="text-right">Calls</th><th className="text-right">Answered</th><th className="text-right">Talks</th><th className="text-right">Interested</th>{admin && <th className="text-right">Spend</th>}</tr></thead>
        <tbody>{groups.map((g) => <tr key={g.key}><td className="font-medium">{name(g.key)}</td><td data-label="Calls" className="text-right">{g.dials}</td><td data-label="Answered" className="text-right">{g.dials ? `${Math.round((g.answered / g.dials) * 100)}%` : "—"}</td><td data-label="Talks" className="text-right">{g.conversations}</td><td data-label="Interested" className="text-right">{g.interested + g.callbacks}</td>{admin && <td data-label="Spend" className="text-right">{inr(g.spend)}</td>}</tr>)}
          {groups.length === 0 && <tr><td colSpan={6} className="!py-6 text-center text-[var(--text-body)]">No calls in this period.</td></tr>}</tbody></table>
    </Card>
  );

  return (
    <>
      <PageHeader title="Analytics" subtitle={admin ? "Every client's calling performance and cost." : "How your calling is performing."} actions={<a href={`/api/analytics/export?${exportQs}`} className={btnGhost}><i className="ri-download-2-line" aria-hidden="true" />Export CSV</a>} />
      <FilterBar path="/analytics" fields={[
        { name: "range", label: "Date", value: f.range, none: "7d", pinned: true, options: Object.entries(RANGES) },
        { name: "from", label: "From", value: f.range === "custom" ? f.from ?? "" : "", onlyWhen: "range" },
        { name: "to", label: "To", value: f.range === "custom" ? f.to ?? "" : "", onlyWhen: "range" },
        ...(admin ? [{ name: "org", label: "Client", value: f.org ?? "", options: [["", "All clients"], ...(orgs ?? []).map((o): [string, string] => [o.id, o.name])] as [string, string][] }] : []),
        { name: "project", label: "Project", value: f.project ?? "", options: [["", "All projects"], [TEST_PROJECT, "Test calls"], ...(projects ?? []).map((p): [string, string] => [p.id, p.name])] },
        { name: "campaign", label: "Calling round", value: f.campaign ?? "", options: [["", "All rounds"], ...(campaigns ?? []).map((c): [string, string] => [c.id, c.name])] },
        { name: "outcome", label: "Result", value: f.outcome ?? "", options: [["", "Any result"], ...Object.entries(OUTCOMES), ["not_answered", "Not answered"]] },
        { name: "answered", label: "Answered", value: f.answered ?? "", options: [["", "Any"], ["yes", "Answered"], ["no", "Not answered"]] },
      ]} />
      {truncated && <div className="mb-3"><Notice tone="amber">Showing the latest 5,000 calls for these filters. Narrow the dates for exact totals.</Notice></div>}
      <div className="strip">
        <Stat label="Calls placed" value={k.dials} hint={`${k.answered} answered`} />
        <Stat label="Answer rate" value={pc(k.answerRate)} hint="Answered ÷ calls placed" />
        <Stat label="Conversations" value={k.conversations} hint={`${mins(k.talkSeconds)} talk time · avg ${dur(k.avgTalk)}`} />
        <Stat label="Interested or callback" value={k.interested + k.callbacks} hint={`${pc(k.conversion)} of conversations · ${k.optOuts} opted out`} />
      </div>
      {admin && <div className="mt-3 strip">
        <Stat label="Total spend" value={inr(k.spend)} hint="Estimated, excludes GST" />
        <Stat label="Cost per conversation" value={inr(k.perConversation)} />
        <Stat label="Cost per talk minute" value={inr(k.perTalkMinute)} />
        <Stat label="Wasted on non-conversations" value={inr(k.wasted)} />
      </div>}
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card title="Calls per day">
          <p className="-mt-2 mb-3 text-sm text-[var(--text-body)]">{totalPlaced} call{totalPlaced === 1 ? "" : "s"} placed, {totalAnswered} answered{busiestDay && busiestDay.dials ? `. Busiest day: ${dayLabel(busiestDay.day)} (${busiestDay.dials}).` : "."}</p>
          <TrendChart data={trend.map((d) => ({ key: d.day, label: dayLabel(d.day), main: d.answered, rest: d.dials - d.answered }))} names={{ main: "Answered", rest: "Not answered" }} />
        </Card>
        <Card title="Best time to call">
          <p className="-mt-2 mb-3 text-sm text-[var(--text-body)]">{bestHour && bestHour.answered ? `Most calls were answered around ${hourLabel(bestHour.key)} (${bestHour.answered} of ${bestHour.dials}).` : "No answered calls in this period yet."} Hours are IST.</p>
          <TrendChart data={byHour.map((h) => ({ key: h.key, label: hourLabel(h.key), main: h.answered, highlight: bestHour?.key === h.key && h.answered > 0 }))} names={{ main: "Answered calls" }} empty="No answered calls in this period yet." />
        </Card>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {table("By project", byProject, (key) => pn.get(key) ?? "—")}
        {table("By result", byOutcome, (key) => OUTCOMES[key] ?? (key === "not_answered" ? "Not answered" : key))}
      </div>
      {admin && <div className="mt-3">{table("By client", byOrg, (key) => on.get(key) ?? "—")}</div>}
      <div className="mt-3">
        <Card title={`Calls (${rows.length})`}>
          <div className="overflow-x-auto">
            <table className="stack">
              <thead><tr><th>When (IST)</th>{admin && <th>Client</th>}<th>Project</th><th>Lead</th><th>Result</th><th className="text-right">Talk</th>{admin && <th className="text-right">Cost</th>}</tr></thead>
              <tbody>{shown.map((r) => <tr key={r.id}><td className="nowrap font-medium">{ist(r.at)}</td>{admin && <td data-label="Client">{on.get(r.orgId) ?? "—"}</td>}<td data-label="Project"><span>{r.isTest ? <>Test calls{r.projectId && pn.get(r.projectId) ? <span className="text-[var(--text-body)]"> · {pn.get(r.projectId)}</span> : null}</> : pn.get(r.projectId ?? "") ?? "—"}</span></td><td data-label="Lead">{r.leadId ? <Link href={`/leads/${r.leadId}`} className="text-[var(--brand)]">{ln.get(r.leadId) ?? "View"}</Link> : "—"}</td>
                <td data-label="Result"><Badge tone={r.outcome === "interested" || r.outcome === "callback_requested" ? "green" : r.answered ? "amber" : "slate"}>{OUTCOMES[r.outcome] ?? "Not answered"}</Badge></td><td data-label="Talk" className="text-right">{dur(r.talk || null)}</td>{admin && <td data-label="Cost" className="text-right">{inr(r.cost)}</td>}</tr>)}
                {rows.length === 0 && <tr><td colSpan={7} className="!py-6 text-center text-[var(--text-body)]">No calls match these filters.</td></tr>}</tbody>
            </table>
          </div>
          <Pager page={page} pageSize={PAGE} total={rows.length} href={(p) => `/analytics?${qs({ page: String(p) })}`} />
        </Card>
      </div>
    </>
  );
}

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const hourLabel = (h: string) => { const n = Number(h); return `${n % 12 === 0 ? 12 : n % 12}${n < 12 ? "am" : "pm"}`; };

