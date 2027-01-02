import type { ReactNode } from "react";

/**
 * Buttons: one size and one shape everywhere. Every button is 40px tall with 8px corners, on phones and desktop alike,
 * so a filled button and an outlined one side by side always line up. Row buttons (inside tables and lists) are 36px.
 */
const BTN = "inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-4 text-sm font-medium leading-none transition-colors active:translate-y-px disabled:cursor-not-allowed [&>i]:text-[16px]";
export const btn =
  BTN + " border-transparent bg-[var(--brand)] text-[var(--brand-ink,#fff)] hover:bg-[var(--brand-hover)] disabled:bg-[var(--bg-soft-200)] disabled:text-[var(--text-disabled)]";
export const btnGhost =
  BTN + " border-[var(--border-default)] bg-white text-[var(--text-title)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-sunken)] disabled:text-[var(--text-disabled)]";
export const btnDanger =
  BTN + " border-transparent bg-[var(--state-error-base)] text-white hover:bg-[var(--red-900)] disabled:opacity-50";
/** A quiet button or link at the end of a table row, or in a card header ("See all"). Same 36px on every screen. */
export const btnRow = "inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm font-medium leading-none text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]";
/** Card-header link such as "See all": a row button pulled flush with the card edge. */
export const btnLink = btnRow + " -my-1.5 -mr-3";
export const input =
  "block min-h-10 w-full rounded-lg border border-[var(--border-default)] bg-white px-3 text-base text-[var(--text-title)] shadow-[var(--shadow-xs)] sm:text-sm placeholder:text-[var(--text-soft-400)] focus:border-[var(--brand-accent)] focus:outline-none focus:shadow-[var(--ring-primary)]";
export const label = "mb-1.5 block text-sm font-medium text-[var(--text-title)]";

export function Card({ title, children, action, className = "" }: { title?: string; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--v-surface)] ${className}`}>
      {(title || action) && (
        <header className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4">
          <h2 className="t-h2 text-[var(--text-title)]">{title}</h2>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Stat({ label: l, value, hint, icon }: { label: string; value: ReactNode; hint?: string; icon?: string }) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--v-surface)] p-4">
      <div className="flex items-center gap-2 text-sm text-[var(--text-body)]">{icon && <i className={`${icon} text-[16px] text-[var(--brand)]`} aria-hidden="true" />}{l}</div>
      <div className="figure mt-1 font-[family-name:var(--v-display)] text-[24px] font-[550] leading-8 tracking-tight text-[var(--text-title)]">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-[var(--text-body)]">{hint}</div>}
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
  return <span className={`inline-flex h-6 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold ring-1 ring-inset ring-transparent ${TONES[tone]}`}>{children}</span>;
}

export function Notice({ tone = "amber", children }: { tone?: "amber" | "red" | "green" | "blue"; children: ReactNode }) {
  return <div data-notice={tone} role={tone === "red" ? "alert" : undefined} className={`rounded-[10px] px-3.5 py-2.5 text-sm [overflow-wrap:anywhere] ring-1 ring-inset ${TONES[tone]}`}>{children}</div>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <h1 className="t-h1 font-[family-name:var(--v-display)] text-[var(--text-title)]">{title}</h1>
        {subtitle && <p className="t-body mt-1 max-w-[62ch] text-[var(--text-body)]">{subtitle}</p>}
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
  callback_requested: "amber", visit_requested: "amber", visit_confirmed: "green", visit_attended: "green", converted: "green",
  not_interested: "slate", wrong_number: "slate", do_not_contact: "slate",
};

export const pretty = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

/** Plain words for every status code shown on screen. The stored codes never change; only what people read does. */
const WORDS: Record<string, string> = {
  // leads
  new: "New", queued: "Ready to call", calling: "Calling now", connected: "Spoke with", interested: "Interested",
  callback_requested: "Wants a callback", visit_requested: "Site visit requested", visit_confirmed: "Site visit booked", visit_attended: "Visited", converted: "Won",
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

/** A summary tile. Tiles in one `.tile-row` share a height, padding and type sizes. */
export function Tile({ label: l, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="tile">
      <div className="tile-label">{l}</div>
      <div className="tile-value figure">{value}</div>
      {hint && <div className="tile-hint">{hint}</div>}
    </div>
  );
}

/** Page numbers under a long list. `href(p)` builds the link for page p. */
export function Pager({ page, pageSize, total, href }: { page: number; pageSize: number; total: number; href: (p: number) => string }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1, to = Math.min(total, page * pageSize);
  const nums: (number | "…")[] = [];
  for (let n = 1; n <= pages; n++) if (n === 1 || n === pages || Math.abs(n - page) <= 1) nums.push(n); else if (nums[nums.length - 1] !== "…") nums.push("…");
  const cell = "inline-flex h-9 min-w-9 items-center justify-center rounded-lg border border-transparent px-3 text-sm font-medium leading-none";
  return (
    <nav aria-label="Pages" className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-[var(--text-body)]">Showing {from.toLocaleString("en-IN")}–{to.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}</p>
      {pages > 1 && (
        <div className="flex flex-wrap items-center gap-1">
          {page > 1 ? <a href={href(page - 1)} className={`${cell} !border-[var(--border-default)] bg-white text-[var(--text-title)] hover:bg-[var(--surface-sunken)]`}>Previous</a> : <span className={`${cell} border-[var(--border-subtle)] text-[var(--text-disabled)]`}>Previous</span>}
          {nums.map((n, i) => n === "…" ? <span key={`e${i}`} className={`${cell} text-[var(--text-body)]`}>…</span> : n === page
            ? <span key={n} aria-current="page" className={`${cell} bg-[var(--brand)] text-[var(--brand-ink,#fff)]`}>{n}</span>
            : <a key={n} href={href(n)} className={`${cell} text-[var(--text-title)] hover:bg-[var(--surface-sunken)]`}>{n}</a>)}
          {page < pages ? <a href={href(page + 1)} className={`${cell} !border-[var(--border-default)] bg-white text-[var(--text-title)] hover:bg-[var(--surface-sunken)]`}>Next</a> : <span className={`${cell} border-[var(--border-subtle)] text-[var(--text-disabled)]`}>Next</span>}
        </div>
      )}
    </nav>
  );
}
