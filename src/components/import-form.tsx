"use client";

import { useActionState, useCallback, useState } from "react";
import { parseLeadCsv, type ImportResult } from "@/lib/csv-import";
import { Badge, Card, Notice, btn, input, label } from "./ui";
import { FileDrop } from "./file-drop";
import { ColumnMatch } from "./column-match";
import { industryOfCategory } from "@/lib/industry-profiles";
import { fileToCsv } from "@/lib/spreadsheet";
import { importLeads, type ImportState } from "@/app/(app)/leads/actions";

type Opt = { id: string; name: string };
type Proj = Opt & { category?: string | null };

export function ImportForm({ projects, employees }: { projects: Proj[]; employees: Opt[] }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importLeads, undefined);
  const [raw, setRaw] = useState("");
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [pid, setPid] = useState("");
  const industry = industryOfCategory(projects.find((p) => p.id === pid)?.category);

  async function onFile(f: File | undefined) {
    if (!f) return;
    let text: string;
    try { text = await fileToCsv(f); } catch (e) { setFileName(""); setRaw(""); setCsv(""); setPreview({ fatal: e instanceof Error ? e.message : "Could not read this file.", valid: [], rejected: [], summary: { total: 0, valid: 0, rejected: 0, optedOut: 0, consentUnknown: 0 } }); return; }
    setRaw(text);
    setFileName(f.name);
  }
  // Runs whenever the file or the column choices change; the server re-validates against existing leads and opt-outs.
  const onMatched = useCallback((c: string) => { setCsv(c); setPreview((prev) => (c ? parseLeadCsv(c, { industry }) : prev?.fatal ? prev : null)); }, [industry]);

  return (
    <div className="space-y-4">
      <Card>
        <form action={action} className="space-y-5">
          <input type="hidden" name="csv" value={csv} />
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={label} htmlFor="project_id">Project</label>
              <select id="project_id" name="project_id" required className={input} value={pid} onChange={(e) => setPid(e.target.value)}>
                <option value="">Select a project…</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div>
              <label className={label} htmlFor="assign_to">Assign to</label>
              <select id="assign_to" name="assign_to" className={input} defaultValue="unassigned">
                <option value="unassigned">Leave unassigned</option>
                <option value="distribute">Distribute evenly across employees</option>
                {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
          </div>
          <div>
            <span className={label}>Leads file</span>
            <FileDrop id="file" fileName={fileName} onFile={onFile} hint="Excel (.xlsx) or CSV, up to 5,000 rows" />
            <p className="mt-2 text-xs text-[var(--text-body)]">Use any file with a name and a phone number. Column names can be anything; you can match them after choosing the file.</p>
          </div>
          <ColumnMatch raw={raw} onChange={onMatched} industry={industry} />
          {preview && !preview.fatal && (
            <Notice tone="blue">
              {fileName}: {preview.summary.valid} look valid, {preview.summary.rejected} rejected, {preview.summary.consentUnknown} with no consent note.
              Numbers on your opt-out list are imported as do-not-contact and are not called.
            </Notice>
          )}
          {preview?.fatal && <Notice tone="red">{preview.fatal}</Notice>}
          {state && "error" in state && <Notice tone="red">{state.error}</Notice>}
          <div className="flex flex-wrap items-center gap-3"><button className={btn} disabled={pending || !csv || !!preview?.fatal}>{pending ? "Importing…" : "Import leads"}</button>{!csv && <span className="text-sm text-[var(--text-body)]">Choose a CSV file to continue.</span>}</div>
        </form>
      </Card>

      {state && "done" in state && (
        <Card title="Import result">
          <p className="text-sm"><strong>{state.inserted}</strong> leads imported. {state.optedOut > 0 && <>{state.optedOut} were already on your opt-out list and are marked do-not-contact. </>}{state.consentUnknown > 0 && <>{state.consentUnknown} have no consent note.</>}</p>
          {state.rejected.length > 0 && (
            <div className="mt-3">
              <div className="mb-1 flex items-center gap-2 text-sm font-medium">Rejected rows <Badge tone="red">{state.rejected.length}</Badge></div>
              <div className="max-h-64 overflow-auto rounded border border-slate-200">
                <table className="w-full text-xs"><thead className="bg-slate-50 text-left"><tr><th className="p-2">Row</th><th>Reason</th></tr></thead>
                  <tbody>{state.rejected.slice(0, 200).map((r) => <tr key={r.row} className="border-t"><td className="p-2">{r.row}</td><td>{r.reason}</td></tr>)}</tbody>
                </table>
              </div>
              {state.rejected.length > 200 && <p className="mt-1 text-xs text-slate-500">Showing the first 200.</p>}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
