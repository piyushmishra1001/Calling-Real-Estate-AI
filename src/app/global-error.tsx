"use client";

export default function GlobalError(_props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "4rem 1rem" }}>
      <h1 style={{ fontSize: "1.25rem" }}>Something went wrong</h1>
      <p style={{ color: "#555" }}>Your data is safe. Please try again.</p>
      <button onClick={() => window.location.reload()} style={{ marginTop: 16, padding: "8px 16px", borderRadius: 8, border: 0, background: "#1f5c47", color: "#fff" }}>Try again</button>
      {" "}<a href="/dashboard" style={{ marginLeft: 12 }}>Go to Home</a>
    </body></html>
  );
}
