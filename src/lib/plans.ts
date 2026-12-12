/**
 * Launch pricing HYPOTHESES from the product brief, not validated commercial prices. Daily call limits
 * are conservative placeholders for the Super Admin to adjust. Validate margin against measured voice costs before selling.
 */
export const PLAN_PRESETS: Record<string, { label: string; priceInr: number | null; minutes: number; seats: number; dailyCalls: number; payg?: boolean }> = {
  // AI calling only: no monthly fee. The prepaid wallet (price per minute) is what limits usage; the minute ceiling is a safety stop.
  calling: { label: "AI calling only", priceInr: null, minutes: 10000, seats: 3, dailyCalls: 500, payg: true },
  crm: { label: "CRM", priceInr: 6999, minutes: 0, seats: 5, dailyCalls: 0 },
  growth: { label: "Growth", priceInr: 14999, minutes: 3000, seats: 10, dailyCalls: 150 },
  scale: { label: "Scale", priceInr: 24999, minutes: 11000, seats: 20, dailyCalls: 500 },
  enterprise: { label: "Enterprise", priceInr: null, minutes: 0, seats: 50, dailyCalls: 0 },
};

/** Calling-only clients do not see CRM-only pages. */
export const CRM_ONLY_PATHS = ["/insights", "/clients", "/visits", "/approvals"];
export const planOptionLabel = (p: { label: string; priceInr: number | null; payg?: boolean }) => p.payg ? `${p.label} · pay as you go` : `${p.label}${p.priceInr ? ` · ₹${p.priceInr.toLocaleString("en-IN")}/mo` : ""}`;
