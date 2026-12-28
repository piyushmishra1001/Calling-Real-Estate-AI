import type { Industry } from "./product-industries";

/**
 * One profile per industry. Every lead form, lead page, import, export, API, score, funnel, metric and agent question
 * reads from here, so an industry's fields and numbers are changed in ONE place and can never drift between pages.
 *
 * Storage: five generic lead columns keep working for every industry (enquiry_type, preferred_config, preferred_location,
 * budget = the main amount, purchase_timeline = when). Everything else lives in leads.details (jsonb), keyed by field key.
 * A field mapped to a column uses the column name as its key, so forms, CSV headers and API keys stay the same.
 */

export type FieldKind = "text" | "select" | "money" | "number" | "date";
export type Option = { v: string; l: string };
export type Column = "enquiry_type" | "preferred_config" | "preferred_location" | "budget" | "purchase_timeline";

export type FieldDef = {
  key: string;
  label: string;
  kind: FieldKind;
  options?: readonly Option[];
  placeholder?: string;
  /** Set when the value lives in a lead column instead of leads.details. The key is then the column name. */
  column?: Column;
  /** What the voice agent should find out, in plain words. */
  ask: string;
  /** Extra CSV headers (lower case, letters and digits only) that mean this field. */
  aliases?: readonly string[];
};

export type LeadStatus = "new" | "queued" | "calling" | "connected" | "interested" | "callback_requested" | "visit_requested" | "visit_confirmed" | "visit_attended" | "converted" | "not_interested" | "wrong_number" | "do_not_contact";
export const ALL_STATUSES: readonly LeadStatus[] = ["new", "queued", "calling", "connected", "interested", "callback_requested", "visit_requested", "visit_confirmed", "visit_attended", "converted", "not_interested", "wrong_number", "do_not_contact"];

export type Appointment = { name: string; plural: string; ask: string; requested: string; booked: string; done: string; didCome: string; didNotCome: string };

export type ScoreMode = "sales" | "collections" | "service";
export type ScoreConfig = {
  mode: ScoreMode;
  /** Points out of 100: intent, timeline, value, engagement, recency. Must add up to 100. */
  weights: { intent: number; timeline: number; value: number; engagement: number; recency: number };
  /** Word before "within a month" in the timeline reason, e.g. Buying, Joining, Needed. */
  timelineVerb: string;
  valueLabel: string;
  /** A stated amount below this is weak evidence (for example a very small electricity bill for solar). */
  valueFloor?: number;
  /** Compare the amount with the product's lowest price (a budget far below the price cannot be a hot lead). */
  valueVsPrice: boolean;
};

export type FunnelLabels = { contacted: string; interested: string; appointment?: string; attended?: string; converted: string | null };

export type Profile = {
  id: Industry;
  label: string;
  /** What a lead is called in this industry, used in empty states. */
  person: string;
  fields: readonly FieldDef[];
  /** Keys shown together in the one-line summary on lists. */
  listFields: readonly string[];
  appointment: Appointment | null;
  statusWords: Partial<Record<LeadStatus, string>>;
  funnel: FunnelLabels;
  score: ScoreConfig;
};

const o = (...a: string[]): Option[] => a.map((v) => ({ v, l: v }));
const appt = (name: string, ask: string, done: string, didCome = "Did they come?"): Appointment => ({
  name, plural: name.endsWith("y") ? `${name.slice(0, -1)}ies` : `${name}s`, ask, requested: `${name} requested`, booked: `${name} booked`, done, didCome, didNotCome: "Did not come",
});

const SALES = (verb: string, valueLabel: string, w: Partial<ScoreConfig["weights"]> = {}, rest: Partial<ScoreConfig> = {}): ScoreConfig => ({
  mode: "sales", timelineVerb: verb, valueLabel, valueVsPrice: false, ...rest,
  weights: { intent: 30, timeline: 20, value: 15, engagement: 15, recency: 20, ...w },
});

export const PROFILES: Record<Industry, Profile> = {
  real_estate: {
    id: "real_estate", label: "Real estate", person: "enquiry",
    fields: [
      { key: "enquiry_type", column: "enquiry_type", label: "Enquiry type", kind: "select", options: [{ v: "residential", l: "Residential" }, { v: "commercial", l: "Commercial" }], ask: "whether they want residential or commercial property", aliases: ["propertytype", "type", "category"] },
      { key: "preferred_config", column: "preferred_config", label: "Configuration", kind: "text", placeholder: "3 BHK", ask: "the configuration they want, such as 2 BHK or 3 BHK", aliases: ["configuration", "config", "bhk", "preferredconfiguration", "unittype"] },
      { key: "preferred_location", column: "preferred_location", label: "Preferred location", kind: "text", ask: "the area or locality they prefer", aliases: ["location", "preferredlocation", "area", "city", "searchlocation"] },
      { key: "budget", column: "budget", label: "Budget", kind: "money", placeholder: "85 lakh or 1.2 cr", ask: "their budget, in rupees", aliases: ["budget", "budgetinr", "pricerange"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Buying timeline", kind: "text", placeholder: "2 months, this month, just exploring", ask: "when they plan to buy", aliases: ["timeline", "purchasetimeline", "buyingtimeline", "when"] },
    ],
    listFields: ["preferred_config", "budget"],
    appointment: appt("Site visit", "Ask for a visit", "Visited"),
    statusWords: { converted: "Booked" },
    funnel: { contacted: "Contacted", interested: "Interested", appointment: "Visit requested or booked", attended: "Visit attended", converted: null },
    score: SALES("Buying", "Budget", {}, { valueVsPrice: true }),
  },

  education: {
    id: "education", label: "Education & training", person: "student enquiry",
    fields: [
      { key: "program", label: "Programme of interest", kind: "text", placeholder: "MBA, PGDM, BBA, a course", ask: "which programme or course they are interested in", aliases: ["program", "programme", "course", "programinterest", "courseinterest", "interestedin"] },
      { key: "qualification", label: "Highest qualification", kind: "select", options: o("12th pass", "Diploma", "Graduate", "Postgraduate", "Working professional"), ask: "their highest qualification so far", aliases: ["qualification", "education", "highestqualification", "degree"] },
      { key: "experience", label: "Work experience", kind: "select", options: o("Fresher", "1 to 3 years", "3 to 5 years", "5+ years"), ask: "how many years they have worked, if at all", aliases: ["experience", "workexperience", "yearsofexperience"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Joining intake", kind: "text", placeholder: "June 2027, this session, not sure", ask: "which intake or when they want to start", aliases: ["intake", "session", "joining", "timeline", "startdate", "whenjoin"] },
      { key: "budget", column: "budget", label: "Fee budget", kind: "money", placeholder: "3 lakh", ask: "the fee they are comfortable with, in rupees", aliases: ["budget", "feebudget", "fees", "affordablefee"] },
      { key: "preferred_location", column: "preferred_location", label: "City", kind: "text", ask: "which city they are in or want to study in", aliases: ["city", "location", "area"] },
    ],
    listFields: ["program", "qualification"],
    appointment: appt("Counselling session", "Book a counselling session", "Counselled", "Did they attend?"),
    statusWords: { converted: "Enrolled" },
    funnel: { contacted: "Spoken to", interested: "Interested in a programme", appointment: "Counselling booked", attended: "Counselling done", converted: "Enrolled" },
    score: SALES("Joining", "Fee budget", { intent: 30, timeline: 20, value: 10, engagement: 15, recency: 25 }, { valueVsPrice: true }),
  },

  finance: {
    id: "finance", label: "Loans, credit & investments", person: "applicant",
    fields: [
      { key: "loan_type", label: "Loan type", kind: "select", options: o("Personal loan", "Business loan", "Home loan", "Loan against property", "Vehicle loan", "Gold loan", "Education loan", "Credit card", "Investment product"), ask: "which loan or product they want", aliases: ["loantype", "product", "producttype", "type", "category"] },
      { key: "budget", column: "budget", label: "Amount needed", kind: "money", placeholder: "5 lakh", ask: "how much money they need, in rupees", aliases: ["loanamount", "amount", "amountneeded", "amountrequired", "loanrequired", "budget"] },
      { key: "employment", label: "Employment", kind: "select", options: o("Salaried", "Self-employed", "Business owner", "Other"), ask: "whether they are salaried, self-employed or run a business", aliases: ["employment", "employmenttype", "occupation", "profession"] },
      { key: "monthly_income", label: "Monthly income", kind: "money", placeholder: "50000", ask: "their approximate monthly income, in rupees", aliases: ["income", "monthlyincome", "salary", "monthlysalary"] },
      { key: "credit_band", label: "Credit score range", kind: "select", options: o("Below 650", "650 to 750", "Above 750", "Not known"), ask: "their CIBIL or credit score range, if they know it", aliases: ["cibil", "cibilscore", "creditscore", "creditband"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Needed by", kind: "text", placeholder: "this week, 1 month", ask: "how soon they need the money", aliases: ["timeline", "neededby", "urgency", "when"] },
      { key: "preferred_location", column: "preferred_location", label: "City or pincode", kind: "text", ask: "their city or pincode", aliases: ["city", "pincode", "pin", "location"] },
    ],
    listFields: ["loan_type", "budget"],
    appointment: appt("Advisor meeting", "Book an advisor meeting", "Met"),
    statusWords: { converted: "Loan disbursed" },
    funnel: { contacted: "Spoken to", interested: "Interested", appointment: "Meeting booked", attended: "Met an advisor", converted: "Loan disbursed" },
    score: SALES("Needed", "Amount stated", { intent: 30, timeline: 20, value: 20, engagement: 10, recency: 20 }),
  },

  insurance: {
    id: "insurance", label: "Insurance", person: "prospect",
    fields: [
      { key: "cover_type", label: "Cover type", kind: "select", options: o("Term life", "Health", "Motor", "Investment / ULIP", "Home", "Travel", "Business"), ask: "which kind of insurance they want", aliases: ["covertype", "policytype", "product", "producttype", "type", "category"] },
      { key: "age", label: "Age", kind: "number", placeholder: "34", ask: "their age", aliases: ["age"] },
      { key: "family", label: "People to cover", kind: "text", placeholder: "Self, spouse, 2 children", ask: "who needs to be covered", aliases: ["family", "dependants", "dependents", "members", "peopletocover"] },
      { key: "budget", column: "budget", label: "Cover wanted", kind: "money", placeholder: "1 crore", ask: "how much cover (sum assured) they want, in rupees", aliases: ["cover", "coverwanted", "sumassured", "suminsured", "budget"] },
      { key: "premium_budget", label: "Yearly premium comfort", kind: "money", placeholder: "20000", ask: "how much yearly premium they are comfortable paying, in rupees", aliases: ["premium", "premiumbudget", "yearlypremium"] },
      { key: "existing_policy", label: "Existing policy", kind: "select", options: o("Yes", "No"), ask: "whether they already have a similar policy", aliases: ["existingpolicy", "currentpolicy", "haspolicy"] },
      { key: "renewal_date", label: "Renewal date", kind: "date", ask: "when their current policy is due for renewal", aliases: ["renewal", "renewaldate", "duedate", "expiry", "expirydate"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Buying timeline", kind: "text", placeholder: "this month, after renewal", ask: "when they plan to buy", aliases: ["timeline", "buyingtimeline", "when"] },
    ],
    listFields: ["cover_type", "budget"],
    appointment: appt("Advisor meeting", "Book an advisor meeting", "Met"),
    statusWords: { converted: "Policy bought" },
    funnel: { contacted: "Spoken to", interested: "Interested", appointment: "Advisor meeting booked", attended: "Met an advisor", converted: "Policy bought" },
    score: SALES("Buying", "Cover stated", { intent: 30, timeline: 20, value: 10, engagement: 15, recency: 25 }),
  },

  collections: {
    id: "collections", label: "Collections & payment reminders", person: "account",
    fields: [
      { key: "account_no", label: "Loan or account no.", kind: "text", ask: "nothing: this is already on file, never ask the customer for it", aliases: ["accountno", "accountnumber", "loanno", "loannumber", "loanaccount", "agreementno", "customerid"] },
      { key: "product", label: "Product", kind: "select", options: o("Personal loan", "Microfinance / group loan", "Business loan", "Vehicle loan", "Home loan", "Credit card", "Other"), ask: "nothing: this is already on file", aliases: ["product", "loantype", "producttype"] },
      { key: "budget", column: "budget", label: "Amount due", kind: "money", placeholder: "4500", ask: "the amount they will pay, in rupees", aliases: ["amountdue", "due", "emi", "emiamount", "overdue", "outstanding", "dueamount", "budget"] },
      { key: "dpd", label: "Days overdue", kind: "number", placeholder: "12", ask: "nothing: this is already on file", aliases: ["dpd", "dayspastdue", "daysoverdue", "overduedays", "pastdue"] },
      { key: "preferred_location", column: "preferred_location", label: "Branch or centre", kind: "text", ask: "nothing: this is already on file", aliases: ["branch", "centre", "center", "area", "location", "city"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Promised payment date", kind: "text", placeholder: "Friday, 5th, after salary", ask: "the exact date they promise to pay, and how (UPI, cash, branch)", aliases: ["promisedate", "promiseddate", "promisetopay", "ptpdate", "timeline", "paydate"] },
    ],
    listFields: ["budget", "dpd"],
    appointment: null,
    statusWords: { connected: "Reached", interested: "Promised to pay", callback_requested: "Asked for time", not_interested: "Refused or disputed", converted: "Paid" },
    funnel: { contacted: "Reached", interested: "Promised to pay", converted: "Paid" },
    score: { mode: "collections", timelineVerb: "Paying", valueLabel: "Amount due", valueVsPrice: false, weights: { intent: 25, timeline: 0, value: 20, engagement: 10, recency: 15 } },
  },

  healthcare: {
    id: "healthcare", label: "Healthcare appointments", person: "patient enquiry",
    fields: [
      { key: "service", label: "Appointment type", kind: "select", options: o("Consultation", "Follow-up", "Tests or diagnostics", "Procedure", "Vaccination", "Health check-up", "Other"), ask: "what kind of appointment they want (not their symptoms)", aliases: ["service", "appointmenttype", "visittype", "type", "category"] },
      { key: "specialty", label: "Department or specialty", kind: "text", placeholder: "Dental, Skin, Orthopaedics", ask: "which department or specialty they want to see", aliases: ["specialty", "speciality", "department", "specialisation"] },
      { key: "doctor", label: "Preferred doctor", kind: "text", ask: "if they want a particular doctor", aliases: ["doctor", "preferreddoctor", "consultant"] },
      { key: "patient_type", label: "New or existing patient", kind: "select", options: o("New", "Existing"), ask: "whether they have visited before", aliases: ["patienttype", "newexisting", "patient"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Preferred time", kind: "text", placeholder: "tomorrow morning, this week", ask: "when they would like to be seen", aliases: ["preferredtime", "timeslot", "slot", "timeline", "when"] },
      { key: "preferred_location", column: "preferred_location", label: "Clinic or branch", kind: "text", ask: "which clinic or branch is convenient", aliases: ["branch", "clinic", "location", "city", "area"] },
    ],
    listFields: ["service", "specialty"],
    appointment: appt("Appointment", "Book an appointment", "Visited"),
    statusWords: { converted: "Completed" },
    funnel: { contacted: "Spoken to", interested: "Wants to book", appointment: "Appointment booked", attended: "Visited", converted: null },
    score: SALES("Needed", "Value", { intent: 30, timeline: 30, value: 0, engagement: 15, recency: 25 }),
  },

  automotive: {
    id: "automotive", label: "Automobile dealers", person: "buyer enquiry",
    fields: [
      { key: "model", label: "Model or variant", kind: "text", placeholder: "Creta SX, Activa 6G", ask: "which model or variant they are looking at", aliases: ["model", "variant", "car", "vehicle", "interestedmodel", "modelinterested"] },
      { key: "condition", label: "New or used", kind: "select", options: o("New", "Used"), ask: "whether they want a new or a used vehicle", aliases: ["condition", "newused", "neworused"] },
      { key: "fuel", label: "Fuel type", kind: "select", options: o("Petrol", "Diesel", "CNG", "Electric", "Hybrid", "Any"), ask: "which fuel type they prefer", aliases: ["fuel", "fueltype"] },
      { key: "budget", column: "budget", label: "Budget", kind: "money", placeholder: "10 lakh", ask: "their budget, in rupees", aliases: ["budget", "pricerange"] },
      { key: "payment", label: "Payment", kind: "select", options: o("Cash", "Loan", "Not sure"), ask: "whether they will pay in cash or need a loan", aliases: ["payment", "finance", "financeneeded", "paymentmode"] },
      { key: "exchange", label: "Exchange old vehicle", kind: "select", options: o("No", "Yes"), ask: "whether they want to exchange an old vehicle", aliases: ["exchange", "tradein", "oldvehicle"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Buying timeline", kind: "text", placeholder: "this month, after Diwali", ask: "when they plan to buy", aliases: ["timeline", "buyingtimeline", "when"] },
      { key: "preferred_location", column: "preferred_location", label: "City", kind: "text", ask: "their city", aliases: ["city", "location", "area"] },
    ],
    listFields: ["model", "budget"],
    appointment: appt("Test drive", "Book a test drive", "Drove it", "Did they come?"),
    statusWords: { converted: "Booked" },
    funnel: { contacted: "Spoken to", interested: "Interested", appointment: "Test drive booked", attended: "Test drive done", converted: "Booked" },
    score: SALES("Buying", "Budget", { intent: 30, timeline: 25, value: 15, engagement: 10, recency: 20 }, { valueVsPrice: true }),
  },

  agriculture: {
    id: "agriculture", label: "Agriculture & agri-inputs", person: "farmer",
    fields: [
      { key: "crop", label: "Crop", kind: "text", placeholder: "Soybean, cotton, sugarcane", ask: "which crop they are growing or planning", aliases: ["crop", "crops", "cropname", "fasal", "pik"] },
      { key: "acres", label: "Land (acres)", kind: "number", placeholder: "5", ask: "how many acres they farm", aliases: ["acres", "acre", "land", "landholding", "area"] },
      { key: "need", label: "Need", kind: "select", options: o("Seeds", "Fertiliser", "Crop protection", "Equipment", "Irrigation", "Advisory", "Credit", "Selling produce"), ask: "what they need right now", aliases: ["need", "requirement", "product", "interest", "category", "type"] },
      { key: "irrigation", label: "Irrigation", kind: "select", options: o("Rain-fed", "Drip", "Borewell or well", "Canal", "Other"), ask: "how they irrigate the crop", aliases: ["irrigation", "water"] },
      { key: "preferred_location", column: "preferred_location", label: "Village, taluka, district", kind: "text", ask: "their village and taluka or district", aliases: ["village", "taluka", "district", "location", "gaon", "city"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Needed by", kind: "text", placeholder: "before sowing, next week", ask: "when they need it (sowing or season timing)", aliases: ["season", "neededby", "timeline", "when"] },
      { key: "budget", column: "budget", label: "Expected spend", kind: "money", ask: "roughly how much they expect to spend, in rupees", aliases: ["budget", "spend", "orderValue", "ordervalue"] },
    ],
    listFields: ["crop", "acres"],
    appointment: appt("Farm visit", "Book a farm visit", "Visited"),
    statusWords: { converted: "Order placed" },
    funnel: { contacted: "Spoken to", interested: "Interested", appointment: "Farm visit booked", attended: "Visited", converted: "Order placed" },
    score: SALES("Needed", "Spend stated", { intent: 30, timeline: 30, value: 0, engagement: 15, recency: 25 }),
  },

  solar: {
    id: "solar", label: "Solar & home services", person: "enquiry",
    fields: [
      { key: "property_type", label: "Property", kind: "select", options: o("Own house", "Apartment or society", "Factory or commercial", "Rented"), ask: "what kind of property it is and whether they own it", aliases: ["propertytype", "property", "premises", "type", "category"] },
      { key: "owns_roof", label: "Owns the roof", kind: "select", options: o("Yes", "No", "Society decides"), ask: "whether they own the roof or terrace, or someone else decides", aliases: ["ownsroof", "roofownership", "owner", "ownership"] },
      { key: "budget", column: "budget", label: "Monthly electricity bill", kind: "money", placeholder: "3500", ask: "their average monthly electricity bill, in rupees", aliases: ["bill", "monthlybill", "electricitybill", "lightbill", "avgbill", "budget"] },
      { key: "roof_area", label: "Roof area", kind: "text", placeholder: "600 sq ft", ask: "roughly how big the roof or terrace is", aliases: ["roofarea", "area", "terrace", "terracearea"] },
      { key: "payment", label: "Payment", kind: "select", options: o("Cash", "Loan", "Needs subsidy first", "Not sure"), ask: "whether they will pay in cash, need a loan or want the subsidy first", aliases: ["payment", "finance", "financing"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Installing within", kind: "text", placeholder: "this month, 3 months", ask: "when they want it installed", aliases: ["timeline", "when", "installwithin"] },
      { key: "preferred_location", column: "preferred_location", label: "Pincode or area", kind: "text", ask: "their pincode or area (it decides the electricity company rules and subsidy)", aliases: ["pincode", "pin", "location", "city", "area"] },
    ],
    listFields: ["property_type", "budget"],
    appointment: appt("Site survey", "Book a site survey", "Surveyed"),
    statusWords: { converted: "Order confirmed" },
    funnel: { contacted: "Spoken to", interested: "Interested", appointment: "Survey booked", attended: "Survey done", converted: "Order confirmed" },
    score: SALES("Installing", "Monthly bill stated", { intent: 30, timeline: 15, value: 25, engagement: 15, recency: 15 }, { valueFloor: 1500 }),
  },

  retail: {
    id: "retail", label: "Retail / e-commerce", person: "customer enquiry",
    fields: [
      { key: "reason", label: "Reason", kind: "select", options: o("Wants to buy", "Order status", "Return or refund", "Cart not completed", "Other"), ask: "what they are calling about", aliases: ["reason", "enquiry", "enquirytype", "type", "category"] },
      { key: "product", label: "Product", kind: "text", ask: "which product they mean", aliases: ["product", "item", "productname", "sku"] },
      { key: "order_no", label: "Order number", kind: "text", ask: "their order number, if it is about an existing order", aliases: ["orderno", "ordernumber", "orderid", "order"] },
      { key: "budget", column: "budget", label: "Order value", kind: "money", ask: "roughly how much they plan to spend, in rupees", aliases: ["ordervalue", "cartvalue", "amount", "value", "budget"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Buying timeline", kind: "text", ask: "when they plan to buy", aliases: ["timeline", "when"] },
      { key: "preferred_location", column: "preferred_location", label: "City or pincode", kind: "text", ask: "their delivery city or pincode", aliases: ["city", "pincode", "pin", "location"] },
    ],
    listFields: ["product", "budget"],
    appointment: null,
    statusWords: { converted: "Ordered" },
    funnel: { contacted: "Spoken to", interested: "Interested", converted: "Ordered" },
    score: SALES("Buying", "Order value stated"),
  },

  travel: {
    id: "travel", label: "Travel & hospitality", person: "traveller",
    fields: [
      { key: "destination", label: "Destination", kind: "text", placeholder: "Goa, Dubai, Kashmir", ask: "where they want to go", aliases: ["destination", "place", "trip", "package"] },
      { key: "trip_type", label: "Trip type", kind: "select", options: o("Family", "Couple", "Friends group", "Solo", "Business", "Pilgrimage"), ask: "who is travelling", aliases: ["triptype", "type", "category"] },
      { key: "travellers", label: "Travellers", kind: "number", placeholder: "4", ask: "how many people are travelling", aliases: ["travellers", "travelers", "pax", "people", "guests", "persons"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Travel dates", kind: "text", placeholder: "15 to 20 January, May", ask: "when they want to travel", aliases: ["traveldates", "dates", "timeline", "when", "traveldate"] },
      { key: "budget", column: "budget", label: "Trip budget", kind: "money", placeholder: "1.5 lakh", ask: "their total budget for the trip, in rupees", aliases: ["budget", "tripbudget"] },
      { key: "preferred_location", column: "preferred_location", label: "Leaving from", kind: "text", ask: "which city they will travel from", aliases: ["from", "origin", "departurecity", "city", "location"] },
    ],
    listFields: ["destination", "purchase_timeline"],
    appointment: null,
    statusWords: { converted: "Booked" },
    funnel: { contacted: "Spoken to", interested: "Interested", converted: "Booked" },
    score: SALES("Travelling", "Budget stated", { intent: 30, timeline: 25, value: 15, engagement: 10, recency: 20 }),
  },

  recruitment: {
    id: "recruitment", label: "Recruitment", person: "candidate",
    fields: [
      { key: "role", label: "Role applied for", kind: "text", ask: "which role they are applying for or looking for", aliases: ["role", "position", "jobtitle", "job", "appliedfor", "designation"] },
      { key: "experience_years", label: "Experience (years)", kind: "number", placeholder: "4", ask: "their total years of experience", aliases: ["experience", "experienceyears", "yearsofexperience", "totalexperience", "exp"] },
      { key: "current_ctc", label: "Current CTC (yearly)", kind: "money", placeholder: "6 lakh", ask: "their current yearly salary, in rupees", aliases: ["currentctc", "ctc", "currentsalary", "currentpackage"] },
      { key: "budget", column: "budget", label: "Expected CTC (yearly)", kind: "money", placeholder: "8 lakh", ask: "the yearly salary they expect, in rupees", aliases: ["expectedctc", "ectc", "expectedsalary", "expectation", "budget"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Notice period", kind: "text", placeholder: "Immediate, 30 days", ask: "their notice period, or how soon they can join", aliases: ["noticeperiod", "notice", "timeline", "joining", "availability"] },
      { key: "preferred_location", column: "preferred_location", label: "Current location", kind: "text", ask: "which city they are in now", aliases: ["location", "currentlocation", "city"] },
      { key: "relocate", label: "Willing to relocate", kind: "select", options: o("Yes", "No", "Maybe"), ask: "whether they would relocate for the job", aliases: ["relocate", "relocation", "willingtorelocate"] },
    ],
    listFields: ["role", "experience_years"],
    appointment: appt("Interview", "Schedule an interview", "Interviewed", "Did they attend?"),
    statusWords: { converted: "Hired" },
    funnel: { contacted: "Spoken to", interested: "Interested in the role", appointment: "Interview scheduled", attended: "Interviewed", converted: "Hired" },
    score: SALES("Joining", "Expected CTC stated", { intent: 30, timeline: 25, value: 10, engagement: 15, recency: 20 }),
  },

  support: {
    id: "support", label: "Customer support", person: "ticket",
    fields: [
      { key: "issue", label: "Issue", kind: "select", options: o("Order or delivery", "Billing or refund", "Technical problem", "Account access", "Product question", "Complaint", "Other"), ask: "what the problem is", aliases: ["issue", "issuetype", "category", "type", "problem"] },
      { key: "reference", label: "Order, account or ticket no.", kind: "text", ask: "their order, account or ticket number", aliases: ["reference", "ticketno", "ticketid", "ticket", "orderno", "orderid", "accountno"] },
      { key: "product", label: "Product or service", kind: "text", ask: "which product or service it is about", aliases: ["product", "service"] },
      { key: "priority", label: "Priority", kind: "select", options: o("Low", "Normal", "High", "Urgent"), ask: "how urgent it is for them", aliases: ["priority", "urgency", "severity"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "Resolve by", kind: "text", ask: "when they need it fixed", aliases: ["resolveby", "deadline", "timeline", "due"] },
    ],
    listFields: ["issue", "priority"],
    appointment: null,
    statusWords: { connected: "Reached", interested: "In progress", callback_requested: "Callback due", not_interested: "Closed without a fix", converted: "Resolved" },
    funnel: { contacted: "Reached", interested: "In progress", converted: "Resolved" },
    score: { mode: "service", timelineVerb: "Needed", valueLabel: "Value", valueVsPrice: false, weights: { intent: 20, timeline: 0, value: 0, engagement: 10, recency: 25 } },
  },

  other: {
    id: "other", label: "Other / BPO / business services", person: "enquiry",
    fields: [
      { key: "requirement", label: "What they need", kind: "text", ask: "the need or problem they mention; note it when it comes up, never ask it as an open question", aliases: ["requirement", "need", "interest", "interestedin", "product", "service"] },
      { key: "company", label: "Company", kind: "text", ask: "their company or business name", aliases: ["company", "companyname", "business", "organisation", "organization", "firm"] },
      { key: "budget", column: "budget", label: "Budget", kind: "money", placeholder: "50000", ask: "their budget, in rupees", aliases: ["budget", "pricerange"] },
      { key: "purchase_timeline", column: "purchase_timeline", label: "When they want it", kind: "text", placeholder: "this month, next quarter", ask: "when they want to start", aliases: ["timeline", "when", "purchasetimeline"] },
      { key: "preferred_location", column: "preferred_location", label: "City", kind: "text", ask: "their city", aliases: ["city", "location", "area"] },
    ],
    listFields: ["requirement", "budget"],
    appointment: appt("Meeting", "Book a meeting", "Met"),
    statusWords: { converted: "Won" },
    funnel: { contacted: "Spoken to", interested: "Interested", appointment: "Meeting booked", attended: "Met", converted: "Won" },
    score: SALES("Needed", "Budget stated"),
  },
};

export function profileFor(industry: Industry | string | null | undefined): Profile {
  return PROFILES[(industry as Industry) in PROFILES ? (industry as Industry) : "other"];
}

/** Industry of a product, from its category marker. Older property products have no marker and are real estate. */
export function industryOfCategory(category: string | null | undefined): Industry {
  const code = category?.startsWith("industry:") ? category.slice(9) : "real_estate";
  return code in PROFILES ? (code as Industry) : "other";
}

export const fieldByKey = (p: Profile, key: string) => p.fields.find((f) => f.key === key);

/* ---------- reading and writing field values ---------- */

export type LeadLike = Partial<Record<Column, unknown>> & { details?: unknown };

const detailsOf = (lead: LeadLike): Record<string, unknown> => (lead.details && typeof lead.details === "object" && !Array.isArray(lead.details) ? (lead.details as Record<string, unknown>) : {});

/** The stored value of a field on a lead, whichever place it lives in. */
export function rawValue(lead: LeadLike, f: FieldDef): unknown {
  const v = f.column ? lead[f.column] : detailsOf(lead)[f.key];
  return v === undefined || v === "" ? null : v;
}

export function moneyShort(n: number): string {
  if (n >= 1e7) return `₹${+(n / 1e7).toFixed(2)} Cr`;
  if (n >= 1e5) return `₹${+(n / 1e5).toFixed(2)} L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

/** How a stored value reads on screen. */
export function displayValue(f: FieldDef, v: unknown): string | null {
  if (v == null || v === "") return null;
  if (f.kind === "money") { const n = Number(v); return Number.isFinite(n) ? moneyShort(n) : String(v); }
  if (f.kind === "select") return f.options?.find((x) => x.v === String(v))?.l ?? String(v);
  if (f.kind === "date") { const d = new Date(`${String(v)}T00:00:00+05:30`); return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" }); }
  return String(v);
}

/** What goes into a form box. */
export function inputValue(f: FieldDef, v: unknown): string {
  return v == null ? "" : String(v);
}

/** "3 BHK · ₹85 L": the lead's key details on one line. */
export function summaryLine(p: Profile, lead: LeadLike): string {
  return p.listFields.map((k) => { const f = fieldByKey(p, k); return f ? displayValue(f, rawValue(lead, f)) : null; }).filter(Boolean).join(" · ");
}

export function statusWord(industry: Industry | string | null | undefined, status: string, fallback: (s: string) => string): string {
  const p = profileFor(industry);
  const a = p.appointment;
  const own = p.statusWords[status as LeadStatus];
  if (own) return own;
  if (a) {
    if (status === "visit_requested") return a.requested;
    if (status === "visit_confirmed") return a.booked;
    if (status === "visit_attended") return a.done;
  }
  return fallback(status);
}

/* ---------- funnel ---------- */

const CONTACTED = ["connected", "interested", "callback_requested", "visit_requested", "visit_confirmed", "visit_attended", "not_interested", "converted"];
const INTERESTED = ["interested", "callback_requested", "visit_requested", "visit_confirmed", "visit_attended", "converted"];
const APPOINTMENT = ["visit_requested", "visit_confirmed", "visit_attended", "converted"];
const ATTENDED = ["visit_attended", "converted"];

export type FunnelStage = { key: string; label: string; statuses: string[] };

export function funnelFor(p: Profile): FunnelStage[] {
  const f = p.funnel;
  const stages: FunnelStage[] = [
    { key: "captured", label: "Captured", statuses: [] },
    { key: "contacted", label: f.contacted, statuses: CONTACTED },
    { key: "interested", label: f.interested, statuses: INTERESTED },
  ];
  if (p.appointment && f.appointment) stages.push({ key: "visit", label: f.appointment, statuses: APPOINTMENT });
  if (p.appointment && f.attended) stages.push({ key: "attended", label: f.attended, statuses: ATTENDED });
  if (f.converted) stages.push({ key: "converted", label: f.converted, statuses: ["converted"] });
  return stages;
}

/* ---------- reading what a person typed, an importer read, or the agent heard ---------- */

/** "85 lakh", "1.2 cr", "₹4,500", "50k". Null when it is not an amount. */
export function parseMoney(raw: string | number | undefined | null): number | null {
  if (raw == null || raw === "") return null;
  if (typeof raw === "number") return Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : null;
  const s = raw.toLowerCase().replace(/[₹,\s]|rs\.?|inr/g, "");
  const m = s.match(/^(\d+(?:\.\d+)?)(cr|crore|crores|l|lac|lacs|lakh|lakhs|k)?$/);
  if (!m) return null;
  const n = parseFloat(m[1]);
  const unit = m[2];
  if (!unit) return Math.round(n);
  if (unit.startsWith("cr")) return Math.round(n * 10_000_000);
  if (unit === "k") return Math.round(n * 1_000);
  return Math.round(n * 100_000);
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Date from a form (YYYY-MM-DD) or a file (also 25/12/2026, 25-12-2026). Null when unreadable. */
export function parseDateInput(raw: string): string | null {
  const t = raw.trim();
  if (!t) return null;
  if (DATE_ONLY.test(t)) return Number.isNaN(new Date(`${t}T00:00:00Z`).getTime()) ? null : t;
  const m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return Number.isNaN(new Date(`${iso}T00:00:00Z`).getTime()) ? null : iso;
}

export type ParsedValue = { ok: true; value: string | number | null } | { ok: false; error: string };

/** Validates one field's text. Empty is always fine (null). */
export function parseFieldValue(f: FieldDef, raw: string): ParsedValue {
  const t = raw.trim();
  if (!t) return { ok: true, value: null };
  switch (f.kind) {
    case "money": {
      const n = parseMoney(t);
      return n === null ? { ok: false, error: `${f.label}: enter an amount in rupees, for example 85 lakh or 4500.` } : { ok: true, value: n };
    }
    case "number": {
      const n = Number(t.replace(/,/g, ""));
      return Number.isFinite(n) && n >= 0 && n < 1e9 ? { ok: true, value: n } : { ok: false, error: `${f.label}: enter a number.` };
    }
    case "date": {
      const d = parseDateInput(t);
      return d ? { ok: true, value: d } : { ok: false, error: `${f.label}: enter a date like 25/12/2026.` };
    }
    case "select": {
      const hit = f.options?.find((x) => x.v.toLowerCase() === t.toLowerCase() || x.l.toLowerCase() === t.toLowerCase());
      return hit ? { ok: true, value: hit.v } : { ok: false, error: `${f.label}: choose one of the listed options.` };
    }
    default:
      return { ok: true, value: t.slice(0, 160) };
  }
}

/** Splits parsed field values into the generic columns and the details object. */
export function splitValues(p: Profile, values: Record<string, string | number | null>): { columns: Partial<Record<Column, string | number | null>>; details: Record<string, string | number | null> } {
  const columns: Partial<Record<Column, string | number | null>> = {};
  const details: Record<string, string | number | null> = {};
  for (const f of p.fields) {
    if (!(f.key in values)) continue;
    if (f.column) columns[f.column] = values[f.key];
    else details[f.key] = values[f.key];
  }
  return { columns, details };
}

/** Merges new details over old and drops empty values, so clearing a box really clears it. */
export function mergeDetails(old: unknown, next: Record<string, string | number | null>): Record<string, string | number> {
  const base = old && typeof old === "object" && !Array.isArray(old) ? (old as Record<string, string | number>) : {};
  const out: Record<string, string | number> = { ...base };
  for (const [k, v] of Object.entries(next)) { if (v === null || v === "") delete out[k]; else out[k] = v; }
  return out;
}

/** What the voice agent said it learned (record_qualification arguments) as lead values for this industry. Unknown keys are dropped. */
export function valuesFromAgent(p: Profile, q: Record<string, unknown>): Record<string, string | number | null> {
  const out: Record<string, string | number | null> = {};
  for (const f of p.fields) {
    const raw = q[f.key];
    if (raw === undefined || raw === null || raw === "") continue;
    const r = parseFieldValue(f, typeof raw === "number" ? String(raw) : String(raw));
    if (r.ok && r.value !== null) out[f.key] = r.value;
  }
  return out;
}

/** The same fields in the shape the voice worker needs, without anything it should not see. */
export function captureFields(p: Profile): { key: string; label: string; kind: FieldKind; options?: string[]; ask: string }[] {
  return p.fields.filter((f) => !f.ask.startsWith("nothing")).map((f) => ({ key: f.key, label: f.label, kind: f.kind, ...(f.options ? { options: f.options.map((x) => x.v) } : {}), ask: f.ask }));
}

/** What is already on file for this lead, as short lines the agent can use without asking again. */
export function knownFields(p: Profile, lead: LeadLike): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of p.fields) { const v = displayValue(f, rawValue(lead, f)); if (v) out[f.label] = v; }
  return out;
}
