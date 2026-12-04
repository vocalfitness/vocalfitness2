"""
Level Test (Lead Magnet) — public endpoints.

M2 · piece 1: ``POST /api/level-test/score`` — PUBLIC, anonymous formant
scoring for a single recorded clip (isolated phoneme OR key phoneme of a
phrase). Reuses the Phase-2 scoring core (Gaussian curve + per-formant
weights) from ``phoneme_formants`` WITHOUT auth/consent and WITHOUT persisting
the audio (transient analysis only — privacy-friendly for anonymous leads).

Architectural constraints (Emergent Support):
* Parselmouth is CPU-bound → the measurement runs in a ProcessPoolExecutor
  worker (one analysis ≈ one core), never inline in the async handler.
* No server-side session state: this endpoint is fully STATELESS. Any test
  progress lives client-side (React) or, at the gate step, in MongoDB.
"""
from __future__ import annotations

import os
import re
import io
import wave
import array
import time
import uuid
import asyncio
import logging
import tempfile
import difflib
import multiprocessing as mp
from datetime import datetime, timezone
from concurrent.futures import ProcessPoolExecutor

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel


class VerdictIn(BaseModel):
    # Two ways to feed the verdict:
    #  1. session_id → SERVER-TRUTH: the verdict is rebuilt from the BEST attempt
    #     per phoneme stored in Mongo (the client cannot inflate it).
    #  2. isolated[] → direct (demo / deep-link review) when there is no session.
    isolated: list = []  # [{ipa,label,target_score,lexical_ok,by_dialect:{RP,AmE}}]
    phrase_score: float | None = None
    session_id: str | None = None


class AttemptIn(BaseModel):
    """One recorded take for a phoneme in a Level-Test session. Persisted so the
    server (not the client) owns the FIRST-cold vs BEST selection and the verdict."""
    session_id: str
    phoneme_ipa: str
    label: str | None = None
    target_score: float | None = None
    lexical_ok: bool = True
    lexical_status: str | None = None
    cefr: dict | None = None
    by_dialect: dict | None = None  # {RP: score|None, AmE: score|None}


class LeadIn(BaseModel):
    """M2.5 — email-gate lead. Captured AFTER the test, BEFORE the full verdict
    ('test prima, dati dopo'). GDPR: the privacy consent is MANDATORY and stored
    with its version + accepted text + server timestamp. Corporate branch adds
    company (segmentation key) + phone; private branch never asks for phone."""
    session_id: str
    email: str
    name: str = ""
    company: str = ""
    phone: str = ""
    segment: str = ""          # LEVEL_TEST_SEGMENTS value (corporate → assisted sale)
    cefr_self: str = ""        # self-declared certified level (optional)
    consent_privacy: bool = False
    consent_marketing: bool = False
    consent_version: str = ""
    consent_text: str = ""
    consent_marketing_text: str = ""
    phrase_score: float | None = None

from routers.phoneme_formants import (
    _measure_all_ceilings,
    find_reference,
    fetch_and_extract,
    compute_formant_score,
    score_against_reference,
    _cefr_band,
)
import routers.phoneme_formants as pf

try:
    from emergentintegrations.llm.openai import OpenAISpeechToText
except Exception:  # noqa: BLE001
    OpenAISpeechToText = None
from asr import asr_configured, whisper, set_asr_db, health as asr_health_report

logger = logging.getLogger(__name__)

# --- V2 combined-verdict TUNABLE params (env) -----------------------------
_WRONG_WORD_CAP = float(os.environ.get("LEVEL_TEST_WRONG_WORD_CAP", "20"))  # A1
_W_ISO = float(os.environ.get("LEVEL_TEST_W_ISO", "0.6"))
_W_PHRASE = float(os.environ.get("LEVEL_TEST_W_PHRASE", "0.4"))
_LEXICAL_VARIANT_MODE = os.environ.get("LEVEL_TEST_LEXICAL_VARIANT_MODE", "plural")  # strict|plural|plural+typo
_ASR_MIN_CHARS = int(os.environ.get("LEVEL_TEST_ASR_MIN_CHARS", "2"))
# M2.4 — "Errore-che-insegna" (teachable moment) TUNABLES.
# The correction moment OPENS when a take is wrong-word OR scores below this
# threshold. It gates only the COACHING UI — it NEVER changes the vote (the vote
# is always the BEST of the attempts). Exposed via /config for tuning (like the
# formant curve/weights), never hardcoded in the frontend.
_TEACHABLE_THRESHOLD = float(os.environ.get("LEVEL_TEST_TEACHABLE_THRESHOLD", "60"))
_MAX_ATTEMPTS = int(os.environ.get("LEVEL_TEST_MAX_ATTEMPTS", "3"))  # first + up to 2 retries
# M2.4 · Bug3 — ANTI-RHOTICITY GATE for RP /ɜː/ (approach B, categorical).
# Rhoticity's robust acoustic correlate is a SMALL F3–F2 distance (F3 drops AND
# F2 rises → they converge), NOT an absolute F3 cutoff (which fails for short
# vocal tracts). Refs: Boyce & Espy-Wilson (1997); Hagiwara (1995); Campbell et
# al. (2018, TalkBank). Our canonical AmE /ɝ/ (Hillenbrand 1995) gives F3–F2 ≈
# 331/341/424 Hz (men/women/children) vs RP non-rhotic ≈ 960 Hz → 650 Hz is the
# margin-safe midpoint (~230 Hz clearance each side, robust to ±100-150 Hz F3
# measurement error). A rhotic take is the WRONG vowel category, not a lexical
# error → capped (not A1), flows to the didactic teachable moment.
# NOTE (CANONICAL rule): the RP /ɜː/ F3 ≈ 2400 Hz used to justify this threshold
# is an UNVERIFIED order-of-magnitude estimate (Hawkins & Midgley 2005, approx),
# NOT a verified canonical datum — it is deliberately NOT stored in the formant
# references. Do NOT reuse it as a source for any graded rhoticity score.
_RHOTICITY_F3F2_THRESHOLD = float(os.environ.get("LEVEL_TEST_RHOTICITY_F3F2", "650"))
_RHOTICITY_CAP = float(os.environ.get("LEVEL_TEST_RHOTICITY_CAP", "40"))
_RHOTICITY_MESSAGE = (
    "Ho sentito la r americana. Non è un errore — è un altro inglese. Ma qui "
    "stiamo allenando il britannico, e in britannico questa r non si pronuncia: "
    "la lingua resta piatta, non si arriccia indietro. Ascolta il Prof. e "
    "riprova — è esattamente la differenza UK↔US che stai imparando a sentire."
)
# Whisper key routing (owner key first, universal fallback) + telemetry live in asr.py.

# 1 worker: each spawned child re-imports the app (~150-200 MB); prod pods have 512 MiB.
_MAX_WORKERS = int(os.environ.get("LEVEL_TEST_POOL_WORKERS", "1"))
_pool: ProcessPoolExecutor | None = None

# Vowel-coherence gate (option b) — TUNABLE. The Level Test is an EXAM: the user
# may produce the WRONG vowel, so we trust ONLY the HIGHEST LPC ceiling (where
# F1 tracking is most reliable). A take that is implausible at the top ceiling
# and only becomes "plausible" after the retry LOWERS the ceiling is mistracking
# → reject. (Verified on real-voice logs: correct vowels are plausible at 5500;
# the FOOT sabotage was implausible at 5500 and only fit at 5000/4500.)
# Phase-2 practice endpoint keeps the generous retry; contexts differ.
_RELIABLE_CEILINGS = set(
    int(x) for x in os.environ.get("LEVEL_TEST_RELIABLE_CEILINGS_HZ", "5500,5000").split(",")
    if x.strip().isdigit()
)
# Gate rule: accept a take if the target is plausible at ANY RELIABLE ceiling
# (5500 OR 5000). Relaxed from "top ceiling only" because back rounded vowels
# (e.g. /ɔː/ LAW) legitimately mistrack at 5500Hz (spurious high F2) while
# tracking cleanly at 5000Hz — the strict top-ceiling rule was REJECTING correct
# pronunciations. The wrong-word sabotage vector is now covered by the Whisper
# lexical gate, so we no longer need the top-ceiling rule to catch it.
_GATE_TOP_CEILING_ONLY = os.environ.get("LEVEL_TEST_GATE_TOP_CEILING_ONLY", "false").lower() != "false"

# Actionable, non-technical rejection copy: example word per target vowel.
_EXAMPLE_WORD = {
    "iː": "sheep", "i": "sheep", "ɪ": "ship",
    "æ": "cat", "ʊ": "foot", "uː": "goose", "u": "goose",
}


def _coherence_ok(result: dict) -> bool:
    """True iff the target is plausible at the HIGHEST tested ceiling (where F1
    tracking is most trustworthy). Rejects windows that only fit the target
    after the retry lowered the ceiling — the mistracking signature."""
    attempts = (result.get("diagnostics") or {}).get("attempts") or []
    if not attempts:
        return False
    if _GATE_TOP_CEILING_ONLY:
        top = max(attempts, key=lambda a: int(a.get("ceiling_hz", 0) or 0))
        return bool(top.get("plausible"))
    return any(
        a.get("plausible") and int(a.get("ceiling_hz", 0) or 0) in _RELIABLE_CEILINGS
        for a in attempts
    )


def _get_pool() -> ProcessPoolExecutor:
    global _pool
    if _pool is None:
        # 'spawn' → clean workers that don't inherit the asyncio loop / Mongo
        # client from the parent (safe under fork-averse async servers).
        _pool = ProcessPoolExecutor(
            max_workers=_MAX_WORKERS, mp_context=mp.get_context("spawn"), initializer=_worker_init
        )
    return _pool


def _worker_init() -> None:
    """Child setup: lower CPU priority so the web process (and health probes) are
    served first on a CPU-capped pod; import parselmouth once, up-front."""
    try:
        os.nice(10)
    except OSError:
        pass
    import parselmouth  # noqa: F401


def _noop() -> bool:
    return True


async def warm_one_worker(delay_s: float = 20.0) -> None:
    """Start exactly ONE worker shortly after boot (never more: see the OOM incident)."""
    await asyncio.sleep(delay_s)
    try:
        await asyncio.get_running_loop().run_in_executor(_get_pool(), _noop)
    except Exception:  # noqa: BLE001
        logger.warning("level-test: worker warm-up failed", exc_info=True)


def _measure_from_bytes(raw: bytes):
    """Runs INSIDE a worker process: write bytes to a temp WAV and measure."""
    with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as tf:
        tf.write(raw)
        path = tf.name
    try:
        return _measure_all_ceilings(path)
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass


# --------------------------------------------------------------------------- #
# ASR (Whisper) + lexical correctness — Signal A of the V2 combined verdict.
# --------------------------------------------------------------------------- #
def _normalize(text: str) -> str:
    return re.sub(r"[^a-z' ]+", " ", (text or "").lower()).strip()


# --- M2.4b · CURATED LEXICON (tunable) ------------------------------------
# Whisper is ACCURATE on these words (verified on real-voice logs: "bad" stays
# "bad", "low" stays "low" — it never hallucinates toward the target). So the
# lexical gate is a STRICT allow/block list, NOT a fuzzy similarity check. The
# whole point of the lead magnet is to CATCH the systematic Italian errors
# ("low" for law, "bad"/"berd" for bird), so those live in the BLOCKLIST → A1.
# ``beard`` is the one exception in bird's allow-list: it is Whisper's usual
# spelling of a GOOD RP /ɜː/ — it must pass to the formant grader.
# Keyed by the normalised expected word. Editable at runtime via the
# ``level_test_config.lexicon`` document (admin, M2.4c) WITHOUT code changes.
# BOUNCER blocklists — trimmed to the RELIABLE Italian-error confusables only
# (clear, single-token). Everything not blocked is MEASURED by the formants.
# Editable at runtime via ``level_test_config.lexicon`` (admin) WITHOUT code.
_DEFAULT_LEXICON = {
    "law":  {"block": ["low", "loo", "board", "bored"]},
    "bird": {"block": ["bad", "board", "bud"]},
    "cat":  {"block": ["cut", "cot", "caught", "court"]},
}


async def _get_lexicon(db) -> dict:
    """Effective blocklists = defaults, overridden per-word by any entry in the
    ``level_test_config.lexicon`` document (single tunable source)."""
    lex = {k: {"block": list(v["block"])} for k, v in _DEFAULT_LEXICON.items()}
    try:
        cfg = await db.level_test_config.find_one({"key": "config"}, {"_id": 0, "lexicon": 1}) or {}
        override = cfg.get("lexicon") or {}
        for word, lists in override.items():
            entry = lex.get(_normalize(word), {"block": []})
            if isinstance(lists, dict) and "block" in lists:
                entry["block"] = [_normalize(w) for w in (lists.get("block") or [])]
            lex[_normalize(word)] = entry
    except Exception:  # noqa: BLE001
        pass
    return lex


def _lexicon_for(lexicon: dict, expected: str) -> set:
    exp = _normalize(expected)
    entry = (lexicon or {}).get(exp, {})
    return set(entry.get("block") or [])


def _wav_stats(raw: bytes) -> dict:
    """Cheap acoustic stats of the received WAV — STABLE instrumentation so an
    error branch is never blind again (a 422 in prod must not be invisible).
    Reports bytes, duration, RMS and peak amplitude (0..1) to tell apart an
    empty / truncated / silent take."""
    try:
        with wave.open(io.BytesIO(raw), "rb") as w:
            n, sr, sw, ch = w.getnframes(), w.getframerate(), w.getsampwidth(), w.getnchannels()
            frames = w.readframes(n)
        dur = round(n / sr, 3) if sr else 0.0
        rms = peak = None
        if sw == 2 and frames:
            a = array.array("h"); a.frombytes(frames)
            if len(a):
                peak = round(max(abs(x) for x in a) / 32768.0, 5)
                rms = round((sum(x * x for x in a) / len(a)) ** 0.5 / 32768.0, 5)
        return {"bytes": len(raw), "duration_s": dur, "sample_rate": sr,
                "channels": ch, "frames": n, "rms": rms, "peak": peak}
    except Exception as e:  # noqa: BLE001
        return {"bytes": len(raw), "wav_parse_error": str(e)}


async def _transcribe(raw: bytes) -> str | None:
    """Outbound HTTPS to Whisper (thin-client). Returns transcript text, or None
    if ASR is unavailable/failed (caller degrades gracefully). language='en'
    forced so an Italian word is transcribed as (wrong) English, not 'recognised'."""
    if not asr_configured():
        return None
    with tempfile.NamedTemporaryFile(delete=False, suffix=".wav") as tf:
        tf.write(raw)
        path = tf.name
    opened = []
    try:
        def opener():
            fh = open(path, "rb")
            opened.append(fh)
            return fh
        resp = await whisper(opener, "level_test", language="en", temperature=0, response_format="json")
        text = getattr(resp, "text", None)
        if text is None and isinstance(resp, dict):
            text = resp.get("text")
        return text if text is not None else str(resp)
    except Exception as e:  # noqa: BLE001
        logger.warning("level-test: Whisper transcription failed (%s)", type(e).__name__)
        return None
    finally:
        for fh in opened:
            fh.close()
        try:
            os.unlink(path)
        except OSError:
            pass


def _lexical_word(transcript: str | None, expected: str, block: set) -> dict:
    """Signal A — BOUNCER, not judge (final architecture). Whisper only blocks
    GROSS sabotage; the formant engine grades everything else. Binary result:
      * 'wrong' → A1 (blocked, not measured) ONLY for: empty/silence; a clearly
        alien word (polysyllabic AND different onset, e.g. palestra/hello); a
        whole phrase (≥3 tokens); or a reliable Italian-error blocklist hit
        (low/board/bad/cut/cot).
      * 'correct' → MEASURED (everything else, incl. monosyllabic ASR
        hallucinations LOL/Love/But/Blah/Blue/Me and lao/laua). If the vowel was
        good the formants score it right; if it was 'low' the formants score it
        low anyway. No lexical 422, no A1 on a strange transcript.
    The formant coherence gate (422) stays as the acoustic safety net."""
    if transcript is None:
        return {"status": "unavailable", "transcript": None}
    norm = _normalize(transcript)
    tokens = norm.split() or [norm]
    # Block 1 — empty / silence.
    if len(norm.replace(" ", "")) < _ASR_MIN_CHARS:
        return {"status": "wrong", "reason": "empty", "transcript": transcript}
    # Block 2 — reliable Italian-error blocklist (clear single tokens).
    if norm in block or any(t in block for t in tokens):
        return {"status": "wrong", "reason": "blocklist", "transcript": transcript}
    # Block 3 — whole phrase (article + word is fine; ≥3 tokens is sabotage).
    if len(tokens) >= 3:
        return {"status": "wrong", "reason": "phrase", "transcript": transcript}
    # Block 4 — alien word: polysyllabic AND different onset from the target.
    exp = _normalize(expected)
    onset = exp[0] if exp else ""
    def _sylls(w):
        return len(re.findall(r"[aeiouy]+", w))
    for t in tokens:
        if _sylls(t) >= 2 and (t[:1] != onset):
            return {"status": "wrong", "reason": "alien", "transcript": transcript}
    # Everything else → measured (bouncer lets it through to the formants).
    return {"status": "correct", "transcript": transcript}


def _phrase_accuracy(transcript: str | None, expected: str) -> dict:
    """Signal A for the phrase → order-aware word accuracy 0..1 (or uncertain)."""
    if transcript is None:
        return {"status": "unavailable", "accuracy": None, "transcript": None}
    norm = _normalize(transcript)
    if len(norm.replace(" ", "")) < _ASR_MIN_CHARS:
        return {"status": "uncertain", "accuracy": None, "transcript": transcript}
    exp_tokens = _normalize(expected).split()
    hyp_tokens = norm.split()
    ratio = difflib.SequenceMatcher(None, exp_tokens, hyp_tokens).ratio() if exp_tokens else 0.0
    return {"status": "ok", "accuracy": round(ratio, 3), "transcript": transcript}


def _compute_verdict(iso: list, phrase_score: float | None) -> dict:
    """SINGLE calculator of the final CEFR verdict — reused by BOTH the
    session-truth path and the direct/demo path so they can never diverge."""
    iso_scores = [i.get("target_score", 0) or 0 for i in iso]
    iso_mean = sum(iso_scores) / len(iso_scores)
    if phrase_score is not None:
        overall = _W_ISO * iso_mean + _W_PHRASE * phrase_score
    else:
        overall = iso_mean  # phrase excluded if unavailable
    overall = round(overall, 1)

    # Bidialect: only phonemes said correctly (a wrong word is meaningless).
    rp_vals, ame_vals = [], []
    for i in iso:
        if i.get("lexical_ok"):
            bd = i.get("by_dialect") or {}
            if bd.get("RP") is not None:
                rp_vals.append(bd["RP"])
            if bd.get("AmE") is not None:
                ame_vals.append(bd["AmE"])
    avg = lambda a: round(sum(a) / len(a)) if a else None
    bidialect = {"rp": avg(rp_vals), "ame": avg(ame_vals),
                 "insufficient": (len(rp_vals) < 2 and len(ame_vals) < 2)}

    focus = sorted(iso, key=lambda i: i.get("target_score", 0) or 0)[:3]
    focus_out = [{
        "ipa": f.get("ipa"), "label": f.get("label"),
        "score": f.get("target_score"),
        "wrong_word": not f.get("lexical_ok", True),
    } for f in focus]

    return {
        "scorePercent": overall,
        "cefr": _cefr_band(overall),
        "iso_mean": round(iso_mean, 1),
        "phrase_score": phrase_score,
        "bidialect": bidialect,
        "focus": focus_out,
        "weights": {"w_iso": _W_ISO, "w_phrase": _W_PHRASE},
    }


def build_level_test_router(db, get_admin_user=None, emergent_put=None, uploads_dir=None) -> APIRouter:
    router = APIRouter(prefix="/level-test", tags=["level-test"])
    set_asr_db(db)

    @router.get("/admin/asr-health")
    async def asr_health(admin: dict = Depends(get_admin_user) if get_admin_user else None):
        return await asr_health_report(db)

    # ------------------------------------------------------------------ #
    # M2.3 · Audio-da-imitare (word-example) — resolver + admin generator.
    # Reads/writes the CANONICAL store on the phoneme cards
    # (audio.{dialect}.wordExample). Generation is PREDISPOSED but is NEVER
    # invoked automatically — an admin must call it explicitly, per slot.
    # ------------------------------------------------------------------ #
    @router.get("/word-examples")
    async def word_examples():
        """The 6 word-example slots (LAW/BIRD/TRAP × RP/US) with live state
        (ready | da_generare), from the single canonical card store."""
        from data.level_test_word_examples import get_word_example_slots
        return {"slots": await get_word_example_slots(db)}

    @router.post("/admin/word-examples/generate")
    async def generate_word_example(
        payload: dict = Body(...),
        admin: dict = Depends(get_admin_user) if get_admin_user else None,
    ):
        """PREDISPOSED (not auto-run): persist ONE word-example clip URL into the
        canonical card store. The reference is the WHOLE WORD ("law"/"bird"/"cat")
        in a NATURAL voice — NOT an SSML-forced isolated phoneme. ``slot['ipa']``
        stays a DATA field only (verdict / expert detail), never a synthesis input.

        NOTE ON SOURCE (pending decision): the strongest asset for a lead magnet
        selling the Prof.'s method is a REAL recording of the Prof. saying the word
        in each accent — upload it via ``/admin/elevenlabs/upload-audio`` then patch
        its URL here. ElevenLabs synthesis with a SINGLE cloned voice CANNOT produce
        an authentic RP↔US divergence for BIRD (same voice, plain word = same output);
        it is kept here only as a fallback and synthesises the plain word text."""
        if not (emergent_put and uploads_dir):
            raise HTTPException(status_code=503, detail="Generazione audio non configurata")
        from data.level_test_word_examples import LEVEL_TEST_WORD_EXAMPLES
        phoneme = (payload or {}).get("phoneme")
        dialect = (payload or {}).get("dialect")
        url = (payload or {}).get("url")  # manual upload path: attach a real recording
        slot = next((s for s in LEVEL_TEST_WORD_EXAMPLES
                     if s["phoneme"] == phoneme and s["dialect"] == dialect), None)
        if not slot:
            raise HTTPException(status_code=404, detail="Slot parola-esempio inesistente")
        if not url:
            # Fallback synthesis: PLAIN WORD, natural voice (no SSML phoneme).
            from routers.elevenlabs import synthesize_and_store
            from utils.studio_model import level_test_voice
            res = synthesize_and_store(
                slot["word"], level_test_voice(dialect),
                emergent_put=emergent_put, uploads_dir=uploads_dir,
                filename_hint=f"leveltest_word_{slot['label']}_{dialect}",
            )
            url = res.get("relative_url") or res.get("url", "")
        await db.phoneme_cards.update_one(
            {"id": slot["card_id"]},
            {"$set": {f"audio.{dialect}.wordExample": {
                "word": slot["word"], "ipa": slot["ipa"], "url": url}}},
        )
        return {"phoneme": phoneme, "dialect": dialect, "url": url, "state": "ready"}

    # ---- AURAL step clips (ship /ɪ/ · sheep /iː/ × RP/US), stored in the config doc ----
    AURAL_WORDS = {"ship": "ɪ", "sheep": "iː"}

    async def _aural_slots():
        cfg = await db.level_test_config.find_one({"key": "config"}, {"_id": 0, "aural_clips": 1}) or {}
        clips = cfg.get("aural_clips") or {}
        return [{"word": w, "ipa": ipa, "dialect": d, "url": (clips.get(w) or {}).get(d, ""),
                 "state": "ready" if (clips.get(w) or {}).get(d) else "da_generare"}
                for w, ipa in AURAL_WORDS.items() for d in ("RP", "AmE")]

    @router.get("/aural-clips")
    async def aural_clips():
        return {"slots": await _aural_slots()}

    @router.post("/admin/aural-clips/generate")
    async def generate_aural_clip(payload: dict = Body(...), admin: dict = Depends(get_admin_user) if get_admin_user else None):
        word, dialect = (payload or {}).get("word"), (payload or {}).get("dialect")
        if word not in AURAL_WORDS or dialect not in ("RP", "AmE"):
            raise HTTPException(status_code=404, detail="Clip d'ascolto inesistente")
        if not (emergent_put and uploads_dir):
            raise HTTPException(status_code=503, detail="Generazione audio non configurata")
        from routers.elevenlabs import synthesize_and_store
        from utils.studio_model import level_test_voice
        res = await asyncio.to_thread(synthesize_and_store, word, level_test_voice(dialect), emergent_put=emergent_put,
                                      uploads_dir=uploads_dir, filename_hint=f"leveltest_aural_{word}_{dialect}")
        url = res.get("relative_url") or res.get("url", "")
        old = next(s["url"] for s in await _aural_slots() if s["word"] == word and s["dialect"] == dialect)
        update = {"$set": {f"aural_clips.{word}.{dialect}": url}}
        if old:  # keep every previous version (restorable)
            update["$push"] = {"aural_clips_history": {"word": word, "dialect": dialect, "url": old,
                                                       "replaced_at": datetime.now(timezone.utc).isoformat()}}
        await db.level_test_config.update_one({"key": "config"}, update, upsert=True)
        return {"word": word, "dialect": dialect, "url": url, "voice": level_test_voice(dialect), "state": "ready"}


    @router.post("/admin/word-examples/upload")
    async def upload_word_example(
        file: UploadFile = File(...),
        phoneme: str = Form(...),
        dialect: str = Form(...),
        admin: dict = Depends(get_admin_user) if get_admin_user else None,
    ):
        """Attach a REAL recording (the Prof.'s voice) to a word-example slot.
        Stored under /api/uploads/leveltest/ and written into the canonical card
        store (single source of truth, reusable by lessons)."""
        if not emergent_put:
            raise HTTPException(status_code=503, detail="Storage non configurato")
        from data.level_test_word_examples import LEVEL_TEST_WORD_EXAMPLES
        slot = next((s for s in LEVEL_TEST_WORD_EXAMPLES
                     if s["phoneme"] == phoneme and s["dialect"] == dialect), None)
        if not slot:
            raise HTTPException(status_code=404, detail="Slot parola-esempio inesistente")
        raw = await file.read()
        if not raw:
            raise HTTPException(status_code=400, detail="File vuoto")
        if len(raw) > 5 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="File troppo grande (max 5 MB)")
        orig = file.filename or "clip.mp3"
        ext = orig.rsplit(".", 1)[-1].lower() if "." in orig else "mp3"
        if ext not in {"mp3", "wav", "ogg", "m4a", "flac", "aac"}:
            raise HTTPException(status_code=415, detail=f"Estensione non supportata: .{ext}")
        ctype = {"mp3": "audio/mpeg", "wav": "audio/wav", "ogg": "audio/ogg",
                 "m4a": "audio/mp4", "flac": "audio/flac", "aac": "audio/aac"}.get(ext, "audio/mpeg")
        filename = f"leveltest/{slot['label']}_{dialect}_{int(time.time())}.{ext}"
        ok = emergent_put(filename, raw, ctype)
        if not ok and uploads_dir:
            p = uploads_dir / filename
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(raw)
        url = f"/api/uploads/{filename}"
        await db.phoneme_cards.update_one(
            {"id": slot["card_id"]},
            {"$set": {f"audio.{dialect}.wordExample": {
                "word": slot["word"], "ipa": slot["ipa"], "url": url}}},
        )
        return {"phoneme": phoneme, "dialect": dialect, "url": url, "state": "ready"}

    # ------------------------------------------------------------------ #
    # Publication gate. DRAFT-NOT-PUBLISH: 6/6 ready is only the PREREQUISITE
    # that ENABLES the toggle. The system NEVER auto-publishes — an admin must
    # explicitly set approved=true after listening to the clips.
    # ------------------------------------------------------------------ #
    @router.get("/config")
    async def level_test_config():
        from data.level_test_word_examples import get_word_example_slots
        slots = await get_word_example_slots(db)
        ready = sum(1 for s in slots if s["state"] == "ready")
        total = len(slots)
        cfg = await db.level_test_config.find_one({"key": "config"}, {"_id": 0}) or {}
        approved = bool(cfg.get("approved", False))
        lexicon = await _get_lexicon(db)
        return {
            "approved": approved, "ready_count": ready, "total": total,
            "can_publish": ready == total,           # prerequisite for the toggle
            "published": approved and ready == total,  # public gate condition
            "teachable_threshold": _TEACHABLE_THRESHOLD,  # M2.4 tunable
            "max_attempts": _MAX_ATTEMPTS,                 # M2.4 tunable
            "rhoticity_f3f2_threshold": _RHOTICITY_F3F2_THRESHOLD,  # Bug3 tunable
            "rhoticity_cap": _RHOTICITY_CAP,                        # Bug3 tunable
            "lexicon": lexicon,                            # M2.4b tunable allow/block
            # M2.4d formant-scoring knobs (env-tunable, shown read-only here)
            "scoring": {
                "gaussian_k": pf.GAUSSIAN_K,           # curve steepness (PHONEME_GAUSSIAN_K)
                "gate_sd_mult": pf.GATE_SD_MULT,       # plausibility gate width (PHONEME_GATE_SD_MULT)
                "f1_intergender_sd": pf.F1_POOLED_SD,  # Opt1 (PHONEME_F1_POOLED_SD)
            },
        }

    @router.post("/admin/config")
    async def set_level_test_config(
        payload: dict = Body(...),
        admin: dict = Depends(get_admin_user) if get_admin_user else None,
    ):
        approved = bool((payload or {}).get("approved", False))
        if approved:
            from data.level_test_word_examples import get_word_example_slots
            slots = await get_word_example_slots(db)
            if any(s["state"] != "ready" for s in slots):
                raise HTTPException(
                    status_code=409,
                    detail="Non puoi pubblicare: servono tutte e 6 le clip audio pronte.",
                )
        await db.level_test_config.update_one(
            {"key": "config"}, {"$set": {"key": "config", "approved": approved}}, upsert=True
        )
        return {"approved": approved}

    @router.post("/score")
    async def score(
        file: UploadFile = File(...),
        phoneme_ipa: str = Form(...),
        expected: str = Form(""),
        kind: str = Form("word"),
        dialect: str = Form(""),
        reference_url: str = Form(""),
        session_id: str = Form(""),
    ):
        raw = await file.read()
        if not raw:
            logger.warning("level-test/score EMPTY-BODY phoneme=%s expected=%r (0 bytes received)",
                           phoneme_ipa, expected)
            raise HTTPException(status_code=400, detail="Audio vuoto")
        if len(raw) > 15 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="Audio troppo grande")

        # ---- Signal A (Whisper) and Signal B (Praat) run CONCURRENTLY --------
        # Praat starts speculatively; its result is simply ignored for phrases or
        # a blocked (wrong) word. Same inputs, same outputs — only less waiting.
        loop = asyncio.get_running_loop()
        meas_task = None if kind == "phrase" else loop.run_in_executor(_get_pool(), _measure_from_bytes, raw)
        transcript = await _transcribe(raw)

        # ===================== PHRASE (lexical only) ========================
        if kind == "phrase":
            acc = _phrase_accuracy(transcript, expected)
            if acc["status"] == "uncertain":
                raise HTTPException(status_code=422, detail={
                    "message": "Non ho sentito chiaramente la frase. Riprova a voce più chiara.",
                    "reason": "asr_uncertain"})
            phrase_score = round((acc["accuracy"] or 0.0) * 100, 1) if acc["accuracy"] is not None else None
            logger.info("level-test/score PHRASE expected=%r transcript=%r accuracy=%s score=%s",
                        expected, transcript, acc["accuracy"], phrase_score)
            return {"kind": "phrase", "lexical": acc, "phrase_score": phrase_score,
                    "asr_available": asr_configured()}

        # ---- Signal A: BOUNCER lexical check (block-only, binary) -----------
        if expected:
            _lexicon = await _get_lexicon(db)
            _block = _lexicon_for(_lexicon, expected)
            lexical = _lexical_word(transcript, expected, _block)
        else:
            lexical = {"status": "unavailable", "transcript": transcript}
        # No lexical 422 anymore: empty/alien/phrase/blocklist → 'wrong' → A1;
        # everything else → measured.

        # Option-1: the SHOWN dialect (what the card presents) is the PRIMARY score.
        # The other dialect is scored on the SAME measurement window (single window)
        # purely for the verdict's bidialectal comparison — never to inflate the
        # primary score. Default shown = RP (isolated cards are presented in RP).
        shown = dialect if dialect in {"AmE", "RP"} else "RP"
        other = "AmE" if shown == "RP" else "RP"

        def _wrong_word_result(by_dialect, primary_composite):
            return {
                "kind": "word", "phoneme_ipa": phoneme_ipa, "shown_dialect": shown,
                "lexical": lexical, "by_dialect": by_dialect,
                "best_dialect": shown if by_dialect else None,
                "composite_score": primary_composite, "target_score": _WRONG_WORD_CAP,
                "cefr": _cefr_band(_WRONG_WORD_CAP), "asr_available": asr_configured(),
            }

        # Wrong WORD (said clearly, but not the target) → capped at A1 regardless of
        # vowel quality. Short-circuit: no need to measure formants.
        if lexical["status"] == "wrong":
            logger.info("level-test/score WRONG-WORD phoneme=%s expected=%r transcript=%r -> A1 audio=%s",
                        phoneme_ipa, expected, transcript, _wav_stats(raw))
            return _wrong_word_result({}, None)

        # ============== Signal B: formant measurement ======================
        try:
            meas = await meas_task
        except Exception:  # noqa: BLE001
            logger.exception("level-test/score: measurement worker failed")
            raise HTTPException(status_code=500, detail="Errore di analisi")
        if not meas:
            logger.warning("level-test/score NO-FORMANTS phoneme=%s expected=%r audio=%s",
                           phoneme_ipa, expected, _wav_stats(raw))
            raise HTTPException(
                status_code=422,
                detail="Impossibile estrarre le formanti. Registra di nuovo in un ambiente silenzioso.",
            )

        refs_shown = await find_reference(db, phoneme_ipa, shown)
        teacher_ref = None
        if not refs_shown and reference_url:
            teacher_ref = await fetch_and_extract(reference_url)
        if not refs_shown and not teacher_ref:
            raise HTTPException(status_code=422, detail={
                "message": "Riferimento non disponibile per questo suono.", "reason": "no_reference"})

        def _incoherent_error(reason):
            word = expected or _EXAMPLE_WORD.get(phoneme_ipa, "")
            hint = f" Riprova pronunciando \"{word}\"." if word else " Riprova, tenendo il suono fermo 1-2 secondi."
            logger.warning(
                "level-test/score INCOHERENT phoneme=%s expected=%r reason=%s transcript=%r audio=%s",
                phoneme_ipa, expected, reason, transcript, _wav_stats(raw),
            )
            return HTTPException(status_code=422, detail={
                "message": f"Non ho riconosciuto chiaramente il suono.{hint}",
                "reason": reason or "vowel_incoherence"})

        # ---- Fix2 · STABLE GENDER (session-locked) -------------------------
        # The M/F reference must NOT flip on a single short/creaky take's f0
        # (169 Hz on a male → 'But' inflated to 85.6). Lock the group per session
        # on the first RELIABLE take (f0 present AND ≥1.0s); default 'men' until.
        _f0m = meas.get("f0_global")
        _dur_s = _wav_stats(raw).get("duration_s") or 0
        _reliable = bool(_f0m) and _dur_s >= 1.0
        _locked = None
        if session_id:
            _sdoc = await db.level_test_sessions.find_one(
                {"session_id": session_id}, {"_id": 0, "locked_group": 1})
            _locked = (_sdoc or {}).get("locked_group")
        if _locked:
            group_override = _locked
        elif not _reliable:
            group_override = "men"   # default until a reliable take exists
        else:
            group_override = None    # reliable & unlocked → let f0 decide, then lock

        # PRIMARY = shown dialect: this call selects the SINGLE LPC window + gate.
        try:
            primary = compute_formant_score(meas, refs_shown, phoneme_ipa, shown,
                                             teacher_ref, group_override=group_override)
        except HTTPException as exc:
            reason = exc.detail if isinstance(exc.detail, str) else (exc.detail or {}).get("reason")
            raise _incoherent_error(reason)

        diag = primary.get("diagnostics", {})
        logger.info(
            "level-test/score DIAG phoneme=%s shown=%s f0=%s group=%s composite=%s "
            "coherence=%s attempts=%s lexical=%s transcript=%r audio=%s",
            phoneme_ipa, shown, primary["student_formants"].get("F0"), primary.get("reference_group"),
            primary["composite_score"], _coherence_ok(primary),
            [(a.get("ceiling_hz"), a.get("F1"), a.get("F2"), a.get("plausible")) for a in diag.get("attempts", [])],
            lexical["status"], transcript, _wav_stats(raw),
        )
        if not _coherence_ok(primary):
            raise _incoherent_error("vowel_incoherence")

        # Lock the session gender on the first reliable, coherent take.
        if session_id and not _locked and _reliable:
            _lock_label = "men" if _f0m < 165 else ("women" if _f0m <= 255 else "children")
            await db.level_test_sessions.update_one(
                {"session_id": session_id},
                {"$set": {"locked_group": _lock_label}}, upsert=True)
            logger.info("level-test/score GENDER-LOCK session=%s f0=%s group=%s (locked)",
                        session_id, round(_f0m), _lock_label)

        # ---- Bug3 · ANTI-RHOTICITY GATE (RP /ɜː/ only, categorical) --------
        # Scoped strictly to shown==RP AND /ɜː/ → never touches /ɔː/ or /æ/.
        rhoticity = None
        final_score = primary["composite_score"]
        final_cefr = primary["cefr"]
        _sf = primary["student_formants"]
        _f3, _f2 = _sf.get("F3"), _sf.get("F2")
        if shown == "RP" and phoneme_ipa == "ɜː" and _f3 and _f2:
            _dist = _f3 - _f2
            if _dist < _RHOTICITY_F3F2_THRESHOLD:
                final_score = min(final_score, _RHOTICITY_CAP)
                final_cefr = _cefr_band(final_score)
                rhoticity = {"detected": True, "f3": round(_f3), "f2": round(_f2),
                             "f3_f2_distance": round(_dist), "threshold": _RHOTICITY_F3F2_THRESHOLD,
                             "message": _RHOTICITY_MESSAGE}
                logger.info("level-test/score RHOTICITY-GATE phoneme=ɜː F3=%s F2=%s dist=%s < %s "
                            "-> cap %s", round(_f3), round(_f2), round(_dist),
                            _RHOTICITY_F3F2_THRESHOLD, _RHOTICITY_CAP)

        # Same-window bidialectal comparison (verdict only — NEVER inflates primary).
        student = primary["student_formants"]
        f0 = meas.get("f0_global")

        def _pack(res):
            return {"composite_score": res["composite_score"], "cefr": res["cefr"],
                    "per_formant": res["per_formant"], "reference_group": res.get("reference_group")}

        by_dialect = {shown: _pack(primary)}
        refs_other = await find_reference(db, phoneme_ipa, other)
        o = score_against_reference(student, f0, refs_other, phoneme_ipa, other) if refs_other else None
        if o:
            by_dialect[other] = _pack(o)
        logger.info("level-test/score BIDIALECT phoneme=%s shown=%s(%s) other=%s(%s)",
                    phoneme_ipa, shown, primary["composite_score"], other,
                    o["composite_score"] if o else None)

        return {
            "kind": "word", "phoneme_ipa": phoneme_ipa, "shown_dialect": shown,
            "lexical": lexical, "by_dialect": by_dialect, "best_dialect": shown,
            "composite_score": final_score,
            "target_score": final_score,
            "cefr": final_cefr, "rhoticity": rhoticity, "asr_available": asr_configured(),
        }

    # ======================= COMBINED VERDICT ==============================
    @router.post("/verdict")
    async def verdict(body: VerdictIn = Body(...)):
        iso = body.isolated or []
        # SERVER-TRUTH path: rebuild the isolated list from the BEST attempt per
        # phoneme stored in the session — the client cannot inflate the vote.
        if body.session_id:
            doc = await db.level_test_sessions.find_one(
                {"session_id": body.session_id}, {"_id": 0})
            if doc:
                iso = []
                for ipa, p in (doc.get("phonemes") or {}).items():
                    m = p.get("migliore")
                    if m and m.get("target_score") is not None:
                        iso.append({
                            "ipa": ipa, "label": p.get("label") or ipa,
                            "target_score": m["target_score"],
                            "lexical_ok": m.get("lexical_ok", True),
                            "by_dialect": m.get("by_dialect") or {},
                        })
        if not iso:
            raise HTTPException(status_code=400, detail="Nessun fonema valutato")
        return _compute_verdict(iso, body.phrase_score)

    # =================== M2.4 · SESSION (attempts) =========================
    # Anonymous, MongoDB-backed (never in-memory — safe across replicas). The
    # server owns the FIRST-cold vs BEST selection. ``lead_id`` is predisposed
    # (stays None) so M2.5 can attach the email-gate lead without restructuring.
    @router.post("/session/attempt")
    async def session_attempt(body: AttemptIn = Body(...)):
        sid = (body.session_id or "").strip()
        if not sid:
            raise HTTPException(status_code=400, detail="session_id mancante")
        ipa = body.phoneme_ipa
        if not ipa:
            raise HTTPException(status_code=400, detail="phoneme_ipa mancante")
        # HARDENING (M2.4): only a MEASURED take may enter the session. Every
        # legitimate /score result carries a target_score (a wrong word gets the
        # A1 cap). A 422 (unmeasurable — noise/mic/mistracking) has NO score, so
        # it must NEVER become primo_a_freddo nor consume one of the 3 attempts.
        # The client is expected not to POST on 422; this guard enforces it too.
        if body.target_score is None:
            raise HTTPException(status_code=400, detail={
                "message": "Presa non misurabile: non registrata come tentativo.",
                "reason": "unmeasured_take"})
        now = datetime.now(timezone.utc).isoformat()
        attempt = {
            "target_score": body.target_score,
            "lexical_ok": bool(body.lexical_ok),
            "lexical_status": body.lexical_status,
            "cefr": body.cefr,
            "by_dialect": body.by_dialect or {},
            "recorded_at": now,
        }
        # Teachable moment gate (does NOT affect the vote): wrong word OR below
        # the tunable formant threshold. A 422-rejected take never reaches here.
        teachable = (body.lexical_status == "wrong") or (
            body.target_score is not None and body.target_score < _TEACHABLE_THRESHOLD
        )

        doc = await db.level_test_sessions.find_one({"session_id": sid}, {"_id": 0})
        if not doc:
            doc = {"session_id": sid, "lead_id": None, "phonemes": {},
                   "created_at": now, "updated_at": now}
        phonemes = doc.get("phonemes") or {}
        ph = phonemes.get(ipa) or {
            "label": body.label, "primo_a_freddo": None,
            "migliore": None, "tentativi": [], "count": 0,
        }
        max_reached = ph["count"] >= _MAX_ATTEMPTS
        if not max_reached:
            ph["tentativi"].append(attempt)
            ph["count"] += 1
            if ph["primo_a_freddo"] is None:
                ph["primo_a_freddo"] = attempt  # cold baseline — immutable
            _sc = lambda a: a.get("target_score") if a.get("target_score") is not None else -1
            if ph["migliore"] is None or _sc(attempt) > _sc(ph["migliore"]):
                ph["migliore"] = attempt
        if body.label and not ph.get("label"):
            ph["label"] = body.label
        phonemes[ipa] = ph
        doc["phonemes"] = phonemes
        doc["updated_at"] = now
        await db.level_test_sessions.update_one(
            {"session_id": sid}, {"$set": doc}, upsert=True)

        logger.info("level-test/session ATTEMPT sid=%s ipa=%s count=%s score=%s "
                    "lexical=%s teachable=%s max_reached=%s",
                    sid, ipa, ph["count"], body.target_score,
                    body.lexical_status, teachable, ph["count"] >= _MAX_ATTEMPTS)
        return {
            "session_id": sid, "phoneme_ipa": ipa, "count": ph["count"],
            "max_attempts": _MAX_ATTEMPTS,
            "max_reached": ph["count"] >= _MAX_ATTEMPTS,
            "teachable": teachable, "teachable_threshold": _TEACHABLE_THRESHOLD,
            "primo_a_freddo": ph["primo_a_freddo"], "migliore": ph["migliore"],
        }

    @router.post("/session/aural")
    async def session_aural(payload: dict = Body(...)):
        """Step 3 answer (soft, NOT in the CEFR score). First answer wins (locked)."""
        sid = ((payload or {}).get("session_id") or "").strip()
        played, picked = (payload or {}).get("played"), (payload or {}).get("picked")
        if not sid or played not in AURAL_WORDS or picked not in AURAL_WORDS.values():
            raise HTTPException(status_code=422, detail="Risposta d'ascolto non valida")
        doc = await db.level_test_sessions.find_one({"session_id": sid}, {"_id": 0, "aural": 1}) or {}
        if doc.get("aural"):
            return doc["aural"]
        aural = {"played": played, "played_ipa": AURAL_WORDS[played], "picked_ipa": picked, "accent": "RP",
                 "correct": AURAL_WORDS[played] == picked, "answered_at": datetime.now(timezone.utc).isoformat()}
        await db.level_test_sessions.update_one({"session_id": sid}, {"$set": {"aural": aural},
                                                "$setOnInsert": {"created_at": aural["answered_at"], "lead_id": None, "phonemes": {}}}, upsert=True)
        return aural

    @router.get("/session/{session_id}")
    async def get_session(session_id: str):
        doc = await db.level_test_sessions.find_one(
            {"session_id": session_id}, {"_id": 0})
        if not doc:
            raise HTTPException(status_code=404, detail="Sessione inesistente")
        return doc

    # =================== M2.5 · LEAD PERSISTENCE (email gate) ==============
    # Saves the lead to db.leads (shared collection; unique on session_id) and
    # unlocks the FULL verdict. Enforces the mandatory GDPR privacy consent
    # server-side. Reuses the SAME server-truth verdict (BEST attempt per phoneme).
    _EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

    @router.post("/lead")
    async def capture_lead(body: LeadIn = Body(...)):
        email = (body.email or "").strip().lower()
        if not _EMAIL_RE.match(email):
            raise HTTPException(status_code=422, detail={
                "message": "Inserisci un'email valida.", "reason": "invalid_email"})
        # GDPR — privacy consent is NON-NEGOTIABLE (E&Y employees in Italy).
        if not body.consent_privacy:
            raise HTTPException(status_code=422, detail={
                "message": "Per sbloccare il report devi accettare l'informativa privacy.",
                "reason": "gdpr_consent_required"})
        sid = (body.session_id or "").strip()
        if not sid:
            raise HTTPException(status_code=400, detail="session_id mancante")
        segment = (body.segment or "").strip()
        is_corporate = segment == "corporate"
        # Corporate segmentation depends on the company name → require it here too
        # (frontend already enforces it; defense-in-depth for direct API calls).
        if is_corporate and not (body.company or "").strip():
            raise HTTPException(status_code=422, detail={
                "message": "Per una richiesta aziendale indica il nome dell'azienda.",
                "reason": "company_required"})

        # SERVER-TRUTH: rebuild per-phoneme scores + verdict from the session.
        doc = await db.level_test_sessions.find_one({"session_id": sid}, {"_id": 0})
        iso, per_phoneme = [], {}
        if doc:
            for ipa, p in (doc.get("phonemes") or {}).items():
                best = p.get("migliore") or {}
                cold = p.get("primo_a_freddo") or {}
                if best.get("target_score") is not None:
                    iso.append({
                        "ipa": ipa, "label": p.get("label") or ipa,
                        "target_score": best["target_score"],
                        "lexical_ok": best.get("lexical_ok", True),
                        "by_dialect": best.get("by_dialect") or {},
                    })
                per_phoneme[ipa] = {
                    "label": p.get("label"),
                    "first_cold": cold.get("target_score"),
                    "best": best.get("target_score"),
                    "count": p.get("count"),
                    "by_dialect": best.get("by_dialect") or {},
                }
        verdict = _compute_verdict(iso, body.phrase_score) if iso else None

        now = datetime.now(timezone.utc)
        lead = {
            "source": "level_test",
            "session_id": sid,
            "email": email,
            "name": (body.name or "").strip(),
            # company is the corporate/private segmentation key (kept if provided)
            "company": (body.company or "").strip(),
            # phone is ONLY collected on the corporate branch
            "phone": (body.phone or "").strip() if is_corporate else "",
            "segment": segment,
            "lead_type": "corporate" if is_corporate else "private",
            "cefr_self_declared": body.cefr_self or "",
            "dialect_evaluated": "bidialectal",
            "dialect_scores": (verdict or {}).get("bidialect"),
            "verdict": verdict,
            "per_phoneme": per_phoneme,
            # Step 3 listening (soft, outside CEFR): riconosciuto | da_allenare | None (not answered)
            "aural": (doc or {}).get("aural"),
            "ear": (("riconosciuto" if doc["aural"]["correct"] else "da_allenare") if (doc or {}).get("aural") else None),
            "consent": {
                # top-level flags kept for easy CRM querying
                "privacy": True,
                "marketing": bool(body.consent_marketing),
                "version": body.consent_version or "lt-1.0",
                "text": (body.consent_text or "").strip(),
                "accepted_at": now.isoformat(),
                # GDPR/nLPD: each purpose recorded DISTINCTLY (granted + exact
                # text shown + version + timestamp) for a proper consent audit.
                "records": {
                    "privacy": {
                        "granted": True,
                        "text": (body.consent_text or "").strip(),
                        "version": body.consent_version or "lt-1.0",
                        "accepted_at": now.isoformat(),
                    },
                    "marketing": {
                        "granted": bool(body.consent_marketing),
                        "text": (body.consent_marketing_text or "").strip(),
                        "version": body.consent_version or "lt-1.0",
                        "accepted_at": now.isoformat(),
                    },
                },
            },
            "updated_at": now,
        }
        await db.leads.update_one(
            {"session_id": sid},
            {"$set": lead,
             "$setOnInsert": {"id": str(uuid.uuid4()), "created_at": now}},
            upsert=True)
        # Attach the lead to the session (predisposed lead_id field).
        await db.level_test_sessions.update_one(
            {"session_id": sid},
            {"$set": {"lead_id": sid, "updated_at": now.isoformat()}})
        logger.info("level-test/lead SAVED sid=%s email=%s segment=%s type=%s "
                    "band=%s marketing=%s", sid, email, segment,
                    lead["lead_type"], (verdict or {}).get("cefr", {}).get("band"),
                    lead["consent"]["marketing"])
        return {"ok": True, "lead_type": lead["lead_type"], "verdict": verdict}

    return router
