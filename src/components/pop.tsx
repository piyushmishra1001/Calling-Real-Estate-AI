"use client";

import { useId, useRef, type ReactNode } from "react";
import { btnGhost } from "./ui";

/**
 * A button that opens its content in a pop-up, so lists stay one row per record and forms stay out of the way.
 * A form inside marked `data-close` closes the pop-up when it is sent; other forms stay open to show their result.
 */
export function Pop({ label, title, children, className = btnGhost, icon }: { label: string; title: string; children: ReactNode; className?: string; icon?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        {icon && <i className={icon} aria-hidden="true" />}{label}
      </button>
      <dialog
        ref={ref} className="pop" aria-labelledby={id}
        onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        onSubmit={(e) => { if ((e.target as HTMLElement).hasAttribute("data-close")) ref.current?.close(); }}
      >
        <div className="pop-box">
          <header className="pop-head">
            <h2 id={id}>{title}</h2>
            <button type="button" className="pop-x" aria-label="Close" onClick={() => ref.current?.close()}><i className="ri-close-line" aria-hidden="true" /></button>
          </header>
          {children}
        </div>
      </dialog>
    </>
  );
}
