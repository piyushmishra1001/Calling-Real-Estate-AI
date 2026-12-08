import { signBody } from "@/lib/voice/worker-events";

/** Registers one call's context with the voice worker (signed) and returns its one-time stream token. */
export async function registerWithWorker(session: Record<string, unknown>): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const base = (process.env.VOICE_WORKER_URL ?? "").replace(/\/$/, "");
  const secret = process.env.VOICE_WORKER_SECRET ?? "";
  if (!base || !secret) return { ok: false, error: "voice worker address or secret missing" };
  const body = JSON.stringify(session);
  const ts = String(Math.floor(Date.now() / 1000));
  try {
    const res = await fetch(`${base}/v1/calls`, { method: "POST", headers: { "content-type": "application/json", "x-timestamp": ts, "x-signature": signBody(secret, ts, body) }, body, cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return { ok: false, error: `voice worker refused (${res.status})` };
    const token = String(((await res.json()) as { token?: string }).token ?? "");
    return token ? { ok: true, token } : { ok: false, error: "voice worker returned no token" };
  } catch {
    return { ok: false, error: "voice worker did not respond" };
  }
}
