"use server";

import { validIndustry, propertyCategory } from "@/lib/product-industries";
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { audit, requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export type ProjectState = { error?: string; message?: string } | undefined;

/**
 * A Partner Admin adds a project for their own organisation, so a CRM customer can start adding leads at once.
 * Projects are platform records (RLS only lets the Super Admin write them), so this uses the server-only admin client
 * and only ever assigns the new project to the caller's own organisation.
 */
export async function addProject(_: ProjectState, form: FormData): Promise<ProjectState> {
  const s = await requireRole("partner_admin");
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  const location = String(form.get("location") ?? "").trim().slice(0, 120) || null;
  const developer = String(form.get("developer") ?? "").trim().slice(0, 120) || null;
  const industry = String(form.get("industry") ?? "");
  if (!validIndustry(industry)) return { error: "Choose a valid industry." };
  const category = industry === "real_estate" ? propertyCategory(form.get("category")) : `industry:${industry}`;
  const info = String(form.get("product_info") ?? "").trim().slice(0, 10000);
  if (!name) return { error: "Enter a product, service or project name." };
  if (industry !== "real_estate" && !developer) return { error: "Enter the client or brand name." };
  if (industry !== "real_estate" && info && form.get("verified") !== "on") return { error: "Confirm the manual product information is accurate, or leave it empty and upload a PDF after creation." };

  const admin = createAdminClient();
  const { data: project, error } = await admin.from("projects").insert({ name, location, developer, category, configurations:industry==="real_estate"?String(form.get("configurations")??"").split(",").map(v=>v.trim()).filter(Boolean):[], possession:industry==="real_estate"?String(form.get("possession")??"")||null:null, site_visit_address:industry==="real_estate"?String(form.get("site_visit_address")??"")||null:null, created_by: s.userId }).select("id").single();
  if (error || !project) return { error: "Could not add the project." };
  const { error: aErr } = await admin.from("project_assignments").insert({ project_id: project.id, org_id: s.orgId! });
  if (aErr) {
    await admin.from("projects").delete().eq("id", project.id);
    return { error: "Could not add the project." };
  }
  if (industry !== "real_estate" && info) {
    const facts = { product_information: info };
    const supabase = await createClient();
    const { error: kbError } = await supabase.rpc("publish_brochure_kb", { p_project: project.id, p_facts: facts, p_source: "Client-verified product information", p_hash: createHash("sha256").update(JSON.stringify(facts)).digest("hex"), p_held: {}, p_notes: {}, p_changes: {} });
    if (kbError) {
      await admin.from("projects").delete().eq("id", project.id);
      return { error: "Could not save the product knowledge. Please try again." };
    }
  }
  await audit(s, "project.create", "project", project.id, { name, industry });
  revalidatePath("/projects");
  revalidatePath("/leads/new");
  if (industry === "real_estate" || !info) redirect(`/projects/${project.id}/brochure`);
  return { message: `${name} added.` };
}

/**
 * A Partner Admin deletes one of their own projects. Only an empty project can go: if it already has leads, calling rounds,
 * calls or visits, deleting it would orphan that history, so we refuse and say what is attached. The page asks to confirm first.
 */
export async function deleteProject(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id") ?? "");
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, name").eq("id", id).maybeSingle(); // RLS: own organisation only
  if (!project) redirect("/projects");
  const admin = createAdminClient();
  const count = async (table: string) => (await admin.from(table).select("id", { count: "exact", head: true }).eq("project_id", project.id)).count ?? 0;
  const [leads, campaigns, calls, visits] = await Promise.all([count("leads"), count("campaigns"), count("calls"), count("site_visits")]);
  if (leads + campaigns + calls + visits > 0) {
    const parts = [leads && `${leads} lead${leads === 1 ? "" : "s"}`, campaigns && `${campaigns} calling round${campaigns === 1 ? "" : "s"}`, calls && `${calls} call${calls === 1 ? "" : "s"}`, visits && `${visits} visit${visits === 1 ? "" : "s"}`].filter(Boolean).join(", ");
    redirect(`/projects?notice=${encodeURIComponent(`${project.name} can’t be deleted yet: it still has ${parts}. Delete or move those first, or just edit the project instead.`)}`);
  }
  const { error } = await admin.from("projects").delete().eq("id", project.id);
  if (error) redirect(`/projects?notice=${encodeURIComponent(`Could not delete ${project.name}. Please try again.`)}`);
  await audit(s, "project.delete", "project", project.id, { name: project.name });
  revalidatePath("/projects");
  revalidatePath("/leads/new");
  redirect(`/projects?notice=${encodeURIComponent(`${project.name} deleted.`)}`);
}
