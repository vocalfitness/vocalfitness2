# Vocal Lab (Samuel) backend: TTS, transcribe, g2p + validation
import os
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL').rstrip('/')
API = f"{BASE_URL}/api/vocal-lab"
PHONES = set(['p', 'b', 't', 'd', 'k', 'ɡ', 'm', 'n', 'ŋ', 'f', 'v', 'θ', 'ð', 's', 'z', 'ʃ', 'ʒ', 'h', 'tʃ', 'dʒ', 'l', 'r', 'j', 'w',
              'iː', 'i', 'ɪ', 'e', 'ɛ', 'æ', 'ʌ', 'ɒ', 'ɑ', 'ɑː', 'ɔ', 'ɔː', 'ʊ', 'u', 'uː', 'ə', 'ɜː', 'ɝ', 'ɚ',
              'eɪ', 'aɪ', 'ɔɪ', 'aʊ', 'əʊ', 'oʊ', 'ɪə', 'eə', 'ʊə'])


@pytest.fixture(scope='module')
def tts_mp3():
    r = requests.post(f"{API}/tts", json={'text': 'Put the book on the foot of the bed.', 'dialect': 'GA'}, timeout=90)
    assert r.status_code == 200, r.text
    return r


# TTS
class TestTts:
    def test_tts_ga_returns_mp3(self, tts_mp3):
        assert tts_mp3.headers['content-type'].startswith('audio/mpeg')
        assert len(tts_mp3.content) > 2000
        assert tts_mp3.content[:3] == b'ID3' or tts_mp3.content[0] == 0xFF

    def test_tts_rp(self):
        r = requests.post(f"{API}/tts", json={'text': 'Look at the book.', 'dialect': 'RP'}, timeout=90)
        assert r.status_code == 200
        assert r.headers['content-type'].startswith('audio/mpeg')

    def test_tts_cached_same_bytes(self, tts_mp3):
        r = requests.post(f"{API}/tts", json={'text': 'Put the book on the foot of the bed.', 'dialect': 'GA'}, timeout=30)
        assert r.status_code == 200 and r.content == tts_mp3.content

    @pytest.mark.parametrize('payload', [{'text': ''}, {'text': 'a' * 301}, {}, {'text': 'hi', 'speed': 3}])
    def test_tts_validation(self, payload):
        r = requests.post(f"{API}/tts", json=payload, timeout=30)
        assert r.status_code == 422

    def test_tts_whitespace_only(self):
        r = requests.post(f"{API}/tts", json={'text': '   '}, timeout=60)
        # whitespace passes min_length but strips to empty
        print('whitespace tts status', r.status_code, r.text[:200])
        assert r.status_code in (400, 422), f'whitespace-only text should be rejected, got {r.status_code}'


# Transcribe
class TestTranscribe:
    def test_transcribe_mp3(self, tts_mp3):
        files = {'file': ('clip.mp3', tts_mp3.content, 'audio/mpeg')}
        r = requests.post(f"{API}/transcribe", files=files, timeout=90)
        assert r.status_code == 200, r.text
        d = r.json()
        assert 'book' in d['text'].lower()
        assert isinstance(d['words'], list) and len(d['words']) >= 5
        w = d['words'][0]
        assert set(w) == {'word', 'start', 'end'} and w['end'] >= w['start']

    def test_transcribe_empty(self):
        r = requests.post(f"{API}/transcribe", files={'file': ('a.wav', b'', 'audio/wav')}, timeout=30)
        assert r.status_code == 400

    def test_transcribe_missing_file(self):
        r = requests.post(f"{API}/transcribe", timeout=30)
        assert r.status_code == 422


# G2P
class TestG2p:
    def test_g2p_ga(self):
        r = requests.post(f"{API}/g2p", json={'text': 'Put the book on the foot of the bed.', 'dialect': 'GA'}, timeout=90)
        assert r.status_code == 200, r.text
        d = r.json()
        assert d['dialect'] == 'GA'
        words = [w['word'].lower().strip('.') for w in d['words']]
        assert 'book' in words and 'foot' in words
        for w in d['words']:
            assert w['phones'] and all(p in PHONES for p in w['phones'])
        book = next(w for w in d['words'] if w['word'].lower().strip('.') == 'book')
        assert 'ʊ' in book['phones']

    def test_g2p_rp(self):
        r = requests.post(f"{API}/g2p", json={'text': 'Thank you very much', 'dialect': 'RP'}, timeout=90)
        assert r.status_code == 200
        d = r.json()
        assert d['dialect'] == 'RP' and len(d['words']) >= 3
        assert all(p in PHONES for w in d['words'] for p in w['phones'])

    def test_g2p_unknown_dialect_defaults_ga(self):
        r = requests.post(f"{API}/g2p", json={'text': 'foot', 'dialect': 'XX'}, timeout=90)
        assert r.status_code == 200 and r.json()['dialect'] == 'GA'

    @pytest.mark.parametrize('payload', [{'text': ''}, {'text': 'a' * 301}])
    def test_g2p_validation(self, payload):
        r = requests.post(f"{API}/g2p", json=payload, timeout=30)
        assert r.status_code == 422
