"""Supabase access for the training run: reads one project and yesterday's calls, and can add one row to training_proposals. Nothing else."""
from __future__ import annotations

import json
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import httpx

from app.session import CallSession, Plan, Training

IST = ZoneInfo("Asia/Kolkata")
# Made from src/lib/industry-profiles.ts; tests/lib/training-industries.test.ts fails if the two ever differ.
INDUSTRIES = json.loads((Path(__file__).parent / "industries.json").read_text(encoding="utf8"))
_TRAINING = ("intro_line", "tone_notes", "dos", "donts", "pricing_reply", "handover_line", "meeting_options", "hours_start", "hours_end", "cutoff_minutes", "examples")


class Store:
    def __init__(self, url: str, key: str, *, transport: httpx.BaseTransport | None = None):
        self._http = httpx.Client(base_url=url.rstrip("/") + "/rest/v1/", headers={"apikey": key, "Authorization": f"Bearer {key}"}, timeout=30, transport=transport)

    def _get(self, table: str, **params: str) -> list[dict[str, Any]]:
        r = self._http.get(table, params=params)
        r.raise_for_status()
        return r.json()

    def session(self, org: str, project: str) -> CallSession:
        """The context a real call would get (see src/lib/voice/session-builder.ts), for a fictional customer."""
        scope = {"org_id": f"eq.{org}", "project_id": f"eq.{project}"}
        if not self._get("project_assignments", select="project_id", **scope):
            raise ValueError("That project does not belong to that organisation.")
        proj = self._get("projects", select="name,category,developer", id=f"eq.{project}")[0]
        kb = self._get("project_kb_versions", select="facts,faqs", project_id=f"eq.{project}", status="eq.approved")
        if not kb:
            raise ValueError("This project has no approved knowledge base.")
        row = (self._get("agent_training", select="*", **scope) or [{}])[0]  # "*" works before and after migration 0035
        category = str(proj.get("category") or "")
        industry = category[9:] if category.startswith("industry:") else "real_estate"
        industry = industry if industry in INDUSTRIES else "other"
        text = lambda v: v if isinstance(v, str) else json.dumps(v, ensure_ascii=False)
        facts = {k: text(v) for k, v in (kb[0].get("facts") or {}).items()}
        if industry != "real_estate":
            facts = {k: v for k, v in facts.items() if k in ("product_information", "qualification_criteria")}
        plans = []
        for p in row.get("closer_plans") or []:
            try:
                plans.append(Plan.model_validate(p))
            except ValueError:
                pass
        extra = {} if industry == "real_estate" else INDUSTRIES[industry]
        return CallSession(call_id="practice", org_id=org, lead_id="practice", project_id=project, customer_name="Sam", company_name=proj.get("developer") or proj["name"], project_name=proj["name"],
                           client_brand=proj.get("developer"), industry=industry, agent=row.get("agent") or "riya", language=row.get("language") or "en-IN", kb_status="approved", facts=facts,
                           faqs=[{"q": text(f["q"]), "a": text(f["a"])} for f in kb[0].get("faqs") or [] if f.get("q") and f.get("a")],
                           training=Training.model_validate({k: row[k] for k in _TRAINING if row.get(k) not in (None, "", [])}),
                           agent_role="closer" if row.get("agent_role") == "closer" else "validator", plans=plans[:3], **extra)

    def yesterdays_calls(self, org: str, project: str, now: datetime | None = None) -> list[dict[str, Any]]:
        """Real calls that ended on the previous day in India, with the lead's name so that it can be removed. Kept in memory only."""
        today = (now or datetime.now(IST)).astimezone(IST).replace(hour=0, minute=0, second=0, microsecond=0)
        rows = self._get("calls", select="transcript,leads(name)", org_id=f"eq.{org}", project_id=f"eq.{project}", connected="is.true", provider="neq.browser_test",
                         **{"and": f"(ended_at.gte.{(today - timedelta(days=1)).isoformat()},ended_at.lt.{today.isoformat()})"}, limit="200")
        return [{"transcript": r["transcript"], "names": [(r.get("leads") or {}).get("name") or ""]} for r in rows if isinstance(r.get("transcript"), list)]

    def save_proposal(self, org: str, project: str, old: dict, new: dict, scores: dict) -> bool:
        """False when migration 0035 has not been applied yet."""
        r = self._http.post("training_proposals", json={"org_id": org, "project_id": project, "old_wording": old, "new_wording": new, "scores": scores}, headers={"Prefer": "return=minimal"})
        if r.status_code == 404:
            return False
        r.raise_for_status()
        return True
