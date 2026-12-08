import { describe, expect, it } from "vitest";
import { decryptJson, encryptJson } from "@/lib/telephony/crypto";
import { ExotelProvider, parseExotelStatus, statusKey, statusKeyValid } from "@/lib/telephony/provider";

const KEY = "ab".repeat(32);
describe("credential encryption", () => {
  it("round-trips and never contains the secret in clear", () => {
    const blob = encryptJson({ apiToken: "s3cret-token" }, KEY);
    expect(blob).not.toContain("s3cret");
    expect(decryptJson<{ apiToken: string }>(blob, KEY).apiToken).toBe("s3cret-token");
  });
  it("fails with a wrong key or tampered data", () => {
    const blob = encryptJson({ a: 1 }, KEY);
    expect(() => decryptJson(blob, "cd".repeat(32))).toThrow();
    expect(() => decryptJson(blob.slice(0, -4) + "AAAA", KEY)).toThrow();
    expect(() => encryptJson({}, "short")).toThrow();
  });
});

describe("carrier status mapping", () => {
  it("maps every terminal status", () => {
    expect(parseExotelStatus({ Status: "completed", ConversationDuration: "42" })).toEqual({ result: "answered", durationSeconds: 42 });
    expect(parseExotelStatus({ Status: "completed", Duration: "0" }).result).toBe("no_answer");
    expect(parseExotelStatus({ Status: "busy" }).result).toBe("busy");
    expect(parseExotelStatus({ Status: "no-answer" }).result).toBe("no_answer");
    expect(parseExotelStatus({ Status: "canceled" }).result).toBe("rejected");
    expect(parseExotelStatus({ Status: "failed" }).result).toBe("failed");
    expect(parseExotelStatus({}).result).toBe("failed");
  });
  it("status links are per-call and unforgeable", () => {
    const k = statusKey("sec", "call-1");
    expect(statusKeyValid("sec", "call-1", k)).toBe(true);
    expect(statusKeyValid("sec", "call-2", k)).toBe(false);
    expect(statusKeyValid("other", "call-1", k)).toBe(false);
    expect(statusKeyValid("sec", "call-1", "x")).toBe(false);
  });
});

describe("Exotel request", () => {
  const creds = { accountSid: "acme", apiKey: "k", apiToken: "t", flowUrl: "http://my.exotel.com/acme/exoml/start_voice/123" };
  it("sends the customer, caller id, status link and call id; returns the provider call id", async () => {
    let seen: { url: string; body: string } | null = null;
    const f = (async (url: string, init: RequestInit) => { seen = { url, body: String(init.body) }; return new Response(JSON.stringify({ Call: { Sid: "SID1" } }), { status: 200 }); }) as unknown as typeof fetch;
    const r = await new ExotelProvider(creds, f).placeCall({ to: "+919800000001", callerId: "0224000000", callId: "c1", statusUrl: "https://x/api/telephony/status?call=c1", streamToken: "tok", maxSeconds: 600 });
    expect(r).toEqual({ ok: true, providerCallId: "SID1" });
    expect(seen!.url).toContain("/v1/Accounts/acme/Calls/connect.json");
    expect(seen!.body).toContain("CustomField=c1");
    expect(seen!.body).toContain("TimeLimit=600");
    expect(seen!.body).toContain("token%3Dtok");
  });
  it("reports refusals and network failures without leaking details", async () => {
    const refuse = (async () => new Response("nope", { status: 401 })) as unknown as typeof fetch;
    const boom = (async () => { throw new Error("secret detail"); }) as unknown as typeof fetch;
    const i = { to: "+919800000001", callerId: "1", callId: "c", statusUrl: "u", streamToken: "t", maxSeconds: 60 };
    expect(await new ExotelProvider(creds, refuse).placeCall(i)).toEqual({ ok: false, error: "Exotel refused the call (401)." });
    expect(JSON.stringify(await new ExotelProvider(creds, boom).placeCall(i))).not.toContain("secret");
  });
});
