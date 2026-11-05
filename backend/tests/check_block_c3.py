"""C3 check: lecture visibility per role (open / upsell / closed), per-student and global deactivation."""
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
TEMP = {
    "lead": {"role": "lead"},
    "studente": {"role": "lecture", "lectures": [SLUG]},
    "studente_disattivato": {"role": "lecture", "lectures": [SLUG], "lectures_disabled": [SLUG]},
    "studente_altra_lecture": {"role": "lecture", "lectures": ["other-lecture"]},
    "subscriber": {"role": "subscriber", "access_expires_at": "2099-12-31"},
    "group": {"role": "group", "access_expires_at": "2099-12-31"},
    "group_scaduto": {"role": "group", "access_expires_at": "2020-01-01"},
    "individual": {"role": "individual"},
}


async def probe(c, uname):
    h = {"Authorization": f"Bearer {create_access_token({'sub': uname})}"} if uname else {}
    r = await c.get(f"{API}/lectures/{SLUG}", headers=h)
    detail = r.json().get("detail", "") if r.status_code != 200 else ""
    lst = await c.get(f"{API}/lectures", headers=h)
    menu = [x.get("status") for x in lst.json()] if lst.status_code == 200 else lst.status_code
    me = (await c.get(f"{API}/lectures/{SLUG}/me", headers=h)).status_code
    return ("APERTA" if r.status_code == 200 else ("UPSELL" if detail == "upsell" else f"CHIUSA({r.status_code})")), menu, me


async def main():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    for n, extra in TEMP.items():
        await db.users.update_one({"username": f"zz_c3_{n}"}, {"$set": {"username": f"zz_c3_{n}", "id": f"zz-c3-{n}", "email": f"zz_c3_{n}@t.local", "created_at": "2026-01-01T00:00:00+00:00", **extra}}, upsert=True)
    users = {"anon": None, **{n: f"zz_c3_{n}" for n in TEMP}, "admin": "admin"}
    async with httpx.AsyncClient(timeout=60) as c:
        print(f"{'ruolo':24} lecture   menu-lecture  strumenti(me)")
        for n, u in users.items():
            st, menu, me = await probe(c, u)
            print(f"{n:24} {st:9} {str(menu):13} {me}")
        await db.resource_registry.update_one({"id": f"lecture-{SLUG}"}, {"$set": {"active": False}})
        await asyncio.sleep(31)
        print("\n-- lecture disattivata in generale --")
        for n in ("studente", "individual", "admin"):
            st, menu, me = await probe(c, users[n])
            print(f"{n:24} {st:9} {str(menu):13} {me}")
        await db.resource_registry.update_one({"id": f"lecture-{SLUG}"}, {"$set": {"active": True}})
    await db.users.delete_many({"username": {"$regex": "^zz_c3_"}})


asyncio.run(main())
