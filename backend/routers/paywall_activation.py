"""PayPal subscriptions: one-click activation (subscriber account + expiry + credentials email)."""
import asyncio
import difflib
import html as _html
import re
import secrets
import uuid
from datetime import datetime, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from dateutil.relativedelta import relativedelta
from fastapi import APIRouter, Body, Depends, HTTPException

from routers.crm_common import safe_send
from utils.access_rules import RESOURCE_ROLES, STAFF_ROLES
from utils.security import get_password_hash

PERIODS = {"monthly": relativedelta(months=1), "annual": relativedelta(years=1)}
USER_FIELDS = {"_id": 0, "id": 1, "username": 1, "email": 1, "full_name": 1, "role": 1, "access_expires_at": 1}
SIMILAR = 0.85
KEEP_ROLES = STAFF_ROLES | {"group", "individual", "lead_manager"}  # already have library + Lab: never downgrade
_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def _password() -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(12))


def _p(t: str) -> str:
    return f'<p style="margin:0 0 14px;line-height:1.6">{t}</p>'


def activation_html(name: str, username: str, setup_link: str, expires: str, plan: str, site: str) -> tuple:
    from routers.account_security import existing_account_html, setup_block_html
    name, username = _html.escape(name or ""), _html.escape(username)
    exp = "/".join(reversed(expires.split("-")))
    body = (_p(f"Ciao {name}," if name else "Ciao,")
            + _p(f"grazie per esserti abbonato a Vocal Fitness® (piano <b>{_html.escape(plan)}</b>). Il tuo accesso a libreria fonetica, Vocal Lab e lezioni è attivo fino al <b>{exp}</b>.")
            + (_p(f"Il tuo username è <b>{username}</b>. Per entrare la prima volta scegli la tua password:") + setup_block_html(setup_link) if setup_link
               else existing_account_html(username)
               + f'<p style="margin:22px 0"><a href="{site}/login" style="background:#2563eb;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700">Accedi a Vocal Fitness</a></p>')
            + _p(f"Dopo l'accesso da <a href=\"{site}/login\">{site}/login</a> scegli «Libreria fonetica» o «Vocal Lab» dal menu.")
            + _p("Per qualsiasi domanda scrivi a admissions@vocalfitness.org.")
            + _p("Prof. Steve Dapper · Vocal Fitness®"))
    return "Il tuo accesso a Vocal Fitness è attivo", body


ADMIN_NOTIFY_TO = "admissions@vocalfitness.org"


def new_sub_html(sub: dict, plan: str, price: str, env: str, site: str) -> tuple:
    e = lambda v: _html.escape(str(v or "—"))
    when = datetime.fromisoformat(sub["created_at"]).astimezone(ZoneInfo("Europe/Rome")).strftime("%d/%m/%Y alle %H:%M")
    tag = " [TEST]" if sub.get("test") else (" [SANDBOX]" if env == "sandbox" else "")
    rows = [("Cliente", e(sub.get("email"))), ("Piano", e(plan)), ("Prezzo", e(price)), ("ID abbonamento PayPal", f"<code>{e(sub.get('subscription_id'))}</code>"),
            ("Ricevuto il", e(when) + " (ora italiana)"), ("Ambiente PayPal", e(env.upper()))]
    table = "".join(f'<tr><td style="padding:6px 14px 6px 0;color:#64748b">{k}</td><td style="padding:6px 0"><b>{v}</b></td></tr>' for k, v in rows)
    body = (_p("Nuovo abbonamento ricevuto su Vocal Fitness®.")
            + f'<table style="border-collapse:collapse;margin:0 0 18px">{table}</table>'
            + _p("<b>Da fare:</b> verifica il pagamento su PayPal (cerca l'ID abbonamento e confronta il prezzo), poi premi <b>«Attiva»</b> nell'admin. Finché non lo attivi il cliente non riceve le credenziali.")
            + f'<p style="margin:22px 0"><a href="{site}/admin?tab=pricing" style="background:#ea580c;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700">Apri Abbonamenti ricevuti</a></p>')
    return f"Nuovo abbonamento {plan} — {sub.get('email') or 'email mancante'}{tag}", body


async def _tier_of(db, sub: dict) -> str:
    if sub.get("tier_id") in PERIODS:
        return sub["tier_id"]
    cfg = (await db.lms_config.find_one({"key": "pricing"}, {"_id": 0})) or {}
    for t in cfg.get("tiers", []):
        if sub.get("plan_id") and sub["plan_id"] in (t.get("plan_id_live"), t.get("plan_id_sandbox"), t.get("plan_id")):
            return t.get("id", "")
    return ""


async def notify_new_subscription(db, sub: dict, site: str) -> bool:
    """Email admissions@ about a new pending subscription (always and only that inbox)."""
    cfg = (await db.lms_config.find_one({"key": "pricing"}, {"_id": 0})) or {}
    tier = await _tier_of(db, sub)
    t = next((x for x in cfg.get("tiers", []) if x.get("id") == tier), {})
    plan = {"monthly": "mensile", "annual": "annuale"}.get(tier, tier or sub.get("plan_id") or "sconosciuto")
    price = f"{t.get('price', '')}{t.get('period', '')}" or "—"
    subj, body = new_sub_html(sub, plan, price, cfg.get("environment", "sandbox"), site)
    sent = await asyncio.to_thread(safe_send, ADMIN_NOTIFY_TO, subj, body)
    await db.paywall_subscriptions.update_one({"subscription_id": sub["subscription_id"]}, {"$set": {"admin_notified": sent}})
    return sent


def build_paywall_activation_router(db, get_admin_user, site: str) -> APIRouter:
    router = APIRouter()

    async def tier_of(sub: dict) -> str:
        return await _tier_of(db, sub)

    @router.get("/admin/lms/subscriptions/pending-count")
    async def pending_count(_: dict = Depends(get_admin_user)):
        return {"pending": await db.paywall_subscriptions.count_documents({"status": "pending_activation", "hidden": {"$ne": True}})}

    @router.post("/admin/lms/subscriptions/{subscription_id}/hide")
    async def hide(subscription_id: str, _: dict = Depends(get_admin_user)):
        r = await db.paywall_subscriptions.update_one({"subscription_id": subscription_id}, {"$set": {"hidden": True, "updated_at": datetime.now(timezone.utc).isoformat()}})
        if not r.matched_count:
            raise HTTPException(404, "Abbonamento non trovato")
        return {"ok": True}

    async def get_sub(subscription_id: str) -> dict:
        sub = await db.paywall_subscriptions.find_one({"subscription_id": subscription_id}, {"_id": 0})
        if not sub:
            raise HTTPException(404, "Abbonamento non trovato")
        return sub

    async def exact_user(email: str) -> Optional[dict]:
        return await db.users.find_one({"$or": [{"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}}, {"username": email}]}, USER_FIELDS)

    @router.get("/admin/lms/subscriptions/{subscription_id}/matches")
    async def matches(subscription_id: str, _: dict = Depends(get_admin_user)):
        email = ((await get_sub(subscription_id)).get("email") or "").strip().lower()
        exact = await exact_user(email) if email else None
        similar = []
        async for u in db.users.find({"role": {"$ne": "admin"}}, USER_FIELDS):
            score = max(difflib.SequenceMatcher(None, email, (u.get(k) or "").lower()).ratio() for k in ("email", "username"))
            if u["id"] != (exact or {}).get("id") and score >= SIMILAR:
                similar.append({**u, "score": round(score, 2)})
        similar.sort(key=lambda u: -u["score"])
        return {"email": email, "exact": exact, "similar": similar[:5]}

    @router.post("/admin/lms/subscriptions/{subscription_id}/link")
    async def link(subscription_id: str, body: dict = Body(...), _: dict = Depends(get_admin_user)):
        sub = await get_sub(subscription_id)
        user = await db.users.find_one({"id": (body or {}).get("user_id")}, USER_FIELDS)
        if not user:
            raise HTTPException(404, "Account non trovato")
        email = (user.get("email") or user["username"]).strip().lower()
        upd = {"user_id": user["id"], "email": email, "linked_at": datetime.now(timezone.utc).isoformat(), "updated_at": datetime.now(timezone.utc).isoformat()}
        if (sub.get("email") or "") != email:
            upd["email_original"] = sub.get("email_original") or sub.get("email")
        await db.paywall_subscriptions.update_one({"subscription_id": subscription_id}, {"$set": upd})
        return {**sub, **upd, "username": user["username"]}

    @router.post("/admin/lms/subscriptions/{subscription_id}/activate")
    async def activate(subscription_id: str, body: Optional[dict] = Body(None), _: dict = Depends(get_admin_user)):
        body = body or {}
        sub = await get_sub(subscription_id)
        if sub.get("status") != "pending_activation":
            raise HTTPException(409, "Abbonamento già attivato")
        email = (sub.get("email") or "").strip().lower()
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            raise HTTPException(422, "Email del cliente mancante o non valida")
        tier = await tier_of(sub)
        if tier not in PERIODS:
            raise HTTPException(422, "Piano non riconosciuto (né mensile né annuale)")

        today = datetime.now(ZoneInfo("Europe/Rome")).date()
        if body.get("user_id"):
            user = await db.users.find_one({"id": body["user_id"]}, {"_id": 0})
            if not user:
                raise HTTPException(404, "Account scelto non trovato")
            email = (user.get("email") or user["username"]).strip().lower()
        elif sub.get("test"):  # test subs never touch the account that owns the test inbox
            user = await db.users.find_one({"username": email}, {"_id": 0})
        else:
            user = await exact_user(email)
            if not user and not body.get("create_new"):
                raise HTTPException(409, "Nessun account con questa email: scegli un account simile o conferma la creazione di uno nuovo")
        now = datetime.now(timezone.utc).isoformat()
        setup_link = None
        if user and user.get("role") in KEEP_ROLES:
            raise HTTPException(409, f"Esiste già un account {user.get('role')} con questa email: ha già libreria e Lab, gestiscilo dalla scheda utente")
        if user:
            cur = (user.get("access_expires_at") or "")[:10]
            base = max(today, datetime.fromisoformat(cur).date()) if user.get("role") in RESOURCE_ROLES and cur else today
            expires = (base + PERIODS[tier]).isoformat()
            await db.users.update_one({"id": user["id"]}, {"$set": {"role": "subscriber", "access_expires_at": expires, "updated_at": now}})
            user_id, username, action = user["id"], user["username"], "promosso"
        else:
            expires = (today + PERIODS[tier]).isoformat()
            user_id, username, action = str(uuid.uuid4()), email, "creato"
            await db.users.insert_one({"id": user_id, "username": email, "email": email, "hashed_password": get_password_hash(_password()),
                                       "full_name": sub.get("name", ""), "role": "subscriber", "access_expires_at": expires,
                                       "created_at": now, "source": "paypal"})
            from routers.account_security import issue_setup_link
            setup_link = await issue_setup_link(db, user_id, site)
        plan = "mensile" if tier == "monthly" else "annuale"
        subj, body = activation_html(sub.get("name", ""), username, setup_link, expires, plan, site)
        sent = await asyncio.to_thread(safe_send, email, subj, body)
        upd = {"status": "active", "user_id": user_id, "email": email, "activated_at": now, "access_expires_at": expires, "activation_email_sent": sent, "updated_at": now}
        if email != (sub.get("email") or ""):
            upd["email_original"] = sub.get("email")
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
        return {**sub, "admin_notified": await notify_new_subscription(db, sub, site)}

    return router
