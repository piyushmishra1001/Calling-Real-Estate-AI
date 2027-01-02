import type { Metadata } from "next";
import { CRM_ONLY_PATHS } from "@/lib/plans";
export const metadata: Metadata = { robots: { index: false, follow: false } };

import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getSession, type Role } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../(auth)/actions";
import { Notice, btnGhost, btnRow } from "@/components/ui";
import { MobileNav, Nav, TopBar } from "@/components/nav";
import { Reminders } from "@/components/reminders";
import { Mark } from "@/components/site/Mark";
import { loadApptWords } from "@/lib/appointment-words";
import { DEFAULT_BRAND_NAME, readableOn, safeBrandColor, safeLogoUrl } from "@/lib/branding";

type NavDef = { href: string; label: string; icon: string; roles: Role[]; group: string; primary?: boolean; calling?: boolean };
const STAFF: Role[] = ["partner_admin", "partner_employee"];
const NAV: NavDef[] = [
  { href: "/portal", icon: "ri-home-5-line", label: "My projects", group: "Work", primary: true, roles: ["client_viewer"] },
  { href: "/dashboard", icon: "ri-home-5-line", label: "Home", group: "Work", primary: true, roles: ["super_admin", "partner_admin", "partner_employee"] },
  { href: "/leads", icon: "ri-user-heart-line", label: "Leads", group: "Work", primary: true, roles: STAFF },
  { href: "/visits", icon: "ri-map-pin-time-line", label: "Site visits", group: "Work", primary: true, roles: STAFF },
  { href: "/calls", icon: "ri-history-line", label: "Call log", group: "Work", primary: true, roles: STAFF },
  { href: "/tasks", icon: "ri-phone-line", label: "Follow-ups", group: "Work", primary: true, roles: STAFF },
  { href: "/approvals", icon: "ri-checkbox-circle-line", label: "Waiting on you", group: "Work", roles: ["super_admin", ...STAFF] },
  { href: "/analytics", icon: "ri-bar-chart-2-line", label: "Analytics", group: "Work", primary: true, roles: ["super_admin", ...STAFF] },
  { href: "/insights", icon: "ri-lightbulb-flash-line", label: "Insights", group: "Work", roles: STAFF },
  { href: "/projects", icon: "ri-building-line", label: "Products & projects", group: "Set up", roles: STAFF },
  { href: "/run", icon: "ri-rocket-2-line", label: "Start calling", group: "Work", roles: ["partner_admin"], calling: true, primary: true },
  { href: "/campaigns", icon: "ri-phone-fill", label: "Calling rounds", group: "Set up", roles: ["partner_admin"], calling: true },
  { href: "/integrations", icon: "ri-plug-line", label: "Integrations", group: "Set up", roles: ["partner_admin"] },
  { href: "/team", icon: "ri-team-line", label: "Team", group: "Set up", roles: ["partner_admin"] },
  { href: "/clients", icon: "ri-user-shared-line", label: "Client access", group: "Set up", roles: ["partner_admin"] },
  { href: "/branding", icon: "ri-palette-line", label: "Branding", group: "Set up", roles: ["partner_admin"] },
  { href: "/usage", icon: "ri-pie-chart-2-line", label: "Usage", group: "Money", roles: ["partner_admin", "super_admin"], calling: true },
  { href: "/billing", icon: "ri-wallet-3-line", label: "Billing", group: "Money", roles: ["partner_admin"], calling: true },
  { href: "/admin/wallets", icon: "ri-wallet-3-line", label: "Client wallets", group: "Platform", roles: ["super_admin"] },
  { href: "/admin/telephony", icon: "ri-phone-line", label: "Phone lines", group: "Platform", roles: ["super_admin"] },
  { href: "/admin/costs", icon: "ri-money-rupee-circle-line", label: "Call costs", group: "Platform", roles: ["super_admin"] },
  { href: "/admin/partners", icon: "ri-community-line", label: "Partners", group: "Platform", primary: true, roles: ["super_admin"] },
  { href: "/admin/projects", icon: "ri-building-line", label: "Products & projects", group: "Platform", primary: true, roles: ["super_admin"] },
  { href: "/admin/live-test", icon: "ri-mic-line", label: "Live test", group: "Platform", roles: ["super_admin"] },
  { href: "/admin/calling", icon: "ri-customer-service-2-line", label: "AI calling", group: "Platform", primary: true, roles: ["super_admin"] },
  { href: "/admin/requests", icon: "ri-mail-send-line", label: "Pilot requests", group: "Platform", roles: ["super_admin"] },
  { href: "/admin/audit", icon: "ri-file-list-3-line", label: "Activity log", group: "Platform", roles: ["super_admin"] },
];

const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Platform owner",
  partner_admin: "Admin",
  partner_employee: "Team member",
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
  let callingOnly = false;
  if (session.orgId && session.role !== "super_admin") {
    const { data: ent } = await supabase.from("org_entitlements").select("plan").eq("org_id", session.orgId).maybeSingle();
    callingOnly = ent?.plan === "calling";
  }
  const appt = session.orgId ? await loadApptWords(supabase) : null;
  const links = NAV.filter((n) => n.roles.includes(session.role) && (!n.calling || session.callingEnabled) && (n.href !== "/branding" || brand.enabled) && !(callingOnly && CRM_ONLY_PATHS.includes(n.href)));

  const items = links.map(({ href, label, icon, group, primary }) => ({ href, label: href === "/visits" && appt ? appt.plural : label, icon, group, primary }));
  const who = session.fullName ?? session.email;
  const brandMark = brand.logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={brand.logo} alt={brand.name ?? session.orgName ?? DEFAULT_BRAND_NAME} className="h-8 w-auto max-w-[160px] object-contain" />
  ) : (
    <span className="flex items-center gap-2.5">
      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--brand)] text-[var(--brand-ink,#fff)] [&_svg]:h-[18px] [&_svg]:w-[18px] [&_.brandmark]:flex"><Mark /></span>
      <span className="font-[family-name:var(--v-display)] text-[21px] font-semibold tracking-tight text-[var(--text-title)]">{brand.name ?? DEFAULT_BRAND_NAME}</span>
    </span>
  );

  return (
    <div
      className="flex min-h-screen flex-col md:flex-row"
      style={brand.color ? ({ "--brand": brand.color, "--brand-soft": `color-mix(in srgb, ${brand.color} 12%, white)`, "--brand-ink": readableOn(brand.color) } as React.CSSProperties) : undefined}
    >
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--v-surface)] px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] md:hidden">
        <div className="min-w-0">{brandMark}{session.orgName && brand.name ? <div className="truncate text-xs text-[var(--text-body)]">{session.orgName}</div> : null}</div>
        {items.length <= 1 && <form action={signOut}><button className={btnRow + " !text-[var(--text-body)] hover:!bg-[var(--surface-sunken)]"}>Sign out</button></form>}
      </header>
      <aside className="hidden bg-[var(--v-surface)] md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col md:overflow-y-auto md:border-r md:border-[var(--border-subtle)]">
        <div className="px-6 pb-6 pt-5">
          {brandMark}
          <div className="mt-0.5 truncate text-xs text-[var(--text-body)]">{brand.name || brand.logo ? (brand.name ? session.orgName : null) : session.orgName ?? "Platform"}</div>
        </div>
        <Nav items={items} />
        <div className="mt-auto border-t border-[var(--border-subtle)] p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-sm font-semibold text-[var(--brand)]" aria-hidden="true">
              {who.trim().charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-medium text-[var(--text-title)]">{who}</div>
              <div className="text-xs text-[var(--text-body)]">{ROLE_LABEL[session.role]}</div>
            </div>
          </div>
          <form action={signOut} className="mt-3"><button className={btnGhost + " w-full"}>Sign out</button></form>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
      <TopBar items={items} orgName={session.orgName ?? null} who={who} />
      <main className="min-w-0 flex-1 px-4 pb-28 pt-5 md:px-10 md:pb-12 md:pt-9"><div className="mx-auto w-full max-w-[1200px]">
        {settings?.calling_kill_switch && (
          <div className="mb-4"><Notice tone="amber">AI calling is paused for everyone right now. No calls will be placed until it is switched back on.</Notice></div>
        )}
        {children}
        {!brand.hide && session.role !== "super_admin" && brand.enabled && <p className="mt-10 text-xs text-[var(--text-body)]">Powered by {DEFAULT_BRAND_NAME}</p>}
      </div></main>
      </div>
      {(session.role === "partner_admin" || session.role === "partner_employee") && <Reminders />}
      <MobileNav items={items} signOutAction={signOut} who={who} role={ROLE_LABEL[session.role]} />
    </div>
  );
}
