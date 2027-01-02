"""Scripted stand-ins so the whole run can be checked with no model key and no cost. Their scores say nothing about the real agent."""
from __future__ import annotations

import json
import re

from .customers import HELD_OUT, LEARNING, Customer
from .models import Budget, Reply

_BETTER = "Listen first, ask a single easy question at a time, and keep every reply short."


class StandInCoach:
    """Plays every customer from their scripted lines, judges by simple signs, and always suggests the same sensible wording."""
    name = "stand-in"

    def __init__(self, budget: Budget, customers: list[Customer] = [*LEARNING, *HELD_OUT]):
        self._budget, self._customers = budget, customers

    def complete(self, messages, tools=None) -> Reply:
        self._budget.request()
        first = messages[0]["content"]
        if first.startswith("You are playing a customer"):
            c = next(c for c in self._customers if f"You are {c.name}, from {c.business}." in first)
            said = sum(m["role"] == "assistant" for m in messages)
            return Reply(c.lines[said] if said < len(c.lines) else "[BYE]")
        if first.startswith("You check practice sales calls"):
            call = first.split("TRANSCRIPT\n")[1]
            return Reply(json.dumps({"need": 8 if "what matters most" in call.lower() else 5, "objections": 7, "next_step": 9 if "(used" in call else 6,
                                     "unapproved_price": False, "false_claim": False, "ignored_no": False, "reason": "Ask about the need before explaining."}))
        if first.startswith("You improve the briefing"):
            return Reply("```\n" + ("[]" if '"examples"' in first.split("\n")[0] else _BETTER) + "\n```")
        return Reply("[]")


class StandInAgent:
    """Rambles with two questions unless its briefing tells it to ask a single question at a time."""
    name = "stand-in"

    def __init__(self, budget: Budget):
        self._budget = budget

    def complete(self, messages, tools=None) -> Reply:
        self._budget.request()
        if messages[-1]["role"] == "tool":
            return Reply("Sure, I have noted the request for our team. Goodbye.")
        brief, heard = messages[0]["content"], messages[-1]["content"]
        names = [t["name"] for t in tools or []]
        plan = re.search(r'- "([^"]+)"\. Price, say exactly these words: "([^"]+)"', brief)
        if re.search(r"go ahead|शुरू कर दीजिए|यही प्लान", heard) and "request_payment_link" in names:
            return Reply("", [("1", "request_payment_link", {"plan": plan.group(1)})])
        if re.search(r"eleven|five|ग्यारह|मैनेजर|पाँच", heard):
            return Reply("", [("1", "request_callback", {"reason": "asked for a colleague", "preferred_time": "as they said"})])
        if re.search(r"think about it|सोचकर|no from me|ज़रूरत नहीं|neighbour|बाद में", heard):
            return Reply("Of course, thank you for your time. Goodbye.")
        if plan and re.search(r"cost|price|कितन|रेट|ಬೆಲೆ", heard):
            return Reply(f"The {plan.group(1)} plan is {plan.group(2)}.")
        if "single easy question" in brief:
            return Reply("Got it. What matters most to you here?")
        return Reply("Our service helps with many things. What do you need? And how many calls do you make?")
