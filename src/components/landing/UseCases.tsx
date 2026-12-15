"use client";

import { useState } from "react";
import { BookDemo } from "@/components/site/DemoProvider";

type Case = { id: string; icon: string; name: string; title: string; text: string; flow: string[]; handoff: string };

const CASES: Case[] = [
  { id: "speed", icon: "ri-timer-flash-line", name: "Speed to lead", title: "Call a new enquiry while they are still looking.", text: "When a form, ad or portal lead arrives, the agent can ring them straight away, ask what they need and note the answers on the lead.", flow: ["New enquiry arrives", "Agent calls and asks 2 to 3 questions", "Need and timing saved on the lead"], handoff: "Warm leads go to your team with a requested callback." },
  { id: "noshow", icon: "ri-calendar-check-line", name: "Visit and appointment reminders", title: "Remind people before the visit, not after the miss.", text: "A short call confirms the time, offers another slot if the person cannot make it, and records the answer for your front desk.", flow: ["Booked visit is due", "Agent calls to confirm", "Confirmed or a new time requested"], handoff: "Your team confirms any change of time." },
  { id: "cod", icon: "ri-truck-line", name: "Order confirmation", title: "Confirm cash-on-delivery orders before they ship.", text: "The agent checks the order with the customer, notes the preferred delivery day and flags anything that needs a person.", flow: ["COD order placed", "Agent confirms order and day", "Preference saved on the order"], handoff: "Your team confirms dispatch." },
  { id: "renew", icon: "ri-refresh-line", name: "Renewals and old leads", title: "Reach people your team never got back to.", text: "Run the agent over lapsed renewals or old enquiries, in batches you choose, only for people whose consent is on record.", flow: ["You pick a list and a time window", "Agent calls, respecting opt-outs", "Interested people are passed on"], handoff: "Anyone who asks to stop is not called again." },
];

/** Use cases as tabs: the visitor picks the job, and sees the three steps and the hand-over. */
export function UseCases() {
  const [i, setI] = useState(0);
  const c = CASES[i];
  return (
    <div className="uc">
      <div className="uc-tabs" role="tablist" aria-label="Choose a use case">
        {CASES.map((x, n) => (
          <button key={x.id} type="button" role="tab" id={`uc-tab-${x.id}`} aria-selected={n === i} aria-controls="uc-panel" tabIndex={n === i ? 0 : -1} className={n === i ? "on" : ""} onClick={() => setI(n)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                const next = (n + (e.key === "ArrowRight" ? 1 : CASES.length - 1)) % CASES.length;
                setI(next);
                document.getElementById(`uc-tab-${CASES[next].id}`)?.focus();
              }
            }}>
            <i className={x.icon} aria-hidden="true" />{x.name}
          </button>
        ))}
      </div>
      <div className="uc-panel card" id="uc-panel" role="tabpanel" aria-labelledby={`uc-tab-${c.id}`} key={c.id}>
        <div className="uc-copy">
          <h3>{c.title}</h3>
          <p>{c.text}</p>
          <p className="uc-hand"><i className="ri-user-follow-line" aria-hidden="true" /> {c.handoff}</p>
          <BookDemo className="btn btn-primary" where="usecase">See this in a demo <span aria-hidden="true">→</span></BookDemo>
        </div>
        <ol className="uc-flow">{c.flow.map((f, n) => <li key={f}><span>{n + 1}</span>{f}</li>)}</ol>
      </div>
    </div>
  );
}
