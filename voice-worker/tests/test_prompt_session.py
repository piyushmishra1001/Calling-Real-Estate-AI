import pytest
from app.prompt import KnowledgeBaseNotApproved, build_system_prompt
from app.session import CallSession, SessionStore


def test_prompt_contains_only_approved_facts_and_hard_rules(session):
    p = build_system_prompt(session)
    assert "Powai, Mumbai" in p and "December 2027" in p and "one covered parking" in p
    assert "AI" in p and "claim to be human" in p
    assert "A visit request is not a confirmed booking" in p
    assert "Do not make up" in p


def test_refuses_unapproved_knowledge_base(session):
    draft = session.model_copy(update={"kb_status": "draft"})
    with pytest.raises(KnowledgeBaseNotApproved):
        build_system_prompt(draft)


def test_prompt_does_not_leak_other_fields(session):
    # Only the fields on CallSession can reach the prompt; there is no phone number or email on it at all.
    assert not hasattr(session, "phone") and not hasattr(session, "email")


def test_session_store_is_single_use_and_expires(session, monkeypatch):
    store = SessionStore(ttl_seconds=10)
    store.put("t", session)
    assert store.take("t") == session
    assert store.take("t") is None  # single use
    import app.session as mod
    base = [1000.0]
    monkeypatch.setattr(mod.time, "monotonic", lambda: base[0])
    store.put("t2", session)
    base[0] += 11
    assert store.take("t2") is None  # expired


def test_signed_token_works_across_instances_and_cannot_be_forged():
    from app.session import SignedSessions
    sess = CallSession(call_id="c", org_id="o", lead_id="l", project_id="p", customer_name="A", company_name="C",
                       project_name="P", kb_status="approved", facts={"a": "b"})
    issuer, other_instance = SignedSessions(300), SignedSessions(300)
    tok = issuer.issue("secret", sess)
    assert other_instance.take("secret", tok).facts == {"a": "b"}  # a different instance accepts it
    assert other_instance.take("secret", tok) is None  # second use on the same instance refused
    assert SignedSessions(300).take("wrong", tok) is None  # wrong secret
    payload, mac = tok.rsplit(".", 1)
    assert SignedSessions(300).take("secret", payload + "x." + mac) is None  # edited payload
    assert SignedSessions(-1).take("secret", SignedSessions(-1).issue("secret", sess)) is None  # expired


def test_non_property_prompt_is_product_specific(session):
    generic = session.model_copy(update={"industry": "education", "client_brand": "Example Academy", "project_name": "ACCA", "facts": {"product_information": "Evening classes"}, "faqs": []})
    prompt = build_system_prompt(generic)
    assert "Example Academy" in prompt and "ACCA" in prompt and "Evening classes" in prompt
    assert "Powai, Mumbai" not in prompt and "December 2027" not in prompt
    assert "Never call property qualification or site-visit tools" in prompt
    assert "request_callback" in prompt


def test_prompt_pitches_only_the_selected_project_name(session):
    for industry in ("real_estate", "other"):
        p = build_system_prompt(session.model_copy(update={"industry": industry, "client_brand": "Some Other Brand"}))
        assert "NAME RULE" in p and session.project_name in p
        assert "Some Other Brand" in p  # brand is the company Riya speaks for


def test_prompt_is_a_validator_that_offers_today_or_tomorrow_by_time(session):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    tz = ZoneInfo("Asia/Kolkata")
    morning = build_system_prompt(session, now=datetime(2026, 12, 7, 11, 0, tzinfo=tz))
    evening = build_system_prompt(session, now=datetime(2026, 12, 7, 20, 30, tzinfo=tz))
    assert "Would a brief discussion today suit you?" in morning and "offer TODAY" in morning
    assert "Would tomorrow work for a brief discussion?" in evening and "9 AM to 9 PM" in evening and "offer TOMORROW" in evening
    for p in (morning, evening):
        assert "consultative salesperson" in p and "not a meeting-booking bot" in p
        assert "Do not say you are an AI assistant unless the customer asks" in p
        assert "NOISE AND INTERRUPTIONS" in p


def test_answer_questions_before_scheduling_and_never_repeat_the_slot_prompt(session):
    p = build_system_prompt(session)
    assert "Google Meet or a phone call" in p and "SCHEDULE only with clear agreement" in p
    assert "Never ask the same scheduling question in consecutive turns" in p
    assert "answer with useful, new approved information" in p
    assert "THE SLOT IS MANDATORY" not in p
    assert 'say "we", "our"' in p and "ONE question per turn" in p and "Short does not mean empty" in p


def test_partner_training_shapes_the_prompt_but_stays_below_the_rules(session):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    from app.session import Training
    t = Training(tone_notes="calm and brief", dos="ask the need first", donts="never quote percentages",
                 pricing_reply="Our team handles pricing, which slot suits you?", meeting_options="a Zoom call",
                 hours_start=9, hours_end=18, cutoff_minutes=16 * 60,
                 examples=[{"customer": "what are the fees?", "riya": "My team will walk you through it."}])
    now = datetime(2026, 12, 7, 16, 30, tzinfo=ZoneInfo("Asia/Kolkata"))
    p = build_system_prompt(session.model_copy(update={"training": t}), now=now)
    assert "BUSINESS TRAINING" in p and "calm and brief" in p and "never quote percentages" in p
    assert "Our team handles pricing, which slot suits you?" in p
    assert 'Customer: "what are the fees?" -> You: "My team will walk you through it."' in p
    assert "9 AM to 6 PM" in p and "offer TOMORROW" in p  # 4:30 PM is after this project's 4 PM cut-off
    assert p.index("BUSINESS TRAINING") < p.index("RULES:") and "never overrides the RULES" in p


def test_untrained_prompt_has_no_training_block_and_custom_intro_is_used(session):
    from app.guard import intro_after_confirmation
    assert "BUSINESS TRAINING" not in build_system_prompt(session)
    line = intro_after_confirmation(language="en-IN", project="RevX Club", customer_name="Mahesh Kumar", brand="Vinayak",
                                    template="Hi {name}, Riya from {company} about {project}. {oops}")
    assert line == "Hi Mahesh, Riya from Vinayak about RevX Club. {oops}"


def test_personas_speak_their_own_name_voice_and_grammar():
    from app.persona import get_persona, personalise
    from app.prompt import build_system_prompt
    s = CallSession(call_id="c", org_id="o", lead_id="l", project_id="p", customer_name="A", company_name="C",
                    project_name="P", kb_status="approved", facts={"a": "b"}, agent="arjun")
    p = build_system_prompt(s)
    assert "You are Arjun" in p and "Riya" not in p and "masculine" in p
    m = personalise("नमस्ते, मैं रिया बोल रही हूँ और मदद कर सकती हूँ", get_persona("arjun"))
    assert "अर्जुन" in m and "रहा हूँ" in m and "सकता" in m and "रिया" not in m
    assert personalise("I'm Riya", get_persona("meera")) == "I'm Meera"
    assert personalise("I'm Riya", get_persona("riya")) == "I'm Riya"
    assert get_persona("nobody").key == "riya"


def test_new_languages_are_accepted_and_prompted():
    from app.prompt import build_system_prompt
    for code, name in (("mr-IN", "Marathi"), ("kn-IN", "Kannada"), ("gu-IN", "Gujarati"), ("bn-IN", "Bengali")):
        s = CallSession(call_id="c", org_id="o", lead_id="l", project_id="p", customer_name="A", company_name="C",
                        project_name="P", kb_status="approved", facts={"a": "b"}, language=code)
        assert f"best served in {name}" in build_system_prompt(s)


def test_metering_counts_units_and_never_invents_a_rate():
    from app.metering import Usage, summarise
    u = Usage(tts_chars=20000, llm_in_tokens=2_000_000, llm_out_tokens=500_000)
    none = summarise(u, 120, env_rate=lambda n: None)
    assert none["tts_chars"] == 20000 and none["stt_seconds"] == 120
    assert none["stt_cost_inr"] is None and none["tts_cost_inr"] is None and none["llm_cost_inr"] is None
    rates = {"RATE_STT_INR_PER_HOUR": 30.0, "RATE_TTS_INR_PER_10K_CHARS": 15.0, "RATE_LLM_INR_PER_1M_INPUT_TOKENS": 10.0, "RATE_LLM_INR_PER_1M_OUTPUT_TOKENS": 20.0}
    got = summarise(u, 3600, env_rate=rates.get)
    assert got["stt_cost_inr"] == 30.0 and got["tts_cost_inr"] == 30.0 and got["llm_cost_inr"] == 30.0


def test_prompt_offers_only_open_times_when_the_app_sends_them(session):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    s = session.model_copy(update={"open_windows": {"2027-01-03": [["09:00", "10:00"], ["12:00", "20:30"]]}})
    p = build_system_prompt(s, now=datetime(2027, 1, 2, 10, 0, tzinfo=ZoneInfo("Asia/Kolkata")))
    assert "OPEN TIMES" in p and "Sunday 03 January" in p and "9 AM to 10 AM" in p and "12 PM to 8:30 PM" in p
    assert "Offer and accept ONLY start times inside these ranges" in p
    assert "availability is not calendar-verified" not in p
    plain = build_system_prompt(session, now=datetime(2027, 1, 2, 10, 0, tzinfo=ZoneInfo("Asia/Kolkata")))
    assert "OPEN TIMES" not in plain and "availability is not calendar-verified" in plain


def test_inbound_call_greets_and_never_says_it_is_calling(session):
    from datetime import datetime
    from zoneinfo import ZoneInfo
    from app.bot import opening_text
    s = session.model_copy(update={"inbound": True, "customer_name": ""})
    assert opening_text(s).startswith("Thank you for calling") and "How can I help" in opening_text(s)
    hi = s.model_copy(update={"language": "hi-IN"})
    assert "स्वागत" in opening_text(hi)
    p = build_system_prompt(s, now=datetime(2027, 1, 2, 10, 0, tzinfo=ZoneInfo("Asia/Kolkata")))
    assert "the customer called YOU" in p and 'Hello! Is it' not in p
