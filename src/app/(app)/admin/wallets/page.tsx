import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StatementTable } from "@/components/statement-table";
import { ActionForm } from "@/components/simple-form";
import { Pop } from "@/components/pop";
import { Badge, Card, Empty, Notice, PageHeader, btnRow, input, label } from "@/components/ui";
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
        <Card>
          <div className="overflow-x-auto"><table className="stack">
            <thead><tr><th>Client</th><th>Status</th><th className="text-right">Balance</th><th className="text-right">Price per minute</th><th className="text-right">Minutes left</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {(orgs ?? []).map((o) => {
                const w = by.get(o.id);
                const bal = Number(w?.balance_paise ?? 0);
                const price = Number(w?.price_per_min_paise ?? 0);
                const left = minutesLeft(bal, price);
                return (
                  <tr key={o.id}>
                    <td className="font-medium">{o.name}</td>
                    <td data-label="Status">{w?.enforced ? (bal < price ? <Badge tone="red">Calls blocked</Badge> : <Badge tone="green">Wallet on</Badge>) : <Badge tone="slate">Not charged</Badge>}</td>
                    <td data-label="Balance" className="text-right">{paiseToInr(bal)}</td>
                    <td data-label="Price per minute" className="text-right">{price ? paiseToInr(price) : "—"}</td>
                    <td data-label="Minutes left" className="text-right">{left ?? "—"}</td>
                    <td className="acts"><div>
                      <Pop label="Set price" title={`Price for ${o.name}`} className={btnRow}>
                  <ActionForm action={setWalletPrice} submit="Save price" className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="org_id" value={o.id} />
                    <div><label className={label}>Price per minute (₹)</label><input name="price" defaultValue={price ? (price / 100).toFixed(2) : ""} className={input} placeholder="2.75" /></div>
                    <div><label className={label}>Warn below (₹)</label><input name="low" defaultValue={w?.low_balance_paise ? (Number(w.low_balance_paise) / 100).toFixed(0) : ""} className={input} placeholder="500" /></div>
                  </ActionForm>
                      </Pop>
                      <Pop label="Add money" title={`Add money for ${o.name}`} className={btnRow}>
                  <ActionForm action={topUpWallet} submit="Add money" className="grid gap-3 sm:grid-cols-2">
                    <input type="hidden" name="org_id" value={o.id} />
                    <div><label className={label}>Amount received (₹)</label><input name="amount" className={input} placeholder="10000" /></div>
                    <div><label className={label}>Payment reference</label><input name="reference" className={input} placeholder="UPI / UTR" /></div>
                  </ActionForm>
                      </Pop>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        </Card>
      )}
      <div className="mt-6"><Card title="Latest wallet entries">
        {(ledger ?? []).length === 0 ? <Empty>Nothing yet.</Empty> : (
          <StatementTable rows={entries} startedAt={startedAt} showClient />
        )}
      </Card></div>
    </>
  );
}
