import type { Metadata } from "next";
import { pageMetadata } from "@/components/site/metadata";
import { DocPage } from "@/components/site/DocPage";
import { JsonLd } from "@/components/site/JsonLd";
import { BRAND, SITE_URL } from "@/components/site/config";

const TITLE = "AI calling for real estate";
const QA: [string, string][] = [
  ["What does the AI say to a property enquiry?", "Riya greets the customer by name, introduces herself and your company, and asks about what they are looking for. She answers questions about the project from the facts in your approved brochure, and asks one short question at a time."],
  ["Can the AI book a site visit?", "It requests one. The customer chooses a day, the request is saved on the lead, and your team confirms the time. The customer is never told a visit is booked until a person on your team has agreed it."],
  ["What happens when the customer asks about price?", "Riya does not quote prices or discounts that are not in your approved facts. She offers to arrange a call or meeting with your manager, who shares the details."],
  ["Does it work in Hindi?", "Yes. Riya speaks Hindi, English and 11 more languages, and switches with the customer."],
  ["What do we need to start?", "A text-based PDF brochure for the project. We turn it into a fact sheet that you review and approve before any call is made."],
];

export const metadata: Metadata = pageMetadata({
  path: "/real-estate",
  title: "AI calling for real estate enquiries",
  description: "AI voice agent for developers, brokers and channel partners. Calls property enquiries in 13 languages and requests site visits for your team to confirm.",
});

export default function RealEstate() {
  return (
    <DocPage path="/real-estate" title={TITLE} lead="Reach every property enquiry quickly, answer the basics, and give your sales team warm leads with a site visit already requested." aside>
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "Service", name: `${BRAND}: AI calling for real estate`, serviceType: "AI voice agent for property lead follow-up", areaServed: "IN", provider: { "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: BRAND, url: SITE_URL }, url: `${SITE_URL}/real-estate` },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: QA.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
      ]} />
      <h2>The problem with property enquiries</h2>
      <p>Enquiries arrive from portals, ads and walk-ins at all hours. Sales teams cannot call everyone straight away, and the same questions about location, configurations, possession and amenities take up most of the first call. Meanwhile the buyer is talking to other developers.</p>

      <h2>How Riya handles a property enquiry</h2>
      <ul className="points">
        <li><strong>Calls the enquiry</strong> and introduces herself by name and company, in the customer&rsquo;s language.</li>
        <li><strong>Understands the need</strong> with short questions, such as the type of home and when they are looking to move.</li>
        <li><strong>Answers from your brochure</strong>, using only the facts you approved for that project.</li>
        <li><strong>Requests a site visit</strong> or a call with your manager, and records the preferred day.</li>
        <li><strong>Saves everything</strong> on the lead: outcome, transcript and next step.</li>
      </ul>

      <h2>Built so you stay in control</h2>
      <p>Riya does not invent prices, offers or legal terms. For anything outside your approved facts she says a colleague will follow up. A person on your team confirms every visit, and Riya stops calling as soon as someone asks her to.</p>

      <h2>Getting started</h2>
      <p>Upload a text-based project brochure. We turn it into a fact sheet, you approve it, and Riya can start on that project. Brokers and channel partners can keep each developer&rsquo;s project separate, so Riya only ever speaks about the project of the lead she is calling.</p>

      <h2>Questions about AI calling for real estate</h2>
      <div className="faq-list">{QA.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}<span aria-hidden="true" /></summary><p>{a}</p></details>)}</div>
    </DocPage>
  );
}
