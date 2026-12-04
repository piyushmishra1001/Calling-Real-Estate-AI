import { isBillable, type UsageCall } from "./usage";
export const RATE_ACTION = "billing.minute_rate_set";
export type RateVersion = { paise: number; effectiveAt: string };
export function parseMinuteRate(value: string): number | null {
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(value.trim())) return null;
  const [whole, fraction = ""] = value.trim().split(".");
  const paise = Number(whole)*100 + Number(fraction.padEnd(2,"0"));
  return Number.isSafeInteger(paise) && paise >= 0 && paise <= 1000000 ? paise : null;
}
export function rateAt(versions: RateVersion[], timestamp: string): RateVersion | null {
  const at=Date.parse(timestamp);
  if (!Number.isFinite(at)) return null;
  return versions.reduce<RateVersion|null>((best,v)=>Date.parse(v.effectiveAt)<=at && (!best || Date.parse(v.effectiveAt)>Date.parse(best.effectiveAt))?v:best,null);
}
export function estimateMinuteCharges(calls: (UsageCall & { started_at: string })[], versions: RateVersion[]) {
  let ratedSeconds=0, unratedSeconds=0, paiseSeconds=0;
  for (const call of calls) {
    if(call.provider==="browser_test" || call.outcome?.duration_source!=="carrier_cdr" || !isBillable(call)) continue;
    const rate=rateAt(versions,call.started_at);
    if (!rate) {unratedSeconds+=call.duration_seconds;continue;}
    ratedSeconds+=call.duration_seconds;
    paiseSeconds+=call.duration_seconds*rate.paise;
  }
  return {ratedSeconds,unratedSeconds,chargePaise:Math.round(paiseSeconds/60)};
}
