import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, Notice, PageHeader, Stat } from "@/components/ui";
import { dt } from "@/lib/format";
import { minutesLeft, paiseToInr } from "@/lib/wallet";

export default async function WalletPage() {
  const s = await requireRole("partner_admin");
  const supabase = await createClient();
  const [{ data: w, error }, { data: ledger }] = await Promise.all([
    supabase.from("org_wallet").select("*").eq("org_id", s.orgId!).maybeSingle(),
    supabase.from("wallet_ledger").select("kind, amount_paise, balance_after_paise, note, created_at").eq("org_id", s.orgId!).order("created_at", { ascending: false }).limit(100),
  ]);
  if (error) return <Notice tone="amber">The wallet is not set up yet. Please contact support.</Notice>;
  const bal = Number(w?.balance_paise ?? 0);
  const price = Number(w?.price_per_min_paise ?? 0);
  const low = Number(w?.low_balance_paise ?? 0);
  const left = minutesLeft(bal, price);
  return (
    <>
      <PageHeader title="Calling wallet" subtitle="Calls are paid from this balance, only for answered calls of 15 seconds or more, in 30-second steps at your rate. Practice calls are billed the same way." />
      {w?.enforced && bal < price && <div className="mb-4"><Notice tone="red">Your balance cannot cover another minute, so AI calling is paused. Please recharge to continue.</Notice></div>}
      {w?.enforced && bal >= price && bal < low && <div className="mb-4"><Notice tone="amber">Your balance is running low. Recharge soon so campaigns are not interrupted.</Notice></div>}
      <div className="mb-4 grid grid-cols-3 gap-3">
        <Stat label="Balance" value={paiseToInr(bal)} />
        <Stat label="Your rate" value={price ? `${paiseToInr(price)}/min` : "Not set"} />
        <Stat label="Minutes left" value={left === null ? "—" : String(left)} />
      </div>
      <Card title="Statement" action={<Badge tone="slate">Last 100 entries</Badge>}>
        {(ledger ?? []).length === 0 ? <Empty>No entries yet.</Empty> : (
          <table className="w-full text-sm"><thead><tr className="text-left text-xs text-slate-500"><th className="py-1">When</th><th>Type</th><th className="text-right">Amount</th><th className="text-right">Balance</th><th>Details</th></tr></thead>
            <tbody>{(ledger ?? []).map((l, i) => (
              <tr key={i} className="border-t"><td className="py-1">{dt(l.created_at)}</td><td>{l.kind.replace("_", " ")}</td><td className="text-right">{paiseToInr(l.amount_paise)}</td><td className="text-right">{paiseToInr(l.balance_after_paise)}</td><td className="text-slate-500">{l.note}</td></tr>))}</tbody></table>
        )}
      </Card>
    </>
  );
}
