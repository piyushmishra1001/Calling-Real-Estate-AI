"use client";

import { useActionState, useEffect, useState } from "react";
import { requestPilot } from "@/app/(site)/actions";
import { CONSENT_TEXT, PILOT_INTERESTS } from "@/lib/pilot-request";
import { trackConversion } from "@/lib/rampify";

export function PilotForm({ autoFocus = false, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const [state, action, pending] = useActionState(requestPilot, undefined);
  // Where the visitor came from (?utm_source=...), kept for the visit so the demo request can be credited to the right channel.
  const [source, setSource] = useState("");
  useEffect(() => {
    try {
      const fromUrl = new URLSearchParams(location.search).get("utm_source");
      if (fromUrl) sessionStorage.setItem("cw_src", fromUrl.slice(0, 40));
      setSource(sessionStorage.getItem("cw_src") ?? "");
    } catch { /* storage blocked: leave it blank */ }
  }, []);
  useEffect(() => { if (state?.done) trackConversion("booking_demo"); }, [state?.done]);
  if (state?.done) {
    return (
      <div className="thanks" role="status">
        <span className="thanks-tick" aria-hidden="true"><i className="ri-check-line" /></span>
        <h3>Thank you, {state.done.name}.</h3>
        <p>We have your request. Here is what happens next:</p>
        <ol className="next">
          <li>One of us reads your request personally.</li>
          <li>We call or WhatsApp you on the number you gave.</li>
          <li>We agree one project to try our agents on, and show you the calls.</li>
        </ol>
        {onDone && <button type="button" className="btn btn-line" onClick={onDone}>Close</button>}
      </div>
    );
  }
  return (
    <form action={action} noValidate className="pform">
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <div className="row"><label htmlFor="p-name">Your name</label><input id="p-name" name="name" type="text" autoComplete="name" required autoFocus={autoFocus} placeholder="Asha Rao" /></div>
      <div className="row"><label htmlFor="p-phone">Mobile number</label><input id="p-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="98765 43210" /></div>
      <div className="row"><label htmlFor="p-int">What is your business? <span className="opt">optional</span></label>
        <select id="p-int" name="interest" defaultValue=""><option value="">Choose one</option>{PILOT_INTERESTS.map((i) => <option key={i.value} value={i.value}>{i.label}</option>)}</select></div>
      <input type="hidden" name="source" value={source} />
      <div className="hp" aria-hidden="true"><label htmlFor="p-web">Website</label><input id="p-web" name="website" type="text" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn btn-primary btn-block" disabled={pending}>{pending ? "Sending…" : "Request my demo"}</button>
      <p className="consent">{CONSENT_TEXT} <a href="/privacy">Privacy</a></p>
    </form>
  );
}
