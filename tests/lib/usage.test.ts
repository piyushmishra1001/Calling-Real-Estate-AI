import { describe, expect, it } from "vitest";
import { GRACE_SECONDS, isBillable, priceFloor, summariseUsage } from "@/lib/usage";

const call = (duration_seconds: number, connected = true, c = 0) => ({ connected, duration_seconds, llm_cost_inr: c, provider:"exotel", outcome:{duration_source:"carrier_cdr"} });

describe("usage", () => {
  it("is free under 15 seconds and billable from exactly 15", () => {
    expect(GRACE_SECONDS).toBe(15);
    expect(isBillable(call(14))).toBe(false);
    expect(isBillable(call(15))).toBe(true);
    expect(isBillable(call(120, false))).toBe(false);
  });
  it("bills the whole call per second once past the grace period", () => {
    const u = summariseUsage([call(14), call(60), call(30)]);
    expect(u.connected).toBe(3);
    expect(u.billable).toBe(2);
    expect(u.free).toBe(1);
    expect(u.billableMinutes).toBeCloseTo(1.5);
  });
  it("counts unconnected attempts but not as usage", () => {
    const u = summariseUsage([call(0, false), call(90)]);
    expect(u.attempted).toBe(2);
    expect(u.connected).toBe(1);
  });
  it("spreads the cost of free calls over billable minutes", () => {
    const u = summariseUsage([call(10, true, 1), call(60, true, 1)]);
    expect(u.totalCost).toBe(2);
    expect(u.costPerBillableMinute).toBeCloseTo(2);
  });
  it("only alerts on a high share of short calls with enough calls", () => {
    expect(summariseUsage(Array.from({ length: 5 }, () => call(5))).shortCallAlert).toBe(false);
    expect(summariseUsage(Array.from({ length: 10 }, () => call(5))).shortCallAlert).toBe(true);
    expect(summariseUsage(Array.from({ length: 10 }, () => call(60))).shortCallAlert).toBe(false);
  });
  it("separates browser practice and unverified calls from billable minutes",()=>{const u=summariseUsage([{...call(120),provider:"browser_test"},{...call(90),outcome:{duration_source:"worker_clock"}},call(60)]);expect(u.testMinutes).toBe(2);expect(u.billableMinutes).toBe(1);expect(u.unverifiedConnected).toBe(1);});
  it("gives a price floor and handles no data", () => {
    expect(priceFloor(1, 0.5)).toBe(2);
    expect(priceFloor(null)).toBeNull();
  });
});
