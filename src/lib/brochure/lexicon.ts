/**
 * What the reader looks for. This is a general vocabulary for property brochures, not rules for any one project:
 * the same patterns work on any brochure, and anything a brochure states as "Label: value" is kept even if it is not listed here.
 * No language model is involved anywhere in this reader.
 */
export type Category = {
  id: string;
  label: string;
  /** Held back: Riya never says these on her own. A colleague shares them at the visit. */
  held?: boolean;
  /** One value per project. Two different values mean the brochure contradicts itself. */
  single?: boolean;
  /** Short items listed one by one (amenities, nearby places). */
  list?: boolean;
  heading?: RegExp;
  /** The label in a "Label: value" line. */
  field?: RegExp;
  content?: RegExp;
};

const MONEY = /(?:₹|\brs\.?|\binr\b)\s?\d[\d,.]*\s*(?:lakhs?|lacs?|l\b|crores?|cr\b|k\b)?|\b\d[\d,.]*\s*(?:lakhs?|lacs?|crores?|cr)\b|\bper\s*sq\.?\s*(?:ft|feet)\b|\ball[- ]inclusive\b/i;

// Order matters: money, law and dates are checked before everything else so they are never mistaken for a plain fact.
export const CATEGORIES: Category[] = [
  { id: "reraNumber", label: "RERA number", held: true, single: true, field: /\brera\b|registration\s*(?:no|number)/i, content: /\b(?:maha)?rera\b[^.]{0,40}?\b([A-Z]{1,3}\d{8,})\b/i },
  { id: "paymentPlans", label: "Payment plans", held: true, heading: /payment|instal?lment/i, field: /payment|instal?lment/i, content: /\bpayment (?:plan|schedule)|\bconstruction[- ]linked|\bdown ?payment|\bbooking amount|\bflexi ?pay|\b\d+\s?%\s*(?:on|at|within|upon|before)\b/i },
  { id: "offers", label: "Offers", held: true, heading: /\boffers?|discounts?|schemes?\b/i, field: /offer|discount/i, content: /\b(?:launch|festive|limited|special|early[- ]bird)\s+(?:offer|price|period)|\bdiscounts?\b|\bcashback\b|\bfree (?:modular|gold|parking|furniture)|\bwaiver\b|\bno (?:gst|stamp)/i },
  { id: "possession", label: "Possession date", held: true, single: true, field: /possession|handover|completion|delivery/i, content: /\b(?:possession|handover|completion|delivery)\b[^.]{0,60}?(?:\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s*,?\s*(?:20)?\d{2}\b|\b(?:q[1-4]|fy)\s*\d{2,4}|\b20\d{2}\b)|\bready (?:to move|for possession)/i },
  { id: "loanAndLegal", label: "Loans and legal", held: true, heading: /\blegal|approvals?\b/i, field: /loan|legal|approval|title/i, content: /\bhome ?loans?\b|\bbank approv|\boccupation certificate\b|\bcommencement certificate\b|\bclear title\b|\blegal\b|\bapproved by\b/i },
  { id: "pricing", label: "Prices", held: true, heading: /\bpric(?:e|es|ing)\b|\bcost\b/i, field: /pric|cost|rate|starting|onwards/i, content: MONEY },
  { id: "siteVisitAddress", label: "Site visit address", single: true, field: /site office|sales (?:gallery|office|lounge)|experience cent(?:er|re)|visit us|site address/i, content: /\b(?:site office|sales (?:gallery|office|lounge)|experience cent(?:er|re))\b/i, heading: /site office|sales (?:gallery|office)|visit/i },
  { id: "developer", label: "Developer", single: true, field: /developer|builder|developed by|promoter|builders?/i, content: /\b(?:[Dd]eveloped|[Bb]uilt|[Pp]resented|[Pp]romoted)\s+by\s+[A-Z]|\b[Aa] project (?:of|by)\s+[A-Z]|\bby\s+(?:[A-Z][\w&.]*\s+){1,4}(?:Developers?|Builders?|Group|Constructions?|Realty|Properties|Homes|Infra\w*|Estates?|Landmarks?|Lifespaces?)\b/ },
  { id: "configurations", label: "Home sizes", heading: /configurations?|typolog|unit types?|home types?|floor ?plans?|apartments? sizes|sizes/i, field: /configuration|unit type|home type|sizes?|carpet|type/i, content: /\b\d(?:\.5)?\s*(?:bhk|bed(?:room)?s?|rk)\b|\b\d{3,5}(?:\s*[-–to]+\s*\d{3,5})?\s*(?:sq\.?\s*(?:ft|feet|m|mt)|sqft|sft)\b/i },
  { id: "amenities", label: "Amenities", list: true, heading: /amenit|facilit|features|lifestyle|specifications?/i, field: /amenit|facilit|features/i },
  { id: "location", label: "Location", heading: /location|address|situated|where/i, field: /location|address|locality|area/i, content: /\b(?:located|situated|address)\b/i },
  { id: "connectivity", label: "Connectivity", list: true, heading: /connectivity|nearby|proximity|landmarks|distances?|neighbou?rhood|around/i, field: /connectivity|nearby|distance/i, content: /\b(?:close to|near|adjacent to|walking distance|opposite|opp\.?)\s[^.]{0,60}\b(?:road|highway|expressway|station|metro|airport|school|college|hospital|mall|market)\b|\b\d+(?:\.\d+)?\s*(?:km|kms|kilomet\w+|mins?|minutes?)\b[^.]{0,50}\b(?:station|airport|metro|school|college|hospital|mall|highway|expressway|road|market|park|it park)\b|\b(?:station|airport|metro|school|hospital|mall|highway|expressway)\b[^.]{0,50}\b\d+(?:\.\d+)?\s*(?:km|kms|mins?|minutes?)\b/i },
  { id: "projectOverview", label: "Project overview", heading: /overview|about|highlights|the project|why\b/i, content: /\b\d+(?:\.\d+)?\s*(?:acres?|towers?|floors?|storeys?|stories|units|homes|apartments|villas|plots)\b|\b(?:two|three|four|five|six|seven|eight)\s+(?:towers?|buildings?|wings?|acres?)\b/i },
  { id: "projectType", label: "Type of project", single: true, field: /project type|property type|type of (?:project|property)|category/i },
];

export const CATEGORY_BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

/** Never read out or stored: personal contact details and links. */
export const CONTACT = /(?:\+?91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b|\b\d{3,5}[\s-]\d{6,8}\b|[\w.+-]+@[\w-]+\.[\w.]+|\bwww\.\S+|https?:\/\/\S+|\b[\w-]+\.(?:com|in|co|net|org|example)\b/i;

export { MONEY };
export const looksHeld = (s: string) => CATEGORIES.some((c) => c.held && c.content?.test(s)) || MONEY.test(s);
