import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/** AES-256-GCM for client telephony credentials. The key lives only in the server environment (TELEPHONY_ENC_KEY, 32 bytes as hex or base64). */
function key(raw = process.env.TELEPHONY_ENC_KEY ?? ""): Buffer {
  const k = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (k.length !== 32) throw new Error("TELEPHONY_ENC_KEY must be 32 bytes (64 hex characters).");
  return k;
}

export function encryptJson(value: unknown, rawKey?: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(rawKey), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return `v1.${iv.toString("base64")}.${c.getAuthTag().toString("base64")}.${enc.toString("base64")}`;
}

export function decryptJson<T = unknown>(blob: string, rawKey?: string): T {
  const [v, iv, tag, data] = blob.split(".");
  if (v !== "v1" || !iv || !tag || !data) throw new Error("Unreadable credentials.");
  const d = createDecipheriv("aes-256-gcm", key(rawKey), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8")) as T;
}
