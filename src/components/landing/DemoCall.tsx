"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { AGENTS } from "@/components/site/agents";
import { INDUSTRIES } from "./industries";

/** A simulated call that plays by itself once it is on screen, shows the record it leaves on the lead, then starts again. */
export function DemoCall() {
  const [ind, setInd] = useState(0);
  const [agent, setAgent] = useState(0);
  const agentName = AGENTS[agent].name;
  const say = (t: string) => t.replace(/Riya/g, agentName);
  const industry = INDUSTRIES[ind];
  const TURNS = industry.turns;
  const [shown, setShown] = useState(2);
  const [typing, setTyping] = useState(false);
  const [run, setRun] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const chat = useRef<HTMLDivElement>(null);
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
    // Nobody has to press anything: after a pause on the finished record, the conversation starts again.
    timers.current.push(setTimeout(() => setRun((r) => r + 1), t + 7000));
  }, [TURNS]);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !started.current) { started.current = true; setRun((r) => r + 1); } }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); clear(); };
  }, []);
  useEffect(() => { if (run > 0) play(); }, [run, play]);

  useEffect(() => {
    if (run > 0 && chat.current) chat.current.scrollTop = chat.current.scrollHeight;
  }, [shown, typing, run]);

  const done = shown >= TURNS.length;
  const speaking = typing || (!done && shown > 0);
  return (
    <div className="card call" ref={root} aria-label="Simulated call and the record it leaves">
      <div className="cap"><span>{industry.place} · simulated call</span><span className="live-dot" aria-hidden="true" /></div>
      <div className="inds agents" role="tablist" aria-label="Choose an agent">
        <span className="inds-label">Agent</span>
        {AGENTS.map((a, i) => (
          <button key={a.key} type="button" role="tab" aria-selected={i === agent} className={i === agent ? "on" : ""} onClick={() => { started.current = true; setAgent(i); setRun((r) => r + 1); }}>{a.name}</button>
        ))}
      </div>
      <div className="inds" role="tablist" aria-label="Choose an industry">
        <span className="inds-label">Industry</span>
        {INDUSTRIES.map((x, i) => (
          <button key={x.id} type="button" role="tab" aria-selected={i === ind} className={i === ind ? "on" : ""} onClick={() => { started.current = true; setInd(i); setRun((r) => r + 1); }}>
            {x.name}
          </button>
        ))}
      </div>
      <div className={`wave ${speaking ? "live" : ""}`} aria-hidden="true">{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ animationDelay: `${(i % 9) * 0.08}s` }} />)}</div>
      <div className="chat" ref={chat} aria-live="polite" role="log" tabIndex={0} aria-label="Conversation transcript">
        {TURNS.slice(0, shown).map((t, i) => (
          <div key={i} className={`bubble ${t.who}`}><span className="who">{t.who === "riya" ? agentName : industry.who}</span>{say(t.text)}</div>
        ))}
        {typing && shown < TURNS.length && (
          <div className={`bubble ${TURNS[shown].who}`}><span className="who">{TURNS[shown].who === "riya" ? agentName : industry.who}</span><span className="dots" aria-label="speaking"><i /><i /><i /></span></div>
        )}
      </div>
      {done && (
        <div className="record">
          <b><span aria-hidden="true">✓</span> Saved on the lead</b>
          <dl>
            <dt>Result</dt><dd><span className="tag">{industry.outcome}</span></dd>
            <dt>Slot</dt><dd>{industry.slot}</dd>
            <dt>Next</dt><dd>{industry.next}</dd>
            <dt>Saved</dt><dd>Transcript and call outcome</dd>
          </dl>
        </div>
      )}
    </div>
  );
}
