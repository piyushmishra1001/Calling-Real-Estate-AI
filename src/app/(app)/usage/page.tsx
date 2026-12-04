import { readMinuteRates } from "@/lib/minute-rate-store";
import { estimateMinuteCharges, rateAt } from "@/lib/minute-pricing";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { Card, Empty, Notice, PageHeader, Stat } from "@/components/ui";
import { inr, num, pct } from "@/lib/format";
import { GRACE_SECONDS, SHORT_CALL_ALERT_SHARE, priceFloor, summariseUsage } from "@/lib/usage";

function monthRange(m?: string) {
  const ok = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  const now = new Date(Date.now() + 5.5 * 3600000);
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
    .select("started_at, connected, provider, duration_seconds, outcome, stt_cost_inr, tts_cost_inr, llm_cost_inr, orchestration_cost_inr, telephony_cost_inr", {count:"exact"})
    .gte("started_at", r.start.toISOString())
    .lt("started_at", r.end.toISOString())
    .limit(20000);
  if (error || (count !== null && count > (data?.length ?? 0))) return <Notice tone="red">We could not load usage right now. Please refresh in a minute.</Notice>;
  const u = summariseUsage(data ?? []);
  const rates = session.role === "partner_admin" && session.orgId ? await readMinuteRates(session.orgId) : null;
  const current = rates && !rates.error ? rateAt(rates.versions, new Date().toISOString()) : null;
  const estimate = rates && !rates.error ? estimateMinuteCharges(data ?? [], rates.versions) : null;
  const floor = priceFloor(u.costPerBillableMinute, 0.5);
  return (
    <>
      <PageHeader
        title="Usage and billing"
        subtitle={`${r.label}. Practice calls are excluded from customer billing. Only carrier-verified calls of ${GRACE_SECONDS} seconds or more are counted as billable.`}
        actions={<div className="flex gap-3 text-sm"><a className="underline" href={`/usage?m=${r.prev}`}>Earlier month</a><a className="underline" href={`/usage?m=${r.next}`}>Later month</a></div>}
      />
      {rates && <div className="mb-4"><Card title="Your negotiated calling rate">
        {rates.error ? <Notice tone="amber">Rate history could not be loaded. No charge estimate is available.</Notice> : <>
        <div className="grid grid-cols-2 gap-3"><Stat label="Current rate / minute" value={current?inr(current.paise/100):"Not set"}/><Stat label="Rated usage estimate" value={estimate && (current || estimate.ratedSeconds>0)?inr(estimate.chargePaise/100):"—"} hint="Before taxes; not an invoice"/></div>
        {!!estimate?.unratedSeconds && <p className="mt-2 text-sm text-[var(--text-body)]">{(estimate.unratedSeconds/60).toFixed(2)} verified minutes have no agreed historical rate and are excluded.</p>}
        <p className="mt-2 text-xs text-[var(--text-body)]">Uses the rate effective when each verified call started. Practice calls and qualification outcomes are not billed. Existing plan terms remain unchanged; this estimate is not an automatic debit.</p>
        </>}
      </Card></div>}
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
            <Stat label="Free calls" value={num(u.free)} hint={`${pct(u.free, u.verifiedConnected)} of verified answered, ${u.freeMinutes.toFixed(1)} min`} />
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
