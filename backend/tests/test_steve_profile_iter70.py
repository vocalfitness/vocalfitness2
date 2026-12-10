# Steve Dapper US locked TTS profile + steve-inventory + quota-free regeneration (iteration 70)
import os
import time

import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv("/app/frontend/.env")
load_dotenv("/app/backend/.env")
BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
REGEN_ID = "t_6f74bc623559094f89cd"
REGEN_TEXT = "Nice to meet you. What do you want to do?"


@pytest.fixture(scope="module")
def s():
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"username": "admin", "password": "VocalFitness2026!"})
    if r.status_code != 200:
        pytest.skip("login failed")
    ses = requests.Session()
    ses.headers["Authorization"] = f"Bearer {r.json()['access_token']}"
    return ses


@pytest.fixture(scope="module")
def db():
    return MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]


# Unit: voice_profile / STEVE_TTS
def test_voice_profile_unit():
    import sys
    sys.path.insert(0, "/app/backend")
    from utils import studio_model as sm
    assert sm.STEVE_TTS == {"model_id": "eleven_v4", "stability": 0.40, "similarity_boost": 0.75, "style": 0.25, "use_speaker_boost": True}
    assert sm.voice_profile("6GbJjwgRO844U2uhpyKK") is sm.STEVE_TTS
    assert sm.voice_profile(sm.RP_VOICE_GEORGE) is None
    assert sm.voice_profile(sm.LEVEL_TEST_US_VOICE) is None


# Admin: steve inventory
def test_steve_inventory(s):
    r = s.get(f"{BASE_URL}/api/admin/audio/regen/steve-inventory", timeout=60)
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["voice_id"] == "6GbJjwgRO844U2uhpyKK"
    assert j["total_clips"] == 35
    assert j["collections"] == {"phoneme_cards": {"docs": 1, "clips": 35, "by_doc": {"ae-trap": 35}}}


def test_steve_inventory_requires_admin():
    r = requests.get(f"{BASE_URL}/api/admin/audio/regen/steve-inventory", timeout=30)
    assert r.status_code in (401, 403)


# Regeneration of an outdated saved reading: never 429, created_by/created_at untouched
def test_regen_not_counted(s, db):
    before = db.shadow_sources.find_one({"_id": REGEN_ID}, {"analysis": 0})
    assert before and before["text"] == REGEN_TEXT and before["dialect"] == "US"
    db.shadow_sources.update_one({"_id": REGEN_ID}, {"$set": {"version": "v2"}})
    r = s.post(f"{BASE_URL}/api/shadowing/tts", json={"text": REGEN_TEXT, "accent": "US"}, timeout=30)
    assert r.status_code == 200, r.text
    assert r.json() == {"id": REGEN_ID, "status": "running"}
    st = None
    for _ in range(30):
        time.sleep(2)
        st = s.get(f"{BASE_URL}/api/shadowing/sources/{REGEN_ID}", timeout=20).json()["status"]
        if st != "running":
            break
    after = db.shadow_sources.find_one({"_id": REGEN_ID}, {"analysis": 0})
    print("quota-day count:", db.shadow_sources.count_documents({"kind": "tts", "created_by": "admin", "created_at": {"$gte": time.strftime("%Y-%m-%d", time.gmtime())}}))
    assert after.get("created_by") == before.get("created_by")
    assert after["created_at"] == before["created_at"]
    assert st == "ready", after.get("detail")
    assert after["version"] == "v3"
    # lesson still loads
    les = s.get(f"{BASE_URL}/api/shadowing/lesson/{REGEN_ID}", timeout=30)
    assert les.status_code == 200 and les.json()["sentences"]
