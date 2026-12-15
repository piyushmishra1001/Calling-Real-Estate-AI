"use client";

import { useState } from "react";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** A plain calculator. It only multiplies the visitor's own inputs, and says so. */
export function Calculator() {
  const [leads, setLeads] = useState(300);
  const [mins, setMins] = useState(5);
  const [cpl, setCpl] = useState(400);
  const [late, setLate] = useState(40);
  const hours = Math.round((leads * mins) / 60);
  const atRisk = Math.round((leads * cpl * late) / 100);
  return (
    <div className="calc">
      <div className="card panel">
        <div className="fld">
          <label htmlFor="leads">Leads or customers to call each month <span>{leads}</span></label>
          <input id="leads" type="range" min={50} max={3000} step={50} value={leads} onChange={(e) => setLeads(Number(e.target.value))} />
        </div>
        <div className="fld">
          <label htmlFor="mins">Minutes your team spends on a first call or reminder <span>{mins}</span></label>
          <input id="mins" type="range" min={2} max={15} step={1} value={mins} onChange={(e) => setMins(Number(e.target.value))} />
        </div>
        <div className="fld">
          <label htmlFor="cpl">What each lead costs you <span>{inr(cpl)}</span></label>
          <input id="cpl" type="range" min={50} max={3000} step={50} value={cpl} onChange={(e) => setCpl(Number(e.target.value))} />
        </div>
        <div className="fld" style={{ marginBottom: 0 }}>
          <label htmlFor="late">Share not called within 5 minutes <span>{late}%</span></label>
          <input id="late" type="range" min={0} max={100} step={5} value={late} onChange={(e) => setLate(Number(e.target.value))} />
        </div>
      </div>
      <div className="result" aria-live="polite">
        <div className="big">{hours} hours</div>
        <p>of first-call time a month that Riya could take off your team, so they can spend it on the conversations that need a person.</p>
        <div className="risk">
          <b>{inr(atRisk)}</b>
          <span>of your monthly lead spend sits on leads that wait more than 5 minutes for a first call.</span>
        </div>
        <small>An estimate from the four numbers you chose. It is not a promise of results.</small>
      </div>
    </div>
  );
}
