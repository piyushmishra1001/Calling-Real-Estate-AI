import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AutoRefresh } from "@/components/auto-refresh";
import { LiveClock } from "@/components/live-clock";
import { Badge, Card, Empty } from "@/components/ui";

/** Calls that have started and not ended: ringing (dialled, not answered) or talking (answered, the agent is on the line). */
export async function LiveCalls({ supabase, campaignId, always = false }: { supabase: SupabaseClient; campaignId?: string; always?: boolean }) {
  const since = new Date(Date.now() - 20 * 60_000).toISOString();
  let q = supabase.from("calls").select("id, status, started_at, lead_id, leads(name, phone)").is("ended_at", null).neq("provider", "browser_test").gte("started_at", since).order("started_at", { ascending: false }).limit(25);
  if (campaignId) q = q.eq("campaign_id", campaignId);
  const { data } = await q;
  const rows = data ?? [];
  if (!rows.length && !always) return null;
  const one = <T,>(v: T | T[] | null) => (Array.isArray(v) ? v[0] : v) ?? null;
  return (
    <Card title={`Live calls${rows.length ? ` (${rows.length})` : ""}`}>
      {rows.length > 0 && <AutoRefresh every={5000} />}
      {rows.length === 0 ? <Empty>No call is on the line right now.</Empty> : (
        <table className="w-full text-sm">
          <thead><tr><th className="text-left">Lead</th><th className="text-left">Phone</th><th className="text-left">State</th><th className="text-right">Time</th></tr></thead>
          <tbody>{rows.map((c) => {
            const l = one(c.leads as { name: string; phone: string } | { name: string; phone: string }[] | null);
            const talking = c.status === "in_progress";
            return (
              <tr key={c.id} className="border-t border-slate-100">
                <td className="py-2"><Link href={`/leads/${c.lead_id}`} className="font-medium text-[var(--brand)]">{l?.name ?? "Lead"}</Link></td>
                <td>{l?.phone ?? "—"}</td>
                <td><Badge tone={talking ? "green" : "amber"}>{talking ? "Talking" : "Ringing"}</Badge></td>
                <td className="text-right tabular-nums"><LiveClock since={c.started_at} /></td>
              </tr>
            );
          })}</tbody>
        </table>
      )}
    </Card>
  );
}
