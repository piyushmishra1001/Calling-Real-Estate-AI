from __future__ import annotations

import asyncio
import json
import os
import hmac
import secrets
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, WebSocket
from fastapi.responses import FileResponse, Response
from loguru import logger
from pydantic import ValidationError

from .config import Settings
from .events import verify
from .session import CallSession, SignedSessions
from .vobiz import MAX_CALL_SECONDS as VOBIZ_MAX_SECONDS, answer_xml, host_from_headers, ws_url

settings = Settings.from_env()
sessions = SignedSessions(settings.session_ttl_seconds)
# Sessions this machine registered, by call id, so a Vobiz pickup does not wait on a round-trip to the app.
_registered: dict[str, tuple[float, CallSession]] = {}


def _remember(session: CallSession) -> None:
    import time as _t
    now = _t.monotonic()
    for k in [k for k, (exp, _) in _registered.items() if exp < now]:
        _registered.pop(k, None)
    _registered[session.call_id] = (now + settings.session_ttl_seconds + 300, session)


def _recall(call_id: str) -> CallSession | None:
    import time as _t
    item = _registered.pop(call_id, None)
    return item[1] if item and item[0] > _t.monotonic() else None
app = FastAPI(title="LeadPilot voice worker")


@app.on_event("startup")
async def _check_config() -> None:
    missing = settings.missing()
    if missing:
        logger.error("Missing required settings: {}", ", ".join(missing))
    from . import plivo_tts
    if plivo_tts.plivo_enabled():
        asyncio.create_task(plivo_tts.prewarm())


@app.get("/health")
async def health():
    return {"ok": True, "configured": not settings.missing()}


@app.post("/v1/calls")
async def register_call(request: Request):
    """The app registers one call's context just before the carrier connects. Signed with the shared secret."""
    body = await request.body()
    if not verify(settings.worker_secret, request.headers.get("x-timestamp", ""), body, request.headers.get("x-signature", "")):
        raise HTTPException(401, "bad signature")
    try:
        session = CallSession.model_validate_json(body)
    except ValidationError as e:
        raise HTTPException(422, e.errors(include_url=False, include_context=False))
    if session.kb_status != "approved":
        raise HTTPException(409, "knowledge base not approved")
    token = sessions.issue(settings.worker_secret, session)
    _remember(session)
    try:  # start making the opening audio now, while the phone rings; never blocks or fails registration
        from .bot import prepare_call_audio
        prepare_call_audio(session, settings)
    except Exception as e:
        logger.warning("Could not start preparing the opening: {}: {}", type(e).__name__, str(e)[:200])
    return {"token": token, "ws_path": f"/ws?token={token}"}


@app.api_route("/answer", methods=["GET", "POST"])
async def vobiz_answer(request: Request, token: str = "", carrier: str = "vobiz"):
    """Vobiz fetches this when the customer picks up. We answer with the audio-stream document that points back at /ws.

    UNVERIFIED against a live Vobiz call. The token is checked here but not used up: /ws uses it.
    """
    ok = sessions.valid(settings.worker_secret, token)
    host, proto = host_from_headers(request.headers)
    logger.info("Vobiz /answer fetched: method={} token_valid={} token_len={} host={} proto={}", request.method, ok, len(token), host, proto)
    if not ok:
        raise HTTPException(401, "bad or expired token")
    if not host:
        raise HTTPException(400, "no host")
    call_id = sessions.call_id_of(settings.worker_secret, token)
    if not call_id:
        raise HTTPException(401, "bad or expired token")
    carrier = "plivo" if carrier == "plivo" else "vobiz"  # Plivo and Vobiz share one answer document; only the stream path differs
    status_url = f"https://{host}/plivo/stream-status" if carrier == "plivo" else ""  # Plivo reports when its stream really starts and stops: timing evidence only
    return Response(content=answer_xml(ws_url(host, sessions.ref(settings.worker_secret, call_id), proto, carrier), status_url), media_type="text/xml")


def _xml_hangup() -> Response:
    return Response(content='<?xml version="1.0" encoding="UTF-8"?>\n<Response><Hangup/></Response>', media_type="text/xml")


def _call_params(request: Request, raw: bytes) -> dict[str, str]:
    """Carrier fields from the query string and a form or JSON body. Carriers name them differently (From/from/Caller, CallUUID/CallSid)."""
    from urllib.parse import parse_qs
    out: dict[str, str] = {k: v for k, v in request.query_params.items()}
    text = raw.decode(errors="replace")
    try:
        if text.strip().startswith("{"):
            out.update({str(k): str(v) for k, v in json.loads(text).items()})
        else:
            out.update({k: v[0] for k, v in parse_qs(text).items() if v})
    except Exception:
        pass
    return out


@app.api_route("/inbound", methods=["GET", "POST"])
async def inbound_call(request: Request, key: str = "", carrier: str = "vobiz"):
    """A customer called one of our numbers. The carrier fetches this; the key in the address says which line. Same stream document as /answer.

    UNVERIFIED against a live carrier: field names are read from several common spellings, and the answer document is the Plivo/Vobiz style.
    """
    import time as _t
    import httpx
    from .events import sign
    params = _call_params(request, await request.body())
    lower = {k.lower(): v for k, v in params.items()}
    caller = next((lower[k] for k in ("from", "caller", "callerid", "caller_id", "cli", "ani") if lower.get(k)), "")
    provider_call_id = next((lower[k] for k in ("calluuid", "call_uuid", "callsid", "call_sid", "call_id", "uuid") if lower.get(k)), "")
    host, proto = host_from_headers(request.headers)
    if not host or not key:
        logger.warning("Inbound call refused: host_present={} key_present={}", bool(host), bool(key))
        return _xml_hangup()
    url = settings.app_events_url.rsplit("/", 1)[0] + "/inbound"
    body = json.dumps({"key": key, "from": caller, "provider_call_id": provider_call_id}).encode()
    ts = str(int(_t.time()))
    try:
        async with httpx.AsyncClient(timeout=8) as c:
            r = await c.post(url, content=body, headers={"content-type": "application/json", "x-timestamp": ts, "x-signature": sign(settings.worker_secret, ts, body)})
    except Exception as e:
        logger.warning("Inbound: the app did not answer: {}: {}", type(e).__name__, str(e)[:160])
        return _xml_hangup()
    if r.status_code != 200:
        logger.info("Inbound call not taken: HTTP {} {}", r.status_code, r.text[:120])
        return _xml_hangup()
    try:
        session = CallSession.model_validate(r.json())
    except ValidationError as e:
        logger.warning("Inbound: bad session from the app: {}", str(e)[:200])
        return _xml_hangup()
    if session.kb_status != "approved":
        return _xml_hangup()
    sessions.issue(settings.worker_secret, session)
    _remember(session)
    try:
        from .bot import prepare_call_audio
        prepare_call_audio(session, settings)
    except Exception as e:
        logger.warning("Could not prepare the inbound opening: {}: {}", type(e).__name__, str(e)[:200])
    carrier = "plivo" if carrier == "plivo" else "vobiz"
    status_url = f"https://{host}/plivo/stream-status" if carrier == "plivo" else ""
    logger.info("Inbound call accepted: call_id={} carrier={}", session.call_id, carrier)
    return Response(content=answer_xml(ws_url(host, sessions.ref(settings.worker_secret, session.call_id), proto, carrier), status_url), media_type="text/xml")


@app.post("/plivo/stream-status")
async def plivo_stream_status(request: Request):
    """Plivo's own stream events (no secrets in them). Logged so stream start can be timed against our /answer and websocket."""
    try:
        raw = (await request.body()).decode(errors="replace")[:400]
    except Exception:
        raw = ""
    logger.info("Plivo stream status: {}", raw)
    return Response(status_code=204)


@app.websocket("/ws/vobiz/{token}")
async def vobiz_ws(websocket: WebSocket, token: str):
    await _telephony(websocket, token, "vobiz")


@app.websocket("/ws/plivo/{token}")
async def plivo_ws(websocket: WebSocket, token: str):
    await _telephony(websocket, token, "plivo")


@app.websocket("/ws")
async def telephony_ws(websocket: WebSocket, token: str = "", carrier: str = ""):
    await _telephony(websocket, token, carrier)


async def _fetch_app_session(call_id: str) -> CallSession | None:
    """Asks the app (signed) for the one-time session of this call. Used where the carrier cannot carry the full token."""
    import time as _t
    import httpx
    from .events import sign
    url = settings.app_events_url.rsplit("/", 1)[0] + "/session"
    body = json.dumps({"call_id": call_id}).encode()
    ts = str(int(_t.time()))
    try:
        async with httpx.AsyncClient(timeout=8) as c:
            r = await c.post(url, content=body, headers={"content-type": "application/json", "x-timestamp": ts, "x-signature": sign(settings.worker_secret, ts, body)})
        if r.status_code != 200:
            logger.warning("App refused the session request: HTTP {}", r.status_code)
            return None
        return CallSession.model_validate(r.json())
    except Exception as e:
        logger.warning("Could not fetch the session from the app: {}: {}", type(e).__name__, str(e)[:200])
        return None


async def _telephony(websocket: WebSocket, token: str, carrier: str):
    if carrier in ("vobiz", "plivo"):
        call_id = sessions.take_ref(settings.worker_secret, token)
        session = _recall(call_id) if call_id else None
        if session is not None:
            # Already here from registration: start talking now, and clear the app's one-time copy in the background.
            asyncio.get_running_loop().create_task(_fetch_app_session(call_id))
        elif call_id:
            session = await _fetch_app_session(call_id)
    else:
        session = sessions.take(settings.worker_secret, token)
    logger.info("Telephony websocket knocked: carrier={} token_len={} session_found={} path={} query_keys={}", carrier, len(token), session is not None, websocket.url.path[:24], list(websocket.query_params.keys()))
    if session is None:
        await websocket.close(code=4401)
        return
    missing = settings.missing()
    if missing:
        logger.error("Refusing call: missing settings {}", ", ".join(missing))
        await websocket.close(code=1011)
        return
    await websocket.accept()
    from .bot import run_call
    if carrier == "vobiz":
        from pipecat_vobiz import parse_vobiz_start
        try:
            call_data = await parse_vobiz_start(websocket)
        except ValueError as e:
            logger.error("Vobiz stream did not start properly: {}", str(e)[:200])
            await websocket.close(code=1011)
            return
        try:  # hard cap that does not depend on any Vobiz setting; closing the stream ends the call
            await asyncio.wait_for(run_call(websocket, "vobiz", call_data, session, settings), timeout=VOBIZ_MAX_SECONDS)
        except asyncio.TimeoutError:
            logger.info("Vobiz call ended at the {} second limit", VOBIZ_MAX_SECONDS)
        return
    from pipecat.runner.utils import parse_telephony_websocket
    transport_type, call_data = await parse_telephony_websocket(websocket)
    if carrier == "plivo":
        try:  # same hard cap as Vobiz: closing the stream ends the call
            await asyncio.wait_for(run_call(websocket, transport_type, call_data, session, settings), timeout=VOBIZ_MAX_SECONDS)
        except asyncio.TimeoutError:
            logger.info("Plivo call ended at the {} second limit", VOBIZ_MAX_SECONDS)
        return
    await run_call(websocket, transport_type, call_data, session, settings)


# ---------------------------------------------------------------- browser test page (no phone provider needed)
TEST_MAX_SECONDS = 180
_test_lock = asyncio.Lock()


@app.get("/test")
async def test_page():
    if not settings.test_page_token:
        raise HTTPException(404)
    return FileResponse(Path(__file__).parent / "static" / "test.html")


@app.get("/test/call")
async def test_call_page(token: str = ""):
    """Browser page for a call started from the CRM. The one-time token in the address is the credential."""
    if not token:
        raise HTTPException(404)
    return FileResponse(Path(__file__).parent / "static" / "test.html")


async def _reject(websocket: WebSocket, code: int) -> None:
    """Accept first, then close. Closing before accept reaches the browser as a bare HTTP 403 with no reason."""
    await websocket.accept()
    await websocket.close(code=code)


@app.websocket("/test/ws")
async def test_ws(websocket: WebSocket, key: str = "", lang: str = "en-IN", token: str = ""):
    """Talk to Riya from a browser, one call at a time, ending after three minutes.

    With `token` (issued by POST /v1/calls from the CRM) the call uses that lead's real, approved project facts and
    reports its result back to the CRM. With `key` (TEST_PAGE_TOKEN) it runs the fictional demo project and reports nothing.
    """
    session = None
    if token:
        session = sessions.take(settings.worker_secret, token)
        if session is None:
            await _reject(websocket, 4401)
            return
        if settings.missing():
            await _reject(websocket, 1011)
            return
    else:
        if not settings.test_page_token or not hmac.compare_digest(key.encode(), settings.test_page_token.encode()):
            await _reject(websocket, 4401)
            return
        if settings.missing_for_test():
            await _reject(websocket, 1011)
            return
    if _test_lock.locked():
        await _reject(websocket, 4409)
        return
    async with _test_lock:
        await websocket.accept()
        logger.info("Test call: browser connected ({} mode)", "crm" if session is not None else "demo")
        from .bot import run_call
        from .browser import BROWSER_RATE, LogEvents, demo_session
        from .events import EventClient
        try:
            if session is not None:
                events = EventClient(settings.app_events_url, settings.worker_secret)
                call_session = session
            else:
                events = LogEvents()
                call_session = demo_session(lang)
            await asyncio.wait_for(
                run_call(websocket, "browser", {}, call_session, settings, sample_rate=BROWSER_RATE, events=events),
                timeout=TEST_MAX_SECONDS,
            )
        except asyncio.TimeoutError:
            logger.info("Test call ended: three minute limit")
            logger.info("Test call: pipeline finished normally")
        except Exception as e:
            logger.exception("Test call failed")
            try:  # tell the browser why, so the page can show it instead of a bare "Call ended."
                await websocket.close(code=1011, reason=f"{type(e).__name__}: {str(e)[:100]}")
            except Exception:
                pass


@app.get("/test/sarvam-llm")
async def test_sarvam_llm(key: str = ""):
    """One chat call to Sarvam's model, using the key stored in this deployment. Same token as the test page."""
    if not settings.test_page_token or not hmac.compare_digest(key.encode(), settings.test_page_token.encode()):
        raise HTTPException(404)
    if not settings.sarvam_api_key:
        return {"ok": False, "error": "SARVAM_API_KEY is not set in this deployment."}
    from sarvamai import SarvamAI

    def call() -> str:
        client = SarvamAI(api_subscription_key=settings.sarvam_api_key)
        r = client.chat.completions(model="sarvam-105b-conversations",
                                    messages=[{"role": "user", "content": "Say hello in one short sentence."}])
        return r.choices[0].message.content

    try:
        return {"ok": True, "model": "sarvam-105b-conversations", "reply": await asyncio.to_thread(call)}
    except Exception as e:  # report the failure type and message only, never the key
        return {"ok": False, "error": f"{type(e).__name__}: {str(e)[:300]}"}


_probe_cache: dict = {"at": 0.0, "result": None}


async def _probe_llm() -> dict:
    """One tiny call to the configured model. Reports provider, model, outcome and time; never a key or customer data."""
    import time as _t

    def call() -> str:
        prompt = "Reply with the single word: ready"
        if settings.llm_provider == "google":
            from google import genai
            client = genai.Client(api_key=settings.llm_api_key)  # keep a reference: a temporary client is closed by the garbage collector
            r = client.models.generate_content(model=settings.llm_model, contents=prompt)
            return (r.text or "").strip()
        if settings.llm_provider == "openai":
            from openai import OpenAI
            r = OpenAI(api_key=settings.llm_api_key).chat.completions.create(model=settings.llm_model, messages=[{"role": "user", "content": prompt}], max_tokens=10)
            return (r.choices[0].message.content or "").strip()
        if settings.llm_provider == "sarvam":
            from sarvamai import SarvamAI
            r = SarvamAI(api_subscription_key=settings.sarvam_api_key).chat.completions(model="sarvam-105b-conversations", messages=[{"role": "user", "content": prompt}])
            return (r.choices[0].message.content or "").strip()
        import anthropic
        r = anthropic.Anthropic(api_key=settings.llm_api_key).messages.create(model=settings.llm_model, max_tokens=10, messages=[{"role": "user", "content": prompt}])
        return r.content[0].text.strip()

    started = _t.monotonic()
    base = {"provider": settings.llm_provider, "model": settings.llm_model, "sarvam_backup_available": bool(settings.sarvam_api_key)}
    try:
        reply = await asyncio.to_thread(call)
        return {"ok": True, **base, "reply": reply[:40], "seconds": round(_t.monotonic() - started, 2)}
    except Exception as e:
        return {"ok": False, **base, "error": f"{type(e).__name__}: {str(e)[:300]}"}


async def _probe_sarvam() -> dict:
    import time as _t
    from sarvamai import SarvamAI

    def call() -> str:
        client = SarvamAI(api_subscription_key=settings.sarvam_api_key)
        r = client.chat.completions(model="sarvam-105b-conversations", messages=[{"role": "user", "content": "Reply with the single word: ready"}])
        return (r.choices[0].message.content or "").strip()

    started = _t.monotonic()
    try:
        return {"ok": True, "model": "sarvam-105b-conversations", "reply": (await asyncio.to_thread(call))[:40], "seconds": round(_t.monotonic() - started, 2)}
    except Exception as e:
        return {"ok": False, "model": "sarvam-105b-conversations", "error": f"{type(e).__name__}: {str(e)[:300]}"}


@app.get("/health/llm")
async def health_llm():
    """Public so the model can be checked without a token. Cached for two minutes so it cannot be used to run up usage."""
    import time as _t
    if _probe_cache["result"] is None or _t.monotonic() - _probe_cache["at"] > 120:
        _probe_cache["result"] = {"configured": await _probe_llm(), "sarvam": await _probe_sarvam() if settings.sarvam_api_key else None,
                                  "order": "configured first" if os.environ.get("LLM_PRIMARY", "sarvam") == "configured" else "sarvam first"}
        _probe_cache["at"] = _t.monotonic()
    return _probe_cache["result"]


@app.get("/test/llm")
async def test_llm(key: str = ""):
    if not settings.test_page_token or not hmac.compare_digest(key.encode(), settings.test_page_token.encode()):
        raise HTTPException(404)
    return await _probe_llm()


# --- Public voice samples for the website ---------------------------------------------------------
# Three fixed lines only (no user input), generated once per warm instance and cached by the CDN for a year,
# so Sarvam is billed a handful of times, not per visitor. Kept in step with scripts/generate-voice-samples.py.
SAMPLE_LINES = {'riya': "Hello, I'm Riya from CallWale. I can call your new enquiries in Hindi and English, answer their questions from your approved facts, and pass warm leads to your team.", 'arjun': "Hello, I'm Arjun from CallWale. I call your customers promptly, ask a few simple questions, and book the next step with your team.", 'meera': "Hello, I'm Meera from CallWale. I follow up on enquiries politely, answer from what you have approved, and never promise anything your team has not agreed."}
SAMPLE_VOICES = {"riya": "ritu_hi_customer", "arjun": "rahul_hi_conversational", "meera": "priya_hi_recovery"}
_sample_cache: dict[str, bytes] = {}

# Fixed lines for the CallWale demo video, spoken in Meera's website voice. Fixed text only (no user input).
AD_LINES = {
    "1": "A new enquiry just came in. Most businesses call back hours later. I can call within minutes.",
    "2": "I speak Hindi, English and Marathi, and I answer only from facts you have approved.",
    "3": "When someone is ready, I request a visit or a callback, and your team confirms it.",
    "4": "Every call is logged with the full conversation, so you always know what happened.",
    "5": "CallWale AI. Book a demo at callwale dot com.",
}
_ad_cache: dict[str, bytes] = {}


@app.get("/voice-ad/{n}.wav")
async def voice_ad(n: str):
    import base64
    import httpx
    from fastapi import Response

    if n not in AD_LINES:
        raise HTTPException(status_code=404, detail="Unknown line")
    if n not in _ad_cache:
        if not settings.sarvam_api_key:
            raise HTTPException(status_code=503, detail="Voice is not configured")
        async with httpx.AsyncClient(timeout=45) as client:
            r = await client.post(
                "https://api.sarvam.ai/text-to-speech",
                headers={"api-subscription-key": settings.sarvam_api_key},
                json={"text": AD_LINES[n], "target_language_code": "en-IN", "speaker": SAMPLE_VOICES["meera"], "model": "bulbul:v4-flash"},
            )
        if r.status_code != 200:
            logger.error("Voice ad {} failed: Sarvam answered {} {}", n, r.status_code, r.text[:300])
            raise HTTPException(status_code=502, detail="Could not generate the line")
        _ad_cache[n] = base64.b64decode(r.json()["audios"][0])
    return Response(content=_ad_cache[n], media_type="audio/wav", headers={"Cache-Control": "public, max-age=3600"})


@app.get("/voice-sample/{key}.wav")
async def voice_sample(key: str):
    import base64
    import httpx
    from fastapi import Response

    if key not in SAMPLE_LINES:
        raise HTTPException(status_code=404, detail="Unknown agent")
    if key not in _sample_cache:
        if not settings.sarvam_api_key:
            raise HTTPException(status_code=503, detail="Voice samples are not configured")
        async with httpx.AsyncClient(timeout=45) as client:
            r = await client.post(
                "https://api.sarvam.ai/text-to-speech",
                headers={"api-subscription-key": settings.sarvam_api_key},
                json={"text": SAMPLE_LINES[key], "target_language_code": "en-IN", "speaker": SAMPLE_VOICES[key], "model": "bulbul:v4-flash"},
            )
        if r.status_code != 200:
            logger.error("Voice sample {} failed: Sarvam answered {} {}", key, r.status_code, r.text[:300])
            raise HTTPException(status_code=502, detail="Could not generate the sample")
        _sample_cache[key] = base64.b64decode(r.json()["audios"][0])
    return Response(
        content=_sample_cache[key],
        media_type="audio/wav",
        headers={"Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable"},
    )


# --- Sample two-way calls for CallWale's own Instagram reels ----------------------------------------------
# Fixed, made-up demo conversations (no user input). Each turn is one line: (voice, language, text).
# Generated once per warm instance and CDN-cached for a year. Add new keys for new reels; never edit an existing one.
DEMO_CALL_LINES = {
    # Insurance renewal, Hindi. Agent Riya, customer Rahul voice.
    "insurance-1": ("riya", "hi-IN", "नमस्ते, मैं रिया हूँ, शील्ड इंश्योरेंस की AI असिस्टेंट। क्या मेरी बात अमित जी से हो रही है?"),
    "insurance-2": ("arjun", "hi-IN", "हाँ, बोलिए।"),
    "insurance-3": ("riya", "hi-IN", "आपकी कार इंश्योरेंस पॉलिसी अगले हफ्ते खत्म हो रही है। क्या आप इसे रिन्यू करना चाहेंगे?"),
    "insurance-4": ("arjun", "hi-IN", "हाँ, पर इस बार प्रीमियम कितना होगा?"),
    "insurance-5": ("riya", "hi-IN", "आपकी पॉलिसी के हिसाब से सही रकम हमारे सलाहकार बताएंगे। क्या मैं आज शाम पाँच बजे उनसे कॉल करवा दूँ?"),
    "insurance-6": ("arjun", "hi-IN", "ठीक है, पाँच बजे चलेगा।"),
    "insurance-7": ("riya", "hi-IN", "बढ़िया। आज शाम पाँच बजे हमारे सलाहकार आपको कॉल करेंगे। धन्यवाद अमित जी!"),
    # Personal loan qualification, Hindi. Agent Arjun, customer Meera voice.
    "loan-1": ("arjun", "hi-IN", "नमस्ते, मैं अर्जुन हूँ, क्विकफिन की AI असिस्टेंट। आपने पर्सनल लोन के बारे में पूछा था। क्या दो मिनट बात कर सकते हैं?"),
    "loan-2": ("meera", "hi-IN", "हाँ, बताइए।"),
    "loan-3": ("arjun", "hi-IN", "आपको कितनी रकम का लोन चाहिए?"),
    "loan-4": ("meera", "hi-IN", "लगभग तीन लाख।"),
    "loan-5": ("arjun", "hi-IN", "ठीक है। आप नौकरी करती हैं या अपना काम?"),
    "loan-6": ("meera", "hi-IN", "नौकरी, एक आईटी कंपनी में।"),
    "loan-7": ("arjun", "hi-IN", "और आपकी महीने की सैलरी लगभग कितनी है?"),
    "loan-8": ("meera", "hi-IN", "पचास हज़ार के आसपास।"),
    "loan-9": ("arjun", "hi-IN", "धन्यवाद। आपकी जानकारी हमारे लोन सलाहकार को भेज दी है। वे आज ही आपको कॉल करेंगे।"),
    # Real estate site visit, English. Agent Meera, customer Arjun voice.
    "realestate-1": ("meera", "en-IN", "Hi, this is Meera, an AI assistant calling from Green Valley Homes. You enquired about our two-bedroom apartments. Is now a good time?"),
    "realestate-2": ("arjun", "en-IN", "Yes, go ahead."),
    "realestate-3": ("meera", "en-IN", "Are you buying for yourself, or as an investment?"),
    "realestate-4": ("arjun", "en-IN", "For my family. We want to move in next year."),
    "realestate-5": ("meera", "en-IN", "Got it. And what budget are you looking at?"),
    "realestate-6": ("arjun", "en-IN", "Around eighty lakhs."),
    "realestate-7": ("meera", "en-IN", "We have two-bedroom homes in that range. Would you like to visit the site this Saturday or Sunday?"),
    "realestate-8": ("arjun", "en-IN", "Sunday morning works."),
    "realestate-9": ("meera", "en-IN", "Perfect. I've requested a site visit for Sunday morning. Our team will call you to confirm the time."),
    # Appointment booking, English. Agent Riya, customer Arjun voice.
    "appointment-1": ("riya", "en-IN", "Hello, this is Riya, an AI assistant from SmileCare Dental Clinic. You asked for a check-up appointment. Shall I find you a slot?"),
    "appointment-2": ("arjun", "en-IN", "Yes please. Do you have anything tomorrow?"),
    "appointment-3": ("riya", "en-IN", "Tomorrow we have eleven in the morning, or four in the evening. Which one suits you?"),
    "appointment-4": ("arjun", "en-IN", "Four in the evening."),
    "appointment-5": ("riya", "en-IN", "Done. I've requested four pm tomorrow. The clinic will confirm, and I'll call to remind you an hour before."),
    "appointment-6": ("arjun", "en-IN", "Great, thank you."),
    "appointment-7": ("riya", "en-IN", "You're welcome. See you tomorrow!"),
    # New Year 2027 reel voice-over, English. Meera.
    "newyear-1": ("meera", "en-IN", "Hello, twenty twenty-seven!"),
    "newyear-2": ("meera", "en-IN", "New year. Every lead, called."),
    "newyear-3": ("meera", "en-IN", "Our New Year offer: zero setup, no agent fee, and just four and a half rupees a minute on the ten thousand minute plan."),
    "newyear-4": ("meera", "en-IN", "Only for the first ten customers. Comment New Year to claim, or book a demo at callwale dot com."),
}
_demo_call_cache: dict[str, bytes] = {}


@app.get("/demo-call/{key}.wav")
async def demo_call_line(key: str):
    import base64
    import httpx

    if key not in DEMO_CALL_LINES:
        raise HTTPException(status_code=404, detail="Unknown line")
    voice, lang, text = DEMO_CALL_LINES[key]
    if key not in _demo_call_cache:
        if not settings.sarvam_api_key:
            raise HTTPException(status_code=503, detail="Voice is not configured")
        async with httpx.AsyncClient(timeout=60) as client:
            r = await client.post(
                "https://api.sarvam.ai/text-to-speech",
                headers={"api-subscription-key": settings.sarvam_api_key},
                json={"text": text, "target_language_code": lang, "speaker": SAMPLE_VOICES[voice], "model": "bulbul:v4-flash"},
            )
        if r.status_code != 200:
            logger.error("Demo call line {} failed: Sarvam answered {} {}", key, r.status_code, r.text[:300])
            raise HTTPException(status_code=502, detail="Could not generate the line")
        _demo_call_cache[key] = base64.b64decode(r.json()["audios"][0])
    return Response(content=_demo_call_cache[key], media_type="audio/wav", headers={"Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable"})
