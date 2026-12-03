"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const TURNS = [
  { who: "riya", text: "Hello Mr Shah, I am Riya, an AI assistant calling for Sample Developers about your enquiry on Lakeview Residences. Is now a good time for one minute?" },
  { who: "cust", text: "Yes. Can I see the flat this weekend?" },
  { who: "riya", text: "Of course. Would Saturday or Sunday suit you better?" },
  { who: "cust", text: "Sunday, in the evening." },
  { who: "riya", text: "Lovely. I have noted Sunday evening and requested your visit. A colleague will confirm the exact time and meet you at the site. Thank you, Mr Shah!" },
] as const;

/** An example call that plays itself once it is on screen, then shows the record it leaves on the lead. */
export function DemoCall() {
  const [shown, setShown] = useState(0);
  const [typing, setTyping] = useState(false);
  const [run, setRun] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const play = useCallback(() => {
    clear();
    setShown(0); setTyping(false);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) { setShown(TURNS.length); return; }
    let t = 400;
    TURNS.forEach((turn, i) => {
      timers.current.push(setTimeout(() => setTyping(true), t));
      t += turn.who === "riya" ? 1300 : 900;
      timers.current.push(setTimeout(() => { setTyping(false); setShown(i + 1); }, t));
      t += 700;
    });
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !started.current) { started.current = true; setRun((r) => r + 1); } }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); clear(); };
  }, []);
  useEffect(() => { if (run > 0) play(); }, [run, play]);

  const done = shown >= TURNS.length;
  const speaking = typing || (!done && shown > 0);
  return (
    <div className="card call" ref={root} aria-label="Example call and the record it leaves on the lead">
      <div className="cap"><span>Example call · sample project</span><button type="button" className="replay" onClick={() => { started.current = true; setRun((r) => r + 1); }}>{done ? "↻ Replay" : "▶ Play call"}</button></div>
      <div className={`wave ${speaking ? "live" : ""}`} aria-hidden="true">{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 9) * 0.08}s` }} />)}</div>
      <div className="chat" aria-live="polite">
        {TURNS.slice(0, shown).map((t, i) => (
          <div key={i} className={`bubble ${t.who}`}><span className="who">{t.who === "riya" ? "Riya" : "Buyer"}</span>{t.text}</div>
        ))}
        {typing && shown < TURNS.length && (
          <div className={`bubble ${TURNS[shown].who}`}><span className="who">{TURNS[shown].who === "riya" ? "Riya" : "Buyer"}</span><span className="dots" aria-label="speaking"><i /><i /><i /></span></div>
        )}
      </div>
      {done && (
        <div className="record">
          <b><span aria-hidden="true">✓</span> Saved on the lead</b>
          <dl>
            <dt>Result</dt><dd><span className="tag">Site visit requested</span></dd>
            <dt>Slot</dt><dd>Sunday evening</dd>
            <dt>Next</dt><dd>Your team confirms the time</dd>
            <dt>Proof</dt><dd>Full transcript and call length</dd>
          </dl>
        </div>
      )}
    </div>
  );
}
