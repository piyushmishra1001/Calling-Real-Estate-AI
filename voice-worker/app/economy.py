"""Keeps spoken replies short. Every character sent to text-to-speech is billed, spoken or not."""
from __future__ import annotations

import os

from pipecat.frames.frames import Frame, LLMFullResponseStartFrame, LLMTextFrame
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

SENTENCE_END = (".", "?", "!", "।", "…")


def max_reply_chars() -> int:
    try:
        return max(80, int(os.environ.get("VOICE_MAX_REPLY_CHARS", "260")))
    except ValueError:
        return 260


class SpeechBudget(FrameProcessor):
    """Between the model and the voice. Once a reply has used its character budget, the rest is dropped at the next sentence end.

    The cut is always at a sentence boundary, so the customer never hears half a sentence. What is dropped is
    never sent to text-to-speech, so it is never billed and never enters the spoken transcript.
    """

    def __init__(self, limit: int | None = None):
        super().__init__()
        self._limit = limit or max_reply_chars()
        self._sent = 0
        self._capped = False
        self.dropped_chars = 0

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if isinstance(frame, LLMFullResponseStartFrame):
            self._sent, self._capped = 0, False
        elif isinstance(frame, LLMTextFrame):
            if self._capped:
                self.dropped_chars += len(frame.text)
                return
            self._sent += len(frame.text)
            if self._sent >= self._limit and frame.text.rstrip().endswith(SENTENCE_END):
                self._capped = True  # this frame completes the last sentence we allow
        await self.push_frame(frame, direction)
