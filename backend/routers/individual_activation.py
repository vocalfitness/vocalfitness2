"""CRM → individual client activation (setup link, editable copy, CRM log) + welcome mail for admin-created accounts."""
import asyncio
import html as _html
import logging
import re
import secrets
import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Body, Depends, HTTPException

from routers.account_security import existing_account_html, issue_setup_link, never_logged_in, setup_block_html
from routers.crm_common import log_activity, mark_action, safe_send
from routers.paywall_activation import ADMIN_NOTIFY_TO
from utils.access_rules import STAFF_ROLES
from utils.group_class_copy import render
from utils.individual_copy import DEFAULT_COPY, FORMULAS, it_date, merged_copy
from utils.security import get_password_hash

log = logging.getLogger(__name__)
EMAIL_RX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
COPY_KEY = "individual_copy"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def build_individual_activation_router(db, get_admin_user, site: str):
    router = APIRouter()

    async def copy() -> dict:
        return merged_copy(((await db.lms_config.find_one({"key": COPY_KEY}, {"_id": 0})) or {}).get("value"))

    async def send_welcome(key: str, email: str, name: str, user: dict, setup_link, lead_id: str, values: dict) -> bool:
        tpl = (await copy())[key]
        vals = {"nome": (name or "").split(" ")[0] or "ciao", "link_portale": f"{site}/lms", **values}
        access_html = setup_block_html(setup_link, note=key != "account") if setup_link else existing_account_html(user["username"])
        access_txt = ("Per entrare la prima volta premi «Imposta la tua password» (link personale, valido 7 giorni)." if setup_link
                      else f"Accedi con il tuo account di sempre ({user['username']}).")
        subj, body, _ = render(tpl, vals, {"accesso": access_html})
        text = render(tpl, {**vals, "accesso": access_txt})[2]
        ok = await asyncio.to_thread(safe_send, email, subj, body)
        if lead_id:
            await log_activity(db, lead_id, "email", f"Email inviata: {subj}", None, detail=text,
                               meta={"subject": subj, "template": f"individual_{key}", "ok": ok})
        return ok

    async def lead_for(email: str):
        b = await db.bookings.find_one({"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}}, {"_id": 0, "id": 1})
        return b["id"] if b else ""

    async def account_created(user: dict) -> bool:
        """Admin created an account from «Utenti»: personal setup link, never a password."""
        email = (user.get("email") or "").strip().lower()
        link = await issue_setup_link(db, user["id"], site)
        return await send_welcome("account", email, user.get("full_name", ""), user, link, await lead_for(email), {})

    router.account_created = account_created

    @router.post("/admin/users/{user_id}/send-setup-link")
    async def send_setup_link(user_id: str, body: dict = Body(None), _: dict = Depends(get_admin_user)):
        user = await db.users.find_one({"id": user_id}, {"_id": 0, "hashed_password": 0})
        if not user:
            raise HTTPException(404, "Utente non trovato")
        email = (user.get("email") or "").strip().lower()
        if not EMAIL_RX.match(email):
            email = ((body or {}).get("email") or "").strip().lower()
            if not EMAIL_RX.match(email):
                raise HTTPException(422, "Inserisci un'email valida per questo utente")
            rx = {"$regex": f"^{re.escape(email)}$", "$options": "i"}
            if await db.users.find_one({"id": {"$ne": user_id}, "$or": [{"email": rx}, {"username": rx}]}):
                raise HTTPException(409, "Questa email è già usata da un altro account")
            await db.users.update_one({"id": user_id}, {"$set": {"email": email, "updated_at": now_iso()}})
            user["email"] = email
        sent = await account_created(user)
        if not sent:
            raise HTTPException(502, "La mail non è partita: riprova tra poco")
        return {"ok": True, "email": email}

    @router.get("/admin/individual/copy")
    async def get_copy(_: dict = Depends(get_admin_user)):
        return await copy()

    @router.put("/admin/individual/copy")
    async def put_copy(body: dict = Body(...), _: dict = Depends(get_admin_user)):
        override = {}
        for k, v in DEFAULT_COPY.items():
            new = body.get(k) if isinstance(body.get(k), dict) else {}
            diff = {f: new[f] for f in ("subject", "body") if isinstance(new.get(f), str) and new[f].strip() and new[f] != v[f]}
            if diff:
                override[k] = diff
        await db.lms_config.update_one({"key": COPY_KEY}, {"$set": {"value": override}}, upsert=True)
        return await copy()

    @router.post("/admin/crm/leads/{lead_id}/activate-individual")
    async def activate(lead_id: str, body: dict = Body(...), admin: dict = Depends(get_admin_user)):
        formula = body.get("formula")
        if formula not in FORMULAS:
            raise HTTPException(422, "Scegli la formula: one-to-one online o ibrido")
        expires = (body.get("access_expires_at") or "")[:10]
        if not re.match(r"^\d{4}-\d{2}-\d{2}$", expires):
            raise HTTPException(422, "Scegli la data di scadenza dell'accesso")
        if expires < datetime.now(ZoneInfo("Europe/Rome")).date().isoformat():
            raise HTTPException(422, "La scadenza non può essere nel passato")
        lead = await db.bookings.find_one({"id": lead_id}, {"_id": 0})
        if not lead:
            raise HTTPException(404, "Lead non trovato")
        email = (lead.get("email") or "").strip().lower()
        if not EMAIL_RX.match(email):
            raise HTTPException(422, "Il lead non ha un'email valida: aggiungila prima di attivarlo")
        name = lead.get("name") or ""
        rx = {"$regex": f"^{re.escape(email)}$", "$options": "i"}
        found = await db.users.find({"$or": [{"email": rx}, {"username": rx}]}, {"_id": 0}).to_list(10)
        staff = next((u for u in found if u.get("role") in STAFF_ROLES | {"lead_manager"}), None)
        if staff:
            raise HTTPException(409, f"Esiste già un account {staff['role']} con questa email: gestiscilo dalla scheda utente")
        if len(found) > 1:
            raise HTTPException(409, "Più account usano questa email: sistemali dalla scheda utente prima di attivare")
        user = found[0] if found else None
        now, setup_link = now_iso(), None
        fields = {"role": "individual", "access_expires_at": expires, "individual_formula": formula, "updated_at": now, "updated_by": admin["username"]}
        if not user and lead.get("name"):
            twin = await db.users.find_one({"full_name": {"$regex": f"^{re.escape(lead['name'].strip())}$", "$options": "i"},
                                            "role": {"$nin": list(STAFF_ROLES | {"lead_manager"})}}, {"_id": 0, "username": 1, "email": 1})
            if twin:
                raise HTTPException(409, f"Esiste già l'account «{twin['username']}» con lo stesso nome ma senza questa email: "
                                         f"aggiungi {email} nella sua scheda in «Utenti», poi riprova")
        if user:
            await db.users.update_one({"id": user["id"]}, {"$set": fields})
            action = "promosso"
            if await never_logged_in(db, user):
                setup_link = await issue_setup_link(db, user["id"], site)
                action = "promosso (mai usato: link per impostare la password)"
        else:
            user = {"id": str(uuid.uuid4()), "username": email, "email": email, "full_name": name, "phone": lead.get("phone", ""),
                    "hashed_password": get_password_hash(secrets.token_urlsafe(24)), "created_at": now, "created_by": admin["username"],
                    "source": "crm", **fields}
            await db.users.insert_one(dict(user))
            setup_link = await issue_setup_link(db, user["id"], site)
            action = "creato"
        label = FORMULAS[formula]
        sent = await send_welcome(formula, email, name, user, setup_link, lead_id, {"formula": label, "scadenza": it_date(expires)})
        await db.bookings.update_one({"id": lead_id}, {"$set": {"status": "won", "user_id": user["id"], "individual_formula": formula, "updated_at": now}})
        await mark_action(db, lead_id, "individual_activated", admin, label=f"Cliente individual ({label})")
        await log_activity(db, lead_id, "individual_activated", f"Attivato come cliente individual · {label}", admin,
                           detail=f"Account {action} ({user['username']}) · accesso fino al {it_date(expires)}",
                           meta={"user_id": user["id"], "formula": formula, "access_expires_at": expires, "account": action})
        await asyncio.to_thread(safe_send, ADMIN_NOTIFY_TO, f"Nuovo cliente individual ({label}) — {email}",
                                f"<p><b>{_html.escape(name or '—')}</b> · {_html.escape(email)}<br>Formula: <b>{label}</b> · "
                                f"Accesso fino al {it_date(expires)} · Account {action}<br>Mail di benvenuto: {'inviata' if sent else 'NON inviata'}</p>"
                                f"<p><a href=\"{site}/admin\">Apri l'admin</a></p>")
        return {"ok": True, "account": action, "username": user["username"], "user_id": user["id"], "email_sent": sent,
                "formula": formula, "access_expires_at": expires}

    return router
