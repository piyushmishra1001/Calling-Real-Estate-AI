"use server";

import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { friendlyError } from "@/lib/friendly-error";
import { parseTraining } from "@/lib/training";

export type TrainState = { error?: string; message?: string } | undefined;

export async function saveTraining(_: TrainState, form: FormData): Promise<TrainState> {
  const s = await requireRole("partner_admin");
  const projectId = String(form.get("project_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return { error: "Something went wrong. Please reopen this page." };
  const parsed = parseTraining(form);
  if (!parsed.ok) return { error: parsed.error };
  const supabase = await createClient();
  const { error } = await supabase.from("agent_training").upsert(
    { org_id: s.orgId!, project_id: projectId, ...parsed.value, updated_by: s.userId, updated_at: new Date().toISOString() },
    { onConflict: "org_id,project_id" },
  );
  if (error) return { error: friendlyError(error.message) };
  await audit(s, "agent.training_update", "project", projectId, { examples: parsed.value.examples.length });
  revalidatePath(`/projects/${projectId}/training`);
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
