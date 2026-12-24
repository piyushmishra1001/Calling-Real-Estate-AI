import { describe, expect, it } from "vitest";
import { billedSeconds, isBillable, priceFloor, summariseUsage } from "@/lib/usage";

const call = (duration_seconds: number, connected = true, c = 0) => ({ connected, duration_seconds, llm_cost_inr: c, provider:"exotel", outcome:{duration_source:"carrier_cdr"} });

describe("usage", () => {
  it("bills every answered call, with no free seconds", () => {
    expect(isBillable(call(1))).toBe(true);
    expect(isBillable(call(14))).toBe(true);
    expect(isBillable(call(120, false))).toBe(false);
  });
  it("bills in 30-second steps", () => {
    expect([billedSeconds(3), billedSeconds(30), billedSeconds(33), billedSeconds(60), billedSeconds(61)]).toEqual([30, 30, 60, 60, 90]);
    const u = summariseUsage([call(14), call(60), call(33)]);
    expect(u.billable).toBe(3);
    expect(u.free).toBe(0);
    expect(u.billableMinutes).toBeCloseTo(2.5);
  });
  it("counts unconnected attempts but not as usage", () => {
    const u = summariseUsage([call(0, false), call(90)]);
    expect(u.attempted).toBe(2);
    expect(u.connected).toBe(1);
  });
  it("works out cost per billed minute", () => {
    const u = summariseUsage([call(10, true, 1), call(60, true, 1)]);
    expect(u.totalCost).toBe(2);
    expect(u.costPerBillableMinute).toBeCloseTo(2 / 1.5);
  });
  it("separates browser practice and unverified calls from billable minutes",()=>{const u=summariseUsage([{...call(120),provider:"browser_test"},{...call(90),outcome:{duration_source:"worker_clock"}},call(60)]);expect(u.testMinutes).toBe(2);expect(u.billableMinutes).toBe(1);expect(u.unverifiedConnected).toBe(1);});
  it("gives a price floor and handles no data", () => {
    expect(priceFloor(1, 0.5)).toBe(2);
    expect(priceFloor(null)).toBeNull();
  });
});
