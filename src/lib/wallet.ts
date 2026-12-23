/** Wallet money is whole paise. These helpers keep rupee text and paise in step without float drift. */
export function rupeesToPaise(text: string): number | null {
  const t = text.trim().replace(/[,₹\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [r, p = ""] = t.split(".");
  return Number(r) * 100 + Number((p + "00").slice(0, 2));
}

export const paiseToInr = (paise: number | string | null | undefined, digits = 2) =>
  paise == null ? "—" : `₹${(Number(paise) / 100).toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

export const MAX_TOPUP_PAISE = 10_000_000_00; // ₹1 crore in one entry: anything above is almost certainly a typo

export const GATE_MESSAGES: Record<string, string> = {
  insufficient_balance: "Your calling balance is too low to place another call. Please recharge.",
  kill_switch: "Calling is paused platform-wide right now.",
  no_rate: "No per-minute rate is set on this account yet, so calling is switched off. Ask your account manager to set it.",
  organisation_not_active: "This organisation is not active.",
  no_ai_entitlement: "AI calling has not been enabled for this organisation yet.",
  monthly_limit_reached: "The monthly minute limit has been reached.",
  daily_limit_reached: "The daily call limit has been reached.",
};

/** Minutes of calling a balance buys at a price, rounded down. */
export const minutesLeft = (balancePaise: number, pricePaise: number) => (pricePaise > 0 ? Math.max(0, Math.floor(balancePaise / pricePaise)) : null);

/** "₹5" for a whole-rupee rate, "₹4.50" otherwise: the per-minute price as a person would say it. */
export const rateInr = (paise: number) => paiseToInr(paise, paise % 100 === 0 ? 0 : 2);
