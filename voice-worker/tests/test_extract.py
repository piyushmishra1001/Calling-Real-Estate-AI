from app.extract import parse_json


def test_parses_fenced_json_and_filters_unknown_keys():
    raw = '```json\n{"facts":[{"key":"location","value":"Mulund","quote":"Located at Mulund"},{"key":"bogus","value":"x","quote":"y"}],"faqs":[{"q":"Pool?","a":"Yes","quote":"pool"},{"q":"","a":"no"}]}\n```'
    out = parse_json(raw)
    assert [f["key"] for f in out["facts"]] == ["location"]
    assert len(out["faqs"]) == 1


def test_rejects_non_json():
    import pytest
    with pytest.raises(ValueError):
        parse_json("sorry I cannot")
