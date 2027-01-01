import { AgentPanel } from "@/components/site/AgentPanel";
import { PRICE_FACTS } from "@/components/site/facts";
import { INDUSTRY_PAGES, hrefFor } from "@/components/site/industry-pages";
import type { Metadata } from "next";
import { OfferGate } from "@/components/landing/OfferGate";
import { offerLive } from "@/lib/offer";
import { Calculator } from "@/components/landing/Calculator";
import { HowSteps } from "@/components/landing/HowSteps";
import { UseCases } from "@/components/landing/UseCases";
import { DemoCall } from "@/components/landing/DemoCall";
import { BookDemo, CallMe } from "@/components/site/DemoProvider";
import { JsonLd } from "@/components/site/JsonLd";
import { Mark } from "@/components/site/Mark";
import { BRAND, CONTACT_EMAIL, DESCRIPTION, INSTAGRAM_URL, SITE_URL, THREADS_URL } from "@/components/site/config";
// Other ways people write the brand. Helps Google match "call wale" to this site.
const ALT_NAMES = ["CallWale", "Call Wale", "Call Wale AI", "callwale.com"];
import { pageMetadata } from "@/components/site/metadata";
import { FAQ } from "@/components/site/content";

export const metadata: Metadata = pageMetadata({ path: "/", title: `${BRAND}: AI calling agent in 13 languages`, description: DESCRIPTION, absoluteTitle: true });

const abilities = [
  ["ri-translate-2", "Speaks their language", "13 languages, and it switches when the customer does."],
  ["ri-book-open-line", "Keeps to your facts", "It answers only from what you approve. For anything else, a colleague follows up."],
  ["ri-chat-check-line", "Asks the right questions", "Short and natural, one at a time, saved on the lead."],
  ["ri-user-star-line", "Hands over to a person", "It requests the visit or meeting. Your team confirms it."],
  ["ri-shield-check-line", "Respects the customer", "Consent and opt-outs are checked before campaign calls. It stops when asked and never pretends to be human."],
  ["ri-lock-2-line", "Keeps businesses apart", "Your leads, calls and knowledge are separate from everyone else’s."],
] as const;

const steps = [
  ["Add your knowledge", "Upload a brochure, price list or FAQ. We turn it into a fact sheet."],
  ["Approve it", "A named person on your team approves the facts. No calls until then."],
  ["The agent calls", "It answers questions from your facts and asks what they need."],
  ["Your team takes over", "Warm leads arrive with the outcome and transcript."],
] as const;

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
          <p className="lead">CallWale AI&rsquo;s voice agents call your enquiries in 13 languages, answer from facts you approve, and hand warm leads to your team.</p>
          <div className="cta"><BookDemo className="btn btn-primary btn-lg" where="hero">Book a demo <span aria-hidden="true">→</span></BookDemo><CallMe className="btn btn-line btn-lg" where="hero-call"><i className="ri-phone-line" aria-hidden="true" /> Get a call in 60 seconds</CallMe></div>
          <ul className="ticks"><li>From ₹5 per minute</li><li>Answers only from your approved facts</li><li>Your team confirms every booking</li></ul>
        </div>
        <div id="product" className="hero-demo"><DemoCall /><p className="sim-note">An example conversation with made-up names.</p></div>
      </div></section>

      <section className="meet" id="meet"><div className="wrap">
        <div className="section-intro"><h2>Meet Riya, Arjun and Meera</h2><p className="lead">Three voices, 13 languages, one set of facts you approve. Press play.</p></div>
        <AgentPanel />
        <ul className="can-rows" id="trust">{abilities.map(([icon, t, c]) => <li key={t}><i className={icon} aria-hidden="true" /><span><strong>{t}</strong><small>{c}</small></span></li>)}</ul>
      </div></section>

      <section id="how" className="how"><div className="wrap">
        <div className="section-intro"><h2>Live in four simple steps</h2><p className="lead">Share your facts, approve them, and let the agent make the calls.</p></div>
        <HowSteps steps={steps} />
      </div></section>

      <section className="workspace" id="workspace"><div className="wrap workspace-grid">
        <div className="workspace-copy"><h2>Every call, on record</h2><p className="lead">Outcome, transcript and next step, right beside each lead.</p>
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
        <div className="section-intro"><h2>Pick a job. We&rsquo;ll make the calls.</h2><p className="lead">See what the agent does, and what it hands to your team.</p></div>
        <UseCases />
      </div></section>

      <section id="who" className="solutions"><div className="wrap">
        <div className="section-intro"><h2>Built for your industry</h2><p className="lead">Education, lending, insurance, clinics and more.</p></div>
        <ul className="ind-rows">{INDUSTRY_PAGES.map((i) => <li key={i.slug}><a className="box-link" href={hrefFor(i)}><i className={i.icon} aria-hidden="true" /><span><strong>{i.name}</strong><small>{i.card}</small></span><span className="go" aria-hidden="true">→</span></a></li>)}</ul>
        <p className="ind-more">Do not see your industry? <BookDemo className="" where="industries">Tell us what you need</BookDemo>, and we will show you how an agent would handle it.</p>
      </div></section>

      <section id="save" className="value"><div className="wrap">
        <div className="section-intro"><h2>What slow follow-up costs you</h2><p className="lead">Try it with your own numbers.</p></div>
        <Calculator />
      </div></section>

      <section id="pricing" className="pricing"><div className="wrap">
        <div className="section-intro"><h2>Pay only for talk time</h2><p className="lead">Starts at ₹5 per minute. No seat licences, CRM included.</p></div>
        {offerLive() && <OfferGate><div className="offer"><div><h3>New Year offer: ₹4 per minute on every plan</h3><p>No setup fee. Start with 1,000 minutes for ₹4,000. Phone number ₹600 a month. Taxes extra where they apply. Ends 5 January 2027.</p></div><BookDemo className="btn btn-primary" where="offer">Claim the offer</BookDemo></div></OfferGate>}
        <dl className="facts facts-wide">{PRICE_FACTS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </div></section>

      <section id="faq" className="faq"><div className="wrap faq-grid">
        <div className="faq-head"><span className="eyebrow">Good to know</span><h2>Questions? Answered.</h2><p className="lead">Quick answers before you book a demo.</p>
        </div>
        <div className="faq-list">{FAQ.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}<span aria-hidden="true" /></summary><p>{a}</p></details>)}</div>
      </div></section>

      <section className="final"><div className="wrap">
        <div className="final-card"><div><h2>Ready to call every lead?</h2><p>Book a short, personal demo on a use case like yours.</p></div><BookDemo className="btn btn-accent btn-lg" where="final">Book a demo <span aria-hidden="true">→</span></BookDemo></div>
      </div></section>
    </>
  );
}
