"""A mid-call language switch needs the call's voice settings. SafetyGuard once read self._settings without ever receiving it,
which raised on the first switch and dropped the customer's words (the agent then sat silent for several seconds)."""
import inspect

from app import bot


def test_safety_guard_receives_and_keeps_the_call_settings():
    sig = inspect.signature(bot.SafetyGuard.__init__)
    assert "settings" in sig.parameters
    src = inspect.getsource(bot.SafetyGuard.__init__)
    assert "self._settings = settings" in src


def test_every_settings_attribute_the_guard_reads_is_set_in_its_constructor():
    cls_src = inspect.getsource(bot.SafetyGuard)
    init_src = inspect.getsource(bot.SafetyGuard.__init__)
    import re
    read = set(re.findall(r"self\.(_[a-z_]+)", cls_src))
    methods = {n for n, _ in inspect.getmembers(bot.SafetyGuard, inspect.isfunction)} | {"_" + n for n in ()}
    missing = {a for a in read if a not in init_src and a not in methods and a not in {"_FrameProcessor__"}}
    # attributes the FrameProcessor base class provides are fine
    base = {a for a in missing if hasattr(bot.FrameProcessor, a) or a.startswith("_FrameProcessor")}
    assert not (missing - base), f"read but never set in __init__: {sorted(missing - base)}"
