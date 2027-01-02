import { describe, it, expect } from "vitest";
import { openWindows, isOpen } from "@/lib/availability";

// 2027-01-02 10:00 IST = 04:30 UTC
const now = Date.parse("2027-01-02T04:30:00Z");
const ist = (d: string, t: string) => new Date(`${d}T${t}:00+05:30`).toISOString();

describe("openWindows", () => {
  it("starts 90 minutes from now and ends at closing (9 AM to 9 PM)", () => {
    const w = openWindows(now, [], 9, 21);
    expect(w["2027-01-02"]).toEqual([["11:30", "20:30"]]);
    expect(w["2027-01-03"]).toEqual([["09:00", "20:30"]]);
    expect(Object.keys(w)).toHaveLength(4);
  });
  it("blocks the hour around an existing visit", () => {
    const w = openWindows(now, [ist("2027-01-03", "11:00")], 9, 21);
    expect(w["2027-01-03"]).toEqual([["09:00", "10:00"], ["12:00", "20:30"]]);
  });
  it("drops a day that is full and respects admin hours", () => {
    const w = openWindows(now, [], 10, 11);
    expect(w["2027-01-02"]).toBeUndefined();
    expect(w["2027-01-03"]).toEqual([["10:00", "10:30"]]);
  });
  it("after closing only tomorrow onwards is offered", () => {
    const late = Date.parse("2027-01-02T16:00:00Z"); // 21:30 IST
    const w = openWindows(late, [], 9, 21);
    expect(w["2027-01-02"]).toBeUndefined();
    expect(w["2027-01-03"]?.[0][0]).toBe("09:00");
  });
});

describe("isOpen", () => {
  it("rejects a taken or off-grid time", () => {
    const busy = [ist("2027-01-03", "11:00")];
    expect(isOpen(now, busy, 9, 21, ist("2027-01-03", "11:30"))).toBe(false);
    expect(isOpen(now, busy, 9, 21, ist("2027-01-03", "14:00"))).toBe(true);
    expect(isOpen(now, busy, 9, 21, ist("2027-01-03", "14:10"))).toBe(false);
  });
});
