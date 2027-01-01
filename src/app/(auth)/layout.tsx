import type { Metadata } from "next";
export const metadata: Metadata = { robots: { index: false, follow: false } };

import Link from "next/link";
import type { ReactNode } from "react";
import { Mark } from "@/components/site/Mark";


export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAF9F4] px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <Link href="/" className="inline-flex items-center gap-2.5 rounded-lg px-2 py-1 text-xl font-semibold tracking-tight text-[var(--text-title)]">
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[var(--brand)] text-white [&_.brandmark]:flex [&_svg]:h-5 [&_svg]:w-5"><Mark /></span>
            <span>CallWale<span className="text-[var(--brand)]">AI</span></span>
          </Link>
          <p className="mt-2 text-sm text-[var(--text-body)]">Sign in to your calls, leads and visits</p>
        </div>
        <div className="rounded-2xl border border-[var(--border-default)] bg-white p-6 shadow-[var(--shadow-xs)]">{children}</div>
        <p className="mt-4 text-center text-xs text-slate-500">Access is by invitation only.</p>
      </div>
    </main>
  );
}
