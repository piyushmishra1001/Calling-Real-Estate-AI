/** One place for the public site's identity. Change BRAND here and everywhere follows. */
export const BRAND = "CallWale AI";
export const SITE_URL = (process.env.NEXT_PUBLIC_CANONICAL_URL || "https://callwale.com").replace(/\/$/, "");
export const TAGLINE = "AI voice agent for sales teams";
export const DESCRIPTION = "Riya is an AI voice agent that calls your new enquiries in Hindi and English, answers from facts you have approved, and hands warm leads to your team with the full conversation attached.";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "";
export const UPDATED = "9 December 2026";
