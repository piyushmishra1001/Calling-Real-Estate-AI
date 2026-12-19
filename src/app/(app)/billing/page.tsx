import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, Notice, PageHeader } from "@/components/ui";
import { TopupForm } from "@/components/topup-form";
import { dt } from "@/lib/format";
import { minutesLeft, paiseToInr } from "@/lib/wallet";

const DAYS = 14;
const istDay = (d: Date | string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(d));

export default async function BillingPage() {
  const s = await requireRole("partner_admin");
  const supabase = await createClient();
  const since = new Date(Date.now() - DAYS * 86_400_000).toISOString();
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const [{ data: w, error }, { data: ledger }, { data: calls }, { data: reqs }, { data: monthCharges }] = await Promise.all([
    supabase.from("org_wallet").select("*").eq("org_id", s.orgId!).maybeSingle(),
    supabase.from("wallet_ledger").select("kind, amount_paise, balance_after_paise, note, created_at").eq("org_id", s.orgId!).order("created_at", { ascending: false }).limit(50),
    supabase.from("calls").select("started_at, duration_seconds, connected, provider").eq("org_id", s.orgId!).gte("started_at", since).eq("connected", true).limit(20_000),
    supabase.from("topup_requests").select("amount_paise, status, created_at").eq("org_id", s.orgId!).order("created_at", { ascending: false }).limit(5),
    supabase.from("wallet_ledger").select("amount_paise").eq("org_id", s.orgId!).eq("kind", "call_charge").gte("created_at", monthStart.toISOString()).limit(20_000),
  ]);
  if (error) return <Notice tone="amber">Billing is not set up yet. Please contact support.</Notice>;
  const bal = Number(w?.balance_paise ?? 0), price = Number(w?.price_per_min_paise ?? 0), low = Number(w?.low_balance_paise ?? 0);
  const left = minutesLeft(bal, price);
  const spent = -(monthCharges ?? []).reduce((a, r) => a + Number(r.amount_paise), 0);

  const perDay = new Map<string, number>();
  for (const c of calls ?? []) if (c.provider !== "browser_test") perDay.set(istDay(c.started_at), (perDay.get(istDay(c.started_at)) ?? 0) + c.duration_seconds / 60);
  const days = Array.from({ length: DAYS }, (_, i) => istDay(new Date(Date.now() - (DAYS - 1 - i) * 86_400_000)));
  const series = days.map((d) => ({ d, m: perDay.get(d) ?? 0 }));
  const max = Math.max(1, ...series.map((x) => x.m));
  const totalMin = series.reduce((a, x) => a + x.m, 0);
  const lowNow = w?.enforced && bal >= price && bal < low;

  return (
    <>
      <PageHeader title="Billing" subtitle="Prepaid talktime. You pay per second of answered calls (15 seconds or more) at your rate. Practice calls in the browser are billed the same way." />
      {w?.enforced && bal < price && <div className="mb-4"><Notice tone="red">Your talktime is used up, so AI calling is paused. Add credits to continue.</Notice></div>}
      {lowNow && <div className="mb-4"><Notice tone="amber">Your balance is running low. Add credits so calling is not interrupted.</Notice></div>}
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-5 sm:col-span-2"><div className="text-xs font-medium text-slate-500">Talktime remaining</div><div className="mt-1 text-4xl font-semibold tracking-tight">{left === null ? "Not set up" : <>{left.toLocaleString("en-IN")} <span className="text-lg font-normal text-slate-500">minutes</span></>}</div><div className="mt-1 text-sm text-slate-500">Credit balance {paiseToInr(bal)}{price ? ` at ${paiseToInr(price)} per minute` : ". Your per-minute rate is set by your account manager."}</div></div>
        <div className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-5"><div className="text-xs font-medium text-slate-500">Spent this month</div><div className="mt-1 text-2xl font-semibold">{paiseToInr(spent)}</div></div>
        <div className="rounded-[14px] border border-[var(--border-subtle)] bg-white p-5"><div className="text-xs font-medium text-slate-500">Talk time, last {DAYS} days</div><div className="mt-1 text-2xl font-semibold">{totalMin.toFixed(1)} min</div></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3"><Card title={`Daily talktime, last ${DAYS} days`}>
          <div className="flex h-40 items-end gap-1.5" role="img" aria-label="Minutes of answered calls per day">
            {series.map((x) => <div key={x.d} className="group flex flex-1 flex-col items-center justify-end" title={`${x.d}: ${x.m.toFixed(1)} min`}><div className="w-full rounded-t bg-[var(--brand)] opacity-80 group-hover:opacity-100" style={{ height: `${Math.max(2, (x.m / max) * 100)}%` }} /></div>)}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-slate-500"><span>{days[0].slice(5)}</span><span>{days[DAYS - 1].slice(5)}</span></div>
        </Card></div>
        <div className="lg:col-span-2"><Card title="Add credits">
          <TopupForm presets={[1000, 5000, 10000, 25000]} />
          <p className="mt-3 text-xs text-slate-500">Online payment is not switched on yet. We record your request, send you payment details, and credit your balance as soon as the payment arrives. Credits do not expire.</p>
          {(reqs ?? []).length > 0 && <ul className="mt-3 space-y-1 text-xs text-slate-600">{reqs!.map((r) => <li key={r.created_at} className="flex justify-between"><span>{dt(r.created_at)} · {paiseToInr(r.amount_paise)}</span><Badge tone={r.status === "paid" ? "green" : r.status === "cancelled" ? "slate" : "amber"}>{r.status}</Badge></li>)}</ul>}
        </Card></div>
      </div>

      <div className="mt-4"><Card title="Statement" action={<Badge tone="slate">Last 50 entries</Badge>}>
        {(ledger ?? []).length === 0 ? <Empty>No entries yet.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr><th className="text-left">When</th><th className="text-left">What</th><th className="text-right">Amount</th><th className="text-right">Balance</th></tr></thead>
            <tbody>{ledger!.map((r, i) => <tr key={i}><td>{dt(r.created_at)}</td><td>{r.kind === "call_charge" ? `Call · ${r.note ?? ""}` : r.kind === "topup" ? "Credits added" : r.note ?? r.kind}</td><td className={`text-right ${Number(r.amount_paise) < 0 ? "" : "text-emerald-700"}`}>{paiseToInr(r.amount_paise)}</td><td className="text-right">{paiseToInr(r.balance_after_paise)}</td></tr>)}</tbody></table></div>
        )}
      </Card></div>
    </>
  );
}
