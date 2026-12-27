import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, btn, btnGhost, input, words } from "@/components/ui";
import { dt, isPast, pct } from "@/lib/format";
import { apptWordsFor } from "@/lib/appointment-words";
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
    .select("id, status, preferred_at, scheduled_at, confirmation_source, leads(id, name, phone), projects(name, category)")
    .order("created_at", { ascending: false })
    .limit(200);
  const all = visits ?? [];
  const W = apptWordsFor(all.map((v) => (Array.isArray(v.projects) ? v.projects[0] : v.projects)?.category));
  const n = (st: string[]) => all.filter((v) => st.includes(v.status)).length;
  const requested = all.length;
  const confirmed = n(["confirmed", "attended", "no_show"]);
  const attended = n(["attended"]);

  return (
    <>
      <PageHeader title={W.plural} subtitle={`Is the time they asked for available? Yes confirms it, No lets you pick another. After the ${W.lower}, record whether they came.`} />
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Badge>Asked for: {requested}</Badge><Badge tone="green">Booked: {confirmed} ({pct(confirmed, requested)})</Badge><Badge tone="green">{W.done}: {attended} ({pct(attended, confirmed)} of booked)</Badge>
      </div>
      <Card>
        {all.length === 0 ? <Empty>No {W.lowerPlural} yet. They appear here as soon as a lead asks for one.</Empty> : (
          <div className="overflow-x-auto lg:overflow-visible">
            <table className="w-full text-sm">
              <thead><tr className="text-left"><th>Customer</th><th>Project</th><th>Asked for</th><th>Booked for</th><th>Status</th><th>Available?</th></tr></thead>
              <tbody>
                {all.map((v) => {
                  const lead = Array.isArray(v.leads) ? v.leads[0] : v.leads;
                  const proj = Array.isArray(v.projects) ? v.projects[0] : v.projects;
                  const open = ["requested", "pending_confirmation", "rescheduled"].includes(v.status);
                  const confirmedNow = v.status === "confirmed";
                  const askedOk = !!v.preferred_at && !isPast(v.preferred_at);
                  const bookedPast = confirmedNow && isPast(v.scheduled_at);
                  return (
                    <tr key={v.id}>
                      <td><Link href={`/leads/${lead?.id}`} className="font-medium text-[var(--brand)]">{lead?.name}</Link><span className="t-sub nowrap">{lead?.phone}</span></td>
                      <td>{proj?.name}</td>
                      <td>{v.preferred_at ? dt(v.preferred_at) : "No time given"}</td>
                      <td>{v.scheduled_at ? dt(v.scheduled_at) : "–"}</td>
                      <td className="badge-cell"><Badge tone={TONE[v.status] ?? "slate"}>{words(v.status)}</Badge></td>
                      <td>
                        <div className="flex flex-wrap items-center gap-2">
                          {open && askedOk && (
                            <form action={updateVisit}><input type="hidden" name="id" value={v.id} /><button name="action" value="confirm_preferred" title={`Yes, available on ${dt(v.preferred_at)}`} className={btn + " nowrap"}>Yes</button></form>
                          )}
                          {open && (
                            <details className="relative">
                              <summary className={btnGhost + " nowrap list-none cursor-pointer"} title={askedOk ? "Not available? Suggest another time" : "Pick a time"} aria-label="Pick another time"><i className="ri-calendar-event-line" aria-hidden /> {askedOk ? "No" : "Pick time"}</summary>
                              <form action={updateVisit} className="absolute right-0 top-full z-20 mt-2 w-72 space-y-3 rounded-lg border border-[var(--border-subtle)] bg-white p-4 shadow-lg">
                                <input type="hidden" name="id" value={v.id} />
                                <label className="block text-sm font-medium">Pick a time that works</label>
                                <input type="datetime-local" name="scheduled_at" required defaultValue={askedOk ? istInput(v.preferred_at) : ""} aria-label="Date and time" className={input} />
                                <div className="flex gap-2"><button name="action" value="confirm" className={btn}>Confirm</button><button name="action" value="cancel" formNoValidate className={btnGhost}>Cancel {W.lower}</button></div>
                              </form>
                            </details>
                          )}
                          {bookedPast && (
                            <form action={updateVisit} className="flex items-center gap-2">
                              <input type="hidden" name="id" value={v.id} />
                              <span className="nowrap font-medium">{W.done}?</span>
                              <button name="action" value="attended" className={btn}>Yes</button>
                              <button name="action" value="no_show" className={btnGhost}>No</button>
                            </form>
                          )}
                          {confirmedNow && !bookedPast && (
                            <>
                              {v.scheduled_at && <a href={`/api/calendar?kind=visit&id=${v.id}`} title="Add to calendar" aria-label="Add to calendar" className={btnGhost}><i className="ri-calendar-line" aria-hidden /></a>}
                              <details className="relative">
                                <summary className={btnGhost + " nowrap list-none cursor-pointer"} title="Change time or cancel" aria-label="Change time"><i className="ri-calendar-event-line" aria-hidden /> Change</summary>
                                <form action={updateVisit} className="absolute right-0 top-full z-20 mt-2 w-72 space-y-3 rounded-lg border border-[var(--border-subtle)] bg-white p-4 shadow-lg">
                                  <input type="hidden" name="id" value={v.id} />
                                  <label className="block text-sm font-medium">New time</label>
                                  <input type="datetime-local" name="scheduled_at" required defaultValue={istInput(v.scheduled_at)} aria-label="New date and time" className={input} />
                                  <div className="flex gap-2"><button name="action" value="reschedule" className={btn}>Save</button><button name="action" value="cancel" formNoValidate className={btnGhost}>Cancel {W.lower}</button></div>
                                </form>
                              </details>
                            </>
                          )}
                          {v.status === "attended" && <span className="text-[var(--text-body)]">{W.done}</span>}
                          {v.status === "no_show" && <span className="text-[var(--text-body)]">{W.didNotCome}</span>}
                          {v.status === "cancelled" && <span className="text-[var(--text-body)]">Cancelled</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
