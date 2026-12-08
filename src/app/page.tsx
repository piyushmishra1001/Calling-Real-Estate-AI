import type { Metadata } from "next";
import "@/components/landing/landing.css";
import { Calculator } from "@/components/landing/Calculator";
import { DemoCall } from "@/components/landing/DemoCall";
import { PilotForm } from "@/components/landing/PilotForm";
import { StickyCta } from "@/components/landing/StickyCta";

export const metadata: Metadata = {
  title: { absolute: "CallWale AI | AI Calling Software & Voice Agents in India" },
  alternates: { canonical: "/" },
  openGraph: { title: "CallWale AI | AI Calling Software & Voice Agents", description: "AI-powered outbound calls, lead qualification and appointment requests for Indian businesses.", url: "/", type: "website", siteName: "CallWale AI", locale: "en_IN" },
  description: "AI calling software for Indian businesses. Explore AI voice agents for outbound sales calls, lead qualification and appointment requests with an integrated CRM.",
};

const solutions = [
  ["ri-team-line", "BPOs and sales teams", "Manage multiple client brands, products and enquiry workflows from one business workspace.", "Tailored pilot"],
  ["ri-building-2-line", "Real estate", "Turn property enquiries into qualified buyers and site-visit requests.", "Initial pilot focus"],
  ["ri-bank-line", "Financial services", "Follow up on enquiries and arrange conversations with your advisors.", "Tailored pilot"],
  ["ri-graduation-cap-line", "Education", "Engage prospective students and coordinate counselling sessions.", "Tailored pilot"],
  ["ri-customer-service-2-line", "Service businesses", "Capture customer needs and coordinate service visits and callbacks.", "Tailored pilot"],
];
const faq = [
  ["Do I need technical knowledge?", "No. For real estate, start with a text-based PDF brochure. For other industries, we work with you to prepare approved information during the pilot."],
  ["Which languages can I use?", "The voice pilot is designed for English and Hindi. We validate language performance for your use case before activating campaigns."],
  ["What if the agent does not know the answer?", "The agent is instructed to use approved business information and refer unanswered questions to your team rather than invent details."],
  ["Can I review conversations?", "The CRM is designed to keep call outcomes and transcripts with each lead. We validate the available records during the pilot."],
  ["Can the agent confirm appointments?", "Riya records the requested appointment. Your team confirms availability. A visit request is not a guaranteed booking."],
  ["How much does it cost?", "We discuss your use case, calling volume and applicable telephony costs before you commit. Requesting a demo does not take a payment."],
];
function Mark() { return <span className="brandmark" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none"><path d="M8 16v-3m5 7v-11m5 14V6m5 13v-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/></svg></span>; }

export default function Home() {
  return (
    <div className="vl premium" id="top">
      <a href="#main" className="skip">Skip to content</a>
      <header className="top"><div className="wrap in">
        <a className="logo" href="#top" aria-label="CallWale AI home"><Mark/><span>CallWale<span className="brand-ai">AI</span></span></a>
        <nav aria-label="Main navigation"><a href="#product">Product</a><a href="#how">How it works</a><a href="#who">Solutions</a><a href="#trust">Trust</a></nav>
        <div className="nav-actions"><a className="login-link" href="/login">Log in</a><a className="btn btn-primary" href="#pilot">Book a demo</a></div>
      </div><nav className="mobile-nav" aria-label="Mobile navigation"><a href="#product">Product</a><a href="#how">How it works</a><a href="#who">Solutions</a><a href="#trust">Trust</a></nav></header>
      <main id="main">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ "@context": "https://schema.org", "@type": "Organization", name: "CallWale AI", url: "https://callwale.com", logo: "https://callwale.com/brand-icon.svg" }) }}/>
        <section className="hero"><div className="wrap">
          <div className="hero-copy">
            <p className="overline">AI calling agents for businesses</p>
            <h1>You grow.<br className="hero-break"/> <em>AI calls.</em></h1>
            <p className="lead">AI calling software for sales teams. Automate outbound conversations, qualify leads and capture appointment requests with AI voice agents and an integrated CRM.</p>
            <div className="cta"><a className="btn btn-primary" href="#pilot">Book a personalized demo <span aria-hidden="true">↗</span></a><a className="text-link" href="#product">Explore AI calling <span aria-hidden="true">↓</span></a></div>
            <p className="hero-note">For sales teams, BPOs and customer-facing businesses. Real estate and tailored industry pilots.</p>
          </div>
          <div className="product-stage" id="product">
            <div className="stage-top"><span><span className="status-dot"/> CallWale / Voice workspace</span><span>Interactive example</span></div>
            <div className="stage-grid">
              <div className="stage-story"><p className="overline">Meet Riya, your AI voice agent.</p><h2>A better first conversation.</h2><p>From a new enquiry to a meaningful next step. Explore an illustrative conversation and see how the outcome reaches your CRM.</p><div className="stage-metrics"><div><i className="ri-translate-2" aria-hidden="true"/><span>English &amp; Hindi</span></div><div><i className="ri-book-open-line" aria-hidden="true"/><span>Your business knowledge</span></div><div><i className="ri-calendar-check-line" aria-hidden="true"/><span>Appointment requests</span></div></div><small>Simulated transcript, not a live call or recording.</small></div>
              <DemoCall />
            </div>
          </div>
          <div className="capability-strip"><span>One workspace. Four essentials.</span><div><span><i className="ri-phone-line" aria-hidden="true"/> Voice</span><span><i className="ri-book-open-line" aria-hidden="true"/> Knowledge</span><span><i className="ri-team-line" aria-hidden="true"/> CRM</span><span><i className="ri-calendar-check-line" aria-hidden="true"/> Follow-ups</span></div></div>
        </div></section>

        <section id="how" className="how-section"><div className="wrap">
          <div className="section-intro"><div><span className="eyebrow">How it works</span><h2>Less setup.<br/>More selling.</h2></div><p className="lead">Your business information becomes the foundation for every conversation.</p></div>
          <div className="steps">
            <article className="step"><div className="step-visual file-visual"><div className="paper"><i className="ri-file-text-line" aria-hidden="true"/><span>Project brochure.pdf</span><small>Project knowledge</small><b/><b/><b/></div><div className="mini-label"><i className="ri-check-line" aria-hidden="true"/> Facts extracted</div></div><span className="step-no">01</span><h3>Teach your agent.</h3><p>Upload a text-based property brochure or share approved business information.</p></article>
            <article className="step"><div className="step-visual voice-visual"><div className="voice-orb"><i className="ri-mic-line" aria-hidden="true"/></div><div className="static-wave" aria-hidden="true">{[12,22,36,18,46,58,28,44,18,30,12].map((h,i)=><b key={i} style={{height:h}}/>)}</div><div className="mini-label">Riya / AI voice agent</div></div><span className="step-no">02</span><h3>Start conversations.</h3><p>Engage interested customers, answer questions and capture their requirements.</p></article>
            <article className="step"><div className="step-visual visit-visual"><div className="visit-ticket"><small>Visit requested</small><strong>Monday</strong><span>6:00 PM – 6:30 PM</span><div><i className="ri-calendar-check-line" aria-hidden="true"/> Team to confirm</div></div></div><span className="step-no">03</span><h3>Move the lead forward.</h3><p>Review the conversation and follow up on appointment requests in your CRM.</p></article>
          </div>
        </div></section>

        <section className="workspace-section"><div className="wrap workspace-grid">
          <div className="workspace-copy"><span className="eyebrow">The workspace</span><h2>Clarity after every AI call.</h2><p className="lead">Know what your customers need, what was discussed and what your team should do next.</p><div className="feature-lines"><div><i className="ri-list-check-3" aria-hidden="true"/><span><strong>Conversations in context</strong><small>Call history and outcomes alongside each lead.</small></span></div><div><i className="ri-calendar-event-line" aria-hidden="true"/><span><strong>Visible next steps</strong><small>Requested visits and callbacks for your team.</small></span></div><div><i className="ri-shield-user-line" aria-hidden="true"/><span><strong>Team-based access</strong><small>Roles and organization-scoped records.</small></span></div></div></div>
          <div className="workspace-preview" aria-label="Illustrative CRM workspace">
            <div className="mock-top"><Mark/><strong>Sales workspace</strong><span>Sample data</span></div>
            <div className="mock-body"><aside aria-hidden="true"><span className="selected"><i className="ri-dashboard-line"/> Overview</span><span><i className="ri-team-line"/> Leads</span><span><i className="ri-building-line"/> Projects</span><span><i className="ri-phone-line"/> Calls</span><span><i className="ri-calendar-line"/> Visits</span></aside><div className="mock-main">
              <div className="mock-heading"><strong>Today's activity</strong><span>Illustrative</span></div>
              <div className="mock-kpis"><div><small>Calls reviewed</small><b>48</b></div><div><small>Qualified leads</small><b>16</b></div><div><small>Visit requests</small><b>7</b></div></div>
              <div className="mock-table"><div className="mock-row heading"><span>Customer</span><span>Outcome</span></div>{[["Aarav M.","Visit requested"],["Neha S.","Callback requested"],["Rohan K.","Qualified"],["Meera P.","Visit requested"]].map(([name,outcome])=><div className="mock-row" key={name}><span><i className="ri-user-3-line" aria-hidden="true"/>{name}</span><span className="mock-status">{outcome}</span></div>)}</div>
              <div className="mock-detail"><i className="ri-file-list-3-line" aria-hidden="true"/><div><strong>Latest call summary</strong><p>Looking for a 2 BHK. Prefers a weekend visit. Team to confirm availability.</p></div></div>
            </div></div>
          </div>
        </div></section>

        <section id="who" className="solutions"><div className="wrap">
          <div className="section-intro"><div><span className="eyebrow">Solutions</span><h2>Built around<br/>your business.</h2></div><p className="lead">Start with real estate, or explore a tailored pilot for your industry.</p></div>
          <div className="solution-list">{solutions.map(([icon,title,copy,status])=><article key={title}><i className={icon} aria-hidden="true"/><div><h3>{title}</h3><p>{copy}</p></div><span>{status}</span></article>)}</div>
        </div></section>

        <section id="save" className="value-section"><div className="wrap"><div className="section-intro"><div><span className="eyebrow">The value of time</span><h2>What could your team<br/>do with more time?</h2></div><p className="lead">Use your own numbers to estimate the hours spent on first calls each month.</p></div><Calculator/></div></section>

        <section id="trust" className="band"><div className="wrap"><span className="eyebrow">Trust by design</span><h2>Your business.<br/>Your rules.</h2><p className="lead">A voice agent represents your business. Accuracy, transparency and control matter.</p><div className="principles"><article className="principle"><i className="ri-book-open-line" aria-hidden="true"/><h3>Grounded in your facts.</h3><p>Agents are instructed to use approved information and avoid inventing answers.</p></article><article className="principle"><i className="ri-shield-user-line" aria-hidden="true"/><h3>Human oversight.</h3><p>Your team confirms appointment requests. AI identity and opt-out requests must be respected.</p></article><article className="principle"><i className="ri-lock-2-line" aria-hidden="true"/><h3>Business-level access.</h3><p>Organization-scoped records and team roles are part of the CRM design.</p></article></div></div></section>

        <section className="faq-section"><div className="wrap faq-grid"><div><span className="eyebrow">Good to know</span><h2>Questions?<br/>Answered.</h2></div><div className="faq-list">{faq.map(([q,a])=><details key={q}><summary>{q}<span aria-hidden="true">+</span></summary><p>{a}</p></details>)}</div></div></section>

        <section id="pilot" className="pilot"><div className="wrap pilotgrid"><div><span className="eyebrow">Start here</span><h2>Meet your<br/>next sales agent.</h2><p className="lead">Tell us a little about your business. We'll arrange a personalized demo and explore how CallWale fits your sales process.</p><p className="hero-note">No payment required to request a demo.</p></div><div className="card formcard"><h3>Let's talk.</h3><p className="form-intro">Leave your name and number. Our team will get in touch.</p><PilotForm/></div></div></section>
      </main>
      <footer><div className="wrap in"><a className="logo" href="#top"><Mark/><span>CallWale<span className="brand-ai">AI</span></span></a><span>© CallWale AI · Early pilot</span><div className="seo-links" aria-label="Explore solutions"><a href="/ai-calling">AI calling software for businesses in India</a><a href="/ai-voice-agents">AI voice agents for sales teams</a><a href="/real-estate">AI calling for real estate</a><a href="/lead-qualification">AI lead qualification for sales teams</a><a href="/appointment-booking">AI appointment request automation</a></div><div className="footer-links"><a href="#product">Product</a><a href="#pilot">Contact</a><a href="/login">Log in</a></div></div></footer>
      <StickyCta/>
    </div>
  );
}
