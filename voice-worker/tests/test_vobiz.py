"""Vobiz answer document and /answer endpoint. No live Vobiz call is involved: UNVERIFIED until a real test call."""
import xml.etree.ElementTree as ET

import pytest
from fastapi.testclient import TestClient

from app.session import CallSession, SignedSessions
from app.vobiz import answer_xml, host_from_headers, ws_url

SECRET = "test-secret"


def _session() -> CallSession:
    return CallSession(call_id="c1", org_id="o", lead_id="l", project_id="p", customer_name="A", company_name="B",
                       project_name="P", kb_status="approved")


def test_answer_xml_is_valid_and_streams_both_ways():
    xml = answer_xml(ws_url("worker.example.com", "tok.en", "wss"))
    stream = ET.fromstring(xml.split("\n", 1)[1]).find("Stream")
    assert stream.get("bidirectional") == "true"
    assert stream.get("keepCallAlive") == "true"
    assert stream.get("contentType") == "audio/x-mulaw;rate=8000"
    assert stream.text == "wss://worker.example.com/ws/vobiz/tok.en"


def test_answer_xml_escapes_the_address():
    assert "&amp;" in answer_xml("wss://h/ws?a=1&b=2")


def test_host_prefers_the_forwarded_host():
    assert host_from_headers({"host": "internal", "x-forwarded-host": "pub.example.com", "x-forwarded-proto": "https"}) == ("pub.example.com", "wss")
    assert host_from_headers({"host": "localhost:8000", "x-forwarded-proto": "http"}) == ("localhost:8000", "ws")


def test_signed_token_check_does_not_use_it_up():
    s = SignedSessions(300)
    t = s.issue(SECRET, _session())
    assert s.valid(SECRET, t) and s.valid(SECRET, t)
    assert s.take(SECRET, t) is not None
    assert not s.valid(SECRET, t) and s.take(SECRET, t) is None
    assert not s.valid("other-secret", t)
    assert not s.valid(SECRET, "garbage")


@pytest.fixture
def client(monkeypatch):
    import dataclasses
    from app import main
    monkeypatch.setattr(main, "settings", dataclasses.replace(main.settings, worker_secret=SECRET))
    return TestClient(main.app), main


def test_answer_endpoint_returns_stream_xml_for_a_good_token(client):
    c, main = client
    token = main.sessions.issue(SECRET, _session())
    for send in (c.get, c.post):
        r = send("/answer", params={"token": token}, headers={"x-forwarded-host": "w.example.com", "x-forwarded-proto": "https"})
        assert r.status_code == 200 and r.headers["content-type"].startswith("text/xml")
        assert "wss://w.example.com/ws/vobiz/" in r.text
    assert main.sessions.valid(SECRET, token)  # still usable by /ws


def test_answer_endpoint_refuses_bad_tokens(client):
    c, _ = client
    assert c.get("/answer", params={"token": "nope"}).status_code == 401
    assert c.get("/answer").status_code == 401


def test_answer_endpoint_for_plivo_points_the_stream_at_the_plivo_path(client):
    c, main = client
    token = main.sessions.issue(SECRET, _session())
    r = c.post("/answer", params={"token": token, "carrier": "plivo"}, headers={"x-forwarded-host": "w.example.com", "x-forwarded-proto": "https"})
    assert r.status_code == 200 and "wss://w.example.com/ws/plivo/" in r.text
    assert 'contentType="audio/x-mulaw;rate=8000"' in r.text and 'keepCallAlive="true"' in r.text
