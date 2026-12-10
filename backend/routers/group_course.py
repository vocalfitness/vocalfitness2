"""Group course one-time checkout (PayPal Orders v2): server-priced order, verified capture, auto group access."""
import asyncio
import html as _html
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, Body, HTTPException

from routers.crm_common import safe_send
from routers.paywall_activation import ADMIN_NOTIFY_TO, USER_FIELDS, _p, _password
from routers.account_security import issue_setup_link
from utils.access_rules import STAFF_ROLES, access_expired
from utils.security import get_password_hash

PRICE, CURRENCY = "189.00", "EUR"
PRODUCT = "Speak Right 101 · Corso di gruppo"
API = {"sandbox": "https://api-m.sandbox.paypal.com", "live": "https://api-m.paypal.com"}
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
log = logging.getLogger(__name__)


def _btn(href: str, label: str) -> str:
    return f'<p style="margin:22px 0"><a href="{href}" style="background:#2563eb;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700">{label}</a></p>'


OUTCOME_TXT = {
    "created": "Account <b>nuovo</b> creato come <b>group</b> (senza scadenza) · inviato al cliente il link «Imposta la tua password» (7 giorni).",
    "promoted": "Account esistente promosso a <b>group</b> (senza scadenza) · password invariata.",
    "already_active": "<b>Account già group/individual attivo: accesso NON modificato.</b> Verifica tu se serve un'azione (es. calendario, rimborso).",
    "staff": "<b>Email di un account staff: accesso NON modificato.</b>",
    "pending_review": "<b>Pagamento PayPal in stato PENDING: accesso NON attivato.</b> Verifica su PayPal e attiva a mano.",
}


def admin_email(order: dict, outcome: str, env: str, site: str) -> tuple:
    e = lambda v: _html.escape(str(v or "—"))
    cr = order.get("class_result") or {}
    klass = {"enrolled": cr.get("class"), "duplicate": f"⚠ già iscritto alla {cr.get('class')}: NON duplicato"}.get(
        cr.get("status"), "⚠ iscrizione alla classe NON riuscita: riapri la pagina di pagamento o usa «Aggiungi iscritto»" if order.get("outcome") in ("created", "promoted", "already_active") else "—")
    rows = [("Cliente", e(order.get("name"))), ("Email", e(order.get("email"))), ("Classe", e(klass)), ("Importo", f"€{PRICE}"), ("Ordine PayPal", f"<code>{e(order.get('order_id'))}</code>"),
            ("Capture PayPal", f"<code>{e(order.get('capture_id'))}</code>"), ("Ruolo precedente", e(order.get("previous_role") or "nessun account")), ("Ambiente", e(env.upper()))]
    table = "".join(f'<tr><td style="padding:6px 14px 6px 0;color:#64748b">{k}</td><td style="padding:6px 0"><b>{v}</b></td></tr>' for k, v in rows)
    body = _p(f"Nuova iscrizione al {PRODUCT}.") + f'<table style="border-collapse:collapse;margin:0 0 18px">{table}</table>' + _p(OUTCOME_TXT[outcome])
    if order.get("previous_role") == "subscriber":
        body += _p("Il cliente aveva un abbonamento: valuta se sospenderlo su PayPal, ora ha accesso group.")
    body += _btn(f"{site}/admin", "Apri l'admin")
    tag = " [SANDBOX]" if env == "sandbox" else ""
    flag = " ⚠ verifica" if outcome in ("already_active", "staff", "pending_review") else ""
    return f"Corso di gruppo €189 — {order.get('email')}{flag}{tag}", body


async def fulfil_user(db, email: str, name: str, now: str, site: str) -> tuple:
    """Creates or promotes the customer's account to group access. Returns (outcome, user, setup_link for new accounts)."""
    user = await db.users.find_one({"$or": [{"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}}, {"username": email}]}, USER_FIELDS)
    role = (user or {}).get("role")
    if user and role in STAFF_ROLES | {"lead_manager"}:
        return "staff", user, None
    if user and role in ("group", "individual") and not access_expired(user):
        return "already_active", user, None
    if user:
        await db.users.update_one({"id": user["id"]}, {"$set": {"role": "group", "access_expires_at": "", "is_active": True, "group_course_paid_at": now, "updated_at": now}})
        return "promoted", user, None
    password = _password()
    user = {"id": str(uuid.uuid4()), "username": email, "email": email, "full_name": name, "hashed_password": get_password_hash(password),
            "role": "group", "access_expires_at": "", "is_active": True, "created_at": now, "source": "group_course", "group_course_paid_at": now}
    await db.users.insert_one({**user})
    return "created", user, await issue_setup_link(db, user["id"], site)


def build_group_course_router(db, site: str, enroll=None) -> APIRouter:
    router = APIRouter(prefix="/group-course")

    async def paypal_cfg() -> dict:
        cfg = (await db.lms_config.find_one({"key": "pricing"}, {"_id": 0})) or {}
        env = cfg.get("environment") if cfg.get("environment") in API else "sandbox"
        return {"env": env, "client_id": cfg.get(f"client_id_{env}") or ""}

    async def token(env: str, client_id: str) -> str:
        secret = os.environ.get(f"PAYPAL_SECRET_{env.upper()}")
        if not secret or not client_id:
            raise HTTPException(503, "Pagamento non ancora configurato")
        async with httpx.AsyncClient(timeout=20) as c:
            r = await c.post(f"{API[env]}/v1/oauth2/token", auth=(client_id, secret), data={"grant_type": "client_credentials"})
        if r.status_code != 200:
            log.error("PayPal oauth failed %s %s", r.status_code, r.text[:300])
            raise HTTPException(502, "PayPal non raggiungibile, riprova tra poco")
        return r.json()["access_token"]

    async def paypal(method: str, path: str, env: str, tok: str, **kw) -> httpx.Response:
        async with httpx.AsyncClient(timeout=30) as c:
            return await c.request(method, f"{API[env]}{path}", headers={"Authorization": f"Bearer {tok}", "Content-Type": "application/json", **kw.pop("headers", {})}, **kw)

    @router.get("/config")
    async def config():
        cfg = await paypal_cfg()
        return {"client_id": cfg["client_id"], "environment": cfg["env"], "price": PRICE, "currency": CURRENCY}

    @router.post("/order")
    async def create_order(body: dict = Body(...)):
        name = (body.get("name") or "").strip()[:120]
        email = (body.get("email") or "").strip().lower()
        if len(name) < 2 or not EMAIL_RE.match(email):
            raise HTTPException(422, "Nome o email non validi")
        cfg = await paypal_cfg()
        tok = await token(cfg["env"], cfg["client_id"])
        ref = str(uuid.uuid4())
        payload = {"intent": "CAPTURE", "purchase_units": [{"reference_id": "group-course", "custom_id": ref, "description": PRODUCT,
                   "amount": {"currency_code": CURRENCY, "value": PRICE}}],
                   "application_context": {"brand_name": "Vocal Fitness", "shipping_preference": "NO_SHIPPING", "user_action": "PAY_NOW"}}
        r = await paypal("POST", "/v2/checkout/orders", cfg["env"], tok, json=payload, headers={"PayPal-Request-Id": ref})
        if r.status_code not in (200, 201):
            log.error("PayPal create order failed %s %s", r.status_code, r.text[:300])
            raise HTTPException(502, "Impossibile avviare il pagamento, riprova")
        order_id = r.json()["id"]
        now = datetime.now(timezone.utc).isoformat()
        await db.group_course_orders.insert_one({"id": ref, "order_id": order_id, "name": name, "email": email, "env": cfg["env"],
                                                 "amount": PRICE, "currency": CURRENCY, "status": "created", "created_at": now, "updated_at": now})
        await db.leads.update_one({"source": "group_course", "email": email},
                                  {"$set": {"name": name, "group_course_order": order_id, "group_course_status": "checkout_started", "updated_at": now},
                                   "$setOnInsert": {"id": str(uuid.uuid4()), "created_at": now, "session_id": f"group_course_{ref}"}}, upsert=True)
        return {"id": order_id}

    def verified_capture(data: dict) -> Optional[dict]:
        for pu in data.get("purchase_units") or []:
            for cap in (pu.get("payments") or {}).get("captures") or []:
                amt = cap.get("amount") or {}
                if amt.get("value") == PRICE and amt.get("currency_code") == CURRENCY:
                    return cap
        return None

    @router.post("/order/{order_id}/capture")
    async def capture(order_id: str):
        order = await db.group_course_orders.find_one({"order_id": order_id}, {"_id": 0})
        if not order:
            raise HTTPException(404, "Ordine non trovato")
        if order["status"] == "completed" and order.get("outcome") in ("created", "promoted", "already_active") and not order.get("class_result"):
            user = await db.users.find_one({"id": order.get("user_id")}, USER_FIELDS)
            if user:
                res = await enroll(user, order.get("name", ""), order["email"], "paypal", order_id, None)
                await db.group_course_orders.update_one({"order_id": order_id}, {"$set": {"class_result": res}})
                order["class_result"] = res
        if order["status"] in ("completed", "pending_review"):
            return {"status": order["outcome"], "email": order["email"], "new_account": order["outcome"] == "created", "class": (order.get("class_result") or {}).get("class")}
        claimed = await db.group_course_orders.find_one_and_update({"order_id": order_id, "status": "created"}, {"$set": {"status": "capturing"}})
        if not claimed:
            raise HTTPException(409, "Pagamento già in elaborazione, attendi qualche secondo")
        env = order["env"]
        cfg = await paypal_cfg()
        try:
            tok = await token(env, cfg["client_id"] if cfg["env"] == env else "")
            r = await paypal("POST", f"/v2/checkout/orders/{order_id}/capture", env, tok, headers={"PayPal-Request-Id": f"capture-{order_id}"})
            data = r.json() if r.content else {}
            if r.status_code not in (200, 201):
                g = await paypal("GET", f"/v2/checkout/orders/{order_id}", env, tok)
                data = g.json() if g.status_code == 200 else {}
        except HTTPException:
            await db.group_course_orders.update_one({"order_id": order_id}, {"$set": {"status": "created"}})
            raise
        cap = verified_capture(data) if data.get("status") == "COMPLETED" else None
        now = datetime.now(timezone.utc).isoformat()
        if not cap or cap.get("status") not in ("COMPLETED", "PENDING"):
            log.error("group course capture not completed order=%s status=%s", order_id, data.get("status"))
            await db.group_course_orders.update_one({"order_id": order_id}, {"$set": {"status": "created", "last_error": str(data.get("status") or r.status_code), "updated_at": now}})
            raise HTTPException(402, "Non riusciamo a confermare il pagamento. Riprova; se ti risulta un addebito scrivici su WhatsApp e verifichiamo subito.")
        order.update({"capture_id": cap.get("id"), "payer_email": (data.get("payer") or {}).get("email_address", "")})
        if cap["status"] == "PENDING":
            outcome, user, setup_link = "pending_review", None, None
        else:
            outcome, user, setup_link = await fulfil_user(db, order["email"], order.get("name", ""), now, site)
        order["previous_role"] = (user or {}).get("role") if outcome != "created" else ""
        order["outcome"] = outcome
        status = "pending_review" if outcome == "pending_review" else "completed"
        await db.group_course_orders.update_one({"order_id": order_id}, {"$set": {"status": status, "outcome": outcome, "capture_id": order["capture_id"], "payer_email": order["payer_email"],
                                                                                  "user_id": (user or {}).get("id"), "previous_role": order["previous_role"], "completed_at": now, "updated_at": now}})
        await db.leads.update_many({"source": "group_course", "email": order["email"]}, {"$set": {"group_course_status": outcome, "updated_at": now}})
        if outcome in ("created", "promoted", "already_active"):
            try:
                res = await enroll(user, order.get("name", ""), order["email"], "paypal", order_id, setup_link, notify_admin=False)
            except Exception:  # noqa: BLE001
                log.exception("group class enroll failed order=%s", order_id)
                res = {"status": "enroll_failed"}
            order["class_result"] = res if res["status"] != "enroll_failed" else None
            await db.group_course_orders.update_one({"order_id": order_id}, {"$set": {"class_result": order["class_result"], "customer_email_sent": res["status"] == "enrolled"}})
        subj, html = admin_email(order, outcome, env, site)
        await db.group_course_orders.update_one({"order_id": order_id}, {"$set": {"admin_notified": await asyncio.to_thread(safe_send, ADMIN_NOTIFY_TO, subj, html)}})
        log.info("group course order=%s email=%s outcome=%s", order_id, order["email"], outcome)
        return {"status": outcome, "email": order["email"], "new_account": outcome == "created", "class": (order.get("class_result") or {}).get("class")}

    return router
