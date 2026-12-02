import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSession, type Role } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { Notice, btnGhost } from "@/components/ui";
import { Nav } from "@/components/nav";
import { DEFAULT_BRAND_NAME, readableOn, safeBrandColor, safeLogoUrl } from "@/lib/branding";

const NAV: { href: string; label: string; icon: string; roles: Role[]; calling?: boolean }[] = [
  { href: "/portal", icon: "ri-dashboard-line", label: "My projects", roles: ["client_viewer"] },
  { href: "/dashboard", icon: "ri-dashboard-line", label: "Dashboard", roles: ["super_admin", "partner_admin", "partner_employee"] },
  { href: "/approvals", icon: "ri-checkbox-circle-line", label: "Approvals", roles: ["super_admin", "partner_admin", "partner_employee"] },
  { href: "/leads", icon: "ri-user-search-line", label: "Leads", roles: ["partner_admin", "partner_employee"] },
  { href: "/insights", icon: "ri-bar-chart-2-line", label: "Insights", roles: ["partner_admin", "partner_employee"] },
  { href: "/visits", icon: "ri-map-pin-time-line", label: "Site visits", roles: ["partner_admin", "partner_employee"] },
  { href: "/tasks", icon: "ri-phone-line", label: "Follow-ups", roles: ["partner_admin", "partner_employee"] },
  { href: "/projects", icon: "ri-building-line", label: "Projects", roles: ["partner_admin", "partner_employee"] },
  { href: "/campaigns", icon: "ri-megaphone-line", label: "Campaigns", roles: ["partner_admin"], calling: true },
  { href: "/team", icon: "ri-team-line", label: "Team", roles: ["partner_admin"] },
  { href: "/usage", icon: "ri-bar-chart-2-line", label: "Usage", roles: ["partner_admin", "super_admin"], calling: true },
  { href: "/clients", icon: "ri-user-shared-line", label: "Client access", roles: ["partner_admin"] },
  { href: "/branding", icon: "ri-palette-line", label: "Branding", roles: ["partner_admin"] },
  { href: "/admin/partners", icon: "ri-community-line", label: "Partners", roles: ["super_admin"] },
  { href: "/admin/projects", icon: "ri-building-line", label: "Projects", roles: ["super_admin"] },
  { href: "/admin/calling", icon: "ri-customer-service-2-line", label: "Calling & campaigns", roles: ["super_admin"] },
  { href: "/admin/audit", icon: "ri-file-list-3-line", label: "Audit log", roles: ["super_admin"] },
];

const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin",
  partner_admin: "Partner Admin",
  partner_employee: "Employee",
  client_viewer: "Client",
};

export default async function AppLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const [session, { data: settings }] = await Promise.all([
    getSession(),
    supabase.from("platform_settings").select("calling_kill_switch").eq("id", 1).maybeSingle(),
  ]);
  if (!session) redirect("/login?reason=no-access");
  // Branding is read on its own so the app keeps working before the white-label migration has been applied.
  let brand = { name: null as string | null, color: null as string | null, logo: null as string | null, hide: false, enabled: false };
  if (session.orgId) {
    const { data: o, error } = await supabase.from("organizations").select("brand_name, brand_color, brand_logo_url, hide_powered_by, white_label_enabled").eq("id", session.orgId).maybeSingle();
    if (!error && o) brand = { name: o.brand_name, color: safeBrandColor(o.brand_color), logo: safeLogoUrl(o.brand_logo_url), hide: !!o.hide_powered_by, enabled: !!o.white_label_enabled };
  }
  const links = NAV.filter((n) => n.roles.includes(session.role) && (!n.calling || session.callingEnabled) && (n.href !== "/branding" || brand.enabled));

  return (
    <div
      className="flex min-h-screen flex-col md:flex-row"
      style={brand.color ? ({ "--brand": brand.color, "--brand-soft": `color-mix(in srgb, ${brand.color} 12%, white)`, "--brand-ink": readableOn(brand.color) } as React.CSSProperties) : undefined}
    >
      <aside className="border-b border-[var(--border-default)] bg-white md:sticky md:top-0 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:border-b-0 md:border-r">
        <div className="px-5 py-5">
          {brand.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={brand.logo} alt={brand.name ?? session.orgName ?? DEFAULT_BRAND_NAME} className="mb-1 h-9 w-auto max-w-[180px] object-contain" />
          ) : (
            <div className="text-lg font-semibold tracking-tight text-[var(--brand)]">{brand.name ?? DEFAULT_BRAND_NAME}</div>
          )}
          <div className="mt-0.5 truncate text-xs text-[var(--text-body)]">{brand.name || brand.logo ? (brand.name ? session.orgName : null) : session.orgName ?? "Platform"}</div>
        </div>
        <Nav items={links.map(({ href, label, icon }) => ({ href, label, icon }))} />
        <div className="mt-auto hidden border-t border-[var(--border-subtle)] p-4 md:block">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-sm font-semibold text-[var(--brand)]" aria-hidden="true">
              {(session.fullName ?? session.email).trim().charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-[var(--text-title)]">{session.fullName ?? session.email}</div>
              <div className="text-xs text-[var(--text-body)]">{ROLE_LABEL[session.role]}</div>
            </div>
          </div>
          <form action={signOut} className="mt-3"><button className={btnGhost + " w-full"}>Sign out</button></form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-10 md:py-8"><div className="mx-auto w-full max-w-[1216px]">
        {settings?.calling_kill_switch && (
          <div className="mb-4"><Notice tone="red">Calling is paused platform-wide by LeadPilot. No AI calls will be placed until it is lifted.</Notice></div>
        )}
        {children}
        <form action={signOut} className="mt-8 md:hidden"><button className={btnGhost}>Sign out</button></form>
        {!brand.hide && session.role !== "super_admin" && brand.enabled && <p className="mt-8 text-xs text-[var(--text-body)]">Powered by {DEFAULT_BRAND_NAME}</p>}
      </div></main>
    </div>
  );
}
