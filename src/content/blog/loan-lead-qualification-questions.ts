import type { Post } from "./types";

export const post: Post = {
  slug: "loan-lead-qualification-questions",
  title: "Loan lead qualification: the three questions to ask first",
  metaTitle: "Loan lead qualification questions to ask first",
  description: "The three questions to ask a loan enquiry before an advisor calls, with a 11 Indian languages script, call notes, and what never to ask on the phone.",
  summary: "Before a loan enquiry reaches your advisor, ask three questions: what the loan is for, roughly how much is needed, and by when. These sort serious enquiries from casual ones without making eligibility promises. Leave eligibility, rates and documents to the advisor, and never ask for an OTP, PIN, card details or ID numbers on a qualification call.",
  published: "2026-12-24",
  updated: "2026-12-24",
  category: "Lending",
  topic: "loan lead qualification questions",
  industries: ["banking-finance"],
  blocks: [
    { type: "h2", text: "Why only three questions" },
    { type: "p", text: "A first call is not an application. Its job is to find out whether the person is serious and which advisor or product team should speak to them. Three short questions do that. Ten questions turn a helpful call into an interrogation, and people hang up." },
    { type: "table", head: ["Question", "Why it matters"], rows: [
      ["What is the loan for?", "Routes the lead to the right product: home, business, personal, vehicle or education"],
      ["Roughly how much?", "A range is enough. It tells the advisor which products to prepare"],
      ["By when do you need it?", "Separates someone who needs money this month from someone exploring"],
    ] },

    { type: "h2", text: "The script (Hinglish)" },
    { type: "script", lines: [
      ["Opening", "Namaste, kya main [name] se baat kar raha hoon? Main [company] se bol raha hoon. Aapne [loan type] ke liye enquiry ki thi. Do minute baat ho sakti hai?"],
      ["Purpose", "Loan kis kaam ke liye chahiye?"],
      ["Amount", "Roughly kitne amount ka soch rahe hain? Ek range bata dijiye."],
      ["Timeline", "Aapko yeh kab tak chahiye?"],
      ["Next step", "Theek hai. Hamare advisor aapko eligibility, rate aur documents ke baare mein detail mein batayenge. Kya kal [time] par unka call theek rahega?"],
    ] },
    { type: "h3", text: "In English" },
    { type: "script", lines: [
      ["Questions", "What is the loan for? Roughly how much are you looking for, as a range? By when do you need it?"],
      ["Next step", "Thank you. Our advisor will explain eligibility, rates and documents. Is tomorrow at [time] a good time for their call?"],
    ] },

    { type: "h2", text: "What to leave to the advisor" },
    { type: "ul", items: [
      "**Eligibility.** Do not say “you are eligible” or “you will get it”. Only your credit team can decide that.",
      "**Interest rates.** Share only an approved range, and say the final rate depends on the advisor's assessment.",
      "**Documents and advice.** Which documents, which product, and whether the loan suits the person are advisor conversations.",
    ] },

    { type: "h2", text: "Never ask for these on the phone" },
    { type: "note", text: "No OTP, no PIN, no card number or CVV, no full Aadhaar or PAN number, no bank login. Fraudsters use these exact requests, and customers are right to hang up." },
    { type: "p", text: "Say so on the call when it helps: “Hum aapse kabhi OTP ya PIN nahi maangenge.” It builds trust faster than any pitch." },

    { type: "h2", text: "What to write down" },
    { type: "table", head: ["Field", "Example"], rows: [
      ["Purpose", "Business loan, shop stock"],
      ["Amount range", "₹5–8 lakh"],
      ["Timeline", "Within a month"],
      ["Preferred call time", "After 6 pm"],
      ["Next step", "Advisor call requested, 28 Dec, 11 am"],
      ["Basis for calling", "Website enquiry, 24 Dec"],
    ] },

    { type: "h2", text: "Rules to keep in mind" },
    { type: "ul", items: [
      "Call enquiries quickly. Under TRAI's 2026 amendment, an enquiry supports commercial calls for seven days.",
      "Use 140 numbers for promotional calls. Entities regulated by RBI, SEBI, IRDAI or PFRDA use 1600 numbers for service calls to existing customers.",
      "Automated and AI voice calls must be declared to the telecom operator in advance.",
      "Follow your organisation's fair practices code and RBI requirements on how customers are approached.",
    ] },
    { type: "p", text: "Details are in our guide to [TRAI rules for AI calling in India](/blog/trai-rules-ai-calling)." },

    { type: "h2", text: "Can an AI ask these questions?" },
    { type: "p", text: "Yes, and it is a good fit, because the questions are fixed and the answers are short. CallWale AI calls loan and card enquiries in 11 Indian languages, asks only the screening questions you approve, records the answers, and requests an advisor call. It gives no financial advice, states no rates you have not approved, and never asks for OTPs, PINs or ID numbers. See [AI calling for banks, NBFCs and lenders](/industries/banking-finance)." },
  ],
  faq: [
    ["What questions should I ask a loan lead first?", "Three: what the loan is for, roughly how much is needed, and by when. Leave eligibility, rates and documents to the advisor."],
    ["Should I check eligibility on the first call?", "No. Record the answers and let your credit or advisory team decide eligibility. Promising eligibility on a screening call misleads customers."],
    ["Is it safe to ask for PAN or Aadhaar on a call?", "Do not ask for full ID numbers, OTPs, PINs or card details on a qualification call. Collect documents through your secure official process."],
    ["How quickly should a loan enquiry be called?", "The same day. Under TRAI rules, an enquiry supports commercial calls for seven days, and interest fades much faster than that."],
  ],
  sources: [
    { title: "TRAI: TCCCPR (Third Amendment) Regulations, 18 September 2026", url: "https://www.trai.gov.in/sites/default/files/2026-09/Regulation_18092026.pdf" },
    { title: "TRAI press release on 1600 and 140 number series, July 2026", url: "https://trai.gov.in/sites/default/files/2026-07/PR_No91of2026.pdf" },
  ],
};
