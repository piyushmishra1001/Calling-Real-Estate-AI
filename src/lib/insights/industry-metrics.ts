import { moneyShort } from "../industry-profiles";
import type { Industry } from "../product-industries";
import type { Scored } from "./metrics";

export type MetricTile = { label: string; value: string; hint: string };

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "–");
const sum = (xs: number[]) => xs.reduce((n, x) => n + x, 0);
const detail = (s: Scored, k: string) => (s.details ? s.details[k] : undefined);
const has = (s: Scored, st: string[]) => st.includes(s.status);

const CONTACTED = ["connected", "interested", "callback_requested", "visit_requested", "visit_confirmed", "visit_attended", "converted", "not_interested"];
const INTERESTED = ["interested", "callback_requested", "visit_requested", "visit_confirmed", "visit_attended", "converted"];
const BOOKED = ["visit_requested", "visit_confirmed", "visit_attended", "converted"];

function topValues(rows: Scored[], key: string, n = 2): string {
  const m = new Map<string, number>();
  for (const r of rows) {
    const v = String(detail(r, key) ?? "").trim();
    if (v) m.set(v, (m.get(v) ?? 0) + 1);
  }
  const top = [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([v]) => v);
  return top.length ? top.join(", ") : "–";
}

/** The few numbers that matter for this industry. Each is computed from the leads on screen, never estimated. */
export function industryTiles(industry: Industry, all: Scored[]): MetricTile[] {
  const rows = all.filter((s) => s.result.band !== "excluded" || s.status === "converted");
  const n = rows.length;
  const contacted = rows.filter((r) => has(r, CONTACTED)).length;
  const interested = rows.filter((r) => has(r, INTERESTED)).length;
  const booked = rows.filter((r) => has(r, BOOKED)).length;
  const attended = rows.filter((r) => has(r, ["visit_attended", "converted"])).length;
  const won = rows.filter((r) => r.status === "converted").length;
  const amounts = rows.map((r) => r.budget ?? 0).filter((x) => x > 0);

  switch (industry) {
    case "collections": {
      const open = rows.filter((r) => r.status !== "converted");
      const promised = rows.filter((r) => r.status === "interested" || r.status === "converted");
      const due = sum(open.map((r) => r.budget ?? 0));
      const over90 = open.filter((r) => Number(detail(r, "dpd")) > 90).length;
      return [
        { label: "Amount still due", value: due ? moneyShort(due) : "–", hint: `${open.length} accounts not yet paid` },
        { label: "Reached", value: pct(contacted, n), hint: "Spoke to the right person" },
        { label: "Promised to pay", value: pct(promised.length, contacted), hint: "Of those reached" },
        { label: "Paid of promised", value: pct(won, promised.length), hint: "Promise kept" },
        { label: "90+ days overdue", value: String(over90), hint: "Accounts needing escalation" },
      ];
    }
    case "healthcare":
      return [
        { label: "Appointments booked", value: pct(booked, contacted), hint: "Of people spoken to" },
        { label: "Visited", value: pct(attended, booked), hint: "Show-up rate of booked" },
        { label: "No-shows", value: String(Math.max(0, booked - attended)), hint: "Booked but not visited" },
        { label: "Top services", value: topValues(rows, "service"), hint: "Most asked for" },
      ];
    case "automotive":
      return [
        { label: "Test drive booked", value: pct(booked, n), hint: "Of all leads" },
        { label: "Test drive done", value: pct(attended, booked), hint: "Of those booked" },
        { label: "Bought", value: String(won), hint: `${pct(won, n)} of leads` },
        { label: "Top models", value: topValues(rows, "model"), hint: "Most asked for" },
      ];
    case "agriculture": {
      const acres = sum(rows.map((r) => Number(detail(r, "acres") ?? 0)).filter((x) => Number.isFinite(x)));
      return [
        { label: "Farmers reached", value: pct(contacted, n), hint: "Spoke to the farmer" },
        { label: "Farm visits booked", value: String(booked), hint: `${pct(booked, interested)} of interested` },
        { label: "Acres covered", value: acres ? String(Math.round(acres)) : "–", hint: "As told by farmers" },
        { label: "Top crops", value: topValues(rows, "crop"), hint: "Most grown" },
      ];
    }
    case "solar": {
      const avgBill = amounts.length ? sum(amounts) / amounts.length : 0;
      const owners = rows.filter((r) => String(detail(r, "owns_roof") ?? "").toLowerCase() === "yes").length;
      return [
        { label: "Average monthly bill", value: avgBill ? moneyShort(avgBill) : "–", hint: "Bigger bill, better fit" },
        { label: "Own the roof", value: pct(owners, n), hint: "Can decide on installation" },
        { label: "Surveys booked", value: String(booked), hint: `${pct(booked, interested)} of interested` },
        { label: "Installed or ordered", value: String(won), hint: `${pct(won, n)} of leads` },
      ];
    }
    case "recruitment": {
      const avg = amounts.length ? sum(amounts) / amounts.length : 0;
      return [
        { label: "Candidates reached", value: pct(contacted, n), hint: "Spoke to the candidate" },
        { label: "Interviews booked", value: pct(booked, interested), hint: "Of interested" },
        { label: "Hired", value: String(won), hint: `${pct(won, n)} of candidates` },
        { label: "Average expected pay", value: avg ? moneyShort(avg) : "–", hint: "As told by candidates" },
      ];
    }
    case "support": {
      const open = rows.filter((r) => r.status !== "converted").length;
      return [
        { label: "Open", value: String(open), hint: "Not yet resolved" },
        { label: "Resolved", value: pct(won, n), hint: "Of all requests" },
        { label: "Not reached", value: String(rows.filter((r) => r.status === "new" || r.status === "queued").length), hint: "Waiting for first contact" },
      ];
    }
    case "retail":
    case "travel":
      return [
        { label: "Reached", value: pct(contacted, n), hint: "Spoke to the customer" },
        { label: "Interested", value: pct(interested, contacted), hint: "Of those reached" },
        { label: industry === "travel" ? "Booked" : "Ordered", value: String(won), hint: `${pct(won, n)} of leads` },
        { label: "Pipeline value", value: amounts.length ? moneyShort(sum(amounts)) : "–", hint: "Stated amounts, open leads" },
      ];
    case "education":
      return [
        { label: "Counselling booked", value: pct(booked, interested), hint: "Of interested" },
        { label: "Counselled", value: pct(attended, booked), hint: "Show-up rate" },
        { label: "Enrolled", value: String(won), hint: `${pct(won, n)} of enquiries` },
        { label: "Top programmes", value: topValues(rows, "program"), hint: "Most asked for" },
      ];
    case "finance":
    case "insurance":
      return [
        { label: "Reached", value: pct(contacted, n), hint: "Spoke to the customer" },
        { label: "Advisor meetings", value: pct(booked, interested), hint: "Of interested" },
        { label: industry === "insurance" ? "Policies bought" : "Disbursed", value: String(won), hint: `${pct(won, n)} of leads` },
        { label: "Pipeline value", value: amounts.length ? moneyShort(sum(amounts)) : "–", hint: industry === "insurance" ? "Cover wanted, open leads" : "Amount asked, open leads" },
      ];
    case "real_estate":
    default:
      return [
        { label: "Reached", value: pct(contacted, n), hint: "Spoke to the lead" },
        { label: "Site visits booked", value: pct(booked, interested), hint: "Of interested" },
        { label: "Visits attended", value: pct(attended, booked), hint: "Show-up rate" },
        { label: "Pipeline value", value: amounts.length ? moneyShort(sum(amounts)) : "–", hint: "Stated budgets" },
      ];
  }
}
