"use client";

import Link from "next/link";
import { useActionState, useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { parseLeadCsv, type ImportResult } from "@/lib/csv-import";
import { Notice, btn, btnGhost, input, label } from "./ui";
import { FileDrop } from "./file-drop";
import { ColumnMatch } from "./column-match";
import { fileToCsv } from "@/lib/spreadsheet";
import { LANGS } from "@/lib/training";
import { importLeads } from "@/app/(app)/leads/actions";
import { CallProgress } from "./call-progress";
import { FollowupOptions } from "./followup-options";
import { addProjectInline, startCalling, startCarrierTestCall, type RunState, type TestCallState } from "@/app/(app)/run/actions";

export type RunProject = { id: string; name: string; industry: string; agent: "riya" | "arjun" | "meera"; autoCallback: boolean; autoReminder: boolean; leads: number; callable: number; noConsent: number };

const AGENT_CARDS = [
  { id: "riya", name: "Riya", voice: "Female voice", line: "Warm and clear. Good all-round default." },
  { id: "arjun", name: "Arjun", voice: "Male voice", line: "Calm and steady. Good for follow-ups." },
  { id: "meera", name: "Meera", voice: "Female voice", line: "Gentle and patient. Good for enquiries." },
] as const;

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[var(--border-subtle)] bg-white px-4 py-3 sm:px-5">
      <h2 className="mb-3 flex items-center gap-3"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-sm font-semibold text-[var(--brand)]">{n}</span>{title}</h2>
      {children}
    </section>
  );
}

export function RunFlow({ projects, industries }: { projects: RunProject[]; industries: { id: string; label: string }[] }) {
  const router = useRouter();
  const [list, setList] = useState(projects);
  const [pid, setPid] = useState(projects[0]?.id ?? "");
  const [adding, setAdding] = useState(projects.length === 0);
  const [addErr, setAddErr] = useState<string | null>(null);
  const [addBusy, setAddBusy] = useState(false);
  const [brochureFor, setBrochureFor] = useState<string | null>(null);
  const [agentPick, setAgentPick] = useState<Record<string, string>>({});
  const [raw, setRaw] = useState("");
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [importMsg, setImportMsg] = useState<{ tone: "green" | "red"; text: string } | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [state, action, pending] = useActionState<RunState, FormData>(startCalling, undefined);
  const [testState, testAction, testPending] = useActionState<TestCallState, FormData>(startCarrierTestCall, undefined);

  const p = list.find((x) => x.id === pid);
  const agent = (p && agentPick[p.id]) || p?.agent || "riya";

  async function onAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAddBusy(true); setAddErr(null);
    const r = await addProjectInline(new FormData(e.currentTarget));
    setAddBusy(false);
    if (!r.ok) return setAddErr(r.error);
    setList((l) => [...l, { id: r.id, name: r.name, industry: "", agent: "riya", autoCallback: false, autoReminder: false, leads: 0, callable: 0, noConsent: 0 }]);
    setPid(r.id); setAdding(false); setBrochureFor(r.needsBrochure ? r.id : null);
    router.refresh();
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    let text: string;
    try { text = await fileToCsv(f); } catch (e) { setFileName(""); setRaw(""); setCsv(""); setPreview({ fatal: e instanceof Error ? e.message : "Could not read this file.", valid: [], rejected: [], summary: { total: 0, valid: 0, rejected: 0, optedOut: 0, consentUnknown: 0 } }); return; }
    setRaw(text); setFileName(f.name); setImportMsg(null);
  }
  const onMatched = useCallback((c: string) => { setCsv(c); setPreview((prev) => (c ? parseLeadCsv(c) : prev?.fatal ? prev : null)); }, []);

  async function onImport() {
    if (!p || !csv) return;
    setImportBusy(true); setImportMsg(null);
    const fd = new FormData(); fd.set("project_id", p.id); fd.set("csv", csv); fd.set("assign_to", "unassigned");
    const r = await importLeads(undefined, fd);
    setImportBusy(false);
    if (r && "error" in r) return setImportMsg({ tone: "red", text: r.error ?? "Import failed." });
    if (r && "done" in r) {
      setImportMsg({ tone: "green", text: `${r.inserted} leads added. ${r.rejected.length ? `${r.rejected.length} rows skipped (bad number or duplicate). ` : ""}` });
      setCsv(""); setFileName(""); setPreview(null);
      router.refresh();
    }
  }

  const canCall = !!p && p.callable > 0;
  return (
    <div className="space-y-3">
      <Step n={1} title="Choose your project">
        {!adding && list.length > 0 && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1"><label className={label} htmlFor="proj">Project</label>
              <select id="proj" className={input} value={pid} onChange={(e) => { setPid(e.target.value); setBrochureFor(null); }}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
            <button type="button" className={btnGhost} onClick={() => setAdding(true)}>+ Add new project</button>
          </div>
        )}
        {adding && (
          <form onSubmit={onAdd} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className={label} htmlFor="pn">Project or product name</label><input id="pn" name="name" required className={input} placeholder="e.g. Term plan renewals" /></div>
              <div><label className={label} htmlFor="pb">Company or brand the agent speaks for</label><input id="pb" name="brand" className={input} placeholder="e.g. Sunrise Insurance" /></div>
              <div className="sm:col-span-2"><label className={label} htmlFor="pi">Industry</label>
                <select id="pi" name="industry" className={input} defaultValue="real_estate">{industries.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select></div>
            </div>
            <div><label className={label} htmlFor="pinfo">What the agent may say (not needed for real estate: you upload a brochure next)</label>
              <textarea id="pinfo" name="info" rows={4} className={input + " py-2"} placeholder="Your offer, prices, eligibility, opening hours, how to book. The agent will not go beyond this." /></div>
            <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="verified" className="mt-1" /> I confirm this information is accurate and approved for the agent to share.</label>
            {addErr && <Notice tone="red">{addErr}</Notice>}
            <div className="flex gap-2"><button className={btn} disabled={addBusy}>{addBusy ? "Adding…" : "Add project"}</button>{list.length > 0 && <button type="button" className={btnGhost} onClick={() => setAdding(false)}>Cancel</button>}</div>
          </form>
        )}
        {brochureFor && <div className="mt-3"><Notice tone="blue">Real estate projects need a brochure so the agent only states real facts. <Link className="font-medium underline" href={`/projects/${brochureFor}/brochure`}>Upload the brochure</Link>, then come back here.</Notice></div>}
      </Step>

      <Step n={2} title="Add your leads">
        {!p ? <p className="text-sm text-slate-500">Choose a project first.</p> : (
          <div className="space-y-3">
            <p className="text-sm text-slate-600"><strong>{p.leads.toLocaleString("en-IN")}</strong> leads in this project, <strong>{p.callable.toLocaleString("en-IN")}</strong> ready to call{p.noConsent > 0 ? <> · {p.noConsent} marked do-not-call</> : null}.</p>
            <div><span className={label}>Upload a file</span>
              <FileDrop id="csvf" fileName={fileName} onFile={onFile} hint="Excel (.xlsx) or CSV, up to 5,000 rows" />
              <p className="mt-2 text-xs text-slate-500">Any file with a name and a phone number works; you can match the columns after choosing it. Add a Consent column (yes/granted) for people who agreed to be called. Up to 5,000 rows. Using another CRM? See <Link className="underline" href="/integrations">Integrations</Link>.</p></div>
            <ColumnMatch raw={raw} onChange={onMatched} />
            {preview && !preview.fatal && <Notice tone="blue">{fileName}: {preview.summary.valid} look valid, {preview.summary.rejected} rejected, {preview.summary.consentUnknown} without a consent note.</Notice>}
            {preview?.fatal && <Notice tone="red">{preview.fatal}</Notice>}
            {importMsg && <Notice tone={importMsg.tone}>{importMsg.text}</Notice>}
            {csv && !preview?.fatal && <button type="button" className={btn} disabled={importBusy} onClick={onImport}>{importBusy ? "Adding…" : "Add these leads"}</button>}
          </div>
        )}
      </Step>

      <form action={action} className="space-y-3">
        <input type="hidden" name="project_id" value={pid} />
        <input type="hidden" name="agent" value={agent} />
        <Step n={3} title="Choose your agent">
          <div className="grid gap-3 sm:grid-cols-3">
            {AGENT_CARDS.map((a) => (
              <button type="button" key={a.id} onClick={() => p && setAgentPick((m) => ({ ...m, [p.id]: a.id }))} aria-pressed={agent === a.id}
                className={`rounded-[12px] border px-3 py-2 text-left transition ${agent === a.id ? "border-[var(--brand)] bg-[var(--brand-soft)]" : "border-[var(--border-default)] bg-white hover:border-slate-400"}`}>
                <div className="font-semibold">{a.name}</div><div className="text-xs text-slate-500">{a.voice}</div><div className="mt-1 text-sm text-slate-600">{a.line}</div>
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">Fine-tune the greeting and language on the project's <Link className="underline" href={p ? `/projects/${p.id}/training` : "/projects"}>training page</Link>.</p>
        </Step>
        <Step n={4} title="Start calling">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div><label className={label} htmlFor="ws">Call from</label><select id="ws" name="window_start" className={input} defaultValue="10:00">{["00:00","06:00","08:00","09:00","10:00","11:00","12:00","14:00","18:00"].map((t) => <option key={t}>{t}</option>)}</select></div>
            <div><label className={label} htmlFor="we">Call until</label><select id="we" name="window_end" className={input} defaultValue="19:00">{["13:00","17:00","18:00","19:00","20:00","21:00","22:00","23:00","23:59"].map((t) => <option key={t}>{t}</option>)}</select></div>
            <div><label className={label} htmlFor="lang">Language of the calls</label><select id="lang" name="language" className={input} defaultValue="project"><option value="project">Project default</option>{LANGS.map(([code, n]) => <option key={code} value={code}>{n}</option>)}</select></div>
            <div><label className={label} htmlFor="cc">Calls at the same time</label><select id="cc" name="concurrency" className={input} defaultValue="2">{[1,2,3,5,10].map((n) => <option key={n}>{n}</option>)}</select></div>
          </div>
          <div className="mt-3"><FollowupOptions key={pid} callback={p?.autoCallback} reminder={p?.autoReminder} /></div>
          <p className="mt-2 text-xs text-slate-500">Times are IST, always within 9 am to 9 pm. The round runs in the chosen language; the agent follows the customer if they switch.</p>
          {state?.blockers && <div className="mt-3"><Notice tone="red"><div className="font-medium">Calling could not start:</div><ul className="list-disc pl-5">{state.blockers.map((b) => <li key={b}>{b}</li>)}</ul></Notice></div>}
          {state?.error && <div className="mt-3"><Notice tone="red">{state.error}</Notice></div>}
          {state?.queued !== undefined && state.campaignId && <div className="mt-3"><Notice tone="green">{state.queued} leads queued. <Link className="font-medium underline" href={`/campaigns/${state.campaignId}`}>Watch progress</Link></Notice></div>}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className={btn} disabled={pending || !canCall}>{pending ? "Starting…" : "Start calling"}</button>
            {!canCall && <span className="text-sm text-slate-500">{p ? "Add leads to enable this." : "Choose a project first."}</span>}
          </div>
        </Step>
      </form>

      <Step n={5} title="Test with a live call">
        <form action={testAction} className="space-y-3">
          <input type="hidden" name="project_id" value={pid} />
          <input type="hidden" name="agent" value={agent} />
          <Notice tone="blue"><strong>This is a real phone call, connected by the carrier.</strong> It uses talktime like any customer call. It uses the agent you chose in step 3 ({AGENT_CARDS.find((a) => a.id === agent)?.name}).</Notice>
          <div className="grid gap-3 sm:grid-cols-3">
            <div><label className={label} htmlFor="tc-phone">Number to call</label><input id="tc-phone" name="phone" inputMode="tel" autoComplete="tel" placeholder="98765 43210" required className={input} /></div>
            <div><label className={label} htmlFor="tc-name">Name the agent will use</label><input id="tc-name" name="name" placeholder="Your name" className={input} /></div>
            <div><label className={label} htmlFor="tc-lang">Language</label><select id="tc-lang" name="language" className={input} defaultValue="project"><option value="project">Project default</option>{LANGS.map(([code, n]) => <option key={code} value={code}>{n}</option>)}</select></div>
          </div>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="own_number" className="mt-1" /> This is my own number, or the person has agreed to a test call.</label>
          {testState?.error && <Notice tone="red">{testState.error}</Notice>}
          {testState?.message && <Notice tone="green">{testState.message}</Notice>}
          {testState?.callId && <CallProgress key={testState.callId} callId={testState.callId} />}
          <div className="flex flex-wrap items-center gap-3">
            <button className={btn} disabled={testPending || !p}>{testPending ? "Starting the call…" : "Call me now"}</button>
            {!p && <span className="text-sm text-[var(--text-body)]">Choose a project first.</span>}
          </div>
        </form>
      </Step>
    </div>
  );
}
