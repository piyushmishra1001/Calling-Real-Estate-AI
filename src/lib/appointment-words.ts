import type { SupabaseClient } from "@supabase/supabase-js";
import { industryOfCategory, profileFor } from "./industry-profiles";

export type ApptWords = { name: string; plural: string; lower: string; lowerPlural: string; done: string; didNotCome: string; any: boolean };

const GENERIC: ApptWords = { name: "Appointment", plural: "Appointments", lower: "appointment", lowerPlural: "appointments", done: "Attended", didNotCome: "Did not come", any: true };

/** The word for "visit" across an organisation's projects: the shared noun when all agree, otherwise Appointment. */
export function apptWordsFor(categories: (string | null | undefined)[]): ApptWords {
  const set = new Map<string, ReturnType<typeof profileFor>>();
  for (const c of categories) { const p = profileFor(industryOfCategory(c)); if (p.appointment) set.set(p.appointment.name, p); }
  if (categories.length === 0) { const a = profileFor("real_estate").appointment!; return fromAppt(a); }
  if (set.size === 0) return { ...GENERIC, any: false };
  if (set.size === 1) return fromAppt([...set.values()][0].appointment!);
  return GENERIC;
}

function fromAppt(a: { name: string; plural: string; done: string; didNotCome: string }): ApptWords {
  return { name: a.name, plural: a.plural, lower: a.name.toLowerCase(), lowerPlural: a.plural.toLowerCase(), done: a.done, didNotCome: a.didNotCome, any: true };
}

export async function loadApptWords(supabase: SupabaseClient): Promise<ApptWords> {
  const { data } = await supabase.from("projects").select("category").limit(500);
  return apptWordsFor((data ?? []).map((p) => p.category as string | null));
}
