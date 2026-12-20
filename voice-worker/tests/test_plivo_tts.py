import httpx
import pytest

from app import plivo_tts, speech_cache
from app.speech_cache import Voice


def test_enabled_needs_provider_and_both_credentials(monkeypatch):
    for k in ("TTS_PROVIDER", "PLIVO_AUTH_ID", "PLIVO_AUTH_TOKEN"):
        monkeypatch.delenv(k, raising=False)
    assert not plivo_tts.plivo_enabled()
    monkeypatch.setenv("TTS_PROVIDER", "plivo")
    monkeypatch.setenv("PLIVO_AUTH_ID", "MA123")
    assert not plivo_tts.plivo_enabled()
    monkeypatch.setenv("PLIVO_AUTH_TOKEN", "tok")
    assert plivo_tts.plivo_enabled()


def test_language_mapping():
    assert plivo_tts.lang_code("kn-IN") == "kn" and plivo_tts.lang_code("hi-IN") == "hi" and plivo_tts.lang_code("en-IN") == "en"
    assert plivo_tts.lang_code("xx") == "hi"
    assert plivo_tts.api_language("en") == "en-IN" and plivo_tts.api_language("kn") == "kn"  # Plivo rejects a plain "en"


def test_pace_is_clamped(monkeypatch):
    monkeypatch.setenv("PLIVO_TTS_PACE", "3")
    assert plivo_tts.speed_override() == 1.2
    monkeypatch.setenv("PLIVO_TTS_PACE", "x")
    assert plivo_tts.speed_override() is None


def test_voice_list_parses_any_envelope():
    v = [{"name": "Meera", "voice_id": "a"}]
    assert plivo_tts._voice_items(v) == v
    assert plivo_tts._voice_items({"voices": v}) == v
    assert plivo_tts._voice_items({"objects": v, "meta": {}}) == v
    assert plivo_tts._voice_items({"x": 1}) == []


@pytest.mark.asyncio
async def test_voice_choice_prefers_named_voice_then_env_override(monkeypatch):
    monkeypatch.setenv("PLIVO_AUTH_ID", "MA1")
    monkeypatch.setenv("PLIVO_AUTH_TOKEN", "t")
    plivo_tts._voices.clear()

    async def fake_list(short, gender):
        return [{"name": "Other", "voice_id": "first"}, {"name": "Ritika", "voice_id": "rit"}]
    monkeypatch.setattr(plivo_tts, "list_voices", fake_list)
    assert await plivo_tts.voice_for("riya", "hi") == "rit"
    assert await plivo_tts.voice_for("meera", "hi") == "first"  # preferred name missing: first of that gender
    monkeypatch.setenv("PLIVO_VOICE_RIYA_HI", "forced")
    assert await plivo_tts.voice_for("riya", "hi") == "forced"


@pytest.mark.asyncio
async def test_stream_pcm_sends_the_koyal_request_and_keeps_whole_samples(monkeypatch):
    monkeypatch.setenv("PLIVO_AUTH_ID", "MA1")
    monkeypatch.setenv("PLIVO_AUTH_TOKEN", "t")
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        import json
        seen["url"] = str(request.url)
        seen["body"] = json.loads(request.content)
        seen["auth"] = request.headers.get("authorization", "")
        return httpx.Response(200, content=b"\x01\x00\x02\x00\x03")  # 2.5 samples: the odd byte must not be emitted

    real = httpx.AsyncClient
    monkeypatch.setattr(plivo_tts.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **{k: v for k, v in kw.items() if k != "transport"}))
    out = b"".join([c async for c in plivo_tts.stream_pcm("नमस्ते", voice_id="v1", short="hi", speed=1.1, rate=24000)])
    assert out == b"\x01\x00\x02\x00"
    assert seen["url"] == "https://api.plivo.com/v1/Account/MA1/TTS" and seen["auth"].startswith("Basic ")
    b = seen["body"]
    assert b["model_id"] == "koyal-v1" and b["voice_id"] == "v1" and b["language"] == "hi" and b["pace"] == 1.1
    assert b["output_format"] == {"container": "raw", "encoding": "pcm_s16le", "sample_rate": 24000}


@pytest.mark.asyncio
async def test_refusal_is_an_error_without_the_token(monkeypatch):
    monkeypatch.setenv("PLIVO_AUTH_ID", "MA1")
    monkeypatch.setenv("PLIVO_AUTH_TOKEN", "secret-token")
    real = httpx.AsyncClient
    monkeypatch.setattr(plivo_tts.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(lambda r: httpx.Response(400, text="language_not_supported")), **{k: v for k, v in kw.items() if k != "transport"}))
    with pytest.raises(RuntimeError) as e:
        [c async for c in plivo_tts.stream_pcm("hi", voice_id="v", short="hi")]
    assert "400" in str(e.value) and "secret-token" not in str(e.value)


@pytest.mark.asyncio
async def test_speech_cache_dispatch_and_billing(monkeypatch):
    async def fake(text, *, persona_key, language, speed, rate):
        assert persona_key == "riya" and language == "hi-IN"
        return b"\x00\x00" * 10
    monkeypatch.setattr(plivo_tts, "synthesize_pcm", fake)
    clip = await speech_cache.synthesize("Namaste", Voice(model="plivo", speaker="riya", language="hi-IN", pace=1.0, sample_rate=24000, names=()), "", call_id="c1")
    assert clip is not None and len(clip.pcm) == 20
    assert speech_cache.pop_billed("c1") == 7
