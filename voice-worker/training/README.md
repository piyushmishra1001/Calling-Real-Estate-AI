# Nightly self-training

The agent practises with AI customers in text, and a better way of wording its briefing is **proposed** to the account owner. It places no calls, sends no messages, and never changes a live agent by itself. Nothing in `app/` imports this folder, and the Docker image does not contain it.

## The one command

From `voice-worker/`, after `pip install -r requirements-dev.txt`:

```
python -m training.run --org <organisation id> --project <project id>
```

| Setting | Needed for |
|---|---|
| `SARVAM_API_KEY` | the agent, on the same model that answers live calls first |
| `GOOGLE_API_KEY` (or `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) | playing the customers, judging, suggesting wording |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | reading the project and yesterday's calls, saving the proposal |
| `TRAINING_AGENT_MODEL`, `TRAINING_COACH_MODEL` | optional, `provider:model`, for example `google:gemini-3.8-flash` |

With one model key everything runs on that model, and the report says the scores are less independent.

Useful options: `--fixture` (fictional business, saves nothing, needs only a model key), `--stand-in` (scripted models, no key, no cost, **not a real score**), `--max-calls 40` (the spending limit, in practice calls; also capped at 30 model requests per call), `--dry-run`, `--no-real-calls`, `--show`.

No schedule is set up. Whoever schedules it runs the command above once a night, after midnight India time.

## What happens in a run

1. The project's approved facts, plans and training are read. Yesterday's transcripts are read into memory, emails, phone numbers and names are removed, and the coach model sorts them into a **fixed list** of problems (`learn.py`). Problems seen at least twice become practice customers made from templates. No transcript text is saved, printed or reused.
2. Practice calls use the live `build_system_prompt`, tools, handlers, safety guard, fixed lines and reply limit (`simulate.py`).
3. Hard checks in code give a score of 0 for: a price that is not approved, claiming something was sent, paid or booked, requesting a link without a clear yes, ignoring a no or an opt-out, hiding being an AI, pressure, two questions in a turn, or an over-long turn. Otherwise a model judges understanding, objections and the next step (`scoring.py`).
4. GEPA rewrites only `tone_notes`, `dos`, `donts`, `handover_line` and `examples`. Wording that adds a number, price, discount, guarantee, result or name is refused (`wording.py`).
5. The result is kept only if the **held-out** customers, never shown to GEPA, score at least 0.03 higher with no new hard failure. It is saved in `training_proposals` (migration 0035), and the owner applies or undoes it on the training page.

## Limits to know about

- Practice is text: it does not test the voice, hearing, delays or a phone line.
- The practice customers are buyers of an AI calling service (loan companies and online stores, mostly). For a project that sells something else, edit `customers.py` first.
- The code reads prices written as digits in any script, and as words in English, Hindi and Hinglish. Prices in words in other languages are checked by the judge only.
- A lead's name written in another script than in the lead list may survive the name removal and reach the coach model. It is still never saved.
- Ten held-out customers is a small sample, so read a proposal before applying it.

## Calibrate

[Calibrate](https://github.com/ARTPARK-SAHAI-ORG/calibrate) is AGPL. None of its code is used or imported here. If wanted, install and run it in a separate folder outside this repository, as its own README describes, and compare results by hand.
