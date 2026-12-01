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


LEVEL_2 = [
    ("ELID-01", "next day", "RP", "neks deɪ"),
    ("ELID-01", "last chance", "RP", "lɑːs tʃɑːns"),
    ("ELID-01 (+ /n/ → /m/)", "hand made", "RP", "hæm meɪd"),
    ("ELID-01", "must be", "RP", "məs bi"),
    ("ELID-01 and (+ /n/ → /m/)", "more and more", "RP", "mɔːɹ‿əm mɔː"),
    ("ELID-01 and", "mother and", "RP", "ˈmʌðəɹ‿ən"),
    ("ELID-01 mai -ed (la /t/ resta; /k/ non rilasciata)", "asked me", "RP", "ɑːsk̚t mi"),
    ("ELID-01 solo st ft nd ld (la /t/ resta, non rilasciata)", "don't be", "RP", "dəʊnt̚ bi"),
    ("ELID-01 solo st ft nd ld (la /t/ resta, non rilasciata)", "felt bad", "RP", "felt̚ bæd"),
    ("ELID-01 non davanti a /h/", "last house", "RP", "lɑːst haʊs"),
    ("ELID-02", "acts", "RP", "æks"),
    ("ELID-02", "sixths", "RP", "sɪksθ"),
    ("ELID-02", "twelfths", "RP", "twelfθ"),
    ("ELID-02", "months", "RP", "mʌns"),
    ("ELID-02", "clothes", "US", "kloʊz"),
    ("ELID-02", "friends and family", "RP", "fɹenz‿ən ˈfæmli"),
    ("ELID-03", "give him", "RP", "ɡɪv‿ɪm"),
    ("ELID-03", "tell her", "RP", "tel‿ə"),
    ("ELID-03", "should have", "RP", "ʃəd‿əv"),
    ("ELID-03", "what has he", "RP", "wɒt‿əz‿i"),
    ("ELID-03 non a inizio frase", "He told me", "RP", "hi təʊl mi"),
    ("ELID-03 non dopo pausa", "Yes, he is", "RP", "jes, hiʲ ɪz"),
    ("ELID-03 mai parole piene", "a happy house", "RP", "ə ˈhæpi haʊs"),
    ("ELID-03 + LINK-01", "for him", "RP", "fəɹ‿ɪm"),
    ("ELID-04", "memory", "RP", "ˈmemɹi"),
    ("ELID-04", "camera", "US", "ˈkæmɹə"),
    ("ELID-04 (+ GLOT-03 a fine testo)", "different", "US", "ˈdɪfɹənʔ"),
    ("ELID-04", "history", "US", "ˈhɪstɹi"),
    ("ELID-04", "comfortable", "US", "ˈkʌmftɚbəl"),
    ("ELID-04", "secretary", "RP", "ˈsekɹətɹi"),
    ("ELID-04 mai regola generale", "police", "RP", "pəˈliːs"),
    ("ELID-05", "waste of time", "RP", "weɪst‿ə taɪm"),
    ("ELID-05", "cup of tea", "RP", "kʌp‿ə tiː"),
    ("ELID-05", "lots of money", "RP", "lɒts‿ə ˈmʌni"),
    ("ELID-05 non davanti a vocale", "of apples", "RP", "əv‿ˈæpəlz"),
    ("ASSIM-02", "don't you", "RP", "dəʊntʃ‿u"),
    ("ASSIM-02", "would you", "RP", "wədʒ‿u"),
    ("ASSIM-02", "got you", "RP", "ɡɒtʃ‿u"),
    ("ASSIM-02", "did you", "RP", "dɪdʒ‿u"),
    ("ASSIM-02 vince su ELID-01", "last year", "RP", "lɑːstʃ‿ɪə"),
    ("LINK-02", "law and order", "RP", "lɔːɹ‿ən‿ˈɔːdə"),
    ("LINK-02", "idea of", "RP", "aɪˈdɪəɹ‿əv"),
    ("LINK-02 (+ GLOT-03 a fine testo)", "media event", "RP", "ˈmiːdɪəɹ‿ɪˈvenʔ"),
    ("LINK-02", "banana and", "RP", "bəˈnɑːnəɹ‿ən"),
    ("LINK-02 solo RP", "law and order", "US", "lɔ ən‿ˈɔɹɾɚ"),
    ("FLAP-01", "better", "US", "ˈbɛɾɚ"),
    ("FLAP-01", "city", "US", "ˈsɪɾi"),
    ("FLAP-01", "water", "US", "ˈwɔɾɚ"),
    ("FLAP-01", "ladder", "US", "ˈlæɾɚ"),
    ("FLAP-01", "forty", "US", "ˈfɔɹɾi"),
    ("FLAP-01", "party", "US", "ˈpɑɹɾi"),
    ("FLAP-01", "dirty", "US", "ˈdɝɾi"),
    ("FLAP-01", "atom", "US", "ˈæɾəm"),
    ("FLAP-01 (+ GLOT-03 a fine testo)", "get it", "US", "ɡɛɾ‿ɪʔ"),
    ("FLAP-01", "not at all", "US", "nɑɾ‿əɾ‿ɔl"),
    ("FLAP-01", "a lot of", "US", "ə lɑɾ‿əv"),
    ("FLAP-01", "shut up", "US", "ʃʌɾ‿ʌp"),
    ("FLAP-01 non prima di tonica", "attend", "US", "əˈtɛnd"),
    ("FLAP-01 non a inizio parola", "a table", "US", "ə ˈteɪbəl"),
    ("FLAP-01 non dopo /n/ (livello 3)", "winter", "US", "ˈwɪntɚ"),
    ("FLAP-01 solo GenAm", "better city", "RP", "ˈbetə ˈsɪti"),
]


@pytest.mark.parametrize("rule,text,dialect,expected", LEVEL_2)
def test_level_2(rule, text, dialect, expected):
    assert cs(text, dialect, 2) == expected, rule


@pytest.mark.parametrize("rule,text,dialect,expected", LEVEL_2)
def test_level_1_has_no_level_2_rules(rule, text, dialect, expected):
    from utils.connected_speech import RULES
    for t in connect(transcribe(text, dialect, True), dialect, 1):
        ids = [p.get("rule") for p in t.get("parts", [])] + [t.get("link", {}).get("rule")]
        assert all(RULES[i]["level"] == 1 for i in ids if i), rule


LEVEL_3 = [
    ("ASSIM-01", "good boy", "RP", "ɡʊb bɔɪ"),
    ("ASSIM-01", "ten men", "RP", "tem men"),
    ("ASSIM-01", "that boy", "RP", "ðəp bɔɪ"),
    ("ASSIM-01 (+ GLOT-03 a fine testo)", "that cat", "RP", "ðək kæʔ"),
    ("ASSIM-01", "good girl", "RP", "ɡʊɡ ɡɜːl"),
    ("ASSIM-01", "ten girls", "RP", "teŋ ɡɜːlz"),
    ("ASSIM-01", "good boy", "US", "ɡʊb bɔɪ"),
    ("ELID-01 alimenta ASSIM-01", "hand made", "RP", "hæm meɪd"),
    ("ASSIM-01 solo dopo vocale", "don't be", "RP", "dəʊnt̚ bi"),
    ("ASSIM-01 solo dopo vocale", "asked me", "RP", "ɑːsk̚t mi"),
    ("ASSIM-01 solo davanti a bilabiale/velare", "ten days", "RP", "ten deɪz"),
    ("ASSIM-01 la pausa blocca", "good, boy", "RP", "ɡʊd, bɔɪ"),
    ("ASSIM-04", "this year", "RP", "ðɪʃ‿ɪə"),
    ("ASSIM-04", "as you know", "RP", "əʒ‿u nəʊ"),
    ("ASSIM-04", "miss you", "RP", "mɪʃ‿u"),
    ("ASSIM-02 resta", "last year", "RP", "lɑːstʃ‿ɪə"),
    ("FLAP-02", "winter", "US", "ˈwɪnɚ"),
    ("FLAP-02", "twenty", "US", "ˈtwɛni"),
    ("FLAP-02", "interview", "US", "ˈɪnɚˌvjuː"),
    ("FLAP-02", "wanted", "US", "ˈwɔnɪd"),
    ("FLAP-02 non prima di tonica", "until", "US", "ənˈtɪl"),
    ("FLAP-02 solo GenAm", "winter", "RP", "ˈwɪntə"),
]
LEVEL_3_AT_2 = [("that boy", "RP", "ðət̚ bɔɪ"), ("good girl", "RP", "ɡʊd̚ ɡɜːl"), ("ten girls", "RP", "ten ɡɜːlz"), ("this year", "RP", "ðɪs jɪə"), ("winter", "US", "ˈwɪntɚ"), ("twenty", "US", "ˈtwɛnti")]


@pytest.mark.parametrize("rule,text,dialect,expected", LEVEL_3)
def test_level_3(rule, text, dialect, expected):
    assert cs(text, dialect, 3) == expected, rule


@pytest.mark.parametrize("text,dialect,expected", LEVEL_3_AT_2)
def test_fast_speech_is_not_in_level_2(text, dialect, expected):
    assert cs(text, dialect, 2) == expected


def test_level_3_rules_are_marked_fast():
    from utils.connected_speech import RULES
    fast = {i for i, r in RULES.items() if r["level"] == 3}
    assert fast == {"ASSIM-01", "ASSIM-04", "FLAP-02", "GLOT-04"} and all(RULES[i].get("fast") for i in fast)
    assert not any(r.get("fast") for r in RULES.values() if r["level"] in (1, 2))


def test_tuesday_shows_both_forms_without_applying():
    for word, ref, alt in (("Tuesday", "ˈtjuːzdeɪ", "ˈtʃuːzdeɪ"), ("tune", "tjuːn", "tʃuːn"), ("during", "ˈdjʊəɹɪŋ", "ˈdʒʊəɹɪŋ"), ("reduce", "ɹɪˈdjuːs", "ɹɪˈdʒuːs")):
        for level in (1, 2, 3):
            tok = connect(transcribe(word, "RP", True), "RP", level)[0]
            assert "".join(p["t"] for p in tok["parts"]) == ref and tok["variant"] == {"ipa": alt, "rule": "ASSIM-03"}
    assert "variant" not in connect(transcribe("tune", "US", True), "US", 2)[0]


def test_lexicon_is_a_closed_list():
    from utils.connected_speech import lexicon
    lex = lexicon()
    assert not {"elaborate", "corporate", "asked", "police"} & (set(lex["ELID-02"]) | set(lex["ELID-04"]))
    assert len(lex["ELID-02"]) == 40 and len(lex["ELID-04"]) == 53
    assert lex["ELID-02"]["fifths"] == {"RP": "fɪfθ", "US": "fɪfθ"}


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
    body = TranscribeIn(text="next day, law and order, memory", dialect="RP", weak=True)
    for user in free:
        res = asyncio.run(run(body, req, user))
        assert set(res["connected"]["levels"]) == {"1"}, user
        assert all(r["level"] == 1 for r in res["connected"]["rules"].values()), user
        assert "'neks'" not in str(res) and "memɹi" not in str(res) and "ELID" not in str(res) and "LINK-02" not in str(res), user
    for user in paid:
        res = asyncio.run(run(body, req, user))
        assert set(res["connected"]["levels"]) == {"1", "2", "3"} and "ELID-01" in res["connected"]["rules"], user
    body = TranscribeIn(text="good boy, this year", dialect="RP", weak=True)
    for user in free:
        res = asyncio.run(run(body, req, user))
        assert "ɡʊb" not in str(res) and "ðɪʃ" not in str(res) and "ASSIM" not in str(res), user


def test_weekdays_have_no_secondary_stress():
    from utils.transcriber import word_ipa
    forms = [word_ipa(d, "RP")[0] for d in "Monday Tuesday Wednesday Thursday Friday Saturday Sunday Tuesdays".split()]
    assert forms == ["ˈmʌndeɪ", "ˈtjuːzdeɪ", "ˈwenzdeɪ", "ˈθɜːzdeɪ", "ˈfɹaɪdeɪ", "ˈsætədeɪ", "ˈsʌndeɪ", "ˈtjuːzdeɪz"]


def _pdf(user, **kw):
    import asyncio
    from types import SimpleNamespace as N
    from routers.transcriber import PdfIn, build_transcriber_router
    router = build_transcriber_router(lambda: None)
    run = next(r.endpoint for r in router.routes if r.path == "/transcriber/pdf")
    return asyncio.run(run(PdfIn(**{"text": "Don't you tell her? Law and order in 2024.", "dialect": "RP", "weak": True, **kw}), N(headers={}, client=N(host="t")), user))


def _pdf_text(res):
    from io import BytesIO
    from pypdf import PdfReader
    return "".join(p.extract_text() for p in PdfReader(BytesIO(res.body)).pages)


FREE_USERS = (None, {"role": "lead"}, {"role": "lecture"})


@pytest.mark.parametrize("user", FREE_USERS)
def test_pdf_is_free_for_segmental_and_attento(user):
    for mode in ("seg", "1"):
        res = _pdf(user, mode=mode)
        assert res.media_type == "application/pdf" and res.body[:5] == b"%PDF-" and len(res.body) > 5000


@pytest.mark.parametrize("user", FREE_USERS)
def test_pdf_gate(user):
    from fastapi import HTTPException
    for kw in ({"mode": "2"}, {"mode": "3"}, {"mode": "seg", "ipa": "x"}, {"mode": "1", "ipa": "x"}):
        with pytest.raises(HTTPException) as e:
            _pdf(user, **kw)
        assert e.value.status_code == 403, kw


def test_pdf_premium_levels_and_edit():
    sub = {"role": "subscriber"}
    assert all(_pdf(sub, mode=m).body[:5] == b"%PDF-" for m in ("seg", "1", "2", "3"))
    text = _pdf_text(_pdf(sub, mode="2"))
    assert "Naturale" in text and "Intrusive /r/" in text and "[2024]" in text
    edited = _pdf_text(_pdf(sub, mode="2", ipa="dəʊntʃə tel ə"))
    assert "dəʊntʃə tel ə" in edited and "IPA modificata a mano" in edited and "Intrusive" not in edited


def test_pdf_embeds_ipa_glyphs():
    text = _pdf_text(_pdf({"role": "admin"}, mode="2"))
    assert "dəʊntʃ‿u tel‿ə" in text and "lɔːɹ‿ən‿ˈɔːdə" in text


@pytest.mark.parametrize("level", (1, 2, 3))
@pytest.mark.parametrize("dialect", ("RP", "US"))
def test_not_found_words_never_break_the_cascade(dialect, level):
    assert "[2024]" in cs("Don't you tell her? Law and order in 2024, not Zzyzx winter.", dialect, level)


# ---- Gruppo F · blocco 1: glottalizzazione (canonical v1.2) ----
GLOT_01 = [("button", "ˈbʌʔn̩", "ˈbʌʔn̩"), ("kitten", "ˈkɪʔn̩", "ˈkɪʔn̩"), ("written", "ˈɹɪʔn̩", "ˈɹɪʔn̩"), ("certain", "ˈsɜːʔn̩", "ˈsɝʔn̩"),
           ("mountain", "ˈmaʊʔn̩", "ˈmaʊʔn̩"), ("important", "ɪmˈpɔːʔn̩ʔ", "ˌɪmˈpɔɹʔn̩ʔ"), ("sentence", "ˈseʔn̩s", "ˈsɛʔn̩s"),
           ("buttons", "ˈbʌʔn̩z", "ˈbʌʔn̩z"), ("Hilton", "ˈhɪlʔn̩", "ˈhɪlʔn̩")]


@pytest.mark.parametrize("word,rp,us", GLOT_01)
def test_glot_01_level_2_in_genam_level_3_in_rp(word, rp, us):
    assert cs(word, "US", 2) == us and cs(word, "US", 3) == us and cs(word, "RP", 3) == rp
    assert "ʔn̩" not in cs(word, "RP", 2) and "ʔ" not in cs(word, "US", 1) + cs(word, "RP", 1)
    assert "ɾ" not in cs(word, "US", 3), "mai flap davanti a /n/ sillabica"


@pytest.mark.parametrize("text,dialect,expected", [
    ("Latin", "RP", "ˈlætɪn"), ("satin", "RP", "ˈsætɪn"), ("Boston", "RP", "ˈbɒstən"), ("captain", "RP", "ˈkæp̚tɪn"), ("Boston", "US", "ˈbɑstən"),
    ("captain", "US", "ˈkæp̚tən"), ("Latin", "US", "ˈlæʔn̩"), ("satin", "US", "ˈsæʔn̩"), ("botany", "RP", "ˈbɒtəni"), ("botany", "US", "ˈbɑɾəni"), ("tonight we", "US", "təˈnaɪʔ wi"),
])
def test_glot_01_does_not_fire(text, dialect, expected):
    assert cs(text, dialect, 3) == expected


GLOT_02_03 = [
    ("GLOT-02", "that movie", "RP", "ðəʔ ˈmuːvi"), ("GLOT-02", "that movie", "US", "ðəʔ ˈmuːvi"),
    ("GLOT-02", "not now", "RP", "nɒʔ naʊ"), ("GLOT-02", "that man", "RP", "ðəʔ mæn"), ("GLOT-02", "that house", "RP", "ðəʔ haʊs"),
    ("GLOT-02", "quite good", "US", "kwaɪʔ ɡʊd"), ("GLOT-02", "that boy", "US", "ðəʔ bɔɪ"),
    ("GLOT-02 dopo /n/", "don't be", "US", "doʊnʔ bi"), ("GLOT-02 dopo /l/", "felt bad", "US", "fɛlʔ bæd"),
    ("GLOT-02 RP: davanti a occlusiva tocca a UNREL-01", "that boy", "RP", "ðət̚ bɔɪ"),
    ("GLOT-02 mai dopo altre consonanti", "asked me", "US", "æsk̚t mi"), ("GLOT-02 mai dopo altre consonanti", "act now", "RP", "æk̚t naʊ"),
    ("GLOT-02 non davanti a vocale", "that apple", "RP", "ðət‿ˈæpəl"),
    ("ASSIM-02 passa prima", "don't you", "US", "doʊntʃ‿u"), ("ELID-01 passa prima", "last night we", "RP", "lɑːs naɪʔ wi"),
    ("GLOT-03", "What?", "RP", "wɒʔ?"), ("GLOT-03", "Wait.", "RP", "weɪʔ."), ("GLOT-03", "I can't.", "RP", "aɪ kɑːnʔ."),
    ("GLOT-03", "Right.", "US", "ɹaɪʔ."), ("GLOT-03 fine testo", "wait", "US", "weɪʔ"), ("GLOT-03 a capo", "wait\nfor me", "RP", "weɪʔ\nfə mi"),
    ("GLOT-03 mai dopo altre consonanti", "I left.", "RP", "aɪ left."),
    ("solo /t/", "good. bad", "RP", "ɡʊd. bæd"),
]


@pytest.mark.parametrize("rule,text,dialect,expected", GLOT_02_03)
def test_glot_02_03(rule, text, dialect, expected):
    assert cs(text, dialect, 2) == expected, rule
    assert "ʔ" not in cs(text, dialect, 1), "il livello Attento non riceve il Gruppo F"


CONTINUUM = [("that movie", "US", "ðət ˈmuːvi", "ðəʔ ˈmuːvi", "ðəp ˈmuːvi"), ("that movie", "RP", "ðət ˈmuːvi", "ðəʔ ˈmuːvi", "ðəp ˈmuːvi"),
             ("that boy", "US", "ðət bɔɪ", "ðəʔ bɔɪ", "ðəp bɔɪ"), ("that boy", "RP", "ðət bɔɪ", "ðət̚ bɔɪ", "ðəp bɔɪ"),
             ("good boy", "RP", "ɡʊd bɔɪ", "ɡʊd̚ bɔɪ", "ɡʊb bɔɪ"), ("good boy", "US", "ɡʊd bɔɪ", "ɡʊd̚ bɔɪ", "ɡʊb bɔɪ"), ("that cat is", "RP", "ðət kæt‿ɪz", "ðət̚ kæt‿ɪz", "ðək kæt‿ɪz"),
             ("sit down", "RP", "sɪt daʊn", "sɪt̚ daʊn", "sɪt̚ daʊn"), ("ten men", "RP", "ten men", "tem men", "tem men"), ("ten girls", "RP", "ten ɡɜːlz", "ten ɡɜːlz", "teŋ ɡɜːlz"), ("not now", "US", "nɑt naʊ", "nɑʔ naʊ", "nɑʔ naʊ")]


@pytest.mark.parametrize("text,dialect,l1,l2,l3", CONTINUUM)
def test_one_outcome_per_level(text, dialect, l1, l2, l3):
    assert [cs(text, dialect, n) for n in (1, 2, 3)] == [l1, l2, l3]


@pytest.mark.parametrize("text,line,variants", [("get off", "ɡɛɾ‿ɔf", ["ɡɛʔ"]), ("right in", "ɹaɪɾ‿ɪn", ["ɹaɪʔ"]), ("that apple", "ðəɾ‿ˈæpəl", ["ðəʔ"]),
                                                ("not at all", "nɑɾ‿əɾ‿ɔl", ["nɑʔ", "əʔ"]), ("did it now", "dɪɾ‿ɪʔ naʊ", [])])
def test_glot_04_is_a_label_and_the_flap_stays(text, line, variants):
    toks = connect(transcribe(text, "US", True), "US", 3)
    assert plain(toks) == line
    assert [t["variant"] for t in toks if t.get("variant")] == [{"ipa": v, "rule": "GLOT-04"} for v in variants]
    assert not any(t.get("variant") for t in connect(transcribe(text, "US", True), "US", 2))
    assert not any(t.get("variant") for t in connect(transcribe(text, "RP", True), "RP", 3))


def test_group_f_never_reaches_free_users():
    import asyncio
    from types import SimpleNamespace as N
    from routers.transcriber import TranscribeIn, build_transcriber_router
    run = next(r.endpoint for r in build_transcriber_router(lambda: None).routes if r.path == "/transcriber" and "POST" in r.methods)
    for dialect in ("RP", "US"):
        body = TranscribeIn(text="That movie? Wait. The button is important, get off.", dialect=dialect, weak=True)
        for user in (None, {"role": "lead"}, {"role": "lecture"}, {"role": "subscriber", "access_expires_at": "2000-01-01T00:00:00+00:00"}):
            res = str(asyncio.run(run(body, N(headers={}, client=N(host="t")), user)))
            assert "ʔ" not in res and "GLOT" not in res and "n̩" not in res, (dialect, user)
        res = asyncio.run(run(body, N(headers={}, client=N(host="t")), {"role": "subscriber"}))["connected"]["rules"]
        assert res["GLOT-01"]["level"] == (2 if dialect == "US" else 3) and res["GLOT-01"]["fast"] == (dialect == "RP")
        assert ("GLOT-04" in res) == (dialect == "US")


# ---- Gruppo F · blocco 2: mancato rilascio + /n/ ----
UNREL = [("apt", "RP", "æp̚t"), ("doctor", "RP", "ˈdɒk̚tə"), ("act", "RP", "æk̚t"), ("rubbed", "RP", "ɹʌb̚d"), ("doctor", "US", "ˈdɑk̚tɚ"),
         ("that boy", "RP", "ðət̚ bɔɪ"), ("good dog", "RP", "ɡʊd̚ dɒɡ"), ("big cat is", "RP", "bɪɡ̚ kæt‿ɪz"), ("sit down", "RP", "sɪt̚ daʊn"),
         ("good dog", "US", "ɡʊd̚ dɔɡ"), ("football", "RP", "ˈfʊt̚ˌbɔːl"), ("football", "US", "ˈfʊt̚ˌbɔl"), ("stop talking", "US", "stɑp̚ ˈtɔkɪŋ")]
UNREL_NO = [("affricata dopo", "good job", "RP", "ɡʊd dʒɒb"), ("affricata prima", "much better", "RP", "mʌtʃ ˈbetə"), ("pausa", "good, boy", "RP", "ɡʊd, bɔɪ"),
            ("occlusiva + vocale", "big apple", "RP", "bɪɡ‿ˈæpəl"), ("occlusiva + nasale", "big man", "RP", "bɪɡ mæn"),
            ("in GenAm la /t/ finale è già glottide", "sit down", "US", "sɪʔ daʊn"), ("attract resta", "attract us", "RP", "əˈtɹæk̚t‿əs")]


@pytest.mark.parametrize("text,dialect,expected", UNREL)
def test_unrel_01(text, dialect, expected):
    assert cs(text, dialect, 2) == expected and "̚" not in cs(text, dialect, 1)


@pytest.mark.parametrize("rule,text,dialect,expected", UNREL_NO)
def test_unrel_01_does_not_fire(rule, text, dialect, expected):
    assert cs(text, dialect, 2) == expected, rule


def test_one_rule_per_sound():
    for dialect in ("RP", "US"):
        for level in (2, 3):
            out = cs("That boy sat down, good girl. Get it, that cat! Not now, don't be late", dialect, level)
            assert "ʔ̚" not in out and "p̚ b" not in out and "ɾ̚" not in out, (dialect, level, out)
    assert cs("that boy", "RP", 3) == "ðəp bɔɪ" and cs("good girl", "US", 3) == "ɡʊɡ ɡɝl"


N_PHRASES = [("in bed", "ɪm bed"), ("can be", "kəm bi"), ("bread and butter", "bɹed‿əm ˈbʌtə"), ("on purpose", "ɒm ˈpɜːpəs"), ("one more", "wʌm mɔː"),
             ("green park", "ɡɹiːm pɑːk"), ("in case", "ɪn keɪs"), ("can go", "kən ɡəʊ")]


@pytest.mark.parametrize("text,expected", N_PHRASES)
def test_n_assimilates_before_bilabials_at_level_2(text, expected):
    assert cs(text, "RP", 2) == expected and "m " not in cs(text, "RP", 1).replace("ʌm ", "")


def test_n_before_velars_only_at_level_3():
    assert cs("in case", "RP", 3) == "ɪŋ keɪs" and cs("can go", "RP", 3) == "kəŋ ɡəʊ"


def test_block_2_never_reaches_free_users():
    import asyncio
    from types import SimpleNamespace as N
    from routers.transcriber import TranscribeIn, build_transcriber_router
    run = next(r.endpoint for r in build_transcriber_router(lambda: None).routes if r.path == "/transcriber" and "POST" in r.methods)
    body = TranscribeIn(text="That boy can be a good doctor in bed.", dialect="RP", weak=True)
    for user in (None, {"role": "lead"}, {"role": "lecture"}):
        res = str(asyncio.run(run(body, N(headers={}, client=N(host="t")), user)))
        assert "̚" not in res and "UNREL" not in res and "ASSIM" not in res and "kəm" not in res, user
    rules = asyncio.run(run(body, N(headers={}, client=N(host="t")), {"role": "group"}))["connected"]["rules"]
    assert rules["UNREL-01"]["light"] and "trattenuta" in rules["UNREL-01"]["note"] and rules["ASSIM-01-N"]["level"] == 2


@pytest.mark.parametrize("text,dialect,expected", [("kept going", "RP", "kept̚ ˈɡəʊɪŋ"), ("kept going", "US", "kɛpt̚ ˈɡoʊɪŋ"), ("act badly", "RP", "ækt̚ ˈbædli"), ("stopped talking", "RP", "stɒpt̚ ˈtɔːkɪŋ"),
                                                  ("backed down", "RP", "bækt̚ daʊn"), ("good doctor", "RP", "ɡʊd̚ ˈdɒk̚tə"), ("kept it", "RP", "kep̚t‿ɪʔ"),
                                                  ("that church", "RP", "ðəʔ tʃɜːtʃ"), ("in bed", "US", "ɪm bɛd"), ("in case", "RP", "ɪn keɪs")])
def test_final_decisions_phase_2_5(text, dialect, expected):
    out = cs(text, dialect, 2)
    assert out == expected and "̚t̚" not in out and "̚ t̚" not in out
