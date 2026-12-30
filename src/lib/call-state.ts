export type LiveState = "dialling" | "talking" | "done" | "not_answered" | "rejected" | "failed";

/** Where one call stands, in plain words. "initiated" means placed but not picked up; "in_progress" means the voice session started, so the phone was answered. */
export function liveState(call: { status: string; connected: boolean; outcome: unknown }): { state: LiveState; cause: string } {
  const o = (call.outcome ?? {}) as Record<string, unknown>;
  const f = (o.carrier_fields ?? {}) as Record<string, unknown>;
  const cause = String(f.HangupCause ?? o.carrier_error ?? "").slice(0, 60);
  let state: LiveState;
  if (call.status === "failed" || o.error === "carrier_refused") state = "failed";
  else if (call.status === "initiated" || call.status === "ringing") state = "dialling";
  else if (call.status === "in_progress") state = "talking";
  else if (call.connected || call.status === "completed") state = "done";
  else if (/REJECT/i.test(cause)) state = "rejected";
  else state = "not_answered";
  return { state, cause };
}
