"use server";

import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type EditState = { error?: string; message?: string } | undefined;

/** A Partner Admin corrects the details of one of their own projects (company name, location, visit address...). Riya uses the new details on the next call. */
export async function updateProject(_: EditState, form: FormData): Promise<EditState> {
  const s = await requireRole("partner_admin");
  const id = String(form.get("project_id") ?? "");
  const supabase = await createClient();
  // RLS only returns projects assigned to this organisation, so this is also the ownership check.
  const { data: mine } = await supabase.from("projects").select("id, category").eq("id", id).maybeSingle();
  if (!mine) return { error: "Project not found." };
  const name = String(form.get("name") ?? "").trim().slice(0, 120);
  if (!name) return { error: "Enter the product, service or project name." };
  const developer = String(form.get("developer") ?? "").trim().slice(0, 120) || null;
  const generic = String(mine.category ?? "").startsWith("industry:");
  if (generic && !developer) return { error: "Enter the client or brand name." };
  const patch: Record<string, unknown> = { name, developer, location: String(form.get("location") ?? "").trim().slice(0, 120) || null };
  if (!generic) {
    patch.configurations = String(form.get("configurations") ?? "").split(",").map((v) => v.trim()).filter(Boolean).slice(0, 20);
    patch.possession = String(form.get("possession") ?? "").trim().slice(0, 120) || null;
    patch.site_visit_address = String(form.get("site_visit_address") ?? "").trim().slice(0, 300) || null;
  }
  const { error } = await createAdminClient().from("projects").update(patch).eq("id", id);
  if (error) return { error: "Could not save the changes." };
  await audit(s, "project.update", "project", id, { name, developer });
  revalidatePath("/projects");
  revalidatePath(`/projects/${id}/edit`);
  return { message: "Saved. Riya will use these details from the next call." };
}
