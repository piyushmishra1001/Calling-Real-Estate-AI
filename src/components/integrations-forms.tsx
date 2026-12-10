"use client";

import { useActionState, useState } from "react";
import { Notice, btn, btnGhost, input, label } from "./ui";
import { addWebhook, createApiKey, type HookState, type KeyState } from "@/app/(app)/integrations/actions";

function CopyBox({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-2">
      <code className="block min-w-0 flex-1 overflow-x-auto rounded-[10px] bg-slate-900 px-3 py-2.5 text-xs text-emerald-100">{value}</code>
      <button type="button" className={btnGhost} onClick={async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* user can select the text */ } }}>{done ? "Copied" : "Copy"}</button>
    </div>
  );
}

export function ApiKeyForm() {
  const [state, action, pending] = useActionState<KeyState, FormData>(createApiKey, undefined);
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1"><label className={label} htmlFor="kname">Key name</label><input id="kname" name="name" required maxLength={80} placeholder="e.g. Zoho CRM" className={input} /></div>
        <button className={btn} disabled={pending}>{pending ? "Creating…" : "Create API key"}</button>
      </form>
      {state?.error && <Notice tone="red">{state.error}</Notice>}
      {state?.key && (
        <Notice tone="green">
          <div className="mb-2 font-medium">Copy your key now. For your security it will not be shown again.</div>
          <CopyBox value={state.key} />
        </Notice>
      )}
    </div>
  );
}

export function WebhookForm({ events }: { events: readonly string[] }) {
  const [state, action, pending] = useActionState<HookState, FormData>(addWebhook, undefined);
  return (
    <div className="space-y-3">
      <form action={action} className="space-y-3">
        <div><label className={label} htmlFor="wurl">Your endpoint (https)</label><input id="wurl" name="url" type="url" required placeholder="https://yourcrm.com/hooks/callwale" className={input} /></div>
        <fieldset className="flex flex-wrap gap-4 text-sm">
          {events.map((e) => <label key={e} className="flex items-center gap-2"><input type="checkbox" name="events" value={e} defaultChecked={e === "call.completed"} /> {e}</label>)}
        </fieldset>
        <button className={btn} disabled={pending}>{pending ? "Saving…" : "Add webhook"}</button>
      </form>
      {state?.error && <Notice tone="red">{state.error}</Notice>}
      {state?.secret && <Notice tone="green"><div className="mb-2 font-medium">Signing secret for {state.url}. Copy it now; it is shown once.</div><CopyBox value={state.secret} /></Notice>}
    </div>
  );
}
