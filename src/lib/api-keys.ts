import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const KEY_PREFIX = "cw_live_";
export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

/** A new secret key. The plaintext is shown once; only its SHA-256 hash is stored. */
export function newApiKey() {
  const key = KEY_PREFIX + randomBytes(24).toString("base64url");
  return { key, hash: hashKey(key), prefix: key.slice(0, KEY_PREFIX.length + 4) };
}

/** Resolves "Authorization: Bearer cw_live_…" to an organisation, or null. Never reveals why it failed. */
export async function authenticateApiKey(req: Request): Promise<{ orgId: string; keyId: string } | null> {
  const m = /^Bearer\s+(cw_live_[A-Za-z0-9_-]{20,})$/.exec(req.headers.get("authorization") ?? "");
  if (!m) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("api_keys").select("id, org_id").eq("key_hash", hashKey(m[1])).is("revoked_at", null).maybeSingle();
  if (!data) return null;
  void admin.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id).then(() => {});
  return { orgId: data.org_id, keyId: data.id };
}
