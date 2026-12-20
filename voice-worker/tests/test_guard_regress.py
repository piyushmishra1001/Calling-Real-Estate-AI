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
