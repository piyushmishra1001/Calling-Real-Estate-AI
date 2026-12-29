"""From a real call: a misheard first word made her skip the introduction, and a reply cut before its question left both sides silent."""
import asyncio

import pytest
from pipecat.frames.frames import (BotStartedSpeakingFrame, BotStoppedSpeakingFrame, LLMFullResponseEndFrame, LLMFullResponseStartFrame, LLMMessagesAppendFrame,
                                   LLMTextFrame, TranscriptionFrame, TTSSpeakFrame, VADUserStartedSpeakingFrame, VADUserStoppedSpeakingFrame)
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

import app.bot as bot
from app.config import Settings
from app.guard import intro_after_confirmation, is_affirmative, is_english_turn, is_unclear
from app.session import Training
from app.tools import CallState
from tests.test_economy import Sink

ENGLISH = "Thanks {name}! I'm Riya, the AI voice agent from {company}. Is now a good time for two quick questions?"


@pytest.fixture
def call(session, monkeypatch):
    async def noop(self, f, d):
        return None
    monkeypatch.setattr(FrameProcessor, "process_frame", noop)
    s = session.model_copy(update={"language": "hi-IN", "customer_name": "Vinayak", "client_brand": "CallWale AI", "project_name": "AI Calling Services",
                                   "industry": "other", "training": Training(intro_line=ENGLISH)})
    ctx = LLMContext(messages=[{"role": "system", "content": "x"}, {"role": "assistant", "content": "नमस्ते! क्या मेरी बात Vinayak जी से हो रही है?"}])
    settings = Settings("s", "u", "k", "anthropic", "m", "k", "", 300)

    async def end(*_a):
        pass
    g = bot.SafetyGuard(s, CallState(), None, end, bot.Speech(s, settings, ctx), None, settings)
    g.said, g.model, g.nudged = [], [], []

    async def push(frame, direction=None):
        if isinstance(frame, TTSSpeakFrame):
            g.said.append(frame.text)
            ctx.add_message({"role": "assistant", "content": frame.text})
        elif isinstance(frame, TranscriptionFrame):
            g.model.append(frame.text)
        elif isinstance(frame, LLMMessagesAppendFrame):
            g.nudged.append(frame.messages[0]["content"])
    g.push_frame = push
    g.ctx = ctx

    async def say(text):
        await g.process_frame(TranscriptionFrame(text, "c", "t", None), FrameDirection.DOWNSTREAM)
    g.say = say
    monkeypatch.setenv("NUDGE_AFTER_QUESTION_SECS", "0.3")
    return g


async def test_misheard_first_word_still_gets_the_introduction(call):
    await call.say("Nalpi.")
    assert "Vinayak जी बोल रहे हैं" in call.said[-1] and not call.model
    await call.say("Ji.")
    assert "CallWale AI" in call.said[-1] and "धन्यवाद Vinayak" in call.said[-1] and not call.model
    await call.say("Haan.")
    assert call.model == ["Haan."]  # introduced once only


async def test_second_unclear_reply_goes_to_the_model_and_a_later_yes_still_introduces(call):
    await call.say("Nalpi.")
    await call.say("Nalpi.")
    assert call.model == ["Nalpi."]
    await call.say("Ji.")
    assert "CallWale AI" in call.said[-1]


async def test_no_second_introduction_when_the_model_already_gave_one(call):
    await call.say("Aap kahan se baat kar rahe ho")
    call.ctx.add_message({"role": "assistant", "content": "जी, मैं CallWale AI से Riya बोल रही हूँ।"})
    before = list(call.said)
    await call.say("Haan.")
    assert call.said == before and call.model[-1] == "Haan."


@pytest.mark.parametrize("said", ["Nahi.", "Who?", "Busy.", "नहीं", "कौन?", "Baad mein", "No"])
def test_real_answers_are_not_noise(said):
    assert not is_unclear(said) and not is_affirmative(said, "Vinayak")


@pytest.mark.parametrize("said", ["Ji Ma'am.", "Haan ji sir", "Vinayak.", "Haan, Vinayak bol raha hoon"])
def test_ways_of_saying_yes(said):
    assert is_affirmative(said, "Vinayak")


def test_intro_is_in_the_language_of_the_call():
    kw = dict(project="AI Calling Services", customer_name="Vinayak", brand="CallWale AI")
    assert intro_after_confirmation(language="en-IN", template=ENGLISH, **kw).startswith("Thanks Vinayak! I'm Riya")
    assert intro_after_confirmation(language="hi-IN", template=ENGLISH, **kw).startswith("धन्यवाद Vinayak!")
    own = "जी {name}, मैं रिया, {company} से."
    assert intro_after_confirmation(language="hi-IN", template=own, **kw) == "जी Vinayak, मैं रिया, CallWale AI से."
    assert intro_after_confirmation(language="en-IN", template=own, **kw).startswith("Thanks")
    assert intro_after_confirmation(language="hi-IN", template="Ji {name}, main Riya {company} se.", **kw).startswith("Ji Vinayak")


async def test_the_question_that_was_cut_is_now_asked():
    b = Sink(190)
    await b.process_frame(LLMFullResponseStartFrame(), None)
    for t in ["समझ गई, दो लोग।", " जब वो busy होते हैं, तो enquiry cold हो जाती है।", " क्या आपके साथ भी", " ऐसा होता है?"]:
        await b.process_frame(LLMTextFrame(t), None)
    await b.process_frame(LLMFullResponseEndFrame(), None)
    assert "".join(b.out).endswith("cold हो जाती है। क्या आपके साथ भी ऐसा होता है?")


async def _started(call, line):
    await call.say("Ji.")
    call.ctx.add_message({"role": "assistant", "content": line})
    await call.process_frame(BotStartedSpeakingFrame(), FrameDirection.UPSTREAM)
    await call.process_frame(BotStoppedSpeakingFrame(), FrameDirection.UPSTREAM)


async def test_after_a_statement_she_carries_on_at_once(call):
    await _started(call, "जब वो busy होते हैं, तो enquiry cold हो जाती है।")
    call.customer_quiet()
    await asyncio.sleep(0.05)
    assert len(call.nudged) == 1
    assert bot.build_transcript([{"role": "user", "content": call.nudged[0]}]) == []  # never shown as the customer's words


async def test_after_a_question_the_customer_gets_time_to_answer(call):
    await _started(call, "हर महीने कितने leads आते हैं?")
    call.customer_quiet()
    await asyncio.sleep(0.1)
    await call.say("200 300.")
    await asyncio.sleep(0.4)
    assert call.nudged == []


async def test_never_talks_over_a_customer_who_has_started_speaking(call):
    await _started(call, "ठीक है।")
    await call.process_frame(VADUserStartedSpeakingFrame(), FrameDirection.UPSTREAM)
    call.customer_quiet()
    await asyncio.sleep(0.3)
    assert call.nudged == []
    await call.process_frame(VADUserStoppedSpeakingFrame(), FrameDirection.UPSTREAM)
    await call.say("मेरे पास दो लोग हैं")
    await asyncio.sleep(0.2)
    assert call.nudged == []


async def test_at_most_two_nudges_and_none_while_closing(call):
    await _started(call, "ठीक है।")
    for _ in range(4):
        call.customer_quiet()
        await asyncio.sleep(0.05)
    assert len(call.nudged) == 2
    call._nudges, call._state.end_reason = 0, "done"
    call.customer_quiet()
    await asyncio.sleep(0.05)
    assert len(call.nudged) == 2


async def test_silence_reaches_the_model_through_the_real_pipeline(session):
    """The framework's own quiet timer -> our nudge -> a new request to the model, with real frames instead of stand-ins."""
    from pipecat.frames.frames import EndFrame, LLMContextFrame
    from pipecat.pipeline.pipeline import Pipeline
    from pipecat.pipeline.runner import PipelineRunner
    from pipecat.pipeline.task import PipelineTask
    from pipecat.processors.aggregators.llm_response_universal import LLMContextAggregatorPair, LLMUserAggregatorParams

    s = session.model_copy(update={"customer_name": None})
    ctx = LLMContext(messages=[{"role": "system", "content": "x"}, {"role": "assistant", "content": "जी, दो लोग।"}])
    settings = Settings("s", "u", "k", "anthropic", "m", "k", "", 300)
    asked = []

    class Model(FrameProcessor):
        async def process_frame(self, frame, direction):
            await super().process_frame(frame, direction)
            if isinstance(frame, LLMContextFrame):
                asked.append(frame.context.get_messages()[-1]["content"])
            await self.push_frame(frame, direction)

    async def end(*_a):
        pass
    guard = bot.SafetyGuard(s, CallState(), None, end, bot.Speech(s, settings, ctx), None, settings)
    guard._awaiting_confirm = False
    pair = LLMContextAggregatorPair(ctx, user_params=LLMUserAggregatorParams(user_idle_timeout=0.2))

    @pair.user().event_handler("on_user_turn_idle")
    async def quiet(_a):
        guard.customer_quiet()
    model = Model()
    task = PipelineTask(Pipeline([guard, pair.user(), model]))

    async def drive():
        await asyncio.sleep(0.3)
        await model.push_frame(BotStartedSpeakingFrame(), FrameDirection.UPSTREAM)
        await model.push_frame(BotStoppedSpeakingFrame(), FrameDirection.UPSTREAM)
        await asyncio.sleep(0.8)
        await task.queue_frame(EndFrame())
    await asyncio.wait_for(asyncio.gather(PipelineRunner(handle_sigint=False).run(task), drive()), 15)
    assert len(asked) == 1 and asked[0].startswith(bot.SILENCE_NOTE)


async def test_haan_at_pickup_waits_for_the_question_to_finish_then_introduces(call, monkeypatch):
    monkeypatch.setenv("AFTER_OPENING_PAUSE_SECS", "0.2")
    call.opening_started(0.6)
    await call.process_frame(VADUserStartedSpeakingFrame(), FrameDirection.UPSTREAM)
    await call.process_frame(VADUserStoppedSpeakingFrame(), FrameDirection.UPSTREAM)
    await call.say("Haan.")
    await asyncio.sleep(0.4)
    assert call.said == []                      # not queued behind the opening
    await asyncio.sleep(0.7)
    assert len(call.said) == 1 and "CallWale AI" in call.said[0]
    spoken = [m["content"] for m in call.ctx.get_messages()[1:]]
    assert spoken[1] == "Haan."                 # the transcript now shows what the customer said


async def test_a_reply_after_the_question_wins_over_the_pickup_haan(call, monkeypatch):
    monkeypatch.setenv("AFTER_OPENING_PAUSE_SECS", "0.3")
    call.opening_started(0.2)
    await call.process_frame(VADUserStartedSpeakingFrame(), FrameDirection.UPSTREAM)
    await call.process_frame(VADUserStoppedSpeakingFrame(), FrameDirection.UPSTREAM)
    await call.say("Haan.")
    call._opening_ends = 0.0
    await call.say("Ji boliye.")
    await asyncio.sleep(0.6)
    assert len(call.said) == 1                  # introduced once, not twice


@pytest.mark.parametrize("said", ["Yes.", "Okay.", "Haan haan karti hai.", "Google Meet.", "500."])
async def test_a_short_yes_keeps_a_hindi_call_in_hindi(call, said):
    call._awaiting_confirm = False
    await call.process_frame(TranscriptionFrame(said, "c", "t", bot.Language.EN_IN), FrameDirection.DOWNSTREAM)
    assert call._language == "hi-IN"


async def test_yes_on_a_hindi_call_gets_the_hindi_introduction(call):
    await call.process_frame(TranscriptionFrame("Yes.", "c", "t", bot.Language.EN_IN), FrameDirection.DOWNSTREAM)
    assert call.said[0].startswith("धन्यवाद Vinayak")


@pytest.mark.parametrize("said", ["Can you talk in English?", "I run a marketing agency", "English please"])
def test_real_english_still_switches(said):
    assert is_english_turn(said)


def test_ready_made_lines_count_as_speech():
    f = bot.clip_frame(bot.Clip(pcm=b"\x01\x00" * 100, sample_rate=8000, text="x"))
    assert type(f).__name__ == "SpeechOutputAudioRawFrame" and len(f.audio) == 200 + 8000
