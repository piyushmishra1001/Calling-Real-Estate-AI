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
  const projectId = String(form.get("project_id") ?? "");
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const phone = normalizePhone(String(form.get("phone") ?? ""));
  const language = String(form.get("language") ?? "project");
  if (!projectId) back("Choose a project.");
  if (!name) back("Enter the person's name.");
  if (!phone) back("Enter a valid phone number.");

  const admin = createAdminClient();
  const { data: project } = await admin.from("projects").select("id, org_id").eq("id", projectId).maybeSingle();
  if (!project) back("That project was not found.");
  const { data: existing } = await admin.from("leads").select("id").eq("project_id", projectId).eq("phone", phone!).limit(1).maybeSingle();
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
