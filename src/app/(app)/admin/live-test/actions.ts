"use server";

import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhone } from "@/lib/phone";
import { startTestCall } from "../../leads/actions";

const back = (msg: string): never => redirect(`/admin/live-test?error=${encodeURIComponent(msg)}`);

/** Live test from four fields: project, person's name, language, number. Finds or creates the test lead in that project, then starts the browser call. No phone call is made. */
export async function startLiveTest(form: FormData) {
  await requireRole("super_admin");
  const [projectId, orgId] = String(form.get("project_id") ?? "").split("|");
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const phone = normalizePhone(String(form.get("phone") ?? ""));
  const language = String(form.get("language") ?? "project");
  if (!projectId || !orgId) back("Choose a project.");
  if (!name) back("Enter the person's name.");
  if (!phone) back("Enter a valid phone number.");

  const admin = createAdminClient();
  const { data: project } = await admin.from("project_assignments").select("project_id, org_id").eq("project_id", projectId).eq("org_id", orgId).maybeSingle();
  if (!project) back("That project is not assigned to that client.");
  const { data: existing } = await admin.from("leads").select("id").eq("org_id", orgId).eq("project_id", projectId).eq("phone", phone!).limit(1).maybeSingle();
  let leadId = existing?.id as string | undefined;
  if (leadId) {
    await admin.from("leads").update({ name }).eq("id", leadId);
  } else {
    const { data: created, error } = await admin.from("leads").insert({ org_id: project!.org_id, project_id: projectId, name, phone: phone!, source: "live_test", notes: "Added by the platform owner for a live test." }).select("id").single();
    if (error || !created) back("Could not set up the test. Try again.");
    leadId = created!.id;
  }
  const f = new FormData();
  f.set("id", leadId!); f.set("language", language); f.set("from", "admin");
  return startTestCall(f);
}
