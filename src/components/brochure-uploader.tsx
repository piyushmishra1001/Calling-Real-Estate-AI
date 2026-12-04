"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { btn } from "./ui";
import { prepareBrochureUpload, processBrochure, type BrochureResult } from "@/app/(app)/projects/[id]/brochure/actions";

type Stage = "idle" | "uploading" | "reading" | "done" | "error";

export function BrochureUploader({ projectId, leadCount, adminMode = false }: { projectId: string; leadCount: number; adminMode?: boolean }) {
  const [stage, setStage] = useState<Stage>("idle");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Extract<BrochureResult, { ok: true }> | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { setStage("error"); setMessage("Please choose a PDF file."); return; }
    if (file.size > 25 * 1024 * 1024) { setStage("error"); setMessage("That file is larger than 25 MB. Please choose a smaller PDF."); return; }
    setStage("uploading"); setMessage("");
    const prep = await prepareBrochureUpload(projectId);
    if (!prep.ok) { setStage("error"); setMessage(prep.error); return; }
    const { error } = await createBrowserSupabase().storage.from("brochures").uploadToSignedUrl(prep.path, prep.token, file, { contentType: "application/pdf" });
    if (error) { setStage("error"); setMessage("The upload did not finish. Check your internet and try again."); return; }
    setStage("reading");
    try {
      const r = await processBrochure(projectId, prep.path, file.name);
      if (r.ok) { setResult(r); setStage("done"); } else { setStage("error"); setMessage(r.error); }
    } catch {
      setStage("error"); setMessage("This took too long. Please try again.");
    }
  }

  if (stage === "done" && result) {
    const c = result.changes;
    const anyChange = c.added.length + c.changed.length + c.removed.length > 0;
    const notes: string[] = [
      ...result.conflicts.map((x) => `The brochure gives different answers for ${x.label.toLowerCase()} (${x.values.join(" and ")}), so Riya will not say it.`),
      ...(result.held.length ? [`Riya will not quote ${result.held.join(", ").toLowerCase()}. A colleague shares these at the visit.`] : []),
      ...(result.missing.length ? [`Not in the brochure: ${result.missing.join(", ").toLowerCase()}. Riya will say a colleague will share it.`] : []),
    ];
    return (
      <div className="space-y-5">
        <div className="rounded-[16px] border border-[var(--border-subtle)] bg-[var(--v-brand-soft)] p-5">
          <p className="font-[family-name:var(--v-display)] text-xl font-semibold text-[var(--brand)]">
            {result.unchanged ? "This brochure is already live. Nothing has changed." : `Riya now knows ${result.project}.`}
          </p>
          <p className="mt-1 text-sm text-[var(--text-body)]">
            {result.unchanged ? `Version ${result.version} is still the one Riya uses.` : `Saved as version ${result.version}. Riya starts using it on her next call. Earlier versions are kept, so you can go back at any time.`}
          </p>
        </div>
        {!result.unchanged && anyChange && c.added.length + c.changed.length + c.removed.length < 12 && (result.version ?? 1) > 1 && (
          <p className="rounded-[12px] bg-[var(--v-surface)] p-4 text-sm ring-1 ring-[var(--border-subtle)]">
            <strong>What changed:</strong>{" "}
            {[c.added.length ? `added ${c.added.join(", ").toLowerCase()}` : "", c.changed.length ? `updated ${c.changed.join(", ").toLowerCase()}` : "", c.removed.length ? `no longer mentioned: ${c.removed.join(", ").toLowerCase()}` : ""].filter(Boolean).join(". ")}.
          </p>
        )}
        <ul className="divide-y divide-[var(--border-subtle)] rounded-[16px] border border-[var(--border-subtle)] bg-[var(--v-surface)] text-sm">
          {result.facts.map((f) => <li key={f.label} className="p-4"><div className="text-xs font-medium uppercase tracking-wide text-[var(--text-body)]">{f.label}</div><div className="mt-0.5">{f.value}</div></li>)}
        </ul>
        {notes.length > 0 && (
          <ul className="space-y-2 rounded-[12px] bg-[var(--v-accent-soft)] p-4 text-sm text-[var(--v-accent-ink)]">
            {notes.map((n) => <li key={n}>{n}</li>)}
          </ul>
        )}
        {adminMode ? <Link href={`/projects/${projectId}/brochure`} className={btn}>View knowledge versions</Link> : <div className="flex flex-wrap gap-3">
          <Link href="/leads" className={btn}>{leadCount > 0 ? `Click here to see your ${leadCount} lead${leadCount === 1 ? "" : "s"}` : "Click here to add leads"}</Link>
          <Link href="/campaigns/new" className="inline-flex min-h-11 items-center px-3 text-sm font-medium text-[var(--brand)] underline">Click here to start calling</Link>
        </div>}
      </div>
    );
  }

  const busy = stage === "uploading" || stage === "reading";
  return (
    <div>
      <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" id="brochure" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
      <label htmlFor="brochure" className={`flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed border-[var(--border-default)] bg-[var(--v-surface)] p-8 text-center transition-colors hover:border-[var(--brand)] ${busy ? "pointer-events-none opacity-70" : ""}`}>
        <i className="ri-file-upload-line text-4xl text-[var(--brand)]" aria-hidden="true" />
        <span className="text-base font-semibold">{stage === "uploading" ? "Uploading your brochure…" : stage === "reading" ? "Reading your brochure…" : "Choose your brochure (PDF)"}</span>
        <span className="text-sm text-[var(--text-body)]">{busy ? "Please keep this page open while processing." : "Text-based PDF · Up to 25 MB · No LLM tokens. Clear facts are extracted using rules."}</span>
      </label>
      {stage === "error" && <p role="alert" className="mt-3 rounded-[12px] bg-[var(--v-err-soft)] p-3 text-sm text-[var(--v-err)]">{message}</p>}
    </div>
  );
}
