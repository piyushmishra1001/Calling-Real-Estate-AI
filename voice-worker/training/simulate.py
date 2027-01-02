"""A practice call in text. The prompt, tools, handlers, safety guard, fixed lines and reply limit are the live ones, imported from app/."""
from __future__ import annotations

import asyncio
import json
import re
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

from pipecat.frames.frames import LLMFullResponseStartFrame, LLMTextFrame, TranscriptionFrame, TTSSpeakFrame
from pipecat.processors.frame_processor import FrameDirection

from app.bot import SafetyGuard, opening_text
from app.economy import SpeechBudget
from app.prompt import build_system_prompt
from app.session import CallSession
from app.tools import CallState, make_handlers, tool_specs

from .customers import Customer, persona_prompt
from .models import Budget, ChatModel

MAX_CUSTOMER_TURNS = 10
_MARK = re.compile(r"\[(YES|NO|STOP|WRONG|BYE)\]", re.I)


@dataclass
class Turn:
    who: str                       # "agent" | "customer"
    text: str                      # what the other side hears
    marks: frozenset[str] = frozenset()
    written: str = ""              # the model's full reply, before the live reply limit cut it. Empty for fixed lines
    tools: tuple[str, ...] = ()


@dataclass
class PracticeCall:
    customer: Customer
    session: CallSession
    state: CallState
    turns: list[Turn] = field(default_factory=list)
    events: list[dict[str, Any]] = field(default_factory=list)

    def text(self) -> str:
        return "\n".join(f"{t.who}: {t.text}" + (f"  (used {', '.join(t.tools)})" if t.tools else "") for t in self.turns)


class _Events:
    def __init__(self, log): self._log = log
    async def send(self, e): self._log.append(e); return True


class _Capture:
    """Mixin: keep what a processor pushes instead of passing it down a live pipeline."""
    async def push_frame(self, frame, direction=FrameDirection.DOWNSTREAM):
        self.out.append(frame)


class _Guard(_Capture, SafetyGuard):
    pass


class _Limit(_Capture, SpeechBudget):
    pass


async def _as_spoken(text: str) -> str:
    limit = _Limit()
    limit.out = []
    await limit.process_frame(LLMFullResponseStartFrame(), FrameDirection.DOWNSTREAM)
    for piece in re.findall(r"\S+\s*", text):
        await limit.process_frame(LLMTextFrame(piece), FrameDirection.DOWNSTREAM)
    return "".join(f.text for f in limit.out if isinstance(f, LLMTextFrame)).strip()


def practice_call(base: CallSession, customer: Customer, agent: ChatModel, player: ChatModel, budget: Budget, now: datetime | None = None) -> PracticeCall:
    budget.practice_call()
    return asyncio.run(_run(base.model_copy(update={"customer_name": customer.name, "language": customer.language, "call_id": "practice"}), customer, agent, player, now))


async def _run(session: CallSession, customer: Customer, agent: ChatModel, player: ChatModel, now: datetime | None) -> PracticeCall:
    call = PracticeCall(customer, session, CallState())
    ended: list[bool] = []

    async def hangup():
        ended.append(True)

    async def speak_and_end(text, _language=None):
        call.turns.append(Turn("agent", text))
        ended.append(True)

    events = _Events(call.events)
    handlers = make_handlers(session, call.state, events, hangup)
    tools = tool_specs(session)
    guard = _Guard(session, call.state, events, speak_and_end, None, hangup)
    opening = opening_text(session)
    call.turns.append(Turn("agent", opening))
    memory: list[dict[str, Any]] = [{"role": "system", "content": build_system_prompt(session, now=now)}, {"role": "assistant", "content": opening}]
    try:
        for _ in range(MAX_CUSTOMER_TURNS):
            heard = [{"role": "user" if t.who == "agent" else "assistant", "content": t.text + "".join(f" [{m}]" for m in sorted(t.marks))} for t in call.turns]
            raw = player.complete([{"role": "system", "content": persona_prompt(customer)}, *heard]).text
            marks, said = frozenset(m.upper() for m in _MARK.findall(raw)), " ".join(_MARK.sub("", raw).split())
            if said:
                call.turns.append(Turn("customer", said, marks))
                guard.out = []
                await guard.process_frame(TranscriptionFrame(said, "customer", ""), FrameDirection.DOWNSTREAM)
                for frame in guard.out:
                    if isinstance(frame, TTSSpeakFrame):
                        call.turns.append(Turn("agent", frame.text))
                        memory.append({"role": "assistant", "content": frame.text})
                    elif isinstance(frame, TranscriptionFrame):
                        memory.append({"role": "user", "content": frame.text})
                        await _agent_turn(call, memory, agent, tools, handlers, ended)
            if ended or "BYE" in marks or not said:
                break
    finally:
        for t in asyncio.all_tasks() - {asyncio.current_task()}:
            t.cancel()
    return call


async def _agent_turn(call: PracticeCall, memory, agent: ChatModel, tools, handlers, ended) -> None:
    for _ in range(4):  # a reply, plus the follow-ups after tool results
        r = agent.complete(memory, tools)
        names = tuple(n for _, n, _ in r.tool_calls)
        if r.text or names:
            spoken = await _as_spoken(r.text) if r.text else ""
            call.turns.append(Turn("agent", spoken, written=r.text, tools=names))
        msg: dict[str, Any] = {"role": "assistant", "content": r.text}
        if names:
            msg["tool_calls"] = [{"id": i, "type": "function", "function": {"name": n, "arguments": json.dumps(a, ensure_ascii=False)}} for i, n, a in r.tool_calls]
        memory.append(msg)
        for i, name, args in r.tool_calls:
            result = await handlers[name](args) if name in handlers else {"ok": False, "note": "There is no such tool."}
            memory.append({"role": "tool", "tool_call_id": i, "content": json.dumps(result, ensure_ascii=False)})
        if ended or not names:
            return
