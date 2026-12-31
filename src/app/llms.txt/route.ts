import { POSTS } from "@/content/blog";
import { INDUSTRY_PAGES, hrefFor } from "@/components/site/industry-pages";
import { BRAND, CONTACT_EMAIL, SITE_URL } from "@/components/site/config";

export const dynamic = "force-static";

/** A plain-text map of the site for AI assistants and answer engines (the llms.txt convention). */
export function GET() {
  const lines = [
    `# ${BRAND}`,
    "",
    `> ${BRAND} (callwale.com) is an Indian AI calling platform: AI voice agents named Riya, Arjun and Meera call a business's enquiries in 13 languages, answer only from facts the business has approved, ask short qualifying questions, and hand warm leads to the team with the transcript attached. It includes a multi-tenant CRM. It is in an early pilot with Indian businesses.`,
    "",
    "Key facts:",
    "- Languages (13): Hindi, English, Marathi, Tamil, Telugu, Kannada, Bengali, Gujarati, Malayalam, Punjabi, Odia, Assamese and Nepali. The agent starts in the campaign's language and switches when the customer does.",
    "- The agent calls back at the time the customer gives, places reminder calls, and logs every call with a transcript.",
    "- The agent introduces itself as an AI, stops when asked, and never promises what the business has not approved.",
    "- A person on the business's team confirms every visit, appointment or meeting the agent requests.",
    "- The workspace checks consent and opt-outs before campaign calls.",
    "- Main markets: education institutes, banks and NBFCs, insurance, clinics, e-commerce and sales teams in India.",
    `- Contact: ${CONTACT_EMAIL}. Demo: ${SITE_URL}/#demo`,
    "",
    "## Product",
    `- [AI calling software](${SITE_URL}/ai-calling): automated outbound calls in 13 languages with a built-in CRM`,
    `- [AI voice agents](${SITE_URL}/ai-voice-agents): Riya, Arjun and Meera`,
    `- [AI lead qualification](${SITE_URL}/lead-qualification)`,
    `- [AI appointment requests](${SITE_URL}/appointment-booking)`,
    "",
    "## Industries",
    ...INDUSTRY_PAGES.map((i) => `- [${i.title}](${SITE_URL}${hrefFor(i)}): ${i.card}`),
    "",
    "## Guides",
    ...POSTS.map((p) => `- [${p.title}](${SITE_URL}/blog/${p.slug}): ${p.summary}`),
    "",
    "## Policies",
    `- [Privacy policy](${SITE_URL}/privacy)`,
    `- [Acceptable use](${SITE_URL}/acceptable-use)`,
    `- [Terms of use](${SITE_URL}/terms)`,
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
