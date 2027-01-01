"use client";

import { useEffect, useRef } from "react";

/**
 * Canvas waveform with a played part and a seek handle.
 * Adapted from the Waveform and ScrubBar components in elevenlabs/ui (MIT, see THIRD_PARTY_NOTICES.md).
 */
export function Waveform({ data, progress, label, valueText, onSeek }: { data: number[]; progress: number; label: string; valueText: string; onSeek: (ratio: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = canvas.current, el = box.current;
    if (!c || !el) return;
    const draw = () => {
      const { width, height } = el.getBoundingClientRect();
      const ctx = c.getContext("2d");
      if (!ctx || !width) return;
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.round(width * dpr); c.height = Math.round(height * dpr);
      ctx.scale(dpr, dpr);
      const css = getComputedStyle(el);
      const gap = 2, count = Math.min(data.length, Math.floor(width / 4)), bar = width / count - gap;
      for (let i = 0; i < count; i++) {
        // Several measurements can share a bar on a narrow card: show the loudest.
        const from = Math.floor((i * data.length) / count), to = Math.max(from + 1, Math.floor(((i + 1) * data.length) / count));
        const h = Math.max(3, Math.max(...data.slice(from, to)) * height);
        ctx.fillStyle = css.getPropertyValue((i + 0.5) / count <= progress ? "--wave-on" : "--wave-off").trim();
        ctx.beginPath(); ctx.roundRect(i * (bar + gap), (height - h) / 2, bar, h, Math.min(2, bar / 2)); ctx.fill();
      }
    };
    const ro = new ResizeObserver(draw);
    ro.observe(el); draw();
    return () => ro.disconnect();
  }, [data, progress]);

  const at = (x: number) => { const r = box.current!.getBoundingClientRect(); onSeek(Math.min(1, Math.max(0, (x - r.left) / r.width))); };
  return (
    <div
      ref={box} className="vp-wave" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-valuetext={valueText}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); at(e.clientX); }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e.clientX); }}
      onKeyDown={(e) => {
        const step = { ArrowRight: 0.05, ArrowUp: 0.05, ArrowLeft: -0.05, ArrowDown: -0.05 }[e.key];
        if (step) { e.preventDefault(); onSeek(Math.min(1, Math.max(0, progress + step))); }
      }}
    ><canvas ref={canvas} /></div>
  );
}
