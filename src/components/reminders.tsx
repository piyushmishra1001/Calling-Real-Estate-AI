"use client";
import { btnRow } from "@/components/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";

type Item = { key: string; kind: string; title: string; detail: string; when: string; href: string; noun?: string };
const SEEN = "cw-reminders-dismissed";
const readSeen = (): string[] => { try { return JSON.parse(localStorage.getItem(SEEN) ?? "[]"); } catch { return []; } };
const writeSeen = (v: string[]) => { try { localStorage.setItem(SEEN, JSON.stringify(v.slice(-200))); } catch { /* storage unavailable */ } };

/** Pop-up reminders for callbacks and site visits that are due, with a browser notification when the person allows it. */
export function Reminders() {
  const [items, setItems] = useState<Item[]>([]);
  const [perm, setPerm] = useState<string>("unsupported");
  const notified = useRef<Set<string>>(new Set());

  const poll = useCallback(async () => {
    try {
      const r = await fetch("/api/reminders", { cache: "no-store" });
      if (!r.ok) return;
      const { items: all } = (await r.json()) as { items: Item[] };
      const seen = readSeen();
      const fresh = all.filter((i) => !seen.includes(i.key));
      setItems(fresh);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        for (const i of fresh) if (!notified.current.has(i.key)) { notified.current.add(i.key); new Notification(i.title, { body: i.detail }); }
      }
    } catch { /* offline: try again next minute */ }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser-only value, unavailable during server render
    if (typeof Notification !== "undefined") setPerm(Notification.permission);
    const first = setTimeout(poll, 1500);
    const t = setInterval(poll, 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [poll]);

  const dismiss = (key: string) => { writeSeen([...readSeen(), key]); setItems((xs) => xs.filter((x) => x.key !== key)); };
  const dismissAll = () => { writeSeen([...readSeen(), ...items.map((i) => i.key)]); setItems([]); };
  const ask = async () => { if (typeof Notification !== "undefined") setPerm(await Notification.requestPermission()); };

  if (items.length === 0 && perm !== "default") return null;
  return (
    <div className="fixed bottom-20 right-4 md:bottom-4 z-50 flex w-[min(92vw,360px)] flex-col gap-3" role="region" aria-label="Reminders">
      {/* One card at a time, so reminders never cover the page; the rest wait behind it. */}
      {items.slice(0, 1).map((i) => (
        <div key={i.key} role="alert" className="rounded-xl border border-[var(--border-subtle)] bg-white p-4 shadow-lg">
          <div className="text-xs font-semibold uppercase tracking-wide text-[var(--brand)]">{i.kind === "visit" ? (i.noun ?? "Appointment") : "Callback due"}</div>
          <div className="mt-1 font-medium">{i.title}</div>
          <div className="line-clamp-2 text-sm text-slate-600">{new Date(i.when).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}{i.detail ? ` · ${i.detail}` : ""}</div>
          <div className="mt-3 -ml-3 flex gap-1 text-sm"><Link href={i.href} onClick={() => dismiss(i.key)} className={btnRow}>Open</Link><button type="button" onClick={() => dismiss(i.key)} className={btnRow + " !text-[var(--text-body)] hover:!bg-[var(--surface-sunken)]"}>Dismiss</button>{items.length > 1 && <button type="button" onClick={dismissAll} className="ml-auto text-slate-600">Dismiss all {items.length}</button>}</div>
        </div>
      ))}
      {perm === "default" && <button type="button" onClick={ask} className="rounded-lg border border-[var(--border-subtle)] bg-white px-3 py-2 text-left text-xs text-slate-700 shadow">Turn on desktop alerts so reminders reach you even when this tab is in the background</button>}
    </div>
  );
}
