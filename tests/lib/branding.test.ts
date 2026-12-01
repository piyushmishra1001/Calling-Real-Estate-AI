import { describe, expect, it } from "vitest";
import { readableOn, safeBrandColor, safeLogoUrl } from "@/lib/branding";

describe("branding", () => {
  it("accepts only six-digit hex colours", () => {
    expect(safeBrandColor("#0F5C45")).toBe("#0F5C45");
    expect(safeBrandColor("red")).toBeNull();
    expect(safeBrandColor("#fff")).toBeNull();
    expect(safeBrandColor("#0F5C45;background:url(x)")).toBeNull();
    expect(safeBrandColor(null)).toBeNull();
  });
  it("accepts only https logo URLs", () => {
    expect(safeLogoUrl("https://cdn.example.com/logo.png")).toContain("https://cdn.example.com/");
    expect(safeLogoUrl("http://example.com/logo.png")).toBeNull();
    expect(safeLogoUrl("javascript:alert(1)")).toBeNull();
    expect(safeLogoUrl("not a url")).toBeNull();
  });
  it("picks readable text colours", () => {
    expect(readableOn("#0F5C45")).toBe("#ffffff");
    expect(readableOn("#C6F432")).toBe("#0b0b0c");
    expect(readableOn("#ffffff")).toBe("#0b0b0c");
  });
});
