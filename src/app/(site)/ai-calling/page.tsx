import { SolutionPage, solutionMetadata, type Solution } from "@/components/site/SolutionPage";

const S: Solution = {
  path: "/ai-calling", title: "AI calling software for businesses in India", metaTitle: "AI calling software for businesses in India",
  description: "Automated outbound calls in 13 languages with an AI voice agent, your approved business facts and a built-in CRM. Built for Indian sales teams.",
  lead: "Call new enquiries while they are still interested, and give your team the outcome of every call.", serviceType: "AI outbound calling software",
  sections: [
    { h: "What AI calling does", p: "An AI voice agent phones your leads, has a short conversation in the customer's language, answers from facts you have approved, and records what the customer wants next. Your team spends its time on people who are ready to talk." },
    { h: "How a campaign runs", items: [["Choose the leads.", "Start from enquiries you are permitted to contact."], ["Approve the facts.", "The agent only talks about information you have reviewed."], ["Review outcomes.", "Each call leaves an outcome, a transcript and a next step on the lead."]] },
    { h: "Getting started", p: "Calling availability depends on the telephony and voice services configured for your account, and we agree the workflow and contact list with you before any call is placed." },
  ],
  qa: [["Is this a robocall system?", "It is not a recorded robocall. It holds a two-way conversation, stops when asked, and only calls leads you have the right to contact. Under TRAI rules an AI voice call is still an automated call, so its use must be declared to the telecom operator in advance."], ["Which languages are supported?", "13 languages: Hindi, English, Marathi, Tamil, Telugu, Kannada, Bengali, Gujarati, Malayalam, Punjabi, Odia, Assamese and Nepali. We confirm the voice with you on a test call before you go live."], ["How is it priced?", "Plans start at ₹5 per minute of answered call, from a prepaid balance. The CRM is included."]],
  related: [["/blog/what-is-ai-calling","What is AI calling? A plain guide"],["/blog/trai-rules-ai-calling","TRAI rules for AI calling in India"],["/","Home"],["/ai-calling","AI calling software for businesses in India"],["/ai-voice-agents","AI voice agents for sales teams"],["/real-estate","AI calling for real estate"],["/lead-qualification","AI lead qualification"],["/appointment-booking","AI appointment requests"]]
};

export const metadata = solutionMetadata(S);
export default function Page() { return <SolutionPage s={S} />; }
