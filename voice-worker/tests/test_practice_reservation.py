import httpx
import pytest
from app.events import EventClient

@pytest.mark.asyncio
@pytest.mark.parametrize("status,payload,allowed", [
    (200, {"ok": True}, True),
    (200, {"ok": False}, False),
    (409, {"error": "monthly_limit_reached"}, False),
    (409, {"error": "expired_or_used"}, False),
    (503, {"error": "quota unavailable"}, False),
])
async def test_practice_reservation_requires_explicit_ack(status, payload, allowed):
    requests = []
    async def handler(request):
        requests.append(request)
        assert request.headers.get("X-Signature")
        return httpx.Response(status, json=payload)
    client = EventClient("https://example.invalid/events", "test-secret", transport=httpx.MockTransport(handler))
    try:
        result = await client.reserve_practice({"type": "practice_started", "call_id": "test"})
        assert (result is None) is allowed
        assert len(requests) == 1
    finally:
        await client.aclose()
