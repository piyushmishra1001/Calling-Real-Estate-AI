"use server";

import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { friendlyError } from "@/lib/friendly-error";
import { emailConfigured, sendEmail } from "@/lib/email";
import { CONSENT_TEXT, MAX_PER_IP_PER_HOUR, hashIp, validatePilotRequest } from "@/lib/pilot-request";

export type PilotState = { error?: string; done?: { name: string } } | undefined;

export async function requestPilot(_: PilotState, form: FormData): Promise<PilotState> {
  const name = String(form.get("name") ?? "");
  // Honeypot: real people never see this field. Pretend it worked so bots learn nothing.
  if (String(form.get("website") ?? "").trim() !== "") return { done: { name: name.split(" ")[0] || "there" } };

  const check = validatePilotRequest({ name, phone: form.get("phone"), interest: form.get("interest") });
  if (!check.ok) return { error: check.error };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  const ipHash = hashIp(ip);

  try {
    const admin = createAdminClient();
    const since = new Date(Date.now() - 3_600_000).toISOString();
    const { count } = await admin.from("pilot_requests").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since);
    if ((count ?? 0) >= MAX_PER_IP_PER_HOUR) return { error: "That is a lot of requests in a short time. Please try again in a little while." };

    const { error } = await admin.from("pilot_requests").insert({
      name: check.value.name, phone: check.value.phone, interest: check.value.interest,
      source: "website", consent_text: CONSENT_TEXT, ip_hash: ipHash,
    });
    if (error) return { error: friendlyError(error, "We could not save your request. Please try again in a minute.") };
  } catch (e) {
    return { error: friendlyError(e, "We could not save your request. Please try again in a minute.") };
  }

  const to = process.env.NOTIFY_EMAIL;
  if (to && emailConfigured()) {
    const line = `${check.value.name} · ${check.value.phone}${check.value.interest ? ` · ${check.value.interest}` : ""}`;
    void sendEmail({ to, subject: "New pilot request", text: line, html: `<p>New pilot request:</p><p>${line.replace(/[<>&]/g, "")}</p>` }).catch(() => {});
  }
  return { done: { name: check.value.name.split(" ")[0] } };
}
