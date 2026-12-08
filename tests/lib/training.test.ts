import { describe, expect, it } from "vitest";
import { minutesToTime, parseTraining, timeToMinutes, toWorker } from "@/lib/training";

const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const base = { hours_start: "10", hours_end: "19", cutoff_time: "17:30" };

describe("agent training", () => {
  it("accepts a normal setup and keeps complete examples only", () => {
    const r = parseTraining(form({ ...base, intro_line: "Hi {name}, Riya from {company}.", ex_customer_0: "price?", ex_riya_0: "My team can help." }));
    expect(r.ok && r.value.cutoff_minutes).toBe(1050);
    expect(r.ok && r.value.examples).toEqual([{ customer: "price?", riya: "My team can help." }]);
  });
  it("rejects unknown placeholders, half-filled examples and bad hours", () => {
    expect(parseTraining(form({ ...base, intro_line: "Hi {phone}" }))).toMatchObject({ ok: false });
    expect(parseTraining(form({ ...base, ex_customer_0: "only customer" }))).toMatchObject({ ok: false });
    expect(parseTraining(form({ ...base, hours_end: "9" }))).toMatchObject({ ok: false });
    expect(parseTraining(form({ ...base, cutoff_time: "25:00" }))).toMatchObject({ ok: false });
  });
  it("limits length and converts times", () => {
    const r = parseTraining(form({ ...base, dos: "x".repeat(5000) }));
    expect(r.ok && r.value.dos.length).toBe(900);
    expect(timeToMinutes("17:30")).toBe(1050); expect(minutesToTime(1050)).toBe("17:30");
  });
  it("sends only filled fields to the worker", () => {
    expect(toWorker({ dos: "", tone_notes: "calm", examples: [] })).toEqual({ tone_notes: "calm" });
    expect(toWorker(null)).toEqual({});
  });
});

describe("voice and language choice", () => {
  const base = () => { const f = new FormData(); f.set("hours_start", "10"); f.set("hours_end", "19"); f.set("cutoff_time", "17:30"); return f; };
  it("accepts the listed voices and languages and defaults to Riya in English", async () => {
    const { parseTraining } = await import("@/lib/training");
    const d = parseTraining(base());
    expect(d.ok && d.value.agent).toBe("riya");
    const f = base(); f.set("agent", "arjun"); f.set("language", "mr-IN");
    const r = parseTraining(f);
    expect(r.ok && [r.value.agent, r.value.language]).toEqual(["arjun", "mr-IN"]);
  });
  it("refuses unknown voices and languages, and keeps them out of the worker's training text", async () => {
    const { parseTraining, toWorker } = await import("@/lib/training");
    const f = base(); f.set("agent", "bob");
    expect(parseTraining(f).ok).toBe(false);
    const g = base(); g.set("language", "fr-FR");
    expect(parseTraining(g).ok).toBe(false);
    expect(toWorker({ agent: "arjun", language: "mr-IN", tone_notes: "calm" } as never)).toEqual({ tone_notes: "calm" });
  });
});
