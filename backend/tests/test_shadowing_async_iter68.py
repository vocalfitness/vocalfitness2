# Shadowing Lab async attempt flow + Italian errors + TTS piece split (iteration 68)
import io
import os
import re
import time
import wave
import subprocess
import concurrent.futures as cf

import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api/shadowing"
TTS_SRC = "t_6d862ca50cbae86b0bcd"
CREATED = []
ENGLISH = re.compile(r"\b(error|exception|failed|traceback|not found|invalid|timeout)\b", re.I)


@pytest.fixture(scope="module")
def s():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"username": "admin", "password": "VocalFitness2026!"})
    if r.status_code != 200:
        pytest.skip("login failed")
    ses = requests.Session()
    ses.headers["Authorization"] = f"Bearer {r.json()['access_token']}"
    yield ses
    db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    if CREATED:
        db.shadow_attempts.delete_many({"_id": {"$in": CREATED}, "owner": "admin"})


def _wav(seconds=1.0):
    b = io.BytesIO()
    with wave.open(b, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000)
        w.writeframes(b"\x00\x00" * int(16000 * seconds))
    return b.getvalue()


def _post(s, src, piece, data):
    t = time.time()
    r = s.post(f"{API}/attempt", data={"src": src, "piece": piece}, files={"file": ("t.wav", data, "audio/wav")}, timeout=30)
    el = time.time() - t
    assert r.status_code == 200, r.text
    j = r.json()
    CREATED.append(j["id"])
    return j, el


def _poll(s, jid, limit=60):
    t = time.time()
    while time.time() - t < limit:
        j = s.get(f"{API}/attempts/{jid}", timeout=15).json()
        if j["status"] != "running":
            return j
        time.sleep(1.5)
    return j


# Async attempt: invalid piece -> fast + Italian error
def test_invalid_piece_italian(s):
    j, el = _post(s, "us_obama", "pXX", _wav())
    assert j["status"] == "running" and el < 2.5, el
    d = _poll(s, j["id"])
    assert d["status"] == "failed"
    assert d["error"] == "Pezzo non trovato: torna alle voci e riprova."


# Async attempt: non-audio bytes -> Italian error
def test_non_audio_italian(s):
    j, el = _post(s, "us_obama", "p2-11", b"this is not audio at all" * 50)
    assert j["status"] == "running" and el < 2.5, el
    d = _poll(s, j["id"])
    assert d["status"] == "failed"
    assert d["error"] == "Non riesco a leggere la registrazione: riprova.", d
    assert not ENGLISH.search(d["error"])


# Async attempt: unknown src -> Italian 404 detail
def test_unknown_src_italian(s):
    j, _ = _post(s, "nope_src", "p0-1", _wav())
    d = _poll(s, j["id"])
    assert d["status"] == "failed" and d["error"] == "Audio non trovato"


# Valid catalog attempt completes with gate ok, other GETs stay fast meanwhile
def test_valid_obama_attempt(s):
    les = s.get(f"{API}/lesson/us_obama", timeout=20).json()
    pieces = {p["id"]: p for st in les["sentences"] for p in st["pieces"]}
    assert "p2-11" in pieces, list(pieces)[:10]
    p = pieces["p2-11"]
    with wave.open("/app/backend/data/proto_prosody/us_obama.wav", "rb") as w:
        sr, params = w.getframerate(), w.getparams()
        w.setpos(int(max(0, p["start"] - 0.2) * sr))
        frames = w.readframes(int((p["end"] - p["start"] + 0.4) * sr))
    buf = io.BytesIO()
    with wave.open(buf, "wb") as o:
        o.setparams(params)
        o.writeframes(frames)
    out = buf.getvalue()
    j, el = _post(s, "us_obama", "p2-11", out)
    assert el < 2.5, el
    lat = []
    t0 = time.time()
    d = None
    while time.time() - t0 < 60:
        t = time.time()
        r = s.get(f"{API}/clips", params={"accent": "US"}, timeout=10)
        lat.append(time.time() - t)
        assert r.status_code == 200
        d = s.get(f"{API}/attempts/{j['id']}", timeout=10).json()
        if d["status"] != "running":
            break
        time.sleep(1)
    total = time.time() - t0
    print(f"attempt total {total:.1f}s, max GET latency {max(lat):.2f}s, lat={['%.2f' % x for x in lat]}")
    assert d["status"] == "done", d
    assert d["result"]["gate"]["ok"] is True, d["result"]
    assert total < 45
    assert max(lat) < 1.5, lat


# TTS lesson split into short thought groups
def test_tts_lesson_pieces(s):
    les = s.get(f"{API}/lesson/{TTS_SRC}", timeout=20).json()
    ps = [p for st in les["sentences"] for p in st["pieces"]]
    print([(p["text"], p["dur"]) for p in ps])
    assert len(ps) == 9
    assert all(p["dur"] <= 2.7 for p in ps)
    texts = [p["text"] for p in ps]
    assert "A committee of experts" in texts[0]


# Catalog lesson shape unchanged
def test_catalog_lesson(s):
    les = s.get(f"{API}/lesson/us_obama", timeout=20).json()
    assert les["kind"] == "catalog" and les["accent"] == "US" and len(les["sentences"]) >= 3
    assert any(p["dur"] > 2.6 for st in les["sentences"] for p in st["pieces"])  # catalog not split


# Stale running docs -> Italian generic message
def test_stale_running(s):
    db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    jid = "TEST_stale_" + str(int(time.time()))
    db.shadow_attempts.insert_one({"_id": jid, "owner": "admin", "src": "us_obama", "piece": "p2-11", "status": "running", "created_at": "2020-01-01T00:00:00+00:00"})
    CREATED.append(jid)
    d = s.get(f"{API}/attempts/{jid}").json()
    assert d["status"] == "failed" and d["error"] == "Qualcosa non ha funzionato. Riprova."
    sid = "TEST_src_" + str(int(time.time()))
    db.shadow_sources.insert_one({"_id": sid, "kind": "tts", "owner": None, "status": "running", "created_at": "2020-01-01T00:00:00+00:00"})
    try:
        d = s.get(f"{API}/sources/{sid}").json()
        assert d["status"] == "failed" and d["error"] == "Qualcosa non ha funzionato. Riprova."
    finally:
        db.shadow_sources.delete_one({"_id": sid})
