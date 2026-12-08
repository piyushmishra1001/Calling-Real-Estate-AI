"use client";
import { useRef } from "react";
export function DemoPopup() {
 const dialog = useRef<HTMLDialogElement>(null);
 return <><button type="button" className="btn btn-primary" onClick={()=>dialog.current?.showModal()}>Book a demo</button><dialog ref={dialog} className="demo-dialog" aria-labelledby="demo-popup-title"><button type="button" className="dialog-close" aria-label="Close demo dialog" onClick={()=>dialog.current?.close()}>×</button><span className="eyebrow">CallWale AI</span><h2 id="demo-popup-title">Meet your AI voice agent.</h2><p>Tell us about your business and explore a personalized pilot. No payment is required to request a demo.</p><a className="btn btn-primary" href="#pilot" onClick={()=>dialog.current?.close()}>Continue to demo request</a><p style={{fontSize:12,marginTop:16}}>Read our <a href="/privacy">privacy notice</a> before submitting your details.</p></dialog></>;
}
