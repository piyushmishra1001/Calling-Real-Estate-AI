import { describe, expect, it } from "vitest";
import { csvEscape, daily, dateWindow, groupBy, kpis, parseFilters, toRow, type AnalyticsCall } from "@/lib/call-analytics";

const call = (o: Partial<AnalyticsCall> & { outcome?: Record<string, unknown> }): AnalyticsCall => ({
  id: "1", org_id: "o", project_id: "p", campaign_id: null, provider: "vobiz", status: "completed", connected: true,
  started_at: "2026-12-18T18:30:00Z", duration_seconds: 60, outcome: { outcome: "interested", usage: { ai_cost_inr: 3 }, vobiz_cdr: { total_cost: 1 } }, ...o,
});

describe("call analytics", () => {
  it("counts answer rate, conversations and conversion", () => {
    const rows = [call({}), call({ id: "2", outcome: { outcome: "callback_requested", usage: { ai_cost_inr: 3 } } }), call({ id: "3", connected: false, status: "busy", duration_seconds: 0, outcome: {} }), call({ id: "4", outcome: { outcome: "not_interested", usage: { ai_cost_inr: 1 } } })].map((c) => toRow(c, true));
    const k = kpis(rows, true);
    expect(k.dials).toBe(4); expect(k.answered).toBe(3); expect(k.conversations).toBe(3);
    expect(k.conversion).toBeCloseTo(2 / 3); expect(k.answerRate).toBeCloseTo(0.75);
  });
  it("never reports cost without permission", () => {
    const k = kpis([toRow(call({}), false)], false);
    expect(k.spend).toBeNull(); expect(k.perConversation).toBeNull();
  });
  it("groups by project and fills empty days", () => {
    const rows = [toRow(call({}), false), toRow(call({ id: "2", project_id: "q" }), false)];
    expect(groupBy(rows, (r) => r.projectId ?? "none", false).map((g) => g.key).sort()).toEqual(["p", "q"]);
    expect(daily(rows, "2026-12-17T00:00:00+05:30", Date.parse("2026-12-19T06:00:00+05:30")).map((d) => d.day)).toEqual(["2026-12-17", "2026-12-18", "2026-12-19"]);
  });
  it("uses Indian calendar days and a safe default filter", () => {
    expect(parseFilters({ range: "bogus" }).range).toBe("7d");
    const w = dateWindow(parseFilters({ range: "yesterday" }), Date.parse("2026-12-19T06:00:00+05:30"));
    expect(w.from).toBe(new Date("2026-12-18T00:00:00+05:30").toISOString());
  });
  it("makes CSV cells safe from spreadsheet formulas", () => {
    expect(csvEscape('=HYPERLINK("x")')).toMatch(/^"'=/); expect(csvEscape("a,b")).toBe('"a,b"'); expect(csvEscape(5)).toBe("5");
  });
});

describe("test calls", () => {
  it("treats calls outside a calling round as test calls", () => {
    expect(toRow(call({ campaign_id: null }), false).isTest).toBe(true);
    expect(toRow(call({ campaign_id: "c1" }), false).isTest).toBe(false);
    expect(toRow(call({ campaign_id: "c1", provider: "browser_test" }), false).isTest).toBe(true);
  });
});
