"""One call's context. The worker receives only what Riya needs; the whole CRM is never sent here."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import time
import zlib
from typing import Literal

from pydantic import BaseModel, Field


class Example(BaseModel):
    customer: str = Field(max_length=200)
    riya: str = Field(max_length=300)


class Training(BaseModel):
    """What the partner taught Riya for this project (portal: Train how Riya talks). Everything optional; defaults apply."""
    intro_line: str = Field("", max_length=300)
    tone_notes: str = Field("", max_length=600)
    dos: str = Field("", max_length=900)
    donts: str = Field("", max_length=900)
    pricing_reply: str = Field("", max_length=600)
    handover_line: str = Field("", max_length=600)
    meeting_options: str = Field("a Google Meet or a phone call", max_length=80)
    hours_start: int = Field(9, ge=0, le=23)
    hours_end: int = Field(21, ge=1, le=24)
    cutoff_minutes: int = Field(20 * 60, ge=0, le=1439)
    examples: list[Example] = Field(default_factory=list, max_length=8)


class Plan(BaseModel):
    """One offer the account owner approved for the closer. `price` is the exact wording to say aloud."""
    name: str = Field(min_length=1, max_length=40)
    price: str = Field(min_length=1, max_length=80)
    description: str = Field(min_length=1, max_length=200)


class CallSession(BaseModel):
    call_id: str                    # calls.id in the LeadPilot database
    org_id: str
    lead_id: str
    project_id: str
    customer_name: str
    company_name: str
    project_name: str
    language: Literal["en-IN", "hi-IN", "mr-IN", "kn-IN", "gu-IN", "bn-IN", "ta-IN", "te-IN", "ml-IN", "pa-IN", "od-IN", "as-IN", "ne-IN"] = "en-IN"
    industry: Literal["real_estate", "education", "finance", "insurance", "collections", "healthcare", "automotive", "agriculture", "solar", "retail", "travel", "recruitment", "support", "other"] = "real_estate"
    client_brand: str | None = None
    agent: Literal["riya", "arjun", "meera"] = "riya"   # which voice persona speaks
    kb_status: str                  # must be "approved"; anything else is refused
    facts: dict[str, str] = Field(default_factory=dict)
    faqs: list[dict[str, str]] = Field(default_factory=list)
    enquiry_type: Literal["residential", "commercial"] | None = None
    configuration: str | None = None
    training: Training = Field(default_factory=Training)
    # Industry details the agent may find out (non-property products), what is already known, and what a booked meeting is called.
    capture_fields: list[dict] = Field(default_factory=list)
    known_fields: dict[str, str] = Field(default_factory=dict)
    appointment_noun: str | None = None
    # Free start times worked out by the app from the team's hours and visits already booked: {"2027-01-03": [["09:00", "12:30"], ...]} (first and last start, every 30 minutes).
    inbound: bool = False           # the customer called us (no outbound opening question)
    open_windows: dict[str, list[list[str]]] = Field(default_factory=dict)
    # "closer" may offer the approved plans and request a payment link. Without at least one plan it behaves exactly as the validator.
    agent_role: Literal["validator", "closer"] = "validator"
    plans: list[Plan] = Field(default_factory=list, max_length=3)

    @property
    def is_closer(self) -> bool:
        return self.agent_role == "closer" and bool(self.plans)


class SessionStore:
    """Short-lived, in-memory. A session is registered just before the provider connects and used once."""

    def __init__(self, ttl_seconds: int = 300):
        self._ttl = ttl_seconds
        self._items: dict[str, tuple[float, CallSession]] = {}

    def put(self, token: str, session: CallSession) -> None:
        self._purge()
        self._items[token] = (time.monotonic() + self._ttl, session)

    def take(self, token: str) -> CallSession | None:
        self._purge()
        item = self._items.pop(token, None)
        return item[1] if item else None

    def _purge(self) -> None:
        now = time.monotonic()
        for k in [k for k, (exp, _) in self._items.items() if exp < now]:
            del self._items[k]


class SignedSessions:
    """Stateless call tokens, so any serverless instance can accept a call that another instance registered.

    The token carries the (compressed) session and an expiry, signed with the shared secret. It cannot be forged or
    edited. Single use is enforced per instance only (a replay inside the short window on another instance is possible),
    which is acceptable for a call that one person starts from the CRM; the browser path also allows one call at a time.
    """

    def __init__(self, ttl_seconds: int = 300):
        self._ttl = ttl_seconds
        self._used: dict[str, float] = {}

    @staticmethod
    def _mac(secret: str, payload: str) -> str:
        return base64.urlsafe_b64encode(hmac.new(secret.encode(), payload.encode(), hashlib.sha256).digest()).decode().rstrip("=")

    def issue(self, secret: str, session: CallSession) -> str:
        raw = json.dumps({"exp": time.time() + self._ttl, "s": session.model_dump()}, separators=(",", ":")).encode()
        payload = base64.urlsafe_b64encode(zlib.compress(raw)).decode().rstrip("=")
        return f"{payload}.{self._mac(secret, payload)}"

    def valid(self, secret: str, token: str) -> bool:
        """Signature and expiry only. Does not use the token up, so the carrier can fetch the answer document first."""
        try:
            payload, mac = token.rsplit(".", 1)
            if not secret or not hmac.compare_digest(self._mac(secret, payload), mac):
                return False
            data = json.loads(zlib.decompress(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))))
            return data["exp"] >= time.time() and mac not in self._used
        except Exception:
            return False

    def take(self, secret: str, token: str) -> CallSession | None:
        try:
            payload, mac = token.rsplit(".", 1)
            if not secret or not hmac.compare_digest(self._mac(secret, payload), mac):
                from loguru import logger
                logger.warning("Session token refused: signature mismatch (token_len={})", len(token))
                return None
            data = json.loads(zlib.decompress(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))))
            now = time.time()
            if data["exp"] < now:
                from loguru import logger
                logger.warning("Session token refused: expired {}s ago", int(now - data["exp"]))
                return None
            self._used = {k: v for k, v in self._used.items() if v > now}
            if mac in self._used:
                from loguru import logger
                logger.warning("Session token refused: already used on this instance")
                return None
            self._used[mac] = data["exp"]
            return CallSession.model_validate(data["s"])
        except Exception as e:  # say why, never the token itself
            from loguru import logger
            logger.warning("Session token refused: {}: {}", type(e).__name__, str(e)[:300])
            return None

    # Short references: Vobiz cuts the audio-stream address at about 1,000 characters, so the full session token cannot ride in it.
    # The reference carries only the call id; the worker fetches the session from the app (signed) when the carrier connects.
    def ref(self, secret: str, call_id: str) -> str:
        exp = int(time.time() + self._ttl)
        return f"{call_id}.{exp}.{self._mac(secret, f'ref:{call_id}.{exp}')}"

    def call_id_of(self, secret: str, token: str) -> str | None:
        """The call id inside a full session token, once its signature and expiry check out. Does not use the token up."""
        try:
            payload, mac = token.rsplit(".", 1)
            if not secret or not hmac.compare_digest(self._mac(secret, payload), mac):
                return None
            data = json.loads(zlib.decompress(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))))
            return str(data["s"]["call_id"]) if data["exp"] >= time.time() else None
        except Exception:
            return None

    def take_ref(self, secret: str, token: str) -> str | None:
        """Checks a short reference and uses it up (per instance). Returns the call id, or None."""
        try:
            call_id, exp, mac = token.rsplit(".", 2)
            if not secret or not hmac.compare_digest(self._mac(secret, f"ref:{call_id}.{exp}"), mac) or int(exp) < time.time():
                return None
            now = time.time()
            self._used = {k: v for k, v in self._used.items() if v > now}
            if mac in self._used:
                return None
            self._used[mac] = float(exp)
            return call_id
        except Exception:
            return None
