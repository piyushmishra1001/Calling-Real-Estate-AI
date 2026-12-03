"use client";

import { useState } from "react";

/** A plain time calculator. It only multiplies the visitor's own inputs, and says so. */
export function Calculator() {
  const [leads, setLeads] = useState(300);
  const [mins, setMins] = useState(5);
  const hours = Math.round((leads * mins) / 60);
  return (
    <div className="calc">
      <div className="card panel">
        <div className="fld">
          <label htmlFor="leads">Leads or customers to call each month <span>{leads}</span></label>
          <input id="leads" type="range" min={50} max={3000} step={50} value={leads} onChange={(e) => setLeads(Number(e.target.value))} />
        </div>
        <div className="fld" style={{ marginBottom: 0 }}>
          <label htmlFor="mins">Minutes your team spends on a first call or reminder <span>{mins}</span></label>
          <input id="mins" type="range" min={2} max={15} step={1} value={mins} onChange={(e) => setMins(Number(e.target.value))} />
        </div>
      </div>
      <div className="result" aria-live="polite">
        <div className="big">{hours} hours</div>
        <p>of first-call time a month that Riya could take off your team, so they can spend it on the conversations that need a person.</p>
        <small>An estimate from the two numbers you chose. It is not a promise of results.</small>
      </div>
    </div>
  );
}
