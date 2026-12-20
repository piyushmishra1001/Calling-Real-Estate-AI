import asyncio
import json

import pytest
from websockets.asyncio.server import serve

from app import navana_tts, speech_cache
from app.speech_cache import Voice


def test_lang_code_and_voices(monkeypatch):
    assert navana_tts.lang_code("kn-IN") == "kn" and navana_tts.lang_code("hi-IN") == "hi" and navana_tts.lang_code("en-IN") == "en"
    assert navana_tts.lang_code("xx-YY") == "hi"
    monkeypatch.setenv("NAVANA_VOICE_RIYA", "ann")
    assert navana_tts.voice_for("riya") == "ann" and navana_tts.voice_for("arjun") == "imran"


def test_enabled_needs_provider_and_key(monkeypatch):
    monkeypatch.delenv("TTS_PROVIDER", raising=False)
    monkeypatch.setenv("NAVANA_API_KEY", "k")
    assert not navana_tts.navana_enabled()
    monkeypatch.setenv("TTS_PROVIDER", "navana")
    assert navana_tts.navana_enabled()
    monkeypatch.setenv("NAVANA_API_KEY", " ")
    assert not navana_tts.navana_enabled()


async def _server(handler):
    return await serve(handler, "127.0.0.1", 0)


def _run(coro):
    return asyncio.run(coro)


def test_stream_pcm_follows_the_protocol(monkeypatch):
    seen = {}

    async def handler(ws):
        seen["hello"] = json.loads(await ws.recv())
        await ws.send(json.dumps({"type": "ready", "sample_rate": 24000, "encoding": "pcm16"}))
        seen["text"] = json.loads(await ws.recv())
        seen["end"] = json.loads(await ws.recv())
        await ws.send(json.dumps({"type": "audio", "seq": 0}))
        await ws.send(b"\x01\x00" * 100)
        await ws.send(b"\x02\x00" * 50)
        await ws.send(json.dumps({"type": "done"}))

    async def main():
        server = await _server(handler)
        port = server.sockets[0].getsockname()[1]
        monkeypatch.setattr(navana_tts, "NAVANA_TTS_URL", f"ws://127.0.0.1:{port}")
        pcm = await navana_tts.synthesize_pcm("Hello! Is it Vinayak?", voice="bhavana", language="hi-IN", api_key="secret-key")
        server.close()
        return pcm

    pcm = _run(main())
    assert len(pcm) == 300
    assert seen["hello"] == {"type": "hello", "lang": "hi", "voice": "bhavana", "output_format": "24000:pcm16", "auth_token": "secret-key"}
    assert seen["text"]["target_text"] == "Hello! Is it Vinayak?" and seen["end"] == {"type": "end"}


def test_error_frame_raises_without_the_key(monkeypatch):
    async def handler(ws):
        await ws.recv()
        await ws.send(json.dumps({"type": "error", "code": "insufficient_funds", "message": "empty", "fatal": True}))

    async def main():
        server = await _server(handler)
        port = server.sockets[0].getsockname()[1]
        monkeypatch.setattr(navana_tts, "NAVANA_TTS_URL", f"ws://127.0.0.1:{port}")
        try:
            await navana_tts.synthesize_pcm("hi", voice="ann", language="en-IN", api_key="secret-key")
        finally:
            server.close()

    with pytest.raises(RuntimeError) as e:
        _run(main())
    assert "insufficient_funds" in str(e.value) and "secret-key" not in str(e.value)


def test_pre_made_clip_uses_navana_and_notes_billing(monkeypatch):
    async def handler(ws):
        await ws.recv()
        await ws.send(json.dumps({"type": "ready", "sample_rate": 24000, "encoding": "pcm16"}))
        await ws.recv(); await ws.recv()
        await ws.send(b"\x00\x01" * 240)
        await ws.send(json.dumps({"type": "done"}))

    async def main():
        server = await _server(handler)
        port = server.sockets[0].getsockname()[1]
        monkeypatch.setattr(navana_tts, "NAVANA_TTS_URL", f"ws://127.0.0.1:{port}")
        monkeypatch.setenv("NAVANA_API_KEY", "k")
        clip = await speech_cache.synthesize("Hello! Is it Vinayak?", Voice("navana", "bhavana", "en-IN", 1.1, 24000), "", call_id="c1")
        server.close()
        return clip

    clip = _run(main())
    assert clip and clip.sample_rate == 24000 and len(clip.pcm) == 480
    assert speech_cache.pop_billed("c1") == len("Hello! Is it Vinayak?")
