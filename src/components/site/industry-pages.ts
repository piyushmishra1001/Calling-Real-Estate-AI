/** The industries we speak to. One source for the home page cards, the industry pages and the sitemap. */
export type IndustryPage = {
  slug: string; name: string; icon: string; card: string;
  title: string; description: string; lead: string;
  /** Search title when it should differ from the page heading. */
  metaTitle?: string;
  does: [string, string][]; outcome: string; limits: string;
  qa: [string, string][];
};

const ALL = "Every call's outcome and transcript are saved on the lead, so your team starts from context.";

export const INDUSTRY_PAGES: IndustryPage[] = [
  {
    slug: "sales-teams", name: "Sales teams and BPOs", icon: "ri-line-chart-line",
    card: "Call every new enquiry in minutes, qualify it, and pass warm leads to your closers.",
    title: "AI voice agent for sales teams and BPOs", description: "An AI voice agent that calls new enquiries in 11 Indian languages, qualifies them against your questions and hands warm leads to your sales team.",
    lead: "Your closers should talk to people who are ready, not spend the day dialling cold enquiries.",
    does: [["Calls new enquiries quickly.", "Every lead gets a first call while the interest is fresh, not only the ones your team reaches."], ["Qualifies with your questions.", "Need, timeline and budget range are asked one at a time and saved on the lead."], ["Runs many clients from one place.", "A BPO can keep separate brands, products and approved facts for each client in one workspace."], ["Hands over warm leads.", "Interested customers are passed to your team with the outcome and the conversation attached."]],
    outcome: "Qualified lead with a requested callback", limits: "The agent qualifies and hands over. It does not negotiate prices or close deals.",
    qa: [["Can I run several client accounts?", "Yes. Each organisation or project has its own approved facts, leads and calls, kept separate from the others."], ["Where do I see results?", ALL]],
  },
  {
    slug: "customer-support", name: "Customer support", icon: "ri-customer-service-2-line",
    card: "Call back customers who raised a request, confirm the problem and book the callback or visit.",
    title: "AI voice agent for customer support callbacks", description: "An AI voice agent that calls customers back about their service requests, confirms the issue and books a callback or visit, in 11 Indian languages.",
    lead: "Clear the callback queue without keeping customers waiting.",
    does: [["Calls back promptly.", "Customers who raised a request hear from you the same day, in the language they prefer."], ["Confirms the problem.", "The agent checks what went wrong and records it, so your technician or agent starts informed."], ["Books the next step.", "A technician visit or a callback with a senior colleague is requested at a time that suits the customer."], ["Follows up after service.", "A short call can ask how it went and record the feedback."]],
    outcome: "Service visit or callback requested", limits: "The agent records and routes the request. It does not diagnose faults, promise refunds or change orders.",
    qa: [["Does it replace my support team?", "No. It handles the first call and the routine callbacks, and passes everything that needs judgment to your people."], ["What if the customer is upset?", "It stays polite, records what was said and requests a call from a person on your team."]],
  },
  {
    slug: "insurance", name: "Insurance", icon: "ri-shield-check-line",
    card: "Follow up quote requests and renewals, and arrange a conversation with your advisor.",
    title: "AI voice agent for insurance", metaTitle: "AI calling for insurance leads and renewals", description: "An AI voice agent for insurance advisors and brokers: follow up on quote enquiries and renewal reminders in 11 Indian languages and arrange an advisor call.",
    lead: "Reach every quote request and every renewal on time, then let your advisor do the advising.",
    does: [["Responds to quote enquiries.", "New enquiries are called soon after they arrive, and the agent finds out what cover the customer is looking for."], ["Reminds about renewals.", "Customers who have agreed to be contacted hear about an upcoming renewal and can ask for an advisor call."], ["Books the advisor.", "The agent requests a time for your advisor to explain plans, premiums and terms."], ["Keeps a record.", ALL]],
    outcome: "Advisor call requested", limits: "The agent never gives policy advice, quotes premiums you have not approved, or asks for OTPs, ID numbers or payment details. Claims go to a person.",
    qa: [["Can it quote a premium?", "Only the figures and lines you approve. For anything else it says an advisor will follow up."], ["Is it suitable for claims?", "No. Claims need a person. The agent can pass a customer to your claims team."]],
  },
  {
    slug: "banking-finance", name: "Banking and lending", icon: "ri-bank-line",
    card: "Follow up loan and card enquiries and book a call with the right advisor.",
    title: "AI voice agent for banks, NBFCs and lenders", metaTitle: "AI calling for banks, NBFCs and lenders", description: "An AI voice agent that follows up loan, card and account enquiries in 11 Indian languages, asks your screening questions and books an advisor call.",
    lead: "Turn loan and card enquiries into advisor conversations before the customer goes elsewhere.",
    does: [["Calls enquiries fast.", "A customer who asked about a loan this morning gets a call, not an email, while they are still deciding."], ["Asks your screening questions.", "Purpose, amount range and timeline are asked politely and saved, using only the questions you approve."], ["Books the advisor.", "Interested customers get a call requested with the advisor who can explain products and eligibility."], ["Stays inside the rules.", "Opt-outs are respected at once and your team stays in charge of every commitment."]],
    outcome: "Advisor call requested", limits: "The agent gives no financial advice, states no rates you have not approved, and never asks for OTPs, PINs or ID numbers. It is not built for collections negotiation.",
    qa: [["Does it check eligibility?", "It asks the screening questions you approve and records the answers. Eligibility decisions stay with your team."], ["What about regulation?", "You decide what the agent may say and whom it may call. You remain responsible for following RBI and telecom rules."]],
  },
  {
    slug: "real-estate", name: "Real estate", icon: "ri-building-2-line",
    card: "Turn property enquiries into qualified buyers and site-visit requests.",
    title: "AI voice agent for real estate", description: "", lead: "", does: [], outcome: "", limits: "", qa: [],
  },
  {
    slug: "education", name: "Education", icon: "ri-graduation-cap-line",
    card: "Call admission enquiries, answer common questions and book a counselling session.",
    title: "AI voice agent for education and admissions", metaTitle: "AI calling for education institutes in India", description: "An AI voice agent for institutes and coaching centres: call admission enquiries in 11 Indian languages, answer course questions and book counselling sessions.",
    lead: "Every admission enquiry gets a call, and your counsellors speak to families who want to talk.",
    does: [["Calls every enquiry.", "Parents and students hear back quickly instead of waiting for the next free counsellor."], ["Answers common questions.", "Course content, duration, batches and fees you have approved are answered consistently."], ["Books counselling.", "A session with your counsellor is requested at a time that suits the family."], ["Records interest.", ALL]],
    outcome: "Counselling session requested", limits: "The agent shares only the course information you approve and does not promise admission, scholarships or placements.",
    qa: [["Can it speak to parents in Hindi?", "Yes. It starts in English or Hindi and follows the language the parent uses."], ["Can I run it during admission season only?", "Yes. You choose which leads to call and when."]],
  },
  {
    slug: "healthcare", name: "Clinics and healthcare", icon: "ri-heart-pulse-line",
    card: "Book check-ups and follow-ups, and remind patients of appointments.",
    title: "AI voice agent for clinics and healthcare", description: "An AI voice agent for clinics and diagnostics: call patients to book check-ups and follow-ups and remind them of appointments in 11 Indian languages.",
    lead: "Fewer empty slots, and a front desk that is not stuck on the phone.",
    does: [["Books appointments.", "Patients who enquired are called, offered the slots you approve and a request is recorded."], ["Reminds and reconfirms.", "A short call before the appointment helps reduce no-shows."], ["Follows up.", "Patients due a check-up or follow-up can be invited to book."], ["Keeps the front desk in control.", "Your team confirms every slot."]],
    outcome: "Appointment requested", limits: "The agent does not give medical advice, interpret reports or discuss conditions. Anything clinical goes to your staff.",
    qa: [["Does it handle emergencies?", "No. If someone describes an emergency, it tells them to contact emergency services and alerts your team."], ["Is patient data safe?", "Each organisation's data is kept separate from everyone else's, and the agent never asks for sensitive identifiers."]],
  },
  {
    slug: "ecommerce", name: "E-commerce and D2C", icon: "ri-shopping-bag-3-line",
    card: "Confirm cash-on-delivery orders and help customers finish the order they started.",
    title: "AI voice agent for e-commerce and D2C brands", description: "An AI voice agent that confirms cash-on-delivery orders, follows up abandoned orders and collects feedback, in 11 Indian languages.",
    lead: "Fewer returned parcels and more finished orders, without a call-centre team.",
    does: [["Confirms COD orders.", "Customers confirm the order and preferred delivery day before it is dispatched."], ["Follows up abandoned orders.", "A friendly call asks if the customer needs help finishing the order."], ["Collects feedback.", "A short call after delivery records how it went."], ["Escalates problems.", "Complaints and returns are passed to your team with the conversation attached."]],
    outcome: "Order preference recorded", limits: "The agent works from the order list you give it. It does not take payments or change orders.",
    qa: [["Does it connect to my store?", "Today your team provides the list of customers to call. Direct store integrations are not part of the product yet."], ["Can it take payment?", "No. It never asks for card details or OTPs."]],
  },
];

export const bySlug = (slug: string) => INDUSTRY_PAGES.find((i) => i.slug === slug && i.slug !== "real-estate");
export const hrefFor = (i: IndustryPage) => (i.slug === "real-estate" ? "/real-estate" : `/industries/${i.slug}`);
