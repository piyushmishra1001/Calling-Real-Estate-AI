import { describe, expect, it } from "vitest";
import { hasKnowledgeValue, propertyCategory, resolveCallIndustry } from "@/lib/product-industries";

describe("project-specific calling industry", () => {
  it("accepts legacy real estate even without the three old mandatory fields", () => {
    expect(resolveCallIndustry("Residential", { location: "Mumbai", pricing: "Approved price", amenities: "Gym" }, [])).toEqual({ ok: true, industry: "real_estate" });
    expect(resolveCallIndustry(null, { configurations: ["2 BHK"] }, [])).toEqual({ ok: true, industry: "real_estate" });
    expect(resolveCallIndustry("Residential apartment", { amenities: ["Gym"] }, [])).toEqual({ ok: true, industry: "real_estate" });
  });
  it("allows an explicitly confirmed property with approved FAQs but not empty knowledge", () => {
    expect(resolveCallIndustry("industry:real_estate", {}, [{ q: "Where?", a: "Mumbai" }])).toEqual({ ok: true, industry: "real_estate" });
    expect(resolveCallIndustry("industry:real_estate", { location: "unknown" }, [])).toMatchObject({ ok: false });
  });
  it("keeps two different products independent", () => {
    expect(resolveCallIndustry(null, { possession: "2027" }, [])).toEqual({ ok: true, industry: "real_estate" });
    expect(resolveCallIndustry("industry:other", { product_information: "Sales outsourcing" }, [])).toEqual({ ok: true, industry: "other" });
  });
  it("refuses conflicting and ambiguous knowledge", () => {
    expect(resolveCallIndustry("industry:real_estate", { product_information: "Sales outsourcing" }, [])).toMatchObject({ ok: false });
    expect(resolveCallIndustry(null, { location: "Mumbai" }, [])).toMatchObject({ ok: false });
    expect(resolveCallIndustry("industry:other", { possession: "2027" }, [])).toMatchObject({ ok: false });
    expect(resolveCallIndustry("industry:unknown", { product_information: "Services" }, [])).toMatchObject({ ok: false });
  });
  it("recognizes placeholders and writes a nonempty property classification", () => {
    for (const v of ["", "null", "[]", "[\"unknown\"]", "not specified", null, {}]) expect(hasKnowledgeValue(v)).toBe(false);
    expect(hasKnowledgeValue(["2 BHK"])).toBe(true);
    expect(propertyCategory("")).toBe("industry:real_estate");
    expect(propertyCategory("Residential")).toBe("Residential");
  });
});
