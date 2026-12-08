import type { ReactNode } from "react";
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
    </div>
  );
}
