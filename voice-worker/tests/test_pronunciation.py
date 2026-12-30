import pytest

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


@pytest.mark.parametrize("written,said", [
    ("जी, आज दोपहर 3 बजे या शाम 5 बजे का time ठीक रहेगा?", "जी, आज दोपहर तीन बजे या शाम पाँच बजे का time ठीक रहेगा?"),
    ("आज 3 या 5 बजे", "आज तीन या पाँच बजे"),
    ("10-12 बजे के बीच", "दस से बारह बजे के बीच"),
    ("कल 29 December को, 11 AM या 4 PM, कौन सा time सही रहेगा?", "कल 29 December को, सुबह ग्यारह बजे या शाम चार बजे, कौन सा time सही रहेगा?"),
    ("कल 1:30 PM पर Google Meet", "कल दोपहर डेढ़ बजे Google Meet"),
    ("सुबह 10 AM से शाम 7 PM के बीच", "सुबह दस बजे से शाम सात बजे के बीच"),
    ("शाम 4:30 बजे", "शाम साढ़े चार बजे"), ("2:30 बजे", "ढाई बजे"), ("3:15 बजे", "सवा तीन बजे"),
    ("12:45 बजे", "पौने एक बजे"), ("3:10 बजे", "तीन बजकर दस मिनट"), ("12 PM ठीक है", "दोपहर बारह बजे ठीक है"),
])
def test_hindi_times_are_said_in_hindi(written, said):
    assert pronounce(written, "hi-IN") == said
    assert pronounce(written, "en-IN") == said  # also when the call started in English and she switched


@pytest.mark.parametrize("written,said", [
    ("मंगळवारी 11 AM किंवा 4 PM ची वेळ चालेल का?", "मंगळवारी सकाळी अकरा वाजता किंवा संध्याकाळी चार वाजताची वेळ चालेल का?"),
    ("उद्या 3 वाजता", "उद्या तीन वाजता"), ("दुपारी 2:30 वाजता", "दुपारी अडीच वाजता"), ("4 PM ला भेटू", "संध्याकाळी चार वाजता भेटू"), ("5:30 वाजता", "साडेपाच वाजता"),
])
def test_marathi_times(written, said):
    assert pronounce(written, "mr-IN") == said


@pytest.mark.parametrize("line", [
    "Would today at 3 PM or 5 PM work for you?", "महीने में 3000 से 4000 leads", "29 December को demo", "₹5 per minute से शुरू", "2.26 crore से शुरू होती है",
    "हमारा number 73851 98477 है", "3 leads बाकी हैं", "45 बजे",
])
def test_everything_else_is_left_alone(line):
    assert pronounce(line, "hi-IN") == line


def test_roman_hindi_and_brand_together():
    assert pronounce("Kal 3 baje ya 5 baje?", "en-IN") == "Kal teen baje ya paanch baje?"
    assert pronounce("CallWale AI का demo 3 बजे", "hi-IN") == "कॉल वाले ए आई का demo तीन बजे"


@pytest.mark.parametrize("written,said", [
    ("For today, I have दोपहर तीन बजे or शाम पाँच बजे. Which one works better for you?", "For today, I have 3 PM or 5 PM. Which one works better for you?"),
    ("They'll confirm your Google Meet demo today at शाम पाँच बजे.", "They'll confirm your Google Meet demo today at 5 PM."),
    ("Tomorrow at सुबह ग्यारह बजे then?", "Tomorrow at 11 AM then?"),
    ("Is शाम साढ़े चार बजे fine?", "Is 4:30 PM fine?"), ("Is दोपहर डेढ़ बजे fine?", "Is 1:30 PM fine?"), ("Is दोपहर बारह बजे fine?", "Is 12 PM fine?"),
])
def test_an_english_sentence_gets_english_times(written, said):
    assert pronounce(written, "en-IN") == said


@pytest.mark.parametrize("line", ["जी, तो demo आज दोपहर तीन बजे या शाम पाँच बजे रख लें?", "शाम पाँच बजे", "Demo शाम पाँच बजे ठीक है?"])
def test_a_hindi_sentence_keeps_hindi_times(line):
    assert pronounce(line, "hi-IN") == line
