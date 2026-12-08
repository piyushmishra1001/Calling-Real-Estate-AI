import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { Card, Empty, Notice, PageHeader, Stat } from "@/components/ui";
import { inr, num, pct } from "@/lib/format";
import { GRACE_SECONDS, SHORT_CALL_ALERT_SHARE, priceFloor, summariseUsage } from "@/lib/usage";

function monthRange(m?: string) {
  const ok = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  const now = new Date();
  const [y, mo] = ok ? m!.split("-").map(Number) : [now.getUTCFullYear(), now.getUTCMonth() + 1];
  // IST month boundaries, expressed in UTC.
  const start = new Date(Date.UTC(y, mo - 1, 1) - 5.5 * 3_600_000);
  const end = new Date(Date.UTC(y, mo, 1) - 5.5 * 3_600_000);
  const key = `${y}-${String(mo).padStart(2, "0")}`;
  const prev = new Date(Date.UTC(y, mo - 2, 1));
  const next = new Date(Date.UTC(y, mo, 1));
  const k = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const label = new Date(Date.UTC(y, mo - 1, 15)).toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  return { start, end, key, prev: k(prev), next: k(next), label };
}

export default async function UsagePage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const session = await requireRole("partner_admin", "super_admin");
  const { m } = await searchParams;
  const r = monthRange(m);
  const supabase = session.role === "super_admin" ? createAdminClient() : await createClient();
  const { data, error, count } = await supabase
    .from("calls")
    .select("connected, provider, duration_seconds, outcome, status, started_at, stt_cost_inr, tts_cost_inr, llm_cost_inr, orchestration_cost_inr, telephony_cost_inr", {count:"exact"})
    .gte("started_at", r.start.toISOString())
    .lt("started_at", r.end.toISOString())
    .limit(20000);
  if (error || (count !== null && count > (data?.length ?? 0))) return <Notice tone="red">We could not load usage right now. Please refresh in a minute.</Notice>;
  const u = summariseUsage(data ?? []);
  const latestCreditError = (data ?? []).filter(c => c.outcome?.end_reason === "provider_credits_exhausted").sort((a,b) => String(b.started_at).localeCompare(String(a.started_at)))[0];
  const practiceCost = (data ?? []).filter(c => c.provider === "browser_test").reduce((sum,c) => sum + Number(c.stt_cost_inr ?? 0) + Number(c.tts_cost_inr ?? 0) + Number(c.llm_cost_inr ?? 0),0);
  const reservedMinutes = (data ?? []).filter(c => c.provider === "browser_test" && c.status === "practice_running").length * 3;
  const floor = priceFloor(u.costPerBillableMinute, 0.5);
  return (
    <>
      <PageHeader
        title="Usage and billing"
        subtitle={`${r.label}. Practice calls are excluded from customer billing. Only carrier-verified calls of ${GRACE_SECONDS} seconds or more are counted as billable.`}
        actions={<div className="flex gap-3 text-sm"><a className="underline" href={`/usage?m=${r.prev}`}>Earlier month</a><a className="underline" href={`/usage?m=${r.next}`}>Later month</a></div>}
      />
      {latestCreditError && <div className="mb-4"><Notice tone="amber">Sarvam reported exhausted API credits during a call on {new Date(latestCreditError.started_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}. This is the last recorded credit error for the selected month, not a live balance check. {session.role === "super_admin" ? <a className="underline" href="https://dashboard.sarvam.ai/" target="_blank" rel="noreferrer">Check provider credits</a> : "Contact your administrator."}</Notice></div>}
      <div className="mb-4 grid grid-cols-2 gap-3"><Stat label="Practice API cost recorded" value={inr(practiceCost)} hint="May be incomplete; reconcile with provider usage"/><Stat label="Open practice reservations" value={num(reservedMinutes)} hint="Minutes held until the call report is saved"/></div>
      <div className="mb-4 grid grid-cols-2 gap-3"><Stat label="Practice sessions" value={num(u.testCalls)} hint={`${u.testMinutes.toFixed(1)} recorded minutes · not billable`}/><Stat label="Awaiting carrier verification" value={num(u.unverifiedConnected)} hint="Not included in billable minutes"/></div>
      {u.attempted === 0 ? <Card><Empty>No commercial calls in {r.label}.</Empty></Card> : (
        <>
          {u.shortCallAlert && (
            <div className="mb-4"><Notice tone="amber">
              {pct(u.free, u.verifiedConnected)} of answered calls ended under {GRACE_SECONDS} seconds (we flag anything over {Math.round(SHORT_CALL_ALERT_SHARE * 100)}%). Review the call outcomes and lead quality before drawing conclusions.
            </Notice></div>
          )}
          <div className="mb-4 grid gap-3 sm:grid-cols-4">
            <Stat label="Calls placed" value={num(u.attempted)} hint={`${num(u.attempted - u.connected)} not answered`} />
            <Stat label="Answered" value={num(u.connected)} hint={u.verifiedConnected ? `verified average ${Math.round(u.averageSeconds)} seconds` : "Carrier verification pending"} />
            <Stat label="Billable calls" value={num(u.billable)} hint={`${u.billableMinutes.toFixed(1)} minutes`} />
            <Stat label="Free calls" value={num(u.free)} hint={`${pct(u.free, u.connected)} of answered, ${u.freeMinutes.toFixed(1)} min`} />
          </div>
          <Card title="Recorded commercial costs (not reconciled)">
            <div className="grid gap-3 sm:grid-cols-3">
              <Stat label="Total cost" value={inr(u.totalCost)} />
              <Stat label="Cost per billable minute" value={u.costPerBillableMinute == null ? "—" : inr(u.costPerBillableMinute)} hint="includes the free calls you absorbed" />
              <Stat label="Price for a 50% margin" value={floor == null ? "—" : inr(floor)} hint="per billable minute, at least" />
            </div>
            <p className="mt-3 text-xs text-slate-500">
              These are recorded costs, not reconciled provider invoices. Do not use this page to invoice customers until carrier usage and costs are verified.
            </p>
          </Card>
        </>
      )}
    </>
  );
}
