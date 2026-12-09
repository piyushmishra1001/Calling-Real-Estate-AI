"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { PilotForm } from "@/components/landing/PilotForm";

const Ctx = createContext<{ open: () => void }>({ open: () => {} });
export const useDemo = () => useContext(Ctx);

/** Holds the "Book a demo" pop-up for the whole site. Any button can open it; /#demo opens it from a link. */
export function DemoProvider({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [round, setRound] = useState(0);

  const open = useCallback(() => {
    const d = ref.current;
    if (d && !d.open) { d.showModal(); document.documentElement.classList.add("vl-lock"); }
  }, []);
  const close = useCallback(() => ref.current?.close(), []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onClose = () => {
      document.documentElement.classList.remove("vl-lock");
      setRound((r) => r + 1); // a fresh, empty form next time
      if (location.hash === "#demo") history.replaceState(null, "", location.pathname + location.search);
    };
    d.addEventListener("close", onClose);
    const fromHash = () => { if (location.hash === "#demo") open(); };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => { d.removeEventListener("close", onClose); window.removeEventListener("hashchange", fromHash); document.documentElement.classList.remove("vl-lock"); };
  }, [open]);

  return (
    <Ctx.Provider value={{ open }}>
      {children}
      <dialog ref={ref} className="demo-dialog" aria-labelledby="demo-title" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
        <div className="demo-panel">
          <button type="button" className="demo-x" onClick={close} aria-label="Close"><i className="ri-close-line" aria-hidden="true" /></button>
          <p className="eyebrow">Book a demo</p>
          <h2 id="demo-title">See our agents on your own leads.</h2>
          <p className="demo-sub">Leave your name and number. We will call you to arrange a short, personal demo. No payment needed.</p>
          <PilotForm key={round} autoFocus onDone={close} />
        </div>
      </dialog>
    </Ctx.Provider>
  );
}

/** A button that opens the demo pop-up. Without JavaScript it is a link to /#demo. */
export function BookDemo({ children = "Book a demo", className = "btn btn-primary", where }: { children?: ReactNode; className?: string; where?: string }) {
  const { open } = useDemo();
  return <a href="/#demo" className={className} data-where={where} onClick={(e) => { e.preventDefault(); open(); }}>{children}</a>;
}
