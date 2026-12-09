import { Mark } from "./Mark";
import { BRAND, CONTACT_EMAIL } from "./config";
import { BookDemo } from "./DemoProvider";

export function SiteFooter() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <a className="logo" href="/" aria-label={`${BRAND} home`}><Mark /><span>CallWale<span className="brand-ai">AI</span></span></a>
            <p>An AI voice agent that talks to your leads in Hindi and English and brings the next step back to your team.</p>
            <BookDemo className="btn btn-accent" where="footer" />
          </div>
          <nav aria-label="Product"><h2>Product</h2><a href="/#product">Meet Riya</a><a href="/#how">How it works</a><a href="/#workspace">The workspace</a><a href="/#pricing">Pricing</a><a href="/#faq">FAQ</a></nav>
          <nav aria-label="Solutions"><h2>Solutions</h2><a href="/ai-calling">AI calling software</a><a href="/ai-voice-agents">AI voice agents</a><a href="/real-estate">Real estate</a><a href="/lead-qualification">Lead qualification</a><a href="/appointment-booking">Appointment requests</a><a href="/#who">BPOs and sales teams</a><a href="/#who">Financial services</a><a href="/#who">Education</a><a href="/#who">Service businesses</a></nav>
          <nav aria-label="Company"><h2>Company</h2><a href="/#demo">Contact us</a>{CONTACT_EMAIL && <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>}<a href="/login">Log in</a><a href="/privacy">Privacy policy</a><a href="/acceptable-use">Acceptable use</a><a href="/terms">Terms of use</a></nav>
        </div>
        <div className="foot-base">
          <span>© {new Date().getFullYear()} {BRAND}. Made in India.</span>
          <span>Early pilot. Example conversations on this site are simulated and use made-up names.</span>
        </div>
      </div>
    </footer>
  );
}
