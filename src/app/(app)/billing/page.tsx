import { Bars } from "@/components/bar-chart";
import { StatementTable } from "@/components/statement-table";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, Notice, PageHeader, Tile } from "@/components/ui";
import { TopupForm } from "@/components/topup-form";
import { dt } from "@/lib/format";
import { minutesLeft, paiseToInr, rateInr } from "@/lib/wallet";

const DAYS = 14;
const istDay = (d: Date | string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(d));

export default async function BillingPage() {
  const s = await requireRole("partner_admin");
  const supabase = await createClient();
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const [{ data: w, error }, { data: ledger }, { data: calls }, { data: reqs }, { data: monthCharges }] = await Promise.all([
    supabase.from("org_wallet").select("*").eq("org_id", s.orgId!).maybeSingle(),
    supabase.from("wallet_ledger").select("kind, amount_paise, balance_after_paise, note, created_at, call_id").eq("org_id", s.orgId!).order("created_at", { ascending: false }).limit(50),
    supabase.from("calls").select("started_at, duration_seconds, connected, provider").eq("org_id", s.orgId!).gte("started_at", since).eq("connected", true).limit(20_000),
    supabase.from("topup_requests").select("amount_paise, status, created_at").eq("org_id", s.orgId!).order("created_at", { ascending: false }).limit(5),
    supabase.from("wallet_ledger").select("amount_paise").eq("org_id", s.orgId!).eq("kind", "call_charge").gte("created_at", monthStart.toISOString()).limit(20_000),
  ]);
  if (error) return <Notice tone="amber">Billing is not set up yet. Please contact support.</Notice>;
  const callIds = (ledger ?? []).map((r) => r.call_id).filter(Boolean) as string[];
  const { data: callTimes } = callIds.length ? await supabase.from("calls").select("id, started_at").in("id", callIds) : { data: [] as { id: string; started_at: string }[] };
  const startedAt = new Map((callTimes ?? []).map((c) => [c.id, c.started_at]));
  const bal = Number(w?.balance_paise ?? 0), price = Number(w?.price_per_min_paise ?? 0), low = Number(w?.low_balance_paise ?? 0);
  const left = minutesLeft(bal, price);
  const spent = Math.max(0, -(monthCharges ?? []).reduce((a, r) => a + Number(r.amount_paise), 0));
  const spentCalls = (monthCharges ?? []).length;

  const perDay = new Map<string, number>();
  for (const c of calls ?? []) if (c.provider !== "browser_test") perDay.set(istDay(c.started_at), (perDay.get(istDay(c.started_at)) ?? 0) + c.duration_seconds / 60);
  const days = Array.from({ length: DAYS }, (_, i) => istDay(new Date(Date.now() - (DAYS - 1 - i) * 86_400_000)));
  const series = days.map((d) => ({ d, m: perDay.get(d) ?? 0 }));
  const max = Math.max(1, ...series.map((x) => x.m));
  const totalMin = series.reduce((a, x) => a + x.m, 0);
  const busiest = series.reduce((b, x) => (x.m > b.m ? x : b), series[0]);
  const dayName = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  const lowNow = w?.enforced && bal >= price && bal < low;

  return (
    <>
      <PageHeader title="Billing" subtitle="Prepaid talktime. Every answered call is billed in 30-second steps at your rate. Practice calls in the browser are billed the same way." />
      {price > 0 && <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--v-surface)] px-4 py-3"><span className="text-[13px] text-[var(--text-body)]">Your rate</span><span className="font-[family-name:var(--v-display)] text-[26px] font-semibold leading-8 text-[var(--text-title)]">{rateInr(price)} per minute</span><span className="text-[13px] text-[var(--text-body)]">Billed in 30-second steps: a 33-second call is charged as 60 seconds. Calls nobody answers are not charged.</span></div>}
      {!price && <div className="mb-3"><Notice tone="amber">No per-minute rate is set on this account, so calls are not being deducted from your balance. Ask your account manager to set the rate.</Notice></div>}
      {w?.enforced && bal < price && <div className="mb-4"><Notice tone="red">Your talktime is used up, so AI calling is paused. Add credits to continue.</Notice></div>}
      {lowNow && <div className="mb-4"><Notice tone="amber">Your balance is running low. Add credits so calling is not interrupted.</Notice></div>}
      <div className="tile-row mb-3">
        <Tile label="Talktime remaining" value={left === null ? "Not set up" : <>{left.toLocaleString("en-IN")} min</>} hint={<>Credit balance {paiseToInr(bal)}{price ? ` at ${paiseToInr(price)} per minute` : ". Your per-minute rate is set by your account manager."}</>} />
        <Tile label="Spent this month" value={paiseToInr(spent)} hint={price ? `${spentCalls} charged call${spentCalls === 1 ? "" : "s"}` : "No rate is set, so calls are not being charged"} />
        <Tile label={`Talk time, last ${DAYS} days`} value={`${totalMin.toFixed(1)} min`} hint={price ? undefined : "Used, but not charged until a rate is set"} />
      </div>

      <div className="grid items-stretch gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3"><Card className="h-full" title={`Daily talktime, last ${DAYS} days`}>
          <p className="mb-2 text-sm text-[var(--text-body)]">{totalMin > 0 ? <>{totalMin.toFixed(1)} min talked in {DAYS} days. Busiest day: <strong>{dayName(busiest.d)}</strong> ({busiest.m.toFixed(1)} min).</> : "No answered calls in this period."}</p>
          <Bars
            max={max}
            single
            format={(n) => (n >= 10 ? String(Math.round(n)) : n.toFixed(1))}
            empty="No answered calls in this period."
            items={series.map((x, i) => ({ key: x.d, label: i === 0 || x.d.endsWith("-01") ? dayName(x.d) : String(Number(x.d.slice(8))), show: true, value: Math.round(x.m * 10) / 10, tip: `${dayName(x.d)}: ${x.m.toFixed(1)} min`, highlight: x.d === busiest.d }))}
          />
          <p className="mt-2 text-xs text-slate-500">Minutes of answered calls per day (practice calls not included). Darkest bar is the busiest day.</p>
        </Card></div>
        <div className="lg:col-span-2"><Card className="h-full" title="Add credits">
          <TopupForm presets={[1000, 5000, 10000, 25000]} />
          <p className="mt-2 text-xs text-slate-500">Online payment is not switched on yet. We record your request, send you payment details, and credit your balance as soon as the payment arrives. Credits do not expire.</p>
          {(reqs ?? []).length > 0 && <ul className="mt-3 space-y-1 text-xs text-slate-600">{reqs!.map((r) => <li key={r.created_at} className="flex justify-between"><span>{dt(r.created_at)} · {paiseToInr(r.amount_paise)}</span><Badge tone={r.status === "paid" ? "green" : r.status === "cancelled" ? "slate" : "amber"}>{r.status}</Badge></li>)}</ul>}
        </Card></div>
      </div>

      <div className="mt-3"><Card title="Statement" action={<Badge tone="slate">Latest 15 entries</Badge>}>
        {(ledger ?? []).length === 0 ? <Empty>No entries yet.</Empty> : (
          <StatementTable rows={ledger!.slice(0, 15)} startedAt={startedAt} />
        )}
      </Card></div>
    </>
  );
}
