import { SolutionPage, solutionMetadata, type Solution } from "@/components/site/SolutionPage";

const S: Solution = {
  path: "/appointment-booking", title: "AI appointment request automation", metaTitle: "AI appointment request automation",
  description: "An AI voice agent that asks customers for a preferred day for a visit, demo or call and passes the request to your team to confirm.",
  lead: "Turn interest into a requested appointment, confirmed by a person on your team.", serviceType: "AI appointment request automation",
  sections: [
    { h: "Requested, then confirmed", p: "The agent asks for a preferred day and time and saves it on the lead. A requested appointment is not a booking: your team confirms it, and only then is the customer told it is confirmed." },
    { h: "Why we do it this way", p: "It avoids double-booking and promises your team cannot keep, while still capturing intent the moment the customer expresses it." },
  ],
  qa: [["Can it connect to my calendar?", "Not yet. Requests appear in your CRM for your team to confirm."], ["What if the customer wants a different time?", "The agent notes it and your team follows up."]],
  related: [["/","Home"],["/ai-calling","AI calling software for businesses in India"],["/ai-voice-agents","AI voice agents for sales teams"],["/real-estate","AI calling for real estate"],["/lead-qualification","AI lead qualification"],["/appointment-booking","AI appointment requests"]]
};

export const metadata = solutionMetadata(S);
export default function Page() { return <SolutionPage s={S} />; }
