import Link from "next/link";
import { Card, Notice, Tile } from "@/components/ui";
import { inr, num, pct } from "@/lib/format";
import { paiseToInr, rateInr } from "@/lib/wallet";
import type { PlatformMonth } from "@/lib/platform-report";

const mins = (s: number) => (s / 60).toFixed(1);
const dash = (n: number, f: (n: number) => string) => (n ? f(n) : "—");
const ago = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : "—");

/** Money tiles + client-wise table. One source (loadPlatformMonth) feeds Home and Usage. */
export function PlatformOverview({ d, label }: { d: PlatformMonth; label: string }) {
  const t = d.totals;
  const revenue = t.chargedPaise / 100;
  const margin = revenue - t.aiCost - t.carrierCost;
  return (
    <>
      <div className="tile-row mb-3">
        <Tile label={`Billed to clients · ${label}`} value={paiseToInr(t.chargedPaise)} hint={`${mins(t.billedSeconds)} min billed (30-second steps)`} />
        <Tile label="Our AI cost" value={inr(t.aiCost)} hint="Listening, speaking, thinking. Includes practice." />
        <Tile label="Carrier cost" value={d.carrierRecorded ? inr(t.carrierCost) : "Not recorded"} hint={d.carrierRecorded ? "From call records" : "Not captured yet; check the carrier invoice"} />
        <Tile label={d.carrierRecorded ? "Margin" : "Margin before carrier"} value={t.chargedPaise ? inr(margin) : "—"} hint={t.chargedPaise ? `${pct(margin, revenue)} of billed` : "Nothing billed yet"} />
        <Tile label="Client wallets held" value={paiseToInr(t.balancePaise)} hint={`${d.clients} active client${d.clients === 1 ? "" : "s"}${d.clientsPaused ? `, ${d.clientsPaused} paused` : ""}`} />
      </div>
      <Card title={`Client-wise usage · ${label}`} action={<Link href="/admin/wallets" className="text-sm font-medium text-[var(--brand)]">Client wallets</Link>}>
        {d.rows.length === 0 ? <p className="text-sm text-[var(--text-body)]">No clients yet.</p> : (
          <div className="-mx-4 -my-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-[var(--border-subtle)] text-xs text-slate-500">
                <th className="py-2 pl-4 pr-3">Client</th>
                <th className="pr-3 text-right">Rate / min</th><th className="pr-3 text-right">Calls</th><th className="pr-3 text-right">Answered</th>
                <th className="pr-3 text-right">Practice</th><th className="pr-3 text-right">Billed min</th><th className="pr-3 text-right">Billed ₹</th>
                <th className="pr-3 text-right">AI cost</th><th className="pr-3 text-right">Balance</th><th className="pr-4 text-right">Last call</th>
              </tr></thead>
              <tbody className="figure">
                {d.rows.map((r) => (
                  <tr key={r.orgId} className="border-b border-[var(--border-subtle)] last:border-0">
                    <td className="py-2 pl-4 pr-3 font-medium text-[var(--text-title)]">{r.name}{r.status !== "active" && <span className="ml-2 text-xs font-normal text-amber-700">paused</span>}</td>
                    <td className="pr-3 text-right whitespace-nowrap">{r.ratePaise ? rateInr(r.ratePaise) : <span className="text-amber-700">Not set</span>}</td>
                    <td className="pr-3 text-right">{dash(r.placed, num)}</td><td className="pr-3 text-right">{dash(r.answered, num)}</td>
                    <td className="pr-3 text-right">{dash(r.practice, num)}</td>
                    <td className="pr-3 text-right">{dash(r.billedSeconds, mins)}</td>
                    <td className="pr-3 text-right whitespace-nowrap">{dash(r.chargedPaise, paiseToInr)}</td>
                    <td className="pr-3 text-right whitespace-nowrap">{dash(r.aiCost, inr)}</td>
                    <td className="pr-3 text-right whitespace-nowrap">{paiseToInr(r.balancePaise)}</td>
                    <td className="pr-4 text-right whitespace-nowrap">{ago(r.lastCallAt)}</td>
                  </tr>
                ))}
                <tr className="border-t border-[var(--border-default)] bg-[var(--surface-sunken)] font-semibold">
                  <td className="py-2 pl-4 pr-3">All clients</td><td className="pr-3" />
                  <td className="pr-3 text-right">{dash(t.placed, num)}</td><td className="pr-3 text-right">{dash(t.answered, num)}</td><td className="pr-3 text-right">{dash(t.practice, num)}</td>
                  <td className="pr-3 text-right">{dash(t.billedSeconds, mins)}</td><td className="pr-3 text-right whitespace-nowrap">{dash(t.chargedPaise, paiseToInr)}</td>
                  <td className="pr-3 text-right whitespace-nowrap">{dash(t.aiCost, inr)}</td><td className="pr-3 text-right whitespace-nowrap">{paiseToInr(t.balancePaise)}</td><td className="pr-4" />
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-2 text-xs text-[var(--text-body)]">Billed ₹ is what was taken from client wallets (every answered call, practice included, in 30-second steps). Costs are our recorded costs, not provider invoices. “—” means none this month.</p>
      {!d.rows.some((r) => r.placed) && <div className="mt-3"><Notice tone="blue">No phone calls this month yet.</Notice></div>}
    </>
  );
}
