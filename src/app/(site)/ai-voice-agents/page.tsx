import { SolutionPage, solutionMetadata, type Solution } from "@/components/site/SolutionPage";

const S: Solution = {
  path: "/ai-voice-agents", title: "AI voice agents for sales teams", metaTitle: "AI voice agents for sales teams",
  description: "Riya, Arjun and Meera are AI voice agents that speak with your leads in 13 languages, answer from approved facts and hand warm leads to your sales team.",
  lead: "Meet Riya, Arjun and Meera: voice agents that handle the first conversation so your team can handle the second.", serviceType: "AI voice agent",
  sections: [
    { h: "Choose your agent", items: [["Riya", "a female voice."], ["Arjun", "a male voice, with Hindi forms to match."], ["Meera", "a second female voice."]] },
    { h: "What each agent does on a call", items: [["Introduces herself", "by name and company, and checks it is a good time."], ["Understands the need", "with one short question at a time."], ["Answers from your facts", "and says a colleague will follow up on anything else."], ["Records the next step", "such as a callback or a visit request."]] },
    { h: "Voices and languages", p: "The agents speak 13 languages, including Hindi, English, Marathi, Tamil, Telugu and Bengali, and switch with the customer. We confirm the voice with you on a test call before you go live. All three share the same facts and rules and differ in name and voice." },
    { h: "Honest by design", p: "The agent does not invent prices, offers or promises. If a customer asks whether they are speaking to an AI, it says so." },
  ],
  qa: [["Can it replace my sales team?", "No. It handles first contact and follow-up. Your team closes."], ["Can I hear it first?", "Yes. Book a demo and we will play it on a sample project, or on your own leads."]],
  related: [["/","Home"],["/ai-calling","AI calling software for businesses in India"],["/ai-voice-agents","AI voice agents for sales teams"],["/real-estate","AI calling for real estate"],["/lead-qualification","AI lead qualification"],["/appointment-booking","AI appointment requests"]]
};

export const metadata = solutionMetadata(S);
export default function Page() { return <SolutionPage s={S} />; }
