import Link from "next/link";
import type { ReactNode } from "react";
import { realName, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { summariseUsage } from "@/lib/usage";
import { Badge, Card, Empty, Notice, PageHeader, Stat, LEAD_TONE, words } from "@/components/ui";
import { dt, inr, num, pct } from "@/lib/format";
import { costPerAttendedVisit } from "@/lib/voice/cost";
import { loadInsights } from "@/lib/insights/load";
import { BAND_LABEL, BAND_TONE } from "@/lib/insights/score";
import { loadApprovals, waitingLabel, type Group } from "@/lib/approvals";

/** The short list a salesperson should act on today: highest-scoring leads that have a clear next step. */
async function DoNext() {
  const supabase = await createClient();
  const ins = await loadInsights(supabase);
  const rows = ins?.needsAttention.slice(0, 6) ?? [];
  return (
    <Card title="Do these next" action={<Link href="/insights" className="text-sm font-medium text-[var(--brand-accent)]">See all insights</Link>}>
      {rows.length === 0 ? (
        <Empty>{ins && ins.total > 0 ? "You're all caught up." : "Add or import leads and your priorities will appear here."}</Empty>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/leads/${r.id}`} className="flex items-center justify-between gap-3 py-3 hover:opacity-80">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-[var(--text-title)]">{r.name}</span>
                  <span className="block truncate text-sm text-slate-600">{r.result.nextAction}</span>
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
    <div className="mb-4"><Card title="Waiting on someone" action={<Link href="/approvals" className="text-sm font-medium text-[var(--brand)]">Click here to see all</Link>}>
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

/** The three numbers and the short list people open the app for: who to call back, which visits need a time, what is waiting on a yes. */
async function TodaySection({ role, name, callbacksOpen }: { role: "partner_admin" | "partner_employee"; name: string | null; callbacksOpen: number }) {
  const supabase = await createClient();
  const now = new Date(new Date().getTime() + 5.5 * 3600000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 5.5 * 3600000).toISOString();
  const [tasks, visits, answered, approvals] = await Promise.all([
    supabase.from("callback_tasks").select("id, due_at, leads(id, name)").eq("status", "open").order("due_at", { ascending: true }).limit(4),
    supabase.from("site_visits").select("id, status, preferred_at, leads(id, name)", { count: "exact" }).in("status", ["requested", "pending_confirmation"]).order("created_at", { ascending: true }).limit(3),
    supabase.from("calls").select("id", { count: "exact", head: true }).eq("connected", true).gte("started_at", monthStart),
    loadApprovals(supabase, role),
  ]);
  const one = <T,>(v: T | T[] | null | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
  type Row = { key: string; icon: string; title: string; detail?: string; href: string; chip: ReactNode };
  const rows: Row[] = [];
  for (const t of tasks.data ?? []) {
    const l = one(t.leads as { id: string; name: string } | { id: string; name: string }[] | null);
    if (l) rows.push({ key: `t${t.id}`, icon: "ri-phone-line", title: `Call back ${l.name}`, href: `/leads/${l.id}`, chip: <Badge tone="amber">{dt(t.due_at)}</Badge> });
  }
  for (const v of visits.data ?? []) {
    const l = one(v.leads as { id: string; name: string } | { id: string; name: string }[] | null);
    if (l) rows.push({ key: `v${v.id}`, icon: "ri-map-pin-time-line", title: `Confirm visit for ${l.name}`, detail: v.preferred_at ? `asked for ${dt(v.preferred_at)}` : undefined, href: "/visits", chip: <Badge tone="blue">Needs a time</Badge> });
  }
  for (const a of approvals.slice(0, 3)) rows.push({ key: `a${a.id}`, icon: "ri-checkbox-circle-line", title: a.kind === "Project facts" ? "Approve facts" : a.kind === "Site visit" ? "Confirm visit" : "Invitation sent", detail: a.title, href: a.href, chip: <Badge>{waitingLabel(a.group, role) === "Your team" ? "Waiting on you" : `Waiting on ${waitingLabel(a.group, role)}`}</Badge> });
  const first = (realName(name, null) ?? "").split(/\s+/)[0];
  return (
    <>
      <PageHeader title={first ? `Good to see you, ${first}` : "Good to see you"} subtitle="Here is what needs you today." />
      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon="ri-phone-line" label="Callbacks to make" value={num(callbacksOpen)} hint="Due today" />
        <Stat icon="ri-map-pin-time-line" label="Visits to confirm" value={num(visits.count ?? 0)} hint="Pick a time to confirm" />
        <Stat icon="ri-phone-fill" label="Calls answered" value={num(answered.count ?? 0)} hint="This month" />
      </div>
      <Card title="Today">
        {rows.length === 0 ? <Empty>You are all caught up.</Empty> : (
          <ul className="-my-2 divide-y divide-[var(--border-subtle)]">
            {rows.map((r) => (
              <li key={r.key}>
                <Link href={r.href} className="flex items-center gap-3 py-3 text-sm hover:opacity-80">
                  <i className={`${r.icon} text-[18px] text-[var(--brand)]`} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate"><span className="font-semibold text-[var(--text-title)]">{r.title}</span>{r.detail && <span className="text-[var(--text-body)]"> · {r.detail}</span>}</span>
                  {r.chip}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

/** Only aggregate counters are rendered; never send platform-wide call records to the browser. */
async function UsageCounters({ platform = false }: { platform?: boolean }) {
  const session = await requireRole("super_admin", "partner_admin");
  if (platform && session.role !== "super_admin") return null;
  const supabase = platform ? createAdminClient() : await createClient();
  const now = new Date(Date.now() + 5.5 * 3600000);
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 5.5 * 3600000);
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) - 5.5 * 3600000);
  const { data, error, count } = await supabase.from("calls")
    .select("connected, provider, duration_seconds, outcome, ended_at", { count: "exact" })
    .gte("started_at", start.toISOString()).lt("started_at", end.toISOString()).limit(20000);
  if (error || count === null || count > (data?.length ?? 0)) return <Notice tone="amber">Monthly usage totals are unavailable or incomplete. Do not use them for billing.</Notice>;
  const u = summariseUsage(data ?? []);
  const seconds = Math.round(u.testMinutes * 60);
  return <div className="mt-4"><Card title="Calling usage this month (IST)">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Stat label="Practice sessions" value={num(u.testCalls)} />
      <Stat label="Recorded practice duration" value={`${Math.floor(seconds/60)}m ${seconds%60}s`} hint="Not customer-billable" />
      <Stat label="Verified billable minutes" value={u.billableMinutes.toFixed(2)} hint="Duration only, never per task" />
      <Stat label="Awaiting carrier verification" value={num(u.unverifiedConnected)} hint="Connected calls" />
    </div>
    <p className="mt-3 text-xs text-[var(--text-body)]">Practice time is recorded session time, not a reconciled provider invoice. <Link href="/usage" className="underline">View usage and billing</Link>.</p>
  </Card></div>;
}

async function SuperAdminDashboard() {
  const supabase = await createClient();
  const { data: st, error } = await supabase.rpc("platform_stats");
  if (error || !st) return <Notice tone="amber">We could not load the numbers just now. Please refresh in a minute.</Notice>;
  const totalCost = Number(st.ai_cost_inr) + Number(st.telephony_cost_inr);
  const minutes = Number(st.connected_minutes);
  const perAttended = costPerAttendedVisit(totalCost, st.visits_attended);
  const { data: orgs } = await supabase.from("org_entitlements").select("org_id, monthly_minute_limit");
  const withLimit = (orgs ?? []).filter((o) => o.monthly_minute_limit > 0).length;

  return (
    <>
      <PageHeader title="Platform overview" subtitle="Totals only. Each partner's customer records stay private to them." />
      <ApprovalsCard role="super_admin" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Partners using CallWale" value={num(st.partners_active)} hint={`${st.partners_suspended} paused or switched off`} />
        <Stat label="Projects" value={num(st.projects)} />
        <Stat label="Leads" value={num(st.leads)} />
        <Stat label="Partners with AI calling" value={num(withLimit)} />
        <Stat label="Calls made" value={num(st.calls_attempted)} />
        <Stat label="Calls answered" value={num(st.calls_connected)} hint={pct(st.calls_connected, st.calls_attempted)} />
        <Stat label="All-time recorded connected minutes" value={num(minutes.toFixed(1))} hint="Legacy aggregate; includes practice" />
        <Stat label="Site visits done" value={num(st.visits_attended)} hint={`${st.visits_confirmed} booked, ${st.visits_requested} requested`} />
      </div>
      <UsageCounters platform />
      <h2 className="mb-3 mt-8 text-base font-semibold text-[var(--text-title)]">Recorded costs (including practice sessions)</h2>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="AI cost" value={inr(st.ai_cost_inr)} hint="Listening, speaking and thinking" />
        <Stat label="Phone line cost" value={inr(st.telephony_cost_inr)} hint="Shown separately" />
        <Stat label="Recorded AI cost per session minute" value={minutes > 0 ? inr(Number(st.ai_cost_inr) / minutes) : "—"} hint="Our goal is ₹1.70. We will only claim it after 100+ real calls." />
        <Stat label="Recorded total per session minute" value={minutes > 0 ? inr(totalCost / minutes) : "—"} />
        <Stat label="Cost per site visit done" value={perAttended == null ? "—" : inr(perAttended)} hint="The number that matters most" />
      </div>
      {Number(st.calls_attempted) === 0 && (
        <div className="mt-6"><Notice tone="blue">No calls have been made yet, so there is no cost data. These figures fill in from real calls only.</Notice></div>
      )}
    </>
  );
}

async function PartnerDashboard({ orgId, calling, name }: { orgId: string; calling: boolean; name: string | null }) {
  const supabase = await createClient();
  const [{ data: st, error }, { data: employees }, { data: campaigns }, { data: leadRows }] = await Promise.all([
    supabase.rpc("partner_stats", { p_org: orgId }),
    supabase.from("profiles").select("id, full_name, email").eq("role", "partner_employee"),
    supabase.from("campaigns").select("id, name, status").order("created_at", { ascending: false }).limit(5),
    supabase.from("leads").select("assigned_to, status"),
  ]);
  const { data: level } = await supabase.rpc("usage_alert_level", { p_org: orgId });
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

  return (
    <>
      <TodaySection role="partner_admin" name={name} callbacksOpen={Number(st.callbacks_open)} />
      <div className="mt-6" />
      {level === 100 && <div className="mb-4"><Notice tone="amber">You have used all of this month&apos;s AI minutes, so AI calling is paused. Ask CallWale to add more minutes.</Notice></div>}
      {level === 85 && <div className="mb-4"><Notice tone="amber">85% of this month&apos;s AI minutes are used.</Notice></div>}
      {level === 70 && <div className="mb-4"><Notice tone="blue">70% of this month&apos;s AI minutes are used.</Notice></div>}
      <DoNext />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Leads" value={num(st.leads_total)} />
        <Stat label="Waiting for a first call" value={num(st.leads_new)} />
        <Stat label="Interested" value={num(st.leads_interested)} />
        <Stat label="Callbacks to make" value={num(st.callbacks_open)} />
      </div>
      {calling && (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat label="Ready for AI to call" value={num(st.leads_eligible)} hint="Consent recorded, not opted out" />
          <Stat label="Calls made" value={num(st.calls_attempted)} />
          <Stat label="Calls answered" value={num(st.calls_connected)} hint={pct(st.calls_connected, st.calls_attempted)} />
          <Stat label="Site visits booked / done" value={`${st.visits_confirmed} / ${st.visits_attended}`} />
        </div>
      )}
      {calling && <UsageCounters />}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {calling && <Card title="Plan usage meter (legacy)">
          {limit > 0 ? (
            <>
              <div className="mb-2 text-sm text-[var(--text-body)]">{used.toFixed(1)} of {num(limit)} recorded minutes, {Math.max(limit - used, 0).toFixed(1)} remaining under current limit</div>
              <p className="mb-2 text-xs text-[var(--text-body)]">Includes practice sessions. See <Link href="/usage" className="underline">Usage and billing</Link> for separate practice and carrier-verified usage. The existing quota rule is not yet reconciled.</p><div className="h-2 overflow-hidden rounded-full bg-[var(--v-sunken)]"><div className="h-full bg-[var(--brand)]" style={{ width: `${Math.min((used / limit) * 100, 100)}%` }} /></div>
            </>
          ) : <p className="text-sm text-[var(--text-body)]">Your plan does not include AI calling minutes yet.</p>}
        </Card>}
        <Card title="Your team">
          {byEmployee.size === 0 ? <Empty>No leads are assigned to your team yet. <Link href="/leads" className="font-medium text-[var(--brand)] underline">Click here to assign leads</Link>.</Empty> : (
            <table className="stack w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="pb-2">Team member</th><th>Leads</th><th>Interested</th></tr></thead>
              <tbody>
                {(employees ?? []).filter((e) => byEmployee.has(e.id)).map((e) => (
                  <tr key={e.id} className="border-t border-slate-100"><td className="py-2">{e.full_name ?? e.email}</td><td data-label="Leads">{byEmployee.get(e.id)!.total}</td><td data-label="Interested">{byEmployee.get(e.id)!.interested}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        {calling && <Card title="Recent calling rounds" action={<Link href="/campaigns" className="text-sm font-medium text-[var(--brand)]">See all</Link>}>
          {(campaigns ?? []).length === 0 ? <Empty>No calling rounds yet. <Link href="/campaigns/new" className="font-medium text-[var(--brand)] underline">Click here to start one</Link>.</Empty> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {campaigns!.map((c) => <li key={c.id} className="flex items-center justify-between py-2"><Link href={`/campaigns/${c.id}`} className="font-medium text-[var(--brand)]">{c.name}</Link><Badge>{words(c.status)}</Badge></li>)}
            </ul>
          )}
        </Card>}
        {calling && <Card title="What calls cost">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-[var(--text-body)]">AI (listening, speaking, thinking)</dt><dd>{inr(st.ai_cost_inr)}</dd></div>
            <div className="flex justify-between"><dt className="text-[var(--text-body)]">Phone line</dt><dd>{inr(st.telephony_cost_inr)}</dd></div>
            <div className="flex justify-between border-t pt-1 font-medium"><dt>Cost per site visit done</dt><dd>{(() => { const c = costPerAttendedVisit(Number(st.ai_cost_inr) + Number(st.telephony_cost_inr), st.visits_attended); return c == null ? "—" : inr(c); })()}</dd></div>
          </dl>
        </Card>}
      </div>
    </>
  );
}

async function EmployeeDashboard({ userId }: { userId: string }) {
  const supabase = await createClient();
  const [{ data: leads }, { data: tasks }, { data: visits }] = await Promise.all([
    supabase.from("leads").select("id, name, status, next_follow_up_at").order("next_follow_up_at", { ascending: true, nullsFirst: false }).limit(200),
    supabase.from("callback_tasks").select("id, due_at, notes, leads(id, name)").eq("assigned_to", userId).eq("status", "open").order("due_at", { ascending: true }).limit(10),
    supabase.from("site_visits").select("id, status, scheduled_at, preferred_at, leads(id, name)").in("status", ["requested", "pending_confirmation", "confirmed"]).limit(10),
  ]);
  const counts = new Map<string, number>();
  for (const l of leads ?? []) counts.set(l.status, (counts.get(l.status) ?? 0) + 1);
  return (
    <>
      <PageHeader title="Your day" subtitle="Your leads, callbacks and site visits." />
      <ApprovalsCard role="partner_employee" />
      <DoNext />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Stat label="Your leads" value={num((leads ?? []).length)} />
        <Stat label="New" value={num(counts.get("new") ?? 0)} />
        <Stat label="Interested" value={num(counts.get("interested") ?? 0)} />
        <Stat label="Callbacks to make" value={num((tasks ?? []).length)} />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card title="Callbacks to make" action={<Link href="/tasks" className="text-sm font-medium text-[var(--brand)]">See all</Link>}>
          {(tasks ?? []).length === 0 ? <Empty>You are all caught up.</Empty> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {tasks!.map((t) => { const l = Array.isArray(t.leads) ? t.leads[0] : t.leads; return (
                <li key={t.id} className="flex justify-between py-2"><Link href={`/leads/${l?.id}`} className="text-[var(--brand)]">{l?.name}</Link><span className="text-slate-500">{dt(t.due_at)}</span></li>
              ); })}
            </ul>
          )}
        </Card>
        <Card title="Site visits" action={<Link href="/visits" className="text-sm font-medium text-[var(--brand)]">See all</Link>}>
          {(visits ?? []).length === 0 ? <Empty>No site visits coming up yet.</Empty> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {visits!.map((v) => { const l = Array.isArray(v.leads) ? v.leads[0] : v.leads; return (
                <li key={v.id} className="flex items-center justify-between py-2"><Link href={`/leads/${l?.id}`} className="text-[var(--brand)]">{l?.name}</Link><span className="flex items-center gap-2"><Badge tone={v.status === "confirmed" ? "green" : "amber"}>{words(v.status)}</Badge><span className="text-slate-500">{dt(v.scheduled_at ?? v.preferred_at)}</span></span></li>
              ); })}
            </ul>
          )}
        </Card>
        <Card title="Where your leads are">
          <div className="flex flex-wrap gap-2">{[...counts.entries()].map(([k, v]) => <Badge key={k} tone={LEAD_TONE[k] ?? "slate"}>{words(k)}: {v}</Badge>)}</div>
        </Card>
      </div>
    </>
  );
}
