export const INDUSTRIES = [
["real_estate","Real estate"],["education","Education & training"],["finance","Financial services & insurance"],["support","Customer support"],["retail","Retail / e-commerce"],["recruitment","Recruitment"],["healthcare","Healthcare appointments"],["other","Other / BPO / business services"]
] as const;
export type Industry = typeof INDUSTRIES[number][0];
export function validIndustry(v:string):v is Industry {return INDUSTRIES.some(([id])=>id===v);}
export function industryOf(category:string|null|undefined):Industry {
 const code=category?.startsWith("industry:")?category.slice(9):"real_estate";
 return validIndustry(code)?code:"other";
}
export function industryLabel(industry:Industry){return INDUSTRIES.find(([id])=>id===industry)?.[1]??"Other";}
export const QUESTIONS:Record<Industry,readonly string[]> = {
 real_estate:["Property location","Configurations and sizes","Pricing","Possession","Amenities","Site-visit details"],
 education:["Course or program and learning outcomes","Eligibility and admission requirements","Fees, duration and learning format","Counselling or enrolment process"],
 finance:["Product type and purpose","Approved eligibility criteria and terms","Verified fees or rates and required disclosures","Advisor referral process and restrictions"],
 support:["Supported products or services","Common customer issues and approved resolutions","Support hours and escalation process","Information the agent may request"],
 retail:["Product features and variants","Approved prices and availability","Shipping, returns and warranty","Order enquiries and follow-up"],
 recruitment:["Role and responsibilities","Required qualifications and experience","Location, work arrangement and approved compensation","Interview and screening process"],
 healthcare:["Services and appointment types","Clinic hours and locations","Approved appointment process and administrative charges","When to refer to a healthcare professional"],
 other:["Products or services offered","Target customers and their needs","Approved pricing, terms or eligibility","Sales process, common objections and next steps"]
};

/** Keep the legacy property category convention; generic readers use industry:* markers. */
export function isPropertyCategory(value: unknown): boolean {
 return /^(residential|commercial|residential\s*\/\s*commercial|mixed[ -]use|real[ _-]estate|property)$/i.test(String(value??"").trim());
}
export function propertyCategory(value:unknown):string {
 const v=String(value??"").trim();
 return isPropertyCategory(v)?v:"Real estate";
}
export function hasApprovedPropertyFacts(facts:Record<string,unknown>):boolean {
 return ["location","configurations","pricing","paymentPlans","possession","amenities","connectivity","siteVisitAddress","developer"].some(k=> {
   const v=facts[k];
   return typeof v==="string" && !!v.trim() && !/^(null|undefined|n\/a|none|unknown|\[\]|\{\}|—|-)$/i.test(v.trim());
 });
}
