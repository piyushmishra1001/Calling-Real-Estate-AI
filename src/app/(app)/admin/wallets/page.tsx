import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StatementTable } from "@/components/statement-table";
import { ActionForm } from "@/components/simple-form";
import { Badge, Card, Empty, Notice, PageHeader, input, label } from "@/components/ui";
import { minutesLeft, paiseToInr } from "@/lib/wallet";
import { setWalletPrice, topUpWallet } from "../actions";

export default async function WalletsPage() {
  await requireRole("super_admin");
  const supabase = await createClient();
  const [{ data: orgs }, { data: wallets, error }, { data: ledger }] = await Promise.all([
    supabase.from("organizations").select("id, name, status").order("name"),
    supabase.from("org_wallet").select("*"),
    supabase.from("wallet_ledger").select("org_id, kind, amount_paise, balance_after_paise, note, created_at, call_id").order("created_at", { ascending: false }).limit(30),
  ]);
  if (error) return <Notice tone="amber">The wallet tables are not set up yet. Run migration 0014_wallet.sql in Supabase, then refresh.</Notice>;
  const by = new Map((wallets ?? []).map((w) => [w.org_id, w]));
  const name = new Map((orgs ?? []).map((o) => [o.id, o.name]));
  const callIds = (ledger ?? []).map((l) => l.call_id).filter(Boolean) as string[];
  const { data: callRows } = callIds.length ? await supabase.from("calls").select("id, started_at").in("id", callIds) : { data: [] as { id: string; started_at: string }[] };
  const startedAt = new Map((callRows ?? []).map((c) => [c.id, c.started_at]));
  const entries = (ledger ?? []).map((l) => ({ ...l, client: name.get(l.org_id) })).sort((a, b) => (startedAt.get(b.call_id ?? "") ?? b.created_at).localeCompare(startedAt.get(a.call_id ?? "") ?? a.created_at));
  return (
    <>
      <PageHeader title="Client wallets" subtitle="Set each client's price per minute, and record the money they pay. Calls stop by themselves when a client's balance cannot cover a minute." />
      {(orgs ?? []).length === 0 ? <Empty>No partners yet.</Empty> : (
        <div className="space-y-4">
          {(orgs ?? []).map((o) => {
            const w = by.get(o.id);
            const bal = Number(w?.balance_paise ?? 0);
            const price = Number(w?.price_per_min_paise ?? 0);
            const left = minutesLeft(bal, price);
            return (
              <Card key={o.id} title={o.name}>
                <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
                  <Badge tone={w?.enforced ? "green" : "slate"}>{w?.enforced ? "Wallet on" : "No price set: not charged"}</Badge>
                  <span>Balance <b>{paiseToInr(bal)}</b></span>
                  <span>Price <b>{price ? `${paiseToInr(price)}/min` : "—"}</b></span>
                  {left !== null && <span>≈ {left} min left</span>}
                  {w?.enforced && bal < price && <Badge tone="red">Calls blocked</Badge>}
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <ActionForm action={setWalletPrice} submit="Save price" className="grid grid-cols-2 gap-2 items-end">
                    <input type="hidden" name="org_id" value={o.id} />
                    <div><label className={label}>Price per minute (₹)</label><input name="price" defaultValue={price ? (price / 100).toFixed(2) : ""} className={input} placeholder="2.75" /></div>
                    <div><label className={label}>Warn below (₹)</label><input name="low" defaultValue={w?.low_balance_paise ? (Number(w.low_balance_paise) / 100).toFixed(0) : ""} className={input} placeholder="500" /></div>
                  </ActionForm>
                  <ActionForm action={topUpWallet} submit="Add money" className="grid grid-cols-2 gap-2 items-end">
                    <input type="hidden" name="org_id" value={o.id} />
                    <div><label className={label}>Amount received (₹)</label><input name="amount" className={input} placeholder="10000" /></div>
                    <div><label className={label}>Payment reference</label><input name="reference" className={input} placeholder="UPI / UTR" /></div>
                  </ActionForm>
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <div className="mt-6"><Card title="Latest wallet entries">
        {(ledger ?? []).length === 0 ? <Empty>Nothing yet.</Empty> : (
          <StatementTable rows={entries} startedAt={startedAt} showClient />
        )}
      </Card></div>
    </>
  );
}
