import type { Post } from "./types";

export const post: Post = {
  slug: "what-is-ai-calling",
  title: "What is AI calling? A plain guide for Indian businesses",
  metaTitle: "What is AI calling? A guide for Indian businesses",
  description: "AI calling explained simply: how an AI voice agent phones your leads, what it does well, where it falls short, the rules in India and how to start a pilot.",
  summary: "AI calling is when software, not a person, phones your customers and holds a real two-way conversation. An AI voice agent listens, answers from information you approve, asks a few questions and records the outcome, so your team only speaks to people who are ready. In India it can speak 11 Indian languages, and it still has to follow TRAI rules for automated calls.",
  published: "2026-12-24",
  updated: "2026-12-24",
  category: "AI calling",
  topic: "AI calling",
  industries: ["sales-teams", "education", "banking-finance", "insurance"],
  blocks: [
    { type: "h2", text: "AI calling in one paragraph" },
    { type: "p", text: "An AI calling system dials a phone number, speaks with a natural voice, understands what the person says back, and replies in real time. It is not a recording. If the customer asks “what are the fees?” or “call me after six”, the agent hears it and responds. When the call ends, the system saves what was said and what should happen next, such as a callback, a visit or a meeting with your team." },
    { type: "p", text: "Most businesses use it for the calls that matter but rarely happen on time: the first call to a new enquiry, a reminder before a renewal, or a follow-up after a form is filled." },

    { type: "h2", text: "How an AI call works, step by step" },
    { type: "ol", items: [
      "**You give it the facts.** A brochure, a fee list or a short FAQ. A good system only answers from this approved information.",
      "**You choose who to call.** Usually fresh enquiries that asked to be contacted, during the hours you set.",
      "**The agent places the call** through a telephony provider and introduces itself as an AI assistant from your business.",
      "**It listens and replies.** Speech is turned into text, a language model decides the reply, and the reply is spoken back in a natural voice. This happens in about a second.",
      "**It asks a few questions,** one at a time, such as need, budget range and timeline.",
      "**It hands over.** Interested customers are passed to your team with the transcript and a requested next step. A person confirms the booking.",
    ] },

    { type: "h2", text: "What AI calling is good at, and what it is not" },
    { type: "table", head: ["Good fit", "Poor fit"], rows: [
      ["Calling every new enquiry quickly", "Negotiating prices or closing a deal"],
      ["Answering the same basic questions consistently", "Advice that needs judgment, such as financial or medical advice"],
      ["Asking simple qualifying questions", "Collections or angry escalations"],
      ["Reminders and confirmations for people who opted in", "Cold-calling lists without consent"],
      ["Recording every outcome on the lead", "Anything the customer has asked to stop"],
    ] },
    { type: "p", text: "The honest summary: AI calling takes the first conversation off your team's plate. It does not replace the person who understands the customer and closes." },

    { type: "h2", text: "AI calling vs IVR, autodialers and telecallers" },
    { type: "table", head: ["", "What it does", "Two-way conversation?"], rows: [
      ["IVR", "Plays a menu: press 1, press 2", "No"],
      ["Autodialer", "Dials numbers and connects answered calls to a free agent", "Only once a person picks up"],
      ["Recorded robocall", "Plays a fixed message", "No"],
      ["Telecaller", "A person calls and talks", "Yes, but one call at a time"],
      ["AI voice agent", "Dials, talks, answers and records the outcome", "Yes"],
    ] },

    { type: "h2", text: "Where Indian businesses use it" },
    { type: "ul", items: [
      "**Education:** calling admission enquiries, answering course and batch questions, and requesting a counselling slot. See [AI calling for education institutes](/industries/education).",
      "**Banks, NBFCs and lenders:** following up loan and card enquiries with a few approved screening questions. See [AI calling for lenders](/industries/banking-finance).",
      "**Insurance:** quote follow-ups and renewal reminders for customers who agreed to be contacted. See [AI calling for insurance](/industries/insurance).",
      "**Clinics:** appointment requests and reminders, with no medical advice.",
      "**E-commerce:** confirming cash-on-delivery orders before dispatch.",
    ] },

    { type: "h2", text: "The rules in India" },
    { type: "p", text: "Under TRAI's 2026 amendment, a call made by software, including one with an artificial voice, is an application-to-person (A2P) call. It must be declared to your telecom operator in advance, or it is treated as unsolicited commercial communication. An enquiry on its own only allows commercial calls for seven days. We explain these rules in detail in [TRAI rules for AI calling in India](/blog/trai-rules-ai-calling)." },
    { type: "note", text: "Any vendor that says “it's AI, so the rules don't apply” is wrong. Ask who files the A2P declaration before your first campaign." },

    { type: "h2", text: "How to judge AI calling software" },
    { type: "ul", items: [
      "Does it answer **only from facts you approve**, and say a colleague will follow up for anything else?",
      "Does it **introduce itself as an AI** and stop when the customer asks?",
      "Does it check **consent and opt-outs** before campaign calls?",
      "Can you read the **transcript and outcome** of every call?",
      "Does a **person on your team confirm** bookings, or does the AI promise things on its own?",
      "Does it speak the **languages your customers use**, such as 11 Indian languages, and switch between them?",
      "Is pricing clear, and does the vendor share **real call data** rather than estimates?",
    ] },

    { type: "h2", text: "How to start: a two-week pilot" },
    { type: "ol", items: [
      "Pick one use case, such as first calls to new admission or loan enquiries.",
      "Write one page of approved facts and the three questions you want asked.",
      "Call only leads that enquired in the last seven days, during sensible hours.",
      "Have one person pick up warm leads the same day.",
      "After two weeks, read twenty transcripts and compare: how many enquiries got a first call, and how many reached your team.",
    ] },
    { type: "p", text: "CallWale AI is built for exactly this kind of pilot: voice agents in 11 Indian languages that answer from your approved facts and hand warm leads to your team. [Book a demo](/#demo) to try it on your own leads." },
  ],
  faq: [
    ["Is AI calling legal in India?", "Yes, when it follows TRAI's rules for commercial communication. Automated and artificial-voice calls must be declared to the telecom operator in advance, consent and Do Not Disturb preferences apply, and calls based only on an enquiry are allowed for seven days."],
    ["Will customers know they are talking to an AI?", "They should. A responsible AI voice agent introduces itself as an AI assistant from your business and never claims to be human."],
    ["Which languages can an AI calling agent speak?", "It depends on the product. CallWale AI speaks English and Hindi today and switches with the customer. Other Indian languages are in testing."],
    ["Does AI calling replace telecallers?", "No. It handles first calls, reminders and routine questions, so your team spends its time on customers who are ready to talk."],
    ["What do I need to start?", "A short sheet of approved facts, a list of leads you are allowed to contact, and one person to pick up warm leads."],
  ],
  sources: [
    { title: "TRAI: TCCCPR (Third Amendment) Regulations, 18 September 2026", url: "https://www.trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf" },
  ],
};
