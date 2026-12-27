import type { Post } from "./types";

export const post: Post = {
  slug: "admission-enquiry-call-script",
  title: "Admission enquiry call script in 11 Indian languages",
  metaTitle: "Admission enquiry call script (11 Indian languages)",
  description: "A free admission enquiry call script for coaching institutes and colleges, in 11 Indian languages, with five questions to ask, objection replies and call notes.",
  summary: "A good admission enquiry call is short: greet the family by name, ask five questions (course, current class, start date, online or classroom, and who decides), answer only from approved course details, and end with a clear next step such as a counselling slot. Make the first call within hours of the enquiry, and write down every answer so the next call does not start from zero.",
  published: "2026-12-24",
  updated: "2026-12-24",
  category: "Education",
  topic: "admission enquiry call script",
  industries: ["education"],
  blocks: [
    { type: "h2", text: "Before you dial" },
    { type: "ul", items: [
      "Open the enquiry: name, course of interest, source and **date**. Under TRAI rules, an enquiry only supports commercial calls for seven days, so call fresh enquiries first.",
      "Keep one page of approved facts in front of you: courses, batch timings, duration, fees and what is included.",
      "Decide the one next step you want: a counselling session, a demo class or a campus visit.",
    ] },

    { type: "h2", text: "The script (Hinglish)" },
    { type: "script", lines: [
      ["Opening", "Namaste, kya main [student / parent name] se baat kar raha hoon? Main [your name], [institute name] se bol raha hoon. Aapne [course] ke baare mein enquiry ki thi. Kya do minute baat kar sakte hain?"],
      ["If busy", "Koi baat nahi. Aapke liye kaunsa time theek rahega, aaj shaam ya kal subah?"],
      ["Question 1", "Aap kaunsa course dekh rahe hain?"],
      ["Question 2", "Student abhi kis class mein hai?"],
      ["Question 3", "Aap kab se start karna chahte hain?"],
      ["Question 4", "Online classes chahiye ya classroom?"],
      ["Question 5", "Final decision kaun lega: student, parents, ya dono milke?"],
      ["Next step", "Aapki zaroorat ke hisaab se [batch] sahi rahega. Kya main kal [time] par counsellor ke saath 15 minute ka session book kar doon? Parents bhi saath aa jayein toh achha rahega."],
      ["Close", "Dhanyavaad. Main aapko session ka time message kar deta hoon."],
    ] },

    { type: "h2", text: "The same script in English" },
    { type: "script", lines: [
      ["Opening", "Hello, am I speaking with [name]? This is [your name] from [institute name]. You enquired about [course]. Is this a good time for two minutes?"],
      ["Questions", "Which course are you looking at? Which class is the student in now? When would you like to start? Online or classroom? Who will make the final decision?"],
      ["Next step", "Based on that, [batch] looks like the right fit. Shall I book a 15-minute session with our counsellor tomorrow at [time]? It helps if a parent can join."],
    ] },

    { type: "h2", text: "Why these five questions" },
    { type: "table", head: ["Question", "What it tells you"], rows: [
      ["Which course?", "Which facts and batch to talk about"],
      ["Current class?", "Whether the course fits the student's stage"],
      ["When to start?", "How urgent the enquiry is"],
      ["Online or classroom?", "Which batch and location to offer"],
      ["Who decides?", "Whether the counselling session needs a parent"],
    ] },
    { type: "p", text: "Ask them one at a time and wait for the answer. A rushed list of questions feels like a form, not a conversation." },

    { type: "h2", text: "Handling common replies" },
    { type: "ul", items: [
      "**“Fees kitni hai?”** Answer with the approved figure, then link it to their need: “Is batch ki fees [amount] hai, aur isme [what is included] hai.” Do not invent discounts.",
      "**“Fees zyada hai.”** “Samajh sakta hoon. Counsellor aapko instalment aur scholarship options bata sakte hain, agar hain toh.” Never promise a scholarship you have not approved.",
      "**“Soch ke batayenge.”** “Bilkul. Kya main parso ek baar call kar loon, ya aap counsellor se ek baar baat karna chahenge?”",
      "**“Ghar pe baat karni hai.”** “Achha idea hai. Counselling session mein parents bhi aa sakte hain, toh sab ek saath clear ho jayega.”",
      "**“Mujhe call mat karo.”** Apologise, stop, and mark the lead as do-not-call the same minute.",
    ] },

    { type: "h2", text: "What to write down after every call" },
    { type: "table", head: ["Field", "Example"], rows: [
      ["Course and batch", "Class 11 JEE, evening batch"],
      ["Start date", "April 2027"],
      ["Mode", "Classroom"],
      ["Decision maker", "Father"],
      ["Next step", "Counselling requested, 27 Dec, 6 pm"],
      ["Notes", "Asked about instalments"],
    ] },

    { type: "h2", text: "Speed matters more than the script" },
    { type: "p", text: "During admission season, counsellors spend hours answering the same questions about fees and batches, while new enquiries wait. A family that hears back the same day is far easier to talk to than one that has already visited two other institutes." },
    { type: "p", text: "CallWale AI can make this first call for you, in Hindi or English. It uses this kind of script, answers only from course details you approve, never promises admission, scholarships or placements, and requests a counselling slot for your team to confirm. See [AI calling for education institutes](/industries/education)." },
  ],
  faq: [
    ["How soon should I call an admission enquiry?", "The same day, ideally within a few hours. Interest fades quickly, and under TRAI rules an enquiry only supports commercial calls for seven days."],
    ["Should I tell the fees on the first call?", "Yes, if the family asks and you have an approved figure. Give it clearly and explain what is included, then move to the next step."],
    ["How long should an admission enquiry call be?", "Two to four minutes. The goal is to understand the need and book a counselling session, not to complete the admission on the phone."],
    ["Can an AI make admission enquiry calls?", "Yes. An AI voice agent can call enquiries, ask these questions and request a counselling slot, as long as it answers only from approved information and follows TRAI rules for automated calls."],
  ],
  sources: [
    { title: "TRAI: TCCCPR (Third Amendment) Regulations, 18 September 2026", url: "https://www.trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf" },
  ],
};
