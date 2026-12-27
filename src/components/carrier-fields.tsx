"use client";

import { useState } from "react";
import { input, label } from "./ui";

/** Carrier choice for one client's phone line: shows only the login fields that carrier needs. Hidden fields stay in the form, so nothing is lost on switching. */
export function CarrierFields({ provider, hasLine }: { provider: string; hasLine: boolean }) {
  const [p, setP] = useState(provider);
  const keep = hasLine ? "leave blank to keep" : "";
  return (
    <>
      <div><label className={label} htmlFor="carrier">Carrier</label>
        <select id="carrier" name="provider" value={p} onChange={(e) => setP(e.target.value)} className={input}><option value="plivo">Plivo</option><option value="vobiz">Vobiz</option><option value="exotel">Exotel</option></select></div>
      <div className="sm:col-span-3 grid gap-2 sm:grid-cols-3" hidden={p === "exotel"}>
        <div><label className={label} htmlFor="aid">Auth ID</label><input id="aid" name="vobiz_auth_id" className={input} autoComplete="off" placeholder={p === "plivo" ? "From the Plivo Home page" : "MA_…"} /></div>
        <div><label className={label} htmlFor="atk">Auth token</label><input id="atk" name="vobiz_token" type="password" className={input} autoComplete="new-password" placeholder={keep} /></div>
        <div><label className={label} htmlFor="wk">Voice worker address</label><input id="wk" name="worker_url" className={input} placeholder="https://leadpilot-voice-worker.vercel.app" /></div>
      </div>
      <div className="sm:col-span-3 grid gap-2 sm:grid-cols-3" hidden={p !== "exotel"}>
        <div><label className={label} htmlFor="xs">Account SID</label><input id="xs" name="account_sid" className={input} autoComplete="off" /></div>
        <div><label className={label} htmlFor="xk">API key</label><input id="xk" name="api_key" className={input} autoComplete="off" /></div>
        <div><label className={label} htmlFor="xt">API token</label><input id="xt" name="api_token" type="password" className={input} autoComplete="new-password" placeholder={keep} /></div>
        <div><label className={label} htmlFor="xd">Subdomain (optional)</label><input id="xd" name="subdomain" className={input} placeholder="api.exotel.com" /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="xf">Voice flow URL</label><input id="xf" name="flow_url" className={input} placeholder="http://my.exotel.com/…/exoml/start_voice/…" /></div>
      </div>
    </>
  );
}
