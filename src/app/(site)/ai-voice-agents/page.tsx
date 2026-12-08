import { SolutionPage, solutionMetadata, type Solution } from "@/components/site/SolutionPage";

const S: Solution = {
  path: "/ai-voice-agents", title: "AI voice agents for sales teams", metaTitle: "AI voice agents for sales teams",
  description: "Riya is an AI voice agent that speaks with your leads in Hindi and English, answers from approved facts and hands warm leads to your sales team.",
  lead: "Meet Riya, a voice agent that handles the first conversation so your team can handle the second.", serviceType: "AI voice agent",
  sections: [
    { h: "What Riya does on a call", items: [["Introduces herself", "by name and company, and checks it is a good time."], ["Understands the need", "with one short question at a time."], ["Answers from your facts", "and says a colleague will follow up on anything else."], ["Records the next step", "such as a callback or a visit request."]] },
    { h: "Voices and languages", p: "Riya speaks English and Hindi and switches with the customer. You can choose between a few voices and personas. Other Indian languages are in testing and are not yet offered to customers." },
    { h: "Honest by design", p: "The agent does not invent prices, offers or promises. If a customer asks whether they are speaking to an AI, it says so." },
  ],
  qa: [["Can it replace my sales team?", "No. It handles first contact and follow-up. Your team closes."], ["Can I hear it first?", "Yes. Book a demo and we will play it on a sample project, or on your own leads."]],
  related: [["/","Home"],["/ai-calling","AI calling software for businesses in India"],["/ai-voice-agents","AI voice agents for sales teams"],["/real-estate","AI calling for real estate"],["/lead-qualification","AI lead qualification"],["/appointment-booking","AI appointment requests"]]
};

export const metadata = solutionMetadata(S);
export default function Page() { return <SolutionPage s={S} />; }
