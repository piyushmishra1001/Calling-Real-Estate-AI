import { SolutionPage, solutionMetadata, type Solution } from "@/components/site/SolutionPage";

const S: Solution = {
  path: "/lead-qualification", title: "AI lead qualification for sales teams", metaTitle: "AI lead qualification for sales teams",
  description: "Qualify new enquiries with an AI voice agent: ask the right questions, capture requirements and pass warm leads to your team with the conversation attached.",
  lead: "Find out who is ready to buy before your team picks up the phone.", serviceType: "AI lead qualification",
  sections: [
    { h: "From enquiry to qualified lead", items: [["Fast first call.", "Every new enquiry is called, not just the ones your team reaches."], ["Requirements captured.", "Budget, timeline and needs are saved on the lead."], ["Clear outcome.", "Interested, call back later, not interested or needs a person."]] },
    { h: "What your team sees", p: "Each lead shows the call outcome, the transcript and the next step, so the first human call starts from context instead of from zero." },
  ],
  qa: [["Does the AI score leads?", "It records what the customer said and the outcome. Your team decides who to prioritise."], ["Does it work with my existing leads?", "You can import a list. During the pilot we agree the contact list with you first."]],
  related: [["/","Home"],["/ai-calling","AI calling software for businesses in India"],["/ai-voice-agents","AI voice agents for sales teams"],["/real-estate","AI calling for real estate"],["/lead-qualification","AI lead qualification"],["/appointment-booking","AI appointment requests"]]
};

export const metadata = solutionMetadata(S);
export default function Page() { return <SolutionPage s={S} />; }
