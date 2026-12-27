"use client";

import { useEffect } from "react";

export default function RootError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-semibold text-[var(--text-title)]">Something went wrong on this page</h1>
      <p className="mt-2 text-sm text-[var(--text-body)]">Your data is safe. Try again, and if it keeps happening, go back to Home.</p>
      <div className="mt-5 flex justify-center gap-3">
        <button onClick={() => window.location.reload()} className="rounded-lg bg-[var(--brand)] px-4 py-2 text-sm font-medium text-white">Try again</button>
        <a href="/dashboard" className="rounded-lg border border-[var(--border-default)] bg-white px-4 py-2 text-sm font-medium text-[var(--text-title)]">Go to Home</a>
      </div>
    </div>
  );
}
