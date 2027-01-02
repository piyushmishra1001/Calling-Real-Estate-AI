import { describe, expect, it } from "vitest";
import { rowToLead, sheetCsvUrl } from "@/lib/sheet-parse";

describe("sheet sync", () => {
  it("turns an edit link into a csv export link", () => {
    expect(sheetCsvUrl("https://docs.google.com/spreadsheets/d/abc123/edit#gid=55")).toBe("https://docs.google.com/spreadsheets/d/abc123/export?format=csv&gid=55");
  });
  it("rejects other hosts and http", () => {
    expect(sheetCsvUrl("https://evil.example.com/spreadsheets/d/abc/edit")).toBeNull();
    expect(sheetCsvUrl("http://docs.google.com/spreadsheets/d/abc/edit")).toBeNull();
  });
  it("reads a Meta lead sheet row", () => {
    const l = rowToLead({ created_time: "x", full_name: "Asha Rao", phone_number: "p:+91 98765 43210", email: "a@b.in" }, "meta");
    expect(l).toMatchObject({ name: "Asha Rao", phone: "+919876543210", email: "a@b.in", source: "meta_lead_ad", consent: "granted" });
  });
  it("other sheets start with unknown consent", () => {
    expect(rowToLead({ Name: "Ravi", Mobile: "9876543210" }, "other")).toMatchObject({ name: "Ravi", phone: "9876543210", consent: "unknown" });
  });
});
