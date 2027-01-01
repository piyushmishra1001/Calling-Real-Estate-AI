import type { Post } from "./types";

export const post: Post = {
  slug: "ai-telecaller-for-coaching-institutes",
  title: "AI telecaller for coaching institutes: what it can and cannot do",
  metaTitle: "AI telecaller for coaching institutes",
  description: "What an AI telecaller for coaching institutes can and cannot do: calling new enquiries, answering batch and fee questions, booking counselling, and its limits.",
  summary: "An AI telecaller for a coaching institute can call every new enquiry quickly, answer routine questions about courses, batches, timings and fees from facts the institute has approved, ask a few qualifying questions and request a counselling slot for a counsellor to confirm. It cannot counsel a student on career choices, negotiate fees, promise admission, results, scholarships or rank improvements, or replace the counsellor who builds trust with the family.",
  published: "2026-12-29",
  updated: "2026-12-29",
  category: "Education",
  topic: "AI telecaller for coaching institutes",
  industries: ["education"],
  blocks: [
    { type: "h2", text: "The problem it is meant to solve" },
    { type: "p", text: "Most coaching institutes do not lose students because their teaching is weak. They lose them in the gap between the enquiry and the first proper conversation. A parent fills a form on a Sunday night, a student messages after a seminar, a walk-in leaves a number at the front desk. On Monday the counsellors are busy with demo classes and fee queries, and by the time someone calls back, the family has already spoken to two other institutes." },
    { type: "p", text: "An AI telecaller is a voice agent that makes that first call for you. It dials the enquiry, speaks in a natural voice, listens to the answers and saves what happened on the lead. The useful question is not whether it is clever, but which parts of a telecaller's day it can take over safely, and which parts must stay with your team." },

    { type: "h2", text: "What an AI telecaller can do well" },
    { type: "ul", items: [
      "**Call every new enquiry quickly**, including the ones that arrive at night, on weekends or during admission season when counsellors are fully booked.",
      "**Answer the same questions consistently:** which courses you run, batch timings, classroom or online, course duration, the approved fee figure and what it includes. It answers from a facts sheet you approve, so the tenth caller hears the same answer as the first.",
      "**Ask short qualifying questions**, one at a time: which exam or course, the student's current class, when they want to start, preferred mode, and who will decide.",
      "**Speak the family's language.** CallWale AI speaks 13 languages, including Hindi and English, and follows the one the parent or student uses.",
      "**Request a next step**, such as a counselling session, a demo class or a centre visit, which a person on your team then confirms.",
      "**Write everything down.** Each call ends with the answers, the requested next step and the transcript on the lead, so your counsellor does not start from zero.",
      "**Make follow-up calls** to families who said “call me later”, at the time they asked for.",
    ] },

    { type: "h2", text: "What it cannot, and should not, do" },
    { type: "ul", items: [
      "**Counsel the student.** Choosing between JEE and NEET, a dropper year or a change of stream is a conversation about a young person's future. That belongs to an experienced counsellor, not software.",
      "**Promise outcomes.** It must never promise selection, ranks, marks, results, scholarships or refunds. If you have not approved a statement, it should not say it.",
      "**Negotiate fees or offer discounts.** Fee concessions, instalment exceptions and sibling discounts are decisions for your team.",
      "**Handle complaints or sensitive situations.** An upset parent, a refund dispute or a worried student should reach a person quickly.",
      "**Guess.** When a question falls outside the approved facts, the right answer is “I'll ask a counsellor to call you back with the details”, not an invented one.",
      "**Pretend to be human.** A responsible agent introduces itself as an AI assistant from your institute and stops the call when asked.",
    ] },

    { type: "h2", text: "Who does what: a simple split" },
    { type: "table", head: ["Task", "AI telecaller", "Your counsellor"], rows: [
      ["First call to a new enquiry", "Yes", "Takes over warm leads"],
      ["Batch timings, duration, mode, approved fees", "Yes, from approved facts", "Explains details and exceptions"],
      ["Qualifying questions (course, class, start date, decision maker)", "Yes", "Reads the answers before calling"],
      ["Booking a counselling session or demo class", "Requests a slot", "Confirms the slot"],
      ["Career guidance and course choice", "No", "Yes"],
      ["Fee negotiation, scholarships, refunds", "No", "Yes"],
      ["Complaints and upset parents", "No, hands over", "Yes"],
    ] },

    { type: "h2", text: "A sample opening (Hinglish)" },
    { type: "p", text: "Here is how the start of a call can sound. Notice that the agent says it is an AI, keeps it short and asks permission before continuing." },
    { type: "script", lines: [
      ["Agent", "Namaste, main [institute name] ki AI assistant bol rahi hoon. Aapne [course] ke baare mein enquiry ki thi. Kya do minute baat kar sakte hain?"],
      ["Parent", "Haan, batch timing kya hai?"],
      ["Agent", "Evening batch [time] se hai, aur weekend batch bhi hai. Student abhi kis class mein hai?"],
      ["Parent", "Scholarship milegi kya?"],
      ["Agent", "Scholarship ke baare mein hamare counsellor aapko sahi jaankari denge. Kya main kal [time] par unke saath ek session request kar doon?"],
      ["Parent", "Abhi call mat karo."],
      ["Agent", "Bilkul, maaf kijiye. Main aapko dobara call nahi karungi. Dhanyavaad."],
    ] },
    { type: "p", text: "For a full question list, objection replies and call notes, see our [admission enquiry call script](/blog/admission-enquiry-call-script)." },

    { type: "h2", text: "How to set one up in your institute" },
    { type: "ol", items: [
      "**Write one page of approved facts:** courses, batches, timings, duration, mode, the fee figures you are happy to quote and what they include. Add a short list of things the agent must never say.",
      "**Choose the questions.** Four or five is enough. More than that and the call starts to feel like a form.",
      "**Decide the next step** you want from a good call: a counselling session, a demo class or a centre visit.",
      "**Choose who to call and when.** Start with fresh enquiries that came in through your own forms, during sensible hours.",
      "**Name the person who picks up warm leads** the same day and confirms every booked slot.",
      "**Read transcripts every week** for the first month. Update the facts sheet whenever the agent had to say “a counsellor will call you”.",
    ] },

    { type: "h2", text: "The rules to keep in mind" },
    { type: "note", text: "This is general information, not legal advice. Check the current TRAI text and talk to your telecom operator before running a calling campaign." },
    { type: "p", text: "Under TRAI's Third Amendment to the commercial communication regulations, dated 18 September 2026, calls made by software, including artificial-voice calls, are A2P calls. They must be declared in advance to your originating telecom operator, or they are treated as unsolicited commercial communication. A relationship based on an enquiry lasts seven days, and the enquiry has to be written or digital and kept in a verifiable form. Promotional calls use the 140 number series." },
    { type: "p", text: "For coaching institutes this has a practical meaning: call new enquiries within days, not weeks, and keep the form or message that started the conversation. Our guide to [TRAI rules for AI calling](/blog/trai-rules-ai-calling) goes through each point." },

    { type: "h2", text: "Questions to ask any vendor" },
    { type: "ul", items: [
      "Does the agent answer only from facts we approve, and say a counsellor will call back for everything else?",
      "Does it introduce itself as an AI and stop when asked?",
      "Does the system check consent and opt-outs before campaign calls?",
      "Can we read the transcript of every call?",
      "Does a person on our team confirm every counselling slot or visit?",
      "Which languages does it speak, and can we hear them on a test call?",
    ] },
    { type: "p", text: "CallWale AI was built around these answers. Its voice agents, Riya, Arjun and Meera, call enquiries in 13 languages, answer only from facts you approve, ask short qualifying questions and pass warm leads to your counsellors with the transcript. It is in an early pilot; see [AI calling for education institutes](/industries/education) to learn more." },
  ],
  faq: [
    ["Can an AI telecaller replace counsellors at a coaching institute?", "No. It takes over first calls, routine questions and follow-up reminders, so counsellors spend their time on families who are ready to talk. Career guidance, fee decisions and complaints stay with people."],
    ["Will parents know they are talking to an AI?", "They should. A responsible AI telecaller introduces itself as an AI assistant from the institute and ends the call politely if the parent asks it to stop."],
    ["Can an AI telecaller tell parents the fees?", "Yes, if you have approved the figure and what it includes. It should not offer discounts, scholarships or instalment terms you have not approved; those questions go to a counsellor."],
    ["Which languages can it speak?", "It depends on the product. CallWale AI speaks 13 languages, including Hindi and English, and follows the language the caller uses."],
    ["Do TRAI rules apply to AI calls from an institute?", "Yes. Under TRAI's September 2026 amendment, artificial-voice calls are A2P calls that must be declared to the telecom operator in advance, and an enquiry supports commercial calls for seven days. This is general information, not legal advice."],
  ],
  sources: [
    { title: "TRAI: TCCCPR (Third Amendment) Regulations, 18 September 2026", url: "https://www.trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf" },
    { title: "TRAI press release No. 91 of 2026", url: "https://trai.gov.in/sites/default/files/2026-07/PR_No91of2026.pdf" },
  ],
};
