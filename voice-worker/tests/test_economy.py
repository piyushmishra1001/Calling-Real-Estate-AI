import pytest
from pipecat.frames.frames import LLMFullResponseEndFrame, LLMFullResponseStartFrame, LLMTextFrame

from app.economy import SpeechBudget
from app.metering import Usage, summarise


class Sink(SpeechBudget):
    """The real SpeechBudget, with the pipeline plumbing replaced so frames can be fed directly."""

    def __init__(self, limit):
        super().__init__(limit)
        self.out: list[str] = []

    async def process_frame(self, frame, direction=None):
        from pipecat.processors.frame_processor import FrameProcessor
        orig = FrameProcessor.process_frame

        async def noop(self_, f, d):  # skip pipeline-start checks
            return None
        FrameProcessor.process_frame = noop
        try:
            await super().process_frame(frame, direction)
        finally:
            FrameProcessor.process_frame = orig

    async def push_frame(self, frame, direction=None):
        if isinstance(frame, LLMTextFrame):
            self.out.append(frame.text)


async def _run(b, t):
    await b.process_frame(LLMTextFrame(t), None)


async def test_cuts_only_at_a_sentence_end_and_drops_the_rest():
    b = Sink(40)
    for t in ["We help sales teams ", "follow up with every lead ", "within minutes.", " Our agents also ", "qualify them for you.", " Want a demo?"]:
        await _run(b, t)
    spoken = "".join(b.out)
    assert spoken.endswith("within minutes.")          # whole sentence, never half of one
    assert "qualify" not in spoken and "demo" not in spoken
    assert b.dropped_chars > 0


async def test_short_reply_is_untouched():
    b = Sink(260)
    for t in ["Sure, ", "tell me ", "more?"]:
        await _run(b, t)
    assert "".join(b.out) == "Sure, tell me more?" and b.dropped_chars == 0


def test_summary_uses_published_rates_and_says_so():
    s = summarise(Usage(tts_chars=1000), 60, tts_model="bulbul:v4-flash")
    assert s["tts_cost_inr"] == 2.0 and s["stt_cost_inr"] == 0.49 and s["rates_source"] == "sarvam_published_2026-12"
    assert s["tts_chars_per_minute"] == 1000.0
    v3 = summarise(Usage(tts_chars=1000), 60, tts_model="bulbul:v3")
    assert v3["tts_cost_inr"] == 3.0                      # v3 costs 50% more per character than v4 Flash


def test_unknown_rate_stays_unknown():
    s = summarise(Usage(tts_chars=500), 60, env_rate=lambda n: None)
    assert s["tts_cost_inr"] is None and s["ai_cost_inr"] is None


async def test_two_sentences_at_most_and_a_question_ends_the_turn():
    b = Sink(1000)
    for t in ["Oh nice.", " We have 2 BHK.", " It is in Byculla.", " Want to visit?"]:
        await _run(b, t)
    assert "".join(b.out) == "Oh nice. We have 2 BHK."
    await b.process_frame(LLMFullResponseEndFrame(), None)
    assert "".join(b.out) == "Oh nice. We have 2 BHK. Want to visit?"  # the closing question is always asked
    b = Sink(1000)
    await b.process_frame(LLMFullResponseStartFrame(), None)
    for t in ["Got it.", " Do you want a visit?", " We also have gardens."]:
        await _run(b, t)
    assert "".join(b.out) == "Got it. Do you want a visit?"
