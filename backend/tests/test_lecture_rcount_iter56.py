# Lecture /r/ counter: server-side scoring, first-attempt rule, leaderboard, CRM attendees + CSV
import os
import uuid
import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv('/app/frontend/.env')
load_dotenv('/app/backend/.env')
BASE_URL = os.environ.get('REACT_APP_BACKEND_URL').rstrip('/')
SLUG = 'sound-of-authority'
API = f"{BASE_URL}/api"
db = MongoClient(os.environ['MONGO_URL'])[os.environ['DB_NAME']]

# Trump keyword times (all 21)
TRUMP_KEYS = [170.04, 171.24, 171.84, 172.4, 173.04, 173.52, 174.96, 176.16, 176.44, 185.04, 186.88, 187.32,
              189.76, 192.0, 192.2, 193.36, 194.28, 196.0, 207.68, 208.12, 210.76]

created_ids = []


def register(full_name):
    email = f"test_rc_{uuid.uuid4().hex[:8]}@example.com"
    r = requests.post(f"{API}/lectures/{SLUG}/register", json={
        'full_name': full_name, 'email': email, 'password': 'Lecture2026!',
        'degree_course': 'Lingue', 'university': 'TEST Uni'})
    assert r.status_code in (200, 201), r.text
    d = r.json()
    created_ids.append(d['user']['id'])
    return {'Authorization': f"Bearer {d['access_token']}"}, d['user']


@pytest.fixture(scope='module')
def admin_h():
    r = requests.post(f"{API}/auth/login", json={'username': 'admin', 'password': 'VocalFitness2026!'})
    assert r.status_code == 200
    return {'Authorization': f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope='module')
def student():
    h, u = register('Giulia Maria Rossi')
    yield h, u
    db.lecture_rcounts.delete_many({'user_id': {'$in': created_ids}})
    db.users.delete_many({'id': {'$in': created_ids}})
    db.bookings.delete_many({'user_id': {'$in': created_ids}})


@pytest.fixture(scope='module')
def student2(student):
    return register('Marco Bianchi')


class TestSubmit:
    def test_unauth_401(self):
        r = requests.post(f"{API}/lectures/{SLUG}/rcount", json={'clip_id': 'trump-msg-2024', 'taps': [1.0]})
        assert r.status_code in (401, 403)  # HTTPBearer returns 403 when header missing

    def test_queen_404(self, student):
        h, _ = student
        for cid in ['queen-christmas-1957', 'queen-christmas-2015', 'nope']:
            r = requests.post(f"{API}/lectures/{SLUG}/rcount", json={'clip_id': cid, 'taps': [1.0]}, headers=h)
            assert r.status_code == 404, (cid, r.status_code)

    def test_first_attempt_counted(self, student):
        h, _ = student
        taps = [k + 0.1 for k in TRUMP_KEYS[:10]]  # 10 correct hits
        r = requests.post(f"{API}/lectures/{SLUG}/rcount", json={'clip_id': 'trump-msg-2024', 'taps': taps}, headers=h)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d['counted'] is True
        assert d['attempt']['caught'] == 10 and d['attempt']['real'] == 21 and d['attempt']['taps'] == 10
        assert d['attempt']['score'] == round(2 * 10 / 31 * 100)
        assert d['first']['score'] == d['attempt']['score']
        assert d['first']['name'] == 'Giulia R.'
        assert 'user_id' not in d['first'] and '_id' not in d['first']

    def test_second_attempt_not_counted(self, student):
        h, _ = student
        taps = [k + 0.1 for k in TRUMP_KEYS]  # perfect
        r = requests.post(f"{API}/lectures/{SLUG}/rcount", json={'clip_id': 'trump-msg-2024', 'taps': taps}, headers=h)
        d = r.json()
        assert d['counted'] is False
        assert d['attempt']['score'] == 100
        assert d['first']['score'] == round(2 * 10 / 31 * 100)

    def test_obama_separate(self, student):
        h, _ = student
        r = requests.post(f"{API}/lectures/{SLUG}/rcount", json={'clip_id': 'obama-inaugural-2009', 'taps': []}, headers=h)
        d = r.json()
        assert d['counted'] is True and d['attempt']['score'] == 0 and d['attempt']['real'] == 17

    def test_false_taps_penalised(self, student2):
        h, _ = student2
        taps = [k + 0.1 for k in TRUMP_KEYS] + [100.0, 101.0, 102.0]
        d = requests.post(f"{API}/lectures/{SLUG}/rcount", json={'clip_id': 'trump-msg-2024', 'taps': taps}, headers=h).json()
        assert d['counted'] is True
        assert d['attempt']['caught'] == 21 and d['attempt']['score'] == round(2 * 21 / 45 * 100)

    def test_too_many_taps_422(self, student):
        h, _ = student
        r = requests.post(f"{API}/lectures/{SLUG}/rcount", json={'clip_id': 'trump-msg-2024', 'taps': [1.0] * 501}, headers=h)
        assert r.status_code == 422

    def test_not_registered_403(self, student):
        h, u = register('Other Person')
        db.users.update_one({'id': u['id']}, {'$set': {'lectures': []}})
        r = requests.post(f"{API}/lectures/{SLUG}/rcount", json={'clip_id': 'trump-msg-2024', 'taps': [1.0]}, headers=h)
        assert r.status_code == 403
        r = requests.get(f"{API}/lectures/{SLUG}/rcount/trump-msg-2024/leaderboard", headers=h)
        assert r.status_code == 403


class TestLeaderboard:
    def test_sorted_and_names(self, student, student2):
        h, _ = student
        r = requests.get(f"{API}/lectures/{SLUG}/rcount/trump-msg-2024/leaderboard", headers=h)
        assert r.status_code == 200
        d = r.json()
        scores = [x['score'] for x in d['rows']]
        assert scores == sorted(scores, reverse=True)
        names = [x['name'] for x in d['rows']]
        assert 'Giulia R.' in names and 'Marco B.' in names
        assert names.index('Marco B.') < names.index('Giulia R.')
        assert d['my_rank'] == names.index('Giulia R.') + 1
        assert d['total'] >= 2
        assert set(d['rows'][0].keys()) == {'name', 'score', 'caught', 'real', 'taps'}

    def test_obama_board_separate(self, student):
        h, _ = student
        d = requests.get(f"{API}/lectures/{SLUG}/rcount/obama-inaugural-2009/leaderboard", headers=h).json()
        assert any(x['name'] == 'Giulia R.' and x['score'] == 0 for x in d['rows'])
        assert not any(x['name'] == 'Marco B.' for x in d['rows'])

    def test_queen_board_404(self, student):
        h, _ = student
        assert requests.get(f"{API}/lectures/{SLUG}/rcount/queen-christmas-1957/leaderboard", headers=h).status_code == 404

    def test_unauth_401(self):
        assert requests.get(f"{API}/lectures/{SLUG}/rcount/trump-msg-2024/leaderboard").status_code in (401, 403)


class TestCRM:
    def test_attendees_rcount(self, admin_h, student):
        _, u = student
        r = requests.get(f"{API}/admin/lectures/{SLUG}/attendees", headers=admin_h)
        assert r.status_code == 200
        me = next(x for x in r.json() if x['id'] == u['id'])
        assert {k: v for k, v in me['rcount']['trump-msg-2024'].items() if k != 'summary_sent_at'} == {'score': 65, 'caught': 10, 'real': 21, 'taps': 10}
        assert me['rcount']['obama-inaugural-2009']['score'] == 0

    def test_csv(self, admin_h, student):
        _, u = student
        r = requests.get(f"{API}/admin/lectures/{SLUG}/attendees.csv", headers=admin_h)
        assert r.status_code == 200
        lines = r.content.decode('utf-8-sig').splitlines()
        header = lines[0].split(';')
        assert 'Ascolto /r/ · Clip A · Donald Trump' in header
        assert 'Ascolto /r/ · Clip B · Barack Obama' in header
        assert not any('Queen' in c or 'Elisabetta' in c for c in header if c.startswith('Ascolto'))
        row = next(l for l in lines if u['email'] in l)
        assert '65/100 (10/21, 10 tocchi)' in row

    def test_attendees_requires_crm(self, student):
        h, _ = student
        assert requests.get(f"{API}/admin/lectures/{SLUG}/attendees", headers=h).status_code in (401, 403)
