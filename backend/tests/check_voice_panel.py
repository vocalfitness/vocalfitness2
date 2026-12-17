"""Preview check: fixed voices, async generation job with voice/model/date record, credit-exhausted message, isolated origin, Vocal Lab cache + usage, Level Test voice."""
import os, sys, time, json
from unittest.mock import patch
sys.path.insert(0, "/app/backend"); os.chdir("/app/backend")
from dotenv import load_dotenv; load_dotenv(".env")
from fastapi.testclient import TestClient
import server
from pymongo import MongoClient
from utils import studio_model as sm

db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
RES = []
CALLS = []


def check(name, cond, info=""):
    RES.append(bool(cond)); print(("PASS " if cond else "FAIL ") + name, info)


def fake_synth(text, voice_id, emergent_put=None, filename_hint="x", **kw):
    CALLS.append((text, voice_id))
    if "QUOTA" in os.environ.get("FAKE_MODE", ""):
        raise RuntimeError("status_code: 401, body: {'detail': {'status': 'quota_exceeded', 'message': 'This request exceeds your quota'}}")
    model = "eleven_v4" if voice_id == sm.US_VOICE_STEVE else "eleven_multilingual_v2"
    rel = f"/api/uploads/elevenlabs/{filename_hint}_{voice_id[:8]}_{int(time.time())}.mp3"
    return {"relative_url": rel, "url": rel, "voice_id": voice_id, "model_id": model}


def wait(c, H, job_id):
    for _ in range(40):
        j = c.get(f"/api/admin/studio-jobs/{job_id}", headers=H).json()
        if j["state"] != "running":
            return j
        time.sleep(0.25)
    return j


def main():
    card_id = "u-foot"
    backup = db.phoneme_cards.find_one({"id": card_id}, {"_id": 0})
    c = TestClient(server.app); c.__enter__()
    t = c.post("/api/auth/login", json={"username": "admin", "password": "VocalFitness2026!"}).json()
    H = {"Authorization": f"Bearer {t['access_token']}"}
    try:
        with patch("routers.elevenlabs.synthesize_and_store", fake_synth):
            st = c.get(f"/api/admin/studio/{card_id}", headers=H).json()
            clips = st["clips"]
            iso = [x for x in clips if x["group"] == "isolated"]
            check("fonema isolato: stato mostrato", all(x["origin"] for x in iso), [x["origin"] for x in iso])
            words = [x for x in clips if x["group"] == "words" and x["url"]][:2]
            old_urls = {w["key"]: w["url"] for w in words}
            r = c.post(f"/api/admin/studio/{card_id}/clips/generate-job", json={"keys": ["isolated-AmE"]}, headers=H)
            check("isolato non si genera → 422", r.status_code == 422, r.json().get("detail"))
            keys = [w["key"] for w in words] + ["example-0-RP"]
            r = c.post(f"/api/admin/studio/{card_id}/clips/generate-job", json={"keys": keys}, headers=H)
            check("job creato subito (asincrono)", r.status_code == 200 and r.json()["state"] == "running", r.text[:120])
            j = wait(c, H, r.json()["id"])
            check("job completato", j["state"] == "done" and j["done"] == 3 and not j["errors"], j.get("errors"))
            by = {x["key"]: x for x in j["card"]["clips"]}
            k0 = keys[0]
            check("voce AmE = Steve v4 registrata", by[k0]["voice"] == "Steve Dapper US" and by[k0]["model"] == "eleven_v4" and not by[k0]["deduced"] and by[k0]["compliant"], {f: by[k0][f] for f in ("voice", "model", "made_at")})
            check("voce RP = George registrata", by["example-0-RP"]["voice"] == "George" and by["example-0-RP"]["compliant"])
            check("voci usate solo Steve/George", {v for _, v in CALLS} <= {sm.US_VOICE_STEVE, sm.RP_VOICE_GEORGE}, {v[:8] for _, v in CALLS})
            # credits exhausted: old files stay, clear message
            before = {x["key"]: x["url"] for x in j["card"]["clips"]}
            os.environ["FAKE_MODE"] = "QUOTA"
            r = c.post(f"/api/admin/studio/{card_id}/clips/generate-job", json={"keys": keys}, headers=H)
            j2 = wait(c, H, r.json()["id"])
            after = {x["key"]: x["url"] for x in j2["card"]["clips"]}
            check("crediti esauriti → messaggio chiaro, stop", j2["state"] == "stopped" and j2["message"] == "Crediti ElevenLabs esauriti" and "<" not in json.dumps(j2["errors"]), j2.get("message"))
            check("crediti esauriti → file vecchi intatti", all(before[k] == after[k] for k in keys))
            os.environ["FAKE_MODE"] = ""
            # upload of isolated = registrato da Steve
            r = c.post(f"/api/admin/studio/{card_id}/clips/isolated-AmE/upload", files={"file": ("u.mp3", b"ID3fakeaudio" * 50, "audio/mpeg")}, headers=H)
            iso2 = {x["key"]: x for x in r.json()["clips"]}["isolated-AmE"]
            check("isolato caricato → «registrato da Steve»", iso2["origin"] == "registrato da Steve" and iso2["compliant"], iso2["origin"])
            audit = c.get("/api/admin/studio-audit/voices", headers=H).json()
            check("elenco voci da rifare disponibile", any(x["id"] == card_id for x in audit["cards"]) and "cards_with_silent" in audit)
        # voices list + level test + vocal lab
        v = c.get("/api/admin/elevenlabs/voices", headers=H)
        if v.status_code == 200:
            ids = {x["voice_id"] for x in v.json()["voices"]}
            check("selettori: solo Steve e George", ids <= {sm.US_VOICE_STEVE, sm.RP_VOICE_GEORGE}, len(ids))
        check("Level Test americano = Steve", sm.level_test_voice("AmE") == sm.US_VOICE_STEVE and sm.level_test_voice("RP") == sm.RP_VOICE_GEORGE)
        n = []
        with patch("routers.shadowing.tts_audio", lambda text, accent, speed=None: (n.append(accent), b"ID3" + text.encode())[1]):
            txt = f"Vocal lab cache check {int(time.time())}"
            a = c.post("/api/vocal-lab/tts", json={"text": txt, "dialect": "GA"}, headers=H)
            b = c.post("/api/vocal-lab/tts", json={"text": txt, "dialect": "GA"}, headers=H)
            r3 = c.post("/api/vocal-lab/tts", json={"text": txt, "dialect": "RP"}, headers=H)
        check("Vocal Lab: generato una volta per voce, poi riusato", a.status_code == 200 and b.status_code == 200 and r3.status_code == 200 and n == ["US", "UK"], n)
        doc = db.vocal_lab_tts.find_one({"text": txt, "voice": sm.US_VOICE_STEVE})
        check("Vocal Lab: voce Steve salvata in cache", bool(doc) and doc["provider"] == "elevenlabs")
        u = c.get("/api/vocal-lab/admin/tts-usage", headers=H).json()
        check("Vocal Lab: crediti del mese", u["credits"] >= 2 * len(txt), u)
        db.vocal_lab_tts.delete_many({"text": txt})
    finally:
        db.phoneme_cards.replace_one({"id": card_id}, backup)
        db.studio_jobs.delete_many({"card_id": card_id})
    print("ALL PASS" if all(RES) else f"FAILED {RES.count(False)}")


if __name__ == "__main__":
    main()
