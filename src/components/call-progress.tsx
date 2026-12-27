"use client";

import { useEffect, useState } from "react";
import { Notice } from "./ui";

type Live = { state: "dialling" | "talking" | "done" | "not_answered" | "rejected" | "failed"; seconds: number; cause: string };

const text: Record<Live["state"], (l: Live) => { tone: "blue" | "green" | "red"; line: string }> = {
  dialling: () => ({ tone: "blue", line: "Dialling… waiting for the phone to be picked up." }),
  talking: () => ({ tone: "green", line: "Answered. The agent is on the call." }),
  done: (l) => ({ tone: "green", line: `Call finished (${Math.floor(l.seconds / 60)}m ${l.seconds % 60}s). The conversation is in the call log.` }),
  not_answered: () => ({ tone: "red", line: "Not answered. The phone rang out, was busy, or was switched off." }),
  rejected: () => ({ tone: "red", line: "The carrier rejected the call, so the phone never rang. Check the caller number on the phone line (it must be +91…)." }),
  failed: () => ({ tone: "red", line: "The carrier could not place the call. Nothing was charged." }),
};

/** Follows one call after "Calling now…" so a call that never rings is not mistaken for one that did. Stops at 3 minutes without an answer. */
export function CallProgress({ callId }: { callId: string }) {
  const [live, setLive] = useState<Live | null>(null);
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    let stop = false;
    const started = Date.now();
    const tick = async () => {
      try {
        const r = await fetch(`/api/calls/${callId}/status`, { cache: "no-store" });
        if (r.ok && !stop) {
          const l = (await r.json()) as Live;
          setLive(l);
          if (l.state !== "dialling" && l.state !== "talking") return;
        }
      } catch { /* try again */ }
      if (Date.now() - started > 180_000) { if (!stop) setGaveUp(true); return; }
      if (!stop) setTimeout(tick, 3000);
    };
    tick();
    return () => { stop = true; };
  }, [callId]);
  if (gaveUp && live && (live.state === "dialling" || live.state === "talking")) return <Notice tone="blue">Still in progress. Check the call log for the result.</Notice>;
  if (!live) return <Notice tone="blue">Dialling…</Notice>;
  const t = text[live.state](live);
  return <Notice tone={t.tone}>{t.line}</Notice>;
}
