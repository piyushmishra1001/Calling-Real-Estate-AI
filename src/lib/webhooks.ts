import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

export const WEBHOOK_EVENTS = ["call.completed", "lead.created"] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

export const newWebhookSecret = () => "whsec_" + randomBytes(24).toString("base64url");
export const signPayload = (secret: string, timestamp: string, body: string) =>
  "sha256=" + createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");

/** Only public https addresses: stops a customer pointing a webhook at our own network. */
export function validWebhookUrl(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return null; }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".")) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split(".").map(Number);
    if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return null;
  }
  if (h.includes(":") || h.startsWith("[")) return null;
  return u.toString();
}

/** Sends one event to every active endpoint of the organisation that subscribes to it. Failures are logged, never thrown. */
export async function emitWebhook(orgId: string, event: WebhookEvent, data: Record<string, unknown>) {
  try {
    const admin = createAdminClient();
    const { data: endpoints } = await admin.from("webhook_endpoints").select("id, url, secret, events").eq("org_id", orgId).eq("active", true);
    const targets = (endpoints ?? []).filter((e) => (e.events as string[]).includes(event));
    await Promise.all(targets.map(async (e) => {
      const body = JSON.stringify({ id: crypto.randomUUID(), event, created_at: new Date().toISOString(), data });
      const ts = String(Math.floor(Date.now() / 1000));
      let status: number | null = null;
      let error: string | null = null;
      try {
        const res = await fetch(e.url, {
          method: "POST",
          redirect: "manual",
          signal: AbortSignal.timeout(8000),
          headers: { "content-type": "application/json", "x-callwale-event": event, "x-callwale-timestamp": ts, "x-callwale-signature": signPayload(e.secret, ts, body) },
          body,
        });
        status = res.status;
        if (res.status >= 300) error = `Your server answered ${res.status}`;
      } catch (err) {
        error = err instanceof Error ? err.message.slice(0, 200) : "request failed";
      }
      await admin.from("webhook_deliveries").insert({ endpoint_id: e.id, org_id: orgId, event, payload: JSON.parse(body), status, error });
      await admin.from("webhook_endpoints").update({ last_status: status, last_delivery_at: new Date().toISOString() }).eq("id", e.id);
    }));
  } catch { /* an integration problem must never break a call record */ }
}
