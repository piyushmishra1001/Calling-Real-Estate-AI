"""The closer: approved plans only, always says it is an AI, and can only REQUEST a payment link."""
from unittest.mock import AsyncMock

import pytest
from pydantic import ValidationError

import app.bot as bot
from app.guard import ai_disclosure, intro_after_confirmation, template_fits, who_is_calling, with_ai_disclosure
from app.prompt import build_system_prompt
from app.session import CallSession, Training
from app.tools import CallState, make_handlers, tool_specs
from pipecat.frames.frames import TranscriptionFrame, TTSSpeakFrame
from pipecat.processors.frame_processor import FrameDirection
from tests.test_validator_unchanged import LANGS, GOLDEN, _call, _session, snapshot

PLANS = [{"name": "Starter", "price": "five rupees per minute", "description": "Pay as you go calling"},
         {"name": "Volume", "price": "four rupees fifty paise per minute", "description": "For ten thousand minutes a month"}]
CLOSER = {"agent_role": "closer", "plans": PLANS}


def closer(language="en-IN", industry="finance", **over) -> CallSession:
    return _session(industry, language, over.pop("agent", "riya"), over.pop("trained", False), **{**CLOSER, **over})


async def test_closer_without_a_plan_is_exactly_the_validator():
    import json
    assert await snapshot(agent_role="closer", plans=[]) == json.loads(GOLDEN.read_text())


async def test_validator_with_saved_plans_is_still_exactly_the_validator():
    import json
    assert await snapshot(agent_role="validator", plans=PLANS) == json.loads(GOLDEN.read_text())


def test_at_most_three_complete_plans():
    with pytest.raises(ValidationError):
        closer(plans=PLANS * 2)
    with pytest.raises(ValidationError):
        closer(plans=[{"name": "A", "price": "", "description": "x"}])


@pytest.mark.parametrize("industry", ["finance", "retail", "real_estate", "collections"])
def test_closer_prompt_has_plans_and_keeps_every_safety_rule(industry):
    p, v = build_system_prompt(closer(industry=industry)), build_system_prompt(_session(industry, "en-IN", "riya", False))
    assert "APPROVED PLANS" in p and '"Starter". Price, say exactly these words: "five rupees per minute"' in p and "You are a closer" in p
    assert "lead validator" not in p and "Do not say you are an AI assistant unless" not in p
    assert "If they ask for a discount" in p and "No pressure" in p and "ask for the decision clearly, one time" in p
    assert "Never say a link was sent" in p and "MAIN next step is a SITE VISIT" not in p and "the main next step is a demo" not in p
    rules = [x for x in v.split("RULES:\n", 1)[1].splitlines() if x[:2] in ("1.", "2.", "3.", "4.", "5.", "7.", "8.")]
    assert len(rules) == 7 and all(r in p for r in rules)  # the shared rules are word for word the same
    for block in ("LISTENING SOUNDS AND NOISE", "HOW TO SPEAK", "NAME RULE"):
        assert next(x for x in v.splitlines() if x.startswith(block)) in p


@pytest.mark.parametrize("language", LANGS)
@pytest.mark.parametrize("agent", ["riya", "arjun"])
def test_closer_says_it_is_an_ai_in_the_language_of_the_call(language, agent):
    sentence = ai_disclosure(language)
    assert "AI" in sentence and "{" not in sentence and sentence in __import__("app.guard", fromlist=["_SAY"])._SAY[language]["ask_identity"]
    for s in (closer(language, agent=agent), closer(language, agent=agent, trained=True)):  # the trained one has an English first line
        line = bot.intro_text(s, language)
        spoken = bot.personalise(sentence, bot.get_persona(agent))
        assert line.count(spoken) == 1 and line.index(spoken) > 0 and line.endswith("?")
        if language != "en-IN":
            assert "Good time" not in line and "I'm" not in line  # never two languages in one line
        assert spoken in bot.opening_text(s.model_copy(update={"customer_name": "Guest"}))
        assert "AI" not in bot.opening_text(s)  # the name check itself stays short
    assert "AI" not in bot.intro_text(_session("finance", language, agent, False), language)


@pytest.mark.parametrize("language", LANGS)
def test_closer_on_an_inbound_call_says_it_is_an_ai_in_the_language_of_the_greeting(language):
    s = closer(language, inbound=True, customer_name="")
    line, said = bot.opening_text(s), [x for x in LANGS if ai_disclosure(x) in bot.opening_text(s)]
    assert said == [language if language in ("hi-IN", "mr-IN") else "en-IN"] and line.endswith("?")
    p = build_system_prompt(s)
    assert "the customer called YOU" in p and "That greeting also said you are an AI voice assistant" in p and "APPROVED PLANS" in p


async def test_an_inbound_caller_goes_straight_to_the_model_after_the_greeting():
    assert await _hear(closer(inbound=True, customer_name=""), "what does it cost?") == [("model", "what does it cost?")]


def test_closer_offers_only_open_times_too():
    p = build_system_prompt(closer(open_windows={"2026-12-08": [["09:00", "10:00"]]}))
    assert "Offer and accept ONLY start times inside these ranges" in p and "Tuesday 08 December" in p


def test_owners_own_first_line_is_kept_when_it_matches_the_call_language():
    own = {"en-IN": "Hi {name}, Riya here from {company}. What were you looking for?", "hi-IN": "नमस्ते {name}, मैं {company} से रिया। आप क्या ढूंढ रहे थे?",
           "mr-IN": "नमस्कार {name}, मी {company} कडून रिया बोलत आहे. तुम्हाला काय हवे आहे?", "ta-IN": "வணக்கம் {name}, நான் ரியா. என்ன தேவை?"}
    for lang, t in own.items():
        line = intro_after_confirmation(language=lang, project="Orbit", customer_name="Asha", brand="Acme", template=t, disclose_ai=True)
        assert line.split(" ")[0] == t.split(" ")[0] and ai_disclosure(lang) in line and line.endswith("?")
        for other in own:
            assert template_fits(t, other) == (other == lang)
    assert not template_fits("Namaste {name}, main Riya bol rahi hoon {company} se. Kya baat ho sakti hai?", "en-IN")


def test_disclosure_is_placed_sensibly_for_any_custom_line():
    ai = ai_disclosure("en-IN")
    assert with_ai_disclosure("Is this Dr. Rao's office?", "en-IN") == f"{ai} Is this Dr. Rao's office?"
    assert with_ai_disclosure("Hi, Riya here.", "en-IN") == f"Hi, Riya here. {ai}"
    assert with_ai_disclosure(f"Hi. {ai} Good time?", "en-IN").count(ai) == 1


async def _hear(session, *texts):
    """Real SafetyGuard, with what it pushes captured instead of spoken."""
    out = []
    g = bot.SafetyGuard(session, CallState(), AsyncMock(), AsyncMock())

    async def push(frame, direction=FrameDirection.DOWNSTREAM):
        out.append(frame)
    g.push_frame = push
    for t in texts:
        await g.process_frame(TranscriptionFrame(t, "u", "t"), FrameDirection.DOWNSTREAM)
    return [("say" if isinstance(f, TTSSpeakFrame) else "model", f.text) for f in out]


async def test_the_model_never_speaks_before_the_ai_sentence():
    yes = await _hear(closer(), "yes")
    assert [k for k, _ in yes] == ["say"] and ai_disclosure("en-IN") in yes[0][1]
    other = await _hear(closer(), "yes but what is the price", "ok tell me")
    assert other == [("say", "I'm Riya, calling from Acme. " + ai_disclosure("en-IN")), ("model", "yes but what is the price"), ("model", "ok tell me")]  # once only
    assert await _hear(_session("finance", "en-IN", "riya", False), "yes but what is the price") == [("model", "yes but what is the price")]


@pytest.mark.parametrize("language", LANGS)
def test_who_is_calling_has_the_company_and_the_ai_sentence_but_no_question(language):
    line = who_is_calling(language, "Acme")
    assert "Acme" in line and ai_disclosure(language) in line and "?" not in line and "{" not in line


async def test_payment_link_tool_exists_only_for_a_closer_and_only_for_approved_plans():
    tools, _ = await _call(closer())
    spec = next(t for t in tools if t["name"] == "request_payment_link")
    assert spec["properties"] == {"plan": {"type": "string", "enum": ["Starter", "Volume"], "description": "The plan the customer agreed to"}}
    assert "clearly said yes" in spec["description"]
    for s in (_session("finance", "en-IN", "riya", False), closer(plans=[])):
        assert "request_payment_link" not in [t["name"] for t in tool_specs(s)] and "request_payment_link" not in make_handlers(s, CallState(), None, None)


async def test_payment_link_request_is_reported_once_without_any_amount():
    events, state = AsyncMock(), CallState()
    events.send.return_value = True
    h = make_handlers(closer(), state, events, AsyncMock())["request_payment_link"]
    assert (await h({"plan": "Gold"}))["ok"] is False and events.send.await_count == 0
    r = await h({"plan": "starter", "amount": 1, "price": "one rupee"})
    assert r["status"] == "requested" and "Never say it was sent" in r["note"]
    assert events.send.await_args.args[0] == {"call_id": "c", "org_id": "o", "lead_id": "l", "project_id": "p", "type": "payment_link_requested", "plan": "Starter"}
    assert (await h({"plan": "Starter"}))["ok"] is True and (await h({"plan": "Volume"}))["ok"] is False
    assert events.send.await_count == 1
    state.customer_spoke = True
    assert state.outcome() == "interested"


async def test_an_unsaved_or_refused_request_is_never_presented_as_done():
    events, state = AsyncMock(), CallState()
    events.send.return_value = False
    h = make_handlers(closer(), state, events, AsyncMock())["request_payment_link"]
    r = await h({"plan": "Starter"})
    assert r["ok"] is False and "not saved" in r["note"] and state.payment_link_requested is None
    for flag in ("opted_out", "not_interested", "wrong_number"):
        events.send.reset_mock()
        refused = CallState(**{flag: True})
        assert (await make_handlers(closer(), refused, events, AsyncMock())["request_payment_link"]({"plan": "Starter"}))["ok"] is False
        events.send.assert_not_awaited()


def test_the_closer_survives_the_signed_token_and_old_apps_still_work():
    from app.session import SignedSessions
    s = closer()
    assert SignedSessions().take("k", SignedSessions().issue("k", s)) == s
    old = s.model_dump(exclude={"agent_role", "plans"})
    assert CallSession.model_validate(old).is_closer is False
