"use server";

import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured, sendEmail } from "@/lib/email";
import { CONSENT_TEXT, MAX_PER_IP_PER_HOUR, hashIp, validatePilotRequest } from "@/lib/pilot-request";

// Channels a demo request can be credited to (from ?utm_source=). Anything else counts as "website".
const SOURCES = new Set(["cold_email", "linkedin", "instagram", "youtube", "quora", "facebook", "google_business", "indiamart", "justdial", "blog"]);

export type PilotState = { error?: string; done?: { name: string } } | undefined;

export async function requestPilot(_: PilotState, form: FormData): Promise<PilotState> {
  const name = String(form.get("name") ?? "");
  // Honeypot: real people never see this field. Pretend it worked so bots learn nothing.
  if (String(form.get("website") ?? "").trim() !== "") return { done: { name: name.split(" ")[0] || "there" } };

  const check = validatePilotRequest({ name, phone: form.get("phone"), interest: form.get("interest") });
  if (!check.ok) return { error: check.error };

  const rawSource = String(form.get("source") ?? "").trim().toLowerCase();
  const source = SOURCES.has(rawSource) ? rawSource : "website";

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "unknown";
  const ipHash = hashIp(ip);

  const line = `${check.value.name} · ${check.value.phone}${check.value.interest ? ` · ${check.value.interest}` : ""}${source !== "website" ? ` · via ${source}` : ""}`;
  const notify = process.env.NOTIFY_EMAIL;
  let saved = false;
  try {
    const admin = createAdminClient();
    const since = new Date(Date.now() - 3_600_000).toISOString();
    const { count } = await admin.from("pilot_requests").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", since);
    if ((count ?? 0) >= MAX_PER_IP_PER_HOUR) return { error: "That is a lot of requests in a short time. Please try again in a little while." };

    const { error } = await admin.from("pilot_requests").insert({
      name: check.value.name, phone: check.value.phone, interest: check.value.interest,
      source, consent_text: CONSENT_TEXT, ip_hash: ipHash,
    });
    if (error) console.error("[pilot_requests] insert failed:", error.message);
    else saved = true;
  } catch (e) {
    console.error("[pilot_requests] save failed:", e instanceof Error ? e.message : e);
  }

  if (!saved) {
    // The database is not reachable or not set up. Do not lose the lead: send it by email if we can, otherwise tell the visitor honestly.
    // Visitors never see internal setup messages.
    let mailed = false;
    if (notify && emailConfigured()) {
      const r = await sendEmail({ to: notify, subject: "New demo request (not saved to database)", text: line, html: `<p>New demo request (database save failed):</p><p>${line.replace(/[<>&]/g, "")}</p>` });
      mailed = r.ok;
    }
    if (!mailed) return { error: "Sorry, we could not send your request just now. Please try again in a few minutes." };
    return { done: { name: check.value.name.split(" ")[0] } };
  }

  if (notify && emailConfigured()) {
    void sendEmail({ to: notify, subject: "New pilot request", text: line, html: `<p>New pilot request:</p><p>${line.replace(/[<>&]/g, "")}</p>` }).catch(() => {});
  }
  return { done: { name: check.value.name.split(" ")[0] } };
}
