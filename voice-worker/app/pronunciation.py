"""Spoken form of words the voices get wrong. Applied to every line just before it is sent to any text-to-speech engine
(live replies, stored clips, demo lines), so the brand is said the same way everywhere. Written text and the transcript are never changed."""
import re

# Indic voices read Latin "CallWale" as "call velle". Spell it the way it is said, in the script of the voice's language.
_BRAND = {
    "en": "Call Waalay",
    "hi": "कॉल वाले", "mr": "कॉल वाले",
    "gu": "કૉલ વાલે", "bn": "কল ওয়ালে", "kn": "ಕಾಲ್ ವಾಲೆ",
    "ta": "கால் வாலே", "te": "కాల్ వాలే", "ml": "കോൾ വാലേ", "pa": "ਕਾਲ ਵਾਲੇ", "od": "କଲ୍ ୱାଲେ", "as": "কল ৱালে", "ne": "कल वाले",
}
_AI = {"en": "A I", "hi": "ए आई", "mr": "ए आई", "gu": "એ આઈ", "bn": "এ আই", "kn": "ಎ ಐ", "ta": "ஏ ஐ", "te": "ఏ ఐ", "ml": "എ ഐ", "pa": "ਏ ਆਈ", "od": "ଏ ଆଇ", "as": "এ আই", "ne": "ए आई"}
_DOT_COM = {"en": "dot com", "hi": "डॉट कॉम", "mr": "डॉट कॉम", "gu": "ડૉટ કૉમ", "bn": "ডট কম", "kn": "ಡಾಟ್ ಕಾಮ್", "ta": "டாட் காம்", "te": "డాట్ కామ్", "ml": "ഡോട്ട് കോം", "pa": "ਡਾਟ ਕਾਮ", "od": "ଡଟ୍ କମ୍", "as": "ডট কম", "ne": "डट कम"}

_DOMAIN = re.compile(r"\b(?:www\.)?call[\s-]?wale\.com\b", re.I)
_BRAND_AI = re.compile(r"\bcall[\s-]?wale\s+(?:AI|A\.I\.)(?![A-Za-z])", re.I)
_BRAND_RE = re.compile(r"\bcall[\s-]?wale\b", re.I)


def _short(language: str | None) -> str:
    code = (language or "en").replace("_", "-").split("-")[0].lower()
    code = "od" if code == "or" else code
    return code if code in _BRAND else "en"


# The voices read a digit inside Hindi or Marathi in English ("3 बजे" is said "three baje"), so clock times are written in words first.
_HOURS = {
    "hi": ["", "एक", "दो", "तीन", "चार", "पाँच", "छह", "सात", "आठ", "नौ", "दस", "ग्यारह", "बारह"],
    "mr": ["", "एक", "दोन", "तीन", "चार", "पाच", "सहा", "सात", "आठ", "नऊ", "दहा", "अकरा", "बारा"],
    "roman": ["", "ek", "do", "teen", "chaar", "paanch", "chhe", "saat", "aath", "nau", "das", "gyaarah", "baarah"],
}
_MINUTES = {
    "hi": {5: "पाँच", 10: "दस", 20: "बीस", 25: "पच्चीस", 35: "पैंतीस", 40: "चालीस", 50: "पचास", 55: "पचपन"},
    "mr": {5: "पाच", 10: "दहा", 20: "वीस", 25: "पंचवीस", 35: "पस्तीस", 40: "चाळीस", 50: "पन्नास", 55: "पंचावन्न"},
}
_DAY_PART = {"hi": ("सुबह", "दोपहर", "शाम", "रात"), "mr": ("सकाळी", "दुपारी", "संध्याकाळी", "रात्री")}
_DEVANAGARI = re.compile(r"[\u0900-\u097F]")
_CLOCK = r"(?<![\d:.,])(\d{1,2})(?:[:.](\d{2}))?"
_JOIN = r"(\s*(?:से|या|और|ते|किंवा|आणि|-|–)\s*)"
_BAJE = re.compile(rf"(?:{_CLOCK}{_JOIN})?{_CLOCK}\s*(बजे|वाजता|वाजताची|वाजताचा|वाजताचे)(?![\u0900-\u097F])")
_BAJE_ROMAN = re.compile(r"(?<![\d:.,])(\d{1,2})(\s*(?:se|ya|aur|-)\s*)?(?=\s*(?:\d{1,2}\s*)?baje\b)", re.I)
_AMPM = re.compile(rf"(?:(सुबह|दोपहर|शाम|रात|सकाळी|दुपारी|संध्याकाळी|रात्री)\s+)?{_CLOCK}\s*([AP])\.?\s?M\b\.?(\s+(?:पर|को|ला)(?![\u0900-\u097F]))?(?:\s*(ची|चा|चे|च्या)(?![\u0900-\u097F]))?", re.I)


def _clock(hour: str, minute: str | None, k: str) -> str | None:
    """"3", "30" -> "साढ़े तीन बजे". None when it is not a clock time or the minutes have no word here."""
    h, m = int(hour), int(minute or 0)
    if h > 23 or m > 59 or (h == 0 and m == 0 and minute is None):
        return None
    h = h % 12 or 12
    w, after = _HOURS[k], _HOURS[k][h % 12 + 1]
    end = "बजे" if k == "hi" else "वाजता"
    if m == 0:
        return f"{w[h]} {end}"
    if m == 30:
        half = {1: "डेढ़", 2: "ढाई"} if k == "hi" else {1: "दीड", 2: "अडीच"}
        return f"{half.get(h) or ('साढ़े ' if k == 'hi' else 'साडे') + w[h]} {end}"
    if m == 15:
        return f"{'सवा' if k == 'hi' else 'सव्वा'} {w[h]} {end}"
    if m == 45:
        return f"{'पौने' if k == 'hi' else 'पावणे'} {after} {end}"
    if m not in _MINUTES[k]:
        return None
    return f"{w[h]} बजकर {_MINUTES[k][m]} मिनट" if k == "hi" else f"{w[h]} वाजून {_MINUTES[k][m]} मिनिटांनी"


_WORD_TO_HOUR = {w: h for k in ("hi", "mr") for h, w in enumerate(_HOURS[k]) if h} | {"पांच": 5, "छः": 6, "छे": 6}
_PART_WORDS = "|".join(p for parts in _DAY_PART.values() for p in parts)
_NATIVE_TIME = re.compile(rf"(?:({_PART_WORDS})\s+)?(साढ़े\s+|साडे\s*|सवा\s+|सव्वा\s+|पौने\s+|पावणे\s+)?(डेढ़|ढाई|दीड|अडीच|{'|'.join(sorted(_WORD_TO_HOUR, key=len, reverse=True))}|\d{{1,2}})\s*(?:बजे|वाजता)(?![\u0900-\u097F])")


def _english_times(text: str) -> str:
    """An English sentence with a Hindi time dropped in ("today at शाम पाँच बजे") is said in English: "today at 5 PM"."""
    if not re.search(r"बजे|वाजता", text) or _DEVANAGARI.search(_NATIVE_TIME.sub("", text)) or len(re.findall(r"[A-Za-z]+", text)) < 2:
        return text  # a real Hindi or Marathi sentence, or a mix the voice should read as written

    def one(m: re.Match) -> str:
        half = {"डेढ़": 1, "दीड": 1, "ढाई": 2, "अडीच": 2}
        w, mod = m[3], (m[2] or "").strip()
        h, mins = (half[w], 30) if w in half else (int(w) if w.isdigit() else _WORD_TO_HOUR[w], 0)
        if not 1 <= h <= 12:
            return m[0]
        if mod in ("साढ़े", "साडे"):
            mins = 30
        elif mod in ("सवा", "सव्वा"):
            mins = 15
        elif mod:
            h, mins = (h - 1 or 12), 45
        part = next((i for parts in _DAY_PART.values() for i, p in enumerate(parts) if p == m[1]), None)
        pm = (h == 12 or h < 8) if part is None else (h != 12 and h >= 7) if part == 3 else part != 0
        return f"{h}{f':{mins}' if mins else ''} {'PM' if pm else 'AM'}"
    return _NATIVE_TIME.sub(one, text)


def say_times(text: str, language: str | None = None) -> str:
    """"आज 3 बजे या 5 बजे" -> "आज तीन बजे या पाँच बजे"; "कल 11 AM" -> "कल सुबह ग्यारह बजे". English sentences keep "3 PM"."""
    text = _english_times(text)
    if not any(c.isdigit() for c in text):
        return text
    text = _BAJE_ROMAN.sub(lambda m: (_HOURS["roman"][int(m[1]) % 12 or 12] + (m[2] or "")) if int(m[1]) <= 23 else m[0], text)
    if not _DEVANAGARI.search(text):
        return text
    voice = "mr" if _short(language) == "mr" else "hi"

    def baje(m: re.Match) -> str:
        k = "hi" if m[6] == "बजे" else "mr"
        last = _clock(m[4], m[5], k)
        if last is None:
            return m[0]
        last += m[6].removeprefix("वाजता") if k == "mr" else ""
        if m[1] is None:
            return last
        first = _clock(m[1], m[2], k)
        if first is None:
            return m[0]
        joiner = f" {'से' if k == 'hi' else 'ते'} " if m[3].strip() in ("-", "–") else m[3]
        return first.rsplit(" ", 1)[0] + joiner + last if m[2] is None else first + joiner + last

    def ampm(m: re.Match) -> str:
        said = _clock(m[2], m[3], voice)
        if said is None or not 1 <= int(m[2]) <= 12:
            return m[0]
        h = int(m[2]) % 12 + (12 if m[4].upper() == "P" else 0)
        part = m[1] or _DAY_PART[voice][0 if 4 <= h < 12 else 1 if 12 <= h < 16 else 2 if 16 <= h < 20 else 3]
        return f"{part} {said}{m[6] or ''}"  # "11 AM पर" and "4 PM ला" lose the extra word: "सुबह ग्यारह बजे" already says it

    return _AMPM.sub(ampm, _BAJE.sub(baje, text))


def pronounce(text: str, language: str | None = None) -> str:
    """Return `text` the way it should be said: clock times in Hindi or Marathi words, and the brand respelled for the voice's language."""
    if not text:
        return text
    text = say_times(text, language)
    if "wale" not in text.lower():
        return text
    k = _short(language)
    text = _DOMAIN.sub(f"{_BRAND[k]} {_DOT_COM[k]}", text)
    text = _BRAND_AI.sub(f"{_BRAND[k]} {_AI[k]}", text)
    return _BRAND_RE.sub(_BRAND[k], text)
