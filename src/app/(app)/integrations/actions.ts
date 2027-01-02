"use server";
import { randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { newApiKey } from "@/lib/api-keys";
import { decryptJson } from "@/lib/telephony/crypto";
import { graph } from "@/lib/meta";
import { ownsProject } from "@/lib/lead-intake";
import { syncSheet } from "@/lib/sheet-sync";
import { sheetCsvUrl } from "@/lib/sheet-parse";
import { WEBHOOK_EVENTS, newWebhookSecret, validWebhookUrl } from "@/lib/webhooks";

export type KeyState = { error?: string; key?: string; name?: string } | undefined;
export type HookState = { error?: string; secret?: string; url?: string } | undefined;

export async function createApiKey(_: KeyState, form: FormData): Promise<KeyState> {
  const s = await requireRole("partner_admin");
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  if (!name) return { error: "Give the key a name, for example the CRM it is for." };
  const admin = createAdminClient();
  const { count } = await admin.from("api_keys").select("id", { count: "exact", head: true }).eq("org_id", s.orgId!).is("revoked_at", null);
  if ((count ?? 0) >= 10) return { error: "You already have 10 active keys. Revoke one first." };
  const k = newApiKey();
  const { error } = await admin.from("api_keys").insert({ org_id: s.orgId!, name, key_prefix: k.prefix, key_hash: k.hash, created_by: s.userId });
  if (error) return { error: "Could not create the key. Please try again." };
  await audit(s, "api_key.create", "api_key", k.prefix, { name });
  revalidatePath("/integrations");
  return { key: k.key, name };
}

export async function revokeApiKey(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id") ?? "");
  await createAdminClient().from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("org_id", s.orgId!);
  await audit(s, "api_key.revoke", "api_key", id);
  revalidatePath("/integrations");
}

export async function addWebhook(_: HookState, form: FormData): Promise<HookState> {
  const s = await requireRole("partner_admin");
  const url = validWebhookUrl(String(form.get("url") ?? "").trim());
  if (!url) return { error: "Enter a public https:// address. Local and private addresses are not allowed." };
  const events = WEBHOOK_EVENTS.filter((e) => form.getAll("events").includes(e));
  if (events.length === 0) return { error: "Choose at least one event." };
  const admin = createAdminClient();
  const { count } = await admin.from("webhook_endpoints").select("id", { count: "exact", head: true }).eq("org_id", s.orgId!);
  if ((count ?? 0) >= 5) return { error: "You can have up to 5 webhooks. Remove one first." };
  const secret = newWebhookSecret();
  const { error } = await admin.from("webhook_endpoints").insert({ org_id: s.orgId!, url, secret, events, created_by: s.userId });
  if (error) return { error: "Could not save the webhook. Please try again." };
  await audit(s, "webhook.create", "webhook", url, { events });
  revalidatePath("/integrations");
  return { secret, url };
}

export async function removeWebhook(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id") ?? "");
  await createAdminClient().from("webhook_endpoints").delete().eq("id", id).eq("org_id", s.orgId!);
  await audit(s, "webhook.delete", "webhook", id);
  revalidatePath("/integrations");
}

/** Turn lead capture on for one connected Facebook Page: subscribe it to our app and pick the project that receives its leads. */
export async function activateMetaPage(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id") ?? "");
  const projectId = String(form.get("project_id") ?? "");
  if (!(await ownsProject(s.orgId!, projectId))) return;
  const admin = createAdminClient();
  const { data: c } = await admin.from("meta_connections").select("id, page_id, token_enc").eq("id", id).eq("org_id", s.orgId!).maybeSingle();
  if (!c) return;
  try {
    const token = decryptJson<{ token: string }>(c.token_enc).token;
    await graph(`${c.page_id}/subscribed_apps`, { token, method: "POST", params: { subscribed_fields: "leadgen" } });
    await admin.from("meta_connections").update({ project_id: projectId, active: true, last_error: null }).eq("id", c.id);
    await audit(s, "meta.activate", "meta_page", c.page_id, { project_id: projectId });
  } catch (e) {
    await admin.from("meta_connections").update({ last_error: (e instanceof Error ? e.message : "Could not turn on").slice(0, 300) }).eq("id", c.id);
  }
  revalidatePath("/integrations");
}

export async function disconnectMetaPage(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id") ?? "");
  const admin = createAdminClient();
  const { data: c } = await admin.from("meta_connections").select("id, page_id, token_enc").eq("id", id).eq("org_id", s.orgId!).maybeSingle();
  if (!c) return;
  try { await graph(`${c.page_id}/subscribed_apps`, { token: decryptJson<{ token: string }>(c.token_enc).token, method: "POST", params: { subscribed_fields: "" } }); } catch { /* token may already be revoked; still remove our copy */ }
  await admin.from("meta_connections").delete().eq("id", c.id);
  await audit(s, "meta.disconnect", "meta_page", c.page_id);
  revalidatePath("/integrations");
}

export async function addSheetImport(form: FormData) {
  const s = await requireRole("partner_admin");
  const projectId = String(form.get("project_id") ?? "");
  const url = sheetCsvUrl(String(form.get("url") ?? ""));
  const kind = form.get("kind") === "other" ? "other" : "meta";
  if (!url || !(await ownsProject(s.orgId!, projectId))) return;
  const admin = createAdminClient();
  const { count } = await admin.from("sheet_imports").select("id", { count: "exact", head: true }).eq("org_id", s.orgId!);
  if ((count ?? 0) >= 10) return;
  const { data } = await admin.from("sheet_imports").insert({ org_id: s.orgId!, project_id: projectId, name: String(form.get("name") ?? "").trim().slice(0, 80) || "Google Sheet", csv_url: url, kind, created_by: s.userId }).select("id").single();
  if (data) { await audit(s, "sheet.add", "sheet_import", data.id, { project_id: projectId }); await syncSheet(data.id); }
  revalidatePath("/integrations");
}

export async function removeSheetImport(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id") ?? "");
  await createAdminClient().from("sheet_imports").delete().eq("id", id).eq("org_id", s.orgId!);
  await audit(s, "sheet.remove", "sheet_import", id);
  revalidatePath("/integrations");
}

export async function addInboundLine(form: FormData) {
  const s = await requireRole("partner_admin");
  const projectId = String(form.get("project_id") ?? "");
  const number = String(form.get("number") ?? "").replace(/\D/g, "");
  const agent = ["riya", "arjun", "meera"].includes(String(form.get("agent"))) ? String(form.get("agent")) : "riya";
  if (number.length < 8 || number.length > 15 || !(await ownsProject(s.orgId!, projectId))) return;
  const admin = createAdminClient();
  const { count } = await admin.from("inbound_lines").select("id", { count: "exact", head: true }).eq("org_id", s.orgId!);
  if ((count ?? 0) >= 10) return;
  const { data } = await admin.from("inbound_lines").insert({ org_id: s.orgId!, project_id: projectId, number, agent, label: String(form.get("label") ?? "").trim().slice(0, 60), hook_key: randomBytes(24).toString("base64url"), created_by: s.userId }).select("id").single();
  if (data) await audit(s, "inbound.add", "inbound_line", data.id, { project_id: projectId });
  revalidatePath("/integrations");
}

export async function toggleInboundLine(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id") ?? "");
  await createAdminClient().from("inbound_lines").update({ active: form.get("active") === "1" }).eq("id", id).eq("org_id", s.orgId!);
  await audit(s, "inbound.toggle", "inbound_line", id);
  revalidatePath("/integrations");
}

export async function removeInboundLine(form: FormData) {
  const s = await requireRole("partner_admin");
  const id = String(form.get("id") ?? "");
  await createAdminClient().from("inbound_lines").delete().eq("id", id).eq("org_id", s.orgId!);
  await audit(s, "inbound.remove", "inbound_line", id);
  revalidatePath("/integrations");
}
