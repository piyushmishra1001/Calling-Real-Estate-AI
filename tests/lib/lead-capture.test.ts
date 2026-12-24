import { describe, expect, it } from "vitest";
import { leadFieldsFromQualification } from "@/lib/voice/worker-events";
import { priceFloorFromText } from "@/lib/insights/price";
import { scoreLead, type ScoreInput } from "@/lib/insights/score";

const now = new Date("2026-12-24T10:00:00Z");
const base: ScoreInput = {
  status: "visit_requested", budget: null, purchase_timeline: null, source: "live_test",
  created_at: "2026-12-23T08:00:00Z", last_interaction_at: "2026-12-24T08:00:00Z", next_follow_up_at: null,
  recent_activity_count: 2, visit_status: "requested",
};

describe("call answers saved on the lead", () => {
  it("saves configuration, budget and a real timeline", () => {
    expect(leadFieldsFromQualification({ configuration: "2 BHK, 3 BHK", budget_inr: 6000000, purchase_timeline: "within 3 months", property_type: "residential" }))
      .toEqual({ budget: 6000000, preferred_config: "2 BHK, 3 BHK", enquiry_type: "residential", purchase_timeline: "within 3 months" });
  });
  it("saves the upper end of a range and drops a budget written as the timeline", () => {
    const f = leadFieldsFromQualification({ budget_min_inr: 5000000, budget_max_inr: 7000000, purchase_timeline: "50 lakh to 70 lakh budget, timing not specified" });
    expect(f).toEqual({ budget: 7000000 });
  });
  it("saves nothing when nothing was said", () => {
    expect(leadFieldsFromQualification({})).toEqual({});
  });
});

describe("product price", () => {
  it("reads the lowest price from free text", () => {
    expect(priceFloorFromText("2 BHK 2.26 crore to 2.44 crore; 3 BHK ₹3.18 Cr - 4.13 Cr")).toBe(22_600_000);
    expect(priceFloorFromText("Starting at 85 lakh")).toBe(8_500_000);
    expect(priceFloorFromText("on request")).toBeNull();
  });
});

describe("hot only when the budget fits the product", () => {
  it("a visit request with a fitting budget is hot", () => {
    expect(scoreLead({ ...base, budget: 23_000_000, price_floor: 22_600_000 }, now).band).toBe("hot");
  });
  it("the same lead with a budget far below the price is warm, with a clear next step", () => {
    const r = scoreLead({ ...base, budget: 7_000_000, price_floor: 22_600_000 }, now);
    expect(r.band).toBe("warm");
    expect(r.nextAction).toMatch(/below the product price/);
  });
  it("a visit request with no budget yet is still hot", () => {
    expect(scoreLead({ ...base, price_floor: 22_600_000 }, now).band).toBe("hot");
  });
});
