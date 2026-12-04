import { describe, expect, it } from "vitest";
import { parseMinuteRate, estimateMinuteCharges, rateAt } from "@/lib/minute-pricing";
const rates=[{paise:400,effectiveAt:"2026-12-04T10:00:00Z"},{paise:600,effectiveAt:"2026-12-01T10:00:00Z"}];
const call=(started_at:string,duration_seconds=60,provider="exotel",duration_source="carrier_cdr")=>({started_at,duration_seconds,connected:true,provider,outcome:{duration_source}});
describe("client minute rates",()=>{
 it("accepts decimal discounts and rejects invalid rates",()=>{expect(parseMinuteRate("4.50")).toBe(450);expect(parseMinuteRate("0")).toBe(0);expect(parseMinuteRate("-1")).toBeNull();expect(parseMinuteRate("4.999")).toBeNull();expect(parseMinuteRate("")).toBeNull();});
 it("does not reprice earlier calls",()=>{expect(rateAt(rates,"2026-12-02T10:00:00Z")?.paise).toBe(600);expect(estimateMinuteCharges([call("2026-12-02T10:00:00Z"),call("2026-12-05T10:00:00Z",90)],rates).chargePaise).toBe(1200);});
 it("excludes practice, short and unverified calls; flags missing rate",()=>{const r=estimateMinuteCharges([call("2026-12-05T10:00:00Z",60,"browser_test"),call("2026-12-05T10:00:00Z",60,"exotel","worker_clock"),call("2026-12-05T10:00:00Z",14),call("2026-11-30T10:00:00Z")],rates);expect(r.chargePaise).toBe(0);expect(r.unratedSeconds).toBe(60);});
});
