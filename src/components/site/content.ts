export const FAQ: [string, string][] = [
  ["What is an AI voice agent?", "It is software that holds a real phone conversation. The agent phones a customer, listens, answers their questions from information you have approved, asks about their needs and passes the result to your team."],
  ["Do I need technical knowledge to start?", "No. For real estate, start with a text-based PDF brochure. For other industries we work with you during the pilot to prepare the approved information. Your team uses a simple web workspace."],
  ["Which agents can I choose from?", "Riya and Meera have female voices and Arjun has a male voice. All three speak English and Hindi, follow the same approved facts and rules, and can be set per project, so different projects can sound different."],
  ["Which languages do the agents speak?", "English and Hindi are the languages we validate with every pilot, and the agent can switch with the customer. Marathi, Kannada, Gujarati and Bengali are in testing and are enabled for a pilot only after we have checked them with you."],
  ["What if the agent does not know the answer?", "It is instructed to use only the approved information and to say that a colleague will follow up, rather than invent details. Questions about price, discounts or legal terms go to your team."],
  ["Does the agent say it is an AI?", "It introduces itself by name and company. If a customer sincerely asks whether they are speaking to a person or an AI, it answers honestly and never claims to be human."],
  ["Can the agent confirm appointments or bookings?", "The agent records a requested visit or meeting. A person on your team confirms availability. A request is not a guaranteed booking, so customers are never promised something you have not agreed to."],
  ["Can I review the conversations?", "Yes. Each call's outcome and transcript are saved on the lead in the workspace so your team can read what was said before following up."],
  ["How is pricing worked out?", "Pricing is per minute of conversation, set for your business and paid from a prepaid balance. Calls that end within 15 seconds of being answered are not charged. Book a demo and we will share your rate. Requesting a demo does not take a payment."],
  ["Is calling customers allowed?", "You are responsible for calling only people who have enquired or agreed to be contacted, and for following Indian telecom rules such as the do-not-disturb registry. The workspace checks consent and opt-outs before campaign calls, and Riya ends the call politely when someone asks her to stop."],
];

export const SOLUTIONS: { icon: string; title: string; copy: string; tag: string; href?: string }[] = [
  { icon: "ri-building-2-line", title: "Real estate", copy: "Turn property enquiries into qualified buyers and site-visit requests, answered from your project brochure.", tag: "Initial pilot focus", href: "/real-estate" },
  { icon: "ri-team-line", title: "BPOs and sales teams", copy: "Run several client brands, products and enquiry workflows from one business workspace.", tag: "Tailored pilot" },
  { icon: "ri-bank-line", title: "Financial services", copy: "Follow up on loan and insurance enquiries and arrange conversations with your advisors.", tag: "Tailored pilot" },
  { icon: "ri-graduation-cap-line", title: "Education", copy: "Engage prospective students and coordinate counselling sessions.", tag: "Tailored pilot" },
  { icon: "ri-customer-service-2-line", title: "Service businesses", copy: "Capture customer needs and coordinate service visits and callbacks.", tag: "Tailored pilot" },
];
