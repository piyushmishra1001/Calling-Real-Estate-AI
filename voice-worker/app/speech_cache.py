"""Ready-made audio for the lines Riya always says, so the call opens instantly and fixed lines are not paid for twice.

Two caches:
- Per call: the opening line (and the line after "yes") contain the customer's name, so they are synthesised once, while
  the phone is still ringing (POST /v1/calls starts the work). When the customer picks up, the audio is already here and
  plays at once: no Sarvam round-trip after "hello", and no stop-start while the first sentence is generated.
- Shared: fixed lines with no name in them (goodbyes, "sorry, I didn't catch that") are synthesised once per machine and
  reused on every call, so Sarvam bills those characters once instead of once per call.

Anything that is not ready in time, or fails, falls back to normal live text-to-speech. A cache miss never breaks a call.
"""
from __future__ import annotations

import asyncio
import base64
import io
import os
import time
import wave
from collections import OrderedDict
from dataclasses import dataclass

from loguru import logger

SARVAM_TTS_URL = "https://api.sarvam.ai/text-to-speech"
SHARED_MAX_ITEMS = 300
PER_CALL_TTL_SECONDS = 600


def tts_pace() -> float:
    """Speaking speed. 1.0 is Sarvam's normal speed; TTS_PACE overrides it (Sarvam accepts 0.5 to 2.0)."""
    try:
        return min(2.0, max(0.5, float(os.environ.get("TTS_PACE", "1.2"))))
    except ValueError:
        return 1.2


# Sarvam's Bulbul voices have no Assamese or Nepali setting (the call would fail). Assamese is written in the Bengali script and Nepali in
# Devanagari, so each is spoken by the voice for the script it is written in.
_SARVAM_SCRIPT_LANG = {"as-IN": "bn-IN", "ne-IN": "hi-IN"}


def sarvam_language(code: str) -> str:
    return _SARVAM_SCRIPT_LANG.get(code, code)


@dataclass(frozen=True)
class Voice:
    model: str
    speaker: str
    language: str       # "en-IN", "hi-IN", ...
    pace: float
    sample_rate: int    # the rate requested from Sarvam; the transport resamples if Sarvam returns another
    names: tuple = ()   # names to say in Devanagari (Navana only); part of the key so a line is never reused for another name

    def key(self, text: str) -> tuple:
        return (self.model, self.speaker, self.language, round(self.pace, 2), self.sample_rate, self.names, text)


@dataclass(frozen=True)
class Clip:
    pcm: bytes          # 16-bit mono PCM
    sample_rate: int
    text: str


def decode_wav(data: bytes, text: str) -> Clip | None:
    try:
        with wave.open(io.BytesIO(data), "rb") as w:
            if w.getnchannels() != 1 or w.getsampwidth() != 2:
                return None
            return Clip(pcm=w.readframes(w.getnframes()), sample_rate=w.getframerate(), text=text)
    except (wave.Error, EOFError):
        return None


_billed: dict[str, tuple[float, int]] = {}


def note_billed(call_id: str | None, chars: int) -> None:
    """Characters Sarvam billed for ready-made lines of this call. They bypass the live speech pipeline, so the usage meter never saw them."""
    if not call_id:
        return
    now = time.monotonic()
    for k in [k for k, (t, _) in _billed.items() if now - t > 3600]:
        _billed.pop(k, None)
    _billed[call_id] = (now, _billed.get(call_id, (now, 0))[1] + chars)


def pop_billed(call_id: str) -> int:
    return _billed.pop(call_id, (0.0, 0))[1]


async def synthesize(text: str, voice: Voice, api_key: str, *, timeout: float = 8.0, call_id: str | None = None) -> Clip | None:
    """One Sarvam REST call. Returns None on any failure; the caller then speaks the line live instead."""
    from .pronunciation import pronounce
    text = pronounce(text, voice.language)  # how the brand is said, in the voice's language
    if voice.model == "navana":
        return await _synthesize_navana(text, voice, call_id=call_id) if text.strip() else None
    if voice.model == "plivo":
        return await _synthesize_plivo(text, voice, call_id=call_id) if text.strip() else None
    if not text.strip() or not api_key:
        return None
    import httpx

    payload = {"text": text, "target_language_code": sarvam_language(voice.language), "speaker": voice.speaker, "model": voice.model,
               "pace": voice.pace, "speech_sample_rate": voice.sample_rate}
    started = time.monotonic()
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            r = await client.post(SARVAM_TTS_URL, headers={"api-subscription-key": api_key}, json=payload)
        if r.status_code != 200:
            logger.warning("Pre-synthesis refused by Sarvam: HTTP {} {}", r.status_code, r.text[:200])
            return None
        note_billed(call_id, len(text))  # Sarvam bills the request, played or not
        clip = decode_wav(base64.b64decode(r.json()["audios"][0]), text)
        if clip:
            logger.info("Pre-synthesised {} chars in {:.2f}s", len(text), time.monotonic() - started)
        return clip
    except Exception as e:  # never the key, only the failure type
        logger.warning("Pre-synthesis failed: {}: {}", type(e).__name__, str(e)[:200])
        return None


class SharedCache:
    """Fixed lines, reused across calls on this machine. Each distinct line is billed by Sarvam once."""

    def __init__(self, max_items: int = SHARED_MAX_ITEMS):
        self._items: OrderedDict[tuple, Clip] = OrderedDict()
        self._pending: dict[tuple, asyncio.Task] = {}
        self._max = max_items

    def get(self, text: str, voice: Voice) -> Clip | None:
        k = voice.key(text)
        clip = self._items.get(k)
        if clip:
            self._items.move_to_end(k)
        return clip

    def put(self, clip: Clip, voice: Voice) -> None:
        self._items[voice.key(clip.text)] = clip
        self._items.move_to_end(voice.key(clip.text))
        while len(self._items) > self._max:
            self._items.popitem(last=False)

    def warm(self, text: str, voice: Voice, api_key: str, call_id: str | None = None) -> None:
        """Start synthesising in the background if not cached yet. This call's first use still goes live."""
        k = voice.key(text)
        if k in self._items or k in self._pending or not text.strip():
            return

        async def run():
            try:
                clip = await synthesize(text, voice, api_key, call_id=call_id)
                if clip:
                    self.put(clip, voice)
            finally:
                self._pending.pop(k, None)

        try:
            self._pending[k] = asyncio.get_running_loop().create_task(run())
        except RuntimeError:
            pass  # no event loop (unit tests): nothing to warm

    def __len__(self) -> int:
        return len(self._items)


class PerCallCache:
    """Lines prepared for one call while it rings. Keyed by call id; old entries expire."""

    def __init__(self, ttl: float = PER_CALL_TTL_SECONDS):
        self._ttl = ttl
        self._items: dict[str, tuple[float, dict[str, asyncio.Task]]] = {}

    def prepare(self, call_id: str, lines: dict[str, str], voice: Voice, api_key: str) -> None:
        now = time.monotonic()
        self._items = {k: v for k, v in self._items.items() if v[0] > now}
        loop = asyncio.get_running_loop()
        self._items[call_id] = (now + self._ttl, {name: loop.create_task(synthesize(text, voice, api_key, call_id=call_id))
                                                  for name, text in lines.items() if text.strip()})

    def add(self, call_id: str, name: str, text: str, voice: Voice, api_key: str) -> None:
        """Start one more line for a call already registered (made once the phone is answered, so unanswered calls never pay for it)."""
        entry = self._items.get(call_id)
        if not text.strip() or (entry and name in entry[1]):
            return
        task = asyncio.get_running_loop().create_task(synthesize(text, voice, api_key, call_id=call_id))
        if entry:
            entry[1][name] = task
        else:
            self._items[call_id] = (time.monotonic() + self._ttl, {name: task})

    async def take(self, call_id: str, name: str, text: str, wait: float = 0.0) -> Clip | None:
        """The prepared clip, if it finished and is for exactly this text. Waits up to `wait` seconds if still running."""
        entry = self._items.get(call_id)
        if not entry or name not in entry[1]:
            return None
        task = entry[1][name]
        if not task.done():
            if wait <= 0:
                return None
            try:
                await asyncio.wait_for(asyncio.shield(task), timeout=wait)
            except (asyncio.TimeoutError, Exception):
                return None
        try:
            clip = task.result()
        except Exception:
            return None
        return clip if clip and clip.text == text else None

    def drop(self, call_id: str) -> None:
        entry = self._items.pop(call_id, None)
        if entry:
            for t in entry[1].values():
                if not t.done():
                    t.cancel()


shared = SharedCache()
per_call = PerCallCache()


async def _synthesize_plivo(text: str, voice: Voice, *, call_id: str | None = None) -> Clip | None:
    """Pre-made line from Plivo Koyal (24 kHz PCM). Returns None on any failure; the caller then speaks the line live."""
    from . import plivo_tts

    started = time.monotonic()
    try:
        pcm = await plivo_tts.synthesize_pcm(text, persona_key=voice.speaker, language=voice.language, speed=plivo_tts.speed_override(), rate=voice.sample_rate)
    except Exception as e:  # never the token, only the failure type
        logger.warning("Plivo pre-synthesis failed: {}: {}", type(e).__name__, str(e)[:200])
        return None
    if not pcm:
        return None
    note_billed(call_id, len(text))  # Plivo bills the characters sent
    logger.info("Pre-synthesised {} chars with Plivo Koyal in {:.2f}s", len(text), time.monotonic() - started)
    return Clip(pcm=pcm, sample_rate=voice.sample_rate, text=text)


async def _synthesize_navana(text: str, voice: Voice, *, call_id: str | None = None) -> Clip | None:
    """Pre-made line from Navana (24 kHz PCM). Returns None on any failure; the caller then speaks the line live."""
    from . import navana_tts

    started = time.monotonic()
    try:
        if voice.names:
            from . import spoken_names
            text_spoken = await spoken_names.localise(text, voice.names, os.environ.get("SARVAM_API_KEY", ""))
        else:
            text_spoken = text
        pcm = await navana_tts.synthesize_pcm(text_spoken, voice=voice.speaker, language=voice.language, api_key=os.environ["NAVANA_API_KEY"],
                                              speed=navana_tts.speed_override(), rate=voice.sample_rate)
    except Exception as e:  # never the key, only the failure type
        logger.warning("Navana pre-synthesis failed: {}: {}", type(e).__name__, str(e)[:200])
        return None
    if not pcm:
        return None
    note_billed(call_id, len(text))  # Navana bills the characters sent, played or not
    logger.info("Pre-synthesised {} chars with Navana in {:.2f}s", len(text), time.monotonic() - started)
    return Clip(pcm=pcm, sample_rate=voice.sample_rate, text=text)
