"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export type NavItem = { href: string; label: string; icon: string; group: string; primary?: boolean };

const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + "/");

function groups(items: NavItem[]) {
  const out: { name: string; items: NavItem[] }[] = [];
  for (const i of items) {
    const g = out.find((x) => x.name === i.group);
    if (g) g.items.push(i);
    else out.push({ name: i.group, items: [i] });
  }
  return out;
}

/** Desktop sidebar: links in plain groups. Prefetch is off so opening the app does not trigger a request per page. */
export function Nav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const gs = groups(items);
  return (
    <nav className="hidden flex-col gap-4 px-3 pb-4 md:flex" aria-label="Main">
      {gs.map((g) => (
        <div key={g.name}>
          {gs.length > 1 && <div className="px-3 pb-1 pt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">{g.name}</div>}
          <div className="flex flex-col">
            {g.items.map((l) => {
              const active = isActive(pathname, l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  className={
                    "flex h-[30px] items-center gap-2.5 rounded-lg px-3 text-[14px] font-medium transition-colors " +
                    (active ? "bg-[var(--brand-soft)] text-[var(--text-title)]" : "text-[var(--text-body)] hover:bg-[var(--v-sunken)] hover:text-[var(--text-title)]")
                  }
                >
                  <i className={`${l.icon} text-[17px] ${active ? "text-[var(--brand)]" : "text-[var(--text-muted)]"}`} aria-hidden="true" />
                  {l.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

/** Slim bar above every desktop page: where you are, whose workspace it is, and who you are. */
export function TopBar({ items, orgName, who }: { items: NavItem[]; orgName: string | null; who: string }) {
  const pathname = usePathname();
  const hit = [...items].sort((a, b) => b.href.length - a.href.length).find((i) => isActive(pathname, i.href));
  const crumb = hit ? (hit.group === "Work" || hit.group === "Platform" ? null : hit.group) : null;
  const initials = who.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("") || "?";
  return (
    <div className="sticky top-0 z-10 hidden h-[60px] items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--v-surface)] px-10 md:flex">
      <div className="min-w-0 truncate text-sm text-[var(--text-body)]">
        {crumb && <span>{crumb} <span className="mx-1 text-[var(--text-muted)]">/</span> </span>}
        <span className={crumb ? "" : "font-medium text-[var(--text-title)]"}>{hit?.label ?? ""}</span>
      </div>
      <div className="flex items-center gap-3">
        {orgName && <span className="max-w-[220px] truncate text-sm text-[var(--text-body)]">{orgName}</span>}
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand)] text-xs font-semibold text-[var(--brand-ink,#fff)]" aria-hidden="true">{initials}</span>
      </div>
    </div>
  );
}

/** Phone layout: a bottom bar with the four things people use most, and a "More" sheet with everything else. */
export function MobileNav({
  items, signOutAction, who, role,
}: {
  items: NavItem[];
  signOutAction: () => void | Promise<void>;
  who: string;
  role: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const bar = items.filter((i) => i.primary).slice(0, 4);
  const showBar = items.length > 1;
  return (
    <div className="md:hidden">
      {showBar && (
        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-30 grid border-t border-[var(--border-subtle)] bg-[var(--v-surface)] pb-[env(safe-area-inset-bottom,0px)]"
          style={{ gridTemplateColumns: `repeat(${bar.length + 1}, minmax(0, 1fr))` }}
        >
          {bar.map((l) => {
            const active = isActive(pathname, l.href);
            return (
              <Link key={l.href} href={l.href} prefetch={false} aria-current={active ? "page" : undefined}
                className={"flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium " + (active ? "text-[var(--brand)]" : "text-[var(--text-body)]")}>
                <i className={`${l.icon} text-[22px]`} aria-hidden="true" />
                <span className="max-w-full truncate">{l.label}</span>
              </Link>
            );
          })}
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}
            className="flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium text-[var(--text-body)]">
            <i className="ri-menu-line text-[22px]" aria-hidden="true" />
            <span>More</span>
          </button>
        </nav>
      )}
      {open && showBar && (
        <div className={showBar ? "fixed inset-0 z-40" : ""} role={showBar ? "dialog" : undefined} aria-modal={showBar ? true : undefined} aria-label="Menu">
          {showBar && <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />}
          <div className={showBar ? "absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-3xl bg-[var(--v-surface)] p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]" : "px-4 pb-2"}>
            {showBar && (
              <div className="mb-3 flex items-center justify-between">
                <div className="min-w-0"><div className="truncate text-sm font-semibold text-[var(--text-title)]">{who}</div><div className="text-xs text-[var(--text-body)]">{role}</div></div>
                <button type="button" onClick={() => setOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-body)] hover:bg-[var(--v-sunken)]" aria-label="Close menu"><i className="ri-close-line text-2xl" aria-hidden="true" /></button>
              </div>
            )}
            {showBar && groups(items).map((g) => (
              <div key={g.name} className="mb-3">
                <div className="px-2 pb-1 text-xs font-medium text-[var(--text-muted)]">{g.name}</div>
                <div className="grid grid-cols-2 gap-2">
                  {g.items.map((l) => (
                    <Link key={l.href} href={l.href} prefetch={false}
                      className={"flex min-h-12 items-center gap-2 rounded-xl border px-3 text-sm font-medium " + (isActive(pathname, l.href) ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]" : "border-[var(--border-subtle)] text-[var(--text-title)]")}>
                      <i className={`${l.icon} text-lg`} aria-hidden="true" />{l.label}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
            {showBar && (
              <form action={signOutAction}>
                <button className="mt-2 flex min-h-12 w-full items-center justify-center rounded-xl border border-[var(--border-default)] text-sm font-medium text-[var(--text-title)]">Sign out</button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
