"use server";

import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/friendly-error";
import { isMissingColumnOrTable, parseCloser, parseTraining, sameWording, wordingOf } from "@/lib/training";

export type TrainState = { error?: string; message?: string } | undefined;

export async function saveTraining(_: TrainState, form: FormData): Promise<TrainState> {
  const s = await requireRole("partner_admin");
  const projectId = String(form.get("project_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return { error: "Something went wrong. Please reopen this page." };
  const parsed = parseTraining(form);
  if (!parsed.ok) return { error: parsed.error };
  const closer = parseCloser(form);
  if (!closer.ok) return { error: closer.error };
  const supabase = await createClient();
  const row = { org_id: s.orgId!, project_id: projectId, ...parsed.value, updated_by: s.userId, updated_at: new Date().toISOString() };
  const save = (values: object) => supabase.from("agent_training").upsert(values, { onConflict: "org_id,project_id" });
  let { error } = await save({ ...row, ...closer.value });
  // Before migration 0034 the closer columns do not exist: everything else still saves.
  const noCloser = isMissingColumnOrTable(error);
  if (noCloser) ({ error } = await save(row));
  if (error) return { error: friendlyError(error.message) };
  await audit(s, "agent.training_update", "project", projectId, { examples: parsed.value.examples.length, ...(noCloser ? {} : { role: closer.value.agent_role, plans: closer.value.closer_plans.length }) });
  revalidatePath(`/projects/${projectId}/training`);
  if (closer.value.agent_role === "closer") {
    if (noCloser) return { message: "Saved, except the Closer role: it needs the latest database update. Until then she works as a validator." };
    if (!closer.value.closer_plans.length) return { message: "Saved. Add at least one plan to use the Closer role. Until then she works as a validator." };
  }
  return { message: "Saved. Riya uses this on her next call." };
}

export async function resetTraining(form: FormData) {
  const s = await requireRole("partner_admin");
  const projectId = String(form.get("project_id") ?? "");
  const supabase = await createClient();
  await supabase.from("agent_training").delete().eq("org_id", s.orgId!).eq("project_id", projectId);
  await audit(s, "agent.training_reset", "project", projectId, {});
  revalidatePath(`/projects/${projectId}/training`);
}

/** Apply or undo one wording suggestion from the practice run. Only the five style fields can change, and only if they are still what the suggestion expects. */
export async function decideProposal(_: TrainState, form: FormData): Promise<TrainState> {
  const s = await requireRole("partner_admin");
  const id = String(form.get("proposal_id") ?? "");
  const undo = form.get("undo") === "1";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Something went wrong. Please reopen this page." };
  const supabase = await createClient();
  const { data: p, error: readError } = await supabase.from("training_proposals").select("id, project_id, old_wording, new_wording, status").eq("id", id).eq("org_id", s.orgId!).maybeSingle();
  if (readError) return { error: friendlyError(readError.message) };
  if (!p || p.status !== (undo ? "applied" : "proposed")) return { error: "This suggestion was already handled. Please reopen this page." };
  const { data: t, error: trainingError } = await supabase.from("agent_training").select("tone_notes, dos, donts, handover_line, examples, updated_at").eq("org_id", s.orgId!).eq("project_id", p.project_id).maybeSingle();
  if (trainingError) return { error: friendlyError(trainingError.message) };
  const [from, to] = undo ? [p.new_wording, p.old_wording] : [p.old_wording, p.new_wording];
  if (!sameWording(t, from)) return { error: "The training was edited since this suggestion was made, so nothing was changed." };

  const values = { ...wordingOf(to), updated_by: s.userId, updated_at: new Date().toISOString() };
  const { data: saved, error } = t
    ? await supabase.from("agent_training").update(values).eq("org_id", s.orgId!).eq("project_id", p.project_id).eq("updated_at", t.updated_at).select("project_id")
    : await supabase.from("agent_training").insert({ org_id: s.orgId!, project_id: p.project_id, ...values }).select("project_id");
  if (error) return { error: friendlyError(error.message) };
  if (!saved?.length) return { error: "The training was edited a moment ago, so nothing was changed. Please reopen this page." };
  const { error: statusError } = await supabase.from("training_proposals").update({ status: undo ? "undone" : "applied", decided_by: s.userId, decided_at: new Date().toISOString() }).eq("id", p.id);
  if (statusError) return { error: friendlyError(statusError.message) };
  await audit(s, undo ? "agent.proposal_undo" : "agent.proposal_apply", "project", p.project_id, { proposal_id: p.id });
  revalidatePath(`/projects/${p.project_id}/training`);
  return { message: undo ? "Undone. The earlier wording is back from the next call." : "Applied. She uses the new wording from the next call." };
}
