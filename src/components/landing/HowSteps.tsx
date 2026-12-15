"use client";

import { useEffect, useRef, useState } from "react";

const STEP_MS = 4200; // keep in step with the vlbar animation in site.css

/** The four set-up steps. The current step is highlighted with a progress bar, moves on by itself while on screen, and a click picks one. */
export function HowSteps({ steps }: { steps: readonly (readonly [string, string])[] }) {
  const [on, setOn] = useState(0);
  const [paused, setPaused] = useState(false);
  const [seen, setSeen] = useState(false);
  const root = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!seen || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setOn((i) => (i + 1) % steps.length), STEP_MS);
    return () => clearTimeout(t);
  }, [seen, paused, on, steps.length]);

  return (
    <ol
      className={`steps ${paused ? "paused" : ""}`}
      ref={root}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {steps.map(([t, c], i) => (
        <li key={t} className={`step ${i === on ? "on" : ""} ${i < on ? "done" : ""}`} onClick={() => setOn(i)}>
          {i === on && <span className="step-bar" aria-hidden="true"><i key={`${on}-${paused}`} /></span>}
          <span className="step-no">0{i + 1}</span>
          <h3>{t}</h3>
          <p>{c}</p>
        </li>
      ))}
    </ol>
  );
}
