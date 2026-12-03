import type { Metadata } from "next";
import "@/components/landing/landing.css";
import { Calculator } from "@/components/landing/Calculator";
import { DemoCall } from "@/components/landing/DemoCall";
import { PilotForm } from "@/components/landing/PilotForm";
import { Reveal } from "@/components/landing/Reveal";
import { StickyCta } from "@/components/landing/StickyCta";
import { INDUSTRIES } from "@/components/landing/industries";

export const metadata: Metadata = {
  title: "Crari AI: an AI caller that books your next conversation",
  description: "Riya phones your leads and customers in Hindi or English, answers from your own facts, and books the next step: a site visit, an advisor call, a service visit or an appointment.",
};

const STEPS = [
  { t: "Give Riya your facts", d: "Share your brochure, price list or FAQs. For property, upload the brochure and Riya learns it. For other industries we set it up with you during the pilot." },
  { t: "Riya makes the call", d: "She phones each lead or customer in Hindi or English, says she is an AI assistant, answers from your facts, and offers two time slots." },
  { t: "Your team takes over", d: "The request lands on the record with the full call. Your team confirms the time and meets the customer." },
];
const FEATS = [
  { t: "Every call, saved", d: "The transcript, the result and the length of each call sit on the lead, so you never wonder what was said." },
  { t: "One place for every lead", d: "Leads, calls, follow-ups and bookings live in one simple CRM, so nothing is lost between teams." },
  { t: "Built for teams and BPOs", d: "Give each person only the leads they should see. Each of your clients can see only their own project." },
];
const TRUST = [
  { t: "She sticks to your facts", d: "Riya answers only from what you give her. If she is asked something she does not have, she says a colleague will follow up." },
  { t: "Your team stays in charge", d: "Riya requests the booking. Your team confirms it, so no customer is promised a time you cannot keep." },
  { t: "Honest from the first sentence", d: "Every call opens by saying it is an AI assistant, and every call can be reviewed later." },
];

export default function Home() {
  return (
    <div className="vl" id="top">
      <header className="top"><div className="wrap in">
        <a className="logo" href="#top"><i />Crari AI</a>
        <nav aria-label="Sections"><a href="#how">How it works</a><a href="#who">Who it is for</a><a href="#save">Your time</a><a href="#trust">Why it is safe</a><a href="/login">Log in</a></nav>
        <a className="btn btn-primary" href="#pilot">Request a pilot</a>
      </div></header>

      <main>
        <section className="hero"><div className="wrap grid">
          <div>
            <span className="pill"><b />Early pilot · a small number of teams</span>
            <h1>Turn every enquiry into a <em>booked next step.</em></h1>
            <p className="lead">Riya is an AI caller. She phones your leads and customers in Hindi or English, answers from your own facts, and books the next step: a site visit, an advisor call, a service visit or an appointment. Your team gets back the time spent on first calls.</p>
            <div className="cta"><a className="btn btn-primary" href="#pilot">Request a pilot</a><a className="btn btn-line" href="#how">See how it works</a></div>
            <div className="ticks"><span>Calls under 15 seconds are not charged</span><span>Every call saved on the record</span><span>Your team confirms every booking</span></div>
          </div>
          <DemoCall />
        </div></section>

        <section id="how"><div className="wrap">
          <Reveal><div className="eyebrow">How it works</div><h2>Three steps from a new enquiry to a booked conversation.</h2></Reveal>
          <div className="steps">
            {STEPS.map((s, i) => <Reveal key={s.t} delay={i * 90}><div className="step"><div className="n">{i + 1}</div><h3>{s.t}</h3><p>{s.d}</p></div></Reveal>)}
          </div>
        </div></section>

        <section id="who"><div className="wrap">
          <Reveal><div className="eyebrow">Who it is for</div><h2>Any team that has to start a lot of conversations.</h2>
            <p className="lead">Property is the first industry we have built in full. For the others, we set Riya up with you during the pilot, using your own script and facts.</p></Reveal>
          <div className="indgrid">
            {INDUSTRIES.map((x, i) => (
              <Reveal key={x.id} delay={i * 70}><div className="ind">
                <span className="ic" aria-hidden="true">{x.icon}</span>
                <h3>{x.name}</h3>
                <p>{x.job}</p>
                <span className={`badge ${x.status === "built" ? "" : "pilot"}`}>{x.status === "built" ? "Built in full" : "Set up with you in the pilot"}</span>
                {x.note && <small>{x.note}</small>}
              </div></Reveal>
            ))}
          </div>
          <Reveal><p className="lead" style={{ marginTop: 22 }}>Do not see your industry? <a href="#pilot" style={{ color: "var(--brand)", fontWeight: 600 }}>Tell us what you need.</a> Riya follows whatever script and facts you give her.</p></Reveal>
        </div></section>

        <section id="save" style={{ paddingTop: 8 }}><div className="wrap">
          <Reveal><div className="eyebrow">Try it with your numbers</div><h2>How much calling time could you get back?</h2>
            <p className="lead">Move the two sliders to match your team.</p></Reveal>
          <Reveal><Calculator /></Reveal>
          <div className="feats">
            {FEATS.map((f, i) => <Reveal key={f.t} delay={i * 90}><div className="feat"><i /><h3>{f.t}</h3><p>{f.d}</p></div></Reveal>)}
          </div>
        </div></section>

        <section id="trust" className="band"><div className="wrap">
          <Reveal><div className="eyebrow">Built to be trusted with your leads</div><h2>She says only what you have given her.</h2>
            <p className="lead">A caller speaks in your name. These three rules are part of how Riya works.</p></Reveal>
          <div className="principles">
            {TRUST.map((t, i) => <Reveal key={t.t} delay={i * 90}><div className="principle"><h3>{t.t}</h3><p>{t.d}</p></div></Reveal>)}
          </div>
        </div></section>

        <section id="pilot" className="pilot"><div className="wrap pilotgrid">
          <Reveal>
            <div className="eyebrow">Request a pilot</div>
            <h2>See Riya on your own leads.</h2>
            <p className="lead">Leave your name and number. We will set Riya up for one use case, and you will see exactly what she says to your customers.</p>
            <div className="fair"><span aria-hidden="true" style={{ fontSize: 24 }}>⏱</span><div><b>Fair by design</b><span style={{ color: "var(--muted)", fontSize: 15 }}>If a call ends within 15 seconds, you are not charged for it. No payment is taken on this page.</span></div></div>
          </Reveal>
          <Reveal delay={100}><div className="card formcard"><PilotForm /></div></Reveal>
        </div></section>
      </main>

      <footer><div className="wrap in"><span>© Crari AI · early pilot</span><a href="/login">Log in</a></div></footer>
      <StickyCta />
    </div>
  );
}
