"""Who may consume which Vocal Fitness resources + premium media guard."""
import re
import time
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from typing import Optional

import jwt
from fastapi import HTTPException, Request, Response

from utils.security import ALGORITHM, SECRET_KEY, create_access_token

STAFF_ROLES = {"collaborator", "editor", "manager", "admin"}
RESOURCE_ROLES = {"subscriber", "group", "individual"}
PREMIUM_ROLES = STAFF_ROLES | RESOURCE_ROLES
MEMBER_AREA_ROLES = STAFF_ROLES | {"group", "individual", "lead_manager"}
FREE_CARD_IDS = {"u-foot"}
CARD_PREVIEW_KEYS = ("id", "ipa", "displayIpa", "category", "subcategory", "examples", "dialects", "published", "order")

MEDIA_COOKIE = "vf_media"
MEDIA_TTL = timedelta(days=7)
_UPLOAD_RE = re.compile(r"/api/uploads/([^\"'?#\s]+)")
_PUBLIC_PREFIXES = ("leveltest/",)
_AUDIO_EXT = (".mp3", ".wav", ".webm", ".m4a", ".ogg", ".aac", ".flac")


def access_expired(user: dict) -> bool:
    """Expiry is a calendar day (Europe/Rome): access closes the day after."""
    exp = (user.get("access_expires_at") or "")[:10]
    return bool(exp) and datetime.now(ZoneInfo("Europe/Rome")).date().isoformat() > exp


def has_premium(user: Optional[dict]) -> bool:
    if not user:
        return False
    role = user.get("role")
    return role in STAFF_ROLES or (role in RESOURCE_ROLES and not access_expired(user))


def has_lab(user: Optional[dict]) -> bool:
    return has_premium(user) or bool(user and user.get("role") == "lecture")


def card_preview(doc: dict) -> dict:
    return {**{k: doc[k] for k in CARD_PREVIEW_KEYS if k in doc}, "locked": True}


def set_media_cookie(response: Response, username: str) -> None:
    token = create_access_token({"sub": username, "scope": "media"}, MEDIA_TTL)
    response.set_cookie(MEDIA_COOKIE, token, max_age=int(MEDIA_TTL.total_seconds()), httponly=True,
                        secure=True, samesite="lax", path="/api/uploads")


def clear_media_cookie(response: Response) -> None:
    response.delete_cookie(MEDIA_COOKIE, path="/api/uploads", secure=True, samesite="lax")


def build_media_guard(db):
    """Async guard for /api/uploads: premium-card audio needs a premium session cookie."""
    state = {"at": 0.0, "paths": set()}
    roles: dict = {}

    async def protected_paths() -> set:
        if time.time() - state["at"] < 120:
            return state["paths"]
        premium, free = set(), set()
        async for d in db.phoneme_cards.find({}, {"_id": 0}):
            found = set(_UPLOAD_RE.findall(str(d)))
            (free if d.get("id") in FREE_CARD_IDS else premium).update(found)
        state["paths"] = {p for p in premium - free if not p.startswith(_PUBLIC_PREFIXES) and p.lower().endswith(_AUDIO_EXT)}
        state["at"] = time.time()
        return state["paths"]

    async def premium_of(username: str) -> bool:
        hit = roles.get(username)
        if hit and time.time() - hit[1] < 60:
            return hit[0]
        u = await db.users.find_one({"username": username}, {"_id": 0, "role": 1, "access_expires_at": 1})
        roles[username] = (has_premium(u), time.time())
        return roles[username][0]

    async def guard(request: Request, file_path: str) -> bool:
        """Returns True when the file is premium (caller must not let shared caches keep it)."""
        if file_path not in await protected_paths():
            return False
        token = request.cookies.get(MEDIA_COOKIE)
        try:
            payload = jwt.decode(token or "", SECRET_KEY, algorithms=[ALGORITHM])
            assert payload.get("scope") == "media"
            username = payload["sub"]
        except Exception:  # noqa: BLE001
            raise HTTPException(status_code=401, detail="Contenuto riservato agli abbonati")
        if not await premium_of(username):
            raise HTTPException(status_code=403, detail="Contenuto riservato agli abbonati")
        return True

    return guard
