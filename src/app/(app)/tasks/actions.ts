"use server";

import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Stops one upcoming call back or reminder. The follow-up itself stays on the list for the team. */
export async function cancelScheduledCall(form: FormData) {
  const s = await requireRole("partner_admin", "partner_employee");
  const id = String(form.get("id") ?? "");
  // Read with the person's own access first: if they cannot see it, they cannot cancel it.
  const { data: row } = await (await createClient()).from("scheduled_calls").select("id, org_id").eq("id", id).maybeSingle();
  if (!row) return;
  await createAdminClient().from("scheduled_calls").update({ state: "cancelled", last_result: "cancelled_by_team" }).eq("id", row.id).eq("state", "pending");
  await audit(s, "scheduled_call.cancel", "scheduled_call", row.id);
  revalidatePath("/tasks");
}
