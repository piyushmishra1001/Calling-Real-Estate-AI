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


def _rate(name: str) -> float | None:
    raw = os.environ.get(name, "").strip()
    try:
        return float(raw) if raw else None
    except ValueError:
        return None


def summarise(u: Usage, call_seconds: int, env_rate=_rate) -> dict:
    """Units always; rupees only for the parts whose rate is configured."""
    stt_rate, tts_rate = env_rate("RATE_STT_INR_PER_HOUR"), env_rate("RATE_TTS_INR_PER_10K_CHARS")
    llm_in, llm_out = env_rate("RATE_LLM_INR_PER_1M_INPUT_TOKENS"), env_rate("RATE_LLM_INR_PER_1M_OUTPUT_TOKENS")
    return {
        "stt_seconds": call_seconds,  # the audio stream is transcribed for the whole call
        "tts_chars": u.tts_chars,
        "llm_in_tokens": u.llm_in_tokens,
        "llm_out_tokens": u.llm_out_tokens,
        "stt_cost_inr": None if stt_rate is None else round(call_seconds / 3600 * stt_rate, 4),
        "tts_cost_inr": None if tts_rate is None else round(u.tts_chars / 10000 * tts_rate, 4),
        "llm_cost_inr": None if llm_in is None or llm_out is None else round(u.llm_in_tokens / 1e6 * llm_in + u.llm_out_tokens / 1e6 * llm_out, 4),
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
