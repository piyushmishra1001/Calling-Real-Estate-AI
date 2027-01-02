"""The nightly run. See training/README.md.

    python -m training.run --org <organisation id> --project <project id>     practise for a real project and save a proposal
    python -m training.run --fixture                                          practise with the fictional setup, save nothing
    python -m training.run --stand-in                                         check the machinery with scripted models, no key, no cost
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from dataclasses import asdict

from loguru import logger

from app.session import CallSession, Training

from .customers import HELD_OUT, LEARNING
from .learn import new_customers
from .models import Budget, ModelUnavailable, choose_models
from .optimise import Lab, calls_needed, improve
from .scoring import JudgeFailed
from .store import Store

DEFAULT_CALLS = 40
REQUESTS_PER_CALL = 30


def fixture_session() -> CallSession:
    """A fictional calling service, so practice never depends on a real project."""
    return CallSession(call_id="practice", org_id="practice", lead_id="practice", project_id="practice", customer_name="Sam", company_name="Dhwani Calls", project_name="Dhwani Calls", industry="other",
                       kb_status="approved", agent_role="closer",
                       facts={"product_information": "AI voice agents that call new enquiries within minutes, ask the questions the business chose, confirm cash on delivery orders, remind customers about payments, and log every "
                                                     "call with a transcript. They speak Hindi, English, Marathi, Tamil, Telugu, Kannada, Bengali, Gujarati, Malayalam, Punjabi, Odia, Assamese and Nepali. They say they are AI. "
                                                     "The business approves every fact the agent may use. Phone number rental is separate."},
                       faqs=[{"q": "Can a person take over?", "a": "Yes, the agent records a callback request and your team calls back."}],
                       plans=[{"name": "Pay as you go", "price": "five rupees per minute", "description": "For starting small, pay only for minutes used"},
                              {"name": "Volume", "price": "four rupees fifty paise per minute", "description": "For businesses using ten thousand minutes a month"}],
                       training=Training(tone_notes="Warm and confident."))


def main(argv: list[str] | None = None, env=os.environ, out=print) -> int:
    ap = argparse.ArgumentParser(prog="python -m training.run", description="Practise with AI customers and propose better wording. Places no calls.")
    ap.add_argument("--org"), ap.add_argument("--project")
    ap.add_argument("--fixture", action="store_true", help="use the fictional setup and save nothing")
    ap.add_argument("--stand-in", action="store_true", help="scripted models: checks the machinery only")
    ap.add_argument("--max-calls", type=int, default=DEFAULT_CALLS, help=f"spending limit in practice calls (default {DEFAULT_CALLS})")
    ap.add_argument("--max-requests", type=int, default=0, help=f"limit on model requests (default {REQUESTS_PER_CALL} per practice call)")
    ap.add_argument("--no-real-calls", action="store_true", help="do not learn from yesterday's calls")
    ap.add_argument("--dry-run", action="store_true", help="print the result, save no proposal")
    ap.add_argument("--show", action="store_true", help="print every practice conversation")
    a = ap.parse_args(argv)
    logger.remove()
    real = not (a.fixture or a.stand_in)
    if real and not (a.org and a.project):
        ap.error("give --org and --project, or use --fixture or --stand-in")
    budget = Budget(a.max_calls, a.max_requests or a.max_calls * REQUESTS_PER_CALL)
    notes: list[str] = []
    try:
        if a.stand_in:
            from .standin import StandInAgent, StandInCoach
            agent, coach = StandInAgent(budget), StandInCoach(budget)
            notes.append("SCRIPTED STAND-IN: these scores test the machinery only and say nothing about the real agent.")
        else:
            models = choose_models(budget, env)
            if models is None:
                out("No practice was run: no model key is set. Set SARVAM_API_KEY (the model live calls use) and GOOGLE_API_KEY (customers and judge). See training/README.md.")
                return 2
            agent, coach, notes = models
        learning, learned, store = list(LEARNING), {}, None
        if real:
            if not (env.get("SUPABASE_URL") and env.get("SUPABASE_SERVICE_ROLE_KEY")):
                out("No practice was run: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are needed to read the project.")
                return 2
            store = Store(env["SUPABASE_URL"], env["SUPABASE_SERVICE_ROLE_KEY"])
            base = store.session(a.org, a.project)
        else:
            base = fixture_session()
        if budget.max_calls < (need := calls_needed(len(learning) + 4 * real, len(HELD_OUT))):
            out(f"No practice was run: --max-calls must be at least {need}.")
            return 2
        if store and not a.no_real_calls:
            extra, learned = new_customers(store.yesterdays_calls(a.org, a.project), coach)
            learning += extra

        def show(c, call, s):
            out(f"\n--- {c.key} ({s.value:.2f}) {', '.join(s.failures)}\n{call.text()}")
        r = improve(Lab(base, agent, coach, budget, show=show if a.show else None), learning, HELD_OUT)
    except (ModelUnavailable, JudgeFailed, ValueError) as e:
        out(f"Stopped, nothing saved: {e}")
        return 1
    saved = None
    if r.kept and store and not a.dry_run:
        scores = {"before": r.before, "after": r.after, "held_out": len(HELD_OUT), "by_customer": r.by_customer, "agent_model": agent.name, "judge_model": coach.name, "practice_calls": budget.calls}
        saved = store.save_proposal(a.org, a.project, r.old_wording, r.new_wording, scores)
        notes.append("Saved as a proposal. The account owner can apply it on the training page." if saved else "NOT saved: the training_proposals table does not exist yet (migration 0034).")
    out(json.dumps({"result": asdict(r), "saved": saved, "agent_model": agent.name, "coach_model": coach.name, "practice_calls": budget.calls, "model_requests": budget.requests,
                    "problems_in_yesterdays_calls": learned, "notes": notes}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
