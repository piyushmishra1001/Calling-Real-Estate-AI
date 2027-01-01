import type { Metadata } from "next";
import { pageMetadata } from "@/components/site/metadata";
import { DocPage } from "@/components/site/DocPage";
import { BRAND, UPDATED } from "@/components/site/config";

export const metadata: Metadata = pageMetadata({
  path: "/terms",
  title: "Terms of use",
  description: `The terms that apply when you use the ${BRAND} website and the early pilot of its AI voice agents, including accounts, acceptable use, payments and liability.`,
});

export default function Terms() {
  return (
    <DocPage path="/terms" title="Terms of use" lead={`Last updated ${UPDATED}. These terms apply to this website and to the early pilot of ${BRAND}.`} cta={false}>
      <p className="note">{BRAND} is in an early pilot. Pilot customers also agree a written order or pilot agreement with us, which takes priority over these general terms where they differ.</p>

      <h2>Using the website</h2>
      <p>You may browse this website and request a demo. Please give accurate details, and do not misuse the site, attempt to disrupt it, or submit information about someone else without their permission.</p>

      <h2>The product</h2>
      <p>{BRAND} provides an AI voice agent and a workspace to manage leads and calls. The agent speaks only from information the customer business has provided and approved. It requests visits and meetings, and a person on the customer&rsquo;s team confirms them. Features are being developed during the pilot and may change.</p>

      <h2>Your responsibilities as a customer</h2>
      <ul>
        <li>Call only people who have enquired or agreed to be contacted, and follow Indian telecom regulations including the do-not-disturb registry.</li>
        <li>Provide accurate, lawful and approved business information for the agent to use, and review it before approving.</li>
        <li>Stop contacting anyone who asks you to, and respect opt-outs recorded in the workspace.</li>
        <li>Keep your login details safe and use the product only through the accounts we provide.</li>
        <li>Do not use the product to deceive, harass, threaten or defraud anyone, or for any unlawful purpose.</li>
      </ul>

      <h2>Honest use of AI</h2>
      <p>The voice agent introduces itself by name and company. If a person sincerely asks whether they are speaking with a person or an AI, the agent answers honestly. You agree not to configure the agent to claim to be human.</p>

      <h2>Fees</h2>
      <p>Pricing is per minute of conversation, set for your business and agreed before you use the product. Calls are paid from a prepaid balance. Answered calls, including practice calls, are billed in 30-second steps; calls that are not answered are not charged. Taxes such as GST are extra where applicable. Calling pauses when the balance cannot cover another minute.</p>

      <h2>Your data</h2>
      <p>You keep ownership of your leads, knowledge and call records. We process them to provide the service as described in our <a href="/privacy">privacy policy</a>.</p>

      <h2>Availability and changes</h2>
      <p>We work to keep the service available but do not promise uninterrupted operation during the pilot. We may update the product and these terms, and will post the new date above when we do.</p>

      <h2>Limits of liability</h2>
      <p>The product is provided on an &ldquo;as available&rdquo; basis during the pilot. To the extent the law allows, we are not liable for indirect or consequential losses, or for outcomes that depend on how the product is configured and used, such as lead conversion. Nothing in these terms limits liability that cannot be limited by law.</p>

      <h2>Governing law</h2>
      <p>These terms are governed by the laws of India, and the courts of Mumbai have jurisdiction, unless your written agreement with us says otherwise.</p>

      <h2>Questions</h2>
      <p>Ask us through the <a href="/#demo">demo form</a> and we will get back to you.</p>
    </DocPage>
  );
}
