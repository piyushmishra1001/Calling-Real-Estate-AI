import { describe, expect, it, vi } from "vitest";
import { PlivoProvider } from "@/lib/telephony/provider";

const creds = { authId: "MAXXXX", authToken: "tok", workerUrl: "https://w.example.com" };

describe("Plivo recording", () => {
  it("starts a recording with a callback", async () => {
    const f = vi.fn().mockResolvedValue(new Response("{}", { status: 202 }));
    const r = await new PlivoProvider(creds, f as unknown as typeof fetch).startRecording("uuid-1", "https://callwale.com/api/telephony/recording?call=c&k=k");
    expect(r.ok).toBe(true);
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://api.plivo.com/v1/Account/MAXXXX/Call/uuid-1/Record/");
    expect(JSON.parse(init.body).callback_url).toContain("/api/telephony/recording");
  });
  it("reports a refusal without leaking keys", async () => {
    const f = vi.fn().mockResolvedValue(new Response("no", { status: 400 }));
    const r = await new PlivoProvider(creds, f as unknown as typeof fetch).startRecording("u", "https://x");
    expect(r).toEqual({ ok: false, error: "Plivo refused the recording (400)." });
  });
  it("only fetches recordings from Plivo hosts", async () => {
    const f = vi.fn().mockResolvedValue(new Response("audio", { status: 200 }));
    const p = new PlivoProvider(creds, f as unknown as typeof fetch);
    expect(await p.fetchRecording("https://evil.example.com/a.mp3")).toBeNull();
    expect(await p.fetchRecording("http://media.plivo.com/a.mp3")).toBeNull();
    expect(f).not.toHaveBeenCalled();
    expect(await p.fetchRecording("https://media.plivo.com/a.mp3")).not.toBeNull();
  });
});
