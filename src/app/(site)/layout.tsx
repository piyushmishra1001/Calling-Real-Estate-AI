import type { ReactNode } from "react";
import Script from "next/script";
import "@/components/landing/site.css";
import { DemoProvider } from "@/components/site/DemoProvider";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { StickyCta } from "@/components/landing/StickyCta";

export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <div className="vl" id="top">
      <a href="#main" className="skip">Skip to content</a>
      <DemoProvider>
        <SiteHeader />
        <main id="main">{children}</main>
        <SiteFooter />
        <StickyCta />
      </DemoProvider>
      {/* Rampify analytics: no cookies, public site only (not the app). */}
      <Script src="https://www.rampify.dev/tracker.js" data-site-id="a34591b4-a552-424d-ba3e-d18b655e5493" strategy="afterInteractive" />
    </div>
  );
}
