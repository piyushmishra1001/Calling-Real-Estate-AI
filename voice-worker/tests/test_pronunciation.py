from app.pronunciation import pronounce


def test_brand_respelled_per_language():
    assert pronounce("Hello, I'm Riya from CallWale AI.", "hi-IN") == "Hello, I'm Riya from कॉल वाले ए आई."
    assert pronounce("This is CallWale", "mr-IN") == "This is कॉल वाले"
    assert pronounce("Call Wale AI here", "en-IN") == "Call Waalay A I here"
    assert pronounce("callwale", "kn-IN") == "ಕಾಲ್ ವಾಲೆ"


def test_domain_and_untouched_text():
    assert pronounce("Book a demo at callwale.com", "hi") == "Book a demo at कॉल वाले डॉट कॉम"
    assert pronounce("नमस्ते, मैं रिया बोल रही हूँ", "hi-IN") == "नमस्ते, मैं रिया बोल रही हूँ"
    assert pronounce("", "hi") == ""
    assert pronounce("Rowale road", "hi") == "Rowale road"


def test_new_languages_brand():
    assert pronounce("CallWale AI", "ta-IN") == "கால் வாலே ஏ ஐ"
    assert pronounce("callwale.com", "od-IN") == "କଲ୍ ୱାଲେ ଡଟ୍ କମ୍"
    assert pronounce("CallWale", "ml") == "കോൾ വാലേ"
