"""Public text → IPA transcriber: free up to FREE_CHARS, premium roles up to PREMIUM_CHARS."""
import time
from collections import defaultdict, deque
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

from utils.access_rules import RESOURCE_ROLES, STAFF_ROLES, access_expired
from utils.connected_speech import connect, plain, used_rules
from utils.transcriber import transcribe
from utils.transcriber_pdf import LEVELS, build_pdf

FREE_CHARS = 500
PREMIUM_CHARS = 5000
RATE_MAX, RATE_WINDOW = 30, 60
CS_LEVELS = (1, 2, 3)
FREE_LEVELS = (1,)


class TranscribeIn(BaseModel):
    text: str = Field(min_length=1, max_length=20000)
    dialect: str = "RP"
    weak: bool = False


class PdfIn(TranscribeIn):
    mode: str = "seg"
    ipa: Optional[str] = Field(None, max_length=40000)


def _cut(text: str, limit: int):
    text = text.strip()
    if len(text) <= limit:
        return text, False
    cut = text[:limit]
    return (cut[:cut.rfind(" ")] if " " in cut[limit // 2:] else cut), True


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
        text, truncated = _cut(body.text, limit)
        dialect = "US" if body.dialect == "US" else "RP"
        res = {"tokens": transcribe(text, dialect, body.weak), "dialect": dialect, "weak": body.weak,
               "limit": limit, "premium": premium, "truncated": truncated, "chars": len(text)}
        base = res["tokens"] if body.weak else transcribe(text, dialect, True)
        levels = {str(n): connect(base, dialect, n) for n in CS_LEVELS if n in FREE_LEVELS or premium}
        res["connected"] = {"levels": levels, "rules": used_rules(levels, dialect)}
        return res

    @router.post("/pdf")
    async def pdf(body: PdfIn, request: Request, user: Optional[dict] = Depends(get_optional_user)):
        throttle(request)
        premium = _premium(user)
        if body.mode not in LEVELS:
            raise HTTPException(400, "Livello non valido")
        if body.mode != "seg" and int(body.mode) not in FREE_LEVELS and not premium:
            raise HTTPException(403, "Naturale e Veloce sono riservati agli abbonati.")
        if body.ipa is not None and not premium:
            raise HTTPException(403, "La modifica dell'IPA è riservata agli abbonati.")
        text, _ = _cut(body.text, PREMIUM_CHARS if premium else FREE_CHARS)
        dialect = "US" if body.dialect == "US" else "RP"
        if body.mode == "seg":
            ipa, rules = "".join(t.get("ipa") or (f"[{t['text']}]" if "status" in t else t["text"]) for t in transcribe(text, dialect, body.weak)), {}
        else:
            toks = connect(transcribe(text, dialect, True), dialect, int(body.mode))
            ipa, rules = plain(toks), used_rules({body.mode: toks}, dialect)
        edited = body.ipa is not None and body.ipa.strip() != ipa
        data = build_pdf(text, body.ipa.strip() if edited else ipa, dialect, body.mode, rules, edited, body.weak)
        return Response(data, media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="trascrizione-fonetica.pdf"'})

    return router
