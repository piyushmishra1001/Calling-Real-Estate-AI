/** Real open times for visits and meetings, worked out from the team's hours and the visits already booked. Pure, so it is unit tested. */

export const SLOT_MIN = 30;        // start times are offered every 30 minutes
export const VISIT_MIN = 60;       // a visit keeps the team busy for this long
export const LEAD_MIN = 90;        // never offer a time closer than this
export const HORIZON_DAYS = 4;     // today plus the next three days
const IST_MIN = 330;

export type Window = [string, string];                 // first and last possible start, "HH:MM"
export type OpenWindows = Record<string, Window[]>;    // "YYYY-MM-DD" (IST) -> windows

const pad = (n: number) => String(n).padStart(2, "0");
const hm = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

/** IST calendar day and minutes-of-day of an instant. */
function ist(ms: number): { day: string; min: number; dayStartMs: number } {
  const shifted = ms + IST_MIN * 60000;
  const d = new Date(shifted);
  const day = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const min = d.getUTCHours() * 60 + d.getUTCMinutes();
  return { day, min, dayStartMs: ms - (min * 60000 + d.getUTCSeconds() * 1000 + d.getUTCMilliseconds()) };
}

/**
 * @param busy ISO times of visits already requested or confirmed for this team
 * @param hoursStart / hoursEnd team hours in IST, whole hours (9 and 21 mean 9 AM to 9 PM)
 * Returns only days that still have an open time.
 */
export function openWindows(nowMs: number, busy: string[], hoursStart: number, hoursEnd: number): OpenWindows {
  const busyMs = busy.map((b) => Date.parse(b)).filter((n) => Number.isFinite(n));
  const today = ist(nowMs);
  const out: OpenWindows = {};
  for (let i = 0; i < HORIZON_DAYS; i++) {
    const dayStartMs = today.dayStartMs + i * 86400000;
    const day = ist(dayStartMs + 3600000).day;
    const free: number[] = [];
    for (let m = hoursStart * 60; m + SLOT_MIN <= hoursEnd * 60; m += SLOT_MIN) {
      const startMs = dayStartMs + m * 60000;
      if (startMs < nowMs + LEAD_MIN * 60000) continue;
      const clash = busyMs.some((b) => b > startMs - VISIT_MIN * 60000 && b < startMs + VISIT_MIN * 60000);
      if (!clash) free.push(m);
    }
    if (!free.length) continue;
    const wins: Window[] = [];
    let from = free[0], prev = free[0];
    for (const m of free.slice(1)) {
      if (m - prev !== SLOT_MIN) { wins.push([hm(from), hm(prev)]); from = m; }
      prev = m;
    }
    wins.push([hm(from), hm(prev)]);
    out[day] = wins;
  }
  return out;
}

/** True when a requested start is still open (used to flag a clash when two customers pick the same time). */
export function isOpen(nowMs: number, busy: string[], hoursStart: number, hoursEnd: number, whenIso: string): boolean {
  const t = Date.parse(whenIso);
  if (!Number.isFinite(t)) return false;
  const { day, min } = ist(t);
  const wins = openWindows(nowMs, busy, hoursStart, hoursEnd)[day] ?? [];
  const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  return min % SLOT_MIN === 0 && wins.some(([a, b]) => min >= toMin(a) && min <= toMin(b) && (min - toMin(a)) % SLOT_MIN === 0);
}
