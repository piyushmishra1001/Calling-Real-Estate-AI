"""
The live call: phone audio -> Sarvam STT -> safety guard -> LLM (+ tools) -> Sarvam TTS -> phone audio.

STATUS: this file is written against Pipecat 1.17 and constructs cleanly in tests, but it has NOT carried a real
phone call yet. Nothing here may be described as "working on live calls" until one has succeeded end to end.
"""
from __future__ import annotations

import json
import time
import os
import asyncio
from typing import Any

from loguru import logger

from pipecat.adapters.llm.schemas.function_schema import FunctionSchema
from pipecat.adapters.llm.schemas.tools_schema import ToolsSchema
from pipecat.audio.vad.silero import SileroVADAnalyzer
from pipecat.audio.vad.vad_analyzer import VADParams
from pipecat.frames.frames import LLMMessagesAppendFrame, VADUserStartedSpeakingFrame, VADUserStoppedSpeakingFrame, TTSUpdateSettingsFrame, BotStartedSpeakingFrame, BotStoppedSpeakingFrame, EndFrame, ErrorFrame, Frame, OutputAudioRawFrame, SpeechOutputAudioRawFrame, TranscriptionFrame, TTSSpeakFrame
from pipecat.pipeline.pipeline import Pipeline
from pipecat.pipeline.runner import PipelineRunner
from pipecat.pipeline.task import PipelineParams, PipelineTask
from pipecat.processors.aggregators.llm_context import LLMContext
from pipecat.processors.aggregators.llm_response_universal import LLMContextAggregatorPair, LLMUserAggregatorParams
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor
from pipecat.services.llm_service import FunctionCallParams
from pipecat.services.sarvam.stt import SarvamSTTService, SarvamRealtimeSTTService
from pipecat.transcriptions.language import Language
from .economy import SpeechBudget
from .metering import Usage, UsageMeter, summarise
from .persona import get_persona, personalise
from pipecat.services.sarvam.tts import SarvamTTSService
from pipecat.turns.user_start import MinWordsUserTurnStartStrategy
from pipecat.turns.user_stop import SpeechTimeoutUserTurnStopStrategy
from pipecat.turns.user_turn_strategies import UserTurnStrategies
from pipecat.transports.websocket.fastapi import FastAPIWebsocketParams, FastAPIWebsocketTransport

from .config import Settings
from .events import EventClient
from .guard import is_machine, decide, intro_after_confirmation, is_affirmative, is_greeting_only, is_repeat_request, is_backchannel, is_filler, opening_asks_identity, opening_line, devanagari_language, is_english_turn, is_unclear, reask_identity, spoken_company
from .prompt import build_system_prompt
from .session import CallSession
from . import speech_cache
from . import navana_tts, plivo_tts, spoken_names
from .speech_cache import Clip, Voice, tts_pace
from .tools import TOOL_SPECS, CallState, make_handlers, qualification_spec, visit_spec

_TTS_LANGUAGES = {"en-IN": Language.EN_IN, "hi-IN": Language.HI, "mr-IN": Language.MR_IN, "kn-IN": Language.KN_IN,
                  "ta-IN": Language.TA_IN, "te-IN": Language.TE_IN, "ml-IN": Language.ML_IN, "pa-IN": Language.PA_IN, "od-IN": Language.OR_IN, "as-IN": Language.AS_IN, "ne-IN": Language.NE_IN}
# Script of each language, to tell them apart when the recogniser gives no code.
_SCRIPTS = (("ta-IN", "\u0b80", "\u0bff"), ("te-IN", "\u0c00", "\u0c7f"), ("ml-IN", "\u0d00", "\u0d7f"), ("pa-IN", "\u0a00", "\u0a7f"), ("od-IN", "\u0b00", "\u0b7f"))
_CODES = (("ta", "ta-IN"), ("te", "te-IN"), ("ml", "ml-IN"), ("pa", "pa-IN"), ("od", "od-IN"), ("or", "od-IN"), ("as", "as-IN"), ("ne", "ne-IN"))
SAMPLE_RATE = 8000  # phone audio
PREPARE_SAMPLE_RATE = 24000  # pre-made clips; must equal the live speech rate (24000), or the output resampler errors when a call switches between a clip and live speech


def tts_model_and_speaker(session: CallSession, settings: Settings) -> tuple[str, str]:
    persona = get_persona(session.agent)
    short = session.language.split("-")[0].replace("od", "or")
    # Each engine only speaks the languages it has voices for; a language it lacks goes to the next engine.
    if plivo_tts.plivo_enabled() and short in plivo_tts.SUPPORTED:
        return plivo_tts.PLIVO_MODEL, persona.key  # the real Koyal voice is picked per language on each line
    if navana_tts.navana_enabled() and short in navana_tts.SUPPORTED:
        return navana_tts.NAVANA_MODEL, navana_tts.voice_for(persona.key)
    model = os.environ.get("SARVAM_TTS_MODEL", "bulbul:v4-flash")
    if model == "bulbul:v3":
        return model, (settings.tts_voice if persona.key == "riya" else persona.voice)
    if model == "bulbul:v2":
        # Cost test only (half the v3 price per character). v2 has its own speaker names; Sarvam may refuse the model, so it is opt-in.
        return model, {"riya": "anushka", "arjun": "abhilash", "meera": "manisha"}[persona.key]
    # Map current v3 speakers to their documented v4 counterparts; language tags do not restrict output language.
    return "bulbul:v4-flash", {"riya": "ritu_hi_customer", "arjun": "rahul_hi_conversational", "meera": "priya_hi_recovery"}[persona.key]


def call_voice(session: CallSession, settings: Settings, language: str | None = None) -> Voice:
    model, speaker = tts_model_and_speaker(session, settings)
    names = (spoken_names.first_name(session.customer_name),) if (model == navana_tts.NAVANA_MODEL and spoken_names.enabled()) else ()
    return Voice(model=model, speaker=speaker, language=language or session.language, pace=tts_pace(), sample_rate=PREPARE_SAMPLE_RATE,
                 names=tuple(n for n in names if n))


# Put into the conversation when nobody has spoken for a few seconds. Never spoken, and never shown as the customer's words.
SILENCE_NOTE = "[silence]"
_SILENCE_PROMPT = (SILENCE_NOTE + " The customer has said nothing for a few seconds. Carry on yourself now, in the same language, in one short sentence that ends with one easy question. "
                   "If you just asked a question, ask it again in simpler words. Do not mention the silence and do not start a new topic.")


def opening_text(session: CallSession) -> str:
    return personalise(opening_line(language=session.language, company=session.company_name, project=session.project_name,
                                    customer_name=session.customer_name, industry=session.industry, brand=session.client_brand),
                       get_persona(session.agent))


def intro_text(session: CallSession, language: str) -> str:
    return personalise(intro_after_confirmation(language=language, project=session.project_name, customer_name=session.customer_name,
                                                brand=session.client_brand, template=session.training.intro_line), get_persona(session.agent))


def prepare_call_audio(session: CallSession, settings: Settings) -> None:
    """Called when the app registers a call, before the phone rings: make only the short opening now.
    It is about 20 characters, so a call nobody answers wastes almost nothing. The line after "yes" is made once the call is answered."""
    speech_cache.per_call.prepare(session.call_id, {"opening": opening_text(session)}, call_voice(session, settings), settings.sarvam_api_key)
    if navana_tts.navana_enabled():
        v = call_voice(session, settings)
        navana_tts.prewarm(voice=v.speaker, language=v.language, api_key=os.environ["NAVANA_API_KEY"], speed=navana_tts.speed_override(), rate=v.sample_rate)


def clip_frame(clip: Clip) -> OutputAudioRawFrame:
    """Marked as speech, so the pipeline knows she is talking. As plain audio it did not: a "haan" said at pickup counted as the answer
    and the introduction was queued straight behind the opening. The short silence at the end lets the pipeline notice she has finished."""
    return SpeechOutputAudioRawFrame(audio=clip.pcm + b"\x00\x00" * (clip.sample_rate // 2), sample_rate=clip.sample_rate, num_channels=1)


class Speech:
    """Turns a line into the frame that speaks it: ready-made audio when we have it, live text-to-speech when we do not.

    Ready-made audio skips the speech service, so the line is added to the conversation here (the transcript and the
    model's memory would otherwise miss it). Fixed lines (`fixed=True`) are also stored for every later call.
    """

    def __init__(self, session: CallSession, settings: Settings, context: LLMContext):
        self._s, self._settings, self._context = session, settings, context
        self.cached_lines = 0

    def frame(self, text: str, *, language: str | None = None, fixed: bool = False, clip: Clip | None = None) -> Frame:
        voice = call_voice(self._s, self._settings, language)
        if clip is None and fixed:
            clip = speech_cache.shared.get(text, voice)
        if clip is not None:
            self.cached_lines += 1
            self._context.add_message({"role": "assistant", "content": text})
            return clip_frame(clip)
        if fixed:
            speech_cache.shared.warm(text, voice, self._settings.sarvam_api_key, self._s.call_id)
        return TTSSpeakFrame(text)


class SafetyGuard(FrameProcessor):
    """Sits between speech-to-text and the model. Opt-outs and friends never reach the model."""

    def __init__(self, session: CallSession, state: CallState, events: EventClient, speak_and_end, speech: Speech | None = None, hangup=None, settings: Settings | None = None):
        super().__init__()
        self._hangup = hangup
        self._settings = settings
        self._speech = speech
        self._s, self._state, self._events, self._speak_and_end = session, state, events, speak_and_end
        self._ended = False
        self._language = session.language
        self._bot_speaking = False
        self._reasks = 0
        self._repeats = 0
        self._reask_pending = False
        self._greeted_at = 0.0
        self._awaiting_confirm = opening_asks_identity(session.customer_name)  # the opening asked "am I speaking with X?"
        self._introduced = not self._awaiting_confirm  # without a name the opening itself is the introduction
        self._answers = 0
        self._unclear = 0
        self._customer_talking = False
        self._last_voice = 0.0
        self._turn = 0  # goes up whenever either side takes a turn, so a waiting nudge knows it is no longer needed
        self._turn_said = 0  # customer replies only
        self._nudges = 0
        self._nudge_task: asyncio.Task | None = None
        self._bot_stopped_at = 0.0
        self._voice_started = 0.0
        self._opening_ends = 0.0  # when the opening question will have been heard in full

    def opening_started(self, seconds: float):
        self._opening_ends = time.monotonic() + seconds

    def _heard(self, text: str):
        """Replies answered by a fixed line never reach the model, so note them here; the transcript missed the customer's "yes"."""
        if self._speech:
            self._speech._context.add_message({"role": "user", "content": text})

    async def _introduce_after_opening(self, turn: int, text: str):
        """They said "haan" while the opening was still playing, usually just answering the phone. Let the question finish, leave a normal
        pause for a reply, and only then introduce herself. Anything they say in between is handled as their reply instead."""
        pause = float(os.environ.get("AFTER_OPENING_PAUSE_SECS", "1.2"))
        while time.monotonic() < self._opening_ends + pause or self._customer_talking or time.monotonic() - self._last_voice < min(1.0, pause):
            await asyncio.sleep(0.05)
            if self._turn_said != turn or self._ended:
                return
        if self._turn_said != turn or self._ended or not self._awaiting_confirm:
            return
        self._awaiting_confirm = False
        self._heard(text)
        await self._introduce()

    def _last_line(self) -> str:
        msgs = self._speech._context.get_messages() if self._speech else []
        return next((m["content"] for m in reversed(msgs) if isinstance(m, dict) and m.get("role") == "assistant" and isinstance(m.get("content"), str)), "")

    def _has_introduced(self) -> bool:
        """True once she has said which company she is from, whether by the fixed line or in the model's own words."""
        if not self._introduced and self._speech:
            who = spoken_company(self._s.client_brand) or self._s.project_name
            self._introduced = any(isinstance(m, dict) and m.get("role") == "assistant" and who.casefold() in str(m.get("content")).casefold()
                                   for m in self._speech._context.get_messages())
        return self._introduced

    async def _introduce(self):
        # Fixed line, spoken at once: no language-model wait between "yes" and Riya's introduction.
        # Made while the phone rang, when possible, so it plays the instant the customer says "yes".
        self._introduced = True
        line = intro_text(self._s, self._language)
        if self._speech:
            clip = await speech_cache.per_call.take(self._s.call_id, "intro", line, wait=1.0)
            await self.push_frame(self._speech.frame(line, language=self._language, clip=clip))
        else:
            await self.push_frame(TTSSpeakFrame(line))

    def customer_quiet(self):
        """Nobody has spoken for a moment after Riya finished. Called by the turn tracker, never while a tool is running."""
        if self._awaiting_confirm or self._ended or self._state.end_reason or self._nudges >= 2 or not self._speech:
            return
        if self._nudge_task and not self._nudge_task.done():
            return
        self._nudge_task = asyncio.get_running_loop().create_task(self._nudge(self._turn))

    async def _nudge(self, turn: int):
        # After a question the customer gets time to think; after a plain statement they are waiting for her.
        await asyncio.sleep(float(os.environ.get("NUDGE_AFTER_QUESTION_SECS", "3")) if self._last_line().rstrip().endswith("?") else 0)
        while self._customer_talking or time.monotonic() - self._last_voice < 1.5:  # they are speaking, or their words are still being recognised
            if self._turn != turn or self._ended:
                return
            await asyncio.sleep(0.1)
        if self._turn != turn or self._ended or self._bot_speaking or self._state.end_reason:
            return
        self._nudges += 1
        logger.info("Customer quiet: Riya carries on ({})", self._nudges)
        await self.push_frame(LLMMessagesAppendFrame(messages=[{"role": "user", "content": _SILENCE_PROMPT}], run_llm=True))

    async def _reask_later(self):
        try:
            wait = float(os.environ.get("REASK_AFTER_SECS", "2.5"))
            await asyncio.sleep(max(wait, self._opening_ends - time.monotonic() + wait))
            if not self._awaiting_confirm or self._ended or self._bot_speaking or self._reasks >= 1:
                return
            self._reasks += 1
            again = personalise(opening_line(language=self._language, company=self._s.company_name, project=self._s.project_name, customer_name=self._s.customer_name, industry=self._s.industry, brand=self._s.client_brand), get_persona(self._s.agent))
            await self.push_frame(self._speech.frame(again, language=self._language, fixed=True) if self._speech else TTSSpeakFrame(again))
        finally:
            self._reask_pending = False

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if isinstance(frame, BotStartedSpeakingFrame):
            self._bot_speaking = True
            self._turn += 1
            if self._last_voice > self._bot_stopped_at > 0:
                logger.info("Reply gap: {:.1f}s after the customer stopped speaking", time.monotonic() - self._last_voice)
        elif isinstance(frame, BotStoppedSpeakingFrame):
            self._bot_speaking = False
            self._bot_stopped_at = time.monotonic()
        elif isinstance(frame, VADUserStartedSpeakingFrame):
            self._customer_talking = True
            self._voice_started = time.monotonic()
        elif isinstance(frame, VADUserStoppedSpeakingFrame):
            self._customer_talking = False
            self._last_voice = time.monotonic()
        if isinstance(frame, TranscriptionFrame) and frame.text.strip():
            if self._bot_speaking and not self._awaiting_confirm and is_backchannel(frame.text):
                return  # "hmm" / "haa" while Riya is talking is listening, not a turn; she carries on
            if not self._awaiting_confirm and is_filler(frame.text):
                return  # a bare "hmm" / "uh" / background murmur is never an answer, so it never starts a new topic
            if not self._state.customer_spoke:
                logger.info("First customer transcription received")
            self._state.customer_spoke = True
            self._turn += 1
            self._turn_said += 1
            self._nudges = 0
            if self._ended:
                return  # the call is already closing; ignore anything else the customer says
            if self._hangup and is_machine(frame.text):
                # Voicemail, "switched off" message or a phone menu: hang up in silence. Nothing more is spoken, so nothing more is paid for.
                self._ended = True
                self._state.end_reason = "voicemail"
                logger.info("Machine greeting detected; ending the call")
                await self._hangup()
                return
            detected = getattr(frame, "language", None)
            code = str(getattr(detected, "value", detected) or "").lower()
            before = self._language
            other = next((l for pre, l in _CODES if code.startswith(pre)), None) or next((l for l, lo, hi in _SCRIPTS if any(lo <= c <= hi for c in frame.text)), None)
            if other:
                self._language = other
            elif code.startswith("kn") or any("\u0c80" <= c <= "\u0cff" for c in frame.text):
                self._language = "kn-IN"
            elif code.startswith(("hi", "mr")) or any("\u0900" <= c <= "\u097f" for c in frame.text):
                self._language = devanagari_language(frame.text, code, self._language)
            elif code.startswith("en") and is_english_turn(frame.text):
                self._language = "en-IN"
            if self._language != before and self._language in _TTS_LANGUAGES and self._settings is not None:
                # Speak the customer's language: Kannada text read with an English voice setting sounds wrong.
                model, _speaker = tts_model_and_speaker(self._s, self._settings)
                short = self._language.split("-")[0].replace("od", "or")
                engine_langs = plivo_tts.SUPPORTED if model == plivo_tts.PLIVO_MODEL else navana_tts.SUPPORTED if model == navana_tts.NAVANA_MODEL else None
                if engine_langs is not None and short not in engine_langs:
                    logger.info("The call's voice has no {} voice; staying in {}", self._language, before)
                    self._language = before  # a voice that cannot say it would read it in the wrong language
                else:
                    tts_cls = (plivo_tts.PlivoTTSService if model == plivo_tts.PLIVO_MODEL
                               else navana_tts.NavanaTTSService if model == navana_tts.NAVANA_MODEL else SarvamTTSService)
                    await self.push_frame(TTSUpdateSettingsFrame(delta=tts_cls.Settings(language=_TTS_LANGUAGES[self._language])))
            d = decide(frame.text, language=self._language, company=self._s.project_name)
            if d is not None:
                base = {"call_id": self._s.call_id, "org_id": self._s.org_id, "lead_id": self._s.lead_id, "project_id": self._s.project_id}
                if d.intent == "opt_out":
                    self._state.opted_out = True
                    await self._events.send({**base, "type": "opt_out", "source": "safety_guard"})
                elif d.intent == "wrong_number":
                    self._state.wrong_number = True
                elif d.intent == "not_interested":
                    self._state.not_interested = True
                if d.end_call:
                    self._ended = True
                    self._state.end_reason = d.intent
                    await self._speak_and_end(personalise(d.say, get_persona(self._s.agent)), self._language)
                else:
                    say = personalise(d.say, get_persona(self._s.agent))
                    await self.push_frame(self._speech.frame(say, language=self._language, fixed=True) if self._speech else TTSSpeakFrame(say))
                return  # never forwarded to the model
            if self._awaiting_confirm and self._repeats < 2 and is_repeat_request(frame.text):
                self._repeats += 1  # "sorry?": the same opening line again, from the stored clip, with no model wait
                again = opening_text(self._s)
                await self.push_frame(self._speech.frame(again, language=self._language, fixed=True) if self._speech else TTSSpeakFrame(again))
                return
            if self._awaiting_confirm and is_greeting_only(frame.text):
                # "Hello?" on pickup is the customer greeting the phone, usually while the opening is still playing.
                # It neither confirms nor needs an instant repeat: wait a few seconds, then ask once more if they say nothing else.
                if self._reasks < 1 and not self._reask_pending:
                    self._reask_pending = True
                    asyncio.get_running_loop().create_task(self._reask_later())
                return
            if self._awaiting_confirm:
                yes = is_affirmative(frame.text, self._s.customer_name)
                again = reask_identity(self._language, self._s.customer_name)
                if not yes and self._unclear < 1 and again and is_unclear(frame.text):
                    self._unclear += 1  # a misheard "haan": ask once more and keep waiting, so the introduction still follows
                    again = personalise(again, get_persona(self._s.agent))
                    self._heard(frame.text)
                    await self.push_frame(self._speech.frame(again, language=self._language) if self._speech else TTSSpeakFrame(again))
                    return
                if yes and self._voice_started < self._opening_ends - 0.3 and time.monotonic() - self._voice_started < 30:
                    asyncio.get_running_loop().create_task(self._introduce_after_opening(self._turn_said, frame.text))
                    return
                self._awaiting_confirm = False
                if yes:
                    self._heard(frame.text)
                    await self._introduce()
                    return
            elif not self._introduced:
                # The first answer went to the model. If she still has not said who she is, a "yes" now gets the introduction, not a sales question.
                self._answers += 1
                if self._answers <= 2 and is_affirmative(frame.text, self._s.customer_name) and not self._has_introduced():
                    self._heard(frame.text)
                    await self._introduce()
                    return
        await self.push_frame(frame, direction)


def _build_one_llm(provider: str, settings: Settings):
    if provider == "sarvam":
        from pipecat.services.sarvam.llm import SarvamLLMService
        return SarvamLLMService(api_key=settings.sarvam_api_key, settings=SarvamLLMService.Settings(model="sarvam-105b-conversations"))
    if provider == "openai":
        from pipecat.services.openai.llm import OpenAILLMService
        return OpenAILLMService(api_key=settings.llm_api_key, settings=OpenAILLMService.Settings(model=settings.llm_model))
    if provider == "google":
        from pipecat.services.google.llm import GoogleLLMService
        return GoogleLLMService(api_key=settings.llm_api_key, settings=GoogleLLMService.Settings(model=settings.llm_model))
    from pipecat.services.anthropic.llm import AnthropicLLMService
    return AnthropicLLMService(api_key=settings.llm_api_key, settings=AnthropicLLMService.Settings(model=settings.llm_model))


def _build_llm(settings: Settings):
    """Sarvam's chat model first (checked working; Gemini's free tier answered 503 'high demand'), the configured model as backup.

    Set LLM_PRIMARY=configured to put the configured provider first instead.
    """
    import os
    if settings.llm_provider == "sarvam" or not settings.sarvam_api_key:
        return _build_one_llm(settings.llm_provider, settings)
    from pipecat.pipeline.llm_switcher import LLMSwitcher
    from pipecat.pipeline.service_switcher import ServiceSwitcherStrategyFailover
    configured, sarvam = _build_one_llm(settings.llm_provider, settings), _build_one_llm("sarvam", settings)
    order = [configured, sarvam] if os.environ.get("LLM_PRIMARY", "sarvam") == "configured" else [sarvam, configured]
    return LLMSwitcher(llms=order, strategy_type=ServiceSwitcherStrategyFailover)


class RecoveryGuard(FrameProcessor):
    """Handle provider errors once; a broken speech service cannot speak an apology."""

    MAX_FAILURES = 3

    def __init__(self, state: CallState, speak, speak_and_end, fail_call):
        super().__init__()
        self._state, self._speak, self._speak_and_end = state, speak, speak_and_end
        self._fail_call, self._failures, self._closing = fail_call, 0, False

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if isinstance(frame, ErrorFrame) and direction == FrameDirection.UPSTREAM:
            if self._closing:
                return
            error = str(frame.error)
            self._failures += 1
            logger.warning("Provider error during call ({}): {}", self._failures, error[:200])
            lower = error.lower()
            if "credits exhausted" in lower or "insufficient credits" in lower:
                self._closing = True
                self._state.end_reason = "provider_credits_exhausted"
                await self._fail_call("Voice service unavailable: Sarvam API credits exhausted. Ask your administrator to recharge.")
            elif "tts error" in lower or "no audio" in lower or "tts context" in lower or self._failures >= self.MAX_FAILURES:
                self._closing = True
                self._state.end_reason = "ai_unavailable"
                await self._fail_call("Voice service unavailable. Please try a new call later.")
            else:
                await self._speak("Sorry, I did not catch that. Could you say it once more?")
            return
        await self.push_frame(frame, direction)


def _serializer(transport_type: str, call_data: Any):
    if transport_type == "exotel":
        from pipecat.serializers.exotel import ExotelFrameSerializer
        return ExotelFrameSerializer(stream_sid=call_data["stream_id"], call_sid=call_data["call_id"])
    if transport_type == "plivo":
        # Same carrier-hangup handling as Vobiz. auto_hang_up is off: the worker holds no Plivo credentials, and with keepCallAlive="true"
        # closing the stream ends the call (see vobiz.py; Plivo's <Stream> works the same way).
        cls = _hangup_aware_plivo()
        return cls(stream_id=call_data["stream_id"], call_id=call_data.get("call_id"), params=cls.InputParams(auto_hang_up=False))
    if transport_type == "vobiz":
        # auto_hang_up is off: the stream is opened with keepCallAlive="true" and is the only XML element, so closing it ends the call (see vobiz.py).
        cls = _hangup_aware_vobiz()
        return cls(
            stream_id=call_data["stream_id"], call_id=call_data.get("call_id"),
            params=cls.InputParams(encoding=call_data["encoding"], vobiz_sample_rate=call_data["sample_rate"], auto_hang_up=False))
    if transport_type == "browser":
        from .browser import BrowserSerializer
        return BrowserSerializer()
    raise ValueError(f"Unsupported telephony provider: {transport_type}")


def _hangup_aware_plivo():
    """Plivo's serializer, plus: notice when the customer hangs up ("stop" event) and when the carrier goes quiet."""
    from pipecat.serializers.plivo import PlivoFrameSerializer

    class HangupAwarePlivoSerializer(PlivoFrameSerializer):
        def __init__(self, *a, **k):
            super().__init__(*a, **k)
            self.on_stop = None
            self.last_inbound = time.monotonic()

        async def deserialize(self, data):
            self.last_inbound = time.monotonic()
            if isinstance(data, (str, bytes)):
                try:
                    event = json.loads(data).get("event")
                except (ValueError, AttributeError):
                    event = None
                if event == "stop":
                    logger.info("Plivo stream stopped (customer hung up): ending the call")
                    if self.on_stop:
                        await self.on_stop()
                    return None
            return await super().deserialize(data)

    return HangupAwarePlivoSerializer


def _hangup_aware_vobiz():
    """Vobiz's serializer, plus: notice when the customer hangs up.

    The stock serializer ignores Vobiz's "stop" event, and on live calls the worker kept running (and paying Sarvam for
    speech-to-text) for minutes after the phone was put down: a 27 s call was metered at 232 s, a 52 s call at 432 s.
    Now a "stop" event ends the call at once, and `last_inbound` lets a watchdog end it if the carrier goes quiet.
    """
    from pipecat_vobiz import VobizFrameSerializer

    class HangupAwareVobizSerializer(VobizFrameSerializer):
        def __init__(self, *a, **k):
            super().__init__(*a, **k)
            self.on_stop = None
            self.last_inbound = time.monotonic()

        async def deserialize(self, data):
            self.last_inbound = time.monotonic()
            if isinstance(data, (str, bytes)):
                try:
                    event = json.loads(data).get("event")
                except (ValueError, AttributeError):
                    event = None
                if event == "stop":
                    logger.info("Vobiz stream stopped (customer hung up): ending the call")
                    if self.on_stop:
                        await self.on_stop()
                    return None
            return await super().deserialize(data)

    return HangupAwareVobizSerializer


def build_transcript(messages: list[Any]) -> list[dict[str, str]]:
    out: list[dict[str, str]] = []
    for m in messages:
        role = m.get("role") if isinstance(m, dict) else None
        content = m.get("content") if isinstance(m, dict) else None
        if role in ("user", "assistant") and isinstance(content, str) and content.strip() and not content.startswith(SILENCE_NOTE):
            out.append({"speaker": "customer" if role == "user" else "riya", "text": content.strip()})
    return out


def _say_brand(language):
    """Pipecat text transform: respell the brand for the voice (same rule as the Plivo and Navana paths)."""
    from .pronunciation import pronounce

    async def fn(text: str, _type: str) -> str:
        return pronounce(text, str(getattr(language, "value", language)))
    return fn


async def run_call(websocket, transport_type: str, call_data: Any, session: CallSession, settings: Settings, *,
                   sample_rate: int = SAMPLE_RATE, events: Any = None) -> None:
    state = CallState()
    events = events if events is not None else EventClient(settings.app_events_url, settings.worker_secret)
    started = {"at": None}

    system_prompt = build_system_prompt(session)  # raises if the knowledge base is not approved
    context = LLMContext(messages=[{"role": "system", "content": system_prompt}])

    serializer = _serializer(transport_type, call_data)
    transport = FastAPIWebsocketTransport(
        websocket=websocket,
        params=FastAPIWebsocketParams(audio_in_enabled=True, audio_out_enabled=True, add_wav_header=False, serializer=serializer),
    )
    speech = Speech(session, settings, context)
    # Auto-detect per utterance for bilingual calls; retain a pinned-language escape hatch.
    languages = {"en-IN": Language.EN_IN, "hi-IN": Language.HI, "mr-IN": Language.MR_IN,
                 "kn-IN": Language.KN_IN, "gu-IN": Language.GU_IN, "bn-IN": Language.BN_IN,
                 "ta-IN": Language.TA_IN, "te-IN": Language.TE_IN, "ml-IN": Language.ML_IN, "pa-IN": Language.PA_IN, "od-IN": Language.OR_IN, "as-IN": Language.AS_IN, "ne-IN": Language.NE_IN}
    stt_lang = languages[session.language]
    if os.environ.get("RIYA_STT_LANGUAGE_MODE", "auto") == "auto":
        stt_lang = None
    # Emergency compatibility switch: keep the previous streaming endpoint available.
    if os.environ.get("SARVAM_STT_MODEL", "saaras:v4") == "legacy":
        stt = SarvamSTTService(api_key=settings.sarvam_api_key, settings=SarvamSTTService.Settings(language=stt_lang))
    else:
        stt = SarvamRealtimeSTTService(api_key=settings.sarvam_api_key, should_interrupt=False,
            settings=SarvamRealtimeSTTService.Settings(model="saaras:v4", language=stt_lang, mode="transcribe", stream_type="balanced"))
    model, voice = tts_model_and_speaker(session, settings)
    if model == plivo_tts.PLIVO_MODEL:
        tts = plivo_tts.PlivoTTSService(settings=plivo_tts.PlivoTTSService.Settings(
            voice=voice, language=languages[session.language], speed=plivo_tts.speed_override()))
    elif model == navana_tts.NAVANA_MODEL:
        tts = navana_tts.NavanaTTSService(api_key=os.environ["NAVANA_API_KEY"], settings=navana_tts.NavanaTTSService.Settings(
            voice=voice, language=languages[session.language], speed=navana_tts.speed_override()),
            names=tuple(n for n in (spoken_names.first_name(session.customer_name),) if n) if spoken_names.enabled() else (),
            names_key=settings.sarvam_api_key)
    else:
        tts = SarvamTTSService(api_key=settings.sarvam_api_key, settings=SarvamTTSService.Settings(
        model=model, voice=voice, language=languages[session.language],
        pace=tts_pace(), temperature=0.7, min_buffer_size=30, max_chunk_length=int(os.environ.get("TTS_MAX_CHUNK_CHARS", "120"))),
        text_transforms=[("*", _say_brand(languages[session.language]))])
    llm = _build_llm(settings)

    holder: dict[str, PipelineTask] = {}

    async def hangup():
        await holder["task"].queue_frames([EndFrame()])

    async def speak_and_end(text: str, language: str | None = None):
        await holder["task"].queue_frames([speech.frame(text, language=language, fixed=True), EndFrame()])

    handlers = make_handlers(session, state, events, hangup)
    schemas = []
    for spec in TOOL_SPECS:
        if session.industry != "real_estate":
            if spec["name"] == "record_qualification":
                if not session.capture_fields:
                    continue
                spec = qualification_spec(session.capture_fields)
            elif spec["name"] == "request_site_visit":
                if not session.appointment_noun:
                    continue
                spec = visit_spec(session.appointment_noun)
        schemas.append(FunctionSchema(name=spec["name"], description=spec["description"], properties=spec["properties"], required=spec["required"]))
        fn = handlers[spec["name"]]

        async def _handler(params: FunctionCallParams, _fn=fn):
            await params.result_callback(await _fn(dict(params.arguments)))

        llm.register_function(spec["name"], _handler)
    context.set_tools(ToolsSchema(standard_tools=schemas))

    aggregators = LLMContextAggregatorPair(
        context,
        user_params=LLMUserAggregatorParams(
            vad_analyzer=SileroVADAnalyzer(params=VADParams(confidence=0.75, start_secs=0.25, stop_secs=float(os.environ.get("VAD_STOP_SECS", "0.35")), min_volume=0.5)),
            # Fixed, predictable turn-taking instead of the default ML turn model, which waited 2-3 s after a short "hmm".
            # A customer needs 4+ words to interrupt Riya, so one "hmm" or a cough no longer cuts her off.
            user_turn_strategies=UserTurnStrategies(
                start=[MinWordsUserTurnStartStrategy(min_words=int(os.environ.get("INTERRUPT_MIN_WORDS", "4")), use_interim=False)],
                stop=[SpeechTimeoutUserTurnStopStrategy(user_speech_timeout=float(os.environ.get("USER_SPEECH_TIMEOUT", "0.45")))],
            ),
            user_idle_timeout=float(os.environ.get("CUSTOMER_QUIET_SECS", "2")),
        ),
    )
    guard = SafetyGuard(session, state, events, speak_and_end, speech, hangup, settings)

    @aggregators.user().event_handler("on_user_turn_idle")
    async def _customer_quiet(_aggregator):
        guard.customer_quiet()

    async def speak(text: str):
        await holder["task"].queue_frames([speech.frame(text, fixed=True)])

    async def fail_call(message: str):
        # Browser-only control message; never send custom events to a telephone carrier.
        if transport_type == "browser":
            try:
                await websocket.send_json({"event": "error", "message": message})
            except Exception:
                logger.warning("Could not notify browser of provider failure")
        await holder["task"].queue_frames([EndFrame()])

    recovery = RecoveryGuard(state, speak, speak_and_end, fail_call)
    usage = Usage()
    pipeline = Pipeline([transport.input(), stt, guard, aggregators.user(), recovery, llm, SpeechBudget(), tts, UsageMeter(usage), transport.output(), aggregators.assistant()])
    task = PipelineTask(pipeline, params=PipelineParams(audio_in_sample_rate=sample_rate, audio_out_sample_rate=sample_rate, enable_usage_metrics=True),
                        idle_timeout_secs=float(os.environ.get("VOICE_IDLE_TIMEOUT_SECS", "40")))
    holder["task"] = task

    watchdog: dict[str, asyncio.Task] = {}

    async def _carrier_gone():
        state.end_reason = state.end_reason or "customer_hung_up"
        await task.cancel()

    if hasattr(serializer, "on_stop"):
        serializer.on_stop = _carrier_gone

        async def _watch_carrier():
            # On a live call the carrier sends audio every 20 ms, even in silence. Several seconds of nothing means the line is gone.
            limit = float(os.environ.get("CARRIER_SILENCE_HANGUP_SECS", "8"))
            while True:
                await asyncio.sleep(1)
                if time.monotonic() - serializer.last_inbound > limit:
                    logger.info("No audio from the carrier for {}s: ending the call", limit)
                    await _carrier_gone()
                    return

    @transport.event_handler("on_client_connected")
    async def _connected(_t, _c):
        started["at"] = time.monotonic()
        try:  # tells the app the customer picked up, so it can show the call as live. Never blocks the call.
            asyncio.get_running_loop().create_task(events.send({"call_id": session.call_id, "org_id": session.org_id, "lead_id": session.lead_id,
                                                                "project_id": session.project_id, "type": "call_started"}))
        except Exception:
            pass
        if hasattr(serializer, "on_stop"):
            serializer.last_inbound = time.monotonic()
            watchdog["t"] = asyncio.get_running_loop().create_task(_watch_carrier())
        # The opening was made while the phone rang, so it starts the instant the call connects: no wait for "hello".
        line = opening_text(session)
        clip = await speech_cache.per_call.take(session.call_id, "opening", line,
                                                wait=float(os.environ.get("OPENING_WAIT_SECS", "1.5")))
        if clip is None:
            logger.info("Opening not ready in advance; speaking it live")
        if opening_asks_identity(session.customer_name):
            # Answered, so make the line for "yes" now, while the opening is still being spoken and the customer is replying.
            speech_cache.per_call.add(session.call_id, "intro", intro_text(session, session.language), call_voice(session, settings), settings.sarvam_api_key)
        guard.opening_started(len(clip.pcm) / 2 / clip.sample_rate if clip else 1.0 + len(line) / 14)  # about 14 characters a second when spoken live
        await task.queue_frames([speech.frame(line, clip=clip)])

        async def _no_speech_watch():
            # A person answers within seconds ("hello?"). Nothing after this long means a dead line, a muted phone or a machine that never spoke.
            await asyncio.sleep(float(os.environ.get("NO_SPEECH_SECS", "15")))
            if not state.customer_spoke and not state.end_reason:
                state.end_reason = "no_speech"
                logger.info("No customer speech after the opening; ending the call")
                await hangup()
        watchdog["n"] = asyncio.get_running_loop().create_task(_no_speech_watch())

    @task.event_handler("on_idle_timeout")
    async def _idle(_task):
        # Nobody has spoken for the whole window (voicemail, a left-open tab): stop paying for silence.
        state.end_reason = state.end_reason or "customer_silent"
        logger.info("Ending call after {}s of silence", os.environ.get("VOICE_IDLE_TIMEOUT_SECS", "40"))

    @transport.event_handler("on_client_disconnected")
    async def _disconnected(_t, _c):
        await task.cancel()

    try:
        await PipelineRunner(handle_sigint=False).run(task)
    finally:
        if guard._nudge_task:
            guard._nudge_task.cancel()
        for _k in ("t", "n"):
            if _k in watchdog:
                watchdog[_k].cancel()
        speech_cache.per_call.drop(session.call_id)
        connected_seconds = int(time.monotonic() - started["at"]) if started["at"] else 0
        prepared_chars = speech_cache.pop_billed(session.call_id)
        usage.tts_chars += prepared_chars  # ready-made lines are billed by Sarvam but never pass through the live speech meter
        report = {
            "call_id": session.call_id, "org_id": session.org_id, "lead_id": session.lead_id, "project_id": session.project_id,
            "type": "call_ended",
            "outcome": state.outcome(),
            "end_reason": state.end_reason[:60] if state.end_reason else None,
            "duration_seconds": connected_seconds,
            # The carrier's own record is authoritative for billing; this is the worker's clock and is labelled as such.
            "duration_source": "worker_clock",
            "qualification": state.qualification,
            "visit_requested": state.visit_requested,
            "callback_requested": state.callback_requested if isinstance(state.callback_requested, dict) else None,
            "transcript": build_transcript(context.get_messages()),
            "usage": {**summarise(usage, connected_seconds, tts_model=model), "prepared_lines_played": speech.cached_lines, "prepared_tts_chars": prepared_chars},
        }
        if not await events.send(report):
            logger.error("call_ended event was not acknowledged by the app for call {}", session.call_id)
        await events.aclose()
