"use client";

import { useEffect, useState } from "react";

/** A small "Request a pilot" button for phones. It hides itself while the form is on screen. */
export function StickyCta() {
  const [off, setOff] = useState(true);
  useEffect(() => {
    const form = document.getElementById("pilot");
    const onScroll = () => {
      const past = window.scrollY > 500;
      const r = form?.getBoundingClientRect();
      const formVisible = !!r && r.top < window.innerHeight * 0.8 && r.bottom > 0;
      setOff(!past || formVisible);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return <a href="#pilot" className={`btn btn-primary sticky ${off ? "off" : ""}`}>Request a pilot</a>;
}
