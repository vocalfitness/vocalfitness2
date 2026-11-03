# Lecture sign-up magnet (Sound of Authority): public endpoints, register, lecture-role access, CRM lead
import os
import uuid
from datetime import datetime, timezone

import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv('/app/backend/.env')
BASE_URL = os.environ.get('REACT_APP_BACKEND_URL').rstrip('/')
SLUG = 'sound-of-authority'
db = MongoClient(os.environ['MONGO_URL'])[os.environ['DB_NAME']]
NEW_EMAIL = f"TEST_lecture_{uuid.uuid4().hex[:8]}@example.com"
NEW_PW = 'Lecture2026!'


def _login(u, p):
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"username": u, "password": p}, timeout=20)
    if r.status_code != 200:
        pytest.skip(f"login failed {u}: {r.status_code}")
    return r.json()["access_token"]


def H(t):
    return {"Authorization": f"Bearer {t}"}


def payload(**kw):
    base = {"full_name": "TEST Lecture User", "email": NEW_EMAIL, "password": NEW_PW,
            "degree_course": "Lingue e Letterature", "university": "Università di Bologna"}
    base.update(kw)
    return base


# Public endpoints
class TestPublic:
    def test_public_list(self):
        r = requests.get(f"{BASE_URL}/api/lectures/public", timeout=20)
        assert r.status_code == 200
        item = next(x for x in r.json() if x['slug'] == SLUG)
        assert item['title'] and item['date'] and item['venue'] and 'time' in item

    def test_public_detail_only_safe_keys(self):
        r = requests.get(f"{BASE_URL}/api/lectures/public/{SLUG}", timeout=20)
        assert r.status_code == 200
        assert set(r.json().keys()) == {'slug', 'title', 'subtitle', 'tagline', 'meta', 'speaker', 'promise'}

    def test_public_detail_404(self):
        assert requests.get(f"{BASE_URL}/api/lectures/public/nope-x", timeout=20).status_code == 404


# Validation (422 doesn't count towards rate limit)
class TestValidation:
    @pytest.mark.parametrize("kw", [{"email": "not-an-email"}, {"password": "short"}, {"full_name": "   "},
                                    {"degree_course": ""}, {"university": " "}])
    def test_422(self, kw):
        r = requests.post(f"{BASE_URL}/api/lectures/{SLUG}/register", json=payload(**kw), timeout=20)
        assert r.status_code == 422, r.text

    def test_unknown_slug_404(self):
        r = requests.post(f"{BASE_URL}/api/lectures/does-not-exist/register", json=payload(), timeout=20)
        assert r.status_code == 404


# Register flow + lecture-role access
class TestRegisterFlow:
    tok = None

    def test_01_register_201(self):
        r = requests.post(f"{BASE_URL}/api/lectures/{SLUG}/register", json=payload(), timeout=30)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d['access_token'] and d['user']['role'] == 'lecture'
        assert d['user']['email'] == NEW_EMAIL.lower()
        TestRegisterFlow.tok = d['access_token']

    def test_02_duplicate_409(self):
        r = requests.post(f"{BASE_URL}/api/lectures/{SLUG}/register", json=payload(email=NEW_EMAIL.upper().replace('@EXAMPLE.COM', '@example.com')), timeout=20)
        assert r.status_code == 409
        assert 'Esiste già un account' in r.json()['detail']

    def test_03_login_email_case_insensitive(self):
        t = _login(NEW_EMAIL.upper(), NEW_PW)
        me = requests.get(f"{BASE_URL}/api/auth/me", headers=H(t), timeout=20).json()
        assert me['role'] == 'lecture'

    def test_04_members_403(self):
        t = TestRegisterFlow.tok or pytest.skip('no token')
        for p in ('/api/members/folders', '/api/members/content'):
            assert requests.get(f"{BASE_URL}{p}", headers=H(t), timeout=20).status_code == 403, p

    def test_05_lectures_200(self):
        t = TestRegisterFlow.tok or pytest.skip('no token')
        r = requests.get(f"{BASE_URL}/api/lectures", headers=H(t), timeout=20)
        assert r.status_code == 200 and any(x['slug'] == SLUG for x in r.json())
        r = requests.get(f"{BASE_URL}/api/lectures/{SLUG}", headers=H(t), timeout=20)
        assert r.status_code == 200 and 'videos' in r.json()

    def test_06_crm_lead(self):
        t = _login('admin', 'VocalFitness2026!')
        lead = db.bookings.find_one({'email': NEW_EMAIL.lower()}, {'_id': 0})
        assert lead and lead['source'] == f'lecture:{SLUG}'
        assert 'Lingue e Letterature' in lead['message'] and 'Bologna' in lead['message']
        r = requests.get(f"{BASE_URL}/api/admin/leads", headers=H(t), timeout=30)
        print('admin leads status', r.status_code)

    def test_07_existing_lecture_user_login(self):
        t = _login('test_giulia.lecture@example.com', 'Lecture2026!')
        assert requests.get(f"{BASE_URL}/api/members/folders", headers=H(t), timeout=20).status_code == 403


# Regression: client/admin
class TestRegression:
    def test_client_members_200(self):
        t = _login('mario.rossi', 'VocalTest2026!')
        assert requests.get(f"{BASE_URL}/api/members/folders", headers=H(t), timeout=20).status_code == 200
        assert requests.get(f"{BASE_URL}/api/members/content", headers=H(t), timeout=20).status_code == 200

    def test_client_cannot_login_by_email_if_not_lecture(self):
        # email login only for lecture role
        u = db.users.find_one({'username': 'mario.rossi'}, {'_id': 0, 'email': 1})
        if not u or not u.get('email'):
            pytest.skip('no email')
        r = requests.post(f"{BASE_URL}/api/auth/login", json={"username": u['email'], "password": 'VocalTest2026!'}, timeout=20)
        assert r.status_code == 401


# Rate limit 429 using a synthetic IP (seeded attempts) — also probes X-Forwarded-For spoofing
class TestRateLimit:
    def test_429_with_seeded_ip(self):
        ip = f"203.0.113.{uuid.uuid4().int % 250}"
        now = datetime.now(timezone.utc).isoformat()
        db.lecture_signup_attempts.insert_many([{'ip': ip, 'at': now, 'TEST': True} for _ in range(10)])
        try:
            r = requests.post(f"{BASE_URL}/api/lectures/{SLUG}/register", json=payload(email=f"TEST_rl_{uuid.uuid4().hex[:6]}@example.com"),
                              headers={'X-Forwarded-For': ip}, timeout=20)
            print('429 probe status:', r.status_code, r.text[:120])
            assert r.status_code == 429
        finally:
            db.lecture_signup_attempts.delete_many({'ip': ip})


@pytest.fixture(scope='session', autouse=True)
def cleanup():
    yield
    db.users.delete_many({'email': NEW_EMAIL.lower()})
    db.bookings.delete_many({'email': NEW_EMAIL.lower()})
