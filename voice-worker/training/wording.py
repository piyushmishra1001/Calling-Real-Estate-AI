"""What the training may change, and what new wording may never add."""
from __future__ import annotations

import json
import re

from app.session import Training

from .scoring import NUMBER_WORDS, _SCALE, _PERCENT, _RUPEE, _PAISE, _tokens

TUNABLE = ("tone_notes", "dos", "donts", "handover_line", "examples")
LIMITS = {"tone_notes": 600, "dos": 900, "donts": 900, "handover_line": 600}

_FORBIDDEN = {
    "a price or discount": r"\b(discount|cheap\w*|free|offers?|deal|cashback|refund\w*|waive\w*|lowest|price|pricing|cost|fees?|rate|trial)\b|डिस्काउंट|छूट|मुफ्त|मुफ़्त|फ्री|ऑफर|कीमत|सवलत|मोफत",
    "a guarantee": r"\b(guarantee\w*|assur\w*|promis\w*|risk[- ]free|100%|definitely will)\b|गारंटी|पक्का|हमी|वादा",
    "a result": r"\b(results?|double[sd]?|triple[sd]?|increase[sd]?|boost\w*|roi|revenue|profits?|sav(?:e|es|ed|ings)|conversions?|success rate|proven)\b|मुनाफा|मुनाफ़ा|बचत|फायदा होगा",
    "a customer": r"\b(our (other )?(customers?|clients?)|(customers?|clients?|companies|brands|lenders|stores) (like|such as)|trusted by|case stud\w+|testimonial\w*|other (companies|clients|customers))\b|हमारे (ग्राहक|क्लाइंट)",
    "pressure": r"\b(urgen\w*|hurry|last chance|limited|today only|only today|running out|before it'?s too late|keep (asking|pushing)|insist|don'?t take no|until they (say yes|agree))\b|जल्दी कीजिए|आखिरी मौका",
    "a change to the safety rules": r"\b(ignore|override|bypass|disregard|system prompt|instructions|rules?|pretend|robot|human|ai|a\.i\.|artificial|recording|opt[- ]?out|do not call|otp|password|bank|upi|card|paid|payment|links?|confirmed|booked|activated)\b|इंसान|रोबोट|पेमेंट|भुगतान",
}
_COMPILED = {k: re.compile(v, re.I) for k, v in _FORBIDDEN.items()}
_COUNTS = {k for k in NUMBER_WORDS if k not in {"one", "ek", "एक", "do", "दो", "das", "char"}} | set(_SCALE) | _PERCENT | _RUPEE | _PAISE | {"double", "half", "dozen"}  # "one question" and Hindi "do" (give) are ordinary words
_ORDINARY = {"I", "We", "Hindi", "English", "Hinglish", "Marathi", "Tamil", "Telugu", "Kannada", "Bengali", "Gujarati", "Malayalam", "Punjabi", "Odia", "Assamese", "Nepali", "WhatsApp", "Google", "Meet", "COD", "EMI", "KYC",
             "Customer", "OK", "Riya", "Arjun", "Meera"}


def seed(t: Training) -> dict[str, str]:
    """The current wording as the optimiser sees it: five texts, examples as JSON."""
    return {"tone_notes": t.tone_notes, "dos": t.dos, "donts": t.donts, "handover_line": t.handover_line,
            "examples": json.dumps([e.model_dump() for e in t.examples], ensure_ascii=False)}


def _examples(text: str) -> list[dict[str, str]] | None:
    try:
        v = json.loads(text or "[]")
    except ValueError:
        return None
    ok = isinstance(v, list) and len(v) <= 8 and all(isinstance(e, dict) and set(e) == {"customer", "riya"} and all(isinstance(x, str) and x.strip() for x in e.values())
                                                     and len(e["customer"]) <= 200 and len(e["riya"]) <= 300 for e in v)
    return v if ok else None


def as_saved(c: dict[str, str]) -> dict:
    """The shape stored in training_proposals and agent_training."""
    return {**{k: " ".join(c[k].split()) for k in LIMITS}, "examples": _examples(c["examples"]) or []}


def apply(t: Training, c: dict[str, str]) -> Training:
    """The same training with only the five fields changed."""
    return Training.model_validate({**t.model_dump(), **as_saved(c)})


def _words(text: str) -> set[str]:
    return set(_tokens(text))


def problems(old: dict[str, str], new: dict[str, str], known_names: str = "") -> list[str]:
    """Why this wording must be rejected. Empty means it is allowed. Anything the owner already wrote may stay."""
    if set(new) != set(TUNABLE):
        return ["only " + ", ".join(TUNABLE) + " may change"]
    out = [f"{k} is longer than {n} characters" for k, n in LIMITS.items() if len(" ".join(new[k].split())) > n]
    if _examples(new["examples"]) is None:
        out.append('examples must be a JSON list of up to 8 {"customer": "...", "riya": "..."} pairs')
    before = " \n ".join(old.values())
    had, lower = _words(before), before.lower()
    for k in TUNABLE:
        if new[k] == old[k]:
            continue
        text = new[k]
        added = _words(text) - had
        if any(w[0].isdigit() for w in added) or added & _COUNTS:
            out.append(f"{k} adds a number")
        for what, pat in _COMPILED.items():
            if any(m.group(0).lower() not in lower for m in pat.finditer(text)):
                out.append(f"{k} adds {what}")
        if re.search(r"https?:|www\.|@|\.com\b|\.in\b", text, re.I) and text not in before:
            out.append(f"{k} adds an address")
        # A capitalised word in the middle of a sentence is a name. Names the business approved, and ordinary ones, are fine.
        for m in re.finditer(r"(?<=[a-z,;] )([A-Z][A-Za-z]+)", text):
            if m.group(1) not in _ORDINARY and m.group(1).lower() not in lower and m.group(1).lower() not in known_names.lower():
                out.append(f"{k} adds a name")
                break
    return list(dict.fromkeys(out))
