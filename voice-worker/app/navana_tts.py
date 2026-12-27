"""Navana (Bodhi) text-to-speech over its streaming WebSocket, wss://tts.navana.ai/v1.

Billed by characters sent. One connection per line: the language and voice are fixed when it opens, and Riya may switch
language between lines. Audio is 24 kHz 16-bit mono PCM, the same rate as the rest of the call pipeline.
Off unless TTS_PROVIDER=navana and NAVANA_API_KEY are set; Sarvam stays the default.
"""
from __future__ import annotations

import asyncio
import json
import os
import time
from collections.abc import AsyncGenerator
from dataclasses import dataclass, field
from typing import Any

from loguru import logger
from pipecat.frames.frames import ErrorFrame, Frame, TTSAudioRawFrame
from pipecat.services.settings import TTSSettings
from pipecat.services.tts_service import TTSService
from pipecat.transcriptions.language import Language
from pipecat.utils.types import NOT_GIVEN, NotGiven, assert_given

NAVANA_TTS_URL = "wss://tts.navana.ai/v1"
NAVANA_MODEL = "navana"          # the name used inside our own Voice/cache keys
SAMPLE_RATE = 24000
# Our short names to Navana's bare language codes.
SUPPORTED = {"bn", "en", "gu", "hi", "kn", "ml", "mr", "or", "ta", "te"}
# One voice per persona; every Navana voice speaks every language. Override with NAVANA_VOICE_RIYA / _ARJUN / _MEERA.
DEFAULT_VOICES = {"riya": "bhavana", "arjun": "imran", "meera": "harleen"}


def provider() -> str:
    return os.environ.get("TTS_PROVIDER", "sarvam").strip().lower()


def navana_enabled() -> bool:
    return provider() == "navana" and bool(os.environ.get("NAVANA_API_KEY", "").strip())


def voice_for(persona_key: str) -> str:
    return os.environ.get(f"NAVANA_VOICE_{persona_key.upper()}", "").strip() or DEFAULT_VOICES.get(persona_key, "bhavana")


def speed_override() -> float | None:
    raw = os.environ.get("NAVANA_SPEED", "").strip()
    try:
        return min(4.0, max(0.25, float(raw))) if raw else None
    except ValueError:
        return None


def lang_code(language) -> str:
    """"hi-IN", "kn", Language.KN_IN ... to Navana's bare code; Hindi when unknown."""
    code = str(getattr(language, "value", language) or "hi").lower().split("-")[0]
    return code if code in SUPPORTED else "hi"


_spares: dict[tuple, tuple[Any, float]] = {}  # one connection per voice/language/speed, already greeted, waiting for the next line
_spare_tasks: set[asyncio.Task] = set()
SPARE_MAX_AGE = 90.0  # Navana closes an idle connection after 180 s; stay well inside that


def _hello(voice: str, language: str, api_key: str, speed: float | None, rate: int) -> dict:
    hello = {"type": "hello", "lang": lang_code(language), "voice": voice, "output_format": f"{rate}:pcm16", "auth_token": api_key}
    if speed is not None:
        hello["speed"] = speed
    return hello


def _spare_key(hello: dict) -> tuple:
    return (hello["lang"], hello["voice"], hello.get("speed"), hello["output_format"], hash(hello["auth_token"]))


async def _open(hello: dict, rate: int):
    """Connect, say hello and wait for ready. Returns the open connection."""
    from websockets.asyncio.client import connect

    ws = await connect(NAVANA_TTS_URL, max_size=None)
    try:
        await ws.send(json.dumps(hello))
        ready = json.loads(await ws.recv())
        if ready.get("type") == "error":
            raise RuntimeError(f"Navana refused the session: {ready.get('code')}: {str(ready.get('message'))[:120]}")
        if ready.get("sample_rate") not in (None, rate) or ready.get("encoding") not in (None, "pcm16"):
            raise RuntimeError(f"Navana audio format {ready.get('sample_rate')}:{ready.get('encoding')} is not {rate}:pcm16")
    except BaseException:
        await ws.close()
        raise
    return ws


def _is_open(ws) -> bool:
    try:
        from websockets.protocol import State
        return ws.state is State.OPEN
    except Exception:
        return False


async def _fill_spare(hello: dict, rate: int) -> None:
    key = _spare_key(hello)
    if key in _spares:
        return
    try:
        ws = await asyncio.wait_for(_open(hello, rate), timeout=15)
    except Exception as e:  # a missing spare only costs the next line its connect time
        logger.info("Navana spare connection not made: {}", type(e).__name__)
        return
    old = _spares.pop(key, None)
    _spares[key] = (ws, time.monotonic())
    if old:
        await old[0].close()


def prewarm(*, voice: str, language: str, api_key: str, speed: float | None = None, rate: int = SAMPLE_RATE) -> None:
    """Open the connection for the next line now (while the phone rings, or while the last line plays)."""
    try:
        task = asyncio.get_running_loop().create_task(_fill_spare(_hello(voice, language, api_key, speed, rate), rate))
    except RuntimeError:
        return
    _spare_tasks.add(task)
    task.add_done_callback(_spare_tasks.discard)


async def _connection(hello: dict, rate: int):
    ent = _spares.pop(_spare_key(hello), None)
    if ent and time.monotonic() - ent[1] < SPARE_MAX_AGE and _is_open(ent[0]):
        return ent[0], True
    if ent:
        await ent[0].close()
    return await _open(hello, rate), False


async def stream_pcm(text: str, *, voice: str, language: str, api_key: str, speed: float | None = None,
                     rate: int = SAMPLE_RATE, timeout: float = 15.0) -> AsyncGenerator[bytes, None]:
    """Yield raw PCM chunks for one line. Raises RuntimeError on a Navana error frame or a timeout."""
    hello = _hello(voice, language, api_key, speed, rate)
    began = time.monotonic()
    got_audio = False
    async with asyncio.timeout(timeout):
        for attempt in range(2):
            ws, spare = await _connection(hello, rate)
            connected = time.monotonic() - began
            try:
                await ws.send(json.dumps({"type": "text", "seq": 0, "target_text": text}))
                await ws.send(json.dumps({"type": "end"}))
            except Exception:
                await ws.close()
                if spare and attempt == 0:
                    continue  # the waiting connection had gone stale: make a fresh one
                raise
            break
        prewarm(voice=voice, language=language, api_key=api_key, speed=speed, rate=rate)  # the next line finds a connection already open
        first_at = last_at = None
        max_gap = 0.0
        total = 0
        carry = b""
        try:
            async for message in ws:
                if isinstance(message, (bytes, bytearray)):
                    if not message:
                        continue
                    now = time.monotonic()
                    if first_at is None:
                        first_at = now
                    elif last_at is not None:
                        max_gap = max(max_gap, now - last_at)
                    last_at = now
                    data = carry + bytes(message)
                    cut = len(data) - (len(data) % 2)  # 16-bit samples: an odd byte count would shift every later sample and crackle
                    carry = data[cut:]
                    if cut:
                        total += cut
                        got_audio = True
                        yield data[:cut]
                    continue
                frame = json.loads(message)
                if frame.get("type") == "error":
                    raise RuntimeError(f"Navana error {frame.get('code')}: {str(frame.get('message'))[:120]}")
                if frame.get("type") == "done":
                    break
        finally:
            await ws.close()
        done = time.monotonic() - began
        logger.info("Navana line {} chars: connect {:.2f}s ({}), first audio {:.2f}s, finished {:.2f}s, audio {:.2f}s, longest pause between chunks {:.2f}s",
                    len(text), connected, "waiting connection" if spare else "new connection",
                    (first_at - began) if first_at else -1.0, done, total / 2 / rate, max_gap)


async def synthesize_pcm(text: str, *, voice: str, language: str, api_key: str, speed: float | None = None, rate: int = SAMPLE_RATE) -> bytes:
    out = bytearray()
    async for chunk in stream_pcm(text, voice=voice, language=language, api_key=api_key, speed=speed, rate=rate):
        out += chunk
    return bytes(out)


@dataclass
class NavanaTTSSettings(TTSSettings):
    speed: float | None | NotGiven = field(default_factory=lambda: NOT_GIVEN)


class NavanaTTSService(TTSService):
    Settings = NavanaTTSSettings
    _settings: Settings

    def __init__(self, *, api_key: str, settings: Settings | None = None, sample_rate: int | None = SAMPLE_RATE, names: tuple = (), names_key: str = "", **kwargs):
        default = self.Settings(model=NAVANA_MODEL, voice="bhavana", language="hi", speed=None)
        if settings is not None:
            default.apply_update(settings)
        super().__init__(sample_rate=sample_rate, push_start_frame=True, push_stop_frames=True, settings=default, **kwargs)
        self._api_key = api_key
        self._names, self._names_key = names, names_key

    def can_generate_metrics(self) -> bool:
        return True

    def language_to_service_language(self, language: Language) -> str | None:
        return str(getattr(language, "value", language))

    async def run_tts(self, text: str, context_id: str) -> AsyncGenerator[Frame, None]:
        voice = assert_given(self._settings.voice) or "bhavana"
        language = assert_given(self._settings.language) or "hi"
        speed = assert_given(self._settings.speed)
        from .pronunciation import pronounce
        text = pronounce(text, language)
        try:
            await self.start_tts_usage_metrics(text)  # billed on characters sent
            if self._names:
                from . import spoken_names
                text = await spoken_names.localise(text, self._names, self._names_key)
            first = True
            async for chunk in stream_pcm(text, voice=voice, language=language, api_key=self._api_key, speed=speed, rate=self.sample_rate):
                if first:
                    await self.stop_ttfb_metrics()
                    first = False
                yield TTSAudioRawFrame(chunk, self.sample_rate, 1, context_id=context_id)
        except Exception as e:  # the key is never in the message
            logger.warning("Navana TTS failed: {}: {}", type(e).__name__, str(e)[:200])
            yield ErrorFrame(error=f"TTS Error: Navana {type(e).__name__}: {str(e)[:150]}")
