import { createHash } from "node:crypto";
import { normalizePhone } from "./phone";

export const PILOT_INTERESTS = [
  { value: "residential", label: "Real estate: apartments and homes" },
  { value: "commercial", label: "Real estate: offices and shops" },
  { value: "plots", label: "Real estate: plots and villas" },
  { value: "finance", label: "Loans, insurance or finance" },
  { value: "support", label: "Customer support" },
  { value: "education", label: "Education and admissions" },
  { value: "health", label: "Clinics and healthcare" },
  { value: "store", label: "Online store" },
  { value: "bpo", label: "I run a sales or BPO team" },
  { value: "other", label: "Something else" },
] as const;

export const CONSENT_TEXT = "We'll call or WhatsApp you about a pilot. Nothing else.";
export const MAX_PER_IP_PER_HOUR = 5;

export type PilotInput = { name: string; phone: string; interest: string | null };
export type PilotCheck = { ok: true; value: PilotInput } | { ok: false; error: string };

/** Validates the public form. The honeypot must be empty; a filled one is treated as a bot and silently accepted by the caller. */
export function validatePilotRequest(raw: { name?: unknown; phone?: unknown; interest?: unknown }): PilotCheck {
  const name = String(raw.name ?? "").replace(/\s+/g, " ").trim();
  if (name.length < 2) return { ok: false, error: "Please enter your name." };
  if (name.length > 80) return { ok: false, error: "That name is too long." };
  const phone = normalizePhone(String(raw.phone ?? ""));
  if (!phone) return { ok: false, error: "Please enter a 10-digit Indian mobile number." };
  const wanted = String(raw.interest ?? "");
  const interest = PILOT_INTERESTS.some((i) => i.value === wanted) ? wanted : null;
  return { ok: true, value: { name, phone, interest } };
}

/** One-way hash so repeated requests can be limited without storing an address. */
export function hashIp(ip: string, salt = process.env.IP_HASH_SALT ?? "vaani-pilot"): string {
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 32);
}
