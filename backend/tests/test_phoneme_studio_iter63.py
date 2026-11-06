# Phoneme Studio (Testi → Audio → Immagini → Pubblica) API regression tests — ONLY on disposable card ae-trap-copy
import io
import os
import struct
import wave

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
CARD = "ae-trap-copy"
S = f"{BASE_URL}/api/admin/studio/{CARD}"
RUN_PAID = os.environ.get("STUDIO_PAID", "0") == "1"

PNG = bytes.fromhex(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489"
    "0000000d4944415478da63f8cfc0f01f0005000201a2a1c2d50000000049454e44ae426082")


def wav_bytes():
    buf = io.BytesIO()
    w = wave.open(buf, "wb")
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000)
    w.writeframes(b"".join(struct.pack("<h", 0) for _ in range(800)))
    w.close()
    return buf.getvalue()


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{BASE_URL}/api/auth/login", json={"username": "admin", "password": "VocalFitness2026!"})
    if r.status_code != 200:
        pytest.skip("admin login failed")
    s.headers.update({"Authorization": f"Bearer {r.json()['access_token']}"})
    return s


def clip(state, key):
    return next(c for c in state["clips"] if c["key"] == key)


# --- auth guard
class TestAuthGuard:
    def test_no_token(self):
        assert requests.get(S).status_code in (401, 403)
        assert requests.get(f"{BASE_URL}/api/admin/studio/overview").status_code in (401, 403)

    def test_client_forbidden(self):
        r = requests.post(f"{BASE_URL}/api/auth/login", json={"username": "mario.rossi", "password": "VocalTest2026!"})
        if r.status_code != 200:
            pytest.skip("client login failed")
        h = {"Authorization": f"Bearer {r.json()['access_token']}"}
        assert requests.get(S, headers=h).status_code in (401, 403)
        assert requests.post(f"{S}/clips/mark", headers=h, json={"keys": ["isolated-RP"], "state": "verified"}).status_code in (401, 403)


# --- read endpoints
class TestRead:
    def test_get_card(self, admin):
        r = admin.get(S)
        assert r.status_code == 200
        d = r.json()
        for k in ("card", "texts", "clips", "images", "summary"):
            assert k in d
        assert d["card"]["id"] == CARD
        assert d["card"]["dialects"] == ["AmE", "RP"]
        assert len(d["images"]) == 4
        assert set(d["summary"]["clips"]) == {"ok", "redo", "unverified", "missing"}
        assert d["summary"]["clips_total"] == len(d["clips"])
        assert "_id" not in r.text

    def test_overview(self, admin):
        r = admin.get(f"{BASE_URL}/api/admin/studio/overview")
        assert r.status_code == 200
        d = r.json()
        assert d["total"] == len(d["cards"]) and d["total"] > 0
        assert any(c["id"] == CARD and c["in_studio"] for c in d["cards"])

    def test_unknown_card_404(self, admin):
        assert admin.get(f"{BASE_URL}/api/admin/studio/does-not-exist-xyz").status_code == 404


# --- mark verified / redo
class TestMark:
    def test_mark_verified_then_redo(self, admin):
        d = admin.get(S).json()
        cand = next(c for c in d["clips"] if c["url"] and c["status"] == "unverified" and c["group"] == "words")
        k = cand["key"]
        r = admin.post(f"{S}/clips/mark", json={"keys": [k], "state": "verified"})
        assert r.status_code == 200 and clip(r.json(), k)["status"] == "ok"
        r = admin.post(f"{S}/clips/mark", json={"keys": [k], "state": "redo"})
        assert r.status_code == 200 and clip(r.json(), k)["status"] == "redo"
        assert clip(admin.get(S).json(), k)["status"] == "redo"
        # public card hides the redo url, no studio key
        p = admin.get(f"{BASE_URL}/api/phonemes/{CARD}")
        assert p.status_code == 200
        pj = p.json()
        assert "studio" not in pj
        idx = cand["index"]
        assert pj["commonWords"][idx].get(f"audio{cand['dialect']}") == ""
        # back to verified for later tests
        admin.post(f"{S}/clips/mark", json={"keys": [k], "state": "verified"})

    def test_invalid_state(self, admin):
        assert admin.post(f"{S}/clips/mark", json={"keys": ["isolated-RP"], "state": "bogus"}).status_code == 400


# --- texts: change example → redo with made_from; move word keeps audio
class TestTexts:
    def body(self, d, **over):
        t = d["texts"]
        b = {"examples": t["examples"], "mnemonic": t["mnemonic"], "guide": t["guide"],
             "words": [{"w": w["w"], "ipa": w["ipa"], "orig": i} for i, w in enumerate(t["words"])]}
        b.update(over)
        return b

    def test_example_change_becomes_redo(self, admin):
        d = admin.get(S).json()
        admin.post(f"{S}/clips/mark", json={"keys": ["example-2-AmE", "example-2-RP"], "state": "verified"})
        d = admin.get(S).json()
        assert clip(d, "example-2-AmE")["status"] == "ok"
        old = d["texts"]["examples"][2]["text"]
        ex = [dict(e) for e in d["texts"]["examples"]]
        ex[2]["text"] = old.rstrip(".") + " today."
        r = admin.put(f"{S}/texts", json=self.body(d, examples=ex))
        assert r.status_code == 200
        c = clip(r.json(), "example-2-AmE")
        assert c["status"] == "redo" and c["made_from"] == old
        p = admin.get(f"{BASE_URL}/api/phonemes/{CARD}").json()
        assert p["audio"]["AmE"]["examples"][2] == ""
        # restoring the original text: link text matches again → ok
        ex[2]["text"] = old
        r = admin.put(f"{S}/texts", json=self.body(admin.get(S).json(), examples=ex))
        assert clip(r.json(), "example-2-AmE")["status"] == "ok"

    def test_word_move_keeps_audio(self, admin):
        d = admin.get(S).json()
        admin.post(f"{S}/clips/mark", json={"keys": ["word-0-AmE"], "state": "verified"})
        d = admin.get(S).json()
        w0, w1 = clip(d, "word-0-AmE"), clip(d, "word-1-AmE")
        words = [{"w": w["w"], "ipa": w["ipa"], "orig": i} for i, w in enumerate(d["texts"]["words"])]
        words[0], words[1] = words[1], words[0]
        r = admin.put(f"{S}/texts", json=self.body(d, words=words))
        assert r.status_code == 200
        n = r.json()
        assert clip(n, "word-1-AmE")["url"] == w0["url"] and clip(n, "word-1-AmE")["status"] == "ok"
        assert clip(n, "word-0-AmE")["url"] == w1["url"]
        # swap back
        words = [{"w": w["w"], "ipa": w["ipa"], "orig": i} for i, w in enumerate(n["texts"]["words"])]
        words[0], words[1] = words[1], words[0]
        r = admin.put(f"{S}/texts", json=self.body(n, words=words))
        assert clip(r.json(), "word-0-AmE")["url"] == w0["url"]
        assert clip(r.json(), "word-0-AmE")["status"] == "ok"


# --- publish guard
class TestPublish:
    def test_publish_blocked_and_unpublish(self, admin):
        d = admin.get(S).json()
        assert d["summary"]["ready"] is False
        r = admin.post(f"{S}/publish", json={"published": True})
        assert r.status_code == 409
        assert "non è pronta" in r.json()["detail"]
        r = admin.post(f"{S}/publish", json={"published": False})
        assert r.status_code == 200 and r.json()["card"]["published"] is False


# --- uploads
class TestUploads:
    def test_image_upload_and_delete(self, admin):
        r = admin.post(f"{S}/images/frontViewClean/upload", files={"file": ("t.png", PNG, "image/png")})
        assert r.status_code == 200, r.text
        im = next(i for i in r.json()["images"] if i["slot"] == "frontViewClean")
        assert im["url"].startswith("/api/uploads/studio/")
        assert requests.get(BASE_URL + im["url"]).status_code == 200
        r = admin.delete(f"{S}/images/frontViewClean")
        assert r.status_code == 200
        assert next(i for i in r.json()["images"] if i["slot"] == "frontViewClean")["url"] == ""

    def test_image_bad_slot_and_ext(self, admin):
        assert admin.post(f"{S}/images/bogus/upload", files={"file": ("t.png", PNG, "image/png")}).status_code == 404
        assert admin.post(f"{S}/images/sideView/upload", files={"file": ("t.gif", b"GIF89a", "image/gif")}).status_code == 415

    def test_clip_upload_wav(self, admin):
        r = admin.post(f"{S}/clips/mnemonic-RP/upload", files={"file": ("rec.wav", wav_bytes(), "audio/wav")})
        assert r.status_code == 200, r.text
        c = clip(r.json(), "mnemonic-RP")
        assert c["status"] == "ok" and c["source"] == "upload"
        assert "/manual/" in c["url"]

    def test_clip_upload_unknown_key(self, admin):
        assert admin.post(f"{S}/clips/word-999-AmE/upload", files={"file": ("rec.wav", wav_bytes(), "audio/wav")}).status_code == 404


# --- paid calls (opt-in via STUDIO_PAID=1)
@pytest.mark.skipif(not RUN_PAID, reason="paid calls disabled")
class TestPaid:
    def test_generate_one_clip(self, admin):
        r = admin.post(f"{S}/clips/generate", json={"keys": ["mnemonic-AmE"]}, timeout=120)
        assert r.status_code == 200, r.text
        assert r.json()["errors"] == []
        c = clip(r.json(), "mnemonic-AmE")
        assert c["status"] == "ok" and c["source"] == "tts"

    def test_generate_one_image(self, admin):
        r = admin.post(f"{S}/images/articulatory/generate", json={"prompt": "Simple educational diagram of the mouth producing the vowel /æ/, flat style, navy background, no text."}, timeout=180)
        assert r.status_code == 200, r.text
        assert next(i for i in r.json()["images"] if i["slot"] == "articulatory")["url"].startswith("/api/uploads/studio/")
