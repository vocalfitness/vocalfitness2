"""Password self-reset (forgot/reset) + admin check for accounts sharing the admin's password."""
import asyncio
import hashlib
import html as _html
import re
import secrets
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Body, Depends, HTTPException, Request

from routers.crm_common import safe_send
from utils.security import get_password_hash, verify_password

RESET_MINUTES = 30
SETUP_DAYS = 7
MAX_REQUESTS_PER_HOUR = 5
GENERIC = {"success": True, "message": "Se l'account esiste, abbiamo inviato un'email con il link per reimpostare la password."}
_pool = ThreadPoolExecutor(max_workers=8)
_jobs: set = set()
CHUNK = 40
USER_FIELDS = {"_id": 0, "id": 1, "username": 1, "email": 1, "full_name": 1, "role": 1}


def _sha(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _client_ip(request: Request) -> str:
    """Real visitor IP: Cloudflare header, else first forwarded hop (the last hops are shared load balancers)."""
    cf = request.headers.get("cf-connecting-ip", "").strip()
    hops = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
    return cf or (hops[0] if hops else (request.client.host if request.client else ""))


def find_login_candidates_query(identifier: str) -> dict:
    """Username or email, case-insensitive and trimmed."""
    ident = re.escape(identifier.strip())
    rx = {"$regex": f"^{ident}$", "$options": "i"}
    return {"$or": [{"username": rx}, {"email": rx}]}


def reset_email_html(name: str, link: str) -> tuple:
    p = lambda t: f'<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#0f172a">{t}</p>'
    body = (p(f"Ciao {_html.escape(name or '')},")
            + p("abbiamo ricevuto una richiesta per reimpostare la password del tuo account Vocal Fitness.")
            + f'<p style="margin:22px 0"><a href="{link}" style="background:#2563eb;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700">Scegli una nuova password</a></p>'
            + p(f"Il link vale {RESET_MINUTES} minuti e si può usare una sola volta.")
            + p("Se non sei stato tu, ignora questa email: la tua password resta invariata."))
    return "Reimposta la tua password — Vocal Fitness", f'<div style="font-family:Arial,sans-serif;max-width:560px">{body}</div>'


async def issue_setup_link(db, user_id: str, site: str) -> str:
    """Personal «Imposta la tua password» link for a new account, valid SETUP_DAYS days, single use."""
    now = datetime.now(timezone.utc)
    token = secrets.token_urlsafe(32)
    await db.password_reset_tokens.update_many({"user_id": user_id, "used_at": None}, {"$set": {"used_at": now, "superseded": True}})
    await db.password_reset_tokens.insert_one({"token_hash": _sha(token), "user_id": user_id, "created_at": now, "kind": "setup",
                                               "expires_at": now + timedelta(days=SETUP_DAYS), "used_at": None, "origin": "new_account"})
    return f"{site}/reimposta-password?token={token}&nuovo=1"


async def never_logged_in(db, user: dict) -> bool:
    """No recorded login and no trace of use (logins are recorded only since 12/2026, so older use is inferred)."""
    if user.get("last_login_at"):
        return False
    uid = user["id"]
    for coll, field in (("popup_views", "user_id"), ("user_consents", "user_id"), ("phoneme_recordings", "user_id"), ("messages", "sender_id")):
        if await db[coll].find_one({field: uid}, {"_id": 1}):
            return False
    return True


def setup_block_html(link: str, note: bool = True) -> str:
    return (f'<p style="margin:22px 0"><a href="{link}" style="background:#2563eb;color:#fff;padding:12px 22px;border-radius:10px;'
            f'text-decoration:none;font-weight:700">Imposta la tua password</a></p>'
            + (f'<p style="margin:0 0 14px;line-height:1.6;color:#475569;font-size:14px">Il link è personale e vale {SETUP_DAYS} giorni. '
            'Se scade, nella pagina di accesso scegli «Password dimenticata?» e te ne mandiamo uno nuovo.</p>' if note else ''))


def existing_account_html(username: str) -> str:
    return (f'<p style="margin:0 0 14px;line-height:1.6;background:#f1f5f9;padding:12px 14px;border-radius:10px">'
            f'Accedi con il tuo account di sempre ({_html.escape(username)}).</p>')


def build_account_security_router(db, get_admin_user, site: str) -> APIRouter:
    router = APIRouter()

    @router.post("/auth/forgot-password")
    async def forgot_password(request: Request, body: dict = Body(...)):
        ident = str((body or {}).get("identifier") or "").strip()[:200]
        if not ident:
            raise HTTPException(400, "Inserisci username o email")
        now = datetime.now(timezone.utc)
        ip = _client_ip(request)
        key = ident.lower()
        recent = {"at": {"$gte": now - timedelta(hours=1)}}
        if (await db.password_reset_requests.count_documents({**recent, "$or": [{"ip": ip}, {"identifier": key}]})) >= MAX_REQUESTS_PER_HOUR:
            raise HTTPException(429, "Troppe richieste: riprova tra un'ora")
        await db.password_reset_requests.insert_one({"ip": ip, "identifier": key, "at": now})

        async for user in db.users.find(find_login_candidates_query(ident), USER_FIELDS):
            if user.get("role") != "lead":
                await issue_reset(user, ip)
        return GENERIC

    async def issue_reset(user: dict, origin: str) -> bool:
        to = (user.get("email") or (user["username"] if "@" in user["username"] else "")).strip()
        if not to:
            return False
        now = datetime.now(timezone.utc)
        token = secrets.token_urlsafe(32)
        await db.password_reset_tokens.update_many({"user_id": user["id"], "used_at": None}, {"$set": {"used_at": now, "superseded": True}})
        await db.password_reset_tokens.insert_one({"token_hash": _sha(token), "user_id": user["id"], "created_at": now,
                                                   "expires_at": now + timedelta(minutes=RESET_MINUTES), "used_at": None, "origin": origin})
        subj, html_body = reset_email_html(user.get("full_name", ""), f"{site}/reimposta-password?token={token}")
        return await asyncio.to_thread(safe_send, to, subj, html_body)

    @router.post("/admin/security/send-reset/{user_id}")
    async def admin_send_reset(user_id: str, admin: dict = Depends(get_admin_user)):
        user = await db.users.find_one({"id": user_id}, USER_FIELDS)
        if not user:
            raise HTTPException(404, "Utente non trovato")
        if not await issue_reset(user, f"admin:{admin['username']}"):
            raise HTTPException(400, "Email non inviata: l'account non ha un indirizzo email valido")
        return {"success": True, "email": user.get("email") or user["username"]}

    @router.post("/auth/reset-password")
    async def reset_password(body: dict = Body(...)):
        token = str((body or {}).get("token") or "")
        new = str((body or {}).get("new_password") or "")
        if len(new) < 8:
            raise HTTPException(400, "La nuova password deve avere almeno 8 caratteri")
        now = datetime.now(timezone.utc)
        rec = await db.password_reset_tokens.find_one_and_update(
            {"token_hash": _sha(token), "used_at": None, "expires_at": {"$gt": now}}, {"$set": {"used_at": now}})
        if not token or not rec:
            raise HTTPException(400, "Link non valido o scaduto: richiedine uno nuovo")
        await db.users.update_one({"id": rec["user_id"]}, {"$set": {
            "hashed_password": get_password_hash(new), "password_changed_at": now.isoformat(),
            "password_changed_by": "self-reset", "updated_at": now.isoformat()}})
        return {"success": True, "message": "Password aggiornata: ora puoi accedere"}

    @router.post("/admin/security/password-reuse-check")
    async def password_reuse_check(body: dict = Body(...), admin: dict = Depends(get_admin_user)):
        pw = str((body or {}).get("password") or "")
        me = await db.users.find_one({"id": admin["id"]}, {"_id": 0, "hashed_password": 1})
        if not pw or not verify_password(pw, (me or {}).get("hashed_password", "")):
            raise HTTPException(400, "La password inserita non è la tua password admin attuale")
        users = await db.users.find({"id": {"$ne": admin["id"]}},
                                    {"_id": 0, "id": 1, "username": 1, "email": 1, "full_name": 1, "role": 1, "hashed_password": 1}).to_list(10000)
        job_id = str(uuid.uuid4())
        await db.security_jobs.insert_one({"id": job_id, "admin_id": admin["id"], "status": "running", "checked": 0, "total": len(users),
                                           "matches": [], "created_at": datetime.now(timezone.utc)})
        _jobs.add(asyncio.create_task(_run_check(job_id, pw, users)))  # pw lives only in this task's memory
        return {"job_id": job_id, "total": len(users)}

    async def _run_check(job_id: str, pw: str, users: list):
        loop = asyncio.get_running_loop()
        try:
            for i in range(0, len(users), CHUNK):
                part = users[i:i + CHUNK]
                hits = await asyncio.gather(*[loop.run_in_executor(_pool, verify_password, pw, u.get("hashed_password") or "") for u in part])
                found = [{k: u.get(k) for k in ("id", "username", "email", "full_name", "role")} for u, hit in zip(part, hits) if hit]
                await db.security_jobs.update_one({"id": job_id}, {"$inc": {"checked": len(part)}, "$push": {"matches": {"$each": found}}})
            await db.security_jobs.update_one({"id": job_id}, {"$set": {"status": "done"}})
        except Exception as e:  # surface failure to the polling admin
            await db.security_jobs.update_one({"id": job_id}, {"$set": {"status": "error", "error": str(e)[:200]}})
        finally:
            _jobs.discard(asyncio.current_task())

    @router.get("/admin/security/password-reuse-check/{job_id}")
    async def password_reuse_status(job_id: str, admin: dict = Depends(get_admin_user)):
        job = await db.security_jobs.find_one({"id": job_id, "admin_id": admin["id"]}, {"_id": 0, "admin_id": 0})
        if not job:
            raise HTTPException(404, "Controllo non trovato")
        return job

    return router
