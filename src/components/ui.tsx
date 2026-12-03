import type { ReactNode } from "react";

const BTN = "inline-flex min-h-11 items-center sm:min-h-10 justify-center gap-2 whitespace-nowrap rounded-[10px] border px-4 text-sm font-medium transition-colors active:translate-y-px disabled:cursor-not-allowed";
export const btn =
  BTN + " border-transparent bg-[var(--brand)] text-[var(--brand-ink,#fff)] hover:bg-[var(--brand-hover)] disabled:bg-[var(--bg-soft-200)] disabled:text-[var(--text-disabled)] disabled:shadow-none";
export const btnGhost =
  BTN + " border-[var(--border-default)] bg-white text-[var(--text-title)] shadow-[var(--shadow-xs)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-sunken)]";
export const btnDanger =
  BTN + " border-transparent bg-[var(--state-error-base)] text-white shadow-[var(--shadow-button-primary)] hover:bg-[var(--red-900)] disabled:opacity-50";
export const input =
  "block min-h-11 w-full sm:min-h-10 rounded-[10px] border border-[var(--border-default)] bg-white px-3 text-base text-[var(--text-title)] shadow-[var(--shadow-xs)] sm:text-sm placeholder:text-[var(--text-soft-400)] focus:border-[var(--brand-accent)] focus:outline-none focus:shadow-[var(--ring-primary)]";
export const label = "mb-1.5 block text-sm font-medium text-[var(--text-title)]";

export function Card({ title, children, action }: { title?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--v-surface)]">
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-5 sm:pt-5">
          <h2 className="text-base font-semibold text-[var(--text-title)]">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

export function Stat({ label: l, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--v-surface)] p-4 sm:p-5">
      <div className="text-sm text-[var(--text-body)]">{l}</div>
      <div className="figure mt-1 font-[family-name:var(--v-display)] text-[28px] font-semibold leading-9 tracking-tight text-[var(--text-title)]">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

const TONES: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
};

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: keyof typeof TONES }) {
  return <span className={`inline-flex h-[22px] items-center rounded-full px-2 text-xs font-medium ring-1 ring-inset ${TONES[tone]}`}>{children}</span>;
}

export function Notice({ tone = "amber", children }: { tone?: "amber" | "red" | "green" | "blue"; children: ReactNode }) {
  return <div className={`rounded-[10px] px-3.5 py-2.5 text-sm [overflow-wrap:anywhere] ring-1 ring-inset ${TONES[tone]}`}>{children}</div>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
      <div className="min-w-0">
        <h1 className="font-[family-name:var(--v-display)] text-[26px] font-semibold leading-8 tracking-tight text-[var(--text-title)] sm:text-[30px] sm:leading-9">{title}</h1>
        {subtitle && <p className="mt-1 max-w-[60ch] text-sm text-[var(--text-body)]">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-[var(--text-body)]">{children}</p>;
}

export const LEAD_TONE: Record<string, keyof typeof TONES> = {
  new: "slate", queued: "slate", calling: "blue", connected: "blue", interested: "green",
  callback_requested: "amber", visit_requested: "amber", visit_confirmed: "green", visit_attended: "green",
  not_interested: "slate", wrong_number: "slate", do_not_contact: "slate",
};

export const pretty = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Plain words for every status code shown on screen. The stored codes never change; only what people read does. */
const WORDS: Record<string, string> = {
  // leads
  new: "New", queued: "Ready to call", calling: "Calling now", connected: "Spoke with", interested: "Interested",
  callback_requested: "Wants a callback", visit_requested: "Site visit requested", visit_confirmed: "Site visit booked", visit_attended: "Visited",
  not_interested: "Not now", wrong_number: "Number to check", do_not_contact: "No calls, as asked",
  // site visits
  requested: "Requested", pending_confirmation: "Waiting to be confirmed", confirmed: "Booked", attended: "Visited", cancelled: "Cancelled", no_show: "Did not come", rescheduled: "Moved",
  // calling rounds
  draft: "Not started", running: "Running", paused: "Paused", stopped: "Stopped", completed: "Finished",
  // project facts
  pending_review: "Waiting for review", approved: "Live", rejected: "Needs changes", superseded: "Replaced",
  // people and accounts
  super_admin: "Platform owner", partner_admin: "Admin", partner_employee: "Team member", client_viewer: "Client",
  active: "Active", suspended: "Paused", deactivated: "Switched off",
  granted: "Given", unknown: "Not recorded", revoked: "Withdrawn",
};
export const words = (s: string | null | undefined) => (s == null || s === "" ? "—" : WORDS[s] ?? pretty(s));
