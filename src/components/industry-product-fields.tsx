"use client";
import { useState } from "react";
import { INDUSTRIES, QUESTIONS, validIndustry, type Industry } from "@/lib/product-industries";
import { input,label } from "./ui";

export function IndustryProductFields({partner=false}:{partner?:boolean}){
 const [industry,setIndustry]=useState<Industry|"">("");
 const property=industry==="real_estate";
 const field=(name:string,title:string,placeholder:string,required=false)=><div><label htmlFor={name} className={label}>{title}</label><input id={name} name={name} required={required} className={input} placeholder={placeholder}/></div>;
 return <div className="col-span-full space-y-5">
   <div><label htmlFor="industry" className={label}>Industry <span className="text-[var(--brand)]">*</span></label><select id="industry" name="industry" required value={industry} onChange={e=>setIndustry(validIndustry(e.target.value)?e.target.value:"")} className={input}><option value="" disabled>Select an industry</option>{INDUSTRIES.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><p className="mt-2 text-xs text-[var(--text-body)]">Choose the industry of the actual product or service being sold, even if your business is a BPO.</p></div>
   {industry&&<div key={industry} className="space-y-4">
   <div className="grid gap-4 sm:grid-cols-2">
   {field("name",property?"Project name":"Product or service name",property?"e.g. Sunrise Heights":"e.g. Sales outsourcing",true)}
   {field("developer",property?"Developer / brand":"Client / brand",property?"Developer name":"Business represented by the agent",!property)}
   {field("location",property?"Project location":"Business location (optional)",property?"City or locality":"City or service area")}
   </div>
   {property&&<details className="rounded-xl border border-[var(--border-subtle)] p-4"><summary className="cursor-pointer text-sm font-semibold">Property details (optional)</summary><div className="mt-4 grid gap-3 sm:grid-cols-2">{field("category","Property category","Residential / Commercial")}{field("configurations","Configurations","2 BHK, 3 BHK")}{field("possession","Possession","Expected handover")}{field("site_visit_address","Site-visit address","Full address")}</div></details>}
   <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--v-surface)] p-4"><div className="flex items-start gap-3"><i className="ri-file-pdf-2-line text-2xl text-[var(--brand)]" aria-hidden="true"/><div><p className="text-sm font-semibold">Next: upload your PDF</p><p className="mt-1 text-sm text-[var(--text-body)]">Create the product first. Then upload its brochure or guide to teach your agent. No need to fill out all the details now.</p></div></div></div>
   {partner&&!property&&<details className="rounded-xl border border-[var(--border-subtle)] p-4"><summary className="cursor-pointer text-sm font-semibold">Add knowledge manually instead (optional)</summary><div className="mt-3 space-y-3"><p className="text-sm text-[var(--text-body)]">Include any approved information about:</p><ul className="list-disc space-y-1 pl-5 text-sm">{QUESTIONS[industry].map(q=><li key={q}>{q}</li>)}</ul><label htmlFor="product_info" className={label}>Approved product information</label><textarea id="product_info" name="product_info" className={input+" py-3"} rows={5} maxLength={10000}/><label className="flex items-start gap-2 text-sm"><input type="checkbox" name="verified" className="mt-1"/>I confirm these facts are accurate and authorized.</label></div></details>}
   </div>}
 </div>;
}
