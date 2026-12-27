"use server";

import { LANGS } from "@/lib/training";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, requireCalling } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { validateWindow } from "@/lib/campaign-safety";
import { startCampaignCore } from "@/lib/campaign-start";

export type CampaignState = { error?: string; message?: string; blockers?: string[] } | undefined;

export async function createCampaign(_: CampaignState, form: FormData): Promise<CampaignState> {
  const s = await requireCalling("partner_admin");
  const name = String(form.get("name") ?? "").trim();
  const projectId = String(form.get("project_id") ?? "");
  const start = String(form.get("window_start") ?? "10:00");
  const end = String(form.get("window_end") ?? "19:00");
  const retries = Math.min(3, Math.max(0, Number(form.get("max_retries") ?? 1) || 0));
  const concurrency = Math.min(20, Math.max(1, Number(form.get("concurrency") ?? 1) || 1));
  const autoEnroll = form.get("auto_enroll") === "on";
  const language = String(form.get("language") ?? "project");
  if (language !== "project" && !LANGS.some(([code]) => code === language)) return { error: "Choose one of the listed languages." };
  if (!name) return { error: "Give the campaign a name." };
  if (!projectId) return { error: "Choose a project." };
  const windowError = validateWindow(start, end);
  if (windowError) return { error: windowError };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("campaigns")
    .insert({ org_id: s.orgId!, project_id: projectId, name, window_start: start, window_end: end, max_retries: retries, concurrency, auto_enroll: autoEnroll, language, auto_callback: form.get("auto_callback") === "yes", auto_reminder: form.get("auto_reminder") === "yes", created_by: s.userId })
    .select("id")
    .single();
  if (error || !data) return { error: "Could not create the campaign. Is the project assigned to your organisation?" };
  await audit(s, "campaign.create", "campaign", data.id, { name, projectId });
  redirect(`/campaigns/${data.id}`);
}

/** Runs every pre-start safety check on the server. Nothing here places a call. */
export async function startCampaign(form: FormData) {
  const s = await requireCalling("partner_admin");
  const id = String(form.get("id"));
  const supabase = await createClient();
  const r = await startCampaignCore(s, supabase, id);
  if (!r.ok) redirect(`/campaigns/${id}?blocked=${encodeURIComponent(r.blockers.join(" | "))}`);
  revalidatePath(`/campaigns/${id}`);
  revalidatePath("/campaigns");
}

export async function setCampaignStatus(form: FormData) {
  const s = await requireCalling("partner_admin");
  const id = String(form.get("id"));
  const to = String(form.get("to"));
  if (!["paused", "running", "stopped"].includes(to)) return;
  const supabase = await createClient();
  const { data: c } = await supabase.from("campaigns").select("status").eq("id", id).maybeSingle();
  if (!c) return;
  // Resuming re-runs every safety check via startCampaign; here we only allow pause and stop directly.
  if (to === "running") return startCampaign(form);
  if (c.status === "stopped" || c.status === "completed") return;
  await supabase.from("campaigns").update({ status: to, ...(to === "stopped" ? { stopped_by: s.userId } : {}) }).eq("id", id);
  if (to === "stopped") {
    const { data: queued } = await supabase.from("campaign_leads").select("lead_id").eq("campaign_id", id).eq("state", "queued");
    const ids = (queued ?? []).map((q) => q.lead_id);
    if (ids.length) await supabase.from("leads").update({ status: "new" }).in("id", ids).eq("status", "queued");
    await supabase.from("campaign_leads").update({ state: "cancelled" }).eq("campaign_id", id).eq("state", "queued");
  }
  await audit(s, `campaign.${to}`, "campaign", id);
  revalidatePath(`/campaigns/${id}`);
  revalidatePath("/campaigns");
}
