import { loadApptWords } from "@/lib/appointment-words";
import Link from "next/link";
import type { ReactNode } from "react";
import { realName, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { istMonth, loadPlatformMonth } from "@/lib/platform-report";
import { PlatformOverview } from "@/components/platform-overview";
import { Badge, Card, Empty, Notice, PageHeader, Stat, Tile, words, btn, btnLink, btnGhost } from "@/components/ui";
import { TrendChart, type TrendPoint } from "@/components/trend-chart";
import { dt, inr, num, pct } from "@/lib/format";
import { BarList } from "@/components/bar-chart";
import { LiveCalls } from "@/components/live-calls";
import { loadInsights } from "@/lib/insights/load";
import { BAND_LABEL, BAND_TONE } from "@/lib/insights/score";
import { loadApprovals, waitingLabel, type Group } from "@/lib/approvals";

const dash = (n: number) => (n ? num(n) : "—");

/** The short list a salesperson should act on today: highest-scoring leads that have a clear next step. */
async function DoNext({ hideWhenEmpty = false }: { hideWhenEmpty?: boolean } = {}) {
  const supabase = await createClient();
  const ins = await loadInsights(supabase);
  const rows = ins?.needsAttention.slice(0, 6) ?? [];
  if (hideWhenEmpty && rows.length === 0) return null;
  return (
    <Card title="Do these next" action={<Link href="/insights" className={btnLink}>See all insights</Link>}>
      {rows.length === 0 ? (
        <Empty>{ins && ins.total > 0 ? "You're all caught up." : "Add or import leads and your priorities will appear here."}</Empty>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/leads/${r.id}`} className="-mx-2 flex min-h-12 items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-[var(--surface-sunken)]">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-[var(--text-title)]">{r.name}</span>
                  <span className="block truncate text-[13px] text-[var(--text-body)]">{r.result.nextAction}</span>
                </span>
                <Badge tone={BAND_TONE[r.result.band]}>{BAND_LABEL[r.result.band]}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default async function DashboardPage() {
  const s = await requireRole("super_admin", "partner_admin", "partner_employee");
  if (s.role === "super_admin") return <SuperAdminDashboard />;
  if (s.role === "partner_admin") return <PartnerDashboard orgId={s.orgId!} calling={s.callingEnabled} name={s.fullName} />;
  return <EmployeeDashboard userId={s.userId} />;
}

/** Pending approvals at a glance, split by whose turn it is. Links to the full Approvals page. */
async function ApprovalsCard({ role }: { role: "super_admin" | "partner_admin" | "partner_employee" }) {
  const supabase = await createClient();
  const items = await loadApprovals(supabase, role);
  const groups: Group[] = ["super_admin", "partner_team", "invitee"];
  return (
    <div className="mb-4"><Card title="Waiting on someone" action={<Link href="/approvals" className={btnLink}>See all</Link>}>
      {items.length === 0 ? <p className="text-sm text-[var(--text-body)]">All clear. Nothing is waiting for a yes.</p> : (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">{items.length} to look at:</span>
          {groups.filter((g) => items.some((i) => i.group === g)).map((g) => (
            <Link key={g} href={`/approvals?on=${g}`}><Badge tone="amber">{items.filter((i) => i.group === g).length} waiting on {waitingLabel(g, role)}</Badge></Link>
          ))}
        </div>
      )}
    </Card></div>
  );
}

/** The short list people open the app for: who to call back, which visits need a time, what is waiting on a yes. */
async function TodayCard({ role, callbacksOpen }: { role: "partner_admin" | "partner_employee"; callbacksOpen: number }) {
  const supabase = await createClient();
  const W = await loadApptWords(supabase);
  const [tasks, visits, approvals] = await Promise.all([
    supabase.from("callback_tasks").select("id, due_at, leads(id, name)").eq("status", "open").order("due_at", { ascending: true }).limit(4),
    supabase.from("site_visits").select("id, status, preferred_at, leads(id, name)", { count: "exact" }).in("status", ["requested", "pending_confirmation"]).order("created_at", { ascending: true }).limit(3),
    loadApprovals(supabase, role),
  ]);
  const one = <T,>(v: T | T[] | null | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
  type Row = { key: string; icon: string; title: string; detail?: string; href: string; chip: ReactNode };
  const rows: Row[] = [];
  for (const t of tasks.data ?? []) {
    const l = one(t.leads as { id: string; name: string } | { id: string; name: string }[] | null);
    if (l) rows.push({ key: `t${t.id}`, icon: "ri-phone-line", title: `Call back ${l.name}`, href: `/leads/${l.id}`, chip: t.due_at ? <Badge tone="amber">{dt(t.due_at)}</Badge> : <Badge tone="slate">No time set</Badge> });
  }
  for (const v of visits.data ?? []) {
    const l = one(v.leads as { id: string; name: string } | { id: string; name: string }[] | null);
    if (l) rows.push({ key: `v${v.id}`, icon: "ri-map-pin-time-line", title: `Confirm ${W.lower} for ${l.name}`, detail: v.preferred_at ? `asked for ${dt(v.preferred_at)}` : undefined, href: "/visits", chip: <Badge tone="blue">Needs a time</Badge> });
  }
  for (const a of approvals.slice(0, 3)) rows.push({ key: `a${a.id}`, icon: "ri-checkbox-circle-line", title: a.kind === "Project facts" ? "Approve facts" : a.kind === "Site visit" ? "Confirm visit" : "Invitation sent", detail: a.title, href: a.href, chip: <Badge>{waitingLabel(a.group, role) === "Your team" ? "Waiting on you" : `Waiting on ${waitingLabel(a.group, role)}`}</Badge> });
  const visitsOpen = visits.count ?? 0;
  const summary = [callbacksOpen ? `${num(callbacksOpen)} callback${callbacksOpen === 1 ? "" : "s"}` : "", visitsOpen ? `${num(visitsOpen)} ${visitsOpen === 1 ? W.lower : W.lowerPlural} to confirm` : ""].filter(Boolean).join(" · ");
  return (
    <Card title="Today" action={<Link href="/tasks" className={btnLink}>All follow-ups</Link>}>
      {summary && <p className="-mt-2 mb-2 text-sm text-[var(--text-body)]">{summary}</p>}
      {rows.length === 0 ? <Empty>You are all caught up.</Empty> : (
        <ul className="-mb-2 divide-y divide-[var(--border-subtle)]">
          {rows.map((r) => (
            <li key={r.key}>
              <Link href={r.href} className="-mx-2 flex min-h-12 items-center gap-3 rounded-lg px-2 py-2.5 text-sm hover:bg-[var(--surface-sunken)]">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand-soft)]"><i className={`${r.icon} text-[16px] text-[var(--brand)]`} aria-hidden="true" /></span>
                <span className="line-clamp-2 min-w-0 flex-1"><span className="font-medium text-[var(--text-title)]">{r.title}</span>{r.detail && <span className="text-[var(--text-body)]"> · {r.detail}</span>}</span>
                {r.chip}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

async function SuperAdminDashboard() {
  const m = istMonth();
  const d = await loadPlatformMonth(m.start, m.end);
  if (!d) return <Notice tone="amber">We could not load the numbers just now. Please refresh in a minute.</Notice>;
  const t = d.totals;
  return (
    <>
      <PageHeader title="Platform overview" subtitle={`${m.label} (IST). Totals and client-wise usage; customer records stay private to each client.`} actions={<Link href="/usage" className={btnGhost}>Other months</Link>} />
      <ApprovalsCard role="super_admin" />
      <div className="mb-3 strip">
        <Tile label="Clients" value={num(d.clients)} hint={d.clientsPaused ? `${d.clientsPaused} paused` : "All active"} />
        <Tile label="Projects · Leads" value={`${num(d.projects)} · ${num(d.leads)}`} />
        <Tile label="Phone calls" value={dash(t.placed)} hint={t.placed ? `${num(t.answered)} answered (${pct(t.answered, t.placed)})` : "None this month"} />
        <Tile label="Practice sessions" value={dash(t.practice)} hint="Billed to the client like calls" />
        <Tile label="Appointments and visits" value={`${d.visits.done} done`} hint={`${d.visits.booked} booked, ${d.visits.requested} requested (all time)`} />
      </div>
      <PlatformOverview d={d} label={m.label} />
    </>
  );
}

const IST_MS = 5.5 * 3600000;
const istDay = (ms: number) => new Date(ms + IST_MS).toISOString().slice(0, 10);

/** Midnight IST, 13 days ago: the first day of the two-week chart. */
function twoWeeksStart() {
  return new Date(new Date(`${istDay(Date.now() - 13 * 86400000)}T00:00:00Z`).getTime() - IST_MS).toISOString();
}

/** Calls per day for the last 14 days (IST), answered vs not answered. Practice calls are left out. */
function lastTwoWeeks(calls: { started_at: string; connected: boolean }[]) {
  const days: TrendPoint[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = istDay(Date.now() - i * 86400000);
    days.push({ key: d, label: new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }), main: 0, rest: 0 });
  }
  const at = new Map(days.map((d) => [d.key, d]));
  for (const c of calls) { const p = at.get(istDay(new Date(c.started_at).getTime())); if (p) { if (c.connected) p.main++; else p.rest = (p.rest ?? 0) + 1; } }
  return days;
}

async function PartnerDashboard({ orgId, calling, name }: { orgId: string; calling: boolean; name: string | null }) {
  const supabase = await createClient();
  const W = await loadApptWords(supabase);
  const since = twoWeeksStart();
  const [{ data: st, error }, { data: employees }, { data: campaigns }, { data: leadRows }, { data: recent }] = await Promise.all([
    supabase.rpc("partner_stats", { p_org: orgId }),
    supabase.from("profiles").select("id, full_name, email, role").in("role", ["partner_admin", "partner_employee"]),
    supabase.from("campaigns").select("id, name, status").order("created_at", { ascending: false }).limit(5),
    supabase.from("leads").select("assigned_to, status"),
    calling ? supabase.from("calls").select("started_at, connected").neq("provider", "browser_test").gte("started_at", since).limit(20_000) : Promise.resolve({ data: [] as { started_at: string; connected: boolean }[] }),
  ]);
  const { data: level } = await supabase.rpc("usage_alert_level", { p_org: orgId });
  const mStart = new Date(); mStart.setUTCDate(1); mStart.setUTCHours(0, 0, 0, 0);
  const [{ data: charges }, { count: visitsBooked }, { count: answeredCalls }] = await Promise.all([
    supabase.from("wallet_ledger").select("amount_paise").eq("org_id", orgId).eq("kind", "call_charge").gte("created_at", mStart.toISOString()).limit(20_000),
    supabase.from("site_visits").select("id", { count: "exact", head: true }).in("status", ["requested", "pending_confirmation", "confirmed", "attended"]).gte("created_at", mStart.toISOString()),
    supabase.from("calls").select("id", { count: "exact", head: true }).eq("connected", true).neq("provider", "browser_test").gte("started_at", mStart.toISOString()),
  ]);
  const chargedInr = Math.max(0, -(charges ?? []).reduce((a, r) => a + Number(r.amount_paise), 0)) / 100;
  if (error || !st) return <Notice tone="amber">We could not load your home page just now. Please refresh in a minute.</Notice>;

  const used = Number(st.minutes_used);
  const limit = Number(st.minutes_limit);
  const byEmployee = new Map<string, { total: number; interested: number }>();
  for (const l of leadRows ?? []) {
    if (!l.assigned_to) continue;
    const e = byEmployee.get(l.assigned_to) ?? { total: 0, interested: 0 };
    e.total++;
    if (["interested", "visit_requested", "visit_confirmed", "visit_attended"].includes(l.status)) e.interested++;
    byEmployee.set(l.assigned_to, e);
  }
  const trend = lastTwoWeeks(recent ?? []);
  const trendPlaced = trend.reduce((s, d) => s + d.main + (d.rest ?? 0), 0), trendAnswered = trend.reduce((s, d) => s + d.main, 0);
  const first = (realName(name, null) ?? "").split(/\s+/)[0];

  return (
    <>
      <PageHeader
        title={first ? `Good to see you, ${first}` : "Good to see you"}
        subtitle="Here is what needs you today."
        actions={<div className="flex flex-wrap gap-2"><Link href="/leads/import" className={btnGhost}><i className="ri-upload-2-line" aria-hidden="true" />Upload leads</Link>{calling && <Link href="/run" className={btn}><i className="ri-phone-line" aria-hidden="true" />Start calling</Link>}</div>}
      />
      {level === 100 && <div className="mb-4"><Notice tone="amber">You have used all of this month&apos;s AI minutes, so AI calling is paused. Ask CallWale to add more minutes.</Notice></div>}
      {level === 85 && <div className="mb-4"><Notice tone="amber">85% of this month&apos;s AI minutes are used.</Notice></div>}
      {level === 70 && <div className="mb-4"><Notice tone="blue">70% of this month&apos;s AI minutes are used.</Notice></div>}

      <div className="mb-4 strip">
        <Stat icon="ri-user-3-line" label="Leads" value={num(st.leads_total)} hint={`${num(st.leads_new)} waiting for a first call`} />
        <Stat icon="ri-star-smile-line" label="Interested" value={num(st.leads_interested)} hint={Number(st.leads_total) ? `${pct(st.leads_interested, st.leads_total)} of leads` : "No leads yet"} />
        {calling ? <>
          <Stat icon="ri-phone-line" label="Calls answered" value={num(st.calls_connected)} hint={Number(st.calls_attempted) ? `${pct(st.calls_connected, st.calls_attempted)} of ${num(st.calls_attempted)} calls` : "No calls yet"} />
          <Stat icon="ri-calendar-check-line" label={`${W.plural} booked`} value={num(st.visits_confirmed)} hint={`${num(st.visits_attended)} done`} />
        </> : <Stat icon="ri-phone-line" label="Callbacks to make" value={num(st.callbacks_open)} hint="Open follow-ups" />}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-4 lg:col-span-2">
          {calling && <LiveCalls supabase={supabase} />}
          <TodayCard role="partner_admin" callbacksOpen={Number(st.callbacks_open)} />
          {calling && (
            <Card title="Calls in the last 14 days" action={<Link href="/analytics" className={btnLink}>Analytics</Link>}>
              <p className="-mt-2 mb-3 text-sm text-[var(--text-body)]">{trendPlaced ? `${num(trendPlaced)} calls placed, ${num(trendAnswered)} answered (${pct(trendAnswered, trendPlaced)}).` : "Start a calling round and your calls will show here."}</p>
              <TrendChart data={trend} names={{ main: "Answered", rest: "Not answered" }} />
            </Card>
          )}
          <DoNext hideWhenEmpty />
        </div>

        <div className="min-w-0 space-y-4">
          {calling && (
            <Card title="Plan minutes" action={<Link href="/usage" className={btnLink}>Usage</Link>}>
              {limit > 0 ? (
                <>
                  <p className="figure text-[24px] font-[550] leading-8 text-[var(--text-title)]">{num(Math.round(used))}<span className="text-base font-normal text-[var(--text-body)]"> of {num(limit)} min</span></p>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--v-sunken)]"><div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${Math.min((used / limit) * 100, 100)}%` }} /></div>
                  <p className="mt-2 text-[13px] text-[var(--text-body)]">{num(Math.max(Math.round(limit - used), 0))} minutes left this month, practice calls included.</p>
                </>
              ) : <p className="text-sm text-[var(--text-body)]">Your plan does not include AI calling minutes yet.</p>}
            </Card>
          )}
          {calling && (
            <Card title="What calls cost" action={<Link href="/billing" className={btnLink}>Billing</Link>}>
              <dl className="-my-1 divide-y divide-[var(--border-subtle)] text-sm">
                <Pair k="Charged this month" v={inr(chargedInr)} />
                <Pair k="Answered calls" v={num(answeredCalls ?? 0)} />
                <Pair k="Per answered call" v={answeredCalls ? inr(chargedInr / answeredCalls) : "—"} />
                <Pair k={`Per ${W.lower} booked`} v={visitsBooked ? inr(chargedInr / visitsBooked) : "—"} strong />
              </dl>
            </Card>
          )}
          {calling && (
            <Card title="Calling rounds" action={<Link href="/campaigns" className={btnLink}>See all</Link>}>
              {(campaigns ?? []).length === 0 ? <Empty>No calling rounds yet. <Link href="/campaigns/new" className="font-medium text-[var(--brand)]">Start one</Link>.</Empty> : (
                <ul className="-my-1 divide-y divide-[var(--border-subtle)] text-sm">
                  {campaigns!.map((c) => <li key={c.id}><Link href={`/campaigns/${c.id}`} className="-mx-2 flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-2 hover:bg-[var(--surface-sunken)]"><span className="min-w-0 truncate font-medium text-[var(--text-title)]">{c.name}</span><Badge tone={c.status === "running" ? "green" : "slate"}>{words(c.status)}</Badge></Link></li>)}
                </ul>
              )}
            </Card>
          )}
          <Card title="Your team" action={<Link href="/team" className={btnLink}>Team</Link>}>
            {(employees ?? []).length === 0 ? <Empty>No team members yet. <Link href="/team" className="font-medium text-[var(--brand)]">Add your team</Link>.</Empty> : (
              <ul className="-my-1 divide-y divide-[var(--border-subtle)] text-sm">
                {(employees ?? []).map((e) => {
                  const who = e.full_name ?? e.email ?? "Team member", s = byEmployee.get(e.id);
                  return (
                    <li key={e.id} className="flex min-h-12 items-center gap-3 py-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[13px] font-semibold text-[var(--brand)]" aria-hidden="true">{who.trim().charAt(0).toUpperCase()}</span>
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium text-[var(--text-title)]">{who}</span><span className="block text-[13px] text-[var(--text-body)]">{e.role === "partner_admin" ? "Admin" : "Team member"}</span></span>
                      <span className="text-right text-[13px] text-[var(--text-body)]"><span className="figure block text-sm font-medium text-[var(--text-title)]">{s?.total ?? 0} leads</span>{s?.interested ?? 0} interested</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function Pair({ k, v, strong = false }: { k: string; v: ReactNode; strong?: boolean }) {
  return <div className="flex items-center justify-between gap-3 py-2"><dt className="text-[var(--text-body)]">{k}</dt><dd className={`figure ${strong ? "font-semibold" : "font-medium"} text-[var(--text-title)]`}>{v}</dd></div>;
}

async function EmployeeDashboard({ userId }: { userId: string }) {
  const supabase = await createClient();
  const W = await loadApptWords(supabase);
  const [{ data: leads }, { data: tasks }, { data: visits }] = await Promise.all([
    supabase.from("leads").select("id, name, status, next_follow_up_at").order("next_follow_up_at", { ascending: true, nullsFirst: false }).limit(200),
    supabase.from("callback_tasks").select("id, due_at, notes, leads(id, name)").eq("assigned_to", userId).eq("status", "open").order("due_at", { ascending: true }).limit(10),
    supabase.from("site_visits").select("id, status, scheduled_at, preferred_at, leads(id, name)").in("status", ["requested", "pending_confirmation", "confirmed"]).limit(10),
  ]);
  const counts = new Map<string, number>();
  for (const l of leads ?? []) counts.set(l.status, (counts.get(l.status) ?? 0) + 1);
  return (
    <>
      <PageHeader title="Your day" subtitle={`Your leads, callbacks and ${W.lowerPlural}.`} />
      <ApprovalsCard role="partner_employee" />
      <DoNext />
      <div className="mt-6 strip">
        <Stat label="Your leads" value={num((leads ?? []).length)} />
        <Stat label="New" value={num(counts.get("new") ?? 0)} />
        <Stat label="Interested" value={num(counts.get("interested") ?? 0)} />
        <Stat label="Callbacks to make" value={num((tasks ?? []).length)} />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card title="Callbacks to make" action={<Link href="/tasks" className={btnLink}>See all</Link>}>
          {(tasks ?? []).length === 0 ? <Empty>You are all caught up.</Empty> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {tasks!.map((t) => { const l = Array.isArray(t.leads) ? t.leads[0] : t.leads; return (
                <li key={t.id} className="flex justify-between py-2"><Link href={`/leads/${l?.id}`} className="text-[var(--brand)]">{l?.name}</Link><span className="text-slate-500">{t.due_at ? dt(t.due_at) : "No time set"}</span></li>
              ); })}
            </ul>
          )}
        </Card>
        <Card title={W.plural} action={<Link href="/visits" className={btnLink}>See all</Link>}>
          {(visits ?? []).length === 0 ? <Empty>No {W.lowerPlural} coming up yet.</Empty> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {visits!.map((v) => { const l = Array.isArray(v.leads) ? v.leads[0] : v.leads; return (
                <li key={v.id} className="flex items-center justify-between py-2"><Link href={`/leads/${l?.id}`} className="text-[var(--brand)]">{l?.name}</Link><span className="flex items-center gap-2"><Badge tone={v.status === "confirmed" ? "green" : "amber"}>{words(v.status)}</Badge><span className="text-slate-500">{dt(v.scheduled_at ?? v.preferred_at)}</span></span></li>
              ); })}
            </ul>
          )}
        </Card>
        <Card title="Where your leads are">
          {counts.size === 0 ? <Empty>No leads yet.</Empty> : <BarList items={[...counts.entries()].map(([k, v]) => ({ key: k, name: words(k), value: v }))} />}
        </Card>
      </div>
    </>
  );
}
