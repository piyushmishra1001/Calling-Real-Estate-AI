import { existsSync } from "node:fs";
import { join } from "node:path";
import { AGENTS } from "@/components/site/agents";
import { INDUSTRY_PAGES, hrefFor } from "@/components/site/industry-pages";
import type { Metadata } from "next";
import { Calculator } from "@/components/landing/Calculator";
import { HowSteps } from "@/components/landing/HowSteps";
import { UseCases } from "@/components/landing/UseCases";
import { DemoCall } from "@/components/landing/DemoCall";
import { VoicePlayer } from "@/components/landing/VoicePlayer";
import { BookDemo } from "@/components/site/DemoProvider";
import { JsonLd } from "@/components/site/JsonLd";
import { Mark } from "@/components/site/Mark";
import { BRAND, CONTACT_EMAIL, DESCRIPTION, INSTAGRAM_URL, SITE_URL, THREADS_URL } from "@/components/site/config";
// Other ways people write the brand. Helps Google match "call wale" to this site.
const ALT_NAMES = ["CallWale", "Call Wale", "Call Wale AI", "callwale.com"];
import { pageMetadata } from "@/components/site/metadata";
import { FAQ } from "@/components/site/content";

export const metadata: Metadata = pageMetadata({ path: "/", title: `${BRAND}: AI calling agent in Hindi and English`, description: DESCRIPTION, absoluteTitle: true });

const problems = [
  ["ri-timer-flash-line", "The first call comes late", "A customer who enquired this morning is comparing other options by evening. Manual calling rarely keeps up with new enquiries."],
  ["ri-repeat-line", "The same questions, all day", "Your best people spend hours answering the same basics about price, features and timelines."],
  ["ri-file-unknow-line", "Nothing on record", "Notes live in notebooks and chats. When someone leaves your team, what the customer said leaves with them."],
] as const;

const abilities = [
  ["ri-translate-2", "Speaks their language", "English and Hindi, switching with the customer. More Indian languages are on the way."],
  ["ri-book-open-line", "Knows your business", "Upload a brochure or share approved facts. Your agent answers from those facts and nothing else."],
  ["ri-chat-check-line", "Asks the right questions", "Short, natural questions, one at a time, to understand what the customer is really looking for."],
  ["ri-user-star-line", "Hands over to a person", "Warm leads are passed to your team, with a requested appointment, visit or callback and the whole conversation attached."],
  ["ri-shield-check-line", "Respects the customer", "Stops when asked, never pretends to be human, and never promises what your team has not approved."],
  ["ri-file-list-3-line", "Records everything", "Every call's outcome and transcript is saved on the lead, so nothing depends on someone's memory."],
] as const;

const steps = [
  ["Add your knowledge", "Upload a brochure, price list or FAQ, or share the facts customers ask about. We turn them into a clear fact sheet."],
  ["Approve it", "A named person on your team reviews and approves the facts. Until then, no agent calls for that project."],
  ["The agent starts the conversation", "It calls the enquiry, answers their questions from your facts and asks about their needs."],
  ["Your team takes over", "Warm leads appear in your workspace with the outcome and transcript, ready for a confirmed booking or meeting."],
] as const;

const trust = [
  ["ri-book-open-line", "Grounded in your facts", "Your agent uses only information you have approved. For anything else it says a colleague will follow up."],
  ["ri-user-follow-line", "A person confirms", "The agent requests visits and meetings. Your team confirms them, so no customer is promised something you have not agreed to."],
  ["ri-hand-heart-line", "Consent and opt-out", "The workspace checks consent and opt-outs before campaign calls, and the agent ends politely when someone asks it to stop."],
  ["ri-lock-2-line", "Separated by business", "Each organisation's leads, calls and knowledge are separated from everyone else's, with roles for your team."],
] as const;

// A recorded file in public/voices wins; otherwise the voice worker serves the sample (generated once, then cached by the CDN).
const VOICE_WORKER = process.env.NEXT_PUBLIC_VOICE_WORKER_URL || "https://leadpilot-voice-worker.vercel.app";
const sampleSrc = (key: string) => (existsSync(join(process.cwd(), "public", "voices", `${key}.wav`)) ? `/voices/${key}.wav` : `${VOICE_WORKER}/voice-sample/${key}.wav`);

export default function Home() {
  return (
    <>
      <JsonLd data={[
        { "@context": "https://schema.org", "@type": "Organization", "@id": `${SITE_URL}/#organization`, name: BRAND, alternateName: ALT_NAMES, url: SITE_URL, logo: `${SITE_URL}/icon-512.png`, email: CONTACT_EMAIL, areaServed: "IN", description: DESCRIPTION, sameAs: [INSTAGRAM_URL, THREADS_URL] },
        { "@context": "https://schema.org", "@type": "WebSite", name: BRAND, alternateName: ALT_NAMES, url: SITE_URL, publisher: { "@id": `${SITE_URL}/#organization` }, inLanguage: "en-IN" },
        { "@context": "https://schema.org", "@type": "SoftwareApplication", name: `${BRAND} voice agents`, applicationCategory: "BusinessApplication", operatingSystem: "Web", description: DESCRIPTION, url: SITE_URL, inLanguage: ["en-IN", "hi-IN"] },
        { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
      ]} />

      <section className="hero"><div className="wrap hero-grid">
        <div className="hero-copy">
          <p className="status-pill"><span className="status-dot" /> AI voice agents for Indian businesses</p>
          <h1>Call every lead while they are <em>still interested.</em></h1>
          <p className="lead">CallWale AI&rsquo;s voice agents, Riya, Arjun and Meera, phone your new enquiries in Hindi and English, answer from facts you have approved, and hand warm leads to your team with the conversation attached.</p>
          <div className="cta"><BookDemo className="btn btn-primary btn-lg" where="hero">Book a demo <span aria-hidden="true">→</span></BookDemo><a className="btn btn-line btn-lg" href="#how">See how it works</a></div>
          <ul className="ticks"><li>Hindi and English</li><li>Answers only from your approved facts</li><li>Your team confirms every booking</li></ul>
        </div>
        <div id="product" className="hero-demo"><DemoCall /><p className="sim-note">An example conversation with made-up names.</p></div>
      </div></section>

      <section className="problem" id="problem"><div className="wrap">
        <div className="section-intro"><div><span className="eyebrow">The problem</span><h2>Enquiries do not wait. Teams cannot call everyone.</h2></div><p className="lead">Every new enquiry is a customer who is interested right now. Most teams lose some of them in the gap between interest and the first good conversation.</p></div>
        <div className="cards3">{problems.map(([icon, t, c]) => <article className="card-plain" key={t}><i className={icon} aria-hidden="true" /><h3>{t}</h3><p>{c}</p></article>)}</div>
        <p className="bridge"><span>So we built voice agents.</span> They take the first conversation, so your people can spend their time on the customers who are ready to talk.</p>
      </div></section>

      <section className="meet" id="meet"><div className="wrap">
        <div className="section-intro"><div><span className="eyebrow">Meet the agents</span><h2>A first conversation that never gets skipped.</h2></div><p className="lead">Choose the agent that suits your brand. Each one is polite, brief and prepared, and knows where its job ends and your team&rsquo;s begins.</p></div>
        <div className="agents-row">{AGENTS.map((a) => <article className="agent-card" key={a.key}><span className="avatar" aria-hidden="true">{a.name[0]}</span><h3>{a.name}</h3><span className="voice">{a.voice} · English and Hindi</span><p>{a.note}</p><VoicePlayer src={sampleSrc(a.key)} label={a.name} /></article>)}</div>
        <div className="grid3">{abilities.map(([icon, t, c]) => <article className="tile" key={t}><span className="tile-icon"><i className={icon} aria-hidden="true" /></span><h3>{t}</h3><p>{c}</p></article>)}</div>
      </div></section>

      <section id="how" className="how"><div className="wrap">
        <div className="section-intro"><div><span className="eyebrow">How it works</span><h2>From your information to a booked next step.</h2></div><p className="lead">Your business information is the foundation of every conversation. Setup is mostly one upload and one approval.</p></div>
        <HowSteps steps={steps} />
      </div></section>

      <section className="workspace" id="workspace"><div className="wrap workspace-grid">
        <div className="workspace-copy"><span className="eyebrow">The workspace</span><h2>Clarity after every call.</h2><p className="lead">Know what each customer needs, what was said and what your team should do next, all in one place.</p>
          <div className="feature-lines">
            <div><i className="ri-list-check-3" aria-hidden="true" /><span><strong>Conversations in context</strong><small>Call history, outcome and transcript beside each lead.</small></span></div>
            <div><i className="ri-calendar-event-line" aria-hidden="true" /><span><strong>Visible next steps</strong><small>Requested visits and callbacks waiting for your team.</small></span></div>
            <div><i className="ri-shield-user-line" aria-hidden="true" /><span><strong>Roles for your team</strong><small>Admins, employees and read-only client views.</small></span></div>
          </div></div>
        <div className="mock" role="img" aria-label="Illustrative sales workspace with sample data">
          <div className="mock-top"><Mark /><strong>Sales workspace</strong><span>Sample data</span></div>
          <div className="mock-body"><aside aria-hidden="true"><span className="selected"><i className="ri-dashboard-line" /> Overview</span><span><i className="ri-team-line" /> Leads</span><span><i className="ri-building-line" /> Campaigns</span><span><i className="ri-phone-line" /> Calls</span><span><i className="ri-calendar-line" /> Visits</span></aside>
            <div className="mock-main">
              <div className="mock-heading"><strong>Today&rsquo;s activity</strong><span>Illustrative</span></div>
              <div className="mock-kpis"><div><small>Calls reviewed</small><b>48</b></div><div><small>Qualified leads</small><b>16</b></div><div><small>Callbacks requested</small><b>7</b></div></div>
              <div className="mock-table"><div className="mock-row heading"><span>Customer</span><span>Outcome</span></div>{[["Aarav M.", "Callback requested"], ["Neha S.", "Callback requested"], ["Rohan K.", "Qualified"], ["Meera P.", "Callback requested"]].map(([n, o]) => <div className="mock-row" key={n}><span><i className="ri-user-3-line" />{n}</span><span className="mock-status">{o}</span></div>)}</div>
              <div className="mock-detail"><i className="ri-file-list-3-line" /><div><strong>Latest call summary</strong><p>Interested in the annual plan. Prefers a callback this evening. Team to confirm the time.</p></div></div>
            </div></div>
        </div>
      </div></section>

      <section id="usecases" className="usecases"><div className="wrap">
        <div className="section-intro"><div><span className="eyebrow">Use cases</span><h2>One agent, the job you need done.</h2></div><p className="lead">Pick a job to see what the agent does and what it passes to your team.</p></div>
        <UseCases />
      </div></section>

      <section id="who" className="solutions"><div className="wrap">
        <div className="section-intro"><div><span className="eyebrow">Industries</span><h2>For every team that talks to customers.</h2></div><p className="lead">Pick your industry to see what the agent does for it, what it hands to your team and what it will never do.</p></div>
        <div className="ind-grid">{INDUSTRY_PAGES.map((i) => <a className="ind-card box-link" key={i.slug} href={hrefFor(i)}><i className={i.icon} aria-hidden="true" /><h3>{i.name}</h3><p>{i.card}</p><span className="more">See how it works <span aria-hidden="true">→</span></span></a>)}</div>
        <p className="ind-more">Do not see your industry? <BookDemo className="" where="industries">Tell us what you need</BookDemo>, and we will show you how an agent would handle it.</p>
      </div></section>

      <section id="save" className="value"><div className="wrap">
        <div className="section-intro"><div><span className="eyebrow">The value of time</span><h2>What could your team do with more time?</h2></div><p className="lead">Use your own numbers to estimate the hours spent on first calls, and the lead spend that waits too long for one.</p></div>
        <Calculator />
      </div></section>

      <section id="trust" className="band"><div className="wrap">
        <div className="section-intro"><div><span className="eyebrow">Trust by design</span><h2>Your business. Your rules.</h2></div><p className="lead">A voice agent speaks in your name. These are built into how our agents and the workspace work, not settings to remember.</p></div>
        <div className="grid4">{trust.map(([icon, t, c]) => <article className="principle" key={t}><i className={icon} aria-hidden="true" /><h3>{t}</h3><p>{c}</p></article>)}</div>
      </div></section>

      <section id="pricing" className="pricing"><div className="wrap">
        <div className="section-intro"><div><span className="eyebrow">Pricing</span><h2>Pay for conversations, not seats.</h2></div><p className="lead">Simple per-minute pricing, set for your business. We share your rate in the demo, before you commit to anything.</p></div>
        <div className="cards3">
          <article className="card-plain"><i className="ri-timer-line" aria-hidden="true" /><h3>Per minute of conversation</h3><p>You pay for time spent talking to customers. No per-seat licence for each agent.</p></article>
          <article className="card-plain"><i className="ri-wallet-3-line" aria-hidden="true" /><h3>A prepaid balance</h3><p>Top up when you like and watch your balance and statement in the workspace.</p></article>
          <article className="card-plain"><i className="ri-hourglass-line" aria-hidden="true" /><h3>Billed in 30-second steps</h3><p>Every answered call is billed in 30-second steps at your per-minute rate. Calls nobody answers are never charged.</p></article>
        </div>
        <div className="center"><BookDemo className="btn btn-primary btn-lg" where="pricing">Get your rate in a demo</BookDemo></div>
      </div></section>

      <section id="faq" className="faq"><div className="wrap faq-grid">
        <div className="faq-head"><span className="eyebrow">Good to know</span><h2>Questions, answered.</h2><p className="lead">Short answers to what teams ask us before they book a demo.</p>
          <div className="faq-help"><i className="ri-chat-smile-3-line" aria-hidden="true" /><div><strong>Still have a question?</strong><p>Book a short demo and ask us directly.</p></div><BookDemo className="btn btn-primary" where="faq">Book a demo</BookDemo></div>
        </div>
        <div className="faq-list">{FAQ.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}<span aria-hidden="true" /></summary><p>{a}</p></details>)}</div>
      </div></section>

      <section className="final"><div className="wrap">
        <div className="final-card"><div><h2>Meet your next sales agent.</h2><p>Tell us about your business and we will arrange a short, personal demo of our agents on a use case like yours.</p></div><BookDemo className="btn btn-accent btn-lg" where="final">Book a demo <span aria-hidden="true">→</span></BookDemo></div>
      </div></section>
    </>
  );
}
