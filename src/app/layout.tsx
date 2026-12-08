import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";


export const metadata: Metadata = {
  metadataBase: new URL("https://callwale.com"),
  title: { default: "CallWale AI", template: "%s | CallWale AI" },
  icons: { icon: "/brand-icon.svg" },
  description: "AI voice agents for sales calls, lead qualification and appointment requests, with an integrated CRM.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased" style={{ "--font-display": "Source Serif 4" } as React.CSSProperties}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,500;14..32,600;14..32,700&family=Source+Serif+4:wght@500;600&display=swap" rel="stylesheet" />
        <link href="https://cdn.jsdelivr.net/npm/remixicon@4.5.0/fonts/remixicon.css" rel="stylesheet" />
      </head>
      <body className="flex min-h-full flex-col bg-[var(--surface-sunken)] text-[var(--text-title)]">{children}</body>
    </html>
  );
}
