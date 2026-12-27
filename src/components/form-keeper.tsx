"use client";

import { useEffect } from "react";

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const FIELDS = "input, select, textarea";
const skip = (f: Field) => f instanceof HTMLInputElement && ["file", "hidden", "submit", "button"].includes(f.type);

/**
 * Platform-wide form behaviour, mounted once in the root layout:
 * - React clears every field after a form action finishes. When the result is an error we put the typed values back, so nobody retypes a whole form.
 * - On success the form resets as normal.
 * - The field the error is about (password, email, a named field) gets a red outline and focus; nothing else is touched.
 */
export function FormKeeper() {
  useEffect(() => {
    const snaps = new WeakMap<HTMLFormElement, Map<Field, string | boolean>>();
    const bypass = new WeakSet<HTMLFormElement>();

    const onSubmit = (e: Event) => {
      const form = e.target as HTMLFormElement;
      if (!(form instanceof HTMLFormElement)) return;
      const m = new Map<Field, string | boolean>();
      form.querySelectorAll<Field>(FIELDS).forEach((f) => {
        if (skip(f)) return;
        m.set(f, f instanceof HTMLInputElement && (f.type === "checkbox" || f.type === "radio") ? f.checked : f.value);
      });
      snaps.set(form, m);
      form.querySelectorAll("[aria-invalid]").forEach((f) => f.removeAttribute("aria-invalid"));
    };

    const restore = (form: HTMLFormElement) => {
      snaps.get(form)?.forEach((v, f) => {
        if (!f.isConnected) return;
        if (typeof v === "boolean") (f as HTMLInputElement).checked = v; else f.value = v;
      });
    };

    const highlight = (form: HTMLFormElement, message: string) => {
      const text = message.toLowerCase();
      const fields = Array.from(form.querySelectorAll<Field>(FIELDS)).filter((f) => !skip(f));
      const lbl = (f: Field) => (f.id ? form.querySelector(`label[for="${CSS.escape(f.id)}"]`)?.textContent ?? "" : "").toLowerCase();
      let hit: Field[] = [];
      if (/password/.test(text)) hit = fields.filter((f) => f instanceof HTMLInputElement && f.type === "password");
      if (!hit.length && /e-?mail/.test(text)) hit = fields.filter((f) => f instanceof HTMLInputElement && f.type === "email" || /e-?mail/.test(f.name));
      if (!hit.length) hit = fields.filter((f) => { const n = (f.name || "").replace(/[_-]/g, " ").toLowerCase(); const l = lbl(f); return (n.length > 2 && text.includes(n)) || (l.length > 2 && text.includes(l.replace(/[*:]/g, "").trim())); });
      if (!hit.length && /phone|mobile|number/.test(text)) hit = fields.filter((f) => /phone|mobile|tel/.test(f.name) || (f as HTMLInputElement).type === "tel");
      hit.forEach((f) => f.setAttribute("aria-invalid", "true"));
      hit[0]?.focus({ preventScroll: false });
    };

    const onReset = (e: Event) => {
      const form = e.target as HTMLFormElement;
      if (!(form instanceof HTMLFormElement) || bypass.has(form) || !snaps.has(form)) return;
      // The reset is React finishing the action. Wait for the result to render, then decide.
      window.setTimeout(() => {
        const err = form.querySelector('[data-notice="red"]') ?? form.parentElement?.querySelector('[data-notice="red"]');
        if (err) { restore(form); highlight(form, err.textContent ?? ""); }
      }, 60);
      window.setTimeout(() => {
        const err = form.querySelector('[data-notice="red"]') ?? form.parentElement?.querySelector('[data-notice="red"]');
        if (err) { restore(form); highlight(form, err.textContent ?? ""); }
      }, 400);
    };

    const onInput = (e: Event) => { (e.target as HTMLElement | null)?.removeAttribute?.("aria-invalid"); };

    // Back/forward can bring back an empty page from the browser cache: if nothing is on screen, reload it once.
    const onShow = () => window.setTimeout(() => {
      if (document.body.innerText.trim().length < 20 && !sessionStorage.getItem("blank-reload")) { sessionStorage.setItem("blank-reload", "1"); location.reload(); }
      else if (document.body.innerText.trim().length >= 20) sessionStorage.removeItem("blank-reload");
    }, 400);
    window.addEventListener("pageshow", onShow);
    window.addEventListener("popstate", onShow);
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("reset", onReset, true);
    document.addEventListener("input", onInput, true);
    return () => {
      window.removeEventListener("pageshow", onShow);
      window.removeEventListener("popstate", onShow);
      document.removeEventListener("submit", onSubmit, true);
      document.removeEventListener("reset", onReset, true);
      document.removeEventListener("input", onInput, true);
    };
  }, []);
  return null;
}
