"""Public text → IPA transcriber: free up to FREE_CHARS, premium roles up to PREMIUM_CHARS."""
import time
from collections import defaultdict, deque
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from utils.access_rules import RESOURCE_ROLES, STAFF_ROLES, access_expired
from utils.connected_speech import connect, used_rules
from utils.transcriber import transcribe

FREE_CHARS = 500
PREMIUM_CHARS = 5000
RATE_MAX, RATE_WINDOW = 30, 60
CS_LEVELS = (1, 2, 3)
FREE_LEVELS = (1,)


class TranscribeIn(BaseModel):
    text: str = Field(min_length=1, max_length=20000)
    dialect: str = "RP"
    weak: bool = False


def _premium(user: Optional[dict]) -> bool:
    role = (user or {}).get("role")
    return role in STAFF_ROLES or (role in RESOURCE_ROLES and not access_expired(user))


def build_transcriber_router(get_optional_user) -> APIRouter:
    router = APIRouter(prefix="/transcriber", tags=["transcriber"])
    hits = defaultdict(deque)

    def throttle(request: Request):
        hops = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
        ip = hops[0] if hops else (request.client.host if request.client else "")
        now = time.time()
        q = hits[ip]
        while q and now - q[0] > RATE_WINDOW:
            q.popleft()
        if len(q) >= RATE_MAX:
            raise HTTPException(429, "Troppe richieste: riprova tra un minuto.")
        q.append(now)

    @router.get("/limits")
    async def limits(user: Optional[dict] = Depends(get_optional_user)):
        premium = _premium(user)
        return {"limit": PREMIUM_CHARS if premium else FREE_CHARS, "premium": premium, "free": FREE_CHARS, "full": PREMIUM_CHARS}

    @router.post("")
    async def run(body: TranscribeIn, request: Request, user: Optional[dict] = Depends(get_optional_user)):
        throttle(request)
        premium = _premium(user)
        limit = PREMIUM_CHARS if premium else FREE_CHARS
        text = body.text.strip()
        truncated = len(text) > limit
        if truncated:
            cut = text[:limit]
            text = cut[:cut.rfind(" ")] if " " in cut[limit // 2:] else cut
        dialect = "US" if body.dialect == "US" else "RP"
        res = {"tokens": transcribe(text, dialect, body.weak), "dialect": dialect, "weak": body.weak,
               "limit": limit, "premium": premium, "truncated": truncated, "chars": len(text)}
        base = res["tokens"] if body.weak else transcribe(text, dialect, True)
        levels = {str(n): connect(base, dialect, n) for n in CS_LEVELS if n in FREE_LEVELS or premium}
        res["connected"] = {"levels": levels, "rules": used_rules(levels)}
        return res

    return router
