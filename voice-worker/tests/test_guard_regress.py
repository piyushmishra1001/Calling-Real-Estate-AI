from app.guard import classify, is_greeting_only, is_affirmative


def test_phone_call_is_not_opt_out():
    for t in ["फोन कॉल", "ठीक है फोन कॉल पर बात करो", "I prefer a phone call", "phone call ok"]:
        assert classify(t) is None, t


def test_real_opt_outs_still_caught():
    for t in ["मुझे कॉल मत करो", "mujhe call mat karo", "please don't call me", "फोन न करें", "dobara call nahi"]:
        assert classify(t) == "opt_out", t


def test_bare_hello_is_greeting_not_confirmation_target():
    assert is_greeting_only("Hello?") and is_greeting_only("हेलो")
    assert not is_greeting_only("Yes, speaking") and not is_greeting_only("हाँ बोलिए")


def test_slot_rule_never_offers_a_time_in_the_past():
    from datetime import datetime
    from zoneinfo import ZoneInfo
    from app.prompt import _slot_rule

    class T:
        hours_start, hours_end = 10, 19

    r = _slot_rule(datetime(2026, 12, 20, 15, 31, tzinfo=ZoneInfo("Asia/Kolkata")), T)
    assert "today: 6 PM" in r and "10 AM and" not in r.split("Tomorrow")[0]
    assert "nothing left today" in _slot_rule(datetime(2026, 12, 20, 18, 10, tzinfo=ZoneInfo("Asia/Kolkata")), T)


def test_sorry_on_the_opening_asks_for_a_repeat_but_yes_does_not():
    from app.guard import is_repeat_request
    for t in ["Ye ye sorry.", "Sorry?", "what?", "pardon", "क्या?"]:
        assert is_repeat_request(t), t
    for t in ["Yes", "Yes speaking", "हाँ बोलिए", "Yes, sorry, speaking"]:
        assert not is_repeat_request(t), t


def test_slot_rule_accepts_the_customers_own_time():
    from datetime import datetime
    from zoneinfo import ZoneInfo
    from app.prompt import _slot_rule

    class T:
        hours_start, hours_end = 10, 19

    r = _slot_rule(datetime(2026, 12, 20, 12, 5, tzinfo=ZoneInfo("Asia/Kolkata")), T)
    assert "SUGGEST" in r and "ACCEPT" in r and "never answer that only the suggested times are available" in r
