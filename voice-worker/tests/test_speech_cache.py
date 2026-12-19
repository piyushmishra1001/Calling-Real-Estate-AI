"""Ready-made audio and hang-up detection. No network: Sarvam is replaced by a fake that returns a tiny WAV."""
import asyncio
import io
import json
import wave

import pytest

import app.speech_cache as sc
from app import bot
from app.config import Settings
from pipecat.frames.frames import OutputAudioRawFrame, TTSSpeakFrame
from pipecat.processors.aggregators.llm_context import LLMContext

SETTINGS = Settings(worker_secret="s", app_events_url="https://app.test/e", sarvam_api_key="k",
                    llm_provider="anthropic", llm_model="m", llm_api_key="k", tts_voice="", session_ttl_seconds=300)


def wav(rate=16000, ms=100) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1), w.setsampwidth(2), w.setframerate(rate)
        w.writeframes(b"\x01\x00" * (rate * ms // 1000))
    return buf.getvalue()


@pytest.fixture
def fake_sarvam(monkeypatch):
    calls = []

    async def synth(text, voice, api_key, timeout=8.0, call_id=None):
        calls.append(text)
        return sc.decode_wav(wav(), text)

    monkeypatch.setattr(sc, "synthesize", synth)
    sc.shared = sc.SharedCache()
    sc.per_call = sc.PerCallCache()
    return calls


def test_decode_wav_keeps_rate_and_rejects_stereo():
    clip = sc.decode_wav(wav(24000), "hi")
    assert clip.sample_rate == 24000 and len(clip.pcm) == 24000 * 2 // 10
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(2), w.setsampwidth(2), w.setframerate(8000), w.writeframes(b"\x00" * 8)
    assert sc.decode_wav(buf.getvalue(), "x") is None


def test_pace_defaults_faster_and_is_clamped(monkeypatch):
    monkeypatch.delenv("TTS_PACE", raising=False)
    assert sc.tts_pace() == 1.2
    monkeypatch.setenv("TTS_PACE", "1.3")
    assert sc.tts_pace() == 1.3
    monkeypatch.setenv("TTS_PACE", "9")
    assert sc.tts_pace() == 2.0


async def test_opening_is_made_while_ringing_and_matches_exact_text(fake_sarvam, session):
    bot.prepare_call_audio(session, SETTINGS)
    line = bot.opening_text(session)
    clip = await sc.per_call.take(session.call_id, "opening", line, wait=1)
    assert clip is not None and clip.text == line
    assert "Asha" in line and fake_sarvam.count(line) == 1
    assert await sc.per_call.take(session.call_id, "opening", "some other line", wait=1) is None  # never plays the wrong words
    # The line for "yes" is made only once the call is answered, so an unanswered call never pays for it.
    assert await sc.per_call.take(session.call_id, "intro", bot.intro_text(session, "en-IN"), wait=0) is None
    sc.per_call.add(session.call_id, "intro", bot.intro_text(session, "en-IN"), bot.call_voice(session, SETTINGS), "k")
    assert await sc.per_call.take(session.call_id, "intro", bot.intro_text(session, "en-IN"), wait=1) is not None


async def test_fixed_lines_are_paid_for_once(fake_sarvam, session):
    speech = bot.Speech(session, SETTINGS, LLMContext(messages=[]))
    first = speech.frame("Sorry, I did not catch that.", fixed=True)
    assert isinstance(first, TTSSpeakFrame)  # first time: live, and stored in the background
    await asyncio.sleep(0.05)
    second = speech.frame("Sorry, I did not catch that.", fixed=True)
    assert isinstance(second, OutputAudioRawFrame) and second.sample_rate == 16000
    assert fake_sarvam.count("Sorry, I did not catch that.") == 1


async def test_ready_made_audio_still_reaches_the_transcript(fake_sarvam, session):
    ctx = LLMContext(messages=[])
    speech = bot.Speech(session, SETTINGS, ctx)
    speech.frame("Hello, this is Riya.", clip=sc.decode_wav(wav(), "Hello, this is Riya."))
    assert bot.build_transcript(ctx.get_messages()) == [{"speaker": "riya", "text": "Hello, this is Riya."}]


async def test_vobiz_stop_event_ends_the_call():
    cls = bot._hangup_aware_vobiz()
    s = cls(stream_id="st", call_id="ca", params=cls.InputParams(encoding="audio/x-mulaw", vobiz_sample_rate=8000, auto_hang_up=False))
    hit = []

    async def on_stop():
        hit.append(True)

    s.on_stop = on_stop
    before = s.last_inbound
    await asyncio.sleep(0.01)
    assert await s.deserialize(json.dumps({"event": "stop", "streamId": "st"})) is None
    assert hit == [True] and s.last_inbound > before


def test_ready_made_clips_use_the_live_speech_rate():
    """A call that switches between a clip and live speech errors in the resampler if the rates differ (it dropped a live call)."""
    from app.bot import PREPARE_SAMPLE_RATE
    assert PREPARE_SAMPLE_RATE == 24000


def test_ready_made_lines_are_counted_as_billed_characters():
    from app import speech_cache as sc
    sc.note_billed("call-x", 70)
    sc.note_billed("call-x", 115)
    assert sc.pop_billed("call-x") == 185
    assert sc.pop_billed("call-x") == 0
