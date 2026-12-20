"""Real usage per call: speech-to-text seconds, characters spoken, AI tokens. Costs come only from rates YOU configure; an unset rate stays unknown (None), never a guess."""
from __future__ import annotations

import os
from dataclasses import dataclass, field

from pipecat.frames.frames import MetricsFrame
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor


@dataclass
class Usage:
    tts_chars: int = 0
    llm_in_tokens: int = 0
    llm_out_tokens: int = 0
    seen: set = field(default_factory=set)

    def add(self, frame: MetricsFrame) -> None:
        for d in frame.data:
            kind = type(d).__name__
            v = getattr(d, "value", None)
            if kind == "TTSUsageMetricsData" and isinstance(v, int):
                self.tts_chars += v
            elif kind == "LLMUsageMetricsData" and v is not None:
                self.llm_in_tokens += int(getattr(v, "prompt_tokens", 0) or 0)
                self.llm_out_tokens += int(getattr(v, "completion_tokens", 0) or 0)


# Sarvam's published pay-as-you-go prices (docs.sarvam.ai/api/pricing, read 2026-12-09), INR, excluding GST.
# Used only when the RATE_* variable is not set, and the summary says so ("rates_source"). Billing is the truth: reconcile.
PUBLISHED = {
    "RATE_STT_INR_PER_HOUR": 29.40,
    "RATE_LLM_INR_PER_1M_INPUT_TOKENS": 10.0,   # sarvam-105b-conversations; Gemini or other backups cost differently
    "RATE_LLM_INR_PER_1M_OUTPUT_TOKENS": 25.0,
}
PUBLISHED_TTS_PER_10K = {"bulbul:v4-flash": 20.0, "bulbul:v3": 30.0, "bulbul:v2": 15.0, "navana": 12.0, "plivo": 6.5}


def _rate(name: str, tts_model: str = "bulbul:v4-flash") -> float | None:
    raw = os.environ.get(name, "").strip()
    try:
        if raw:
            return float(raw)
    except ValueError:
        return None
    if name == "RATE_TTS_INR_PER_10K_CHARS":
        return PUBLISHED_TTS_PER_10K.get(tts_model)
    return PUBLISHED.get(name)


def summarise(u: Usage, call_seconds: int, env_rate=None, tts_model: str = "bulbul:v4-flash") -> dict:
    """Units always; rupees from configured rates, else Sarvam's published rates (labelled)."""
    default_rates = env_rate is None
    if default_rates:
        env_rate = lambda n: _rate(n, tts_model)  # noqa: E731
    stt_rate, tts_rate = env_rate("RATE_STT_INR_PER_HOUR"), env_rate("RATE_TTS_INR_PER_10K_CHARS")
    llm_in, llm_out = env_rate("RATE_LLM_INR_PER_1M_INPUT_TOKENS"), env_rate("RATE_LLM_INR_PER_1M_OUTPUT_TOKENS")
    stt = None if stt_rate is None else round(call_seconds / 3600 * stt_rate, 4)
    tts = None if tts_rate is None else round(u.tts_chars / 10000 * tts_rate, 4)
    llm = None if llm_in is None or llm_out is None else round(u.llm_in_tokens / 1e6 * llm_in + u.llm_out_tokens / 1e6 * llm_out, 4)
    minutes = call_seconds / 60 if call_seconds else 0
    parts = [x for x in (stt, tts, llm) if x is not None]
    known = len(parts) == 3
    return {
        "stt_seconds": call_seconds,  # upper bound: Sarvam may bill less when it only counts speech; reconcile with the invoice
        "tts_chars": u.tts_chars,
        "llm_in_tokens": u.llm_in_tokens,
        "llm_out_tokens": u.llm_out_tokens,
        "stt_cost_inr": stt,
        "tts_cost_inr": tts,
        "llm_cost_inr": llm,
        "tts_model": tts_model,
        "tts_chars_per_minute": round(u.tts_chars / minutes, 1) if minutes else None,
        "ai_cost_inr": round(sum(parts), 4) if known else None,
        "ai_cost_inr_per_minute": round(sum(parts) / minutes, 4) if known and minutes else None,
        "rates_source": "sarvam_published_2026-12" if default_rates else "configured",
    }


class UsageMeter(FrameProcessor):
    def __init__(self, usage: Usage):
        super().__init__()
        self._usage = usage

    async def process_frame(self, frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if isinstance(frame, MetricsFrame):
            self._usage.add(frame)
        await self.push_frame(frame, direction)
