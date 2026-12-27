/**
 * Lead scoring: transparent and rule-based. No model is involved, so every point can be explained to the
 * person looking at the lead. The weights are launch hypotheses (like the plan prices); tune them against
 * real conversion data once a partner has some.
 *
 * Score = intent (30) + timeline (20) + budget (15) + engagement (15) + recency (20) = 100.
 * Leads that must not be contacted (wrong number, do not contact) are excluded, not scored low.
 */

import { profileFor } from "../industry-profiles";
import type { Industry } from "../product-industries";

export type ScoreInput = {
  /** The lead's industry. Missing means real estate, which is how every earlier caller behaves. */
  industry?: Industry;
  /** The industry's other fields (days overdue for collections, and so on). */
  details?: Record<string, unknown> | null;
  status: string;
  budget: number | null;
  purchase_timeline: string | null;
  source: string | null;
  created_at: string;
  last_interaction_at: string | null;
  next_follow_up_at: string | null;
  /** Number of logged interactions (calls, notes, status changes) in the last 30 days. */
  recent_activity_count: number;
  /** Strongest site-visit state for this lead, if any. */
  visit_status: string | null;
  /** Lowest starting price of the lead's product, when known. A budget far below it cannot be a hot lead. */
  price_floor?: number | null;
};

export type Band = "hot" | "warm" | "cold" | "low" | "excluded";

export type Reason = { label: string; points: number; max: number };

export type ScoreResult = {
  score: number;
  band: Band;
  reasons: Reason[];
  nextAction: string | null;
};

const DAY = 86_400_000;

/** Months until the buyer plans to purchase, from free text. Null when it cannot be read. */
export function parseTimelineMonths(text: string | null): number | null {
  if (!text) return null;
  const t = text.toLowerCase().trim();
  if (!t) return null;
  if (/\b(immediate|immediately|asap|right now|now|urgent|this week|ready to buy)\b/.test(t)) return 0;
  if (/\bthis month\b/.test(t)) return 1;
  if (/\bnext month\b/.test(t)) return 2;
  if (/\b(just (looking|exploring|browsing)|not sure|no plan|exploring|someday|later|future)\b/.test(t)) return null;

  let best: number | null = null;
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(day|week|wk|month|mo|year|yr)s?/g)) {
    const n = Number(m[1]);
    const unit = m[2];
    const months = unit.startsWith("d") ? n / 30 : unit.startsWith("w") ? n / 4.345 : unit.startsWith("m") ? n : n * 12;
    // For ranges like "3-6 months" take the later end, which is the safer reading.
    if (best === null || months > best) best = months;
  }
  return best;
}

const INTENT: Record<string, number> = {
  visit_attended: 30,
  visit_confirmed: 30,
  visit_requested: 28,
  interested: 24,
  callback_requested: 18,
  connected: 12,
  calling: 6,
  queued: 5,
  new: 5,
  not_interested: 0,
};

function timelinePoints(months: number | null): { points: number; label: string } {
  if (months === null) return { points: 3, label: "Timeline not known" };
  if (months <= 1) return { points: 20, label: "Buying within a month" };
  if (months <= 3) return { points: 16, label: "Buying within 3 months" };
  if (months <= 6) return { points: 11, label: "Buying within 6 months" };
  if (months <= 12) return { points: 6, label: "Buying within a year" };
  return { points: 2, label: "Buying after a year" };
}

/** Collections: who to chase first. Paid accounts are done; the rest rank by promise, days overdue, amount and recency. */
function scoreCollections(l: ScoreInput, now: Date): ScoreResult {
  if (l.status === "converted") return { score: 0, band: "excluded", reasons: [{ label: "Paid", points: 0, max: 0 }], nextAction: null };
  const dpd = Number(l.details?.dpd ?? NaN);
  const reasons: Reason[] = [];
  const promised = l.status === "interested";
  const st: Record<string, number> = { interested: 20, callback_requested: 22, connected: 18, not_interested: 25, calling: 10, queued: 12, new: 15 };
  reasons.push({ label: promised ? "Promised to pay" : l.status === "not_interested" ? "Refused or disputed" : `Status: ${l.status.replace(/_/g, " ")}`, points: st[l.status] ?? 12, max: 25 });
  const age = Number.isFinite(dpd) ? (dpd > 90 ? 30 : dpd > 60 ? 26 : dpd > 30 ? 20 : dpd > 7 ? 14 : 8) : 8;
  reasons.push({ label: Number.isFinite(dpd) ? `${dpd} days overdue` : "Days overdue not known", points: age, max: 30 });
  const amt = l.budget && l.budget > 0 ? (l.budget >= 50_000 ? 20 : l.budget >= 10_000 ? 15 : l.budget >= 2_000 ? 10 : 6) : 0;
  reasons.push({ label: l.budget ? "Amount due on file" : "Amount due not on file", points: amt, max: 20 });
  const days = l.last_interaction_at ? (now.getTime() - new Date(l.last_interaction_at).getTime()) / DAY : null;
  const rec = days === null ? 20 : days > 7 ? 20 : days > 3 ? 12 : days > 1 ? 6 : 2;
  reasons.push({ label: days === null ? "Not yet contacted" : days > 3 ? "Not reached for several days" : "Reached recently", points: rec, max: 25 });
  const score = Math.max(0, Math.min(100, reasons.reduce((n, r) => n + r.points, 0)));
  const band: Band = score >= 70 ? "hot" : score >= 50 ? "warm" : score >= 30 ? "cold" : "low";
  let nextAction: string | null = null;
  if (promised && l.purchase_timeline) nextAction = `Check the payment promised for ${l.purchase_timeline}`;
  else if (l.next_follow_up_at && new Date(l.next_follow_up_at).getTime() < now.getTime()) nextAction = "Follow-up is due: contact today";
  else if (l.status === "new" && days === null) nextAction = "Make first contact";
  else if (promised) nextAction = "Get an exact date for the payment";
  else if (l.status === "callback_requested") nextAction = "Call back at the time they asked for";
  else if (days !== null && days > 7) nextAction = "Chase: not reached for over a week";
  return { score, band, reasons, nextAction };
}

export function scoreLead(l: ScoreInput, now: Date = new Date()): ScoreResult {
  if (l.status === "wrong_number" || l.status === "do_not_contact") {
    return { score: 0, band: "excluded", reasons: [], nextAction: null };
  }
  const profile = profileFor(l.industry ?? "real_estate");
  if (profile.score.mode === "collections") return scoreCollections(l, now);
  const W = profile.score.weights;
  const k = (pts: number, max: number, w: number) => ({ points: Math.round((pts / max) * w), max: w });
  const apptName = profile.appointment?.name.toLowerCase() ?? null;
  const verb = profile.score.timelineVerb;
  const floor = profile.score.valueFloor;

  const reasons: Reason[] = [];

  const intent = k(l.status === "converted" ? 30 : (INTENT[l.status] ?? 5), 30, W.intent);
  reasons.push({ label: `Status: ${l.status.replace(/_/g, " ")}`, ...intent });

  const tl = timelinePoints(parseTimelineMonths(l.purchase_timeline));
  reasons.push({ label: tl.label.replace(/^Buying/, verb), ...k(tl.points, 20, W.timeline) });

  const valueWord = profile.score.valueLabel;
  const stated = !!l.budget && l.budget > 0 && !(floor && l.budget < floor);
  let budgetPts = stated ? 15 : 0;
  let budgetLabel = stated ? `${valueWord} stated` : `${valueWord} not captured`;
  let budgetMismatch = false;
  if (budgetPts && profile.score.valueVsPrice !== false && l.price_floor && l.price_floor > 0) {
    const ratio = Number(l.budget) / l.price_floor;
    if (ratio >= 0.9) { budgetLabel = "Budget fits the product price"; }
    else if (ratio >= 0.7) { budgetPts = 8; budgetLabel = "Budget slightly below the product price"; }
    else { budgetPts = 2; budgetLabel = "Budget well below the product price"; budgetMismatch = true; }
  }
  reasons.push({ label: budgetLabel, ...k(budgetPts, 15, W.value) });

  let engagement = 0;
  let engagementLabel = "No engagement yet";
  if (l.visit_status && ["requested", "pending_confirmation", "confirmed", "attended"].includes(l.visit_status)) {
    engagement = 15;
    engagementLabel = apptName ? `${apptName[0].toUpperCase()}${apptName.slice(1)} in progress` : "In progress";
  } else if (l.recent_activity_count >= 3) {
    engagement = 10;
    engagementLabel = "Active conversation (3+ interactions in 30 days)";
  } else if (l.recent_activity_count >= 1) {
    engagement = 6;
    engagementLabel = "Some engagement in the last 30 days";
  }
  reasons.push({ label: engagementLabel, ...k(engagement, 15, W.engagement) });

  const lastTouch = l.last_interaction_at ? new Date(l.last_interaction_at) : null;
  const daysSinceTouch = lastTouch ? (now.getTime() - lastTouch.getTime()) / DAY : null;
  const daysSinceCreated = (now.getTime() - new Date(l.created_at).getTime()) / DAY;
  let recency = 0;
  let recencyLabel = "Not contacted in over a month";
  if (daysSinceTouch === null) {
    // Never contacted: a fresh lead is worth acting on today, an old untouched one has gone cold.
    if (daysSinceCreated <= 2) { recency = 14; recencyLabel = "New lead, not yet contacted"; }
    else if (daysSinceCreated <= 7) { recency = 8; recencyLabel = "Not contacted yet (under a week old)"; }
    else { recency = 0; recencyLabel = "Never contacted and over a week old"; }
  } else if (daysSinceTouch <= 2) { recency = 20; recencyLabel = "Contacted in the last 2 days"; }
  else if (daysSinceTouch <= 7) { recency = 14; recencyLabel = "Contacted in the last week"; }
  else if (daysSinceTouch <= 14) { recency = 8; recencyLabel = "Contacted in the last 2 weeks"; }
  else if (daysSinceTouch <= 30) { recency = 3; recencyLabel = "Last contacted 2–4 weeks ago"; }
  reasons.push({ label: recencyLabel, ...k(recency, 20, W.recency) });

  let score = reasons.reduce((n, r) => n + r.points, 0);
  // A lead that said no is never "hot", whatever else is true of it.
  if (l.status === "not_interested") score = Math.min(score, 15);
  // A won lead (enrolled, policy bought, hired) needs no more chasing.
  if (l.status === "converted") score = Math.min(score, 15);
  // Interest without the money for it is warm at best, however keen the lead is.
  if (budgetMismatch) score = Math.min(score, 69);
  // A customer who has agreed a time to visit is hot, as long as the budget is not far below the price.
  else if (l.visit_status && ["requested", "pending_confirmation", "confirmed", "attended"].includes(l.visit_status) && l.status !== "not_interested") score = Math.max(score, 70);
  score = Math.max(0, Math.min(100, Math.round(score)));

  const band: Band = score >= 70 ? "hot" : score >= 45 ? "warm" : score >= 20 ? "cold" : "low";

  const action = budgetMismatch && band !== "low" && l.status !== "visit_attended"
    ? "Budget is below the product price: discuss options or a lower-priced product"
    : nextAction(l, band, daysSinceTouch, now);
  return { score, band, reasons, nextAction: action };
}

const profile0 = (l: ScoreInput) => profileFor(l.industry ?? "real_estate");

function nextAction(l: ScoreInput, band: Band, daysSinceTouch: number | null, now: Date): string | null {
  const ap = profileFor(l.industry ?? "real_estate").appointment;
  const apName = ap ? ap.name.toLowerCase() : null;
  if (l.status === "not_interested" || l.status === "visit_attended" || l.status === "converted") return null;
  if (l.next_follow_up_at && new Date(l.next_follow_up_at).getTime() < now.getTime()) {
    const days = Math.max(1, Math.floor((now.getTime() - new Date(l.next_follow_up_at).getTime()) / DAY));
    return days <= 1 ? "Follow-up is due: contact today" : `Follow-up overdue by ${days} days`;
  }
  if (l.visit_status === "requested" || l.visit_status === "pending_confirmation") return apName ? `Confirm the ${apName.replace(" ", "-")} slot` : null;
  if (l.visit_status === "confirmed") return apName ? `Send a ${apName} reminder` : null;
  if (l.status === "new" && daysSinceTouch === null) return "Make first contact";
  if (!l.budget || !l.purchase_timeline) {
    if (band === "hot" || band === "warm") return `Capture ${profile0(l).score.valueLabel.toLowerCase()} and timing`;
  }
  if ((band === "hot" || band === "warm") && !l.visit_status && apName) return `Offer a ${apName}`;
  if (!l.next_follow_up_at && ["interested", "callback_requested", "connected"].includes(l.status)) return "Schedule a follow-up";
  if (daysSinceTouch !== null && daysSinceTouch > 14) return "Re-engage: no contact in 2+ weeks";
  return null;
}

const VISIT_RANK: Record<string, number> = { attended: 4, confirmed: 3, pending_confirmation: 2, requested: 1 };

/** The furthest-along site-visit state among a lead's visits; cancelled, rescheduled and no-show visits are ignored. */
export function strongestVisitStatus(statuses: string[]): string | null {
  let best: string | null = null;
  for (const st of statuses) {
    if (!(st in VISIT_RANK)) continue;
    if (best === null || VISIT_RANK[st] > VISIT_RANK[best]) best = st;
  }
  return best;
}

export const BAND_LABEL: Record<Band, string> = { hot: "Hot", warm: "Warm", cold: "Cold", low: "Low", excluded: "Excluded" };
export const BAND_TONE: Record<Band, "green" | "amber" | "blue" | "slate" | "red"> = {
  hot: "green", warm: "amber", cold: "blue", low: "slate", excluded: "red",
};
