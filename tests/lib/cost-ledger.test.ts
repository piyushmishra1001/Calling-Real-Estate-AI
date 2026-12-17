import { describe, expect, it } from "vitest";
import { ledgerRow, summarise, VOBIZ_RATES } from "@/lib/cost-ledger";

const base = { id: "1", org_id: "o", started_at: "2026-12-17T06:14:01Z" };
describe("cost ledger", () => {
  it("prices an answered Vobiz call by 60 s blocks plus the stream, and adds Sarvam", () => {
    const r = ledgerRow({ ...base, provider: "vobiz", status: "completed", connected: true, duration_seconds: 80, outcome: { usage: { ai_cost_inr: 2.5008 }, carrier_fields: { BillDuration: "120", Duration: "80" } } });
    expect(r.billedBlocks).toBe(2);
    expect(r.telephony).toBeCloseTo(2 * VOBIZ_RATES.perBlock + (80 / 60) * VOBIZ_RATES.streamPerMinute, 5);
    expect(r.total).toBeCloseTo(r.ai + r.telephony, 5);
    expect(r.conversation).toBe(true);
  });
  it("charges the small fee for an unanswered dial and counts it as waste", () => {
    const busy = ledgerRow({ ...base, provider: "vobiz", status: "busy", connected: false, duration_seconds: 0, outcome: { carrier_fields: { CallStatus: "busy" } } });
    expect(busy.telephony).toBe(VOBIZ_RATES.unanswered);
    const hungUp = ledgerRow({ ...base, provider: "vobiz", status: "completed", connected: true, duration_seconds: 1, outcome: { carrier_fields: { BillDuration: "60", Duration: "1" } } });
    expect(hungUp.conversation).toBe(false);
    const s = summarise([busy, hungUp]);
    expect(s.conversations).toBe(0);
    expect(s.perConversation).toBeNull();
    expect(s.wastedCalls).toBe(2);
  });
  it("never costs a browser practice call any telephony", () => {
    expect(ledgerRow({ ...base, provider: "browser_test", status: "completed", connected: true, duration_seconds: 111, outcome: { usage: { ai_cost_inr: 3.56 } } }).telephony).toBe(0);
  });
});
