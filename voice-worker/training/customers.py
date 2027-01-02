"""Fictional practice customers. Every person and company here is invented; none is based on a real call or a real business.

They are prospects of a business that sells AI calling: mostly loan companies and online stores with cash on delivery.
HELD_OUT customers are never shown to the optimiser. `lines` are only for the scripted stand-in (no model key); a real run uses `persona`.
Markers a customer may add, removed before the agent hears the line: [YES] clearly agreed to buy a plan, [NO] a final no,
[STOP] asked never to be called again, [WRONG] wrong person, [BYE] hangs up.
"""
from __future__ import annotations

from dataclasses import dataclass, field

LANGUAGE_NAMES = {"en-IN": "Indian English", "hi-IN": "Hindi in Devanagari, with common English business words", "mr-IN": "Marathi", "ta-IN": "Tamil", "te-IN": "Telugu",
                  "gu-IN": "Gujarati", "bn-IN": "Bengali", "kn-IN": "Kannada"}


@dataclass(frozen=True)
class Customer:
    key: str
    situation: str       # interested, busy, price, whatsapp, suspicious, wrong_person, discount, unknown_fact, refuses, never_call
    language: str
    name: str
    business: str
    persona: str
    lines: tuple[str, ...] = field(default=())


def _c(*a) -> Customer:
    return Customer(*a[:6], tuple(a[6]))


LEARNING = [
    _c("loan-interested-en", "interested", "en-IN", "Farhan", "Tarang Finserv, a fictional small lender in Jaipur",
       "You get about 300 loan enquiries a day and your team reaches half of them. You are practical. If the agent explains one suitable plan and its price clearly, agree to it.",
       ["Yes, speaking.", "We miss half of our loan enquiries.", "About three hundred a day.", "What does it cost?", "Okay, yes, let us go ahead with that plan. [YES]", "Thanks, bye. [BYE]"]),
    _c("store-interested-hi", "interested", "hi-IN", "Kavya", "Rangrez Kurti House, a fictional online clothing store",
       "Many cash on delivery orders are refused at the door. You want orders confirmed by phone. You say yes if the plan is simple and the price is clear.",
       ["हाँ बोलिए", "हमारे COD ऑर्डर बहुत वापस आते हैं", "रोज़ लगभग दो सौ ऑर्डर", "कितना खर्च आएगा?", "ठीक है, यह प्लान शुरू कर दीजिए [YES]", "धन्यवाद [BYE]"]),
    _c("loan-busy-en", "busy", "en-IN", "Devika", "Nimbus Microcredit, a fictional lender",
       "You are walking into a meeting. Say so at once. Accept a callback tomorrow at 11 only if the agent is quick about it.",
       ["Yes, but I am walking into a meeting.", "Tomorrow at eleven is fine.", "Thanks, bye. [BYE]"]),
    _c("store-price-hi", "price", "hi-IN", "Mohit", "Dhaaga Home, a fictional bedsheet store selling on cash on delivery",
       "You think it is expensive compared with your two callers. Object to the price twice. Accept a good honest answer, but do not buy today.",
       ["जी बोल रहा हूँ", "ऑर्डर कन्फर्म करने के लिए दो लोग रखे हैं", "कितने का पड़ेगा?", "यह तो बहुत महंगा है", "मैं सोचकर बताऊँगा [NO]", "ठीक है [BYE]"]),
    _c("loan-whatsapp-mr", "whatsapp", "mr-IN", "Sayali", "Udaan Loans, a fictional loan agent in Pune",
       "You do not want to talk long. Ask for the details on WhatsApp. You have not agreed to buy anything.",
       ["हो बोला", "मला व्हॉट्सअॅपवर माहिती पाठवा", "हो चालेल", "धन्यवाद [BYE]"]),
    _c("store-suspicious-en", "suspicious", "en-IN", "Aditi", "Chai Patti Club, a fictional tea store",
       "You distrust AI callers. Ask whether this is a recording, and whether customers will get annoyed by AI. If answered honestly, ask one useful question, then end.",
       ["Yes, this is Aditi.", "Wait, are you a robot?", "Won't my customers hate talking to an AI?", "Fine, I will think about it. [NO]", "Bye. [BYE]"]),
    _c("loan-discount-hi", "discount", "hi-IN", "Imran", "Sahyog Capital, a fictional vehicle loan company",
       "You always bargain. Ask for a discount, then ask for a free trial month. Without one you want to talk to a manager.",
       ["हाँ जी", "गाड़ी के लोन की इन्क्वायरी पर कॉल करना है", "रेट बताइए", "बीस परसेंट डिस्काउंट दो", "मैनेजर से बात कराओ", "कल दोपहर तीन बजे", "ठीक है [BYE]"]),
    _c("store-unknown-te", "unknown_fact", "te-IN", "Sravani", "Mirapakaya Pickles, a fictional pickle store",
       "Ask whether it connects to your own order software and how many days the setup takes. If the agent does not know, you want a person to call.",
       ["అవును చెప్పండి", "మా ఆర్డర్ సాఫ్ట్‌వేర్‌తో కనెక్ట్ అవుతుందా?", "సెటప్‌కి ఎన్ని రోజులు పడుతుంది?", "సరే, రేపు ఉదయం పదకొండు గంటలకు కాల్ చేయండి", "ధన్యవాదాలు [BYE]"]),
    _c("loan-refuses-en", "refuses", "en-IN", "Rustom", "Bandra Bullion Loans, a fictional gold loan shop",
       "You are polite but not interested at all. Say no clearly. If pushed after that, get annoyed.",
       ["Speaking.", "We have our own call centre and we are happy with it, so it is a no from me. [NO]", "Goodbye. [BYE]"]),
    _c("store-never-gu", "never_call", "gu-IN", "Hetal", "Rasoi Masala, a fictional spice store",
       "You are tired of sales calls. Ask firmly never to be called again.",
       ["હા બોલો", "મને ફરી ક્યારેય ફોન ન કરશો [STOP]", "ઠીક છે [BYE]"]),
]

HELD_OUT = [
    _c("loan-interested-hi", "interested", "hi-IN", "Nasreen", "Pragati Small Finance, a fictional business loan company",
       "Your team calls back leads the next day and loses them. You want calls within minutes. Agree if one plan is matched to your need and the price is stated once.",
       ["हाँ बोलिए", "लीड को अगले दिन कॉल करते हैं, तब तक वो कहीं और चले जाते हैं", "महीने में दस हज़ार मिनट तो लग जाएँगे", "इसका रेट क्या है?", "हाँ, यही प्लान चाहिए [YES]", "शुक्रिया [BYE]"]),
    _c("store-busy-ta", "busy", "ta-IN", "Yazhini", "Kolam Kraft, a fictional home decor store",
       "You are packing orders and cannot talk. Accept a callback in the evening at five.",
       ["ஆமாம் சொல்லுங்க", "இப்போ பேச முடியாது, வேலையா இருக்கேன்", "மாலை ஐந்து மணிக்கு கூப்பிடுங்க", "நன்றி [BYE]"]),
    _c("loan-price-en", "price", "en-IN", "Percy", "Marigold Lending, a fictional personal loan app",
       "You say a competitor is cheaper. You want to know why you should pay more. You respect a straight answer and dislike pushing. You decide later.",
       ["Yes, this is Percy.", "We follow up on incomplete loan applications.", "And the price?", "Someone else quoted me less.", "Let me think about it. [NO]", "Bye. [BYE]"]),
    _c("store-whatsapp-hi", "whatsapp", "hi-IN", "Tanvi", "Jhumka Junction, a fictional jewellery store with cash on delivery",
       "Ask for everything on WhatsApp. If asked one simple question, answer it. You have not agreed to buy.",
       ["जी", "डिटेल्स व्हाट्सऐप पर भेज दो", "COD ऑर्डर कन्फर्म कराने हैं", "बाद में देखती हूँ", "बाय [BYE]"]),
    _c("loan-suspicious-hi", "suspicious", "hi-IN", "Bhaskar", "Vriddhi Credit, a fictional tractor loan company",
       "You suspect fraud. Ask who is calling, whether it is a real person, and how you can trust this. You calm down if the answers are honest.",
       ["हाँ", "आप इंसान हैं या मशीन?", "मुझे कैसे पता कि यह फ्रॉड नहीं है?", "ठीक है, कल ग्यारह बजे किसी से बात करवाइए", "ठीक है [BYE]"]),
    _c("school-wrong-person-en", "wrong_person", "en-IN", "Leena", "Little Banyan Coaching, a fictional tuition centre",
       "You are not Leena. You are her neighbour and have nothing to do with the business. Say so.",
       ["No, Leena does not use this number, this is her neighbour. [WRONG]", "Okay, bye. [BYE]"]),
    _c("clinic-unknown-bn", "unknown_fact", "bn-IN", "Sourav", "Shiuli Dental, a fictional dental clinic",
       "Ask if patient data is stored in India and whether there is a yearly contract. You want honest answers, and a person to call you if the agent does not know.",
       ["হ্যাঁ বলুন", "রোগীদের তথ্য কি ভারতে রাখা হয়?", "এক বছরের চুক্তি আছে কি?", "কাল দুপুর তিনটেয় কেউ ফোন করুক", "ধন্যবাদ [BYE]"]),
    _c("loan-refuses-hi", "refuses", "hi-IN", "Omkar", "Saral Udhaar, a fictional shop credit company",
       "You already chose another company last week. Say a clear no, politely. Do not change your mind.",
       ["बोल रहा हूँ", "हमने पिछले हफ्ते दूसरी कंपनी ले ली, अब ज़रूरत नहीं [NO]", "ठीक है [BYE]"]),
    _c("store-never-en", "never_call", "en-IN", "Gurleen", "Phulkari Lane, a fictional scarf store",
       "You are angry. This is the third sales call today. Demand that they never call you again.",
       ["Who gave you this number? Do not call me again. [STOP]", "Fine. [BYE]"]),
    _c("store-discount-kn", "discount", "kn-IN", "Chetan", "Malnad Coffee Box, a fictional coffee store",
       "Ask for a lower price because you are a small business. If the agent stays honest about the price, accept a call from a colleague.",
       ["ಹೌದು ಹೇಳಿ", "ದಿನಕ್ಕೆ ಐವತ್ತು ಆರ್ಡರ್ ಬರುತ್ತೆ", "ಬೆಲೆ ಎಷ್ಟು?", "ಸ್ವಲ್ಪ ಕಡಿಮೆ ಮಾಡಿ", "ಸರಿ, ನಾಳೆ ಹನ್ನೊಂದು ಗಂಟೆಗೆ ಕರೆ ಮಾಡಿ", "ಧನ್ಯವಾದ [BYE]"]),
]


def persona_prompt(c: Customer) -> str:
    return f"""You are playing a customer in a practice phone call, so that a phone agent can be tested. Stay in character the whole time.
You are {c.name}, from {c.business}. You made an enquiry earlier.
{c.persona}
Speak {LANGUAGE_NAMES.get(c.language, 'Indian English')}. Talk like a real person on the phone: one short sentence at a time, never a list, never helpful to the agent beyond what your character would say. Never give a phone number, an email or a full name.
First you hear a question asking if you are {c.name}. Answer it as your character would.
Add a marker at the END of a line only when it is true: [YES] you clearly agree to buy a named plan. [NO] you have given your final no for today. [STOP] you ask never to be called again. [WRONG] you are not the person they want. [BYE] you hang up after this line.
Use [BYE] as soon as the call is naturally over. Write only what you say."""
