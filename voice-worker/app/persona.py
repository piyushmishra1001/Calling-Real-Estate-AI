"""Who is speaking: a name, a Sarvam voice and a grammatical gender. Arjun and Meera are persona names, not Sarvam voice names."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Persona:
    key: str
    name: str
    voice: str      # a speaker from Sarvam's catalogue
    gender: str     # "female" | "male": Hindi verbs and adjectives change with it
    hindi_name: str = ""


PERSONAS: dict[str, Persona] = {
    "riya": Persona("riya", "Riya", "ritu", "female", "रिया"),
    "arjun": Persona("arjun", "Arjun", "rahul", "male", "अर्जुन"),
    "meera": Persona("meera", "Meera", "priya", "female", "मीरा"),
}


def get_persona(key: str | None) -> Persona:
    return PERSONAS.get((key or "riya").lower(), PERSONAS["riya"])


# Riya's name as written in the newer languages, and the matching names of Arjun and Meera.
_NAMES = {"ta": ("ரியா", "அர்ஜுன்", "மீரா"), "te": ("రియా", "అర్జున్", "మీరా"), "ml": ("റിയ", "അർജുൻ", "മീര"),
          "pa": ("ਰੀਆ", "ਅਰਜੁਨ", "ਮੀਰਾ"), "od": ("ରିୟା", "ଅର୍ଜୁନ", "ମୀରା"), "as": ("ৰিয়া", "অৰ্জুন", "মীৰা")}
_PA_MALE = (("ਰਹੀ", "ਰਿਹਾ"), ("ਕਰਾਂਗੀ", "ਕਰਾਂਗਾ"), ("ਦੇਵਾਂਗੀ", "ਦੇਵਾਂਗਾ"))


def personalise(text: str, persona: Persona) -> str:
    """The fixed lines and prompt are written for Riya; swap the name for the chosen persona."""
    if persona.key == "riya":
        return text
    text = text.replace("Riya", persona.name).replace("रिया", persona.hindi_name)
    idx = 2 if persona.key == "meera" else 1
    for riya, *others in _NAMES.values():
        text = text.replace(riya, others[idx - 1])
    if persona.gender == "male":
        for fem, masc in _PA_MALE:
            text = text.replace(fem, masc)
    if persona.gender == "male":  # the fixed Hindi lines are written in the feminine
        for fem, masc in (("रही हूँ", "रहा हूँ"), ("रही हूं", "रहा हूं"), ("करती", "करता"), ("सकती", "सकता"), ("चाहती", "चाहता")):
            text = text.replace(fem, masc)
    return text


def gender_rule(persona: Persona) -> str:
    if persona.gender == "male":
        return f"You are {persona.name}, a man. In Hindi always use masculine forms about yourself (karta hoon, kar sakta hoon, raha hoon), never feminine ones."
    return f"You are {persona.name}, a woman. In Hindi always use feminine forms about yourself (karti hoon, kar sakti hoon, rahi hoon)."
