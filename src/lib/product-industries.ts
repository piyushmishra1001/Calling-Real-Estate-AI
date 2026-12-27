export const INDUSTRIES = [
["real_estate","Real estate"],["education","Education & training"],["finance","Loans, credit & investments"],["insurance","Insurance"],["collections","Collections & payment reminders"],["healthcare","Healthcare appointments"],["automotive","Automobile dealers"],["agriculture","Agriculture & agri-inputs"],["solar","Solar & home services"],["retail","Retail / e-commerce"],["travel","Travel & hospitality"],["recruitment","Recruitment"],["support","Customer support"],["other","Other / BPO / business services"]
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
 insurance:["Plans offered and who they suit","Eligibility, age limits and waiting periods","Premium ranges and approved benefits","Required disclosures and advisor process"],
 collections:["Products the dues belong to","Accepted payment methods and links","Grace period, late fees and approved settlement rules","Who to contact for disputes"],
 healthcare:["Services and appointment types","Clinic hours and locations","Approved appointment process and administrative charges","When to refer to a healthcare professional"],
 automotive:["Models, variants and fuel types","Approved prices, offers and exchange rules","Finance options and documents","Test drive and delivery process"],
 agriculture:["Products and crops they suit","Approved prices, dosage and season timing","Delivery, credit and support terms","Field visit or advisory process"],
 solar:["System sizes and what they suit","Approved prices, subsidy and loan options","Eligibility and site survey process","Installation timeline and warranty"],
 support:["Supported products or services","Common customer issues and approved resolutions","Support hours and escalation process","Information the agent may request"],
 retail:["Product features and variants","Approved prices and availability","Shipping, returns and warranty","Order enquiries and follow-up"],
 travel:["Destinations and package types","Approved prices, inclusions and exclusions","Booking, payment and cancellation terms","Visa and documents guidance"],
 recruitment:["Role and responsibilities","Required qualifications and experience","Location, work arrangement and approved compensation","Interview and screening process"],
 other:["Products or services offered","Target customers and their needs","Approved pricing, terms or eligibility","Sales process, common objections and next steps"]
};

/** Legacy categories used by the property editor before industry markers were introduced. */
export function isPropertyCategory(value: unknown): boolean {
  return /^(residential(?:[ -](?:apartment|property|project|real estate|plot|villa))?|commercial(?:[ -](?:office|property|project|real estate|space))?|residential\s*[/&+]\s*commercial|mixed[ -]use|real[ _-]estate|property|apartments?|housing|villa|plots?)$/i.test(String(value ?? "").trim());
}
export function propertyCategory(value: unknown): string {
  const category = String(value ?? "").trim();
  return isPropertyCategory(category) ? category : "industry:real_estate";
}
/** Empty extraction placeholders are not approved factual content. */
export function hasKnowledgeValue(value: unknown): boolean {
  if (typeof value === "string") {
    const s = value.trim();
    if (!s || /^(null|undefined|n\/?a|none|unknown|not (?:available|provided|specified|mentioned|applicable|found)|unavailable|\[\]|\{\}|[-–—])\.?$/i.test(s)) return false;
    if (s.startsWith("[") || s.startsWith("{")) {
      try { return hasKnowledgeValue(JSON.parse(s)); } catch { /* ordinary text */ }
    }
    return true;
  }
  if (Array.isArray(value)) return value.some(hasKnowledgeValue);
  if (value && typeof value === "object") return Object.values(value).some(hasKnowledgeValue);
  return typeof value === "number" && Number.isFinite(value);
}
const PROPERTY_FIELDS = ["location", "configurations", "pricing", "paymentPlans", "possession", "amenities", "connectivity", "siteVisitAddress", "developer"] as const;
const PROPERTY_SPECIFIC = ["configurations", "possession", "siteVisitAddress", "amenities", "paymentPlans", "connectivity"] as const;
export function hasApprovedPropertyFacts(facts: Record<string, unknown>): boolean {
  return PROPERTY_FIELDS.some(key => hasKnowledgeValue(facts[key]));
}
export function hasApprovedFaqs(faqs: unknown): boolean {
  return Array.isArray(faqs) && faqs.some(f => f && typeof f === "object" && hasKnowledgeValue(f.q) && hasKnowledgeValue(f.a));
}
type IndustryResolution = { ok: true; industry: Industry } | { ok: false; error: string };
/** Only call with the selected project's published knowledge, never another project's data. */
export function resolveCallIndustry(categoryValue: unknown, facts: Record<string, unknown>, faqs: unknown): IndustryResolution {
  const category = String(categoryValue ?? "").trim();
  const general = hasKnowledgeValue(facts.product_information);
  const property = hasApprovedPropertyFacts(facts);
  const specific = PROPERTY_SPECIFIC.some(key => hasKnowledgeValue(facts[key]));
  const approvedFaq = hasApprovedFaqs(faqs);
  const fail = (error: string): IndustryResolution => ({ ok: false, error });
  if (category.startsWith("industry:")) {
    const declared = category.slice(9);
    if (!validIndustry(declared)) return fail("This product has an invalid industry. Ask Super Admin to correct it.");
    if (declared === "real_estate") {
      if (general) return fail("The approved knowledge contains general-product information but the project is real estate. Review the published knowledge before calling.");
      if (!property && !approvedFaq) return fail("This property needs at least one approved property fact or FAQ before calling.");
    } else if (!general) {
      return fail("This product needs approved general product information before calling.");
    }
    return { ok: true, industry: declared };
  }
  if (general && !specific && !isPropertyCategory(category)) return { ok: true, industry: "other" };
  // Older property projects could have an empty category. The property-specific
  // approved fields identify their legacy document type without inferring from a name.
  if (!general && ((isPropertyCategory(category) && (property || approvedFaq)) || (!category && specific))) {
    return { ok: true, industry: "real_estate" };
  }
  return fail("The project industry needs confirmation. Super Admin: open Products & Projects, select this project, and confirm its industry against the published knowledge. No call was started.");
}
