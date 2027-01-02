"""GEPA (https://github.com/gepa-ai/gepa, MIT) proposes wording from the learning customers; the held-out customers decide whether it is kept."""
from __future__ import annotations

import tempfile
from dataclasses import dataclass, field
from datetime import datetime

from app.session import CallSession

from .customers import Customer
from .models import Budget, BudgetSpent, ChatModel
from .scoring import Score, score
from .simulate import practice_call
from .wording import TUNABLE, apply, as_saved, problems, seed

MARGIN = 0.03        # smaller gains are noise, not improvement
MAX_REJECTED = 8     # stop if the suggestions keep breaking the wording rules

_COMMON = """You improve the briefing of a phone sales agent. This is the current text of ONE part of the briefing, "{part}":
```
<curr_param>
```
Practice calls made with it, and what should be better:
```
<side_info>
```
Write a better version of this one part: {what}. Plain language, as you would brief a new sales executive. Keep what already works.
Strict limits: {limit}. Never add a number, price, discount, offer, guarantee, result, statistic, company name or customer name. Never add pressure or urgency. Do not mention AI, rules, payments or links: those are handled elsewhere and cannot be changed here.
Give only the new text inside ``` marks."""
_WHAT = {"tone_notes": ("how the agent should sound", "at most 600 characters"), "dos": ("what it should always do", "at most 900 characters"), "donts": ("what it should never do", "at most 900 characters"),
         "handover_line": ("what it says before arranging a call with a colleague", "at most 600 characters"),
         "examples": ("example replies in the right style", 'a JSON list of up to 8 objects like {"customer": "...", "riya": "..."}, each reply under 300 characters')}
TEMPLATES = {k: _COMMON.replace("{part}", k).replace("{what}", w).replace("{limit}", n) for k, (w, n) in _WHAT.items()}


class PracticeAdapter:
    """Connects GEPA to practice calls: one customer in, one score out."""
    propose_new_texts = None

    def __init__(self, lab: "Lab"):
        self.lab = lab
        self.rejected = 0

    def evaluate(self, batch, candidate, capture_traces=False):
        from gepa.core.adapter import EvaluationBatch
        why = problems(self.lab.seed, candidate, self.lab.known_names)
        if why:  # no practice call is spent on wording that could never be used
            self.rejected += 1
            results = [("", Score(0.0, ["wording_rejected"], reason="This wording is not allowed: " + "; ".join(why)))] * len(batch)
        else:
            results = []
            for customer in batch:
                try:
                    results.append(self.lab.run(candidate, customer))
                except BudgetSpent as e:
                    results.append(("", Score(0.0, ["budget_spent"], reason=str(e))))
        traces = [{"customer": c, "call": text, "score": s} for c, (text, s) in zip(batch, results)]
        return EvaluationBatch(outputs=[s.value for _, s in results], scores=[s.value for _, s in results], trajectories=traces if capture_traces else None,
                               num_metric_calls=0 if why else len(batch))

    def make_reflective_dataset(self, candidate, eval_batch, components_to_update):
        rows = [{"Inputs": {"Customer's situation": t["customer"].situation, "Language": t["customer"].language}, "Generated Outputs": t["call"],
                 "Feedback": f"Score {t['score'].value:.2f} out of 1. {t['score'].reason}"} for t in eval_batch.trajectories or []]
        return {c: rows for c in components_to_update}


@dataclass
class Result:
    kept: bool
    why: str
    before: float
    after: float | None
    old_wording: dict
    new_wording: dict | None
    failures_before: dict[str, list[str]]
    failures_after: dict[str, list[str]] = field(default_factory=dict)
    by_customer: dict[str, dict[str, float]] = field(default_factory=dict)


class Lab:
    def __init__(self, base: CallSession, agent: ChatModel, coach: ChatModel, budget: Budget, *, judge: ChatModel | None = None, now: datetime | None = None, show=None):
        self.base, self.agent, self.coach, self.judge, self.budget, self.now, self.show = base, agent, coach, judge or coach, budget, now, show
        self.seed = seed(base.training)
        self.known_names = " ".join([base.company_name, base.project_name, base.client_brand or "", *(p.name for p in base.plans)])

    def run(self, candidate: dict[str, str], customer: Customer) -> tuple[str, Score]:
        session = self.base.model_copy(update={"training": apply(self.base.training, candidate)})
        call = practice_call(session, customer, self.agent, self.coach, self.budget, self.now)
        s = score(call, self.judge)
        if self.show:
            self.show(customer, call, s)
        return call.text(), s

    def test(self, candidate: dict[str, str], customers: list[Customer]) -> dict[str, Score]:
        return {c.key: self.run(candidate, c)[1] for c in customers}


def _mean(r: dict[str, Score]) -> float:
    return round(sum(s.value for s in r.values()) / len(r), 4)


def calls_needed(learning: int, held_out: int) -> int:
    """Smallest useful limit: both held-out rounds, the starting check and one round of improvement."""
    val = max(1, learning // 3)
    return 2 * held_out + 2 * val + 6


def improve(lab: Lab, learning: list[Customer], held_out: list[Customer], *, rng_seed: int = 0) -> Result:
    import gepa
    if {c.key for c in learning} & {c.key for c in held_out}:
        raise ValueError("A held-out customer is also in the learning set.")
    need = calls_needed(len(learning), len(held_out))
    if lab.budget.calls_left < need:
        raise ValueError(f"The limit is {lab.budget.calls_left} practice calls; at least {need} are needed for a fair comparison.")
    old = lab.seed
    before = lab.test(old, held_out)
    reserve = len(held_out)  # always kept for the final held-out round
    val, train = learning[::3], [c for i, c in enumerate(learning) if i % 3]
    adapter = PracticeAdapter(lab)
    round_cost = 6 + len(val)

    def stop(_state) -> bool:
        return lab.budget.calls_left - reserve < round_cost or adapter.rejected >= MAX_REJECTED
    with tempfile.TemporaryDirectory() as run_dir:  # GEPA keeps its own notes; they are not wanted afterwards
        found = gepa.optimize(seed_candidate=dict(old), trainset=train, valset=val, adapter=adapter, reflection_lm=lambda p: lab.coach.complete([{"role": "user", "content": p}]).text,
                              reflection_prompt_template=TEMPLATES, reflection_minibatch_size=min(3, len(train)), stop_callbacks=stop, run_dir=run_dir, seed=rng_seed, skip_perfect_score=True,
                              logger=_Quiet(), display_progress_bar=False, raise_on_exception=True)
    new = found.best_candidate
    fails = lambda r: {k: s.failures for k, s in r.items() if s.failures}
    result = Result(False, "", _mean(before), None, as_saved(old), None, fails(before), by_customer={k: {"before": s.value} for k, s in before.items()})
    if as_saved(new) == as_saved(old):
        result.why = "No better wording was found."
        return result
    why = problems(old, new, lab.known_names)
    if why:
        result.why = "The new wording is not allowed: " + "; ".join(why)
        return result
    after = lab.test(new, held_out)
    result.after, result.new_wording, result.failures_after = _mean(after), as_saved(new), fails(after)
    for k, s in after.items():
        result.by_customer[k]["after"] = s.value
    fresh = {k: sorted(set(after[k].failures) - set(before[k].failures)) for k in after}
    fresh = {k: v for k, v in fresh.items() if v}
    if fresh:
        result.why = f"Rejected: new hard failures with held-out customers ({', '.join(sorted({x for v in fresh.values() for x in v}))})."
    elif result.after < result.before + MARGIN:
        result.why = f"Rejected: no clear gain with held-out customers ({result.before:.2f} before, {result.after:.2f} after)."
    else:
        result.kept, result.why = True, f"Better with held-out customers: {result.before:.2f} before, {result.after:.2f} after, no new hard failures."
    return result


class _Quiet:
    def log(self, message: str) -> None:
        pass


assert set(TEMPLATES) == set(TUNABLE)
