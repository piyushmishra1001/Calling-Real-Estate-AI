"""Reads brochure text and returns facts, each with a word-for-word quote. The app re-checks every quote before anything is used."""
from __future__ import annotations

import json
import re

KEYS = ["developer", "projectType", "location", "configurations", "amenities", "connectivity", "siteVisitAddress",
        "pricing", "paymentPlans", "offers", "reraNumber", "possession", "loanAndLegal"]

PROMPT = """You read a real-estate project brochure and list facts for a phone assistant.

RULES
- Use ONLY what the text states. Never infer, round, convert or add anything.
- For every fact give "quote": an exact, word-for-word copy (max 200 characters) from the text that supports it.
- If the text does not say it, leave it out. Fewer correct facts are better than many.
- Keys allowed: {keys}.
  developer = builder name; projectType = e.g. apartments, villas, plots; location = area and city; configurations = home types and sizes;
  amenities = facilities; connectivity = nearby places and travel; siteVisitAddress = where visitors should come;
  pricing, paymentPlans, offers, reraNumber, possession (handover date), loanAndLegal = only if stated.
- Also write up to 8 "faqs": questions a buyer would ask that the text answers clearly, each with a short answer and a "quote".
- Reply with JSON only, no explanation, in this shape:
{{"facts":[{{"key":"location","value":"...","quote":"..."}}],"faqs":[{{"q":"...","a":"...","quote":"..."}}]}}

PROJECT NAME: {name}

BROCHURE TEXT:
{text}
"""


def parse_json(raw: str) -> dict:
    s = raw.strip()
    s = re.sub(r"^```(?:json)?\s*|\s*```$", "", s, flags=re.S).strip()
    start, end = s.find("{"), s.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("no JSON object in reply")
    data = json.loads(s[start:end + 1])
    facts = [f for f in data.get("facts", []) if isinstance(f, dict) and f.get("key") in KEYS]
    faqs = [q for q in data.get("faqs", []) if isinstance(q, dict) and q.get("q") and q.get("a")]
    return {"facts": facts, "faqs": faqs}


def _complete(settings, prompt: str, provider: str) -> str:
    if provider == "sarvam":
        from sarvamai import SarvamAI
        r = SarvamAI(api_subscription_key=settings.sarvam_api_key).chat.completions(
            model="sarvam-105b-conversations", messages=[{"role": "user", "content": prompt}])
        return r.choices[0].message.content or ""
    if provider == "google":
        from google import genai
        client = genai.Client(api_key=settings.llm_api_key)
        return client.models.generate_content(model=settings.llm_model, contents=prompt).text or ""
    if provider == "openai":
        from openai import OpenAI
        r = OpenAI(api_key=settings.llm_api_key).chat.completions.create(model=settings.llm_model, messages=[{"role": "user", "content": prompt}])
        return r.choices[0].message.content or ""
    import anthropic
    r = anthropic.Anthropic(api_key=settings.llm_api_key).messages.create(model=settings.llm_model, max_tokens=4000, messages=[{"role": "user", "content": prompt}])
    return r.content[0].text


def extract_facts(settings, text: str, project_name: str) -> dict:
    """Configured model first, Sarvam as backup (same idea as the calling pipeline)."""
    prompt = PROMPT.format(keys=", ".join(KEYS), name=project_name[:120], text=text[:60000])
    order = [settings.llm_provider]
    if settings.sarvam_api_key and "sarvam" not in order:
        order.append("sarvam")
    last: Exception | None = None
    for provider in order:
        try:
            return parse_json(_complete(settings, prompt, provider))
        except Exception as e:  # try the next model
            last = e
    raise RuntimeError(f"extraction failed: {type(last).__name__}")
