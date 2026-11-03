# Lecture extras (The Sound of Authority): /me status, homework hand-in + audio, CRM attendees/CSV/homework/review,
# assessment offer gating, cron lecture-offers auth/idempotency, register → welcome email.
import io
import os
import uuid
import wave

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv('/app/frontend/.env')
load_dotenv('/app/backend/.env')
BASE_URL = os.environ.get('REACT_APP_BACKEND_URL').rstrip('/')
SLUG = 'sound-of-authority'
CRON = os.environ.get('WEBHOOK_CRON_SECRET')
ANALYSIS = ('This speaker uses falling intonation and strong stress on key content words to project authority. '
            'Pauses are long and deliberate, vowels are fully realised and the rhythm is steady.')


def wav_bytes(seconds=0.3):
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000)
        w.writeframes(b'\x00\x01' * int(8000 * seconds))
    return buf.getvalue()


def login(username, password):
    r = requests.post(f'{BASE_URL}/api/auth/login', json={'username': username, 'password': password}, timeout=20)
    if r.status_code != 200:
        pytest.skip(f'login failed for {username}: {r.status_code}')
    return {'Authorization': f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope='module')
def db():
    c = MongoClient(os.environ['MONGO_URL'])
    yield c[os.environ['DB_NAME']]
    c.close()


@pytest.fixture(scope='module')
def admin():
    return login('admin', 'VocalFitness2026!')


@pytest.fixture(scope='module')
def client_h():
    return login('mario.rossi', 'VocalTest2026!')


@pytest.fixture(scope='module')
def student(db):
    email = f'test_hw_{uuid.uuid4().hex[:8]}@example.com'
    r = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/register', json={
        'full_name': 'TEST Homework Student', 'email': email, 'password': 'Lecture2026!',
        'degree_course': 'TEST Lingue', 'university': 'TEST Ateneo'}, timeout=30)
    assert r.status_code == 201, r.text
    yield {'h': {'Authorization': f"Bearer {r.json()['access_token']}"}, 'email': email, 'id': r.json()['user']['id']}
    db.lecture_homework.delete_many({'user_id': r.json()['user']['id']})
    db.users.delete_one({'email': email})
    db.bookings.delete_many({'email': email})


class TestMe:
    def test_me_lecture_user(self, student):
        r = requests.get(f'{BASE_URL}/api/lectures/{SLUG}/me', headers=student['h'], timeout=20)
        assert r.status_code == 200
        d = r.json()
        assert d['homework'] is None and d['assessment'] is None
        assert d['offer_open'] is False and d['offer_preview'] is False
        assert 'level_test' in d

    def test_me_admin_preview(self, admin):
        d = requests.get(f'{BASE_URL}/api/lectures/{SLUG}/me', headers=admin, timeout=20).json()
        assert d['offer_open'] is False and d['offer_preview'] is True

    def test_me_unauth(self):
        assert requests.get(f'{BASE_URL}/api/lectures/{SLUG}/me', timeout=20).status_code in (401, 403)


class TestHomework:
    def test_first_submit_without_audio_422(self, student):
        r = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/homework', headers=student['h'],
                          data={'analysis': ANALYSIS, 'video_url': 'https://youtu.be/x'}, timeout=20)
        assert r.status_code == 422

    def test_invalid_url_422(self, student):
        r = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/homework', headers=student['h'],
                          data={'analysis': ANALYSIS, 'video_url': 'javascript:alert(1)'},
                          files={'audio': ('a.wav', wav_bytes(), 'audio/wav')}, timeout=20)
        assert r.status_code == 422

    def test_short_analysis_422(self, student):
        r = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/homework', headers=student['h'],
                          data={'analysis': 'too short', 'video_url': 'https://youtu.be/x'},
                          files={'audio': ('a.wav', wav_bytes(), 'audio/wav')}, timeout=20)
        assert r.status_code == 422

    def test_bad_mime_422(self, student):
        r = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/homework', headers=student['h'],
                          data={'analysis': ANALYSIS, 'video_url': 'https://youtu.be/x'},
                          files={'audio': ('a.txt', b'hello', 'text/plain')}, timeout=20)
        assert r.status_code == 422

    def test_oversize_422(self, student):
        big = b'\x00' * (20 * 1024 * 1024 + 10)
        r = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/homework', headers=student['h'],
                          data={'analysis': ANALYSIS, 'video_url': 'https://youtu.be/x'},
                          files={'audio': ('a.webm', big, 'audio/webm')}, timeout=90)
        assert r.status_code in (413, 422), r.status_code

    def test_submit_and_audio(self, student):
        audio = wav_bytes()
        r = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/homework', headers=student['h'],
                          data={'analysis': ANALYSIS, 'video_url': 'https://youtu.be/abc'},
                          files={'audio': ('lettura.webm', audio, 'audio/webm;codecs=opus')}, timeout=40)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d['analysis'] == ANALYSIS and d['video_url'] == 'https://youtu.be/abc'
        assert d['audio_mime'] == 'audio/webm' and d['audio_size'] == len(audio) and 'audio_path' not in d
        a = requests.get(f'{BASE_URL}/api/lectures/{SLUG}/homework/audio', headers=student['h'], timeout=30)
        assert a.status_code == 200 and a.content == audio
        me = requests.get(f'{BASE_URL}/api/lectures/{SLUG}/me', headers=student['h'], timeout=20).json()
        assert me['homework']['id'] == d['id']

    def test_resubmit_without_audio_updates(self, student):
        r = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/homework', headers=student['h'],
                          data={'analysis': ANALYSIS + ' Updated.', 'video_url': 'https://youtu.be/def'}, timeout=20)
        assert r.status_code == 200
        assert r.json()['video_url'] == 'https://youtu.be/def' and r.json()['audio_mime'] == 'audio/webm'


class TestCRM:
    def test_lecture_user_forbidden(self, student):
        for p in ['lectures/sound-of-authority/attendees', 'lectures/sound-of-authority/attendees.csv',
                  'lectures/sound-of-authority/homework', 'lectures/sound-of-authority/assessments']:
            assert requests.get(f'{BASE_URL}/api/admin/{p}', headers=student['h'], timeout=20).status_code == 403, p

    def test_attendees(self, admin, student):
        r = requests.get(f'{BASE_URL}/api/admin/lectures/{SLUG}/attendees', headers=admin, timeout=20)
        assert r.status_code == 200
        row = next(x for x in r.json() if x['email'] == student['email'])
        assert row['university'] == 'TEST Ateneo' and row['degree_course'] == 'TEST Lingue' and row['homework'] is True

    def test_attendees_csv(self, admin, student):
        r = requests.get(f'{BASE_URL}/api/admin/lectures/{SLUG}/attendees.csv', headers=admin, timeout=20)
        assert r.status_code == 200 and 'text/csv' in r.headers['content-type']
        assert 'attachment' in r.headers.get('content-disposition', '')
        txt = r.content.decode('utf-8')
        assert txt.startswith('\ufeffNome;Email;Corso di laurea;Ateneo;')
        assert student['email'] in txt

    def test_review_flow(self, admin, student):
        lst = requests.get(f'{BASE_URL}/api/admin/lectures/{SLUG}/homework', headers=admin, timeout=20).json()
        hw = next(x for x in lst if x['email'] == student['email'])
        a = requests.get(f'{BASE_URL}/api/admin/lecture-homework/{hw["id"]}/audio', headers=admin, timeout=30)
        assert a.status_code == 200 and len(a.content) > 0
        assert requests.put(f'{BASE_URL}/api/admin/lecture-homework/{hw["id"]}/review', headers=admin,
                            json={'grade': 6, 'comment': 'x'}, timeout=20).status_code == 422
        assert requests.put(f'{BASE_URL}/api/admin/lecture-homework/{hw["id"]}/review', headers=student['h'],
                            json={'grade': 4, 'comment': 'x'}, timeout=20).status_code == 403
        assert requests.put(f'{BASE_URL}/api/admin/lecture-homework/nope/review', headers=admin,
                            json={'grade': 4, 'comment': 'x'}, timeout=20).status_code == 404
        r = requests.put(f'{BASE_URL}/api/admin/lecture-homework/{hw["id"]}/review', headers=admin,
                         json={'grade': 4, 'comment': 'TEST good prosody'}, timeout=20)
        assert r.status_code == 200 and r.json()['review']['grade'] == 4
        me = requests.get(f'{BASE_URL}/api/lectures/{SLUG}/me', headers=student['h'], timeout=20).json()
        assert me['homework']['review']['comment'] == 'TEST good prosody'
        att = requests.get(f'{BASE_URL}/api/admin/lectures/{SLUG}/attendees', headers=admin, timeout=20).json()
        assert next(x for x in att if x['email'] == student['email'])['homework_grade'] == 4
        # resubmission after review blocked
        r2 = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/homework', headers=student['h'],
                           data={'analysis': ANALYSIS, 'video_url': 'https://youtu.be/x'}, timeout=20)
        assert r2.status_code == 409


class TestAssessment:
    def test_lecture_user_403_before_event(self, student):
        r = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/assessment', headers=student['h'], json={'message': 'hi'}, timeout=20)
        assert r.status_code == 403

    def test_admin_preview_create_and_duplicate(self, admin, db):
        uid = db.users.find_one({'username': 'admin'})['id']
        db.lecture_assessments.delete_many({'user_id': uid, 'slug': SLUG})
        r = requests.post(f'{BASE_URL}/api/lectures/{SLUG}/assessment', headers=admin,
                          json={'message': 'TEST msg', 'availability': 'TEST martedì'}, timeout=20)
        assert r.status_code == 201, r.text
        assert r.json()['status'] == 'requested' and '_id' not in r.json()
        assert requests.post(f'{BASE_URL}/api/lectures/{SLUG}/assessment', headers=admin, json={}, timeout=20).status_code == 409
        lst = requests.get(f'{BASE_URL}/api/admin/lectures/{SLUG}/assessments', headers=admin, timeout=20).json()
        assert any(a['user_id'] == uid for a in lst)
        db.lecture_assessments.delete_many({'user_id': uid, 'slug': SLUG})  # leave UI flow testable


class TestCron:
    def test_no_auth_401(self):
        assert requests.post(f'{BASE_URL}/api/cron/lecture-offers', json={}, timeout=20).status_code == 401
        assert requests.post(f'{BASE_URL}/api/cron/lecture-offers', json={}, headers={'Authorization': 'Bearer wrong'}, timeout=20).status_code == 401

    def test_ok_and_duplicate(self, db):
        rid = f'TEST-{uuid.uuid4().hex}'
        h = {'Authorization': f'Bearer {CRON}', 'X-Webhook-Id': rid}
        r = requests.post(f'{BASE_URL}/api/cron/lecture-offers', json={}, headers=h, timeout=20)
        assert r.status_code == 202 and r.json() == {'accepted': True}
        r2 = requests.post(f'{BASE_URL}/api/cron/lecture-offers', json={}, headers=h, timeout=20)
        assert r2.status_code == 202 and r2.json().get('duplicate') is True
        assert db.users.count_documents({'role': 'lecture', 'offer_sent.sound-of-authority': {'$exists': True}}) == 0
        db.cron_runs.delete_one({'id': f'lecture-offers:{rid}'})


class TestOfferGating:
    def test_offer_open_logic(self):
        import sys
        sys.path.insert(0, '/app/backend')
        from unittest.mock import patch
        from datetime import datetime
        import routers.lecture_extras as le
        d = {'meta': {'event_date': '2026-11-04'}}

        class FakeDT(datetime):
            now_val = None
            @classmethod
            def now(cls, tz=None):
                return cls.now_val.astimezone(tz) if tz else cls.now_val
        from zoneinfo import ZoneInfo
        with patch.object(le, 'datetime', FakeDT):
            FakeDT.now_val = datetime(2026, 11, 4, 23, 59, tzinfo=ZoneInfo('Europe/Rome'))
            assert le.offer_open(d) is False
            FakeDT.now_val = datetime(2026, 11, 5, 0, 1, tzinfo=ZoneInfo('Europe/Rome'))
            assert le.offer_open(d) is True
        assert le.offer_open({'meta': {}}) is False


class TestClientRole:
    def test_client_me(self, client_h):
        r = requests.get(f'{BASE_URL}/api/lectures/{SLUG}/me', headers=client_h, timeout=20)
        print('client /me', r.status_code, r.text[:200])
        assert r.status_code == 200
        assert requests.get(f'{BASE_URL}/api/admin/lectures/{SLUG}/attendees', headers=client_h, timeout=20).status_code == 403
