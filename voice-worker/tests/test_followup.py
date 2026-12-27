"""Call backs and reminder calls: the opening, the instructions, and only recording times that can really be kept."""
from datetime import datetime
from unittest.mock import AsyncMock

import pytest

from app.bot import intro_text
from app.followup import IST, check_time, spoken_when
from app.prompt import build_system_prompt
from app.tools import CallState, make_handlers

NOW = datetime(2026, 12, 28, 11, 0, tzinfo=IST)


def test_spoken_time_reads_naturally():
    assert spoken_when(datetime(2026, 12, 28, 15, 0, tzinfo=IST), "en-IN", NOW) == "today at 3 PM"
    assert spoken_when(datetime(2026, 12, 29, 11, 30, tzinfo=IST), "en-IN", NOW) == "tomorrow at 11:30 AM"
    assert spoken_when(datetime(2026, 12, 31, 12, 0, tzinfo=IST), "en-IN", NOW) == "on Thursday, 31 December at 12 PM"
    assert spoken_when(datetime(2026, 12, 28, 15, 0, tzinfo=IST), "hi-IN", NOW) == "आज दोपहर 3 बजे"
    assert spoken_when(datetime(2026, 12, 29, 17, 30, tzinfo=IST), "mr-IN", NOW) == "उद्या संध्याकाळी 5:30 वाजता"


def test_first_call_is_unchanged(session):
    assert "calling about your Sunrise Heights enquiry" in intro_text(session, "en-IN")
    assert "THE CALL SO FAR" in build_system_prompt(session, NOW)


def test_callback_says_they_asked_for_it_and_ignores_the_first_call_script(session):
    s = session.model_copy(update={"call_purpose": "callback", "purpose_note": "Busy, wants pricing", "training": session.training.model_copy(update={"intro_line": "SCRIPT"})})
    line = intro_text(s, "en-IN")
    assert "asked me to call back" in line and "SCRIPT" not in line
    p = build_system_prompt(s, NOW)
    assert "THIS IS A CALL BACK" in p and "Busy, wants pricing" in p and "THE CALL SO FAR" not in p


@pytest.mark.parametrize("lang,word", [("en-IN", "reminder"), ("hi-IN", "याद दिलाने"), ("mr-IN", "आठवण")])
def test_reminder_names_the_time(session, lang, word):
    s = session.model_copy(update={"call_purpose": "reminder", "appointment_at": "2026-12-30T09:30:00+00:00"})
    line = intro_text(s, lang)
    assert word in line and "3" in line
    assert "SHORT REMINDER CALL" in build_system_prompt(s, NOW)


def test_male_agent_and_other_languages(session):
    s = session.model_copy(update={"call_purpose": "callback", "agent": "arjun"})
    assert "Arjun" in intro_text(s, "en-IN") and "अर्जुन" in intro_text(s, "hi-IN")
    assert intro_text(s, "ta-IN") == ""  # the model opens in Tamil instead of an English line


def test_times_that_cannot_be_kept_are_refused():
    ok = lambda d, t, a=True: check_time(d, t, agent_calls=a, now=NOW)
    assert ok("2026-12-28", "17:00") is None
    assert "passed" in ok("2026-12-28", "09:00")
    assert "9 AM" in ok("2026-12-28", "22:00") and ok("2026-12-28", "22:00", False) is None
    assert "YYYY" in ok("tomorrow", "5 PM")
    assert "60 days" in ok("2027-12-28", "17:00")


async def _ask(session, auto, **args):
    s, state, events = session.model_copy(update={"auto_callback": auto}), CallState(), AsyncMock()
    events.send.return_value = True
    r = await make_handlers(s, state, events, AsyncMock())["request_callback"]({"reason": "Busy", **args})
    return r, state, events


@pytest.mark.asyncio
async def test_call_later_sends_the_exact_time_and_promises_only_when_switched_on(session):
    day = {"kind": "agent_call_later", "date": datetime.now(IST).replace(year=datetime.now(IST).year).strftime("%Y-%m-%d"), "time": "17:00"}
    from datetime import timedelta
    day["date"] = (datetime.now(IST) + timedelta(days=1)).strftime("%Y-%m-%d")
    r, _, events = await _ask(session, True, **day)
    assert r["status"] == "scheduled"
    sent = events.send.call_args.args[0]
    assert sent["kind"] == "agent_call_later" and sent["date"] == day["date"] and sent["time"] == "17:00"
    r, _, _ = await _ask(session, False, **day)
    assert r["status"] == "requested"


@pytest.mark.asyncio
async def test_call_later_without_a_time_asks_for_one(session):
    r, state, events = await _ask(session, True, kind="agent_call_later")
    assert r["ok"] is False and state.callback_requested is None
    events.send.assert_not_called()
    r, _, _ = await _ask(session, True, kind="team_meeting", preferred_time="sometime next week")
    assert r["ok"] is True


@pytest.mark.asyncio
async def test_cancelled_meeting_is_reported(session):
    r, _, events = await _ask(session, True, kind="cancel_meeting")
    assert r["status"] == "cancelled" and events.send.call_args.args[0]["kind"] == "cancel_meeting"
