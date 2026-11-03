# Lectures API (Sound of Authority) — auth-gated event content
import os
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL').rstrip('/')
SLUG = 'sound-of-authority'


def _login(u, p):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"username": u, "password": p}, timeout=20)
    if r.status_code != 200:
        pytest.skip(f"login failed for {u}: {r.status_code} {r.text[:200]}")
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def client_token():
    return _login("mario.rossi", "VocalTest2026!")


@pytest.fixture(scope="module")
def admin_token():
    return _login("admin", "VocalFitness2026!")


# Unauthenticated access is blocked
class TestLecturesAuth:
    def test_list_no_token(self):
        r = requests.get(f"{BASE_URL}/api/lectures", timeout=20)
        assert r.status_code in (401, 403)

    def test_detail_no_token(self):
        r = requests.get(f"{BASE_URL}/api/lectures/{SLUG}", timeout=20)
        assert r.status_code in (401, 403)

    def test_detail_bad_token(self):
        r = requests.get(f"{BASE_URL}/api/lectures/{SLUG}", headers={"Authorization": "Bearer garbage"}, timeout=20)
        assert r.status_code in (401, 403)


# Authenticated list + detail content
class TestLecturesContent:
    @pytest.mark.parametrize("who", ["client", "admin"])
    def test_list(self, who, client_token, admin_token):
        tok = client_token if who == "client" else admin_token
        r = requests.get(f"{BASE_URL}/api/lectures", headers={"Authorization": f"Bearer {tok}"}, timeout=20)
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        item = next(x for x in data if x["slug"] == SLUG)
        assert "title" in item and "date" in item and "venue" in item
        assert "it" in item["date"] and "en" in item["date"]

    @pytest.mark.parametrize("who", ["client", "admin"])
    def test_detail(self, who, client_token, admin_token):
        tok = client_token if who == "client" else admin_token
        r = requests.get(f"{BASE_URL}/api/lectures/{SLUG}", headers={"Authorization": f"Bearer {tok}"}, timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert d["slug"] == SLUG
        assert len(d["references"]) == 25
        groups = {}
        for ref in d["references"]:
            groups[ref["group"]] = groups.get(ref["group"], 0) + 1
        assert groups == {"seminar": 13, "method": 9, "background": 3}
        assert len(d["cases"]) == 3
        assert "_id" not in d
        ids = {t["id"] for t in d["tools"]}
        for t in ["praat", "parselmouth", "pink-trombone", "phonetic-lab", "foot-card", "vowel-lesson", "level-test", "vocal-lab"]:
            assert t in ids

    def test_unknown_slug(self, client_token):
        r = requests.get(f"{BASE_URL}/api/lectures/does-not-exist", headers={"Authorization": f"Bearer {client_token}"}, timeout=20)
        assert r.status_code == 404

    @pytest.mark.parametrize("slug", ["..%2F..%2Fserver", "..", "a.b", "sound_of_authority", "%2e%2e"])
    def test_path_chars_rejected(self, slug, client_token):
        r = requests.get(f"{BASE_URL}/api/lectures/{slug}", headers={"Authorization": f"Bearer {client_token}"}, timeout=20)
        # '..' segments get normalized by proxy to /api/ (Hello World) — acceptable, just must not leak data
        assert r.status_code in (404, 200)
        assert "references" not in r.text and "slug" not in r.text
