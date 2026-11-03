# Lecture /r/ recap email (rcount-summary) + HTML escaping; seeds students for podium UI test.
# Set KEEP_SEED=1 to keep seeded students (ids written to /tmp/iter57_seed.json) for UI tests.
import json
import os
import sys
import uuid
import pytest
import requests
from pymongo import MongoClient
from dotenv import load_dotenv

load_dotenv('/app/frontend/.env')
load_dotenv('/app/backend/.env')
sys.path.insert(0, '/app/backend')
BASE_URL = os.environ.get('REACT_APP_BACKEND_URL').rstrip('/')
SLUG = 'sound-of-authority'
API = f"{BASE_URL}/api"
db = MongoClient(os.environ['MONGO_URL'])[os.environ['DB_NAME']]

TRUMP_KEYS = [170.04, 171.24, 171.84, 172.4, 173.04, 173.52, 174.96, 176.16, 176.44, 185.04, 186.88, 187.32,
              189.76, 192.0, 192.2, 193.36, 194.28, 196.0, 207.68, 208.12, 210.76]
STUDENTS = [('Anna Primo', 21), ('Bruno Secondo', 15), ('Carla Terzo', 10), ('<b>x</b> Neri', 5)]


@pytest.fixture(scope='module')
def admin_h():
    r = requests.post(f"{API}/auth/login", json={'username': 'admin', 'password': 'VocalFitness2026!'})
    assert r.status_code == 200
    return {'Authorization': f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope='module')
def seeded():
    out = []
    for name, n in STUDENTS:
        email = f"test_pod_{uuid.uuid4().hex[:8]}@example.com"
        r = requests.post(f"{API}/lectures/{SLUG}/register", json={
            'full_name': name, 'email': email, 'password': 'Lecture2026!', 'degree_course': 'Lingue', 'university': 'TEST Uni'})
        assert r.status_code == 201, r.text
        d = r.json()
        h = {'Authorization': f"Bearer {d['access_token']}"}
        rr = requests.post(f"{API}/lectures/{SLUG}/rcount", headers=h, json={'clip_id': 'trump-msg-2024', 'taps': TRUMP_KEYS[:n]})
        assert rr.status_code == 200, rr.text
        out.append({'id': d['user']['id'], 'email': email, 'name': name, 'token': d['access_token'], 'score': rr.json()['first']['score']})
    json.dump(out, open('/tmp/iter57_seed.json', 'w'))
    yield out
    if not os.environ.get('KEEP_SEED'):
        ids = [x['id'] for x in out]
        db.lecture_rcounts.delete_many({'user_id': {'$in': ids}})
        db.users.delete_many({'id': {'$in': ids}})
        db.bookings.delete_many({'user_id': {'$in': ids}})


class TestSummary:
    def test_leaderboard_has_rows(self, seeded):
        h = {'Authorization': f"Bearer {seeded[0]['token']}"}
        r = requests.get(f"{API}/lectures/{SLUG}/rcount/trump-msg-2024/leaderboard", headers=h)
        assert r.status_code == 200
        d = r.json()
        assert d['total'] >= 4
        assert d['rows'][0]['name'] == 'Anna P.' and d['rows'][0]['score'] == 100
        print('leaderboard', [(x['name'], x['score']) for x in d['rows']])

    def test_non_admin_403(self, seeded):
        h = {'Authorization': f"Bearer {seeded[0]['token']}"}
        r = requests.post(f"{API}/admin/lectures/{SLUG}/rcount-summary", headers=h)
        assert r.status_code in (401, 403)

    def test_unauth(self):
        assert requests.post(f"{API}/admin/lectures/{SLUG}/rcount-summary").status_code in (401, 403)

    def test_send_then_skip_then_resend(self, admin_h, seeded):
        r1 = requests.post(f"{API}/admin/lectures/{SLUG}/rcount-summary", headers=admin_h, timeout=120)
        assert r1.status_code == 200, r1.text
        a = r1.json()
        print('first call', a)
        assert set(a) == {'sent', 'failed', 'skipped'}
        assert a['sent'] + a['failed'] >= 4
        att = requests.get(f"{API}/admin/lectures/{SLUG}/attendees", headers=admin_h).json()
        for s in seeded:
            me = next(x for x in att if x['id'] == s['id'])
            sent_at = me['rcount']['trump-msg-2024'].get('summary_sent_at')
            print(s['name'], 'summary_sent_at', sent_at)
            if a['failed'] == 0:
                assert sent_at
        r2 = requests.post(f"{API}/admin/lectures/{SLUG}/rcount-summary", headers=admin_h, timeout=120).json()
        print('second call', r2)
        assert r2['skipped'] >= a['sent']
        r3 = requests.post(f"{API}/admin/lectures/{SLUG}/rcount-summary?resend=true", headers=admin_h, timeout=120).json()
        print('resend call', r3)
        assert r3['sent'] + r3['failed'] >= 4

    def test_admin_skipped_not_emailed(self, admin_h, seeded):
        # admin has an rcount row; must be counted as skipped, never sent
        row = db.lecture_rcounts.find_one({'slug': SLUG, 'name': 'Administrator'})
        if row:
            assert not row.get('summary_sent_at')


class TestHtmlEscape:
    def test_name_escaped(self):
        from routers.lecture_rcount import summary_html
        from routers.lectures import _load
        d = _load(SLUG)
        v = next(x for x in d['videos'] if x['id'] == 'trump-msg-2024')
        r = {'score': 50, 'caught': 5, 'real': 21, 'taps': 5, 'missed': ['<i>world</i>']}
        subj, html = summary_html(d, '<b>x</b> Neri', [(v, r)], 'it', 'https://vocalfitness.org')
        assert '<b>x</b> Neri' not in html
        assert '&lt;b&gt;x&lt;/b&gt; Neri' in html
        assert '&lt;i&gt;world&lt;/i&gt;' in html
        assert 'Il tuo ascolto /r/' in subj
        assert 'https://vocalfitness.org/sound-of-authority#case-trump' in html
