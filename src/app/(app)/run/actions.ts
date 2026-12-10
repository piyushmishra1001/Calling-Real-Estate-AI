"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { audit, requireCalling, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { startCampaignCore } from "@/lib/campaign-start";
import { validIndustry } from "@/lib/product-industries";
import { AGENTS } from "@/lib/training";
import { validateWindow } from "@/lib/campaign-safety";

export type NewProject = { ok: true; id: string; name: string; needsBrochure: boolean } | { ok: false; error: string };

/** Quick project for the Start calling flow. Real estate still needs a brochure PDF afterwards; other industries need the facts the agent may use. */
export async function addProjectInline(form: FormData): Promise<NewProject> {
  const s = await requireRole("partner_admin");
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const brand = String(form.get("brand") ?? "").trim().slice(0, 120) || null;
  const industry = String(form.get("industry") ?? "");
  const info = String(form.get("info") ?? "").trim().slice(0, 10000);
  if (!name) return { ok: false, error: "Enter a project or product name." };
  if (!validIndustry(industry)) return { ok: false, error: "Choose an industry." };
  const realEstate = industry === "real_estate";
  if (!realEstate && !brand) return { ok: false, error: "Enter the company or brand name the agent will speak for." };
  if (!realEstate && !info) return { ok: false, error: "Tell the agent what it may say: your offer, prices, eligibility, hours. It will not invent facts." };
  if (!realEstate && form.get("verified") !== "on") return { ok: false, error: "Please confirm the information is accurate." };

  const admin = createAdminClient();
  const { data: project, error } = await admin.from("projects").insert({ name, developer: brand, category: realEstate ? "industry:real_estate" : `industry:${industry}` }).select("id").single();
  if (error || !project) return { ok: false, error: "Could not add the project." };
  const { error: aErr } = await admin.from("project_assignments").insert({ project_id: project.id, org_id: s.orgId! });
  if (aErr) { await admin.from("projects").delete().eq("id", project.id); return { ok: false, error: "Could not add the project." }; }
  if (!realEstate) {
    const facts = { product_information: info };
    const supabase = await createClient();
    const { error: kbError } = await supabase.rpc("publish_brochure_kb", { p_project: project.id, p_facts: facts, p_source: "Client-verified product information", p_hash: createHash("sha256").update(JSON.stringify(facts)).digest("hex"), p_held: {}, p_notes: {}, p_changes: {} });
    if (kbError) { await admin.from("projects").delete().eq("id", project.id); return { ok: false, error: "Could not save the product information. Please try again." }; }
  }
  await audit(s, "project.create", "project", project.id, { name, industry, via: "run" });
  revalidatePath("/run"); revalidatePath("/projects");
  return { ok: true, id: project.id, name, needsBrochure: realEstate };
}

export type RunState = { error?: string; blockers?: string[]; campaignId?: string; queued?: number } | undefined;

/** Save the agent for the project, create the calling round, and run every safety check before queueing. */
export async function startCalling(_: RunState, form: FormData): Promise<RunState> {
  const s = await requireCalling("partner_admin");
  const projectId = String(form.get("project_id") ?? "");
  const agent = String(form.get("agent") ?? "");
  const start = String(form.get("window_start") ?? "10:00");
  const end = String(form.get("window_end") ?? "19:00");
  const concurrency = Math.min(20, Math.max(1, Number(form.get("concurrency") ?? 2) || 2));
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return { error: "Choose a project first." };
  if (!(AGENTS as readonly string[]).includes(agent)) return { error: "Choose an agent." };
  const windowError = validateWindow(start, end);
  if (windowError) return { error: windowError };

  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, name").eq("id", projectId).maybeSingle();
  if (!project) return { error: "That project is not assigned to your organisation." };

  const { error: tErr } = await supabase.from("agent_training").upsert({ org_id: s.orgId!, project_id: projectId, agent, updated_by: s.userId, updated_at: new Date().toISOString() }, { onConflict: "org_id,project_id" });
  if (tErr) return { error: "Could not save the agent choice. Please try again." };

  const stamp = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  const { data: c, error } = await supabase.from("campaigns").insert({ org_id: s.orgId!, project_id: projectId, name: `${project.name} · ${stamp}`, window_start: start, window_end: end, max_retries: 1, concurrency, created_by: s.userId }).select("id").single();
  if (error || !c) return { error: "Could not create the calling round." };
  await audit(s, "campaign.create", "campaign", c.id, { projectId, agent, via: "run" });

  const r = await startCampaignCore(s, supabase, c.id);
  revalidatePath("/campaigns");
  if (!r.ok) return { blockers: r.blockers, campaignId: c.id };
  return { campaignId: c.id, queued: r.queued };
}
