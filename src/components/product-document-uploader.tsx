"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { prepareBrochureUpload, readProductDocument, publishProductDocument } from "@/app/(app)/projects/[id]/brochure/actions";
import { btn, btnGhost, input, Notice } from "./ui";

export function ProductDocumentUploader({projectId}:{projectId:string}) {
  const fileRef=useRef<HTMLInputElement>(null);
  const router=useRouter();
  const [stage,setStage]=useState<"idle"|"uploading"|"reading"|"review"|"publishing"|"done">("idle");
  const [error,setError]=useState("");
  const [text,setText]=useState("");
  const [name,setName]=useState("");
  const [pages,setPages]=useState(0);
  const [truncated,setTruncated]=useState(false);
  const [verified,setVerified]=useState(false);
  const [version,setVersion]=useState<number|null>(null);
  const busy=stage==="uploading"||stage==="reading"||stage==="publishing";
  async function upload(file?:File) {
    if(!file||busy) return;
    setError(""); setVerified(false);
    if(!file.name.toLowerCase().endsWith(".pdf")&&file.type!=="application/pdf"){setError("Choose a PDF file.");return;}
    if(file.size>25*1024*1024){setError("Choose a PDF smaller than 25 MB.");return;}
    setName(file.name); setStage("uploading");
    try {
      const prep=await prepareBrochureUpload(projectId);
      if(!prep.ok) throw new Error(prep.error);
      const {error:uploadError}=await createBrowserSupabase().storage.from("brochures").uploadToSignedUrl(prep.path,prep.token,file,{contentType:"application/pdf"});
      if(uploadError) throw new Error("Upload failed. Check your connection and try again.");
      setStage("reading");
      const result=await readProductDocument(projectId,prep.path,file.name);
      if(!result.ok) throw new Error(result.error);
      setText(result.text);setPages(result.pages);setTruncated(result.truncated);setName(result.source);setStage("review");
    } catch(e){setError(e instanceof Error?e.message:"Could not read the file.");setStage("idle");}
    finally {if(fileRef.current)fileRef.current.value="";}
  }
  async function publish(){
    if(!verified||!text.trim()||busy)return;
    setStage("publishing");setError("");
    try {
      const result=await publishProductDocument(projectId,text,name,verified);
      if(!result.ok)throw new Error(result.error);
      setVersion(result.version);setStage("done");router.refresh();
    } catch(e){setError(e instanceof Error?e.message:"Could not save the knowledge.");setStage("review");}
  }
  return <div className="space-y-4">
    <input ref={fileRef} type="file" accept=".pdf,application/pdf" className="sr-only" aria-label="Choose product PDF" disabled={busy} onChange={e=>void upload(e.target.files?.[0])}/>
    {stage==="done"?<div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5"><div className="flex items-center gap-2 font-semibold text-emerald-800"><i className="ri-check-double-line text-xl" aria-hidden="true"/> Knowledge published</div><p className="mt-2 text-sm text-emerald-900">{name} · {version===null?"Saved":`Version ${version}`}. Available for the next eligible test call.</p><button type="button" className={btnGhost+" mt-4"} onClick={()=>{setStage("idle");setText("");setVerified(false);}}>Upload another PDF</button></div>:
    stage==="review"||stage==="publishing"?<div className="space-y-4">
      <div className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-white p-3"><i className="ri-file-pdf-2-line text-2xl text-[var(--brand)]" aria-hidden="true"/><div className="min-w-0 flex-1"><p className="break-all text-sm font-semibold">{name}</p><p className="text-xs text-[var(--text-body)]">{pages} pages read · {text.length.toLocaleString()} characters</p></div><button type="button" disabled={busy} onClick={()=>fileRef.current?.click()} className="text-sm font-medium text-[var(--brand)]">Replace</button></div>
      {truncated&&<Notice>The document exceeds the 10,000-character knowledge limit. Only the first section was loaded. Review and condense it or upload a shorter PDF before publishing.</Notice>}
      <div><label htmlFor="extracted-product-text" className="mb-2 block text-sm font-semibold">Extracted knowledge</label><textarea id="extracted-product-text" rows={9} maxLength={10000} disabled={busy} value={text} onChange={e=>{setText(e.target.value);setVerified(false);}} className={input+" resize-y py-3 leading-relaxed"} /><p className="mt-1 text-xs text-[var(--text-body)]">Check the wording, remove private data and retain only facts authorized for customer conversations.</p></div>
      <label className="flex items-start gap-3 rounded-xl bg-[var(--v-surface)] p-3 text-sm"><input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--brand)]" checked={verified} disabled={busy} onChange={e=>setVerified(e.target.checked)}/> <span>I reviewed these facts and authorize the agent to use them.</span></label>
      <button type="button" className={btn+" w-full sm:w-auto"} disabled={!verified||!text.trim()||busy} onClick={()=>void publish()}>{stage==="publishing"?"Publishing…":"Publish knowledge"}</button>
    </div>:<div className="rounded-2xl border border-dashed border-[var(--border-default)] bg-white p-6 text-center sm:p-9" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void upload(e.dataTransfer.files[0]);}}>
      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-2xl text-[var(--brand)]"><i className={busy?"ri-loader-4-line animate-spin":"ri-file-pdf-2-line"} aria-hidden="true"/></div>
      <p className="font-semibold tracking-tight">{stage==="uploading"?"Uploading document…":stage==="reading"?"Extracting document text…":"Upload your product document"}</p>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[var(--text-body)]">{busy?"Keep this page open while the document is processed.":"Brochures, product guides, price lists and FAQs. Drag and drop or choose a PDF."}</p>
      <button type="button" className={btn+" mt-5 w-full sm:w-auto"} disabled={busy} onClick={()=>fileRef.current?.click()}>Choose PDF</button>
      <p className="mt-3 text-xs text-[var(--text-body)]">Text-based PDF · Up to 25 MB · No LLM tokens</p>
    </div>}
    {error&&<div role="alert"><Notice tone="red">{error}</Notice></div>}
  </div>;
}
