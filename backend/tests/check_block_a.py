"""Block A check: anon / lead / lecture / client / admin against cards, Lab API and premium audio."""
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
PREM_FILE = sys.argv[1] if len(sys.argv) > 1 else "elevenlabs/i_fleece_see_v2_mIrm7gNC_1782656195.mp3"


async def main():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    await db.users.update_one({"username": "zz_blocka_lead"}, {"$set": {"username": "zz_blocka_lead", "id": "zz-lead", "role": "lead", "email": "zz@lead.test", "created_at": "2026-01-01T00:00:00+00:00"}}, upsert=True)
    users = {"anon": None, "lead": "zz_blocka_lead", "lecture": "test_giulia.lecture@example.com", "client": "mario.rossi", "admin": "admin"}
    async with httpx.AsyncClient(timeout=60) as c:
        for name, uname in users.items():
            h = {"Authorization": f"Bearer {create_access_token({'sub': uname})}"} if uname else {}
            card = (await c.get(f"{API}/phonemes/i-kit", headers=h)).json()
            free = (await c.get(f"{API}/phonemes/u-foot", headers=h)).json()
            g2p = (await c.post(f"{API}/vocal-lab/g2p", json={"text": "hello", "dialect": "GA"}, headers=h)).status_code
            cookies = {}
            if uname:
                me = await c.get(f"{API}/auth/me", headers=h)
                cookies = {"vf_media": me.cookies.get("vf_media")} if me.cookies.get("vf_media") else {}
            audio = (await c.get(f"{API}/uploads/{PREM_FILE}", cookies=cookies)).status_code
            print(f"{name:8} i-kit locked={card.get('locked')} keys={len(card)} | u-foot locked={free.get('locked')} | lab g2p={g2p} | premium audio={audio}")
    await db.users.delete_one({"username": "zz_blocka_lead"})


asyncio.run(main())
