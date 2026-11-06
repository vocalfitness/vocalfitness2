"""C4 check: enrolled student across every phase of the post-lecture 48h window (+ alert marks)."""
import asyncio
import os
import sys

import httpx
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

sys.path.insert(0, "/app/backend")
load_dotenv("/app/backend/.env")
from utils.security import create_access_token  # noqa: E402

API = open("/app/frontend/.env").read().split("REACT_APP_BACKEND_URL=")[1].split()[0] + "/api"
SLUG = "sound-of-authority"
PHASES = [("senza data (legacy)", None), ("in corso", -1), ("appena finita", 0.1), ("avviso 24h", 25), ("avviso 1h", 47.5), ("scaduta", 49)]


async def main():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    await db.users.update_one({"username": "zz_c4_stud"}, {"$set": {"username": "zz_c4_stud", "id": "zz-c4-stud", "role": "lecture", "lectures": [SLUG], "full_name": "Test C4", "email": "zz_c4_stud@example.com", "created_at": "2026-01-01T00:00:00+00:00"}}, upsert=True)
    before = (await db.resource_registry.find_one({"id": f"lecture-{SLUG}"}, {"_id": 0, "ends_at": 1})) or {}
    adm = {"Authorization": f"Bearer {create_access_token({'sub': 'admin'})}"}
    st = {"Authorization": f"Bearer {create_access_token({'sub': 'zz_c4_stud'})}"}
    print(f"{'fase':22} lecture libreria lab  vocali consonanti  strumenti-aperti       avvisi")
    async with httpx.AsyncClient(timeout=60) as c:
        for name, hrs in PHASES:
            await c.put(f"{API}/admin/lectures/{SLUG}/window/simulate", json={"hours_since_end": hrs}, headers=adm)
            lec = await c.get(f"{API}/lectures/{SLUG}", headers=st)
            tools = [t["id"] for t in lec.json().get("tools", []) if t.get("open")] if lec.status_code == 200 else []
            lib = (await c.get(f"{API}/phonemes/i-kit", headers=st)).json().get("locked")
            lab = (await c.post(f"{API}/vocal-lab/g2p", json={"text": "hi", "dialect": "GA"}, headers=st)).status_code
            lv = (await c.get(f"{API}/resources/lesson-vowels/bundle", headers=st)).status_code
            lc = (await c.get(f"{API}/resources/lesson-consonants/bundle", headers=st)).status_code
            sent = (await c.post(f"{API}/admin/lectures/{SLUG}/window/alerts", headers=adm)).json().get("sent")
            u = await db.users.find_one({"id": "zz-c4-stud"}, {"_id": 0, "window_alerts": 1})
            marks = [m.split("|")[1] for m in (u.get("window_alerts") or {}).get(SLUG, [])]
            print(f"{name:22} {lec.status_code:<7} {'LOCK' if lib else 'FULL':8} {lab}  {lv}    {lc}         {str(tools):22} inviati={sent} {marks}")
    await db.resource_registry.update_one({"id": f"lecture-{SLUG}"}, {"$set": {"ends_at": before.get("ends_at", "")}})
    await db.users.delete_one({"id": "zz-c4-stud"})


asyncio.run(main())
