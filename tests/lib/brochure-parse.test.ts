import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractText, getDocumentProxy } from "unpdf";
import { parseBrochure } from "@/lib/brochure/parse";
import { assemble, diffFacts } from "@/lib/brochure/assemble";

async function read(name: string) {
  const pdf = await getDocumentProxy(new Uint8Array(readFileSync(`tests/fixtures/${name}.pdf`)));
  const { text } = await extractText(pdf, { mergePages: false });
  return assemble(parseBrochure(text));
}

describe("rule-based brochure reader (no language model)", () => {
  it("reads a sectioned brochure with a table and a bullet list", async () => {
    const a = await read("lakeview");
    expect(a.facts.developer).toBe("Sample Developers Pvt Ltd");
    expect(a.facts.location).toMatch(/Mulund West/);
    expect(a.facts.amenities).toMatch(/Clubhouse.*Swimming pool.*Landscaped garden/);
    expect(a.facts.configurations).toBe("2 BHK 650 sq ft; 3 BHK 920 sq ft"); // price stripped from the table rows
    expect(a.facts.siteVisitAddress).toMatch(/LBS Road/);
    expect(a.conflicts).toEqual([]);
  });

  it("never lets Riya say money, dates, offers, RERA or payment terms", async () => {
    const a = await read("lakeview");
    expect(Object.keys(a.held).sort()).toEqual(["offers", "paymentPlans", "possession", "pricing", "reraNumber"]);
    expect(JSON.stringify(a.facts)).not.toMatch(/\bCr\b|crore|₹|\bRs\b|RERA|P5180|December 2028|modular|10%/i);
  });

  it("drops phone numbers and web links", async () => {
    const a = await read("lakeview");
    expect(JSON.stringify(a)).not.toMatch(/98200|sampledevelopers/);
  });

  it("keeps a label it has never seen (dynamic, not a fixed form)", async () => {
    const a = await read("conflicts");
    expect(a.facts.Parking).toBe("2 covered spots per villa");
  });

  it("says nothing about facts the brochure contradicts, and reports them", async () => {
    const a = await read("conflicts");
    expect(a.facts.possession).toBeUndefined();
    expect(a.held.possession).toBeUndefined();
    expect(a.conflicts.map((c) => c.label).sort()).toEqual(["Possession date", "Size of 3 BHK villa"]);
    expect(a.facts.configurations).toBeUndefined();
  });

  it("lists what the brochure never mentions", async () => {
    expect((await read("skyline")).missing).toEqual(["Developer"]);
    expect((await read("conflicts")).missing).toContain("Site visit address");
  });

  it("handles a two-column layout and wrapped lines", async () => {
    const a = await read("skyline");
    expect(a.facts.amenities).toMatch(/co-working lounge/);
    expect(a.facts.location).toMatch(/Baner, Pune/);
    expect(a.facts.connectivity).toMatch(/Mumbai-Bangalore highway/);
  });

  it("describes what changed between versions", () => {
    expect(diffFacts({ a: "1", b: "2", c: "3" }, { a: "1", b: "9", d: "4" })).toEqual({ added: ["d"], removed: ["c"], changed: ["b"] });
  });
});
