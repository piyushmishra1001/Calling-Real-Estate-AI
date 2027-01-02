"""One small chat client for every provider the worker already supports, and the spending limit."""
from __future__ import annotations

import json
import os
import time
from dataclasses import dataclass, field
from typing import Any, Protocol

import httpx

# Fixed addresses, and only the worker's own key names: credentials belonging to anything else on the machine are never picked up.
PROVIDERS = {
    "sarvam": ("https://api.sarvam.ai/v1/chat/completions", "SARVAM_API_KEY", "sarvam-105b-conversations"),
    "google": ("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", "GOOGLE_API_KEY", "gemini-3.8-flash"),
    "openai": ("https://api.openai.com/v1/chat/completions", "OPENAI_API_KEY", "gpt-4o-mini"),
    "anthropic": ("https://api.anthropic.com/v1/chat/completions", "ANTHROPIC_API_KEY", "claude-haiku-4-5"),
}


class BudgetSpent(Exception):
    pass


class ModelUnavailable(Exception):
    """The provider failed. The run stops: a provider problem must never be scored as the agent's mistake."""


@dataclass
class Budget:
    """Counts practice calls and every model request. Both are hard limits."""
    max_calls: int
    max_requests: int
    calls: int = 0
    requests: int = 0

    def practice_call(self) -> None:
        if self.calls >= self.max_calls:
            raise BudgetSpent(f"practice call limit of {self.max_calls} reached")
        self.calls += 1

    def request(self) -> None:
        if self.requests >= self.max_requests:
            raise BudgetSpent(f"model request limit of {self.max_requests} reached")
        self.requests += 1

    @property
    def calls_left(self) -> int:
        return self.max_calls - self.calls


@dataclass
class Reply:
    text: str
    tool_calls: list[tuple[str, str, dict[str, Any]]] = field(default_factory=list)  # (id, name, arguments)


class ChatModel(Protocol):
    name: str

    def complete(self, messages: list[dict[str, Any]], tools: list[dict[str, Any]] | None = None) -> Reply: ...


class HttpModel:
    def __init__(self, provider: str, model: str, key: str, budget: Budget, *, transport: httpx.BaseTransport | None = None, pause: float = 1.0):
        self.name, self._model, self._key, self._budget, self._pause = f"{provider}:{model}", model, key, budget, pause
        self._url = PROVIDERS[provider][0]
        self._http = httpx.Client(timeout=60, transport=transport)

    def complete(self, messages, tools=None) -> Reply:
        body: dict[str, Any] = {"model": self._model, "messages": messages}
        if tools:
            body["tools"] = [{"type": "function", "function": {"name": t["name"], "description": t["description"],
                              "parameters": {"type": "object", "properties": t["properties"], "required": t["required"]}}} for t in tools]
        why = ""
        for attempt in range(3):
            self._budget.request()  # a retry is a request too
            try:
                r = self._http.post(self._url, json=body, headers={"Authorization": f"Bearer {self._key}"})
                if r.status_code == 200:
                    return self._parse(r.json())
                why = f"HTTP {r.status_code}"
                if r.status_code < 500 and r.status_code != 429:
                    break
            except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as e:
                why = type(e).__name__
            time.sleep(self._pause * 2 ** attempt)
        raise ModelUnavailable(f"{self.name} failed: {why}")

    @staticmethod
    def _parse(data: dict[str, Any]) -> Reply:
        m = data["choices"][0]["message"]
        calls = []
        for c in m.get("tool_calls") or []:
            try:
                args = json.loads(c["function"].get("arguments") or "{}")
            except ValueError:
                args = {}
            calls.append((str(c.get("id") or f"call_{len(calls)}"), c["function"]["name"], args if isinstance(args, dict) else {}))
        return Reply(str(m.get("content") or "").strip(), calls)


def choose_models(budget: Budget, env=os.environ) -> tuple[ChatModel, ChatModel, list[str]] | None:
    """(the agent's model, the model that plays customers, judges and suggests wording, notes). None when no key is set.

    The agent should practise on the model live calls use (Sarvam first, as in app/bot.py); otherwise the report says so."""
    def pick(setting: str, order: list[str]):
        want = env.get(setting, "")
        if want:
            provider, _, model = want.partition(":")
            if provider not in PROVIDERS or not env.get(PROVIDERS[provider][1]):
                raise ValueError(f"{setting}={provider}... needs {PROVIDERS[provider][1] if provider in PROVIDERS else 'one of ' + ', '.join(PROVIDERS)}")
        else:
            provider = next((p for p in order if env.get(PROVIDERS[p][1])), "")
            model = env.get("LLM_MODEL", "") if provider == env.get("LLM_PROVIDER", "anthropic").lower() else ""
        return HttpModel(provider, model or PROVIDERS[provider][2], env[PROVIDERS[provider][1]], budget) if provider else None
    agent = pick("TRAINING_AGENT_MODEL", ["sarvam", "google", "openai", "anthropic"])
    coach = pick("TRAINING_COACH_MODEL", ["google", "openai", "anthropic", "sarvam"])
    if not agent or not coach:
        return None
    notes = []
    if not agent.name.startswith("sarvam:"):
        notes.append(f"The agent practised on {agent.name}, not on the Sarvam model that answers live calls first.")
    if agent.name == coach.name:
        notes.append("The same model played the agent, the customers and the judge, so the scores are less independent.")
    return agent, coach, notes
