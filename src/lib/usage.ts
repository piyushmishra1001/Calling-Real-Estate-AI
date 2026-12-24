/** Billing rule: every answered call is billed, in 30-second steps (3 s and 30 s are billed as 30 s; 33 s as 60 s). No free seconds. */
export const GRACE_SECONDS = 1;
export const PULSE_SECONDS = 30;
export const billedSeconds = (duration: number) => (duration > 0 ? Math.ceil(duration / PULSE_SECONDS) * PULSE_SECONDS : 0);
export const SHORT_CALL_ALERT_SHARE = 0.3; // flag a customer when over 30% of connected calls are free
export const SHORT_CALL_ALERT_MIN_CALLS = 10; // ...but only once there are enough calls to mean something

export type UsageCall = {
  connected: boolean;
  provider?: string | null;
  ended_at?: string | null;
  outcome?: { duration_source?: string } | null;
  duration_seconds: number;
  stt_cost_inr?: number | string | null;
  tts_cost_inr?: number | string | null;
  llm_cost_inr?: number | string | null;
  orchestration_cost_inr?: number | string | null;
  telephony_cost_inr?: number | string | null;
};

export const isBillable = (c: Pick<UsageCall, "connected" | "duration_seconds">) => c.connected && c.duration_seconds >= GRACE_SECONDS;

const cost = (c: UsageCall) =>
  [c.stt_cost_inr, c.tts_cost_inr, c.llm_cost_inr, c.orchestration_cost_inr, c.telephony_cost_inr].reduce<number>((a, v) => a + Number(v ?? 0), 0);

export function summariseUsage(calls: UsageCall[]) {
  const tests = calls.filter(c=>c.provider==="browser_test");
  const commercial = calls.filter(c=>c.provider!=="browser_test");
  const connected = commercial.filter((c) => c.connected);
  const verified = connected.filter(c=>c.outcome?.duration_source==="carrier_cdr");
  const billable = verified.filter(isBillable);
  const free = verified.length - billable.length;
  const billableSeconds = billable.reduce((a, c) => a + billedSeconds(c.duration_seconds), 0);
  const freeSeconds = verified.filter((c) => !isBillable(c)).reduce((a, c) => a + c.duration_seconds, 0);
  const totalCost = commercial.reduce((a, c) => a + cost(c), 0);
  const shortShare = verified.length ? free / verified.length : 0;
  return {
    attempted: commercial.length,
    testCalls: tests.length,
    testMinutes: tests.reduce((a,c)=>a+c.duration_seconds,0)/60,
    unverifiedConnected: connected.length-verified.length,
    verifiedConnected: verified.length,
    connected: connected.length,
    billable: billable.length,
    free,
    billableMinutes: billableSeconds / 60,
    freeMinutes: freeSeconds / 60,
    shortShare,
    shortCallAlert: verified.length >= SHORT_CALL_ALERT_MIN_CALLS && shortShare > SHORT_CALL_ALERT_SHARE,
    totalCost,
    // What every billable minute really costs you once the free calls are paid for too. Null until something is billable.
    costPerBillableMinute: billableSeconds > 0 ? totalCost / (billableSeconds / 60) : null,
    averageSeconds: verified.length ? verified.reduce((a, c) => a + c.duration_seconds, 0) / verified.length : 0,
  };
}

/** Lowest price per billable minute that covers cost, at a chosen margin (0.5 = 50% margin on price). */
export function priceFloor(costPerBillableMinute: number | null, margin = 0.5): number | null {
  if (costPerBillableMinute == null || margin >= 1) return null;
  return costPerBillableMinute / (1 - margin);
}
