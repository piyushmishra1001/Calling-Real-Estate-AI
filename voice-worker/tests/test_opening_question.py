"""The agent called them, so it must never open with "what are you looking for?" or claim an enquiry the intro does not mention."""
import pytest

from app.guard import is_affirmative
from app.prompt import build_system_prompt
from app.session import Training

OWN = Training(intro_line="Thanks {name}! I'm Riya, the AI voice agent from {company}. Is now a good time for two quick questions?", dos="First ask what their business does.")


def test_the_line_is_banned_for_every_project(session):
    for s in (session, session.model_copy(update={"industry": "other", "client_brand": "CallWale AI", "training": OWN})):
        p = build_system_prompt(s)
        assert "never ask an open question like" in p
        assert "question about what they are looking for" not in p


def test_own_training_gives_the_first_question_and_the_intro(session):
    p = build_system_prompt(session.model_copy(update={"industry": "other", "client_brand": "CallWale AI", "training": OWN}))
    assert "Thanks Asha! I'm Riya, the AI voice agent from CallWale AI" in p
    assert 'first question your BUSINESS TRAINING gives' in p
    assert "Sunrise Heights enquiry" not in p  # no made-up enquiry


@pytest.mark.parametrize("said", ["हा", "Hoon.", "Yes, tell me.", "हाँ बताइए", "Bolo."])
def test_short_yes_plays_the_fixed_intro(said):
    assert is_affirmative(said)


@pytest.mark.parametrize("said", ["No, tell me who this is", "हाँ नमस्ते, हाँ गोपी बोल रही हूँ।", "Nahi.", "wrong number"])
def test_other_replies_do_not(said):
    assert not is_affirmative(said)
