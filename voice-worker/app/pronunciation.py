"""Spoken form of words the voices get wrong. Applied to every line just before it is sent to any text-to-speech engine
(live replies, stored clips, demo lines), so the brand is said the same way everywhere. Written text and the transcript are never changed."""
import re

# Indic voices read Latin "CallWale" as "call velle". Spell it the way it is said, in the script of the voice's language.
_BRAND = {
    "en": "Call Waalay",
    "hi": "कॉल वाले", "mr": "कॉल वाले",
    "gu": "કૉલ વાલે", "bn": "কল ওয়ালে", "kn": "ಕಾಲ್ ವಾಲೆ",
}
_AI = {"en": "A I", "hi": "ए आई", "mr": "ए आई", "gu": "એ આઈ", "bn": "এ আই", "kn": "ಎ ಐ"}
_DOT_COM = {"en": "dot com", "hi": "डॉट कॉम", "mr": "डॉट कॉम", "gu": "ડૉટ કૉમ", "bn": "ডট কম", "kn": "ಡಾಟ್ ಕಾಮ್"}

_DOMAIN = re.compile(r"\b(?:www\.)?call[\s-]?wale\.com\b", re.I)
_BRAND_AI = re.compile(r"\bcall[\s-]?wale\s+(?:AI|A\.I\.)(?![A-Za-z])", re.I)
_BRAND_RE = re.compile(r"\bcall[\s-]?wale\b", re.I)


def _short(language: str | None) -> str:
    code = (language or "en").replace("_", "-").split("-")[0].lower()
    return code if code in _BRAND else ("hi" if code in ("ta", "te", "ml", "pa", "od") else "en")


def pronounce(text: str, language: str | None = None) -> str:
    """Return `text` with the brand respelled for the voice's language. Text without the brand comes back unchanged."""
    if not text or "wale" not in text.lower():
        return text
    k = _short(language)
    text = _DOMAIN.sub(f"{_BRAND[k]} {_DOT_COM[k]}", text)
    text = _BRAND_AI.sub(f"{_BRAND[k]} {_AI[k]}", text)
    return _BRAND_RE.sub(_BRAND[k], text)
