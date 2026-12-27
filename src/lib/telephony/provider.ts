import { createHmac, timingSafeEqual } from "node:crypto";

export type PlaceCallInput = { to: string; callerId: string; callId: string; statusUrl: string; streamToken: string; maxSeconds: number };
export type PlaceCallResult = { ok: true; providerCallId: string } | { ok: false; error: string };
export type CallResult = "answered" | "rejected" | "no_answer" | "busy" | "failed";

export interface TelephonyProvider {
  readonly name: "exotel" | "vobiz" | "plivo";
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

export type VobizCreds = { authId: string; authToken: string; workerUrl: string };
const digitsOnly = (n: string) => n.replace(/\D/g, "");

/**
 * Vobiz outbound call: POST /Account/{authId}/Call/ makes Vobiz dial the customer, then fetch answer_url from our worker, which replies
 * with an audio-stream document pointing at the worker's WebSocket. The per-call token rides in answer_url.
 * UNVERIFIED against a live Vobiz account: the request shape follows Vobiz's public "make a call" docs and the console's own test call
 * (numbers as digits with country code, e.g. 918064264631). The response field names and the hangup callback fields must be confirmed
 * with the first real test call. Credentials never leave the server: they are stored encrypted and used only here.
 */
export class VobizProvider implements TelephonyProvider {
  readonly name = "vobiz" as const;
  constructor(private creds: VobizCreds, private fetchImpl: typeof fetch = fetch) {}

  async placeCall(i: PlaceCallInput): Promise<PlaceCallResult> {
    let answer: URL;
    try { answer = new URL("/answer", this.creds.workerUrl); } catch { return { ok: false, error: "The worker address for this line is not a valid URL." }; }
    answer.searchParams.set("token", i.streamToken);
    const url = `https://api.vobiz.ai/api/v1/Account/${encodeURIComponent(this.creds.authId)}/Call/`;
    try {
      const res = await this.fetchImpl(url, {
        method: "POST", signal: AbortSignal.timeout(15_000),
        headers: { "X-Auth-ID": this.creds.authId, "X-Auth-Token": this.creds.authToken, "content-type": "application/json" },
        body: JSON.stringify({
          from: digitsOnly(i.callerId), to: digitsOnly(i.to),
          answer_url: answer.toString(), answer_method: "POST",
          hangup_url: i.statusUrl, hangup_method: "POST",
        }),
      });
      if (!res.ok) return { ok: false, error: `Vobiz refused the call (${res.status}).` };
      const j = (await res.json().catch(() => ({}))) as { request_uuid?: string; call_uuid?: string };
      const id = j.request_uuid ?? j.call_uuid;
      return id ? { ok: true, providerCallId: id } : { ok: false, error: "Vobiz did not return a call id." };
    } catch {
      return { ok: false, error: "Could not reach Vobiz." };
    }
  }
}

export type PlivoCreds = { authId: string; authToken: string; workerUrl: string };

/**
 * Plivo outbound call: POST /v1/Account/{authId}/Call/ (basic auth) makes Plivo dial the customer, then fetch answer_url from our worker,
 * which replies with the same <Stream> document Vobiz gets, pointing at the worker's /ws/plivo WebSocket (carrier=plivo in the answer URL).
 * Request shape follows Plivo's public "make a call" and audio-streaming docs. UNVERIFIED against a live Plivo account: confirm with the
 * first real test call. Numbers go as digits with the country code. time_limit makes Plivo itself end the call after maxSeconds.
 * Credentials never leave the server: stored encrypted, used only here.
 */
export class PlivoProvider implements TelephonyProvider {
  readonly name = "plivo" as const;
  constructor(private creds: PlivoCreds, private fetchImpl: typeof fetch = fetch) {}

  private auth() { return `Basic ${Buffer.from(`${this.creds.authId}:${this.creds.authToken}`).toString("base64")}`; }

  /** Starts recording a live call; Plivo posts the finished file's address to callbackUrl. */
  async startRecording(callUuid: string, callbackUrl: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await this.fetchImpl(`https://api.plivo.com/v1/Account/${encodeURIComponent(this.creds.authId)}/Call/${encodeURIComponent(callUuid)}/Record/`, {
        method: "POST", signal: AbortSignal.timeout(10_000),
        headers: { authorization: this.auth(), "content-type": "application/json" },
        body: JSON.stringify({ time_limit: 3600, file_format: "mp3", callback_url: callbackUrl, callback_method: "POST" }),
      });
      return res.ok ? { ok: true } : { ok: false, error: `Plivo refused the recording (${res.status}).` };
    } catch { return { ok: false, error: "Could not reach Plivo to start the recording." }; }
  }

  /** Fetches a finished recording through our server. Plivo's links open without a key; the key is sent only if they do not. */
  async fetchRecording(url: string, range?: string | null): Promise<Response | null> {
    let u: URL;
    try { u = new URL(url); } catch { return null; }
    if (u.protocol !== "https:" || !/(^|\.)plivo(cdn)?\.com$/.test(u.hostname)) return null;
    const h: Record<string, string> = range ? { range } : {};
    try {
      let r = await this.fetchImpl(u, { headers: h, signal: AbortSignal.timeout(20_000) });
      if (r.status === 401 || r.status === 403) r = await this.fetchImpl(u, { headers: { ...h, authorization: this.auth() }, signal: AbortSignal.timeout(20_000) });
      return r.ok || r.status === 206 ? r : null;
    } catch { return null; }
  }

  async placeCall(i: PlaceCallInput): Promise<PlaceCallResult> {
    let answer: URL;
    try { answer = new URL("/answer", this.creds.workerUrl); } catch { return { ok: false, error: "The worker address for this line is not a valid URL." }; }
    answer.searchParams.set("token", i.streamToken);
    answer.searchParams.set("carrier", "plivo");
    const url = `https://api.plivo.com/v1/Account/${encodeURIComponent(this.creds.authId)}/Call/`;
    try {
      const res = await this.fetchImpl(url, {
        method: "POST", signal: AbortSignal.timeout(15_000),
        headers: { authorization: `Basic ${Buffer.from(`${this.creds.authId}:${this.creds.authToken}`).toString("base64")}`, "content-type": "application/json" },
        body: JSON.stringify({
          from: digitsOnly(i.callerId), to: digitsOnly(i.to),
          answer_url: answer.toString(), answer_method: "POST",
          hangup_url: i.statusUrl, hangup_method: "POST",
          time_limit: i.maxSeconds, ring_timeout: 40,
        }),
      });
      if (!res.ok) {
        // Plivo says why in the body ("number not verified", "invalid caller id" ...). Keep that text, never any credential.
        const b = (await res.json().catch(() => ({}))) as { error?: unknown; message?: unknown };
        const why = String(b.error ?? b.message ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
        return { ok: false, error: `Plivo refused the call (${res.status})${why ? `: ${why}` : ""}.` };
      }
      const j = (await res.json().catch(() => ({}))) as { request_uuid?: string };
      return j.request_uuid ? { ok: true, providerCallId: j.request_uuid } : { ok: false, error: "Plivo did not return a call id." };
    } catch {
      return { ok: false, error: "Could not reach Plivo." };
    }
  }
}

/**
 * Vobiz's final report for a call, as a flat record (form or JSON; keys matched ignoring case and underscores).
 * UNVERIFIED field names: follows the Plivo-style hangup callback. Duration only counts when the call really connected.
 */
export function parseVobizStatus(raw: Record<string, string>): { result: CallResult; durationSeconds: number } {
  const p = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.toLowerCase().replace(/_/g, ""), v]));
  const status = (p.callstatus ?? p.status ?? "").toLowerCase().replace(/[_\s]/g, "-");
  // Real talk time (Duration), not BillDuration: Vobiz rounds BillDuration up to a 60 s block, which is the carrier's charge to us, not what the client should pay.
  const dur = Math.max(0, Math.floor(Number(p.duration || p.billduration || 0)) || 0);
  if (status === "completed") return dur > 0 ? { result: "answered", durationSeconds: dur } : { result: "no_answer", durationSeconds: 0 };
  if (status === "busy") return { result: "busy", durationSeconds: 0 };
  if (status === "no-answer" || status === "noanswer" || status === "timeout") return { result: "no_answer", durationSeconds: 0 };
  if (status === "rejected" || status === "cancel" || status === "canceled" || status === "cancelled") return { result: "rejected", durationSeconds: 0 };
  return { result: "failed", durationSeconds: 0 };
}

/** Picks the right status parser for the carrier that placed the call. */
export function parseCarrierStatus(provider: string, payload: Record<string, string>) {
  // Plivo's hangup callback uses the same field names as Vobiz (CallStatus, Duration, BillDuration, HangupCause).
  return provider === "vobiz" || provider === "plivo" ? parseVobizStatus(payload) : parseExotelStatus(payload);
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
