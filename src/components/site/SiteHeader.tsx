"use client";

import { useEffect, useRef, useState } from "react";
import { BookDemo } from "./DemoProvider";
import { INDUSTRY_PAGES, hrefFor } from "./industry-pages";
import { Mark } from "./Mark";
import { BRAND } from "./config";

// Links before and after the Industries menu. "spy" is the section id that highlights the link while that part of the page is on screen.
const BEFORE: [string, string, string][] = [["/#product", "Product", "product"], ["/#how", "How it works", "how"]];
const AFTER: [string, string, string][] = [["/#pricing", "Pricing", "pricing"], ["/#faq", "FAQ", "faq"]];
const EXPLORE: [string, string, string][] = [
  ["ri-phone-line", "Hear a sample call", "/#product"],
  ["ri-list-check-3", "How a call works", "/#how"],
  ["ri-timer-flash-line", "What slow follow-up costs", "/#save"],
  ["ri-shield-check-line", "How we keep calling safe", "/#trust"],
];
const SPY_IDS = ["product", "how", "who", "save", "trust", "pricing", "faq"];

export function SiteHeader() {
  const [menu, setMenu] = useState(false);
  const [raised, setRaised] = useState(false);
  const [dd, setDd] = useState(false);
  const [active, setActive] = useState("");
  const ddRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const on = () => setRaised(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  // Highlight the part of the home page the visitor is reading. Does nothing on other pages, where these sections do not exist.
  useEffect(() => {
    const els = SPY_IDS.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (entries) => { for (const e of entries) if (e.isIntersecting) setActive(e.target.id); },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  // Close the Industries menu on Escape or a click outside it.
  useEffect(() => {
    if (!dd) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setDd(false); };
    const out = (e: PointerEvent) => { if (ddRef.current && !ddRef.current.contains(e.target as Node)) setDd(false); };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", out);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", out); };
  }, [dd]);

  const keepOpen = () => { if (closeTimer.current) clearTimeout(closeTimer.current); };
  const later = () => { keepOpen(); closeTimer.current = setTimeout(() => setDd(false), 160); };
  const cur = (id: string) => (active === id ? "cur" : "");

  return (
    <header className={`top ${raised ? "raised" : ""}`}>
      <div className="wrap in">
        <a className="logo" href="/" aria-label={`${BRAND} home`}><Mark /><span>CallWale<span className="brand-ai">AI</span></span></a>
        <nav className="main-nav" aria-label="Main navigation">
          {BEFORE.map(([h, l, id]) => <a key={h} href={h} className={cur(id)}>{l}</a>)}
          <div className="nav-dd" ref={ddRef} onMouseEnter={() => { keepOpen(); setDd(true); }} onMouseLeave={later} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDd(false); }}>
            <button type="button" className={`${cur("who")} ${dd ? "open" : ""}`} aria-expanded={dd} aria-controls="industries-menu" onClick={() => setDd((o) => !o)}>
              Industries <i className="ri-arrow-down-s-line" aria-hidden="true" />
            </button>
            {dd && (
              <div className="dd-panel" id="industries-menu">
                <div>
                  <p className="dd-head">Industries</p>
                  <div className="dd-ind">
                    {INDUSTRY_PAGES.map((i) => <a key={i.slug} href={hrefFor(i)} onClick={() => setDd(false)}><i className={i.icon} aria-hidden="true" /><span>{i.name}</span></a>)}
                  </div>
                </div>
                <div className="dd-side">
                  <p className="dd-head">Explore</p>
                  {EXPLORE.map(([icon, l, h]) => <a key={h} href={h} onClick={() => setDd(false)}><i className={icon} aria-hidden="true" /><span>{l}</span></a>)}
                  <a className="dd-all" href="/#who" onClick={() => setDd(false)}>See every industry <span aria-hidden="true">→</span></a>
                </div>
              </div>
            )}
          </div>
          {AFTER.map(([h, l, id]) => <a key={h} href={h} className={cur(id)}>{l}</a>)}
        </nav>
        <div className="nav-actions">
          <a className="login-link" href="/login">Log in</a>
          <BookDemo where="header" />
          <button type="button" className="burger" aria-expanded={menu} aria-controls="mobile-menu" aria-label={menu ? "Close menu" : "Open menu"} onClick={() => setMenu((m) => !m)}>
            <i className={menu ? "ri-close-line" : "ri-menu-line"} aria-hidden="true" />
          </button>
        </div>
      </div>
      <nav id="mobile-menu" className="mobile-menu" hidden={!menu} aria-label="Mobile navigation">
        <div className="wrap">
          {BEFORE.map(([h, l]) => <a key={h} href={h} onClick={() => setMenu(false)}>{l}</a>)}
          <p className="mm-head">Industries</p>
          {INDUSTRY_PAGES.map((i) => <a className="mm-sub" key={i.slug} href={hrefFor(i)} onClick={() => setMenu(false)}><i className={i.icon} aria-hidden="true" />{i.name}</a>)}
          {AFTER.map(([h, l]) => <a key={h} href={h} onClick={() => setMenu(false)}>{l}</a>)}
          <a href="/login" onClick={() => setMenu(false)}>Log in</a>
        </div>
      </nav>
    </header>
  );
}
