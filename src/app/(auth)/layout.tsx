import type { Metadata } from "next";
export const metadata: Metadata = { robots: { index: false, follow: false } };

import type { ReactNode } from "react";

export const metadata = { robots: { index: false, follow: false } };

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-2xl font-semibold tracking-tight text-[var(--brand)]">CallWale AI</div>
          <p className="mt-2 text-sm text-[var(--text-body)]">AI calling & sales automation platform</p>
        </div>
        <div className="rounded-2xl border border-[var(--border-default)] bg-white p-6 shadow-[var(--shadow-xs)]">{children}</div>
        <p className="mt-4 text-center text-xs text-slate-500">Access is by invitation only.</p>
      </div>
    </main>
  );
}
