import { createHmac, timingSafeEqual } from "node:crypto";

export type PlaceCallInput = { to: string; callerId: string; callId: string; statusUrl: string; streamToken: string; maxSeconds: number };
export type PlaceCallResult = { ok: true; providerCallId: string } | { ok: false; error: string };
export type CallResult = "answered" | "rejected" | "no_answer" | "busy" | "failed";

export interface TelephonyProvider {
  readonly name: "exotel";
  placeCall(i: PlaceCallInput): Promise<PlaceCallResult>;
}

export type ExotelCreds = { accountSid: string; apiKey: string; apiToken: string; subdomain?: string; flowUrl: string };

/**
 * Exotel outbound call: Exotel dials the customer, then runs the voice flow at flowUrl (an app whose Voicebot applet streams audio to our worker).
 * UNVERIFIED against a live Exotel account: the request shape follows Exotel's public "connect call" API, and the way the per-call token
 * reaches the worker must be confirmed with the first real test call.
 */
export class ExotelProvider implements TelephonyProvider {
  readonly name = "exotel" as const;
  constructor(private creds: ExotelCreds, private fetchImpl: typeof fetch = fetch) {}

  async placeCall(i: PlaceCallInput): Promise<PlaceCallResult> {
    const host = this.creds.subdomain || "api.exotel.com";
    const url = `https://${host}/v1/Accounts/${encodeURIComponent(this.creds.accountSid)}/Calls/connect.json`;
    const flow = new URL(this.creds.flowUrl);
    flow.searchParams.set("token", i.streamToken);
    const body = new URLSearchParams({
      From: i.to, CallerId: i.callerId, Url: flow.toString(), CallType: "trans", TimeLimit: String(i.maxSeconds),
      StatusCallback: i.statusUrl, "StatusCallbackEvents[0]": "terminal", CustomField: i.callId,
    });
    try {
      const res = await this.fetchImpl(url, {
        method: "POST", body, signal: AbortSignal.timeout(15_000),
        headers: { authorization: `Basic ${Buffer.from(`${this.creds.apiKey}:${this.creds.apiToken}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" },
      });
      const text = await res.text();
      if (!res.ok) return { ok: false, error: `Exotel refused the call (${res.status}).` };
      const sid = (JSON.parse(text) as { Call?: { Sid?: string } }).Call?.Sid;
      return sid ? { ok: true, providerCallId: sid } : { ok: false, error: "Exotel did not return a call id." };
    } catch {
      return { ok: false, error: "Could not reach Exotel." };
    }
  }
}

/** Turns the carrier's final status report into one of our five results. Duration only counts when the call really connected. */
export function parseExotelStatus(p: Record<string, string>): { result: CallResult; durationSeconds: number } {
  const status = (p.Status ?? p.CallStatus ?? "").toLowerCase().replace(/[_\s]/g, "-");
  const dur = Math.max(0, Math.floor(Number(p.ConversationDuration ?? p.Duration ?? 0)) || 0);
  if (status === "completed") return dur > 0 ? { result: "answered", durationSeconds: dur } : { result: "no_answer", durationSeconds: 0 };
  if (status === "busy") return { result: "busy", durationSeconds: 0 };
  if (status === "no-answer" || status === "noanswer") return { result: "no_answer", durationSeconds: 0 };
  if (status === "rejected" || status === "canceled" || status === "cancelled") return { result: "rejected", durationSeconds: 0 };
  return { result: "failed", durationSeconds: 0 };
}

/** The carrier cannot sign requests, so each call gets its own secret link: HMAC(call id). */
export const statusKey = (secret: string, callId: string) => createHmac("sha256", secret).update(`status:${callId}`).digest("hex").slice(0, 32);
export function statusKeyValid(secret: string, callId: string, k: string): boolean {
  const a = Buffer.from(statusKey(secret, callId));
  const b = Buffer.from(k);
  return a.length === b.length && timingSafeEqual(a, b);
}
