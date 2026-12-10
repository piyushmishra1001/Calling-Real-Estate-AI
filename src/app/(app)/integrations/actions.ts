"use server";

import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { newApiKey } from "@/lib/api-keys";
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
