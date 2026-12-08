from unittest.mock import AsyncMock
import pytest
from app.tools import CallState, make_handlers

@pytest.mark.asyncio
@pytest.mark.parametrize("acknowledged", [True, False])
async def test_callback_does_not_confirm_an_unsaved_request(session, acknowledged):
    state = CallState()
    events = AsyncMock()
    events.send.return_value = acknowledged
    handlers = make_handlers(session, state, events, AsyncMock())
    result = await handlers["request_callback"]({"reason": "Sales discussion", "preferred_time": "tomorrow 11:30 AM"})
    assert result["ok"] is acknowledged
    if acknowledged:
        assert state.callback_requested["preferred_time"] == "tomorrow 11:30 AM"
        assert result["status"] == "requested"
    else:
        assert state.callback_requested is None
        assert "not acknowledged" in result["note"]
