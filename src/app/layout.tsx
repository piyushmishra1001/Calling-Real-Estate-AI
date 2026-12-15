import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { BRAND, DESCRIPTION, SITE_URL, TAGLINE } from "@/components/site/config";
import "./globals.css";


export const viewport: Viewport = { themeColor: "#FAF9F4", width: "device-width", initialScale: 1 };

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${BRAND}: ${TAGLINE}`, template: `%s | ${BRAND}` },
  description: DESCRIPTION,
  applicationName: BRAND,
  keywords: ["AI voice agent", "AI calling agent India", "AI caller for real estate", "AI voice agent for insurance", "AI voice bot for banks and NBFC", "AI customer support calls India", "Hindi AI voice bot", "lead follow-up automation", "AI calling CRM", "site visit booking AI"],
  authors: [{ name: BRAND }],
  alternates: { canonical: "/" },
  openGraph: { type: "website", locale: "en_IN", url: "/", siteName: BRAND, title: `${BRAND}: ${TAGLINE}`, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: `${BRAND}: ${TAGLINE}`, description: DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  // Google Search does not accept SVG favicons, so only ICO and PNG are listed. Keep these URLs stable.
  icons: {
    icon: [{ url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" }, { url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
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
