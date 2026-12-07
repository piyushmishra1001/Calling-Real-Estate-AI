import { describe, expect, it } from "vitest";
import { minutesLeft, paiseToInr, rupeesToPaise } from "@/lib/wallet";

describe("wallet money helpers", () => {
  it("parses rupees into exact paise", () => {
    expect(rupeesToPaise("2.5")).toBe(250);
    expect(rupeesToPaise("₹1,500")).toBe(150000);
    expect(rupeesToPaise("0.07")).toBe(7);
    expect(rupeesToPaise("19.99")).toBe(1999);
  });
  it("rejects anything that is not plain rupees", () => {
    for (const bad of ["", "abc", "-5", "1.234", "1e3", "2,5.0.0"]) expect(rupeesToPaise(bad)).toBeNull();
  });
  it("formats and converts", () => {
    expect(paiseToInr(150000)).toBe("₹1,500.00");
    expect(minutesLeft(1000, 300)).toBe(3);
    expect(minutesLeft(-50, 300)).toBe(0);
    expect(minutesLeft(1000, 0)).toBeNull();
  });
});
