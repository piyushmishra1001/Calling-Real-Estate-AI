"use client";

import { useActionState, useEffect, useState } from "react";
import { trackConversion } from "@/lib/rampify";
import { requestCallNow } from "@/app/(site)/actions";
import { WEB_CALL_AGENTS, WEB_CALL_CONSENT, WEB_CALL_LANGS } from "@/lib/web-callback";

type Live = "dialling" | "talking" | "done" | "not_answered" | "rejected" | "failed";
const LINE: Record<Live, string> = {
  dialling: "Calling you now. Please pick up in a few seconds.",
  talking: "Connected. Enjoy the conversation.",
  done: "Call finished. Thank you for talking to us.",
  not_answered: "We could not reach you. Check your number and try again, or book a demo.",
  rejected: "The call could not go through. Please check your number and try again.",
  failed: "The call could not be placed. We have saved your number and will call you.",
};

/** Follows the call so the visitor sees it ringing, answered or missed. Stops after two minutes. */
function Progress({ callId }: { callId: string }) {
  const [s, setS] = useState<Live>("dialling");
  useEffect(() => {
    let stop = false;
    const t0 = Date.now();
    const tick = async () => {
      try {
        const r = await fetch(`/api/site/call-status/${callId}`, { cache: "no-store" });
        if (r.ok && !stop) { const j = (await r.json()) as { state: Live }; setS(j.state); if (j.state !== "dialling" && j.state !== "talking") return; }
      } catch { /* try again */ }
      if (!stop && Date.now() - t0 < 180_000) setTimeout(tick, 3000);
    };
    tick();
    return () => { stop = true; };
  }, [callId]);
  return <p className="callnow-line" role="status">{LINE[s]}</p>;
}

export function CallNowForm({ autoFocus = false, onDone }: { autoFocus?: boolean; onDone?: () => void }) {
  const [state, action, pending] = useActionState(requestCallNow, undefined);
  const [source, setSource] = useState("");
  useEffect(() => { try { setSource(sessionStorage.getItem("cw_src") ?? ""); } catch { /* blocked */ } }, []);
  const got = Boolean(state?.calling || state?.later);
  useEffect(() => { if (got) trackConversion("booking_callback"); }, [got]);

  if (state?.calling) {
    return (
      <div className="thanks" role="status">
        <span className="thanks-tick" aria-hidden="true"><i className="ri-phone-line" /></span>
        <h3>{state.calling.agent} is calling you, {state.calling.name}.</h3>
        <Progress callId={state.calling.callId} />
        {onDone && <button type="button" className="btn btn-line" onClick={onDone}>Close</button>}
      </div>
    );
  }
  if (state?.later) {
    return (
      <div className="thanks" role="status">
        <span className="thanks-tick" aria-hidden="true"><i className="ri-check-line" /></span>
        <h3>We have your number.</h3>
        <p>Our agents call between 9 am and 9 pm IST, and we could not ring you this minute. We will call you as soon as we can.</p>
        {onDone && <button type="button" className="btn btn-line" onClick={onDone}>Close</button>}
      </div>
    );
  }
  return (
    <form action={action} noValidate className="pform">
      {state?.error && <p className="err" role="alert">{state.error}</p>}
      <div className="row"><label htmlFor="c-name">Your name</label><input id="c-name" name="name" type="text" autoComplete="name" required autoFocus={autoFocus} placeholder="Asha Rao" /></div>
      <div className="row"><label htmlFor="c-phone">Mobile number</label><input id="c-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" required placeholder="98765 43210" /></div>
      <div className="row two">
        <div><label htmlFor="c-agent">Who should call?</label><select id="c-agent" name="agent" defaultValue="riya">{WEB_CALL_AGENTS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></div>
        <div><label htmlFor="c-lang">Language</label><select id="c-lang" name="language" defaultValue="hi-IN">{WEB_CALL_LANGS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></div>
      </div>
      <input type="hidden" name="source" value={source} />
      <div className="hp" aria-hidden="true"><label htmlFor="c-web">Website</label><input id="c-web" name="website" type="text" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn btn-primary btn-block" disabled={pending}>{pending ? "Calling…" : "Call me now"}</button>
      <p className="consent">{WEB_CALL_CONSENT} <a href="/privacy">Privacy</a></p>
    </form>
  );
}
