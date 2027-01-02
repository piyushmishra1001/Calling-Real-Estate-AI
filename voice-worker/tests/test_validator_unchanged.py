"""The validator must be byte-for-byte what it was before the closer existed.

tests/golden/validator_baseline.json was made from main at 85f1077 (no closer code in it) by running this file there:
    python -m tests.test_validator_unchanged write
Each entry is a hash of the system prompt, the tools given to the model, the spoken lines and the final report for one setup.
If a deliberate change to the validator is made later, regenerate the file in that same change.
"""
import asyncio
import hashlib
import itertools
import json
import sys
from datetime import datetime
from pathlib import Path
from unittest.mock import MagicMock
from zoneinfo import ZoneInfo

import app.bot as bot
from app.config import Settings
from app.guard import decide
from app.prompt import build_system_prompt
from app.session import CallSession, Training
from app.tools import CallState, make_handlers

GOLDEN = Path(__file__).parent / "golden" / "validator_baseline.json"
LANGS = ["en-IN", "hi-IN", "mr-IN", "kn-IN", "gu-IN", "bn-IN", "ta-IN", "te-IN", "ml-IN", "pa-IN", "od-IN", "as-IN", "ne-IN"]
IST = ZoneInfo("Asia/Kolkata")
TIMES = [datetime(2026, 12, 7, 1, 0, tzinfo=IST), datetime(2026, 12, 7, 11, 0, tzinfo=IST), datetime(2026, 12, 7, 18, 0, tzinfo=IST)]
TRAINED = Training(intro_line="Hi {name}, Riya from {company} about {project}. Good time?", tone_notes="calm", dos="ask first", donts="no jargon",
                   pricing_reply="My team will share pricing.", handover_line="Shall I arrange a call?", hours_start=9, hours_end=18, cutoff_minutes=960,
                   examples=[{"customer": "fees?", "riya": "My team will help."}])
FIELDS = [{"key": "need", "label": "Need", "ask": "what they need", "kind": "text"},
          {"key": "amount", "label": "Amount", "ask": "how much", "kind": "money"},
          {"key": "kind", "label": "Kind", "ask": "which kind", "kind": "select", "options": ["a", "b"]}]


def _h(x) -> str:
    return hashlib.sha256(json.dumps(x, ensure_ascii=False, sort_keys=True, default=str).encode()).hexdigest()


def _session(industry, language, agent, trained, **over) -> CallSession:
    extra = {} if industry == "real_estate" else {"capture_fields": FIELDS, "known_fields": {"city": "Pune"}, "appointment_noun": "Demo" if industry != "collections" else None}
    return CallSession(**{**dict(call_id="c", org_id="o", lead_id="l", project_id="p", customer_name="Asha Rao", company_name="Acme", project_name="Orbit",
                                 client_brand="Acme Pvt Ltd", language=language, agent=agent, industry=industry, kb_status="approved",
                                 facts={"product_information": "Calls leads. 500 sq ft."}, faqs=[{"q": "Hours?", "a": "All day."}],
                                 training=TRAINED if trained else Training()), **extra, **over})


class _Events:
    def __init__(self, *a, **k): self.sent = []
    async def send(self, e): self.sent.append(e); return True
    async def aclose(self): pass


async def _call(session) -> tuple[list, dict]:
    """Builds the real call pipeline (no network) and returns the tools the model is offered, and the final report."""
    class Runner:
        def __init__(self, **_): pass
        async def run(self, task): return None
    seen, events = [], _Events()
    real_runner, real_set = bot.PipelineRunner, bot.LLMContext.set_tools

    def capture(self, tools):
        seen.extend({"name": t.name, "description": t.description, "properties": t.properties, "required": t.required} for t in tools.standard_tools)
        return real_set(self, tools)
    bot.PipelineRunner, bot.LLMContext.set_tools = Runner, capture
    try:
        await bot.run_call(MagicMock(), "exotel", {"stream_id": "a", "call_id": "b"}, session, Settings("s", "u", "k", "anthropic", "m", "k", "", 300), events=events)
    finally:
        bot.PipelineRunner, bot.LLMContext.set_tools = real_runner, real_set
    return seen, events.sent[-1]


async def snapshot(**over) -> dict[str, str]:
    out = {}
    for industry, language, agent, trained in itertools.product(["real_estate", "finance", "retail", "collections"], LANGS, ["riya", "arjun", "meera"], [False, True]):
        s = _session(industry, language, agent, trained, **over)
        out[f"{industry}/{language}/{agent}/{'trained' if trained else 'default'}"] = _h({
            "prompts": [build_system_prompt(s, now=t) for t in TIMES], "opening": bot.opening_text(s), "intro": bot.intro_text(s, language),
            "no_name_opening": bot.opening_text(s.model_copy(update={"customer_name": "Guest"})),
            "safety": [decide(t, language=language, company="Orbit").say for t in ("don't call me", "wrong number", "not interested", "are you a robot")]})
    opened = {"2026-12-07": [["12:30", "20:30"]], "2026-12-08": [["09:00", "10:00"]]}
    for industry, language in itertools.product(["real_estate", "finance"], LANGS):
        s = _session(industry, language, "arjun", True, **{"open_windows": opened, **over})
        caller = s.model_copy(update={"inbound": True, "customer_name": ""})
        out[f"{industry}/{language}/open_times"] = _h([build_system_prompt(s, now=t) for t in TIMES])
        out[f"{industry}/{language}/inbound"] = _h([bot.opening_text(caller), *(build_system_prompt(caller, now=t) for t in TIMES)])
    for industry in ("real_estate", "finance", "collections"):
        s = _session(industry, "en-IN", "riya", False, **over)
        tools, report = await _call(s)
        out[f"tools/{industry}"], out[f"report/{industry}"] = _h(tools), _h(report)
        out[f"handlers/{industry}"] = _h(sorted(make_handlers(s, CallState(), _Events(), None)))
    return out


async def test_validator_is_identical_to_main_before_the_closer():
    assert await snapshot() == json.loads(GOLDEN.read_text())


if __name__ == "__main__" and sys.argv[1:] == ["write"]:
    GOLDEN.parent.mkdir(exist_ok=True)
    GOLDEN.write_text(json.dumps(asyncio.run(snapshot()), indent=0, sort_keys=True) + "\n")
