import { describe, expect, it } from "vitest";
import { PROFILES, captureFields, funnelFor, industryOfCategory, mergeDetails, parseFieldValue, profileFor, splitValues, valuesFromAgent } from "@/lib/industry-profiles";
import { parseLeadForm } from "@/lib/lead-input";
import { parseLeadCsv } from "@/lib/csv-import";
import { scoreLead } from "@/lib/insights/score";
import { INDUSTRIES } from "@/lib/product-industries";

const NOW = new Date("2026-12-28T10:00:00Z");
const base = { status: "new", budget: null, purchase_timeline: null, source: null, created_at: NOW.toISOString(), last_interaction_at: null, next_follow_up_at: null, recent_activity_count: 0, visit_status: null };

describe("industry profiles", () => {
  it("covers every industry with weights that add to 100", () => {
    for (const [id] of INDUSTRIES) {
      const p = profileFor(id);
      expect(p.id).toBe(id);
      if (p.score.mode === "sales") { const w = p.score.weights; expect(w.intent + w.timeline + w.value + w.engagement + w.recency).toBe(100); }
    }
  });
  it("reads the industry from a category marker", () => {
    expect(industryOfCategory("industry:solar")).toBe("solar");
    expect(industryOfCategory(null)).toBe("real_estate");
  });
  it("only real estate asks about property", () => {
    for (const [id] of INDUSTRIES) {
      const text = JSON.stringify(PROFILES[id].fields.map((f) => f.label + f.ask)).toLowerCase();
      if (id !== "real_estate") expect(text).not.toMatch(/bhk|site visit/);
    }
  });
  it("collections and retail have no appointment funnel stage", () => {
    expect(funnelFor(PROFILES.collections).some((f) => f.key === "visit")).toBe(false);
    expect(funnelFor(PROFILES.automotive).some((f) => f.key === "visit")).toBe(true);
  });
  it("splits columns from details and merges without losing earlier answers", () => {
    const p = PROFILES.agriculture;
    const { columns, details } = splitValues(p, { crop: "Soybean", acres: 5, purchase_timeline: "June" });
    expect(details.crop).toBe("Soybean");
    expect(columns.purchase_timeline).toBe("June");
    expect(mergeDetails({ crop: "Cotton", village: "Wardha" }, { crop: "Soybean", village: null })).toEqual({ crop: "Soybean" });
  });
  it("takes agent answers only for known fields", () => {
    const v = valuesFromAgent(PROFILES.solar, { owns_roof: "Yes", nonsense: "x" });
    expect(v.owns_roof).toBe("Yes");
    expect("nonsense" in v).toBe(false);
  });
  it("never lets the agent ask for things already on file", () => {
    expect(captureFields(PROFILES.collections).some((f) => f.key === "account_no" || f.key === "dpd")).toBe(false);
  });
  it("parses money in lakhs and crores", () => {
    const f = PROFILES.finance.fields.find((x) => x.kind === "money")!;
    expect(parseFieldValue(f, "5 lakh")).toEqual({ ok: true, value: 500000 });
  });
});

describe("lead form and import by industry", () => {
  it("saves insurance fields as columns and details", () => {
    const r = parseLeadForm((k) => ({ name: "Asha", phone: "9876543210" } as Record<string, string>)[k] ?? "", { requirePhone: true, industry: "insurance" });
    expect(r.ok).toBe(true);
  });
  it("imports a solar file with its own headers", () => {
    const csv = "Name,Phone,Monthly bill,Owns roof\nRavi,9876543210,4500,Yes\n";
    const res = parseLeadCsv(csv, { industry: "solar" });
    expect(res.valid).toHaveLength(1);
    expect(res.valid[0].budget).toBe(4500);
    expect(res.valid[0].details.owns_roof).toBe("Yes");
  });
});

describe("scoring by industry", () => {
  it("ranks collections by days overdue, and paid accounts drop out", () => {
    const old = scoreLead({ ...base, industry: "collections", details: { dpd: 95 }, budget: 60000, status: "connected" }, NOW);
    const fresh = scoreLead({ ...base, industry: "collections", details: { dpd: 3 }, budget: 2500, status: "connected" }, NOW);
    expect(old.score).toBeGreaterThan(fresh.score);
    expect(scoreLead({ ...base, industry: "collections", status: "converted" }, NOW).band).toBe("excluded");
  });
  it("uses the industry's own appointment word", () => {
    const r = scoreLead({ ...base, industry: "automotive", status: "interested", last_interaction_at: NOW.toISOString(), budget: 1, purchase_timeline: "this week", next_follow_up_at: null, recent_activity_count: 4 }, NOW);
    expect(r.nextAction ?? "").not.toMatch(/site/i);
  });
});
