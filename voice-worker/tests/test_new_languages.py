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


def test_plivo_speaks_the_newer_indian_languages_but_not_malayalam():
    from app import plivo_tts
    for short in ("pa", "or", "as", "ne"):
        assert short in plivo_tts.SUPPORTED
    assert "ml" not in plivo_tts.SUPPORTED
    assert plivo_tts.lang_code("od-IN") == "or"
