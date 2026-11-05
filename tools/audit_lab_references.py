"""Read-only audit of the audio references the Vocal Lab uses (phoneme_cards.audio.{AmE,RP}.{isolated,examples[]}).

Usage: python /app/tools/audit_lab_references.py [--json out.json]
Never writes to the DB.
"""
import asyncio
import json
import os
import struct
import sys
from pathlib import Path

import httpx
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

ROOT = Path("/app/backend")
load_dotenv(ROOT / ".env")
sys.path.insert(0, str(ROOT))
from routers.phoneme_seed_data import SEED_PHONEMES  # noqa: E402

BASE = os.environ.get("AUDIT_BASE_URL", "http://localhost:8001")
DIRTY_MARKERS = ("TEST_", "example.com", "placeholder", "dummy", "storage_test", "test_document")


def origin(u: str) -> str:
    if "customer-assets.emergentagent.com" in u:
        return "upload utente (customer-assets)"
    if "/uploads/elevenlabs/" in u:
        return "generato ElevenLabs"
    if "/uploads/manual/" in u:
        return "upload manuale admin"
    if "/uploads/" in u:
        return "upload locale"
    return "esterno"


def duration(head: bytes, size: int) -> float | None:
    try:
        if head[:4] == b"RIFF" and head[8:12] == b"WAVE":
            i = 12
            while i + 8 <= len(head):
                cid, ln = head[i:i + 4], struct.unpack("<I", head[i + 4:i + 8])[0]
                if cid == b"fmt ":
                    byte_rate = struct.unpack("<I", head[i + 16:i + 20])[0]
                    return round((size - 44) / byte_rate, 2) if byte_rate else None
                i += 8 + ln
        j = head.find(b"\xff")
        while 0 <= j < len(head) - 4:
            h = head[j:j + 4]
            if h[1] & 0xE0 == 0xE0:
                ver = (h[1] >> 3) & 3
                idx = h[2] >> 4
                tbl1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
                tbl2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
                kbps = (tbl1 if ver == 3 else tbl2)[idx]
                if kbps:
                    return round(size * 8 / (kbps * 1000), 2)
            j = head.find(b"\xff", j + 1)
    except Exception:  # noqa: BLE001
        return None
    return None


async def probe(client, u):
    if u.startswith("/api/uploads/"):
        f = ROOT / "uploads" / u.split("/api/uploads/", 1)[1]
        if not f.is_file():
            return {"status": 404, "ok": False, "where": "disco locale"}
        head = f.open("rb").read(8192)
        return {"status": 200, "ok": True, "where": "disco locale", "bytes": f.stat().st_size, "seconds": duration(head, f.stat().st_size)}
    url = u if u.startswith("http") else f"{BASE}{u}"
    try:
        r = await client.get(url, headers={"Range": "bytes=0-8191"}, follow_redirects=True)
        size = int((r.headers.get("content-range") or "/0").split("/")[-1] or 0) or int(r.headers.get("content-length") or 0)
        ok = r.status_code in (200, 206) and len(r.content) > 0
        return {"status": r.status_code, "ok": ok, "type": r.headers.get("content-type", ""), "bytes": size,
                "seconds": duration(r.content, size) if ok else None}
    except Exception as e:  # noqa: BLE001
        return {"status": None, "ok": False, "error": type(e).__name__}


async def main():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    seed = {p["id"]: p.get("audio") or {} for p in SEED_PHONEMES}
    rows = []
    async with httpx.AsyncClient(timeout=8) as client:
        async for c in db.phoneme_cards.find({}, {"_id": 0, "id": 1, "ipa": 1, "published": 1, "audio": 1}).sort("order", 1):
            for dia in ("AmE", "RP"):
                a = (c.get("audio") or {}).get(dia) or {}
                slots = [("isolated", a.get("isolated"))] + [(f"frase {i + 1}", u) for i, u in enumerate(a.get("examples") or [])]
                for name, u in slots:
                    row = {"card": c["id"], "ipa": c.get("ipa"), "published": c.get("published"), "dialect": dia, "slot": name, "url": u}
                    if not u:
                        row["verdict"] = "VUOTO"
                    else:
                        row["origin"] = origin(u)
                        row["_task"] = asyncio.ensure_future(probe(client, u))
                    sa = (seed.get(c["id"]) or {}).get(dia) or {}
                    s = sa.get("isolated") if name == "isolated" else (sa.get("examples") or [None] * 9)[int(name.split()[-1]) - 1] if name.startswith("frase") and len(sa.get("examples") or []) >= int(name.split()[-1]) else None
                    row["seed"] = s
                    rows.append(row)
        for r in rows:
            t = r.pop("_task", None)
            if t is None:
                continue
            r.update(await t)
            dirty = any(m.lower() in r["url"].lower() for m in DIRTY_MARKERS)
            r["verdict"] = "SPORCO" if dirty else ("ROTTO" if not r["ok"] else "OK")
    bad = [r for r in rows if r["verdict"] != "OK"]
    print(f"slot totali {len(rows)} · OK {len(rows) - len(bad)} · problemi {len(bad)}")
    for r in bad:
        print(json.dumps(r, ensure_ascii=False))
    if "--json" in sys.argv:
        Path(sys.argv[sys.argv.index("--json") + 1]).write_text(json.dumps(rows, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    asyncio.run(main())
