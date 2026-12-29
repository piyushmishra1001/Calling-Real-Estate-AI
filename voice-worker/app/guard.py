"""
Safety guard: deterministic, runs BEFORE the language model on every customer utterance.

Opt-outs, wrong numbers and "are you a robot?" are never left to a model's judgement. This mirrors the rules in
src/lib/voice/riya.ts (the TypeScript engine) and adds Devanagari patterns, because Sarvam may return Hindi
transcripts in Devanagari. The Devanagari patterns have NOT been checked against real transcripts yet.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

Intent = Literal["opt_out", "wrong_number", "not_interested", "ask_identity"]

_PATTERNS: list[tuple[Intent, list[str]]] = [
    ("opt_out", [
        r"(do not|don'?t|dont|never|stop|no more)\s+(call|calling|phone|contact|disturb)",
        r"remove (my|this) (number|name)",
        r"\b(call|phone|contact)\s+(mat|na)\b\s*(karo|kijiye|kare)?",
        r"\b(mat|na)\s+(call|phone)\b\s*(karo|kijiye)?",
        r"band\s+karo",
        r"(dobara|phir se|again)\s+(call|phone)?\s*(nahi|nahin|mat|not)",
        r"\bdnd\b",
        r"take me off",
        r"(कॉल|फोन|फ़ोन|संपर्क)\s*(?<![\u0900-\u097f])(मत|न)(?![\u0900-\u097f])\s*(करो|कीजिए|करें)?",
        r"(?<![\u0900-\u097f])(मत|न)(?![\u0900-\u097f])\s*(कॉल|फोन|फ़ोन)",
        r"बंद\s*करो",
        r"परेशान\s*(मत|न)",
        r"दोबारा.*(नहीं|मत)",
        r"(फोन|कॉल|संपर्क)\s*करू\s*नका", r"त्रास\s*(देऊ|करू)\s*नका", r"नंबर\s*काढून\s*टाका", r"पुन्हा.*(फोन|कॉल).*नका",
    ]),
    ("wrong_number", [
        r"wrong number", r"galat number", r"\bnot (me|my number)\b", r"no one by that name",
        r"गलत\s*नंबर", r"ग़लत\s*नंबर", r"चुकीचा\s*(नंबर|क्रमांक)",
    ]),
    ("not_interested", [
        r"not interested", r"no interest", r"interested nahi", r"nahi chahiye", r"don'?t need",
        r"not looking", r"already (bought|purchased|booked)",
        r"रुचि\s*नहीं", r"इंटरेस्टेड\s*नहीं", r"नहीं\s*चाहिए", r"दिलचस्पी\s*नहीं",
        r"रस\s*नाही", r"आवड\s*नाही", r"गरज\s*नाही", r"नको\s*आहे", r"नकोय", r"इच्छा\s*नाही",
    ]),
    ("ask_identity", [
        r"are you (a )?(human|robot|bot|real|ai|machine|person)", r"who (is this|are you)",
        r"kaun (bol|ho)", r"real person",
        r"रोबोट", r"इंसान", r"कौन\s*(बोल|हो)", r"असली\s*(इंसान|व्यक्ति)",
        r"माणूस", r"खरी\s*व्यक्ती", r"कोण\s*बोलत",
    ]),
]
_COMPILED = [(intent, [re.compile(p) for p in pats]) for intent, pats in _PATTERNS]


def classify(utterance: str) -> Intent | None:
    s = utterance.lower().strip()
    if not s:
        return None
    for intent, pats in _COMPILED:  # order matters: opt-out wins over everything else
        if any(p.search(s) for p in pats):
            return intent
    return None


@dataclass(frozen=True)
class GuardDecision:
    intent: Intent
    say: str
    end_call: bool


_SAY = {
    "en-IN": {
        "opt_out": "Understood. I won't call you again, and I'm sorry for the disturbance. Goodbye.",
        "wrong_number": "Sorry about that, I'll update our records. Have a good day.",
        "not_interested": "No problem at all, thank you for your time. Have a good day.",
        "ask_identity": "I'm Riya, calling from {company}. I'm an AI voice assistant, not a person. Is this still a good time to talk?",
    },
    "hi-IN": {
        "opt_out": "ठीक है। मैं आपको दोबारा कॉल नहीं करूँगी, परेशानी के लिए माफ़ कीजिए। धन्यवाद।",
        "wrong_number": "माफ़ कीजिए, मैं हमारे रिकॉर्ड ठीक कर दूँगी। आपका दिन शुभ हो।",
        "not_interested": "कोई बात नहीं, आपके समय के लिए धन्यवाद। आपका दिन शुभ हो।",
        "ask_identity": "मैं रिया हूँ, {company} से बोल रही हूँ। मैं एक AI वॉइस असिस्टेंट हूँ, इंसान नहीं। क्या अभी बात करना ठीक रहेगा?",
    },
    "mr-IN": {
        "opt_out": "ठीक आहे. मी तुम्हाला पुन्हा फोन करणार नाही, त्रासाबद्दल क्षमस्व. धन्यवाद.",
        "wrong_number": "क्षमस्व, आम्ही आमच्या नोंदी दुरुस्त करू. तुमचा दिवस शुभ जावो.",
        "not_interested": "काही हरकत नाही, तुमच्या वेळेबद्दल धन्यवाद. तुमचा दिवस शुभ जावो.",
        "ask_identity": "मी रिया आहे, {company} कडून बोलत आहे. मी एक AI व्हॉइस असिस्टंट आहे, माणूस नाही. आत्ता बोलायला योग्य वेळ आहे का?",
    },
}


def decide(utterance: str, *, language: str, company: str) -> GuardDecision | None:
    intent = classify(utterance)
    if intent is None:
        return None
    table = _SAY.get(language, _SAY["en-IN"])
    return GuardDecision(intent=intent, say=table[intent].format(company=company), end_call=intent != "ask_identity")


_PLACEHOLDER_NAMES = {"guest", "unknown", "customer", "lead"}


def _clean_name(customer_name: str | None) -> str:
    name = " ".join((customer_name or "").split())[:100]
    return "" if name.casefold() in _PLACEHOLDER_NAMES else name


def opening_asks_identity(customer_name: str | None) -> bool:
    return bool(_clean_name(customer_name))


_LEGAL_SUFFIX = re.compile(r"[\s,]+(?:private\s+limited|pvt\.?\s*ltd\.?|limited|ltd\.?|llp|inc\.?|opc)\s*$", re.I)


def spoken_company(name: str | None) -> str:
    """How a person would say the company out loud: no 'Private Limited' or 'Pvt. Ltd.' tail."""
    n = " ".join((name or "").split())
    return _LEGAL_SUFFIX.sub("", n).strip(" ,") or n


def _from_clause(project: str, brand: str | None) -> tuple[str, str]:
    """(who Riya is calling from, what it is about). The company if there is one, then the product/project."""
    b = spoken_company(brand)
    if b and b.casefold() != project.strip().casefold():
        return b, project
    return project, project


def opening_line(*, language: str, company: str, project: str, customer_name: str | None = None, industry: str = "real_estate", brand: str | None = None) -> str:
    """First thing spoken. With a name: only the identity check. Without: a short introduction as Riya from the company."""
    name = _clean_name(customer_name)
    if name:
        first = name.split(" ")[0]  # as short as it gets: every spoken character is paid for, and a short line is also quickest to start
        if language == "hi-IN":
            return f"नमस्ते! क्या मेरी बात {first} जी से हो रही है?"
        if language == "mr-IN":
            return f"नमस्कार! मी {first} जी यांच्याशी बोलत आहे का?"
        if language in _OPENINGS:
            return _OPENINGS[language][0].format(first=first)
        return f"Hello! Is it {first}?"
    who, about = _from_clause(project, brand)
    if language == "hi-IN":
        return f"नमस्ते, मैं रिया बोल रही हूँ, {who} से, {about} की इन्क्वायरी के बारे में। क्या अभी दो मिनट बात हो सकती है?"
    if language == "mr-IN":
        return f"नमस्कार, मी रिया बोलत आहे, {who} कडून, {about} च्या चौकशीबद्दल. आत्ता दोन मिनिटे बोलता येईल का?"
    if language in _OPENINGS:
        return _OPENINGS[language][1].format(who=who, about=about)
    return f"Hello, I'm Riya from {who}, calling about your enquiry for {about}. Do you have a quick minute?"


def intro_after_confirmation(*, language: str, project: str, customer_name: str | None, brand: str | None = None, template: str = "") -> str:
    """Spoken straight away, with no language-model delay, once the customer confirms who they are. Short, ends on an easy question."""
    nm = _clean_name(customer_name)
    first = nm.split(" ")[0] if nm else ""
    who, about = _from_clause(project, brand)
    if template.strip() and _template_fits(template, language):  # the partner's own words; plain replacement, never format(), so stray braces cannot break the call
        return template.replace("{name}", first or "there").replace("{company}", who).replace("{project}", about).strip()
    if language == "hi-IN":
        return f"धन्यवाद{' ' + first if first else ''}! मैं रिया, {who} से, आपकी {about} की इन्क्वायरी के बारे में बात करने के लिए कॉल कर रही हूँ। क्या अभी दो मिनट बात हो सकती है?"
    if language == "mr-IN":
        return f"धन्यवाद{' ' + first if first else ''}! मी रिया, {who} कडून, तुमच्या {about} च्या चौकशीबद्दल बोलण्यासाठी फोन करत आहे. आत्ता दोन मिनिटे बोलता येईल का?"
    if language in _OPENINGS:
        return _OPENINGS[language][2].format(nm=(" " + first) if first else "", who=who, about=about)
    return f"Thanks{' ' + first if first else ''}! I'm Riya from {who}, calling about your {about} enquiry. Is now a good time for a quick chat?"


_AFFIRM = re.compile(
    r"^(?:(?:yes|yeah|yep|yup|ya|haan|han|ha+|haa+|ji|jee|speaking|this is (?:he|she|him|her)|it'?s me|that'?s me|correct|right|sure|"
    r"tell me|bataiye|bataiye ji|batao|hoon|bol raha|bol rahi|bolo|boliye|boliye ji|go ahead|hello|hi|hanji|haan ji|हाँ|हां|हा|हूँ|हूं|बताइए|बताइये|बताओ|जी|बोलिए|बोलिये|बोल रहा|बोल रही|हेलो|हैलो|जी हाँ|जी हां|सही|हो|होय|हॅलो|बोला|बोलतोय|बोलतेय|बोलत आहे|बरोबर|ma'?am|madam|sir|मैम|मैडम|सर)(?=[\s,.!?।-]|$)[\s,.!?।-]*)+"
    r"(?:\s*(?:speaking|bol raha hoon|bol rahi hoon|बोल रहा हूँ|बोल रही हूँ))?[\s,.!?।-]*$", re.I)


_GREETING = re.compile(r"^(?:(?:hello|hallo|hi|hey|helo|हेलो|हैलो|हलो|हाय|नमस्ते|नमस्कार|हॅलो)[\s,.!?।-]*)+$", re.I)


_REPEAT = re.compile(r"\b(sorry|pardon|what|excuse me|come again|say (?:that )?again|repeat|kya|फिर से|दोबारा बोल|सॉरी|क्या)\b|(?:फिर से|दोबारा बोल|सॉरी|क्या)|^(?:huh|hm\?|haan\?)[\s?]*$", re.I)


_REPEAT_MR = re.compile(r"^(?:काय|काय म्हणालात|काय म्हणालास|पुन्हा सांगा|परत सांगा|पुन्हा बोला|क्षमस्व|माफ करा)[\s?.!।]*$")


def is_repeat_request(utterance: str) -> bool:
    """"Sorry?" / "what?" / "pardon" on the opening: they did not catch it, so say the same line again."""
    s = utterance.strip()
    if s and _REPEAT_MR.match(s):
        return True
    return bool(s) and len(s) <= 28 and bool(_REPEAT.search(s)) and not is_affirmative(s) and not re.search(r"\b(yes|yeah|yep|haan|speaking|bol)\b|हाँ|हां|बोल", s, re.I)


def is_greeting_only(utterance: str) -> bool:
    """A bare "hello?" on pickup is the customer greeting the phone, not confirming who they are."""
    s = utterance.strip()
    return bool(s) and len(s) <= 20 and bool(_GREETING.match(s))


def is_affirmative(utterance: str, name: str | None = None) -> bool:
    """A yes. With `name`, "Vinayak" or "haan, Vinayak bol raha hoon" counts too: they said who they are."""
    s = utterance.strip()
    if not s or len(s) > 40:
        return False
    if _AFFIRM.match(s):
        return True
    first = _clean_name(name).split(" ")[0] if _clean_name(name) else ""
    if not first or not re.search(rf"\b{re.escape(first)}\b", s, re.I):
        return False
    rest = re.sub(rf"\b{re.escape(first)}\b", " ", s, flags=re.I).strip(" ,.!?।-")
    rest = re.sub(r"\b(?:here|main|mai|i am|i'm|मैं|मी)\b", " ", rest, flags=re.I).strip(" ,.!?।-")
    return not rest or bool(_AFFIRM.match(rest)) or bool(re.fullmatch(r"(?:bol raha hoon|bol rahi hoon|बोल रहा हूँ|बोल रही हूँ|बोलतोय|बोलतेय)", rest, re.I))


# Words that carry a real answer to "am I speaking with X?", so the reply must reach the model instead of being treated as noise.
_MEANS_SOMETHING = re.compile(
    r"\b(no|nope|not|nahi|nahin|nai|na|who|whos|kaun|kon|busy|later|baad|baadme|wrong|driving|meeting|why|kyun|kyu|stop|bye|kaam|kal|tomorrow)\b|"
    r"नहीं|नही|नाही|कौन|कोण|बाद|नंतर|बिज़ी|बिजी|व्यस्त|गलत|ग़लत|चुकीच|मीटिंग|क्यों|का[ंय]\b|कल|उद्या|\d", re.I)


def is_unclear(utterance: str) -> bool:
    """One or two words that neither confirm nor refuse, on the very first answer: almost always a misheard "haan"."""
    s = utterance.strip()
    return bool(s) and len(s.split()) <= 2 and "?" not in s and not _MEANS_SOMETHING.search(s)


def reask_identity(language: str, name: str | None) -> str:
    """Asked once when the first answer could not be made out. "" for languages without a checked wording (the model handles those)."""
    first = _clean_name(name).split(" ")[0] if _clean_name(name) else ""
    line = {"hi-IN": "माफ़ कीजिए, आवाज़ साफ़ नहीं आई। क्या आप {n} जी बोल रहे हैं?", "mr-IN": "माफ करा, आवाज नीट आला नाही. आपण {n} जी बोलत आहात का?",
            "en-IN": "Sorry, I missed that. Am I speaking with {n}?"}.get(language, "")
    return line.format(n=first) if first else ""


_ENGLISH_WORDS = re.compile(r"\b(?:i'm|i am|the|this is|your|you|calling|good time)\b", re.I)


def _template_fits(template: str, language: str) -> bool:
    """The account owner writes one intro line. An English line must not be read out on a Hindi call, nor a Hindi one on an English call."""
    latin = not re.search(r"[\u0900-\u0d7f]", template)
    if language == "en-IN":
        return latin
    return not (latin and _ENGLISH_WORDS.search(template))


_ROMAN_HINDI = re.compile(r"\b(?:haan|han|haa|ji|jee|hai|hain|hoon|nahi|nahin|kya|aap|mujhe|mera|mere|main|boliye|bolo|bataiye|batao|achha|accha|theek|thik|karo|karti|karta|raha|rahi|abhi|kal|aaj)\b", re.I)


def is_english_turn(utterance: str) -> bool:
    """A real English sentence, or a request for English. "Yes.", "Okay", "Google Meet" and "Haan haan karti hai" (which the recogniser
    also labels English) are ordinary on a Hindi call and must not switch her voice and fixed lines to English."""
    s = utterance.strip()
    if re.search(r"\benglish\b", s, re.I):
        return True
    return len(s.split()) >= 3 and not _ROMAN_HINDI.search(s) and not re.fullmatch(r"[\d\s,.\-]+", s)


# Small listening sounds. While Riya is talking these must not interrupt her or start a new turn.
_BACKCHANNEL = re.compile(
    r"^(?:(?:hm+|mm+|mhm+|uh+|um+|ha+|haan|han|ji|oh|ok|okay|achha|accha|acha|right|yes|yeah|yep|sure|theek hai|thik hai|"
    r"हम्?म*|हाँ|हां|जी|अच्छा|ठीक है|ओके|ओह)[\s,.!?।-]*){1,3}$", re.I)


# Pure filler sounds. Unlike "haan"/"ok", these never answer a question, so they are dropped even when Riya has finished speaking.
_FILLER = re.compile(r"^(?:(?:hm+|mm+|mhm+|uh+|um+|er+|ah+|oh+|huh|हम्?म*|ओह|अम्?म*)[\s,.!?।-]*)+$", re.I)


def is_filler(utterance: str) -> bool:
    s = utterance.strip()
    return bool(s) and len(s) <= 20 and bool(_FILLER.match(s))


def is_backchannel(utterance: str) -> bool:
    s = utterance.strip()
    return bool(s) and len(s) <= 24 and bool(_BACKCHANNEL.match(s))


# Voicemail greetings, "switched off / out of coverage" messages and phone menus. Deliberately specific: a real person saying
# "I'm not available right now" must never be mistaken for a machine, so bare "not available" is NOT here.
_MACHINE = re.compile(
    r"(leave (?:me |us |your )?(?:a )?(?:message|voice ?mail)|after the (?:tone|beep)|at the (?:tone|beep)|voice ?mail|record your message|"
    r"the (?:person|number|subscriber|customer) you (?:are|have|were) (?:calling|called|dialled|dialed|trying|looking)|number you (?:have )?(?:dialled|dialed)|"
    r"(?:is|are) (?:currently |presently |temporarily )?(?:switched off|out of (?:network|coverage|service)|not reachable|unreachable|not in service)|"
    r"(?:cannot|can't|can not|unable to|not able to) (?:take|answer|pick up|come to the phone)|your call (?:has been|is being|is) forwarded|"
    r"press (?:one|1|two|2|three|3|star|hash|\*|#)\b|"
    r"आपके द्वारा डायल किया गया|जिस व्यक्ति से आप संपर्क|स्विच ऑफ|स्विच्ड ऑफ|पहुँच से बाहर|पहुंच से बाहर|उपलब्ध नहीं है|बीप के बाद|टोन के बाद|संदेश छोड़|"
    r"aap jis vyakti|aapke dwara dial|switch(?:ed)? off|pahunch se bahar|beep ke baad|sandesh chhod|abhi uplabdh nahi hai)", re.I)


def is_machine(utterance: str) -> bool:
    """True for a voicemail greeting, a network message or a phone menu: nobody to sell to, so the call should end at once."""
    return bool(_MACHINE.search(" ".join(utterance.split())))


_MARATHI_MARKERS = re.compile(r"आहे|आहेत|नाही|मला|तुम्ही|तुमच|आम्ही|होय|पाहिजे|बोला|सांगा|करतो|करते|करायचं|येईल|जाईल|म्हणून|काय")


def devanagari_language(text: str, code: str, current: str) -> str:
    """Hindi and Marathi share a script. Trust the recogniser's language code; else Marathi words; else stay where the call is."""
    c = (code or "").lower()
    if c.startswith("mr"):
        return "mr-IN"
    if c.startswith("hi"):
        return "hi-IN"
    if _MARATHI_MARKERS.search(text):
        return "mr-IN"
    return "mr-IN" if current == "mr-IN" else "hi-IN"


# --- Tamil, Telugu, Malayalam, Punjabi, Odia: opening lines and the fixed safety replies ---
_OPENINGS = {'ta-IN': ('வணக்கம்! நான் {first} அவர்களிடம் பேசுகிறேனா?', 'வணக்கம், நான் ரியா பேசுகிறேன், {who} சார்பாக, {about} பற்றிய உங்கள் விசாரணைக்காக. இப்போது இரண்டு நிமிடம் பேசலாமா?', 'நன்றி{nm}! நான் ரியா, {who} சார்பாக, உங்கள் {about} விசாரணை பற்றி பேச அழைக்கிறேன். இப்போது பேச வசதியா?'), 'te-IN': ('నమస్కారం! నేను {first} గారితో మాట్లాడుతున్నానా?', 'నమస్కారం, నేను రియా మాట్లాడుతున్నాను, {who} నుండి, {about} గురించి మీ విచారణ కోసం. ఇప్పుడు రెండు నిమిషాలు మాట్లాడవచ్చా?', 'ధన్యవాదాలు{nm}! నేను రియా, {who} నుండి, మీ {about} విచారణ గురించి మాట్లాడటానికి కాల్ చేస్తున్నాను. ఇప్పుడు మాట్లాడవచ్చా?'), 'ml-IN': ('നമസ്കാരം! ഞാൻ {first} ആണോ സംസാരിക്കുന്നത്?', 'നമസ്കാരം, ഞാൻ റിയ സംസാരിക്കുന്നു, {who} ൽ നിന്ന്, {about} സംബന്ധിച്ച നിങ്ങളുടെ അന്വേഷണത്തെക്കുറിച്ച്. ഇപ്പോൾ രണ്ട് മിനിറ്റ് സംസാരിക്കാമോ?', 'നന്ദി{nm}! ഞാൻ റിയ, {who} ൽ നിന്ന്, നിങ്ങളുടെ {about} അന്വേഷണത്തെക്കുറിച്ച് സംസാരിക്കാൻ വിളിക്കുന്നു. ഇപ്പോൾ സംസാരിക്കാമോ?'), 'pa-IN': ('ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਕੀ ਮੈਂ {first} ਜੀ ਨਾਲ ਗੱਲ ਕਰ ਰਹੀ ਹਾਂ?', 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ ਰੀਆ ਬੋਲ ਰਹੀ ਹਾਂ, {who} ਤੋਂ, {about} ਬਾਰੇ ਤੁਹਾਡੀ ਪੁੱਛਗਿੱਛ ਸੰਬੰਧੀ। ਕੀ ਹੁਣ ਦੋ ਮਿੰਟ ਗੱਲ ਹੋ ਸਕਦੀ ਹੈ?', 'ਧੰਨਵਾਦ{nm}! ਮੈਂ ਰੀਆ, {who} ਤੋਂ, ਤੁਹਾਡੀ {about} ਦੀ ਪੁੱਛਗਿੱਛ ਬਾਰੇ ਗੱਲ ਕਰਨ ਲਈ ਫ਼ੋਨ ਕਰ ਰਹੀ ਹਾਂ। ਕੀ ਹੁਣ ਗੱਲ ਕਰ ਸਕਦੇ ਹਾਂ?'), 'od-IN': ('ନମସ୍କାର! ମୁଁ {first} ଙ୍କ ସହ କଥା ହେଉଛି କି?', 'ନମସ୍କାର, ମୁଁ ରିୟା କହୁଛି, {who} ରୁ, {about} ବିଷୟରେ ଆପଣଙ୍କ ପଚରାଉଚରା ପାଇଁ। ଏବେ ଦୁଇ ମିନିଟ୍ କଥା ହୋଇପାରିବ କି?', 'ଧନ୍ୟବାଦ{nm}! ମୁଁ ରିୟା, {who} ରୁ, ଆପଣଙ୍କ {about} ପଚରାଉଚରା ବିଷୟରେ କଥା ହେବାକୁ ଫୋନ୍ କରୁଛି। ଏବେ କଥା ହୋଇପାରିବ କି?')}
_SAFETY = {'ta-IN': ('சரி. உங்களை மீண்டும் அழைக்க மாட்டேன், தொந்தரவுக்கு மன்னிக்கவும். நல்ல நாளாக அமையட்டும்.', 'மன்னிக்கவும், எங்கள் பதிவுகளைத் திருத்திக்கொள்கிறேன். நல்ல நாளாக அமையட்டும்.', 'பரவாயில்லை, உங்கள் நேரத்திற்கு நன்றி. நல்ல நாளாக அமையட்டும்.', 'நான் ரியா, {company} சார்பாகப் பேசுகிறேன். நான் ஒரு AI குரல் உதவியாளர், மனிதர் அல்ல.'), 'te-IN': ('సరే. మిమ్మల్ని మళ్లీ కాల్ చేయను, ఇబ్బందికి క్షమించండి. మీ రోజు బాగుండాలి.', 'క్షమించండి, మా రికార్డులను సరిచేస్తాను. మీ రోజు బాగుండాలి.', 'పర్వాలేదు, మీ సమయానికి ధన్యవాదాలు. మీ రోజు బాగుండాలి.', 'నేను రియా, {company} నుండి మాట్లాడుతున్నాను. నేను AI వాయిస్ అసిస్టెంట్\u200cని, మనిషిని కాదు.'), 'ml-IN': ('ശരി. ഇനി വിളിക്കില്ല, ബുദ്ധിമുട്ടിന് ക്ഷമിക്കണം. നല്ലൊരു ദിവസം ആശംസിക്കുന്നു.', 'ക്ഷമിക്കണം, ഞങ്ങളുടെ രേഖകൾ തിരുത്താം. നല്ലൊരു ദിവസം ആശംസിക്കുന്നു.', 'സാരമില്ല, നിങ്ങളുടെ സമയത്തിന് നന്ദി. നല്ലൊരു ദിവസം ആശംസിക്കുന്നു.', 'ഞാൻ റിയ, {company} ൽ നിന്ന് സംസാരിക്കുന്നു. ഞാൻ ഒരു AI വോയ്സ് അസിസ്റ്റന്റാണ്, മനുഷ്യനല്ല.'), 'pa-IN': ('ਠੀਕ ਹੈ। ਮੈਂ ਤੁਹਾਨੂੰ ਦੁਬਾਰਾ ਫ਼ੋਨ ਨਹੀਂ ਕਰਾਂਗੀ, ਪਰੇਸ਼ਾਨੀ ਲਈ ਮਾਫ਼ ਕਰਨਾ। ਤੁਹਾਡਾ ਦਿਨ ਚੰਗਾ ਰਹੇ।', 'ਮਾਫ਼ ਕਰਨਾ, ਮੈਂ ਸਾਡਾ ਰਿਕਾਰਡ ਠੀਕ ਕਰ ਦੇਵਾਂਗੀ। ਤੁਹਾਡਾ ਦਿਨ ਚੰਗਾ ਰਹੇ।', 'ਕੋਈ ਗੱਲ ਨਹੀਂ, ਤੁਹਾਡੇ ਸਮੇਂ ਲਈ ਧੰਨਵਾਦ। ਤੁਹਾਡਾ ਦਿਨ ਚੰਗਾ ਰਹੇ।', 'ਮੈਂ ਰੀਆ ਹਾਂ, {company} ਤੋਂ ਬੋਲ ਰਹੀ ਹਾਂ। ਮੈਂ ਇੱਕ AI ਵੌਇਸ ਅਸਿਸਟੈਂਟ ਹਾਂ, ਇਨਸਾਨ ਨਹੀਂ।'), 'od-IN': ('ଠିକ୍ ଅଛି। ମୁଁ ଆପଣଙ୍କୁ ଆଉ ଫୋନ୍ କରିବି ନାହିଁ, ଅସୁବିଧା ପାଇଁ କ୍ଷମା କରିବେ। ଆପଣଙ୍କ ଦିନ ଶୁଭ ହେଉ।', 'କ୍ଷମା କରିବେ, ଆମେ ଆମ ରେକର୍ଡ ଠିକ୍ କରିଦେବୁ। ଆପଣଙ୍କ ଦିନ ଶୁଭ ହେଉ।', 'ଠିକ୍ ଅଛି, ଆପଣଙ୍କ ସମୟ ପାଇଁ ଧନ୍ୟବାଦ। ଆପଣଙ୍କ ଦିନ ଶୁଭ ହେଉ।', 'ମୁଁ ରିୟା, {company} ରୁ କହୁଛି। ମୁଁ ଏକ AI ଭଏସ୍ ଆସିଷ୍ଟାଣ୍ଟ, ମଣିଷ ନୁହେଁ।')}
for _lang, (_o, _w, _n, _a) in _SAFETY.items():
    _SAY[_lang] = {"opt_out": _o, "wrong_number": _w, "not_interested": _n, "ask_identity": _a}


# --- Assamese and Nepali ---
_OPENINGS.update({'as-IN': ('নমস্কাৰ! মই {first}ৰ লগত কথা পাতি আছোনে?', 'নমস্কাৰ, মই ৰিয়া কৈছো, {who}ৰ পৰা, {about}ৰ বিষয়ে আপোনাৰ অনুসন্ধানৰ কাৰণে। এতিয়া দুই মিনিট কথা পাতিব পাৰিমনে?', 'ধন্যবাদ{nm}! মই ৰিয়া, {who}ৰ পৰা, আপোনাৰ {about} অনুসন্ধানৰ বিষয়ে কথা পাতিবলৈ ফোন কৰিছো। এতিয়া কথা পাতিব পাৰিমনে?'), 'ne-IN': ('नमस्ते! के म {first} जीसँग कुरा गर्दै छु?', 'नमस्ते, म रिया बोल्दै छु, {who} बाट, {about} बारे तपाईंको जिज्ञासाको सन्दर्भमा। के अहिले दुई मिनेट कुरा गर्न मिल्छ?', 'धन्यवाद{nm}! म रिया, {who} बाट, तपाईंको {about} जिज्ञासाबारे कुरा गर्न फोन गर्दै छु। के अहिले कुरा गर्न मिल्छ?')})
for _lang, (_o, _w, _n, _a) in {'as-IN': ('ঠিক আছে। মই আপোনাক আৰু ফোন নকৰো, অসুবিধাৰ বাবে ক্ষমা বিচাৰিছো। আপোনাৰ দিনটো শুভ হওক।', 'ক্ষমা কৰিব, আমি আমাৰ ৰেকৰ্ড শুধৰাই লম। আপোনাৰ দিনটো শুভ হওক।', 'ঠিক আছে, আপোনাৰ সময়ৰ বাবে ধন্যবাদ। আপোনাৰ দিনটো শুভ হওক।', 'মই ৰিয়া, {company}ৰ পৰা কৈছো। মই এজন AI ভইচ এছিষ্টেণ্ট, মানুহ নহয়।'), 'ne-IN': ('ठीक छ। म तपाईंलाई फेरि फोन गर्दिनँ, असुविधाको लागि माफ गर्नुहोस्। तपाईंको दिन शुभ रहोस्।', 'माफ गर्नुहोस्, हामी हाम्रो रेकर्ड सच्याउनेछौं। तपाईंको दिन शुभ रहोस्।', 'ठीक छ, तपाईंको समयको लागि धन्यवाद। तपाईंको दिन शुभ रहोस्।', 'म रिया, {company} बाट बोल्दै छु। म एक AI भ्वाइस असिस्टेन्ट हुँ, मानिस होइन।')}.items():
    _SAY[_lang] = {"opt_out": _o, "wrong_number": _w, "not_interested": _n, "ask_identity": _a}
