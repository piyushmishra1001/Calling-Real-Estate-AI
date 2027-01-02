import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/simple-form";
import { Card, Notice, PageHeader, btnGhost, input, label } from "@/components/ui";
import { CloserFields } from "@/components/closer-fields";
import { DEFAULTS, LANGS, LIMITS, minutesToTime, sameWording, savedPlans, wordingChanges } from "@/lib/training";
import { decideProposal, resetTraining, saveTraining } from "./actions";

const Field = ({ id, title, hint, children }: { id: string; title: string; hint: string; children: React.ReactNode }) => (
  <div><label className={label} htmlFor={id}>{title}</label><p className="mb-1.5 text-xs text-[var(--text-body)]">{hint}</p>{children}</div>
);

export default async function TrainingPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireRole("partner_admin");
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, name").eq("id", id).maybeSingle();
  if (!project) notFound();
  const { data: t, error: loadError } = await supabase.from("agent_training").select("*").eq("org_id", s.orgId!).eq("project_id", id).maybeSingle();
  if (loadError) return (<><PageHeader title="Train Riya" subtitle="" /><Notice tone="amber">Training is not switched on yet. Ask your admin to run the latest database update (migration 0013), then reopen this page.</Notice></>);
  // Newest first. An error only means the table is not there yet, so there is nothing to show.
  const { data: proposals } = await supabase.from("training_proposals").select("id, old_wording, new_wording, scores, status").eq("org_id", s.orgId!).eq("project_id", id).in("status", ["proposed", "applied"]).order("created_at", { ascending: false }).limit(20);
  const open = (proposals ?? []).find((p) => p.status === "proposed" && sameWording(t, p.old_wording));
  const applied = (proposals ?? []).find((p) => p.status === "applied" && sameWording(t, p.new_wording));
  const suggestion = open ?? applied;
  // The form below is keyed on the suggestions' status, so applying or undoing one reloads its fields, while an ordinary save keeps its message.
  const pct = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? `${Math.round(n * 100)}%` : "not recorded");
  const v = { ...DEFAULTS, ...(t ?? {}) };
  const examples = (Array.isArray(v.examples) ? v.examples : []) as { customer: string; riya: string }[];
  const rows = Array.from({ length: LIMITS.examples }, (_, i) => examples[i] ?? { customer: "", riya: "" }).slice(0, Math.max(3, examples.length + 1));

  return (
    <>
      <PageHeader title={`Train Riya for ${project.name}`} subtitle="Tell her how to talk, what to say about price, and when your managers are free. Write it the way you would brief a new sales executive." actions={<Link href="/projects" className={btnGhost}>Back to projects</Link>} />
      <div className="max-w-2xl space-y-6">
        <Notice tone="blue">Riya always keeps her safety rules: she only uses your approved product facts, never makes up prices, and stops calling when someone asks. What you write here shapes her style and her answers inside those rules.</Notice>
        {suggestion && (
          <Card title={open ? "Suggested wording" : "Suggested wording in use"}>
            <p className="text-sm text-[var(--text-body)]">From practice calls with AI customers, not real ones. Practice score: {pct(suggestion.scores?.before)} before, {pct(suggestion.scores?.after)} with this wording.</p>
            <dl className="my-4 space-y-3 text-sm">
              {wordingChanges(suggestion.old_wording, suggestion.new_wording).map((c) => (
                <div key={c.label}><dt className="font-medium text-[var(--text-title)]">{c.label}</dt><dd className="text-[var(--text-body)]">Before: {c.from}</dd><dd className="text-[var(--text-title)]">New: {c.to}</dd></div>
              ))}
            </dl>
            <ActionForm key={`${suggestion.id}-${suggestion.status}`} action={decideProposal} submit={open ? "Apply this wording" : "Undo"}>
              <input type="hidden" name="proposal_id" value={suggestion.id} />
              {!open && <input type="hidden" name="undo" value="1" />}
            </ActionForm>
          </Card>
        )}
        <Card>
          <ActionForm key={`form-${(proposals ?? []).map((p) => p.id + p.status).join()}`} action={saveTraining} submit="Save training">
            <input type="hidden" name="project_id" value={id} />
            <CloserFields role={v.agent_role === "closer" ? "closer" : "validator"} plans={savedPlans(v.closer_plans)} />
            <Field id="intro_line" title="First line after the customer says yes" hint="Optional. You can use {name}, {company} and {project}. Keep it short and end on an easy question. Leave empty to use the standard line.">
              <textarea id="intro_line" name="intro_line" rows={2} maxLength={LIMITS.intro_line} defaultValue={v.intro_line ?? ""} placeholder="Thanks {name}! I'm Riya from {company}, calling about your enquiry for {project}. What were you looking for?" className={input} />
            </Field>
            <Field id="tone_notes" title="How should she sound?" hint="For example: calm, friendly, confident like a senior executive. Short answers. Uses 'we', not the company name.">
              <textarea id="tone_notes" name="tone_notes" rows={3} maxLength={LIMITS.tone_notes} defaultValue={v.tone_notes ?? ""} className={input} />
            </Field>
            <Field id="dos" title="Always do" hint="One point per line or sentence. For example: ask what the customer needs before anything else; ask for a half-hour slot.">
              <textarea id="dos" name="dos" rows={4} maxLength={LIMITS.dos} defaultValue={v.dos ?? ""} className={input} />
            </Field>
            <Field id="donts" title="Never do" hint="For example: never quote percentages; never explain our full process unless asked; never ask why they want the call.">
              <textarea id="donts" name="donts" rows={4} maxLength={LIMITS.donts} defaultValue={v.donts ?? ""} className={input} />
            </Field>
            <Field id="pricing_reply" title="When the customer asks about price or fees" hint="What she should say. She will not give numbers you have not approved.">
              <textarea id="pricing_reply" name="pricing_reply" rows={3} maxLength={LIMITS.pricing_reply} defaultValue={v.pricing_reply ?? ""} placeholder="Pricing is something my team can help you with best. I can arrange a Google Meet or a phone call, which half-hour slot suits you?" className={input} />
            </Field>
            <Field id="handover_line" title="When the customer is interested" hint="What she says before arranging the manager call.">
              <textarea id="handover_line" name="handover_line" rows={3} maxLength={LIMITS.handover_line} defaultValue={v.handover_line ?? ""} placeholder="That's great! I'll quickly arrange a call with one of my managers. They'll share all the details." className={input} />
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="agent" title="Voice" hint="Riya and Meera are women, Arjun is a man. Each introduces themselves by name."><select id="agent" name="agent" defaultValue={v.agent} className={input}><option value="riya">Riya (woman)</option><option value="meera">Meera (woman, different voice)</option><option value="arjun">Arjun (man)</option></select></Field>
              <Field id="language" title="Main language" hint="English and Hindi switch automatically with the customer. Pick another language to start in it."><select id="language" name="language" defaultValue={v.language} className={input}>{LANGS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></Field>
              <Field id="meeting_options" title="How will your manager connect?" hint="Said to the customer.">
                <input id="meeting_options" name="meeting_options" maxLength={LIMITS.meeting_options} defaultValue={v.meeting_options} className={input} />
              </Field>
              <Field id="cutoff_time" title="After this time, offer tomorrow" hint="India time, like 17:30.">
                <input id="cutoff_time" name="cutoff_time" defaultValue={minutesToTime(v.cutoff_minutes)} className={input} />
              </Field>
              <Field id="hours_start" title="Managers available from (hour)" hint="0 to 23. 10 means 10 AM."><input id="hours_start" name="hours_start" type="number" min={0} max={23} defaultValue={v.hours_start} className={input} /></Field>
              <Field id="hours_end" title="Managers available until (hour)" hint="1 to 24. 19 means 7 PM."><input id="hours_end" name="hours_end" type="number" min={1} max={24} defaultValue={v.hours_end} className={input} /></Field>
            </div>

            <div>
              <div className={label}>Teach by example (optional)</div>
              <p className="mb-3 text-xs text-[var(--text-body)]">Write what a customer might say and exactly how you want Riya to reply. She will follow the same style for similar questions.</p>
              <div className="space-y-4">
                {rows.map((e, i) => (
                  <div key={i} className="grid gap-2 rounded-[10px] border border-[var(--border-subtle)] p-3">
                    <input name={`ex_customer_${i}`} aria-label={`Example ${i + 1}: customer says`} maxLength={LIMITS.customer} defaultValue={e.customer} placeholder="Customer says: what are your fees?" className={input} />
                    <input name={`ex_riya_${i}`} aria-label={`Example ${i + 1}: Riya replies`} maxLength={LIMITS.riya} defaultValue={e.riya} placeholder="Riya replies: ..." className={input} />
                  </div>
                ))}
              </div>
              <p className="mt-2 text-xs text-[var(--text-body)]">Save to add more rows (up to {LIMITS.examples}).</p>
            </div>
          </ActionForm>
        </Card>
        <Card title="Try it">
          <p className="text-sm text-[var(--text-body)]">After saving, <Link href="/leads" className="font-medium text-[var(--brand)]">click here to open your leads</Link> and start a practice call on a lead of this project. Training applies to the next call.</p>
          {t && <form action={resetTraining} className="mt-4"><input type="hidden" name="project_id" value={id} /><button className={btnGhost}>Reset to standard training</button></form>}
        </Card>
      </div>
    </>
  );
}
