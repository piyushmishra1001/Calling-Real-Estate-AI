"use client";

import { useEffect, useState } from "react";
import { BookDemo } from "@/components/site/DemoProvider";

/** A "Book a demo" button for phones once the visitor has scrolled past the first screen. */
export function StickyCta() {
  const [off, setOff] = useState(true);
  useEffect(() => {
    const onScroll = () => setOff(window.scrollY < 600);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return <BookDemo className={`btn btn-primary sticky ${off ? "off" : ""}`} where="sticky" />;
}
