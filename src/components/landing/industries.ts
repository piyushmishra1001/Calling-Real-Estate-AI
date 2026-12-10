/** Demo conversations for the website. Names and companies are made up, and every call ends well. */
export type Turn = { who: "riya" | "cust"; text: string };
export type Industry = {
  id: string; name: string; icon: string; status: "built" | "pilot";
  job: string; outcome: string; slot: string; next: string; who: string; place: string; turns: Turn[];
  note?: string;
};

export const INDUSTRIES: Industry[] = [
  {
    id: "sales", name: "Sales teams", icon: "📈", status: "built",
    job: "Calls new enquiries, finds out what they need and passes warm leads to your closers.",
    outcome: "Qualified, callback requested", slot: "Today, 5 pm", next: "Your closer calls with the conversation in hand", who: "Customer", place: "Sample sales team",
    turns: [
      { who: "riya", text: "Hello Mr Kapoor, I am Riya, an AI assistant calling for Sample Software about the demo you asked for this morning. Is now a good time?" },
      { who: "cust", text: "Yes, we are looking for a tool for our sales team." },
      { who: "riya", text: "Great. About how many people would use it, and when are you hoping to start?" },
      { who: "cust", text: "Around twelve people, and we want to start this month." },
      { who: "riya", text: "Thank you, I have that noted. Our specialist can show you exactly how it works. Would today at 5 pm suit you?" },
      { who: "cust", text: "Yes, five is fine." },
      { who: "riya", text: "Done. I have requested a call today at 5 pm, and a colleague will confirm. Thank you, Mr Kapoor!" },
    ],
  },
  {
    id: "insurance", name: "Insurance", icon: "🛡️", status: "built",
    job: "Follows up quote requests and renewals, and books a call with your advisor. Gives only the lines you approve.",
    outcome: "Advisor call requested", slot: "Tomorrow, 11 am", next: "Your advisor confirms the time", who: "Customer", place: "Sample insurance advisor",
    note: "Riya does not give policy advice or quote premiums unless you give her approved lines.",
    turns: [
      { who: "riya", text: "Hello Mrs Rao, I am Riya, an AI assistant calling for Sample Insurance. Your family health plan is due for renewal next month. Is now a good time for a minute?" },
      { who: "cust", text: "Yes, I wanted to ask about that." },
      { who: "riya", text: "Of course. Our advisor can go through the renewal and any changes with you. Would tomorrow at 11 suit you?" },
      { who: "cust", text: "Eleven is good." },
      { who: "riya", text: "Lovely. I have requested tomorrow at 11 and our advisor will confirm. Thank you, Mrs Rao!" },
    ],
  },
  {
    id: "property", name: "Real estate", icon: "🏠", status: "built",
    job: "Calls new enquiries, answers questions about the project, and requests a site visit.",
    outcome: "Site visit requested", slot: "Monday, 6 PM", next: "Your team confirms the time", who: "Buyer", place: "Sample project",
    turns: [
      { who: "riya", text: "Hi Mr Shah, I’m Riya, the AI property assistant for Lakeview Residences. Are you still exploring a new home?" },
      { who: "cust", text: "Yes, a two-bedroom home. Connectivity is important to me." },
      { who: "riya", text: "I understand. It makes sense to check the commute before deciding. When would you like to visit?" },
      { who: "cust", text: "Monday, second half." },
      { who: "riya", text: "Great. Would Monday at 3 PM or 6 PM suit you better? We’ll have the availability confirmed." },
      { who: "cust", text: "Six works for me." },
      { who: "riya", text: "Perfect. I’ll request Monday at six. Our team will confirm your visit and help with the connectivity details. Thank you!" },
    ],
  },
  {
    id: "finance", name: "Banking and loans", icon: "💳", status: "pilot",
    job: "Follows up loan and card enquiries and books a call with your advisor. Gives only the lines you approve.",
    outcome: "Advisor call requested", slot: "Tomorrow morning", next: "Your advisor confirms the time", who: "Customer", place: "Sample lender",
    note: "Riya does not give financial advice or quote rates unless you give her approved lines.",
    turns: [
      { who: "riya", text: "Hello Ms Iyer, I am Riya, an AI assistant calling for Sample Finance about the personal loan enquiry you made yesterday. Is now a good time for a minute?" },
      { who: "cust", text: "Yes, I wanted to understand the process." },
      { who: "riya", text: "Happy to help. Our advisor can walk you through it in ten minutes. Would tomorrow morning or afternoon suit you better?" },
      { who: "cust", text: "Morning is better." },
      { who: "riya", text: "Wonderful. I have requested a call with our advisor tomorrow morning, and a colleague will confirm the time. Thank you, Ms Iyer!" },
    ],
  },
  {
    id: "support", name: "Customer support", icon: "🎧", status: "pilot",
    job: "Calls back customers who raised a request, confirms the problem, and books the visit or callback they need.",
    outcome: "Service visit requested", slot: "Tomorrow, 10 to 12", next: "Your team confirms the technician", who: "Customer", place: "Sample service team",
    turns: [
      { who: "riya", text: "Hello Mr Khan, I am Riya, an AI assistant calling from Sample Appliances about your service request for the washing machine. Is now a good time?" },
      { who: "cust", text: "Yes, it is not draining water." },
      { who: "riya", text: "Thank you, I have that noted. Would a technician visit tomorrow between 10 and 12 suit you?" },
      { who: "cust", text: "Yes, that works." },
      { who: "riya", text: "Perfect. I have requested the visit for tomorrow between 10 and 12, and a colleague will confirm the technician. Thank you, Mr Khan!" },
    ],
  },
  {
    id: "education", name: "Education", icon: "🎓", status: "pilot",
    job: "Calls admission enquiries, answers common questions about the course, and books a counselling session.",
    outcome: "Counselling session requested", slot: "Saturday, 11 am", next: "Your counsellor confirms the time", who: "Parent", place: "Sample institute",
    turns: [
      { who: "riya", text: "Hello Mrs Nair, I am Riya, an AI assistant calling for Sample Institute about your enquiry on the data analytics course. Is now a good time?" },
      { who: "cust", text: "Yes. I would like to know more for my son." },
      { who: "riya", text: "Lovely. Our counsellor can explain the course and answer everything in person. Would Saturday at 11 suit you?" },
      { who: "cust", text: "Saturday works." },
      { who: "riya", text: "Wonderful. I have requested Saturday at 11 and a colleague will confirm. Thank you, Mrs Nair!" },
    ],
  },
  {
    id: "health", name: "Clinics", icon: "🩺", status: "pilot",
    job: "Calls patients to book check-ups and follow-ups, and reminds them of appointments.",
    outcome: "Appointment requested", slot: "Thursday, 5 pm", next: "Your front desk confirms the slot", who: "Patient", place: "Sample clinic",
    note: "Riya does not give medical advice.",
    turns: [
      { who: "riya", text: "Hello Mr Desai, I am Riya, an AI assistant calling for Sample Clinic about the health check-up you asked about. Is now a good time?" },
      { who: "cust", text: "Yes, I would like to book it." },
      { who: "riya", text: "Happy to help. We have Thursday at 5 pm or Friday at 10 am. Which is better for you?" },
      { who: "cust", text: "Thursday at 5." },
      { who: "riya", text: "Done. I have requested Thursday at 5 pm and our front desk will confirm. Thank you, Mr Desai!" },
    ],
  },
  {
    id: "store", name: "Online stores", icon: "📦", status: "pilot",
    job: "Confirms cash-on-delivery orders and helps customers finish the order they started.",
    outcome: "Order preference recorded", slot: "Delivery on Friday", next: "Your team confirms dispatch", who: "Customer", place: "Sample store",
    turns: [
      { who: "riya", text: "Hello Ms Gupta, I am Riya, an AI assistant calling for Sample Store to confirm your cash-on-delivery order. Is now a good time?" },
      { who: "cust", text: "Yes, go ahead." },
      { who: "riya", text: "Your order is ready to ship to the address you gave. Shall I confirm delivery for Friday?" },
      { who: "cust", text: "Yes, Friday is fine." },
      { who: "riya", text: "Lovely, I have noted Friday as your preferred delivery day. The team will confirm. Thank you, Ms Gupta!" },
    ],
  },
];
