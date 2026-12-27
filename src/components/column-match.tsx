"use client";

import { useEffect, useMemo, useState } from "react";
import { matchFields, detectColumns, remapCsv } from "@/lib/csv-import";
import type { Industry } from "@/lib/product-industries";
import { input, label } from "./ui";

/**
 * Shows which column of the person's own file was matched to Name, Phone and the rest, and lets them
 * change it. Whatever they choose, the parent receives the file rewritten with our standard headers.
 */
export function ColumnMatch({ raw, onChange, industry = "real_estate" }: { raw: string; onChange: (csv: string) => void; industry?: Industry }) {
  const FIELDS = useMemo(() => matchFields(industry), [industry]);
  const det = useMemo(() => detectColumns(raw, industry), [raw, industry]);
  const [map, setMap] = useState<Record<string, string>>(det.map);
  const [seen, setSeen] = useState(raw + industry);
  if (seen !== raw + industry) { setSeen(raw + industry); setMap(det.map); }
  useEffect(() => { onChange(raw ? remapCsv(raw, map, industry) : ""); }, [raw, map, onChange, industry]);
  if (!raw || det.headers.length === 0) return null;

  const pick = (f: string, v: string) => setMap((m) => { const n = { ...m }; if (v) n[f] = v; else delete n[f]; return n; });
  const cell = (f: (typeof FIELDS)[number]) => (
    <div key={f.field}>
      <label className={label} htmlFor={`cm-${f.field}`}>{f.label}{f.required && " *"}</label>
      <select id={`cm-${f.field}`} value={map[f.field] ?? ""} onChange={(e) => pick(f.field, e.target.value)} className={input}>
        <option value="">{f.required ? "Choose a column…" : "Not in my file"}</option>
        {det.headers.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
    </div>
  );
  return (
    <div className="rounded-lg border border-[var(--border-subtle)] p-4">
      <div className="t-h3 mb-1">Match your columns</div>
      <p className="t-sub mb-3">We matched what we could. Change any that look wrong.</p>
      <div className="grid gap-3 sm:grid-cols-2">{FIELDS.filter((f) => f.required).map(cell)}</div>
      <details className="mt-3"><summary className="cursor-pointer text-sm font-medium text-[var(--brand)]">More columns (email, consent and your other details)</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">{FIELDS.filter((f) => !f.required).map(cell)}</div>
      </details>
    </div>
  );
}
