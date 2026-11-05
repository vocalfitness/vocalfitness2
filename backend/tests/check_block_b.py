"""Block B check: every role vs library card, Lab API, premium audio, members area."""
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
PREM_FILE = "elevenlabs/i_fleece_see_v2_mIrm7gNC_1782656195.mp3"
TEMP = {
    "lead": ("lead", ""),
    "subscriber": ("subscriber", "2099-12-31"),
    "subscriber_expired": ("subscriber", "2020-01-01"),
    "group": ("group", "2099-12-31"),
    "group_expired": ("group", "2020-01-01"),
    "individual": ("individual", ""),
}


async def main():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    for name, (role, exp) in TEMP.items():
        await db.users.update_one({"username": f"zz_b_{name}"}, {"$set": {
            "username": f"zz_b_{name}", "id": f"zz-b-{name}", "role": role, "access_expires_at": exp,
            "email": f"zz_b_{name}@test.local", "created_at": "2026-01-01T00:00:00+00:00"}}, upsert=True)
    users = {"anon": None, **{n: f"zz_b_{n}" for n in TEMP}, "lecture": "test_giulia.lecture@example.com", "admin": "admin"}
    print(f"{'ruolo':20} scheda  lab  audio  area-clienti  vocali  consonanti")
    async with httpx.AsyncClient(timeout=60) as c:
        for name, uname in users.items():
            h = {"Authorization": f"Bearer {create_access_token({'sub': uname})}"} if uname else {}
            card = (await c.get(f"{API}/phonemes/i-kit", headers=h)).json()
            lab = (await c.post(f"{API}/vocal-lab/g2p", json={"text": "hi", "dialect": "GA"}, headers=h)).status_code
            cookies = {}
            if uname:
                me = await c.get(f"{API}/auth/me", headers=h)
                if me.cookies.get("vf_media"):
                    cookies = {"vf_media": me.cookies.get("vf_media")}
            audio = (await c.get(f"{API}/uploads/{PREM_FILE}", cookies=cookies)).status_code
            area = (await c.get(f"{API}/members/folders", headers=h)).status_code
            lv = (await c.get(f"{API}/resources/lesson-vowels/bundle", headers=h)).status_code
            lc = (await c.get(f"{API}/resources/lesson-consonants/bundle", headers=h)).status_code
            print(f"{name:20} {'LOCK' if card.get('locked') else 'FULL':6}  {lab}  {audio}    {area}          {lv}     {lc}")
    await db.users.delete_many({"username": {"$regex": "^zz_b_"}})


asyncio.run(main())
