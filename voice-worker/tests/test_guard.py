import pytest
from app.guard import classify, decide, opening_line


@pytest.mark.parametrize("text,intent", [
    ("please don't call me again", "opt_out"),
    ("stop calling me", "opt_out"),
    ("mujhe call mat karo", "opt_out"),
    ("band karo ye calls", "opt_out"),
    ("मुझे कॉल मत करो", "opt_out"),
    ("फोन मत करना", "opt_out"),
    ("this is a wrong number", "wrong_number"),
    ("galat number hai", "wrong_number"),
    ("गलत नंबर है", "wrong_number"),
    ("I'm not interested", "not_interested"),
    ("interested nahi hoon", "not_interested"),
    ("रुचि नहीं है", "not_interested"),
    ("are you a robot?", "ask_identity"),
    ("kaun bol raha hai", "ask_identity"),
    ("क्या आप रोबोट हो", "ask_identity"),
])
def test_classifies_safety_intents(text, intent):
    assert classify(text) == intent


@pytest.mark.parametrize("text", ["tell me about the price", "2 BHK please", "yes tomorrow works", "haan ji", "", "   "])
def test_normal_speech_is_left_to_the_model(text):
    assert classify(text) is None


def test_opt_out_beats_other_intents():
    assert classify("I'm not interested, don't call me again") == "opt_out"


def test_opt_out_ends_the_call_and_identity_does_not():
    d = decide("don't call me", language="en-IN", company="Sunrise Realty")
    assert d and d.end_call and "won't call you again" in d.say
    i = decide("are you a bot", language="en-IN", company="Sunrise Realty")
    assert i and not i.end_call and "not a person" in i.say and "Sunrise Realty" in i.say


def test_hindi_replies_are_used_for_hindi_calls():
    d = decide("call mat karo", language="hi-IN", company="Sunrise Realty")
    assert d and "कॉल नहीं करूँगी" in d.say


def test_opening_introduces_riya_from_project_without_announcing_ai():
    for language in ("en-IN", "hi-IN"):
        line = opening_line(language=language, company="X", project="Y")
        assert "Y" in line and "AI" not in line


def test_named_opening_is_just_a_short_identity_check():
    line = opening_line(language="en-IN", company="X", project="Y", customer_name="Mahesh Kumar")
    assert line == "Hello! Is it Mahesh?" and len(line) < 25


def test_asked_directly_riya_admits_she_is_an_ai():
    d = decide("are you a robot?", language="en-IN", company="Sunrise")
    assert d and "AI" in d.say and "Sunrise" in d.say


def test_confirmation_intro_is_fixed_and_names_only_the_project():
    from app.guard import intro_after_confirmation, is_affirmative, opening_asks_identity
    line = intro_after_confirmation(language="en-IN", project="Sunrise Heights", customer_name="Mahesh Kumar")
    assert "Mahesh" in line and "Kumar" not in line and "Sunrise Heights" in line and "AI" not in line
    branded = intro_after_confirmation(language="en-IN", project="RevX Club", customer_name="Mahesh", brand="Vinayak")
    assert "from Vinayak" in branded and "RevX Club" in branded and "?" in branded and len(branded.split()) < 25
    assert opening_asks_identity("Mahesh") and not opening_asks_identity("Guest")
    for t in ["yes", "Yes, speaking", "haan ji", "हाँ बोलिए", "hello", "Yeah."]:
        assert is_affirmative(t), t
    for t in ["who is this", "wrong number", "yes but what is the price", "no"]:
        assert not is_affirmative(t), t


def test_opening_uses_project_not_account_owner():
    for language in ("en-IN", "hi-IN"):
        line = opening_line(language=language, company="Account Owner", project="Aikya Heights")
        assert "Account Owner" not in line
        assert "Aikya Heights" in line
        named = opening_line(language=language, company="Account Owner", project="Aikya Heights", customer_name="Rahul")
        assert "Rahul" in named and "Account Owner" not in named
        assert "Aikya Heights" not in named  # no enquiry details before identity confirmation


def test_backchannel_is_detected_but_real_answers_are_not():
    from app.guard import is_backchannel
    for t in ["hmm", "Hmm okay", "haa", "okay", "हम्म", "achha"]:
        assert is_backchannel(t), t
    for t in ["hmm what is the price", "yes I want a 2 BHK", "monday second half", "not interested"]:
        assert not is_backchannel(t), t


def test_company_is_spoken_without_legal_suffix_and_opening_names_riya_and_company():
    from app.guard import is_filler, spoken_company
    assert spoken_company("Aikya Realty Private Limited") == "Aikya Realty"
    assert spoken_company("Vinayak Pvt. Ltd.") == "Vinayak"
    line = opening_line(language="en-IN", company="X", project="Aikya Heights", customer_name="Piyush Mishra", brand="Aikya Realty Private Limited")
    assert line == "Hello! Is it Piyush?"
    assert "Aikya Heights" not in line
    for t in ["hmm", "Hmm.", "uh", "हम्म"]:
        assert is_filler(t), t
    for t in ["haan", "okay", "yes", "hmm what price", "no"]:
        assert not is_filler(t), t


def test_units_are_spoken_in_full():
    from app.prompt import spoken_units
    assert spoken_units("1250 Sq. Ft carpet, 900 sq ft, 800sqft") == "1250 square feet carpet, 900 square feet, 800square feet"
    assert "square metres" in spoken_units("120 Sq. Mt.")


def test_voicemail_and_network_messages_are_machines_but_real_people_are_not():
    from app.guard import is_machine
    for t in ["Please leave a message after the tone", "The person you are calling is not available", "The number you have dialled is switched off",
              "Your call has been forwarded to voicemail", "press 1 for sales", "आपके द्वारा डायल किया गया नंबर अभी उपलब्ध नहीं है", "kripya beep ke baad sandesh chhod dijiye",
              "The subscriber is currently out of coverage"]:
        assert is_machine(t), t
    for t in ["Hello?", "yes speaking", "I'm not available right now, call me later", "haan boliye", "can you call me tomorrow", "I am busy", "mujhe do bedroom chahiye"]:
        assert not is_machine(t), t
