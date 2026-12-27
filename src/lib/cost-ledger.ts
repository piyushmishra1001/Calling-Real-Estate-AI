/**
 * What each call cost us, for the Super Admin cost page.
 *
 * Sarvam: the per-call estimate the voice worker stores (outcome.usage.ai_cost_inr), from Sarvam's PUBLISHED rates. It is not a bill.
 * Vobiz: worked out from Vobiz's own end-of-call report and the rates read off the Vobiz wallet ledger on 17 Dec 2026:
 *   Rs 0.38 per 60-second block of an answered call (the carrier rounds up), Rs 0.12 for a 77 s audio stream (about Rs 0.0935 a minute),
 *   Rs 0.02 for a dial that was not answered. These are observed, not a rate card. Change them here when Vobiz confirms its rates.
 * Neither includes GST (18%). Clients are billed separately, on real talk time.
 */
export const VOBIZ_RATES = { perBlock: 0.38, streamPerMinute: 0.06, unanswered: 0.02 };

export type LedgerCall = {
  id: string; org_id: string; provider: string; status: string; connected: boolean; started_at: string;
  duration_seconds: number | null; outcome: Record<string, unknown> | null;
};
export type LedgerRow = {
  id: string; orgId: string; provider: string; status: string; connected: boolean; startedAt: string;
  talkSeconds: number; billedBlocks: number; billedSeconds: number; ai: number; telephony: number; total: number; conversation: boolean; hasUsage: boolean;
};

export const PLIVO_RATES = { perMinute: 0.38 }; // published India outbound rate, 30-second pulses (unconfirmed with Plivo in writing)
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function ledgerRow(c: LedgerCall): LedgerRow {
  const o = (c.outcome ?? {}) as Record<string, unknown>;
  const usage = (o.usage ?? null) as Record<string, unknown> | null;
  const fields = (o.carrier_fields ?? {}) as Record<string, unknown>;
  const talk = Math.max(0, Math.floor(c.duration_seconds ?? 0));
  const ai = num(usage?.ai_cost_inr);
  let telephony = 0, blocks = 0;
  const cdr = (o.vobiz_cdr ?? null) as Record<string, unknown> | null;
  if (c.provider === "vobiz" && cdr && cdr.total_cost !== undefined) {
    // Vobiz's own record for this call: real charge, no estimate
    telephony = num(cdr.total_cost);
    blocks = Math.ceil(num(cdr.billsec) / 60);
  } else if (c.provider === "vobiz") {
    if (c.connected) {
      const billed = num(fields.BillDuration);
      blocks = billed > 0 ? Math.ceil(billed / 60) : Math.max(1, Math.ceil(talk / 60));
      const streamSeconds = num(fields.Duration) || talk;
      telephony = blocks * VOBIZ_RATES.perBlock + (streamSeconds / 60) * VOBIZ_RATES.streamPerMinute;
    } else if (["busy", "no_answer", "rejected", "failed"].includes(c.status) && fields.CallStatus) {
      telephony = VOBIZ_RATES.unanswered;
    }
  }
  if (c.provider === "plivo" && c.connected) {
    // ESTIMATE until Plivo's own record is synced: Plivo's India page lists Rs 0.38/min billed in 30-second pulses, audio streaming included.
    const billed = num(fields.BillDuration) || num(fields.Duration) || talk;
    blocks = Math.ceil(billed / 30);
    telephony = blocks * (PLIVO_RATES.perMinute / 2);
  }
  const hasUsage = usage !== null;
  return {
    id: c.id, orgId: c.org_id, provider: c.provider, status: c.status, connected: c.connected, startedAt: c.started_at,
    talkSeconds: talk, billedBlocks: blocks, billedSeconds: blocks * (c.provider === "plivo" ? 30 : 60), ai, telephony, total: ai + telephony, hasUsage,
    // a real conversation: someone answered and the AI actually ran (it recorded usage) for at least 15 seconds
    conversation: c.connected && hasUsage && talk >= 15,
  };
}

export type LedgerSummary = {
  dials: number; answered: number; conversations: number; talkMinutes: number; ai: number; telephony: number; total: number;
  perConversation: number | null; perTalkMinute: number | null; wasted: number; wastedCalls: number;
};

export function summarise(rows: LedgerRow[]): LedgerSummary {
  const conv = rows.filter((r) => r.conversation);
  const talkSeconds = conv.reduce((s, r) => s + r.talkSeconds, 0);
  const ai = rows.reduce((s, r) => s + r.ai, 0), telephony = rows.reduce((s, r) => s + r.telephony, 0);
  const convCost = conv.reduce((s, r) => s + r.total, 0);
  const waste = rows.filter((r) => !r.conversation && r.provider !== "browser_test" && r.total > 0);
  return {
    dials: rows.filter((r) => r.provider !== "browser_test").length, answered: rows.filter((r) => r.connected && r.provider !== "browser_test").length,
    conversations: conv.length, talkMinutes: talkSeconds / 60, ai, telephony, total: ai + telephony,
    perConversation: conv.length ? convCost / conv.length : null, perTalkMinute: talkSeconds > 0 ? convCost / (talkSeconds / 60) : null,
    wasted: waste.reduce((s, r) => s + r.total, 0), wastedCalls: waste.length,
  };
}

/** Start of a reporting range as an ISO time, or null for all time. "Today" is the Indian calendar day. */
export function rangeStart(range: string, now = Date.now()): string | null {
  if (range === "7d") return new Date(now - 7 * 86400_000).toISOString();
  if (range === "all") return null;
  return `${new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10)}T00:00:00+05:30`;
}
