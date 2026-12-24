import type { Post } from "./types";

export const post: Post = {
  slug: "trai-rules-ai-calling",
  title: "TRAI rules for AI calling in India (2026 guide)",
  metaTitle: "TRAI rules for AI calling in India (2026)",
  description: "What TRAI's 2026 rules mean for AI voice calls: A2P declaration, the 7-day enquiry window, 140 and 1600 number series, and the records to keep.",
  summary: "Under TRAI's Third Amendment of 18 September 2026, an AI or artificial-voice call is an A2P call and must be declared to your telecom operator in advance, or it is treated as unsolicited commercial communication. A customer's enquiry allows commercial calls for only seven days, and must be kept as a verifiable written or digital record. Promotional calls use 140 numbers; banks, insurers and other financial regulated entities use 1600 numbers for service calls to existing customers.",
  published: "2026-12-24",
  updated: "2026-12-24",
  category: "Compliance",
  topic: "TRAI rules for AI calling",
  industries: ["banking-finance", "insurance", "education"],
  blocks: [
    { type: "note", text: "This is general information, not legal advice. Last reviewed 24 December 2026. Check the current text with TRAI and your telecom operator before a campaign." },

    { type: "h2", text: "1. An AI voice call is an A2P call" },
    { type: "p", text: "The amendment adds a definition of A2P (application-to-person) calls: voice calls started by an application, software system or automated platform, without a person dialling. It expressly covers autodialling, robocalls, and pre-recorded or **artificial voice** calls. An AI voice agent falls in this group, even though it holds a real conversation." },

    { type: "h2", text: "2. You must declare A2P calls in advance" },
    { type: "p", text: "Every sender has to declare its use of A2P calls to its originating telecom operator **before** making them, along with the number ranges it will call from. The operator records this on the DLT platform. A call made without this declaration is treated as unsolicited commercial communication, and the operator must act on it." },
    { type: "p", text: "This part of the regulation starts 60 days after publication, while most other provisions start after 30 days. The regulation itself is dated 18 September 2026; confirm the exact effective date with your operator." },
    { type: "ul", items: [
      "Ask your telephony provider who files the declaration: you, or them on your behalf.",
      "List every system that dials automatically: AI agents, autodialers, IVR outbound.",
      "Keep written confirmation of the declaration and the numbers covered.",
    ] },

    { type: "h2", text: "3. An enquiry is valid for seven days" },
    { type: "p", text: "The amendment changes what counts as a relationship with a customer. A relationship based on an **enquiry** covers communication within the seven days after the customer enquired, unless either side ends it. The enquiry must be made in writing or through digital means, such as a web form, and you must keep it in a verifiable form." },
    { type: "p", text: "A relationship based on an **application** lasts three months from the application. After these windows, you need another valid basis, such as the customer's explicit consent." },
    { type: "table", head: ["Basis", "How long it lasts", "What to keep"], rows: [
      ["Enquiry (written or digital)", "7 days", "The form or message, with date and time"],
      ["Application", "3 months", "The application record"],
      ["Explicit consent", "Until withdrawn", "The consent record"],
    ] },
    { type: "p", text: "In practice, this rewards speed. The first call to a new enquiry should happen in hours, not after a week. An AI voice agent can make that first call while the enquiry is fresh." },

    { type: "h2", text: "4. 140 numbers for promotion, 1600 for financial service calls" },
    { type: "p", text: "TRAI clarified in July 2026 that entities in any sector must use **140** numbers for promotional calls, after registering under the TCCCPR framework. Customers can block promotional calls by sector through the Do Not Disturb registry, including the TRAI DND app." },
    { type: "p", text: "Entities regulated by RBI, SEBI, IRDAI or PFRDA must use **1600** numbers for service and transactional calls to existing customers. Calls from 1600 numbers may not be tagged, blocked or filtered." },
    { type: "table", head: ["Call type", "Number series", "Example"], rows: [
      ["Promotional, any sector", "140", "Calling a new admission or loan enquiry about your offer"],
      ["Service or transactional, BFSI existing customer", "1600", "Renewal reminder to an existing policyholder"],
    ] },

    { type: "h2", text: "A checklist before your first AI calling campaign" },
    { type: "ol", items: [
      "Confirm your A2P declaration and the number ranges, in writing.",
      "Use the right series: 140 for promotion, 1600 for BFSI service calls.",
      "Call enquiry-based leads only within seven days, and store each enquiry record.",
      "Respect DND preferences and opt-outs at once.",
      "Make the agent say it is an AI assistant and stop when asked.",
      "Keep call records: who was called, when, on what basis, and the outcome.",
    ] },

    { type: "h2", text: "How CallWale AI handles this" },
    { type: "p", text: "The CallWale AI workspace checks consent and opt-outs before campaign calls, the agent introduces itself as an AI and ends politely when asked, and every call's outcome and transcript is saved on the lead. You remain responsible for your contact list and telecom registration, and we agree the workflow with you before any call is placed. Read more about [AI calling for lenders](/industries/banking-finance) or [insurance](/industries/insurance)." },
  ],
  faq: [
    ["Does TRAI treat AI voice calls as robocalls?", "TRAI groups them together. The 2026 amendment defines A2P calls to include robocalls and pre-recorded or artificial voice calls, so an AI voice agent's calls are A2P calls and need advance declaration."],
    ["What happens if A2P calls are not declared?", "Under the amendment, a call made without prior declaration is treated as unsolicited commercial communication, and the originating telecom operator must take action."],
    ["How long can I call someone who enquired?", "A relationship based on an enquiry covers seven days from the enquiry. The enquiry must be written or digital and kept in a verifiable form."],
    ["Which number series should a bank or insurer use?", "1600 numbers for service and transactional calls to existing customers, and 140 numbers for promotional calls."],
    ["Is this legal advice?", "No. It is a plain summary of public TRAI documents. Check the current rules with TRAI and your telecom operator."],
  ],
  sources: [
    { title: "TRAI: TCCCPR (Third Amendment) Regulations, 18 September 2026", url: "https://www.trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf" },
    { title: "TRAI press release on 1600 and 140 number series, July 2026", url: "https://trai.gov.in/sites/default/files/2026-07/PR_No91of2026.pdf" },
  ],
};
