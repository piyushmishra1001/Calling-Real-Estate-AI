from app.guard import classify, decide, devanagari_language, is_affirmative, is_greeting_only, is_repeat_request, opening_line, intro_after_confirmation
from app.persona import get_persona, personalise
from app.prompt import build_system_prompt


def test_marathi_opening_with_and_without_name():
    named = opening_line(language="mr-IN", company="Krushi Mitra", project="Krushi Mitra", customer_name="Ramesh Patil")
    assert "रमेश" not in named and "Ramesh" in named and "बोलत आहे का" in named
    anon = opening_line(language="mr-IN", company="Krushi Mitra", project="Krushi Mitra")
    assert "नमस्कार" in anon and "Krushi Mitra" in anon
    assert "आत्ता" in intro_after_confirmation(language="mr-IN", project="Krushi Mitra", customer_name="Ramesh")


def test_marathi_opening_for_arjun_uses_his_name():
    line = personalise(opening_line(language="mr-IN", company="X", project="X"), get_persona("arjun"))
    assert "अर्जुन" in line and "रिया" not in line


def test_marathi_intents():
    assert classify("मला पुन्हा फोन करू नका") == "opt_out"
    assert classify("हा चुकीचा नंबर आहे") == "wrong_number"
    assert classify("मला रस नाही") == "not_interested"
    assert classify("तुम्ही माणूस आहात का") == "ask_identity"
    d = decide("पुन्हा कॉल करू नका", language="mr-IN", company="X")
    assert d and d.end_call and "क्षमस्व" in d.say
    assert classify("शेतीसाठी काय योजना आहे") is None


def test_marathi_yes_greeting_and_repeat():
    for w in ("हो", "होय", "हो, बोला", "बरोबर"):
        assert is_affirmative(w), w
    assert is_greeting_only("नमस्कार")
    assert is_repeat_request("काय?")
    assert not is_repeat_request("किंमत काय आहे")  # a real question is never a "sorry?"


def test_devanagari_language_marathi_vs_hindi():
    assert devanagari_language("मला माहिती हवी आहे", "", "hi-IN") == "mr-IN"
    assert devanagari_language("मुझे जानकारी चाहिए", "hi-IN", "mr-IN") == "hi-IN"
    assert devanagari_language("ठीक", "mr-IN", "hi-IN") == "mr-IN"
    assert devanagari_language("ठीक है", "", "mr-IN") == "mr-IN"
    assert devanagari_language("ठीक है", "", "en-IN") == "hi-IN"
