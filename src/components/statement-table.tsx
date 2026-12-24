import { dt } from "@/lib/format";
import { paiseToInr } from "@/lib/wallet";

export type StatementRow = { kind: string; note: string | null; call_id?: string | null; amount_paise: number | string; balance_after_paise: number | string; created_at: string; client?: string };
const mmss = (s: number | null) => (s === null ? "—" : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`);

/** One statement layout for client Billing and admin Client wallets: when, what, talk time, billed time, amount, balance. Rupees only. */
export function StatementTable({ rows, startedAt, showClient = false }: { rows: StatementRow[]; startedAt: Map<string, string>; showClient?: boolean }) {
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead><tr><th>When</th>{showClient && <th>Client</th>}<th>What</th><th className="text-right">Talk time</th><th className="text-right">Billed</th><th className="text-right">Amount</th><th className="text-right">Balance</th></tr></thead>
      <tbody>{[...rows].sort((x, y) => +new Date(startedAt.get(y.call_id ?? "") ?? y.created_at) - +new Date(startedAt.get(x.call_id ?? "") ?? x.created_at)).map((r, i) => {
        const note = r.note ?? "";
        const talk = /(\d+)s at/.exec(note), billed = /billed (\d+)s/.exec(note);
        const practice = note.startsWith("Practice");
        const amt = Number(r.amount_paise);
        const what = r.kind === "call_charge" ? (practice ? "Practice call" : "Phone call") : r.kind === "topup" ? "Credits added" : r.kind === "refund" ? "Refund" : r.kind === "adjustment" ? "Adjustment" : r.kind;
        return (
          <tr key={i}>
            <td className="whitespace-nowrap">{dt(startedAt.get(r.call_id ?? "") ?? r.created_at)}</td>
            {showClient && <td className="whitespace-nowrap">{r.client ?? "—"}</td>}
            <td className="whitespace-nowrap">{what}</td>
            <td className="whitespace-nowrap text-right">{talk ? mmss(Number(talk[1])) : "—"}</td>
            <td className="whitespace-nowrap text-right">{billed ? mmss(Number(billed[1])) : "—"}</td>
            <td className={`whitespace-nowrap text-right ${amt < 0 ? "text-[var(--text-title)]" : "text-emerald-700"}`}>{amt < 0 ? "−" : "+"}{paiseToInr(Math.abs(amt))}</td>
            <td className="whitespace-nowrap text-right">{paiseToInr(r.balance_after_paise)}</td>
          </tr>
        );
      })}</tbody>
    </table></div>
  );
}
