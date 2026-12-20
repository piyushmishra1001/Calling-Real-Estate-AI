"""Keeps spoken replies short. Every character sent to text-to-speech is billed, spoken or not."""
from __future__ import annotations

import os

from pipecat.frames.frames import Frame, LLMFullResponseStartFrame, LLMTextFrame
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

SENTENCE_END = (".", "?", "!", "।", "…")


def max_reply_chars() -> int:
    try:
        return max(80, int(os.environ.get("VOICE_MAX_REPLY_CHARS", "190")))
    except ValueError:
        return 190


def max_sentences() -> int:
    try:
        return max(1, int(os.environ.get("VOICE_MAX_SENTENCES", "2")))
    except ValueError:
        return 2


class SpeechBudget(FrameProcessor):
    """Between the model and the voice. Once a reply has used its character budget, the rest is dropped at the next sentence end.

    The cut is always at a sentence boundary, so the customer never hears half a sentence. What is dropped is
    never sent to text-to-speech, so it is never billed and never enters the spoken transcript.
    """

    def __init__(self, limit: int | None = None):
        super().__init__()
        self._limit = limit or max_reply_chars()
        self._sent = 0
        self._sentences = 0
        self._max_sentences = max_sentences()
        self._capped = False
        self.dropped_chars = 0

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if isinstance(frame, LLMFullResponseStartFrame):
            self._sent, self._sentences, self._capped = 0, 0, False
        elif isinstance(frame, LLMTextFrame):
            if self._capped:
                self.dropped_chars += len(frame.text)
                return
            self._sent += len(frame.text)
            text = frame.text.rstrip()
            ends = text.endswith(SENTENCE_END) and not (text.endswith(".") and text[-2:-1].isdigit())  # "3." of "3.18 crore" is no sentence end
            if ends:
                self._sentences += 1
            # A phone listener loses a long monologue and cannot get a word in: stop after two sentences, or right after a question.
            if ends and (self._sent >= self._limit or self._sentences >= self._max_sentences or text.endswith(("?", "؟"))):
                self._capped = True  # this frame completes the last sentence we allow
        await self.push_frame(frame, direction)
