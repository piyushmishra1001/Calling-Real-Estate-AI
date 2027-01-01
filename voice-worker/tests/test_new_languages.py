import pytest

from app.guard import decide, intro_after_confirmation, opening_line
from app.persona import get_persona, personalise
from app.session import CallSession

NEW = ["ta-IN", "te-IN", "ml-IN", "pa-IN", "od-IN", "as-IN", "ne-IN"]


@pytest.mark.parametrize("lang", NEW)
def test_lines_exist_in_the_language(lang):
    named = opening_line(language=lang, company="C", project="Aikya Heights", customer_name="Piyush")
    assert "Piyush" in named and "Hello" not in named
    cold = opening_line(language=lang, company="C", project="Aikya Heights")
    assert "Aikya Heights" in cold and "Hello" not in cold
    assert "Thanks" not in intro_after_confirmation(language=lang, project="Aikya Heights", customer_name="Piyush")
    d = decide("do not call me again", language=lang, company="X")
    assert d and d.intent == "opt_out" and d.end_call and "Sorry" not in d.say


def test_persona_name_swapped_in_new_scripts():
    assert "மீரா" in personalise("நான் ரியா", get_persona("meera"))
    assert "ਅਰਜੁਨ" in personalise("ਮੈਂ ਰੀਆ", get_persona("arjun"))


def test_session_accepts_new_codes():
    fields = CallSession.model_fields["language"]
    for lang in NEW:
        assert lang in str(fields.annotation)


def test_plivo_only_speaks_languages_verified_on_the_account_everything_else_goes_to_the_next_engine():
    # Gujarati and Assamese dropped live calls ("Plivo has no female ... voice for this account"), so by default only Hindi and English use Koyal.
    from app import plivo_tts
    assert plivo_tts.SUPPORTED == {"hi", "en"}
    for short in ("gu", "as", "mr", "pa", "or", "ne", "ml"):
        assert short not in plivo_tts.SUPPORTED
    assert plivo_tts.lang_code("od-IN") == "od" or plivo_tts.lang_code("od-IN") == "hi"


def test_early_morning_call_never_calls_todays_slots_over_and_reads_small_hours_as_pm():
    from datetime import datetime
    from zoneinfo import ZoneInfo
    from app.prompt import _slot_rule
    from types import SimpleNamespace
    t = SimpleNamespace(hours_start=10, hours_end=19, cutoff_minutes=17 * 60 + 30)
    text = _slot_rule(datetime(2026, 12, 28, 1, 13, tzinfo=ZoneInfo("Asia/Kolkata")), t)
    assert "EARLY MORNING" in text and "NOT over" in text
    assert "means the afternoon" in text and "never say that time is over" in text
    day = _slot_rule(datetime(2026, 12, 28, 11, 0, tzinfo=ZoneInfo("Asia/Kolkata")), t)
    assert "EARLY MORNING" not in day


def test_every_language_has_a_working_engine_route(monkeypatch):
    # Hindi/English may use Plivo Koyal; every other language must reach Navana or Sarvam, and Sarvam never gets Assamese/Nepali codes it rejects.
    from app import plivo_tts, navana_tts
    from app.speech_cache import sarvam_language
    assert sarvam_language("as-IN") == "bn-IN" and sarvam_language("ne-IN") == "hi-IN" and sarvam_language("gu-IN") == "gu-IN"
    for short in ("mr", "kn", "gu", "bn", "ta", "te", "ml", "pa", "or", "as", "ne"):
        assert short not in plivo_tts.SUPPORTED


def test_no_language_opens_in_english_unless_it_is_english():
    from app.guard import opening_line, intro_after_confirmation, decide
    langs = ("hi-IN", "mr-IN", "gu-IN", "kn-IN", "bn-IN", "ta-IN", "te-IN", "ml-IN", "pa-IN", "od-IN", "as-IN", "ne-IN")
    for lang in langs:
        for name in ("Piyush", None):
            line = opening_line(language=lang, company="X", project="P", customer_name=name)
            assert not line.startswith(("Hello", "Thanks")), (lang, line)
        assert not intro_after_confirmation(language=lang, project="P", customer_name="Piyush").startswith("Thanks"), lang
        assert "Goodbye" not in decide("don't call me again", language=lang, company="X").say, lang
