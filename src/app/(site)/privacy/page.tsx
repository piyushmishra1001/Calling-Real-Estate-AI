import type { Metadata } from "next";
import { pageMetadata } from "@/components/site/metadata";
import { DocPage } from "@/components/site/DocPage";
import { BRAND, CONTACT_EMAIL, UPDATED } from "@/components/site/config";

export const metadata: Metadata = pageMetadata({
  path: "/privacy",
  title: "Privacy policy",
  description: `How ${BRAND} collects, uses, stores and protects personal information on this website and in its AI calling product, and the choices and rights you have.`,
});

export default function Privacy() {
  return (
    <DocPage path="/privacy" title="Privacy policy" lead={`Last updated ${UPDATED}. This explains what ${BRAND} collects, why, and the choices you have.`} cta={false}>
      <h2>Two roles, explained simply</h2>
      <p>We handle information in two ways. For visitors to this website who ask for a demo, we decide why and how the information is used. For the businesses that use our product to call their own customers, the business decides why their customers are contacted, and we process that information on the business&rsquo;s behalf and on its instructions.</p>

      <h2>What we collect</h2>
      <h3>When you request a demo</h3>
      <ul><li>Your name and mobile number.</li><li>The type of business you run, if you choose to tell us.</li><li>A one-way hashed form of your network address, used only to limit repeated or automated submissions. We do not store the address itself.</li></ul>
      <h3>When a business uses the product</h3>
      <ul><li>Account details for the business&rsquo;s team members, such as name, work email and role.</li><li>Lead and customer details the business adds or imports, such as name, phone number and enquiry details.</li><li>Information about calls made through the product: the time, length and outcome, a transcript of the conversation, and notes the product records on the lead.</li><li>Knowledge the business provides, such as project brochures and approved facts.</li></ul>

      <h3>When a business connects Facebook, Instagram or Google Sheets</h3>
      <ul><li><strong>Facebook and Instagram lead ads.</strong> If a business connects its Facebook Page, we receive the name, phone number, email address and form answers that people submit in that Page&rsquo;s lead forms, and the Page&rsquo;s name and ID. We store an encrypted access token for the Page so we can fetch those leads. We use this data only to add the leads to that business&rsquo;s account and to contact them on the business&rsquo;s behalf. We do not use it for advertising and do not share it with other businesses. The business can disconnect the Page at any time, and Facebook lets you remove our access from your Facebook settings. See <a href="/data-deletion">data deletion</a>.</li><li><strong>Google Sheets.</strong> If a business links a Google Sheet, we read only the rows of that sheet through its share link and add them as leads to that business&rsquo;s account. We do not ask for access to a Google account.</li></ul>

      <h2>Why we use it</h2>
      <ul><li>To reply to your demo request and arrange a demo.</li><li>To provide, secure, support and improve the product for the businesses that use it.</li><li>To keep records needed for billing and to meet legal obligations.</li><li>To prevent misuse, spam and fraud.</li></ul>
      <p>We do not sell personal information, and we do not use a business&rsquo;s customer data to advertise to anyone.</p>

      <h2>Who we share it with</h2>
      <p>We use trusted service providers to run the product, such as cloud hosting and database services, speech and language technology providers that turn speech into text and text into speech, and telephony providers that connect calls. They receive only what they need to do their job and are expected to protect it. We may also share information when the law requires it.</p>

      <h2>Calls and consent</h2>
      <p>Businesses using {BRAND} are responsible for calling only people who have enquired or agreed to be contacted, and for following Indian telecom and do-not-disturb rules. The product checks opt-outs and do-not-contact markers before campaign calls, and the voice agent ends the conversation when a person asks it to stop. If you received a call and do not want more, tell the agent during the call or ask the business that called you.</p>

      <h2>How long we keep it</h2>
      <p>We keep information for as long as it is needed for the purposes above, or as the business using the product instructs, and then delete or anonymise it. To have data deleted, see our <a href="/data-deletion">data deletion</a> page. Demo requests are kept while we are in touch with you and for a reasonable period afterwards.</p>

      <h2>Security</h2>
      <p>We use access controls, separation between businesses&rsquo; data, encryption of sensitive credentials and signed, time-limited requests between our systems. No system is perfectly secure, and we work to improve these protections as the product grows.</p>

      <h2>Your rights</h2>
      <p>Under India&rsquo;s Digital Personal Data Protection Act, 2023 you may ask to access, correct or erase your personal data, withdraw consent, and raise a grievance. For information a business holds about its own customers, please contact that business first; we will help them respond.</p>

      <h2>Contact</h2>
      <p>{CONTACT_EMAIL ? <>Email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>, or</> : <>Send us a message through</>} the <a href="/#demo">demo form</a> and mention that your question is about privacy.</p>
    </DocPage>
  );
}
