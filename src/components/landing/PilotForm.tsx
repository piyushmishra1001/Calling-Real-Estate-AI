"use client";

import { useActionState } from "react";
import { requestPilot } from "@/app/(site)/actions";
import { CONSENT_TEXT, PILOT_INTERESTS } from "@/lib/pilot-request";

export function PilotForm() {
  const [state, action, pending] = useActionState(requestPilot, undefined);
  if (state?.done) {
    return (
      <div className="thanks" role="status">
        <h3>Thank you, {state.done.name}.</h3>
        <p>We have your request. Here is what happens next:</p>
        <ul className="next">
          <li>One of us reads your request personally.</li>
          <li>We call or WhatsApp you on the number you gave.</li>
          <li>We agree one project to try Riya on, and show you the calls.</li>
        </ul>
      </div>
    );
  }
  return (
    <form action={action} noValidate>
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <div className="row"><label htmlFor="p-name">Your name</label><input id="p-name" name="name" type="text" autoComplete="name" required placeholder="Asha Rao" /></div>
      <div className="row"><label htmlFor="p-phone">Mobile number</label><input id="p-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="98765 43210" /></div>
      <div className="row"><label htmlFor="p-int">What is your business? <span style={{ color: "var(--v-soft)" }}>(optional)</span></label>
        <select id="p-int" name="interest" defaultValue=""><option value="">Choose one</option>{PILOT_INTERESTS.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}</select></div>
      <div className="hp" aria-hidden="true"><label htmlFor="p-web">Website</label><input id="p-web" name="website" type="text" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn btn-primary" style={{ width: "100%" }} disabled={pending}>{pending ? "Sending…" : "Request my pilot"}</button>
      <p className="consent">{CONSENT_TEXT} Read our <a href="/privacy" style={{textDecoration:"underline"}}>privacy notice</a>.</p>
    </form>
  );
}
