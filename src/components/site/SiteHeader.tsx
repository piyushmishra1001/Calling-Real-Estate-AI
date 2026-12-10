"use client";

import { useEffect, useState } from "react";
import { BookDemo } from "./DemoProvider";
import { Mark } from "./Mark";
import { BRAND } from "./config";

const LINKS: [string, string][] = [["/#product", "Product"], ["/#how", "How it works"], ["/#who", "Industries"], ["/#pricing", "Pricing"], ["/#faq", "FAQ"]];

export function SiteHeader() {
  const [menu, setMenu] = useState(false);
  const [raised, setRaised] = useState(false);
  useEffect(() => {
    const on = () => setRaised(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={`top ${raised ? "raised" : ""}`}>
      <div className="wrap in">
        <a className="logo" href="/" aria-label={`${BRAND} home`}><Mark /><span>CallWale<span className="brand-ai">AI</span></span></a>
        <nav className="main-nav" aria-label="Main navigation">{LINKS.map(([h, l]) => <a key={h} href={h}>{l}</a>)}</nav>
        <div className="nav-actions">
          <a className="login-link" href="/login">Log in</a>
          <BookDemo where="header" />
          <button type="button" className="burger" aria-expanded={menu} aria-controls="mobile-menu" aria-label={menu ? "Close menu" : "Open menu"} onClick={() => setMenu((m) => !m)}>
            <i className={menu ? "ri-close-line" : "ri-menu-line"} aria-hidden="true" />
          </button>
        </div>
      </div>
      <nav id="mobile-menu" className="mobile-menu" hidden={!menu} aria-label="Mobile navigation">
        <div className="wrap">{LINKS.map(([h, l]) => <a key={h} href={h} onClick={() => setMenu(false)}>{l}</a>)}<a href="/login" onClick={() => setMenu(false)}>Log in</a></div>
      </nav>
    </header>
  );
}
