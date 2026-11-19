# Connected Speech lesson: bundle + audio access gating per role
import os
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL').rstrip('/')
RID = "lesson-connected-speech"
PW = "QaTest2026!"


def login(u, p):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"username": u, "password": p}, timeout=20)
    return r


def token(u, p=PW):
    r = login(u, p)
    if r.status_code != 200:
        pytest.skip(f"login {u} failed {r.status_code}")
    d = r.json()
    return d.get("access_token") or d.get("token")


# Anonymous gating
def test_bundle_anon_403():
    r = requests.get(f"{BASE_URL}/api/resources/{RID}/bundle", timeout=20)
    assert r.status_code == 403


def test_audio_anon_403():
    r = requests.get(f"{BASE_URL}/api/resources/{RID}/audio/ln1-nat.mp3", timeout=20)
    assert r.status_code == 403


def test_audio_bad_name_404():
    t = token("qa_subscriber")
    r = requests.get(f"{BASE_URL}/api/resources/{RID}/audio/..%2Fx.mp3", headers={"Authorization": f"Bearer {t}"}, timeout=20)
    assert r.status_code == 404


# Allowed roles
@pytest.mark.parametrize("user", ["qa_subscriber", "qa_group", "qa_individual", "admin"])
def test_roles_bundle_and_audio(user):
    t = token(user, "VocalFitness2026!" if user == "admin" else PW)
    h = {"Authorization": f"Bearer {t}"}
    b = requests.get(f"{BASE_URL}/api/resources/{RID}/bundle", headers=h, timeout=20)
    assert b.status_code == 200
    assert "javascript" in b.headers.get("content-type", "")
    assert len(b.content) > 10000
    for n in ("ln1-nat.mp3", "as1-slow.mp3", "co1-nat.mp3"):
        a = requests.get(f"{BASE_URL}/api/resources/{RID}/audio/{n}", headers=h, timeout=20)
        assert a.status_code == 200, n
        assert a.headers.get("content-type") == "audio/mpeg"
        assert len(a.content) > 1000


def test_missing_audio_404():
    t = token("qa_subscriber")
    r = requests.get(f"{BASE_URL}/api/resources/{RID}/audio/zz9-nat.mp3", headers={"Authorization": f"Bearer {t}"}, timeout=20)
    assert r.status_code == 404


def test_lead_cannot_login():
    assert login("qa_lead", PW).status_code != 200
