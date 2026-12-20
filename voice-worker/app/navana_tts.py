"""Navana (Bodhi) text-to-speech over its streaming WebSocket, wss://tts.navana.ai/v1.

Billed by characters sent. One connection per line: the language and voice are fixed when it opens, and Riya may switch
language between lines. Audio is 24 kHz 16-bit mono PCM, the same rate as the rest of the call pipeline.
Off unless TTS_PROVIDER=navana and NAVANA_API_KEY are set; Sarvam stays the default.
"""
from __future__ import annotations

import asyncio
import json
import os
from collections.abc import AsyncGenerator
from dataclasses import dataclass, field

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


async def stream_pcm(text: str, *, voice: str, language: str, api_key: str, speed: float | None = None,
                     rate: int = SAMPLE_RATE, timeout: float = 15.0) -> AsyncGenerator[bytes, None]:
    """Yield raw PCM chunks for one line. Raises RuntimeError on a Navana error frame or a timeout."""
    from websockets.asyncio.client import connect

    hello = {"type": "hello", "lang": lang_code(language), "voice": voice, "output_format": f"{rate}:pcm16", "auth_token": api_key}
    if speed is not None:
        hello["speed"] = speed
    async with asyncio.timeout(timeout):
        async with connect(NAVANA_TTS_URL, max_size=None) as ws:
            await ws.send(json.dumps(hello))
            ready = json.loads(await ws.recv())
            if ready.get("type") == "error":
                raise RuntimeError(f"Navana refused the session: {ready.get('code')}: {str(ready.get('message'))[:120]}")
            if ready.get("sample_rate") not in (None, rate) or ready.get("encoding") not in (None, "pcm16"):
                raise RuntimeError(f"Navana audio format {ready.get('sample_rate')}:{ready.get('encoding')} is not {rate}:pcm16")
            await ws.send(json.dumps({"type": "text", "seq": 0, "target_text": text}))
            await ws.send(json.dumps({"type": "end"}))
            async for message in ws:
                if isinstance(message, (bytes, bytearray)):
                    if message:
                        yield bytes(message)
                    continue
                frame = json.loads(message)
                if frame.get("type") == "error":
                    raise RuntimeError(f"Navana error {frame.get('code')}: {str(frame.get('message'))[:120]}")
                if frame.get("type") == "done":
                    return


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

    def __init__(self, *, api_key: str, settings: Settings | None = None, sample_rate: int | None = SAMPLE_RATE, **kwargs):
        default = self.Settings(model=NAVANA_MODEL, voice="bhavana", language="hi", speed=None)
        if settings is not None:
            default.apply_update(settings)
        super().__init__(sample_rate=sample_rate, push_start_frame=True, push_stop_frames=True, settings=default, **kwargs)
        self._api_key = api_key

    def can_generate_metrics(self) -> bool:
        return True

    def language_to_service_language(self, language: Language) -> str | None:
        return str(getattr(language, "value", language))

    async def run_tts(self, text: str, context_id: str) -> AsyncGenerator[Frame, None]:
        voice = assert_given(self._settings.voice) or "bhavana"
        language = assert_given(self._settings.language) or "hi"
        speed = assert_given(self._settings.speed)
        try:
            await self.start_tts_usage_metrics(text)  # billed on characters sent
            first = True
            async for chunk in stream_pcm(text, voice=voice, language=language, api_key=self._api_key, speed=speed, rate=self.sample_rate):
                if first:
                    await self.stop_ttfb_metrics()
                    first = False
                yield TTSAudioRawFrame(chunk, self.sample_rate, 1, context_id=context_id)
        except Exception as e:  # the key is never in the message
            logger.warning("Navana TTS failed: {}: {}", type(e).__name__, str(e)[:200])
            yield ErrorFrame(error=f"TTS Error: Navana {type(e).__name__}: {str(e)[:150]}")
