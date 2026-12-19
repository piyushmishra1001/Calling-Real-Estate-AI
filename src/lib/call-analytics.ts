/**
 * Call analytics: the standard contact-centre measures, worked out from the calls table.
 * Filters, KPIs, a daily trend, breakdowns and CSV all come from the same rows so the numbers always agree.
 * Costs are only filled in for the Super Admin (the caller passes a cost function); partners never see our costs.
 */
import { ledgerRow, type LedgerCall } from "./cost-ledger";

export type AnalyticsCall = LedgerCall & { project_id: string | null; campaign_id: string | null; lead_id?: string | null };

export type Filters = { range: string; from: string; to: string; org: string; project: string; campaign: string; outcome: string; answered: string; page: number };

export const TEST_PROJECT = "__test";
export const RANGES: Record<string, string> = { today: "Today", yesterday: "Yesterday", "7d": "Last 7 days", "30d": "Last 30 days", custom: "Custom" };
export const OUTCOMES: Record<string, string> = {
  interested: "Interested", callback_requested: "Callback requested", connected: "Talked, no result", not_interested: "Not interested",
  no_response: "No response", wrong_number: "Wrong number", do_not_contact: "Do not contact",
};
const IST = 5.5 * 3600_000;
const ymd = (ms: number) => new Date(ms + IST).toISOString().slice(0, 10);
const okDate = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

export function parseFilters(sp: Record<string, string | undefined>): Filters {
  const range = sp.range && sp.range in RANGES ? sp.range : "7d";
  return { range, from: okDate(sp.from), to: okDate(sp.to), org: sp.org ?? "", project: sp.project ?? "", campaign: sp.campaign ?? "", outcome: sp.outcome ?? "", answered: sp.answered ?? "", page: Math.max(1, Number(sp.page) || 1) };
}

/** [from, to] as ISO instants for the Indian calendar days the filter names. */
export function dateWindow(f: Filters, now = Date.now()): { from: string; to: string | null } {
  const today = ymd(now);
  const at = (d: string, end = false) => new Date(`${d}T${end ? "23:59:59.999" : "00:00:00"}+05:30`).toISOString();
  if (f.range === "today") return { from: at(today), to: null };
  if (f.range === "yesterday") { const y = ymd(now - 86400_000); return { from: at(y), to: at(y, true) }; }
  if (f.range === "30d") return { from: at(ymd(now - 29 * 86400_000)), to: null };
  if (f.range === "custom" && f.from) return { from: at(f.from), to: f.to ? at(f.to, true) : null };
  return { from: at(ymd(now - 6 * 86400_000)), to: null };
}

export type Row = {
  id: string; at: string; day: string; hour: number; orgId: string; projectId: string | null; campaignId: string | null; leadId: string | null; isTest: boolean; provider: string;
  status: string; answered: boolean; talk: number; outcome: string; conversation: boolean; cost: number | null; aiCost: number | null; telCost: number | null;
};

export function toRow(c: AnalyticsCall, withCost: boolean): Row {
  const l = ledgerRow(c);
  const o = (c.outcome ?? {}) as Record<string, unknown>;
  // Voicemail, network messages and silent lines count as not answered: nobody was there to talk to.
  const machine = ["voicemail", "no_speech"].includes(String(o.end_reason ?? ""));
  const answered = c.connected && c.provider !== "browser_test" && !machine;
  const ist = new Date(new Date(c.started_at).getTime() + IST);
  return {
    id: c.id, at: c.started_at, day: ist.toISOString().slice(0, 10), hour: ist.getUTCHours(), orgId: c.org_id, projectId: c.project_id, campaignId: c.campaign_id, leadId: c.lead_id ?? null,
    // A call that is not part of a calling round is a test (phone-line test or practice call): kept together as one "Test calls" project.
    isTest: c.provider === "browser_test" || c.campaign_id == null,
    provider: c.provider, status: c.status, answered, talk: l.talkSeconds,
    outcome: answered ? String(o.outcome ?? "connected") : "not_answered", conversation: l.conversation,
    cost: withCost ? l.total : null, aiCost: withCost ? l.ai : null, telCost: withCost ? l.telephony : null,
  };
}

export type Kpis = {
  dials: number; answered: number; answerRate: number | null; conversations: number; talkSeconds: number; avgTalk: number | null;
  interested: number; callbacks: number; conversion: number | null; notInterested: number; optOuts: number; spend: number | null; perConversation: number | null; perTalkMinute: number | null; wasted: number | null;
};

export function kpis(rows: Row[], withCost: boolean): Kpis {
  const real = rows.filter((r) => r.provider !== "browser_test");
  const ans = real.filter((r) => r.answered);
  const conv = real.filter((r) => r.conversation);
  const talkSeconds = conv.reduce((s, r) => s + r.talk, 0);
  const interested = conv.filter((r) => r.outcome === "interested").length, callbacks = conv.filter((r) => r.outcome === "callback_requested").length;
  const spend = withCost ? real.reduce((s, r) => s + (r.cost ?? 0), 0) : null;
  const convCost = withCost ? conv.reduce((s, r) => s + (r.cost ?? 0), 0) : null;
  return {
    dials: real.length, answered: ans.length, answerRate: real.length ? ans.length / real.length : null, conversations: conv.length, talkSeconds,
    avgTalk: conv.length ? talkSeconds / conv.length : null, interested, callbacks, conversion: conv.length ? (interested + callbacks) / conv.length : null,
    notInterested: conv.filter((r) => r.outcome === "not_interested").length, optOuts: real.filter((r) => r.outcome === "do_not_contact").length,
    spend, perConversation: withCost && conv.length ? convCost! / conv.length : null, perTalkMinute: withCost && talkSeconds > 0 ? convCost! / (talkSeconds / 60) : null,
    wasted: withCost ? real.filter((r) => !r.conversation && (r.cost ?? 0) > 0).reduce((s, r) => s + (r.cost ?? 0), 0) : null,
  };
}

export type Group = { key: string; dials: number; answered: number; conversations: number; talkSeconds: number; interested: number; callbacks: number; spend: number | null };

export function groupBy(rows: Row[], keyOf: (r: Row) => string, withCost: boolean): Group[] {
  const m = new Map<string, Group>();
  for (const r of rows.filter((x) => x.provider !== "browser_test")) {
    const k = keyOf(r);
    const g = m.get(k) ?? { key: k, dials: 0, answered: 0, conversations: 0, talkSeconds: 0, interested: 0, callbacks: 0, spend: withCost ? 0 : null };
    g.dials++; if (r.answered) g.answered++;
    if (r.conversation) { g.conversations++; g.talkSeconds += r.talk; if (r.outcome === "interested") g.interested++; if (r.outcome === "callback_requested") g.callbacks++; }
    if (withCost) g.spend = (g.spend ?? 0) + (r.cost ?? 0);
    m.set(k, g);
  }
  return [...m.values()].sort((a, b) => b.dials - a.dials);
}

/** Calls and answered calls per Indian calendar day, with empty days filled in so the chart has no gaps. */
export function daily(rows: Row[], fromIso: string, now = Date.now()): { day: string; dials: number; answered: number }[] {
  const real = rows.filter((r) => r.provider !== "browser_test");
  const start = new Date(fromIso).getTime(), out: { day: string; dials: number; answered: number }[] = [];
  for (let t = start; ymd(t) <= ymd(now) && out.length < 92; t += 86400_000) {
    const d = ymd(t);
    const day = real.filter((r) => r.day === d);
    out.push({ day: d, dials: day.length, answered: day.filter((r) => r.answered).length });
  }
  return out;
}

export function csvEscape(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /^[=+\-@\t\r]/.test(s) || /[",\n]/.test(s) ? `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"` : s;
}
