"""Read-only audit: every audio clip the public phoneme cards serve, with voice / model / date and whether it breaks the voice rule."""
import json
import os
import re
import sys
from datetime import datetime, timezone

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
from pymongo import MongoClient
from utils import studio_model as sm

VOICES = {"6GbJjwgR": "Steve Dapper US", "JBFqnCBs": "George", "mIrm7gNC": "vecchio clone IT", "wBXNqKUA": "Adam",
          "onwK4e9Z": "Daniel (ritirata)"}
STEVE_V4_SINCE = datetime(2026, 12, 10, tzinfo=timezone.utc)
TTS_RX = re.compile(r"elevenlabs/(?P<hint>.+)_(?P<vid>[A-Za-z0-9]{8})_(?P<ts>\d{9,11})\.\w+$")


def describe(url: str, group: str, dialect: str) -> dict:
    m = TTS_RX.search(url or "")
    if not m:
        return {"voice": "file caricato (voce non registrata)", "model": "—", "date": None, "kind": "upload"}
    when = datetime.fromtimestamp(int(m["ts"]), tz=timezone.utc)
    voice = VOICES.get(m["vid"], f"altra voce ({m['vid']}…)")
    if voice == "Steve Dapper US":
        model = "eleven_multilingual_v2 (IPA)" if group == "isolated" else ("eleven_v4" if when >= STEVE_V4_SINCE else "eleven_multilingual_v2 (dedotto)")
    else:
        model = "non registrato (di solito multilingual_v2)"
    return {"voice": voice, "model": model, "date": when.date().isoformat(), "kind": "tts"}


def violation(d: dict, dialect: str):
    v, mo = d["voice"], d["model"]
    if d["kind"] == "upload":
        return "da verificare a orecchio (file caricato)"
    if dialect == "AmE":
        if v != "Steve Dapper US":
            return f"AmE con {v}"
        if not mo.startswith("eleven_v4"):
            return "Steve su v2"
        return None
    return None if v == "George" else f"RP con {v}"


def audit(db, only=None):
    out = []
    q = {"published": True} if not only else {"id": only}
    for card in db.phoneme_cards.find(q, {"_id": 0}).sort("order", 1):
        pub = sm.public_filter(json.loads(json.dumps(card, default=str)))
        rows = []
        for s in sm.slots(pub):
            if not s["url"]:
                continue
            d = describe(s["url"], s["group"], s["dialect"])
            rows.append({**{k: s[k] for k in ("key", "group", "dialect", "label")}, "url": s["url"], **d,
                         "problem": violation(d, s["dialect"])})
        out.append({"id": card["id"], "ipa": card.get("ipa"), "rows": rows})
    return out


if __name__ == "__main__":
    db = MongoClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    res = audit(db, sys.argv[1] if len(sys.argv) > 1 else None)
    print(json.dumps(res, ensure_ascii=False, indent=1))
