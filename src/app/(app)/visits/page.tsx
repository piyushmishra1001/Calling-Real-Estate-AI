import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, btn, btnGhost, input, words } from "@/components/ui";
import { dt, isPast, pct } from "@/lib/format";
import { updateVisit } from "./actions";

/** The value a time picker needs ("2026-12-27T10:00") for a stored time, in India time. */
const istInput = (iso: string | null | undefined) => {
  if (!iso) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};

const TONE: Record<string, "green" | "amber" | "red" | "slate" | "blue"> = {
  requested: "amber", pending_confirmation: "amber", confirmed: "green", attended: "green", cancelled: "slate", rescheduled: "blue", no_show: "slate",
};

export default async function VisitsPage() {
  await requireRole("partner_admin", "partner_employee");
  const supabase = await createClient();
  const { data: visits } = await supabase
    .from("site_visits")
    .select("id, status, preferred_at, scheduled_at, confirmation_source, leads(id, name, phone), projects(name)")
    .order("created_at", { ascending: false })
    .limit(200);
  const all = visits ?? [];
  const n = (st: string[]) => all.filter((v) => st.includes(v.status)).length;
  const requested = all.length;
  const confirmed = n(["confirmed", "attended", "no_show"]);
  const attended = n(["attended"]);

  return (
    <>
      <PageHeader title="Site visits" subtitle="Every visit a customer has asked for. Confirm the time they asked for, or suggest another, then record whether they came." />
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Badge>Asked for: {requested}</Badge><Badge tone="green">Booked: {confirmed} ({pct(confirmed, requested)})</Badge><Badge tone="green">Visited: {attended} ({pct(attended, confirmed)} of booked)</Badge>
      </div>
      <Card>
        {all.length === 0 ? <Empty>No site visits yet. They appear here as soon as a lead asks to see the property.</Empty> : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {all.map((v) => {
              const lead = Array.isArray(v.leads) ? v.leads[0] : v.leads;
              const proj = Array.isArray(v.projects) ? v.projects[0] : v.projects;
              const open = ["requested", "pending_confirmation", "rescheduled"].includes(v.status);
              const confirmedNow = v.status === "confirmed";
              const askedOk = !!v.preferred_at && !isPast(v.preferred_at);
              const bookedPast = confirmedNow && isPast(v.scheduled_at);
              const done = ["attended", "no_show", "cancelled"].includes(v.status);
              return (
                <li key={v.id} className="py-5 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Link href={`/leads/${lead?.id}`} className="t-h3 text-[var(--brand)]">{lead?.name}</Link>
                        <span className="nowrap text-sm text-[var(--text-body)]">{lead?.phone}</span>
                      </div>
                      <div className="mt-0.5 text-sm text-[var(--text-body)]">{proj?.name}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      {v.scheduled_at && confirmedNow && <a href={`/api/calendar?kind=visit&id=${v.id}`} className="nowrap text-sm font-medium text-[var(--brand)]">Add to calendar</a>}
                      <Badge tone={TONE[v.status] ?? "slate"}>{words(v.status)}</Badge>
                    </div>
                  </div>

                  <dl className="mt-3 grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
                    <div><dt className="text-[var(--text-body)]">Customer asked for</dt><dd className="font-medium">{v.preferred_at ? dt(v.preferred_at) : "No time given"}</dd></div>
                    {v.scheduled_at && <div><dt className="text-[var(--text-body)]">Booked for</dt><dd className="font-medium">{dt(v.scheduled_at)}</dd></div>}
                  </dl>

                  {open && (
                    <div className="mt-4 space-y-3">
                      {askedOk && (
                        <form action={updateVisit} className="flex flex-wrap items-center gap-3">
                          <input type="hidden" name="id" value={v.id} />
                          <button name="action" value="confirm_preferred" className={btn}>Confirm {dt(v.preferred_at)}</button>
                          <span className="text-sm text-[var(--text-body)]">Is this time available? Confirm it, or suggest another below.</span>
                        </form>
                      )}
                      {!askedOk && <p className="text-sm text-[var(--text-body)]">{v.preferred_at ? "The time they asked for has passed." : "They did not give a time."} Pick a time that works and confirm it with them.</p>}
                      <form action={updateVisit} className="flex flex-wrap items-center gap-3">
                        <input type="hidden" name="id" value={v.id} />
                        <input type="datetime-local" name="scheduled_at" required defaultValue={askedOk ? istInput(v.preferred_at) : ""} aria-label="Visit date and time" className={input + " w-auto"} />
                        <button name="action" value="confirm" className={askedOk ? btnGhost : btn}>{askedOk ? "Suggest this time instead" : "Confirm time"}</button>
                        <button name="action" value="cancel" className={btnGhost}>Cancel visit</button>
                      </form>
                    </div>
                  )}

                  {confirmedNow && bookedPast && (
                    <form action={updateVisit} className="mt-4 flex flex-wrap items-center gap-3">
                      <input type="hidden" name="id" value={v.id} />
                      <span className="text-sm font-medium">Did the customer visit?</span>
                      <button name="action" value="attended" className={btn}>Yes, they visited</button>
                      <button name="action" value="no_show" className={btnGhost}>No, they did not come</button>
                    </form>
                  )}
                  {confirmedNow && !bookedPast && (
                    <form action={updateVisit} className="mt-4 flex flex-wrap items-center gap-3">
                      <input type="hidden" name="id" value={v.id} />
                      <input type="datetime-local" name="scheduled_at" required defaultValue={istInput(v.scheduled_at)} aria-label="New visit date and time" className={input + " w-auto"} />
                      <button name="action" value="reschedule" className={btnGhost}>Change time</button>
                      <button name="action" value="cancel" className={btnGhost}>Cancel visit</button>
                    </form>
                  )}
                  {done && <p className="mt-3 text-sm text-[var(--text-body)]">{v.status === "attended" ? "The customer visited." : v.status === "no_show" ? "The customer did not come." : "This visit was cancelled."}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
