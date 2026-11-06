"""PayPal subscriptions: one-click activation (subscriber account + expiry + credentials email)."""
import asyncio
import html as _html
import re
import secrets
import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from dateutil.relativedelta import relativedelta
from fastapi import APIRouter, Body, Depends, HTTPException

from routers.crm_common import safe_send
from utils.access_rules import RESOURCE_ROLES, STAFF_ROLES
from utils.security import get_password_hash

PERIODS = {"monthly": relativedelta(months=1), "annual": relativedelta(years=1)}
KEEP_ROLES = STAFF_ROLES | {"group", "individual", "lead_manager"}  # already have library + Lab: never downgrade
_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _password() -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(12))


def _p(t: str) -> str:
    return f'<p style="margin:0 0 14px;line-height:1.6">{t}</p>'


def activation_html(name: str, username: str, password: str, expires: str, plan: str, site: str) -> tuple:
    name, username = _html.escape(name or ""), _html.escape(username)
    exp = "/".join(reversed(expires.split("-")))
    body = (_p(f"Ciao {name}," if name else "Ciao,")
            + _p(f"grazie per esserti abbonato a Vocal Fitness® (piano <b>{_html.escape(plan)}</b>). Il tuo accesso a libreria fonetica, Vocal Lab e lezioni è attivo fino al <b>{exp}</b>.")
            + _p(f"<b>Username:</b> {username}<br><b>Password:</b> <code style=\"font-size:15px\">{password}</code>")
            + f'<p style="margin:22px 0"><a href="{site}/login" style="background:#2563eb;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700">Accedi a Vocal Fitness</a></p>'
            + _p(f"Come accedere: apri <a href=\"{site}/login\">{site}/login</a>, inserisci username e password qui sopra e scegli «Libreria fonetica» o «Vocal Lab» dal menu. Puoi cambiare la password dal tuo profilo.")
            + _p("Per qualsiasi domanda scrivi a admissions@vocalfitness.org.")
            + _p("Prof. Steve Dapper · Vocal Fitness®"))
    return "Il tuo accesso a Vocal Fitness è attivo", body


def build_paywall_activation_router(db, get_admin_user, site: str) -> APIRouter:
    router = APIRouter()

    async def tier_of(sub: dict) -> str:
        if sub.get("tier_id") in PERIODS:
            return sub["tier_id"]
        cfg = (await db.lms_config.find_one({"key": "pricing"}, {"_id": 0})) or {}
        for t in cfg.get("tiers", []):
            if sub.get("plan_id") and sub["plan_id"] in (t.get("plan_id_live"), t.get("plan_id_sandbox"), t.get("plan_id")):
                return t.get("id", "")
        return ""

    @router.post("/admin/lms/subscriptions/{subscription_id}/activate")
    async def activate(subscription_id: str, _: dict = Depends(get_admin_user)):
        sub = await db.paywall_subscriptions.find_one({"subscription_id": subscription_id}, {"_id": 0})
        if not sub:
            raise HTTPException(404, "Abbonamento non trovato")
        if sub.get("status") != "pending_activation":
            raise HTTPException(409, "Abbonamento già attivato")
        email = (sub.get("email") or "").strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            raise HTTPException(422, "Email del cliente mancante o non valida")
        tier = await tier_of(sub)
        if tier not in PERIODS:
            raise HTTPException(422, "Piano non riconosciuto (né mensile né annuale)")

        today = datetime.now(ZoneInfo("Europe/Rome")).date()
        q = {"username": email} if sub.get("test") else {"$or": [{"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}}, {"username": email}]}
        user = await db.users.find_one(q, {"_id": 0})  # test subs never touch the account that owns the test inbox
        password = _password()
        now = datetime.now(timezone.utc).isoformat()
        if user and user.get("role") in KEEP_ROLES:
            raise HTTPException(409, f"Esiste già un account {user.get('role')} con questa email: ha già libreria e Lab, gestiscilo dalla scheda utente")
        if user:
            cur = (user.get("access_expires_at") or "")[:10]
            base = max(today, datetime.fromisoformat(cur).date()) if user.get("role") in RESOURCE_ROLES and cur else today
            expires = (base + PERIODS[tier]).isoformat()
            await db.users.update_one({"id": user["id"]}, {"$set": {"role": "subscriber", "access_expires_at": expires, "hashed_password": get_password_hash(password), "updated_at": now}})
            user_id, username, action = user["id"], user["username"], "promosso"
        else:
            expires = (today + PERIODS[tier]).isoformat()
            user_id, username, action = str(uuid.uuid4()), email, "creato"
            await db.users.insert_one({"id": user_id, "username": email, "email": email, "hashed_password": get_password_hash(password),
                                       "full_name": sub.get("name", ""), "role": "subscriber", "access_expires_at": expires,
                                       "created_at": now, "source": "paypal"})
        plan = "mensile" if tier == "monthly" else "annuale"
        subj, body = activation_html(sub.get("name", ""), username, password, expires, plan, site)
        sent = await asyncio.to_thread(safe_send, email, subj, body)
        upd = {"status": "active", "user_id": user_id, "activated_at": now, "access_expires_at": expires, "activation_email_sent": sent, "updated_at": now}
        await db.paywall_subscriptions.update_one({"subscription_id": subscription_id}, {"$set": upd})
        await db.leads.update_many({"subscription_id": subscription_id}, {"$set": {"subscription_status": "active", "updated_at": now}})
        return {**sub, **upd, "account": action, "username": username, "plan": plan}

    @router.post("/admin/lms/subscriptions/test")
    async def create_test_subscription(body: dict = Body(...), _: dict = Depends(get_admin_user)):
        email = (body.get("email") or "").strip().lower()
        tier = body.get("tier_id") if body.get("tier_id") in PERIODS else "monthly"
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            raise HTTPException(422, "Email non valida")
        now = datetime.now(timezone.utc).isoformat()
        sub = {"id": str(uuid.uuid4()), "subscription_id": f"TEST-{secrets.token_hex(4).upper()}", "plan_id": "", "tier_id": tier,
               "email": email, "name": "Test", "status": "pending_activation", "test": True, "created_at": now, "updated_at": now}
        await db.paywall_subscriptions.insert_one({**sub})
        return sub

    return router
