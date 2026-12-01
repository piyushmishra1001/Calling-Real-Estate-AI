import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { ActionForm } from "@/components/simple-form";
import { Card, PageHeader, input, label } from "@/components/ui";
import { saveBrand } from "./actions";

export default async function BrandingPage() {
  const s = await requireRole("partner_admin");
  const supabase = await createClient();
  const { data: o, error } = await supabase.from("organizations").select("white_label_enabled, brand_name, brand_color, brand_logo_url").eq("id", s.orgId!).maybeSingle();
  if (error || !o?.white_label_enabled) notFound();
  return (
    <>
      <PageHeader title="Branding" subtitle="Your name, colour and logo across the app that you and your clients see." />
      <div className="max-w-xl"><Card>
        <ActionForm action={saveBrand} submit="Save branding">
          <div><label className={label} htmlFor="name">Brand name</label><input id="name" name="name" defaultValue={o.brand_name ?? ""} className={input} /></div>
          <div><label className={label} htmlFor="color">Brand colour</label><input id="color" name="color" defaultValue={o.brand_color ?? ""} placeholder="#1a73e8" className={input} /></div>
          <div><label className={label} htmlFor="logo">Logo link (https)</label><input id="logo" name="logo" defaultValue={o.brand_logo_url ?? ""} className={input} /></div>
        </ActionForm>
      </Card></div>
    </>
  );
}
