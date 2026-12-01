"use server";

import { revalidatePath } from "next/cache";
import { audit, requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { safeBrandColor, safeLogoUrl } from "@/lib/branding";

export type BrandState = { error?: string; message?: string } | undefined;

export async function saveBrand(_: BrandState, form: FormData): Promise<BrandState> {
  const s = await requireRole("partner_admin");
  const name = String(form.get("name") ?? "").trim().slice(0, 60);
  const colorRaw = String(form.get("color") ?? "").trim();
  const logoRaw = String(form.get("logo") ?? "").trim();
  const color = colorRaw ? safeBrandColor(colorRaw) : null;
  const logo = logoRaw ? safeLogoUrl(logoRaw) : null;
  if (colorRaw && !color) return { error: "Colour must look like #1a73e8." };
  if (logoRaw && !logo) return { error: "Logo must be a link starting with https://." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_org_brand", { p_org: s.orgId!, p_name: name || null, p_color: color, p_logo: logo });
  if (error) return { error: "Could not save. White label may not be enabled for your account." };
  await audit(s, "brand.update", "organization", s.orgId!, { name });
  revalidatePath("/", "layout");
  return { message: "Saved." };
}
