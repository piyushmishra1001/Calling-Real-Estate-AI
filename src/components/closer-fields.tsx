"use client";

import { useState } from "react";
import { PLAN_LIMITS, type Plan, type Role } from "@/lib/training";
import { input, label } from "./ui";

/** Role choice and the plans a closer may offer. The plans stay in the form when hidden, so switching role never loses them. */
export function CloserFields({ role: saved, plans }: { role: Role; plans: Plan[] }) {
  const [role, setRole] = useState<Role>(saved);
  const rows = Array.from({ length: PLAN_LIMITS.plans }, (_, i) => plans[i] ?? { name: "", price: "", description: "" });
  return (
    <div className="space-y-3">
      <div>
        <div className={label} id="role-label">Role</div>
        <p className="mb-1.5 text-xs text-[var(--text-body)]">A validator finds out what the customer needs and hands over to your team. A closer also offers your plans and asks for the decision.</p>
        {/* Buttons with a hidden field: React resets selects and radios to their first value after a save, which would silently switch the role. */}
        <input type="hidden" name="agent_role" value={role} />
        <div role="group" aria-labelledby="role-label" className="inline-flex rounded-lg border border-[var(--border-default)] bg-white p-0.5">
          {([["validator", "Validator"], ["closer", "Closer"]] as const).map(([r, text]) => (
            <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)}
              className={`min-h-10 rounded-md px-4 text-sm font-medium transition-colors sm:min-h-9 ${role === r ? "bg-[var(--brand)] text-[var(--brand-ink,#fff)]" : "text-[var(--text-title)] hover:bg-[var(--surface-sunken)]"}`}>{text}</button>
          ))}
        </div>
      </div>
      <div className={role === "closer" ? "" : "hidden"}>
        <div className={label}>Plans she may offer</div>
        <p className="mb-1.5 text-xs text-[var(--text-body)]">Up to {PLAN_LIMITS.plans}. She says the price exactly as you write it and offers nothing else. With no plan saved she works as a validator. She always says she is an AI voice assistant, and your team gets a task to send the payment link.</p>
        <div className="grid gap-2">
          <div aria-hidden="true" className="hidden gap-2 text-xs font-medium text-[var(--text-body)] sm:grid sm:grid-cols-[1fr_1.4fr_2fr]"><span>Plan name</span><span>Price, as she should say it</span><span>Short description</span></div>
          {rows.map((p, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1.4fr_2fr]">
              <input name={`plan_name_${i}`} aria-label={`Plan ${i + 1}: name`} maxLength={PLAN_LIMITS.name} defaultValue={p.name} placeholder="Plan name" className={input} />
              <input name={`plan_price_${i}`} aria-label={`Plan ${i + 1}: price, as she should say it`} maxLength={PLAN_LIMITS.price} defaultValue={p.price} placeholder="Price in words" className={input} />
              <input name={`plan_description_${i}`} aria-label={`Plan ${i + 1}: short description`} maxLength={PLAN_LIMITS.description} defaultValue={p.description} placeholder="What it includes" className={input} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
