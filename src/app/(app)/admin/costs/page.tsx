import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Badge, Card, Notice, PageHeader, Stat } from "@/components/ui";
import { ledgerRow, rangeStart, summarise, VOBIZ_RATES, type LedgerCall } from "@/lib/cost-ledger";

const RANGES = { all: "All time", "7d": "Last 7 days", today: "Today" } as const;
const inr = (n: number | null, d = 2) => (n === null || n === 0 ? "—" : `₹${n.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d })}`);
const ist = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });

export default async function CostsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  await requireRole("super_admin");
  const range = ((await searchParams).range ?? "all") as keyof typeof RANGES;
  const r = range in RANGES ? range : "all";
  const supabase = await createClient();

  // Row-level security gives the Super Admin no call rows (privacy by design), so the platform owner reads with the server-side client.
  let q = createAdminClient().from("calls").select("id, org_id, provider, status, connected, started_at, duration_seconds, outcome").order("started_at", { ascending: false }).limit(1000);
  const from = rangeStart(r);
  if (from) q = q.gte("started_at", from);
  const [{ data: calls, error }, { data: orgs }] = await Promise.all([q, supabase.from("organizations").select("id, name")]);
  if (error) return <Notice tone="red">Could not load calls: {error.message}</Notice>;

  const orgName = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  const rows = ((calls ?? []) as LedgerCall[]).map(ledgerRow);
  const s = summarise(rows);

  return (
    <>
      <PageHeader title="Call costs" subtitle="What every call cost us, worked out from the voice worker's usage and the carrier's end-of-call report. Excludes GST. Estimates, not invoices." />
      <div className="mb-4 flex flex-wrap gap-2">
        {(Object.keys(RANGES) as (keyof typeof RANGES)[]).map((k) => (
          <Link key={k} href={`/admin/costs?range=${k}`} className={`rounded-full px-3 py-1 text-sm ring-1 ring-inset ${k === r ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200"}`}>{RANGES[k]}</Link>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Cost per conversation" value={inr(s.perConversation)} hint={`${s.conversations || "No"} real conversation${s.conversations === 1 ? "" : "s"} (answered, AI ran, 15 s or more)`} />
        <Stat label="Cost per talk minute" value={inr(s.perTalkMinute)} hint={s.talkMinutes ? `${s.talkMinutes.toFixed(1)} talk minutes. Few calls, so not a pricing basis yet.` : "No talk time in this period"} />
        <Stat label="Total spent" value={inr(s.total)} hint={`AI ${inr(s.ai)} · Vobiz ${inr(s.telephony)}`} />
        <Stat label="Wasted on non-conversations" value={inr(s.wasted)} hint={s.wastedCalls ? `${s.wastedCalls} dial${s.wastedCalls === 1 ? "" : "s"}: unanswered or hung up before the AI ran` : "No wasted dials"} />
      </div>
      <div className="mt-4"><Notice tone="blue">{s.dials ? `Dials ${s.dials} · answered ${s.answered}.` : "No calls in this period; try All time."} AI cost uses Sarvam&apos;s published rates and may differ from your Sarvam balance. Vobiz uses ₹{VOBIZ_RATES.perBlock.toFixed(2)} per 60 s block + about ₹{VOBIZ_RATES.streamPerMinute.toFixed(2)}/min stream + ₹{VOBIZ_RATES.unanswered.toFixed(2)} per unanswered dial, read from the Vobiz wallet on 17 Dec. Confirm these with Vobiz.</Notice></div>
      <div className="mt-4">
        <Card title={`Calls (${rows.length}${rows.length === 1000 ? "+" : ""})`}>
          <div className="overflow-x-auto px-4 pb-4 sm:px-5">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead><tr className="border-b text-xs text-slate-500"><th className="py-2 pr-3">When (IST)</th><th className="pr-3">Client</th><th className="pr-3">Line</th><th className="pr-3">Result</th><th className="pr-3 text-right">Talk</th><th className="pr-3 text-right">Billed</th><th className="pr-3 text-right">AI</th><th className="pr-3 text-right">Vobiz</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} className="border-b last:border-0">
                    <td className="py-2 pr-3 whitespace-nowrap">{ist(c.startedAt)}</td>
                    <td className="pr-3">{orgName.get(c.orgId) ?? "—"}</td>
                    <td className="pr-3">{c.provider === "browser_test" ? "Browser test" : c.provider === "vobiz" ? "Vobiz" : c.provider === "plivo" ? "Plivo" : c.provider}</td>
                    <td className="pr-3"><Badge tone={c.conversation ? "green" : c.connected ? "amber" : "slate"}>{c.conversation ? "Conversation" : c.connected ? "Connected, no AI" : c.status.replace("_", " ")}</Badge></td>
                    <td className="pr-3 text-right">{c.talkSeconds}s</td>
                    <td className="pr-3 text-right">{c.billedSeconds ? `${+(c.billedSeconds / 60).toFixed(1)} min` : "—"}</td>
                    <td className="pr-3 text-right">{inr(c.ai)}</td>
                    <td className="pr-3 text-right">{inr(c.telephony)}</td>
                    <td className="text-right font-medium">{inr(c.total)}</td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={9} className="py-6 text-center text-slate-500">No calls in this period.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </>
  );
}
