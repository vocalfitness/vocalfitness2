"""Access helpers backed by the central resource registry + premium media guard."""
import re
import time
from datetime import timedelta
from typing import Optional

import jwt
from fastapi import HTTPException, Request, Response

from utils.access_rules import MEMBER_AREA_ROLES, RESOURCE_ROLES, STAFF_ROLES  # noqa: F401
from utils import resource_registry as rr
from utils.security import ALGORITHM, SECRET_KEY, create_access_token

CARD_PREVIEW_KEYS = ("id", "ipa", "displayIpa", "category", "subcategory", "examples", "dialects", "published", "order")

MEDIA_COOKIE = "vf_media"
MEDIA_TTL = timedelta(days=7)
_UPLOAD_RE = re.compile(r"/api/uploads/([^\"'?#\s]+)")
_PUBLIC_PREFIXES = ("leveltest/",)
_AUDIO_EXT = (".mp3", ".wav", ".webm", ".m4a", ".ogg", ".aac", ".flac")


async def can(resource_id: str, user: Optional[dict]) -> bool:
    return await rr.registry.can(resource_id, user)


async def can_card(card_id: str, user: Optional[dict]) -> bool:
    return await rr.registry.can(await rr.registry.card_resource(card_id), user)


def card_preview(doc: dict) -> dict:
    return {**{k: doc[k] for k in CARD_PREVIEW_KEYS if k in doc}, "locked": True}


def set_media_cookie(response: Response, username: str) -> None:
    token = create_access_token({"sub": username, "scope": "media"}, MEDIA_TTL)
    response.set_cookie(MEDIA_COOKIE, token, max_age=int(MEDIA_TTL.total_seconds()), httponly=True,
                        secure=True, samesite="lax", path="/api/uploads")


def clear_media_cookie(response: Response) -> None:
    response.delete_cookie(MEDIA_COOKIE, path="/api/uploads", secure=True, samesite="lax")


def build_media_guard(db):
    """Async guard for /api/uploads: audio of non-public cards follows the card's registry rule."""
    state = {"at": 0.0, "paths": {}}
    users: dict = {}

    async def protected_paths() -> dict:
        if time.time() - state["at"] < 120:
            return state["paths"]
        owners: dict = {}
        public = set()
        async for d in db.phoneme_cards.find({}, {"_id": 0}):
            rid = await rr.registry.card_resource(d.get("id", ""))
            found = {p for p in _UPLOAD_RE.findall(str(d)) if p.lower().endswith(_AUDIO_EXT) and not p.startswith(_PUBLIC_PREFIXES)}
            # Level-test reference words are played to anonymous visitors of the public test.
            public |= set(_UPLOAD_RE.findall(str([((d.get("audio") or {}).get(x) or {}).get("wordExample") for x in ("AmE", "RP")])))
            if rr.registry.allowed((await rr.registry.all()).get(rid), None):
                public |= found
            else:
                for p in found:
                    owners.setdefault(p, rid)
        state["paths"] = {p: rid for p, rid in owners.items() if p not in public}
        state["at"] = time.time()
        return state["paths"]

    async def user_of(username: str) -> Optional[dict]:
        hit = users.get(username)
        if hit and time.time() - hit[1] < 60:
            return hit[0]
        u = await db.users.find_one({"username": username}, {"_id": 0, "role": 1, "access_expires_at": 1, "lectures": 1, "lectures_disabled": 1})
        users[username] = (u, time.time())
        return u

    async def guard(request: Request, file_path: str) -> bool:
        """Returns True when the file is premium (caller must not let shared caches keep it)."""
        rid = (await protected_paths()).get(file_path)
        if not rid:
            return False
        token = request.cookies.get(MEDIA_COOKIE)
        try:
            payload = jwt.decode(token or "", SECRET_KEY, algorithms=[ALGORITHM])
            assert payload.get("scope") == "media"
            username = payload["sub"]
        except Exception:  # noqa: BLE001
            raise HTTPException(status_code=401, detail="Contenuto riservato agli abbonati")
        if not await can(rid, await user_of(username)):
            raise HTTPException(status_code=403, detail="Contenuto riservato agli abbonati")
        return True

    return guard
