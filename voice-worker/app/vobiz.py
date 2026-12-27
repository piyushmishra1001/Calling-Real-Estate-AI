"""Vobiz call-answer document. Pure helpers, no telephony library, so they are easy to test.

UNVERIFIED against a live Vobiz call. The <Stream> attributes follow Vobiz's public docs
(https://www.vobiz.ai/docs/xml/stream/initiate); confirm them with the first real test call.
"""
from __future__ import annotations

from xml.sax.saxutils import escape, quoteattr

# Seconds a Vobiz call may run before the worker hangs up on its own. Does not depend on any Vobiz request parameter.
MAX_CALL_SECONDS = 600


def ws_url(host: str, token: str, proto: str = "wss", carrier: str = "vobiz") -> str:
    """The audio WebSocket address Vobiz connects to. The signed per-call token rides in the PATH, not a query string:
    the first live call showed the connection arriving with no query parameters at all."""
    return f"{proto}://{host}/ws/{'plivo' if carrier == 'plivo' else 'vobiz'}/{token}"


def answer_xml(stream_url: str, status_url: str = "") -> str:
    """Tell Vobiz to open a two-way mu-law 8 kHz audio stream to our worker.

    keepCallAlive is true, as in Vobiz's and Plivo's documentation: the stream is then the only thing the call does, and the call stays up until our
    side closes the stream (or the worker's own time limit closes it). With "false" Vobiz moves on, finds no more XML and hangs up one second after answering
    (seen on the first live call: "End Of XML Instructions").
    """
    status_attr = f" statusCallbackUrl={quoteattr(status_url)} statusCallbackMethod=\"POST\"" if status_url else ""
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        "<Response>"
        f'<Stream bidirectional="true" keepCallAlive="true" contentType="audio/x-mulaw;rate=8000"{status_attr}>{escape(stream_url)}</Stream>'
        "</Response>"
    )


def host_from_headers(headers) -> tuple[str, str]:
    """Public host and websocket scheme as the carrier sees them (behind a proxy the original host is in x-forwarded-host)."""
    host = headers.get("x-forwarded-host") or headers.get("host") or ""
    proto = (headers.get("x-forwarded-proto") or "https").split(",")[0].strip()
    return host.split(",")[0].strip(), "wss" if proto == "https" else "ws"


__all__ = ["MAX_CALL_SECONDS", "answer_xml", "host_from_headers", "ws_url", "quoteattr"]
