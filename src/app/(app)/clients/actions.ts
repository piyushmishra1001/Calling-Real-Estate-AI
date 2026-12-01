"use server";

import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { inviteUser } from "@/lib/invite";

export type ClientState = { error?: string; message?: string } | undefined;

export async function inviteClient(_: ClientState, form: FormData): Promise<ClientState> {
  const s = await requireRole("partner_admin");
  const projectIds = form.getAll("project").map(String).filter(Boolean);
  if (projectIds.length === 0) return { error: "Pick at least one project for this client." };
  const email = String(form.get("email") ?? "");
  const r = await inviteUser({ orgId: s.orgId!, email, role: "client_viewer", projectIds, invitedBy: s.userId, shareLinkIfEmailFails: true });
  if (!r.ok) return { error: r.error };
  await audit(s, "client.invite", "invitation", r.invitationId, { email, projectIds });
  revalidatePath("/clients");
  if (r.link) return { message: `The email could not be sent, so send ${email} this link yourself (it works once): ${r.link}` };
  return { message: `Invitation sent to ${email}.` };
}

// Replaces the client's project list. RLS (cpa_write) also checks every project belongs to this organisation.
export async function setClientProjects(form: FormData) {
  const s = await requireRole("partner_admin");
  const userId = String(form.get("user_id"));
  const wanted = new Set(form.getAll("project").map(String));
  const supabase = await createClient();
  const { data: client } = await supabase.from("profiles").select("id").eq("id", userId).eq("role", "client_viewer").maybeSingle();
  if (!client) return;
  const { data: current } = await supabase.from("client_project_access").select("project_id").eq("user_id", userId);
  const have = new Set((current ?? []).map((r) => r.project_id));
  const add = [...wanted].filter((p) => !have.has(p));
  const remove = [...have].filter((p) => !wanted.has(p));
  if (add.length) await supabase.from("client_project_access").insert(add.map((project_id) => ({ user_id: userId, project_id, org_id: s.orgId!, granted_by: s.userId })));
  if (remove.length) await supabase.from("client_project_access").delete().eq("user_id", userId).in("project_id", remove);
  await audit(s, "client.projects", "profile", userId, { add, remove });
  revalidatePath("/clients");
}

export async function setClientActive(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id"));
  const active = String(form.get("active")) === "true";
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").update({ is_active: active }).eq("id", id).eq("role", "client_viewer").select("id").maybeSingle();
  if (!data) return;
  await audit(s, active ? "client.activate" : "client.deactivate", "profile", id);
  revalidatePath("/clients");
}
