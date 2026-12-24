"use client";

import { useEffect, useRef, useState } from "react";
import { AGENTS } from "./agents";
import { BookDemo } from "./DemoProvider";
import { INDUSTRY_PAGES, hrefFor } from "./industry-pages";
import { Mark } from "./Mark";
import { BRAND } from "./config";

/** One row in a menu. Hovering or tapping it changes the panel on the right; only the panel's button leaves the page. */
type Item = {
  icon: string; title: string; desc: string;
  eyebrow: string; heading: string; text: string; points?: string[]; foot?: string;
  cta: string; href: string; agents?: boolean;
};
type MenuKey = "product" | "industries" | "resources";

const MENUS: Record<MenuKey, { label: string; spy: string[]; head: string; items: Item[] }> = {
  product: {
    label: "Product", spy: ["product", "meet", "how", "workspace"], head: "Product",
    items: [
      { icon: "ri-voiceprint-line", title: "Voice agents", desc: "Riya, Arjun and Meera, in Hindi and English", eyebrow: "Voice first", heading: "Three voices, one set of approved facts.", text: "Pick the agent that suits your brand. Each one introduces itself as an AI, keeps to your facts and hands over to your team.", agents: true, cta: "Meet the agents", href: "/#meet" },
      { icon: "ri-filter-3-line", title: "Lead qualification", desc: "Ask the right questions, one at a time", eyebrow: "Qualify", heading: "Know who is ready before your team dials.", text: "Need, timing and budget range are asked in short, natural questions and saved on the lead.", points: ["Questions you approve", "Answers saved on the lead", "Warm leads flagged for your team"], cta: "See lead qualification", href: "/lead-qualification" },
      { icon: "ri-calendar-check-line", title: "Appointment requests", desc: "Visits, demos and callbacks, confirmed by your team", eyebrow: "Book", heading: "Request the next step on the call.", text: "The agent asks for a suitable time and records it. A person on your team confirms, so nobody is promised something you have not agreed to.", points: ["Time requested on the call", "Your team confirms", "Reminder calls before the visit"], cta: "See appointment requests", href: "/appointment-booking" },
      { icon: "ri-phone-line", title: "AI calling", desc: "Campaigns with consent and opt-outs built in", eyebrow: "Calling", heading: "Run a calling campaign without the dialling.", text: "Choose a list and a time window. Consent and opt-outs are checked before campaign calls, and calls stop when someone asks.", points: ["Batches and calling hours", "Consent and opt-out checks", "Outcome and transcript per call"], cta: "See AI calling", href: "/ai-calling" },
      { icon: "ri-dashboard-line", title: "The workspace", desc: "Every call, outcome and next step in one place", eyebrow: "Workspace", heading: "Clarity after every call.", text: "Call history, outcome and transcript sit beside each lead, with roles for admins, employees and read-only client views.", points: ["Transcript and outcome on each lead", "Requested visits and callbacks", "Roles for your team"], cta: "See the workspace", href: "/#workspace" },
    ],
  },
  industries: {
    label: "Industries", spy: ["who", "usecases"], head: "Industries",
    items: INDUSTRY_PAGES.map((i) => ({
      icon: i.icon, title: i.name, desc: i.card, eyebrow: "Industry", heading: i.title.replace(/^AI voice agent for /, "Voice agent for "), text: i.lead,
      points: i.does.slice(0, 3).map((d) => d[0].replace(/\.$/, "")), foot: i.outcome, cta: "See the full page", href: hrefFor(i),
    })),
  },
  resources: {
    label: "Resources", spy: ["save", "trust", "faq"], head: "Resources",
    items: [
      { icon: "ri-calculator-line", title: "Lead spend calculator", desc: "What slow follow-up costs you", eyebrow: "Calculator", heading: "What does a slow call-back cost you?", text: "Use your own numbers to see the hours spent on first calls and the lead spend that waits too long for one.", cta: "Use your own numbers", href: "/#save" },
      { icon: "ri-list-check-3", title: "How a call works", desc: "From your facts to a booked next step", eyebrow: "Walkthrough", heading: "Four steps from upload to hand-over.", text: "Add your knowledge, approve it, let the agent start the conversation, and your team takes over.", points: ["Upload facts", "A named person approves", "Agent calls", "Your team confirms"], cta: "See how it works", href: "/#how" },
      { icon: "ri-shield-check-line", title: "Trust and safety", desc: "Consent, opt-outs and approved facts", eyebrow: "Trust", heading: "Consent and opt-outs are checked before campaign calls.", text: "The agent uses only approved facts, never pretends to be human and ends the call politely when asked.", points: ["Grounded in your facts", "A person confirms bookings", "Separated by business"], cta: "See how we keep calling safe", href: "/#trust" },
      { icon: "ri-article-line", title: "Blog and guides", desc: "AI calling guides, call scripts, TRAI rules", eyebrow: "Blog", heading: "Guides you can use today.", text: "Plain guides on AI calling, admission and loan call scripts, and the TRAI rules for automated calls.", points: ["What is AI calling", "TRAI rules for AI calling", "Call scripts in Hindi and English"], cta: "Read the blog", href: "/blog" },
      { icon: "ri-question-line", title: "FAQ", desc: "Languages, consent, setup and more", eyebrow: "FAQ", heading: "Questions, answered.", text: "Short answers to what teams ask us most before they book a demo.", cta: "Read the FAQ", href: "/#faq" },
    ],
  },
};
const SPY_IDS = ["product", "meet", "how", "workspace", "who", "usecases", "save", "trust", "pricing", "faq"];

export function SiteHeader() {
  const [menu, setMenu] = useState(false);
  const [raised, setRaised] = useState(false);
  const [open, setOpen] = useState<MenuKey | null>(null);
  const [sel, setSel] = useState<Record<MenuKey, number>>({ product: 0, industries: 0, resources: 0 });
  const [active, setActive] = useState("");
  const [mobileOpen, setMobileOpen] = useState<MenuKey | null>(null);
  const root = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const on = () => setRaised(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  // Mark the part of the home page being read. Does nothing on other pages.
  useEffect(() => {
    const els = SPY_IDS.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setActive(e.target.id); }, { rootMargin: "-45% 0px -50% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    const out = (e: PointerEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(null); };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", out);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", out); };
  }, [open]);

  const cancel = () => { if (timer.current) clearTimeout(timer.current); };
  const show = (k: MenuKey) => { cancel(); setOpen(k); };
  const hideSoon = () => { cancel(); timer.current = setTimeout(() => setOpen(null), 180); };
  const cur = (k: MenuKey) => (MENUS[k].spy.includes(active) ? "cur" : "");
  const m = open ? MENUS[open] : null;
  const it = open && m ? m.items[sel[open]] : null;
  const trig = (k: MenuKey) => (
    <button type="button" className={`nav-trig ${cur(k)} ${open === k ? "open" : ""}`} aria-expanded={open === k} aria-controls="mega" onMouseEnter={() => show(k)} onClick={() => (open === k ? setOpen(null) : show(k))}>
      {MENUS[k].label} <i className="ri-arrow-down-s-line" aria-hidden="true" />
    </button>
  );

  return (
    <header ref={root} className={`top ${raised ? "raised" : ""} ${open ? "mega-open" : ""}`} onMouseLeave={hideSoon} onMouseEnter={cancel}>
      <div className="wrap in">
        <a className="logo" href="/" aria-label={`${BRAND} home`}><Mark /><span>CallWale<span className="brand-ai">AI</span></span></a>
        <nav className="main-nav" aria-label="Main navigation">
          {trig("product")}
          {trig("industries")}
          <a href="/#pricing" className={active === "pricing" ? "cur" : ""} onMouseEnter={() => setOpen(null)}>Pricing</a>
          {trig("resources")}
        </nav>
        <div className="nav-actions">
          <a className="login-link" href="/login">Log in</a>
          <BookDemo where="header" />
          <button type="button" className="burger" aria-expanded={menu} aria-controls="mobile-menu" aria-label={menu ? "Close menu" : "Open menu"} onClick={() => setMenu((v) => !v)}>
            <i className={menu ? "ri-close-line" : "ri-menu-line"} aria-hidden="true" />
          </button>
        </div>
      </div>

      {open && m && it && (
        <div className="mega" id="mega" role="region" aria-label={m.label}>
          <div className="wrap mega-in">
            <div className="mega-list" role="listbox" aria-label={m.label}>
              <p className="mega-head">{m.head}</p>
              {m.items.map((x, i) => (
                <button key={x.title} type="button" role="option" aria-selected={i === sel[open]} className={i === sel[open] ? "on" : ""}
                  onMouseEnter={() => setSel((s) => ({ ...s, [open]: i }))} onFocus={() => setSel((s) => ({ ...s, [open]: i }))} onClick={() => setSel((s) => ({ ...s, [open]: i }))}>
                  <i className={x.icon} aria-hidden="true" />
                  <span><strong>{x.title}</strong><small>{x.desc}</small></span>
                </button>
              ))}
            </div>
            <div className={`mega-prev ${it.agents ? "dark" : ""}`} key={`${open}-${sel[open]}`} aria-live="polite">
              <span className="mp-eyebrow"><i className={it.icon} aria-hidden="true" /> {it.eyebrow}</span>
              <h3>{it.heading}</h3>
              <p>{it.text}</p>
              {it.agents && (
                <ul className="mp-agents">{AGENTS.map((a) => <li key={a.key}><span className="mp-av" aria-hidden="true">{a.name[0]}</span><span><strong>{a.name}</strong><small>{a.voice} · English and Hindi</small></span></li>)}</ul>
              )}
              {it.points && <ul className="mp-points">{it.points.map((p) => <li key={p}>{p}</li>)}</ul>}
              {it.foot && <p className="mp-foot"><b>Result:</b> {it.foot}</p>}
              <a className="mp-cta" href={it.href} onClick={() => setOpen(null)}>{it.cta} <span aria-hidden="true">→</span></a>
            </div>
          </div>
        </div>
      )}

      <nav id="mobile-menu" className="mobile-menu" hidden={!menu} aria-label="Mobile navigation">
        <div className="wrap">
          {(["product", "industries", "resources"] as MenuKey[]).map((k) => (
            <div key={k} className="mm-group">
              <button type="button" className="mm-trig" aria-expanded={mobileOpen === k} onClick={() => setMobileOpen(mobileOpen === k ? null : k)}>{MENUS[k].label}<i className={mobileOpen === k ? "ri-arrow-up-s-line" : "ri-arrow-down-s-line"} aria-hidden="true" /></button>
              {mobileOpen === k && MENUS[k].items.map((x) => <a className="mm-sub" key={x.title} href={x.href} onClick={() => setMenu(false)}><i className={x.icon} aria-hidden="true" />{x.title}</a>)}
            </div>
          ))}
          <a href="/#pricing" onClick={() => setMenu(false)}>Pricing</a>
          <a href="/login" onClick={() => setMenu(false)}>Log in</a>
        </div>
      </nav>
    </header>
  );
}
