"""Canonical connected-speech examples as tests. Run: cd backend && python -m pytest tests/test_connected_speech.py -q"""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from utils.connected_speech import connect, parse_ipa, plain  # noqa: E402
from utils.transcriber import transcribe  # noqa: E402


def cs(text, dialect="RP", level=1):
    return plain(connect(transcribe(text, dialect, True), dialect, level))


# (rule, text, dialect, produced form). "canon" = form written in the canonical, when it differs only by notation/prosody.
LEVEL_1 = [
    ("LINK-01", "far away", "RP", "fɑːɹ‿əˈweɪ"),
    ("LINK-01", "here is", "RP", "hɪəɹ‿ɪz"),
    ("LINK-01", "more and more", "RP", "mɔːɹ‿ənd mɔː"),
    ("LINK-01", "mother and", "RP", "ˈmʌðəɹ‿ənd"),
    ("LINK-03", "I agree", "RP", "aɪʲ əˈɡɹiː"),
    ("LINK-03", "the end", "RP", "ðiʲ end"),
    ("LINK-03", "they are", "RP", "ðeɪʲ ə"),
    ("LINK-03", "he is", "RP", "hiʲ ɪz"),
    ("LINK-04", "go on", "RP", "ɡəʊʷ ɒn"),
    ("LINK-04", "too often", "RP", "tuːʷ ˈɒfən"),
    ("LINK-04", "how are you", "RP", "haʊʷ ə ju"),
    ("LINK-04", "do it", "RP", "duʷ ɪt"),
    ("LINK-05", "an apple", "RP", "ən‿ˈæpəl"),
    ("LINK-05", "pick it up", "RP", "pɪk‿ɪt‿ʌp"),
    ("LINK-05", "not at all", "RP", "nɒt‿ət‿ɔːl"),
    ("LINK-03", "I agree", "US", "aɪʲ əˈɡɹiː"),
    ("LINK-04", "go on", "US", "ɡoʊʷ ɑn"),
    ("LINK-05", "far away", "US", "fɑɹ‿əˈweɪ"),
    ("LINK-05", "mother and", "US", "ˈmʌðɚ‿ənd"),
]
BLOCKED = [
    ("pausa blocca il linking", "far, away", "RP", "fɑː, əˈweɪ"),
    ("a capo blocca il linking", "pick\nit", "RP", "pɪk\nɪt"),
    ("intrusive r non al livello 1", "law and order", "RP", "lɔː ənd‿ˈɔːdə"),
    ("consonante + consonante", "big dog", "RP", "bɪɡ dɒɡ"),
    ("/h/ iniziale non lega al livello 1", "tell her", "RP", "tel hə"),
    ("parola non trovata blocca", "far 2024", "RP", "fɑː [2024]"),
]


@pytest.mark.parametrize("rule,text,dialect,expected", LEVEL_1 + BLOCKED)
def test_level_1(rule, text, dialect, expected):
    assert cs(text, dialect) == expected, rule


def test_parse_keeps_stress_on_vowel():
    assert parse_ipa("əˈɡɹiː") == [("ə", ""), ("ɡ", ""), ("ɹ", ""), ("iː", "ˈ")]
    assert parse_ipa("tʃɜːtʃ")[0] == ("tʃ", "")


def test_segmental_untouched():
    text = "I can't believe that the classes of 2024 weren't recorded."
    seg = transcribe(text, "RP", True)
    con = connect(seg, "RP", 1)
    assert [t["text"] for t in seg] == [t["text"] for t in con]
    assert [t.get("ipa") or "" for t in seg] == ["".join(p["t"] for p in t.get("parts", [])) for t in con]


def test_api_gate():
    import asyncio
    from types import SimpleNamespace as N
    from routers.transcriber import TranscribeIn, build_transcriber_router
    router = build_transcriber_router(lambda: None)
    run = next(r.endpoint for r in router.routes if r.path == "/transcriber" and "POST" in r.methods)
    req = N(headers={}, client=N(host="test"))
    body = TranscribeIn(text="far away", dialect="RP", weak=True)
    free = (None, {"role": "lead"}, {"role": "lecture"}, {"role": "subscriber", "access_expires_at": "2000-01-01T00:00:00+00:00"})
    paid = [{"role": r} for r in ("subscriber", "group", "individual", "collaborator", "editor", "manager", "admin")]
    for user in (*free, *paid):
        res = asyncio.run(run(body, req, user))
        assert res["connected"]["levels"]["1"][0]["link"]["rule"] == "LINK-01", user
    for user in free:
        res = asyncio.run(run(body, req, user))
        assert set(res["connected"]["levels"]) == {"1"}, user
        assert all(r["level"] == 1 for r in res["connected"]["rules"].values()), user
