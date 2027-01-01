"use client";

import { useEffect, useRef, useState } from "react";
import { Waveform } from "./waveform";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Plays an agent's voice over its real waveform. Press or drag the waveform to jump. The audio only loads when someone uses it. */
export function VoicePlayer({ src, label, peaks }: { src: string; label: string; peaks: number[] }) {
  const audio = useRef<HTMLAudioElement>(null);
  const pending = useRef<number | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error">("idle");
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const progress = length ? time / length : 0;

  // The browser only reports progress about four times a second, so follow the audio on each frame while it plays.
  useEffect(() => {
    if (state !== "playing") return;
    let id = requestAnimationFrame(function tick() { setTime(audio.current?.currentTime ?? 0); id = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(id);
  }, [state]);

  async function start() {
    const a = audio.current;
    if (!a) return;
    document.querySelectorAll<HTMLAudioElement>("audio[data-voice]").forEach((o) => { if (o !== a) o.pause(); });
    setState("loading");
    try { await a.play(); setState("playing"); } catch (e) { if ((e as Error).name !== "AbortError") setState("error"); }
  }
  function toggle() {
    if (state === "playing" || state === "loading") { audio.current?.pause(); setState("idle"); } else void start();
  }
  function seek(ratio: number) {
    const a = audio.current;
    if (!a) return;
    if (length) { a.currentTime = ratio * length; setTime(ratio * length); } else pending.current = ratio;
    if (state === "idle" || state === "error") void start();
  }

  return (
    <div className={`vp vp-${state}`}>
      <audio
        ref={audio} data-voice preload="none" src={src}
        onLoadedMetadata={(e) => { const a = e.currentTarget; setLength(a.duration); if (pending.current !== null) { a.currentTime = pending.current * a.duration; pending.current = null; } }}
        onPause={() => setState((s) => (s === "playing" ? "idle" : s))}
        onEnded={() => { setState("idle"); setTime(0); if (audio.current) audio.current.currentTime = 0; }}
      />
      <button type="button" className="vp-btn" onClick={toggle} aria-label={state === "playing" ? `Pause ${label}` : `Hear ${label}`}>
        {state === "playing" ? (
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
        ) : (
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" /></svg>
        )}
      </button>
      <Waveform data={peaks} progress={progress} label={`Position in ${label}'s voice sample`} valueText={`${clock(time)} of ${clock(length)}`} onSeek={seek} />
      <span className="vp-note"><span>{state === "error" ? "Could not load, try again" : state === "loading" ? "Loading…" : state === "playing" ? "Speaking" : "Hear the voice"}</span>{length > 0 && <span>{clock(time)} / {clock(length)}</span>}</span>
    </div>
  );
}
