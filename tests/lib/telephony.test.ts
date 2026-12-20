import { describe, expect, it } from "vitest";
import { decryptJson, encryptJson } from "@/lib/telephony/crypto";
import { ExotelProvider, PlivoProvider, VobizProvider, parseCarrierStatus, parseExotelStatus, parseVobizStatus, statusKey, statusKeyValid } from "@/lib/telephony/provider";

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

describe("Vobiz request (UNVERIFIED against a live account)", () => {
  const creds = { authId: "MA_TEST", authToken: "tok-secret", workerUrl: "https://worker.example.com" };
  const input = { to: "+919800000001", callerId: "+91 80 6426 4631", callId: "c1", statusUrl: "https://x/api/telephony/status?call=c1&k=abc", streamToken: "t.k", maxSeconds: 600 };
  it("posts digits-only numbers, the answer link with the token, and the hangup link; returns the request id", async () => {
    let seen: { url: string; headers: Record<string, string>; body: Record<string, string> } | null = null;
    const f = (async (url: string, init: RequestInit) => { seen = { url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) }; return new Response(JSON.stringify({ request_uuid: "REQ1" }), { status: 201 }); }) as unknown as typeof fetch;
    expect(await new VobizProvider(creds, f).placeCall(input)).toEqual({ ok: true, providerCallId: "REQ1" });
    expect(seen!.url).toBe("https://api.vobiz.ai/api/v1/Account/MA_TEST/Call/");
    expect(seen!.headers["X-Auth-ID"]).toBe("MA_TEST");
    expect(seen!.body.from).toBe("918064264631");
    expect(seen!.body.to).toBe("919800000001");
    expect(seen!.body.answer_url).toBe("https://worker.example.com/answer?token=t.k");
    expect(seen!.body.hangup_url).toBe(input.statusUrl);
  });
  it("reports refusals, missing ids and network failures without leaking the token", async () => {
    const refuse = (async () => new Response("nope", { status: 401 })) as unknown as typeof fetch;
    const noId = (async () => new Response("{}", { status: 200 })) as unknown as typeof fetch;
    const boom = (async () => { throw new Error("tok-secret detail"); }) as unknown as typeof fetch;
    expect(await new VobizProvider(creds, refuse).placeCall(input)).toEqual({ ok: false, error: "Vobiz refused the call (401)." });
    expect((await new VobizProvider(creds, noId).placeCall(input)).ok).toBe(false);
    expect(JSON.stringify(await new VobizProvider(creds, boom).placeCall(input))).not.toContain("tok-secret");
    expect((await new VobizProvider({ ...creds, workerUrl: "not a url" }, refuse).placeCall(input)).ok).toBe(false);
  });
  it("maps final statuses, ignoring key case and underscores", () => {
    expect(parseVobizStatus({ CallStatus: "completed", BillDuration: "42" })).toEqual({ result: "answered", durationSeconds: 42 });
    expect(parseVobizStatus({ CallStatus: "completed", Duration: "1", BillDuration: "60" })).toEqual({ result: "answered", durationSeconds: 1 });
    expect(parseVobizStatus({ call_status: "completed", duration: "7" })).toEqual({ result: "answered", durationSeconds: 7 });
    expect(parseVobizStatus({ CallStatus: "completed", Duration: "0" }).result).toBe("no_answer");
    expect(parseVobizStatus({ CallStatus: "busy" }).result).toBe("busy");
    expect(parseVobizStatus({ CallStatus: "no-answer" }).result).toBe("no_answer");
    expect(parseVobizStatus({ CallStatus: "cancel" }).result).toBe("rejected");
    expect(parseVobizStatus({}).result).toBe("failed");
  });
  it("picks the parser by carrier", () => {
    expect(parseCarrierStatus("vobiz", { CallStatus: "busy" }).result).toBe("busy");
    expect(parseCarrierStatus("exotel", { Status: "busy" }).result).toBe("busy");
  });
});


describe("Plivo request (UNVERIFIED against a live account)", () => {
  const creds = { authId: "MAPLIVOTEST", authToken: "tok-secret", workerUrl: "https://worker.example.com" };
  const input = { to: "+919800000001", callerId: "+91 80 6426 4631", callId: "c1", statusUrl: "https://x/api/telephony/status?call=c1&k=abc", streamToken: "t.k", maxSeconds: 600 };
  it("uses basic auth, digits-only numbers, an answer link that names the carrier, and a time limit", async () => {
    let seen: { url: string; headers: Record<string, string>; body: Record<string, unknown> } | null = null;
    const f = (async (url: string, init: RequestInit) => { seen = { url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) }; return new Response(JSON.stringify({ request_uuid: "REQ9", message: "call fired" }), { status: 201 }); }) as unknown as typeof fetch;
    expect(await new PlivoProvider(creds, f).placeCall(input)).toEqual({ ok: true, providerCallId: "REQ9" });
    expect(seen!.url).toBe("https://api.plivo.com/v1/Account/MAPLIVOTEST/Call/");
    expect(seen!.headers.authorization).toBe(`Basic ${Buffer.from("MAPLIVOTEST:tok-secret").toString("base64")}`);
    expect(seen!.body.from).toBe("918064264631");
    expect(seen!.body.to).toBe("919800000001");
    expect(seen!.body.answer_url).toBe("https://worker.example.com/answer?token=t.k&carrier=plivo");
    expect(seen!.body.hangup_url).toBe(input.statusUrl);
    expect(seen!.body.time_limit).toBe(600);
  });
  it("reports refusals and network failures without leaking the token, and reads Plivo's hangup report like Vobiz's", async () => {
    const refuse = (async () => new Response("nope", { status: 401 })) as unknown as typeof fetch;
    const boom = (async () => { throw new Error("tok-secret detail"); }) as unknown as typeof fetch;
    expect(await new PlivoProvider(creds, refuse).placeCall(input)).toEqual({ ok: false, error: "Plivo refused the call (401)." });
    expect(JSON.stringify(await new PlivoProvider(creds, boom).placeCall(input))).not.toContain("tok-secret");
    expect(parseCarrierStatus("plivo", { CallStatus: "completed", Duration: "42" })).toEqual({ result: "answered", durationSeconds: 42 });
    expect(parseCarrierStatus("plivo", { CallStatus: "no-answer" }).result).toBe("no_answer");
  });
});
