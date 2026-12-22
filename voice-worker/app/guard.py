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
        return f"Hello! Is it {first}?"
    who, about = _from_clause(project, brand)
    if language == "hi-IN":
        return f"नमस्ते, मैं रिया बोल रही हूँ, {who} से, {about} की इन्क्वायरी के बारे में। क्या अभी दो मिनट बात हो सकती है?"
    if language == "mr-IN":
        return f"नमस्कार, मी रिया बोलत आहे, {who} कडून, {about} च्या चौकशीबद्दल. आत्ता दोन मिनिटे बोलता येईल का?"
    return f"Hello, I'm Riya from {who}, calling about your enquiry for {about}. Do you have a quick minute?"


def intro_after_confirmation(*, language: str, project: str, customer_name: str | None, brand: str | None = None, template: str = "") -> str:
    """Spoken straight away, with no language-model delay, once the customer confirms who they are. Short, ends on an easy question."""
    nm = _clean_name(customer_name)
    first = nm.split(" ")[0] if nm else ""
    who, about = _from_clause(project, brand)
    if template.strip():  # the partner's own words; plain replacement, never format(), so stray braces cannot break the call
        return template.replace("{name}", first or "there").replace("{company}", who).replace("{project}", about).strip()
    if language == "hi-IN":
        return f"धन्यवाद{' ' + first if first else ''}! मैं रिया, {who} से, आपकी {about} की इन्क्वायरी के बारे में बात करने के लिए कॉल कर रही हूँ। क्या अभी दो मिनट बात हो सकती है?"
    if language == "mr-IN":
        return f"धन्यवाद{' ' + first if first else ''}! मी रिया, {who} कडून, तुमच्या {about} च्या चौकशीबद्दल बोलण्यासाठी फोन करत आहे. आत्ता दोन मिनिटे बोलता येईल का?"
    return f"Thanks{' ' + first if first else ''}! I'm Riya from {who}, calling about your {about} enquiry. Is now a good time for a quick chat?"


_AFFIRM = re.compile(
    r"^(?:(?:yes|yeah|yep|yup|ya|haan|han|ha+|haa+|ji|jee|speaking|this is (?:he|she|him|her)|it'?s me|that'?s me|correct|right|sure|"
    r"bol raha|bol rahi|bolo|boliye|boliye ji|go ahead|hello|hi|hanji|haan ji|हाँ|हां|जी|बोलिए|बोलिये|बोल रहा|बोल रही|हेलो|हैलो|जी हाँ|जी हां|सही|हो|होय|हॅलो|बोला|बोलतोय|बोलतेय|बोलत आहे|बरोबर)(?=[\s,.!?।-]|$)[\s,.!?।-]*)+"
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


def is_affirmative(utterance: str) -> bool:
    s = utterance.strip()
    return bool(s) and len(s) <= 40 and bool(_AFFIRM.match(s))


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
