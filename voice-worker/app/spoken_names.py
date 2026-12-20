"""Names are spoken better from Devanagari: "Piyush" in Latin letters is read the English way, "पीयूष" the way it is said.
The Devanagari form is made once per name by Sarvam's transliteration and remembered. Any failure leaves the name as written."""
from __future__ import annotations

import os
import re

import httpx
from loguru import logger

SARVAM_TRANSLITERATE_URL = "https://api.sarvam.ai/transliterate"
_DEVANAGARI = re.compile(r"[\u0900-\u097f]")
_cache: dict[str, str | None] = {}


def enabled() -> bool:
    # Off by default: Navana refuses Devanagari text on an English connection ("lang_corrected") and the call died.
    return os.environ.get("HINDI_SPOKEN_NAMES", "0") == "1"


def first_name(full: str | None) -> str:
    parts = (full or "").strip().split()
    name = parts[0] if parts else ""
    return name if re.fullmatch(r"[A-Za-z][A-Za-z.'-]{1,30}", name) else ""


async def devanagari(name: str, api_key: str) -> str | None:
    key = name.strip().lower()
    if not key or not api_key:
        return None
    if key in _cache:
        return _cache[key]
    result: str | None = None
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            r = await client.post(SARVAM_TRANSLITERATE_URL, headers={"api-subscription-key": api_key},
                                  json={"input": name.strip(), "source_language_code": "en-IN", "target_language_code": "hi-IN"})
        if r.status_code == 200:
            out = str(r.json().get("transliterated_text", "")).strip()
            if out and _DEVANAGARI.search(out) and len(out) <= 40:
                result = out
                logger.info("Spoken name for {!r} made in Devanagari ({} letters)", name, len(out))
        else:
            logger.warning("Name transliteration refused: HTTP {} {}", r.status_code, r.text[:160])
    except Exception as e:
        logger.warning("Name transliteration failed: {}: {}", type(e).__name__, str(e)[:160])
    _cache[key] = result
    return result


async def localise(text: str, names: tuple[str, ...], api_key: str) -> str:
    """The text with each known name swapped for its Devanagari spelling, for the voice only."""
    for name in names:
        if not name or not re.search(rf"\b{re.escape(name)}\b", text, re.I):
            continue
        spoken = await devanagari(name, api_key)
        if spoken:
            text = re.sub(rf"\b{re.escape(name)}\b", spoken, text, flags=re.I)
    return text
