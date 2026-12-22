"use client";
import { useRef, useState } from "react";
import { UPLOAD_ACCEPT } from "@/lib/spreadsheet";

/** A click-or-drop box for one CSV file. Replaces the browser's bare "Choose file" button. */
export function FileDrop({ id, fileName, onFile, hint }: { id: string; fileName: string; onFile: (f: File | undefined) => void; hint?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <label htmlFor={id} className="dropzone" data-over={over} data-filled={!!fileName}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}>
      <i className={`${fileName ? "ri-file-text-line" : "ri-upload-cloud-2-line"} text-[28px] text-[var(--brand)]`} aria-hidden="true" />
      <span className="text-sm font-semibold text-[var(--text-title)]">{fileName || "Drop your file here, or click to choose one"}</span>
      <span className="text-xs text-[var(--text-body)]">{fileName ? "Click to choose a different file" : hint ?? "Excel (.xlsx) or CSV"}</span>
      <input ref={ref} id={id} type="file" accept={UPLOAD_ACCEPT} className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
    </label>
  );
}
