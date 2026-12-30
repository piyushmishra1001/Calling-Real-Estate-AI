"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { PilotForm } from "@/components/landing/PilotForm";
import { CallNowForm } from "@/components/landing/CallNowForm";

type Mode = "demo" | "call";
const Ctx = createContext<{ open: (mode?: Mode) => void }>({ open: () => {} });
export const useDemo = () => useContext(Ctx);

/** Holds the "Book a demo" pop-up for the whole site. Any button can open it; /#demo opens it from a link. */
export function DemoProvider({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [round, setRound] = useState(0);
  const [mode, setMode] = useState<Mode>("demo");

  const open = useCallback((m: Mode = "demo") => {
    setMode(m);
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
      if (location.hash === "#demo" || location.hash === "#call") history.replaceState(null, "", location.pathname + location.search);
    };
    d.addEventListener("close", onClose);
    const fromHash = () => { if (location.hash === "#demo") open("demo"); else if (location.hash === "#call") open("call"); };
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
          {mode === "call" ? (
            <>
              <p className="eyebrow">Live demo</p>
              <h2 id="demo-title">Get a call from our AI in 60 seconds.</h2>
              <p className="demo-sub">Enter your number and an agent rings you right away, so you hear exactly what your customers would hear.</p>
              <CallNowForm key={round} autoFocus onDone={close} />
              <p className="demo-switch">Prefer a personal walkthrough? <button type="button" onClick={() => setMode("demo")}>Book a demo</button></p>
            </>
          ) : (
            <>
              <p className="eyebrow">Book a demo</p>
              <h2 id="demo-title">See our agents on your own leads.</h2>
              <p className="demo-sub">Leave your name and number. We will call you to arrange a short, personal demo. No payment needed.</p>
              <PilotForm key={round} autoFocus onDone={close} />
              <p className="demo-switch">Want to hear it right now? <button type="button" onClick={() => setMode("call")}>Get a call in 60 seconds</button></p>
            </>
          )}
        </div>
      </dialog>
    </Ctx.Provider>
  );
}

/** A button that opens the demo pop-up. Without JavaScript it is a link to /#demo. */
export function BookDemo({ children = "Book a demo", className = "btn btn-primary", where }: { children?: ReactNode; className?: string; where?: string }) {
  const { open } = useDemo();
  return <a href="/#demo" className={className} data-where={where} onClick={(e) => { e.preventDefault(); open("demo"); }}>{children}</a>;
}

/** A button that opens the pop-up on the "call me now" form. */
export function CallMe({ children = "Get a call in 60 seconds", className = "btn btn-line", where }: { children?: ReactNode; className?: string; where?: string }) {
  const { open } = useDemo();
  return <a href="/#call" className={className} data-where={where} onClick={(e) => { e.preventDefault(); open("call"); }}>{children}</a>;
}
