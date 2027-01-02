import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, Notice, PageHeader, btn, btnDanger, btnGhost, input, label, LEAD_TONE, words } from "@/components/ui";
import { daysAgoIso, dt, inr } from "@/lib/format";
import { ActionForm } from "@/components/simple-form";
import { LeadFields } from "@/components/lead-fields";
import { loadPriceFloors } from "@/lib/insights/price";
import { displayValue, industryOfCategory, profileFor, rawValue, statusWord } from "@/lib/industry-profiles";
import { BAND_LABEL, BAND_TONE, scoreLead, strongestVisitStatus } from "@/lib/insights/score";
import { MANUAL_STATUSES } from "@/lib/lead-status";
import { LANGS } from "@/lib/training";
import { addNote, assignLead, startTestCall, createCallback, recordOptOut, requestVisit, updateLead, updateLeadDetails, deleteLead } from "../actions";
import { DeleteButton } from "@/components/delete-button";

type Line = { speaker: string; text: string };

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error: pageError } = await searchParams;
  const s = await requireRole("partner_admin", "partner_employee");
  const supabase = await createClient();

  // RLS returns nothing for another partner's lead or a colleague's lead: both look like "not found".
  const { data: lead } = await supabase.from("leads").select("*, projects(name, location, category)").eq("id", id).maybeSingle();
  if (!lead) notFound();

  const [{ data: activities }, { data: calls }, { data: visits }, { data: tasks }, { data: employees }] = await Promise.all([
    supabase.from("lead_activities").select("id, kind, from_status, to_status, payload, created_at, profiles:actor_id(full_name, email)").eq("lead_id", id).order("created_at", { ascending: false }).limit(100),
    supabase.from("calls").select("id, started_at, duration_seconds, connected, status, provider, outcome, transcript").eq("lead_id", id).order("started_at", { ascending: false }),
    supabase.from("site_visits").select("id, status, preferred_at, scheduled_at, confirmation_source").eq("lead_id", id).order("created_at", { ascending: false }),
    supabase.from("callback_tasks").select("id, due_at, status, notes").eq("lead_id", id).order("created_at", { ascending: false }),
    s.role === "partner_admin" ? supabase.from("profiles").select("id, full_name, email").eq("role", "partner_employee").eq("is_active", true) : Promise.resolve({ data: [] as { id: string; full_name: string | null; email: string | null }[] }),
  ]);
  const proj = Array.isArray(lead.projects) ? lead.projects[0] : lead.projects;
  const industry = industryOfCategory(proj?.category);
  const profile = profileFor(industry);
  const appt = profile.appointment;
  const sw = (st: string) => statusWord(industry, st, words);
  const since = daysAgoIso(30);
  const floors = await loadPriceFloors(supabase, [lead.project_id]);
  const score = scoreLead({
    industry,
    details: lead.details,
    price_floor: floors.get(lead.project_id) ?? null,
    status: lead.status,
    budget: lead.budget == null ? null : Number(lead.budget),
    purchase_timeline: lead.purchase_timeline,
    source: lead.source,
    created_at: lead.created_at,
    last_interaction_at: lead.last_interaction_at,
    next_follow_up_at: lead.next_follow_up_at,
    recent_activity_count: (activities ?? []).filter((a) => a.created_at >= since).length,
    visit_status: strongestVisitStatus((visits ?? []).map((v) => v.status)),
  });
  // queued/calling lock the lead only while a call is plausibly live; an old one is a call that never started.
  const staleDial = ["queued", "calling"].includes(lead.status) && Date.now() - new Date(lead.last_interaction_at ?? lead.created_at).getTime() > 3_600_000;
  const locked = ["visit_confirmed", "visit_attended", "do_not_contact"].includes(lead.status) || (["queued", "calling"].includes(lead.status) && !staleDial);

  return (
    <>
      <PageHeader
        title={lead.name}
        subtitle={`${lead.phone} · ${proj?.name ?? ""}`}
        actions={<div className="flex flex-wrap items-center gap-2"><Badge tone={LEAD_TONE[lead.status] ?? "slate"}>{sw(lead.status)}</Badge><Link href="/leads" className={btnGhost}>Back</Link>{s.role === "partner_admin" && <DeleteButton action={deleteLead} id={lead.id} label="Delete lead" confirm={`Delete ${lead.name}? This cannot be undone.`} />}</div>}
      />
      {pageError && <div className="mb-4"><Notice tone="amber">{pageError}</Notice><Link href={`/leads/${id}`} className="mt-2 inline-block text-sm">Dismiss previous call error</Link></div>}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title="About this lead">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
              {[
                ["Email", lead.email], ["Source", lead.source],
                ...profile.fields.map((f) => [f.label, displayValue(f, rawValue(lead, f))]),
                ["Permission to call", words(lead.consent_status)], ["Last contact", dt(lead.last_interaction_at)],
              ].map(([k, v]) => <div key={k as string}><dt className="text-xs text-slate-500">{k}</dt><dd>{(v as string) || "—"}</dd></div>)}
            </dl>
          </Card>

          <details className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--v-surface)]">
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5 text-sm font-semibold text-slate-800">
              Change details <i className="ri-arrow-down-s-line text-lg text-slate-500 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <div className="border-t border-[var(--border-subtle)] p-5">
              <ActionForm action={updateLeadDetails} submit="Save details" className="space-y-3">
                <input type="hidden" name="id" value={id} />
                <LeadFields values={lead} industry={industry} />
              </ActionForm>
            </div>
          </details>

          <Card title="Status and notes">
            {locked ? (
              <p className="text-sm text-slate-600">
                Status <strong>{sw(lead.status)}</strong> updates by itself {lead.status.startsWith("visit") && appt ? `as the ${appt.name.toLowerCase()} moves along` : lead.status === "do_not_contact" ? "because this person asked for no calls (this cannot be changed here)" : "while the AI is calling"}.
              </p>
            ) : (
              <ActionForm action={updateLead} submit="Save" className="space-y-3">
                <input type="hidden" name="id" value={id} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <div><label className={label}>Status</label>
                    <select name="status" defaultValue={MANUAL_STATUSES.includes(lead.status) ? lead.status : "new"} className={input}>
                      {MANUAL_STATUSES.filter((x) => appt || x !== "visit_requested").map((x) => <option key={x} value={x}>{sw(x)}</option>)}
                    </select></div>
                  <div><label className={label}>Next follow-up</label>
                    <input type="datetime-local" name="next_follow_up_at" defaultValue={lead.next_follow_up_at ? new Date(new Date(lead.next_follow_up_at).getTime() + 19_800_000).toISOString().slice(0, 16) : ""} className={input} /></div>
                </div>
                <div><label className={label}>Notes</label><textarea name="notes" defaultValue={lead.notes ?? ""} rows={3} className={input} /></div>
              </ActionForm>
            )}
          </Card>

          {(calls ?? []).length > 0 && <Card title="Calls with Riya">
            {(calls ?? []).length === 0 ? <Empty>No calls yet.</Empty> : (
              <ul className="space-y-3">
                {calls!.map((c) => { const result = c.outcome as {qualification_review?:string; qualification?:Record<string,unknown>}|null; const q = result?.qualification; return (
                  <li key={c.id} className="rounded-xl border border-[var(--border-subtle)] p-3 text-sm">
                    <div className="flex items-center justify-between"><span>{dt(c.started_at)} · {c.duration_seconds}s{c.provider === "browser_test" ? " · Practice" : " · Reported"}</span><Badge tone={c.connected ? "green" : "slate"}>{c.connected ? "Spoke" : words(c.status)}</Badge></div>
                    {q && ("interest" in q || "fit" in q) && <div className="mt-3 rounded-xl bg-[var(--v-surface)] border border-[var(--border-subtle)] p-3 space-y-2"><div className="flex flex-wrap items-center gap-2"><span className="font-semibold">Qualification summary</span><Badge tone={result?.qualification_review === "suggested_match" ? "green" : "amber"}>{result?.qualification_review === "suggested_match" ? "AI-suggested match" : "Needs review"}</Badge></div>{[["Interest","interest"],["Customer fit","fit"],["Need","need"],["Timeline","timeline"],["Concerns","concerns"],["Evidence","evidence"],["Agreed advisor follow-up","handoff_agreed"]].map(([title,key])=>q[key] != null && <div key={key}><span className="text-xs text-slate-500">{title}</span><p className="break-words">{typeof q[key]==="boolean"?(q[key]?"Yes":"No"):String(q[key])}</p></div>)}<p className="text-xs text-slate-500">{c.provider==="browser_test"?"Practice only. No sales task or real lead status change.":"Review the evidence before closing the lead."}</p></div>}
                    {Array.isArray(c.transcript) && c.transcript.length > 0 && (
                      <details className="mt-2"><summary className="cursor-pointer text-xs text-[var(--brand)]">What was said</summary>
                        <div className="mt-2 space-y-1 text-xs">{(c.transcript as Line[]).map((t, i) => <p key={i}><strong>{t.speaker === "riya" ? "Riya" : "Customer"}:</strong> {t.text}</p>)}</div>
                      </details>
                    )}
                  </li>
                ); })}
              </ul>
            )}
          </Card>}

          <Card title="History and notes">
            <form action={addNote} className="mb-4 flex gap-2"><input type="hidden" name="id" value={id} /><input name="note" placeholder="Add a note…" className={input} /><button className={btn}>Add</button></form>
            {(activities ?? []).length === 0 ? <Empty>Nothing yet. Add a note above to start the history.</Empty> : (
              <ul className="space-y-2 text-sm">
                {activities!.map((a) => {
                  const who = Array.isArray(a.profiles) ? a.profiles[0] : a.profiles;
                  const p = (a.payload ?? {}) as { note?: string; notes?: string | null; next_follow_up_at?: string | null };
                  return (
                    <li key={a.id} className="border-l-2 border-slate-200 pl-3">
                      <div className="text-xs text-slate-500">{dt(a.created_at)} · {who?.full_name ?? who?.email ?? "System"}</div>
                      <div>{a.kind === "status_change" ? <>Status: {words(a.from_status ?? "")} → <strong>{words(a.to_status ?? "")}</strong></> : a.kind === "note" ? p.note : a.kind === "update" ? <>{p.notes ? `Notes: ${p.notes}` : "Notes cleared"}{p.next_follow_up_at ? ` · Follow-up ${dt(p.next_follow_up_at)}` : ""}</> : words(a.kind)}</div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          {appt && <Card title={appt.name}>
            {(visits ?? []).map((v) => (
              <div key={v.id} className="mb-2 rounded-xl border border-[var(--border-subtle)] p-2 text-sm">
                <Badge tone={v.status === "confirmed" || v.status === "attended" ? "green" : "amber"}>{v.status === "attended" ? appt.done : words(v.status)}</Badge>
                <div className="mt-1 text-xs text-slate-600">{v.scheduled_at ? `Scheduled ${dt(v.scheduled_at)}` : `Preferred ${dt(v.preferred_at)}`}</div>
              </div>
            ))}
            <form action={requestVisit} className="space-y-2"><input type="hidden" name="id" value={id} />
              <label className={label}>Preferred date and time</label>
              <input type="datetime-local" name="preferred_at" className={input} />
              <button className={btnGhost}>{appt.ask}</button>
              <p className="text-xs text-slate-500">It shows as booked once someone confirms a time.</p></form>
          </Card>}
          <Card title="Priority">
            {score.band === "excluded" ? (
              <p className="text-sm text-[var(--text-body)]">This person asked for no more calls, so there is no priority.</p>
            ) : (
              <>
                <div className="flex items-baseline justify-between">
                  <span className="figure text-[28px] font-semibold leading-9 tracking-tight">{score.score}<span className="text-sm font-normal text-slate-500"> / 100</span></span>
                  <Badge tone={BAND_TONE[score.band]}>{BAND_LABEL[score.band]}</Badge>
                </div>
                {score.nextAction && <p className="mt-2 rounded-[10px] bg-[var(--brand-soft)] px-3 py-2 text-sm text-[var(--brand)]">Next: {score.nextAction}</p>}
                <details className="mt-3"><summary className="cursor-pointer text-sm font-medium text-[var(--brand-accent)]">How is this worked out?</summary><ul className="mt-3 space-y-2 text-xs">
                  {score.reasons.map((r) => (
                    <li key={r.label}>
                      <div className="flex justify-between text-slate-600"><span>{r.label}</span><span className="figure">{r.points}/{r.max}</span></div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--surface-sunken)]"><div className="h-full rounded-full bg-[var(--brand)]" style={{ width: `${(r.points / r.max) * 100}%` }} /></div>
                    </li>
                  ))}
                </ul><p className="mt-3 text-xs text-slate-500">A simple guide to decide who to call first. It is not a prediction.</p></details>
              </>
            )}
          </Card>
          {s.role === "partner_admin" && (
            <Card title="Who looks after this lead">
              <form action={assignLead} className="space-y-2"><input type="hidden" name="id" value={id} />
                <select name="assigned_to" defaultValue={lead.assigned_to ?? ""} className={input}>
                  <option value="">No one yet</option>
                  {(employees ?? []).map((e) => <option key={e.id} value={e.id}>{e.full_name ?? e.email}</option>)}
                </select>
                <button className={btnGhost}>Save</button></form>
            </Card>
          )}
          {lead.status !== "do_not_contact" && (
            <Card title="Try the AI agent on this lead">
              <form action={startTestCall} className="space-y-2"><input type="hidden" name="id" value={id} />
                <label className={label} htmlFor="practice-language">Practice call language</label><select id="practice-language" name="language" className={input} defaultValue="project" aria-label="Language"><option value="project">Project default</option>{LANGS.map(([code, name]) => <option key={code} value={code}>{name}{code === "hi-IN" ? " / Hinglish" : ""}</option>)}</select>
                <button className={btn}>Start a practice call</button>
                <p className="text-xs text-slate-500">The selected project agent talks to you in this browser using the project's live facts. No phone call is made. The practice transcript is saved here without changing the real lead status or creating follow-ups.</p></form>
            </Card>
          )}
          <Card title="Follow-up">
            {(tasks ?? []).filter((t) => t.status === "open").map((t) => <div key={t.id} className="mb-2 text-sm">{t.due_at ? `Due ${dt(t.due_at)}` : "Callback, no time set"}{t.notes ? ` — ${t.notes}` : ""}</div>)}
            <form action={createCallback} className="space-y-2"><input type="hidden" name="id" value={id} />
              <input type="datetime-local" name="due_at" className={input} />
              <input name="notes" placeholder="What is it about?" className={input} />
              <button className={btnGhost}>Set a follow-up</button></form>
          </Card>
          {lead.status !== "do_not_contact" && (
            <details className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--v-surface)] px-5 py-3.5">
              <summary className="cursor-pointer text-sm font-medium text-slate-600">Does this person want no more calls?</summary>
              <p className="my-3 text-sm text-slate-600">This stops every future call to this number and cannot be undone here.</p>
              <form action={recordOptOut}><input type="hidden" name="id" value={id} /><button className={btnDanger}>Stop calls to this number</button></form>
            </details>
          )}
        </div>
      </div>
    </>
  );
}
