"use client";

import { useActionState, useState } from "react";
import { Notice, btn, btnGhost, input, label } from "./ui";
import { requestTopup, type TopupState } from "@/app/(app)/billing/actions";

export function TopupForm({ presets }: { presets: number[] }) {
  const [state, action, pending] = useActionState<TopupState, FormData>(requestTopup, undefined);
  const [amount, setAmount] = useState("");
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => <button type="button" key={p} className={btnGhost} aria-pressed={amount === String(p)} onClick={() => setAmount(String(p))}>₹{p.toLocaleString("en-IN")}</button>)}
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1"><label className={label} htmlFor="amt">Amount (₹)</label><input id="amt" name="amount" inputMode="decimal" required value={amount} onChange={(e) => setAmount(e.target.value)} className={input} placeholder="e.g. 5000" /></div>
        <button className={btn} disabled={pending}>{pending ? "Sending…" : "Add credits"}</button>
      </div>
      {state?.error && <Notice tone="red">{state.error}</Notice>}
      {state?.message && <Notice tone="green">{state.message}</Notice>}
    </form>
  );
}
