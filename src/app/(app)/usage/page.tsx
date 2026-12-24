import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { Card, Empty, Notice, PageHeader, Tile } from "@/components/ui";
import { inr, num, pct } from "@/lib/format";
import { paiseToInr, rateInr } from "@/lib/wallet";
import { loadPlatformMonth } from "@/lib/platform-report";
import { PlatformOverview } from "@/components/platform-overview";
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
    .select("connected, provider, duration_seconds, outcome, stt_cost_inr, tts_cost_inr, llm_cost_inr, orchestration_cost_inr, telephony_cost_inr", {count:"exact"})
    .gte("started_at", r.start.toISOString())
    .lt("started_at", r.end.toISOString())
    .limit(20000);
  if (error || (count !== null && count > (data?.length ?? 0))) return <Notice tone="red">We could not load usage right now. Please refresh in a minute.</Notice>;
  const u = summariseUsage(data ?? []);
  const isAdmin = session.role === "super_admin";
  // A client sees what it is billed (its own wallet charges), never our provider costs.
  const billed = { total: 0, practiceTotal: 0, seconds: 0, practiceSeconds: 0, rate: 0, calls: 0 };
  if (!isAdmin) {
    const [{ data: charges }, { data: w }] = await Promise.all([
      supabase.from("wallet_ledger").select("amount_paise, note, call_id").eq("org_id", session.orgId!).eq("kind", "call_charge").gte("created_at", r.start.toISOString()).lt("created_at", r.end.toISOString()).limit(20000),
      supabase.from("org_wallet").select("price_per_min_paise").eq("org_id", session.orgId!).maybeSingle(),
    ]);
    billed.rate = Number(w?.price_per_min_paise ?? 0);
    for (const c of charges ?? []) {
      const paise = -Number(c.amount_paise), sec = Number(/billed (\d+)s/.exec(c.note ?? "")?.[1] ?? /(\d+)s at/.exec(c.note ?? "")?.[1] ?? 0), practice = (c.note ?? "").startsWith("Practice");
      billed.total += paise; billed.seconds += sec; billed.calls += 1;
      if (practice) { billed.practiceTotal += paise; billed.practiceSeconds += sec; }
    }
  }
  const platform = isAdmin ? await loadPlatformMonth(r.start, r.end) : null;
  return (
    <>
      <PageHeader
        title="Usage and billing"
        subtitle={isAdmin ? `${r.label}. Our costs, across all clients. Only answered calls of ${GRACE_SECONDS} seconds or more are billed to clients; practice calls are billed too.` : `${r.label}. You are billed in 30-second steps at your rate for answered calls of ${GRACE_SECONDS} seconds or more, including practice calls.`}
        actions={<div className="flex gap-3 text-sm"><a className="underline" href={`/usage?m=${r.prev}`}>Earlier month</a><a className="underline" href={`/usage?m=${r.next}`}>Later month</a></div>}
      />
      {!isAdmin && !billed.rate && <div className="mb-3"><Notice tone="amber">No per-minute rate is set on your account, so this month&rsquo;s calls were used but not charged. Ask your account manager to set the rate; it applies to calls from then on.</Notice></div>}
      {isAdmin && (platform ? <div className="mb-3"><PlatformOverview d={platform} label={r.label} /></div> : <Notice tone="amber">Totals are unavailable or incomplete this month. Do not use them for billing.</Notice>)}
      {isAdmin && u.unverifiedConnected > 0 && <div className="mb-3"><Notice tone="blue">{num(u.unverifiedConnected)} answered call{u.unverifiedConnected === 1 ? "" : "s"} awaiting carrier confirmation of duration; not billed until confirmed.</Notice></div>}
      {isAdmin && platform && (() => {
        const billedMin = platform.totals.billedSeconds / 60;
        const cpm = billedMin > 0 ? (platform.totals.aiCost + platform.totals.carrierCost) / billedMin : null;
        const fl = priceFloor(cpm, 0.5);
        return (
          <Card title="Pricing guide">
            <div className="tile-row">
              <Tile label="Our cost per billed minute" value={cpm == null ? "—" : inr(cpm)} hint={platform.carrierRecorded ? "AI + carrier, from records" : "AI only; carrier not recorded yet"} />
              <Tile label="Price for a 50% margin" value={fl == null ? "—" : inr(fl)} hint="per minute, at least" />
              <Tile label="Free calls (under 15 s)" value={u.free ? num(u.free) : "—"} hint={u.connected ? `${pct(u.free, u.connected)} of answered phone calls` : "No answered calls"} />
            </div>
            <p className="mt-2 text-xs text-slate-500">Recorded costs, not reconciled provider invoices. Only you see this. Not a cost target; that needs 100+ real calls.</p>
          </Card>
        );
      })()}
      {!isAdmin && (u.attempted === 0 ? <Card><Empty>No phone calls in {r.label}.</Empty></Card> : (
        <>
          {u.shortCallAlert && (
            <div className="mb-4"><Notice tone="amber">
              {pct(u.free, u.verifiedConnected)} of answered calls ended under {GRACE_SECONDS} seconds (we flag anything over {Math.round(SHORT_CALL_ALERT_SHARE * 100)}%). Review the call outcomes and lead quality before drawing conclusions.
            </Notice></div>
          )}
          <div className="tile-row mb-3">
            <Tile label="Calls placed" value={num(u.attempted)} hint={`${num(u.attempted - u.connected)} not answered`} />
            <Tile label="Answered" value={num(u.connected)} hint={u.verifiedConnected ? `verified average ${Math.round(u.averageSeconds)} seconds` : "Carrier verification pending"} />
            <Tile label="Billable calls" value={num(u.billable)} hint={`${u.billableMinutes.toFixed(1)} minutes used`} />
            <Tile label="Free calls (under 15 s)" value={num(u.free)} hint={`${pct(u.free, u.connected)} of answered, ${u.freeMinutes.toFixed(1)} min`} />
            {!isAdmin && <Tile label="Practice sessions" value={num(u.testCalls)} hint={`${(billed.practiceSeconds / 60).toFixed(1)} min charged`} />}
          </div>
          <Card title="What you were billed">
            <div className="tile-row">
              <Tile label="Minutes used" value={u.billableMinutes.toFixed(1)} hint={`${num(u.billable)} answered calls of ${GRACE_SECONDS} s or more`} />
              <Tile label="Charged this month" value={paiseToInr(billed.total)} hint={billed.rate ? `${num(billed.calls)} charged call${billed.calls === 1 ? "" : "s"}, taken from your balance` : "Not charged: no rate is set"} />
              <Tile label="Minutes charged" value={(billed.seconds / 60).toFixed(1)} hint={`${(billed.practiceSeconds / 60).toFixed(1)} min practice · ${paiseToInr(billed.practiceTotal)}`} />
              <Tile label="Your rate" value={billed.rate ? `${rateInr(billed.rate)} per min` : "Not set"} hint="billed in 30-second steps" />
            </div>
            <p className="mt-3 text-xs text-slate-500">Every charge is listed on the Billing page with your running balance.</p>
          </Card>
        </>
      ))}
    </>
  );
}
