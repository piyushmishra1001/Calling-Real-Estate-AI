"use server";

import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { inviteUser } from "@/lib/invite";
import { createAdminClient } from "@/lib/supabase/admin";

export type TeamState = { error?: string; message?: string } | undefined;

export async function inviteEmployee(_: TeamState, form: FormData): Promise<TeamState> {
  const s = await requireRole("partner_admin");
  const supabase = await createClient();
  const [{ count: used }, { data: ent }] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("is_active", true).neq("role", "client_viewer"),
    supabase.from("org_entitlements").select("seats").eq("org_id", s.orgId!).maybeSingle(),
  ]);
  if (ent && (used ?? 0) >= ent.seats) return { error: `Your plan includes ${ent.seats} seats and all are in use. Ask CallWale to upgrade.` };

  const email = String(form.get("email") ?? "");
  const r = await inviteUser({ orgId: s.orgId!, email, role: "partner_employee", invitedBy: s.userId, shareLinkIfEmailFails: true });
  if (!r.ok) return { error: r.error };
  await audit(s, "team.invite", "invitation", r.invitationId, { email, role: "partner_employee" });
  revalidatePath("/team");
  if (r.link) return { message: `We could not email ${email}. Send them this link yourself: ${r.link}` };
  return { message: `Invitation sent to ${email}.` };
}

/** Lets a signed-in person set the name shown in greetings and on their leads. */
export async function updateMyName(_: TeamState, form: FormData): Promise<TeamState> {
  const s = await requireRole("partner_admin", "partner_employee");
  const name = String(form.get("full_name") ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (name.length < 2) return { error: "Enter your name." };
  // Only this person's own row, chosen from the session, never from the form.
  const { error } = await createAdminClient().from("profiles").update({ full_name: name }).eq("id", s.userId);
  if (error) return { error: "Could not save your name. Please try again." };
  revalidatePath("/", "layout");
  return { message: "Saved." };
}

export async function setEmployeeActive(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id"));
  const active = String(form.get("active")) === "true";
  if (id === s.userId) return; // cannot deactivate yourself
  const supabase = await createClient();
  // RLS limits this to employees of the caller's own organisation.
  const { data, error } = await supabase.from("profiles").update({ is_active: active }).eq("id", id).eq("role", "partner_employee").select("id").maybeSingle();
  if (error || !data) return;
  await audit(s, active ? "team.activate" : "team.deactivate", "profile", id);
  revalidatePath("/team");
}
