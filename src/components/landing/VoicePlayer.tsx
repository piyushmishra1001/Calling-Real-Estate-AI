"use client";

import { useEffect, useRef, useState } from "react";

const BARS = 28;

/** A play button with live-looking waves while the voice is speaking. The audio only loads when someone presses play. */
export function VoicePlayer({ src, label }: { src: string; label: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error">("idle");
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    const onTime = () => setProgress(a.duration ? a.currentTime / a.duration : 0);
    const onEnd = () => { setState("idle"); setProgress(0); };
    a.addEventListener("timeupdate", onTime);
    a.addEventListener("ended", onEnd);
    return () => { a.removeEventListener("timeupdate", onTime); a.removeEventListener("ended", onEnd); };
  }, []);

  async function toggle() {
    const a = audio.current;
    if (!a) return;
    if (state === "playing" || state === "loading") { a.pause(); setState("idle"); return; }
    document.querySelectorAll<HTMLAudioElement>("audio[data-voice]").forEach((o) => { if (o !== a) o.pause(); });
    setState("loading");
    try { await a.play(); setState("playing"); } catch { setState("error"); }
  }

  return (
    <div className={`vp vp-${state}`}>
      <audio ref={audio} data-voice preload="none" src={src} onPause={() => setState((s) => (s === "playing" ? "idle" : s))} />
      <button type="button" className="vp-btn" onClick={toggle} aria-label={state === "playing" ? `Pause ${label}` : `Hear ${label}`}>
        {state === "playing" ? (
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" /></svg>
        )}
      </button>
      <div className="vp-wave" aria-hidden="true">
        {Array.from({ length: BARS }, (_, i) => (
          <i key={i} className={i / BARS < progress ? "on" : ""} style={{ ["--d" as string]: `${(i * 97) % 700}ms`, ["--h" as string]: `${28 + ((i * 53) % 62)}%` }} />
        ))}
      </div>
      <span className="vp-note">{state === "error" ? "Could not load, try again" : state === "loading" ? "Loading…" : state === "playing" ? "Speaking" : "Hear the voice"}</span>
    </div>
  );
}
