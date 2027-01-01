import type { Metadata } from "next";
import { pageMetadata } from "@/components/site/metadata";
import { DocPage } from "@/components/site/DocPage";
import { BRAND, UPDATED } from "@/components/site/config";

export const metadata: Metadata = pageMetadata({
  path: "/acceptable-use",
  title: "Acceptable use",
  description: `How ${BRAND} voice agents and calling workflows may be used: consent, opt-outs, TRAI rules, honest AI disclosure, and what is never allowed.`,
});

export default function AcceptableUse() {
  return (
    <DocPage path="/acceptable-use" title="Acceptable use" lead={`Responsible use of ${BRAND} voice agents and calling workflows. Last updated ${UPDATED}.`} cta={false}>
      <h2>Authorised contacts</h2>
      <p>Businesses must establish an appropriate lawful basis and obtain any consent or permissions required for their contact list and calling purpose. Respect customer preferences and opt-out requests.</p>
      <h2>Telephony and disclosure</h2>
      <p>Follow applicable telecom, commercial communications, privacy and sector-specific requirements, including carrier registration and permitted calling arrangements where required. Clearly disclose AI identity and recording where appropriate or required.</p>
      <h2>Prohibited activity</h2>
      <p>Do not use the service for spam, fraud, harassment, impersonation, misleading offers, unlawful surveillance or unauthorised collection of sensitive data.</p>
      <h2>Human oversight</h2>
      <p>Review business knowledge before a campaign. Verify AI-generated outcomes and route sensitive or unanswered questions to a qualified human. Stop campaigns that breach applicable rules.</p>
    </DocPage>
  );
}
