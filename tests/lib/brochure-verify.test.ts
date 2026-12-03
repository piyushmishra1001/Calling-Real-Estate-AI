import { describe, expect, it } from "vitest";
import { norm, quoteInText, verifyExtraction } from "@/lib/brochure/verify";

const TEXT = `Lakeview Residences by Sample Developers. Located at Mulund West, Mumbai.
Choose from 2 BHK (650 sq ft carpet) and 3 BHK homes. Amenities: clubhouse, swimming pool and a children's play area.
Starting price Rs 1.45 crore. Possession December 2028. RERA P51800012345.`;

describe("brochure verification", () => {
  it("matches quotes ignoring case, spacing and quote marks", () => {
    expect(quoteInText("amenities:  CLUBHOUSE, swimming pool", TEXT)).toBe(true);
    expect(quoteInText("children’s play area", TEXT)).toBe(true);
    expect(quoteInText("rooftop helipad", TEXT)).toBe(false);
    expect(quoteInText("ok", TEXT)).toBe(false);
    expect(norm("  A  b ")).toBe("a b");
  });
  it("keeps proven safe facts and drops invented ones", () => {
    const v = verifyExtraction({ facts: [
      { key: "location", value: "Mulund West, Mumbai", quote: "Located at Mulund West, Mumbai" },
      { key: "amenities", value: "clubhouse, pool, helipad", quote: "a rooftop helipad" },
      { key: "madeUp", value: "x", quote: "Lakeview Residences by Sample Developers" },
    ], faqs: [] }, TEXT);
    expect(v.facts).toEqual({ location: "Mulund West, Mumbai" });
    expect(v.dropped).toBe(2);
  });
  it("holds back money, dates and legal facts even when proven", () => {
    const v = verifyExtraction({ facts: [
      { key: "pricing", value: "Rs 1.45 crore", quote: "Starting price Rs 1.45 crore" },
      { key: "possession", value: "December 2028", quote: "Possession December 2028" },
      { key: "reraNumber", value: "P51800012345", quote: "RERA P51800012345" },
      { key: "configurations", value: "2 BHK, 3 BHK", quote: "Choose from 2 BHK (650 sq ft carpet) and 3 BHK homes" },
    ], faqs: [] }, TEXT);
    expect(Object.keys(v.facts)).toEqual(["configurations"]);
    expect(Object.keys(v.held).sort()).toEqual(["possession", "pricing", "reraNumber"]);
  });
  it("drops FAQs about money or dates and unproven ones", () => {
    const v = verifyExtraction({ facts: [], faqs: [
      { q: "Is there a pool?", a: "Yes, a swimming pool.", quote: "swimming pool" },
      { q: "What is the price?", a: "Rs 1.45 crore", quote: "Starting price Rs 1.45 crore" },
      { q: "Is there a gym?", a: "Yes", quote: "a fully equipped gym" },
    ] }, TEXT);
    expect(v.faqs).toEqual([{ q: "Is there a pool?", a: "Yes, a swimming pool." }]);
  });
});
