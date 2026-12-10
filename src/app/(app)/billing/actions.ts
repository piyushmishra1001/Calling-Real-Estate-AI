"use server";

import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailConfigured, sendEmail } from "@/lib/email";
import { MAX_TOPUP_PAISE, paiseToInr, rupeesToPaise } from "@/lib/wallet";

export type TopupState = { error?: string; message?: string } | undefined;

/** There is no online payment gateway yet: this records the request and tells our team, who confirm payment and credit the balance. */
export async function requestTopup(_: TopupState, form: FormData): Promise<TopupState> {
  const s = await requireRole("partner_admin");
  const paise = rupeesToPaise(String(form.get("amount") ?? ""));
  if (paise == null || paise < 10_000) return { error: "Enter an amount of at least ₹100." };
  if (paise > MAX_TOPUP_PAISE) return { error: "That amount is too large. Please contact us." };
  const admin = createAdminClient();
  const { count } = await admin.from("topup_requests").select("id", { count: "exact", head: true }).eq("org_id", s.orgId!).eq("status", "pending");
  if ((count ?? 0) >= 5) return { error: "You already have 5 pending requests. We will confirm them shortly." };
  const { error } = await admin.from("topup_requests").insert({ org_id: s.orgId!, amount_paise: paise, created_by: s.userId });
  if (error) return { error: "Could not record the request. Please try again." };
  await audit(s, "wallet.topup_request", "organization", s.orgId!, { amount_paise: paise });
  const to = process.env.NOTIFY_EMAIL;
  if (to && emailConfigured()) {
    const text = `${s.orgName ?? "An organisation"} asked to add ${paiseToInr(paise)} of calling credit. Confirm payment, then credit the wallet from Client wallets.`;
    await sendEmail({ to, subject: `Top-up request: ${paiseToInr(paise)}`, text, html: `<p>${text}</p>` });
  }
  revalidatePath("/billing");
  return { message: `Request for ${paiseToInr(paise)} sent. Our team will share payment details and credit your balance once paid.` };
}
