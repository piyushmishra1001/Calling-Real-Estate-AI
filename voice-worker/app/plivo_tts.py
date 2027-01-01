"""Plivo Koyal text-to-speech over Plivo's HTTP "stream speech" API.

POST https://api.plivo.com/v1/Account/{auth_id}/TTS (basic auth, the same Auth ID and token as the carrier) answers with raw audio as it
is generated. Billed by characters sent (Plivo lists Rs 0.65 per 1,000). Each Plivo voice speaks ONE language, so the voice is chosen per
language from Plivo's voice list: Hindi voices for Hindi, Kannada voices for Kannada, an Indian English voice for English.
Off unless TTS_PROVIDER=plivo and PLIVO_AUTH_ID + PLIVO_AUTH_TOKEN are set; Sarvam stays the default.

UNVERIFIED against a live Plivo account: request fields follow Pipecat 1.19's PlivoHttpTTSService and Plivo's docs; the voice-list reply is
parsed defensively. Confirm with the first real call.
"""
from __future__ import annotations

import asyncio
import os
import time
from collections.abc import AsyncGenerator
from dataclasses import dataclass, field
from typing import Any

import httpx
from loguru import logger
from pipecat.frames.frames import ErrorFrame, Frame, TTSAudioRawFrame
from pipecat.services.settings import TTSSettings
from pipecat.services.tts_service import TTSService
from pipecat.utils.types import NOT_GIVEN, NotGiven, assert_given

PLIVO_API = "https://api.plivo.com"
PLIVO_MODEL = "plivo"            # the name used inside our own Voice/cache keys
KOYAL_MODEL_ID = "koyal-v1"
SAMPLE_RATE = 24000
# Languages we let Koyal speak, by our short code. English is spoken with an Indian-English voice and en-IN number reading.
# Only Hindi and English are confirmed to have voices on our Plivo account: on a live call, Gujarati and Assamese failed with
# "Plivo has no female ... voice for this account" and the call dropped after a few seconds. Every other language goes to the next
# engine (Navana, then Sarvam Bulbul), which speaks all of them. Once a language is verified on the account, add it with
# PLIVO_TTS_LANGS=hi,en,mr (comma separated short codes) without a code change.
_DEFAULT_LANGS = "hi,en"
SUPPORTED = {c.strip() for c in os.environ.get("PLIVO_TTS_LANGS", _DEFAULT_LANGS).split(",") if c.strip()}
# Preferred voices by name, per persona and language; anything else falls back to the first voice of the right gender.
PREFERRED = {
    ("riya", "hi"): "Ritika", ("meera", "hi"): "Meera", ("arjun", "hi"): "Aman",
    ("riya", "en"): "Nisha", ("meera", "en"): "Prerna", ("arjun", "en"): "Aarav",
}
FEMALE = {"riya", "meera"}


def provider() -> str:
    return os.environ.get("TTS_PROVIDER", "sarvam").strip().lower()


def credentials() -> tuple[str, str]:
    return os.environ.get("PLIVO_AUTH_ID", "").strip(), os.environ.get("PLIVO_AUTH_TOKEN", "").strip()


def plivo_enabled() -> bool:
    return provider() == "plivo" and all(credentials())


def speed_override() -> float | None:
    raw = os.environ.get("PLIVO_TTS_PACE", "").strip() or "1.15"  # Plivo's own default is slower than the Sarvam voices; match the brisk pace of the other engines
    try:
        return min(1.2, max(0.7, float(raw)))
    except ValueError:
        return None


def lang_code(language) -> str:
    """"hi-IN", "kn", "en-IN", Language.KN_IN ... to our short code; Hindi when unknown."""
    code = str(getattr(language, "value", language) or "hi").lower().split("-")[0]
    code = "or" if code == "od" else code
    return code if code in SUPPORTED else "hi"


# Plivo's code for a newer language is not documented where we can read it: try the likely spellings, remember the one that works.
_CANDIDATES = {"or": ["or", "od", "or-IN"], "as": ["as", "as-IN"], "ne": ["ne", "ne-IN"], "pa": ["pa", "pa-IN"]}
_working: dict[str, str] = {}


def api_language(short: str) -> str:
    return _working.get(short) or _api_language(short)


def _api_language(short: str) -> str:
    """Plivo has no plain "en": English must name a region, which sets how numbers and dates are read (en-IN: lakh and crore)."""
    return "en-IN" if short == "en" else short


def _transport() -> httpx.AsyncHTTPTransport:
    """IPv4 only: a cold worker's first connect to api.plivo.com took ~15 s (ConnectTimeout) when it tried IPv6 first."""
    return httpx.AsyncHTTPTransport(local_address="0.0.0.0", retries=2)


async def prewarm() -> None:
    """Open (and drop) one connection to Plivo as the worker starts, so DNS and TLS are warm before the first call needs them."""
    began = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=20, transport=_transport()) as c:
            await c.get(PLIVO_API)
        logger.info("Plivo prewarm connected in {:.2f}s", time.monotonic() - began)
    except Exception as e:
        logger.warning("Plivo prewarm failed after {:.2f}s: {}", time.monotonic() - began, type(e).__name__)


_logged: set[tuple[str, str]] = set()
_voices: dict[tuple[str, str], list[dict[str, Any]]] = {}  # (language, gender) -> voices from Plivo's list, cached for the process


def _voice_items(payload: Any) -> list[dict[str, Any]]:
    """The voice list as dicts, whatever envelope Plivo wraps it in."""
    if isinstance(payload, list):
        return [v for v in payload if isinstance(v, dict)]
    if isinstance(payload, dict):
        for key in ("voices", "objects", "data", "results"):
            if isinstance(payload.get(key), list):
                return [v for v in payload[key] if isinstance(v, dict)]
        for value in payload.values():
            if isinstance(value, list) and value and isinstance(value[0], dict):
                return value
    return []


async def list_voices(short: str, gender: str) -> list[dict[str, Any]]:
    key = (short, gender)
    if key in _voices:
        return _voices[key]
    auth_id, token = credentials()
    items: list[dict[str, Any]] = []
    began = time.monotonic()
    async with httpx.AsyncClient(timeout=10, transport=_transport()) as c:
        for code in _CANDIDATES.get(short, [_api_language(short)]):
            r = await c.get(f"{PLIVO_API}/v1/Account/{auth_id}/TTS/Voices/", params={"language": code, "gender": gender}, auth=(auth_id, token))
            if r.status_code >= 500:
                r.raise_for_status()
            items = _voice_items(r.json()) if r.status_code < 300 else []
            if items:
                _working[short] = code
                break
    if items:
        _voices[key] = items
    logger.info("Plivo voice list {} {}: {} voices in {:.2f}s: {}", short, gender, len(items), time.monotonic() - began,
                ", ".join(f"{v.get('name')}={v.get('voice_id') or v.get('id')}" for v in items[:12]))
    return items


async def voice_for(persona_key: str, short: str) -> str:
    """Voice id for this persona in this language. NAME overrides: PLIVO_VOICE_<PERSONA>_<LANG> holds a voice id directly."""
    forced = os.environ.get(f"PLIVO_VOICE_{persona_key.upper()}_{short.upper()}", "").strip()
    if forced:
        return forced
    gender = "female" if persona_key in FEMALE else "male"
    items = await list_voices(short, gender)
    if not items:
        raise RuntimeError(f"Plivo has no {gender} {api_language(short)} voice for this account")
    want = PREFERRED.get((persona_key, short), "").lower()
    pick = next((v for v in items if str(v.get("name", "")).lower() == want), items[0])
    voice_id = str(pick.get("voice_id") or pick.get("id") or "")
    if not voice_id:
        raise RuntimeError("Plivo's voice list had no voice_id")
    if (persona_key, short) not in _logged:
        _logged.add((persona_key, short))
        logger.info("Plivo voice for {}/{}: {} ({}). Set PLIVO_VOICE_{}_{} to this id to skip the voice list on every cold start.", persona_key, short, pick.get("name"), voice_id, persona_key.upper(), short.upper())
    return voice_id


async def stream_pcm(text: str, *, voice_id: str, short: str, speed: float | None = None, rate: int = SAMPLE_RATE) -> AsyncGenerator[bytes, None]:
    """Raw 16-bit mono PCM chunks for one line, aligned to whole samples."""
    auth_id, token = credentials()
    body: dict[str, Any] = {
        "text": text, "model_id": KOYAL_MODEL_ID, "voice_id": voice_id, "language": api_language(short),
        "output_format": {"container": "raw", "encoding": "pcm_s16le", "sample_rate": rate},
    }
    if speed:
        body["pace"] = speed
    began = time.monotonic()
    first_at = None
    total = 0
    carry = b""
    async with httpx.AsyncClient(timeout=httpx.Timeout(15, read=20), transport=_transport()) as c:
        async with c.stream("POST", f"{PLIVO_API}/v1/Account/{auth_id}/TTS", json=body, auth=(auth_id, token)) as r:
            if r.status_code != 200:
                detail = (await r.aread()).decode(errors="replace")[:160]
                raise RuntimeError(f"Plivo TTS refused the line (HTTP {r.status_code}): {detail}")
            async for chunk in r.aiter_bytes(4096):
                if first_at is None:
                    first_at = time.monotonic()
                data = carry + chunk
                cut = len(data) - (len(data) % 2)
                carry = data[cut:]
                if cut:
                    total += cut
                    yield data[:cut]
    logger.info("Plivo line {} chars: first audio {:.2f}s, finished {:.2f}s, audio {:.2f}s",
                len(text), (first_at - began) if first_at else -1.0, time.monotonic() - began, total / 2 / rate)


async def synthesize_pcm(text: str, *, persona_key: str, language, speed: float | None = None, rate: int = SAMPLE_RATE) -> bytes:
    short = lang_code(language)
    voice_id = await voice_for(persona_key, short)
    out = bytearray()
    async for chunk in stream_pcm(text, voice_id=voice_id, short=short, speed=speed, rate=rate):
        out += chunk
    return bytes(out)


@dataclass
class PlivoTTSSettings(TTSSettings):
    speed: float | None | NotGiven = field(default_factory=lambda: NOT_GIVEN)


class PlivoTTSService(TTSService):
    """Voice = the persona key ("riya", "arjun", "meera"); the real Plivo voice is picked per language on every line."""
    Settings = PlivoTTSSettings
    _settings: Settings

    def __init__(self, *, settings: Settings | None = None, sample_rate: int | None = SAMPLE_RATE, **kwargs):
        default = self.Settings(model=KOYAL_MODEL_ID, voice="riya", language="hi", speed=None)
        if settings is not None:
            default.apply_update(settings)
        super().__init__(sample_rate=sample_rate, push_start_frame=True, push_stop_frames=True, settings=default, **kwargs)

    def can_generate_metrics(self) -> bool:
        return True

    def language_to_service_language(self, language) -> str | None:
        return str(getattr(language, "value", language))

    async def run_tts(self, text: str, context_id: str) -> AsyncGenerator[Frame, None]:
        persona = assert_given(self._settings.voice) or "riya"
        short = lang_code(assert_given(self._settings.language) or "hi")
        speed = assert_given(self._settings.speed)
        from .pronunciation import pronounce
        text = pronounce(text, short)
        try:
            await self.start_tts_usage_metrics(text)  # billed on characters sent
            voice_id = await voice_for(persona, short)
            first = True
            async for chunk in stream_pcm(text, voice_id=voice_id, short=short, speed=speed, rate=self.sample_rate):
                if first:
                    await self.stop_ttfb_metrics()
                    first = False
                yield TTSAudioRawFrame(chunk, self.sample_rate, 1, context_id=context_id)
        except Exception as e:  # the token is never in the message
            logger.warning("Plivo TTS failed: {}: {}", type(e).__name__, str(e)[:200])
            yield ErrorFrame(error=f"TTS Error: Plivo {type(e).__name__}: {str(e)[:150]}")


async def discover_all() -> None:
    """One-off helper (PLIVO_VOICE_DISCOVER=1): fetch every language x gender list at once and log it, so each voice id can be pinned in env."""
    if not plivo_enabled():
        return
    async def one(short: str, gender: str) -> None:
        try:
            await list_voices(short, gender)
        except Exception as e:
            logger.warning("Plivo voice list {} {} failed: {}: {}", short, gender, type(e).__name__, str(e)[:120])
    await asyncio.gather(*(one(short, g) for short in sorted(SUPPORTED) for g in ("female", "male")))
    logger.info("Plivo voice discovery finished")
