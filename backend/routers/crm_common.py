"""Shared CRM helpers: pipeline stages, activity log, SMTP sender, role dependency."""

from __future__ import annotations

import logging
import os
import smtplib
import uuid
from datetime import datetime, timezone
from email import encoders
from email.mime.base import MIMEBase
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Callable, Optional

from fastapi import Depends, HTTPException

logger = logging.getLogger(__name__)

STAGES = ["new", "contacted", "call_scheduled", "offer_sent", "negotiation", "won", "lost"]
STAGE_LABELS = {
    "new": "Nuovo", "contacted": "Contattato", "call_scheduled": "Call fissata",
    "offer_sent": "Offerta inviata", "negotiation": "Trattativa", "won": "Vinto", "lost": "Perso",
}
LEGACY_STAGE = {"pending": "new", "qualified": "call_scheduled", "closed": "lost"}
CRM_ROLES = {"admin", "lead_manager", "collaborator"}
PROSPECT_TYPES = ["privato", "gruppo", "asincrono", "corporate"]
FRONTEND_PATH_CRM = "/crm"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def norm_stage(status: Optional[str]) -> str:
    s = LEGACY_STAGE.get(status or "new", status or "new")
    return s if s in STAGES else "new"


def build_crm_user_dep(get_current_user: Callable) -> Callable:
    async def get_crm_user(user: dict = Depends(get_current_user)) -> dict:
        if user.get("role") not in CRM_ROLES:
            raise HTTPException(status_code=403, detail="Accesso riservato al team CRM")
        return user
    return get_crm_user


def lead_scope(user: dict) -> dict:
    """Lead managers see their own leads + unassigned ones; admins see all."""
    if user.get("role") == "admin":
        return {}
    if user.get("role") == "collaborator":
        return {"owner_id": user["id"]}
    return {"$or": [{"owner_id": user["id"]}, {"owner_id": {"$in": [None, ""]}}, {"owner_id": {"$exists": False}}]}


async def get_scoped_lead(db, lead_id: str, user: dict) -> dict:
    lead = await db.bookings.find_one({"$and": [{"id": lead_id}, lead_scope(user)]}, {"_id": 0})
    if not lead:
        raise HTTPException(status_code=404, detail="Lead non trovato")
    return lead


def actor(user: Optional[dict]) -> dict:
    if not user:
        return {"by_id": "", "by_name": "Sistema"}
    return {"by_id": user.get("id", ""), "by_name": user.get("full_name") or user.get("username", "")}


async def log_activity(db, lead_id: str, type_: str, title: str, user: Optional[dict] = None,
                       detail: str = "", meta: Optional[dict] = None) -> dict:
    doc = {
        "id": str(uuid.uuid4()), "lead_id": lead_id, "type": type_, "title": title,
        "detail": detail, "meta": meta or {}, "at": now_iso(), **actor(user),
    }
    await db.lead_activities.insert_one(doc)
    doc.pop("_id", None)
    await db.bookings.update_one({"id": lead_id}, {"$set": {"last_activity_at": doc["at"]}})
    return doc


async def mark_action(db, lead_id: str, key: str, user: Optional[dict] = None, label: str = "") -> None:
    a = actor(user)
    entry = {"at": now_iso(), "by": a["by_name"], **({"label": label} if label else {})}
    await db.bookings.update_one({"id": lead_id}, {"$set": {f"actions_done.{key}": entry}})


def wrap_email_html(body_html: str) -> str:
    return f"""
    <html><body style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;background:#f8fafc;padding:20px;">
      <div style="max-width:560px;margin:0 auto;background:white;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
        <div style="background:#0f172a;padding:22px;text-align:center;">
          <h1 style="color:#f59e0b;margin:0;font-size:22px;font-weight:900;">VocalFitness</h1>
        </div>
        <div style="padding:28px;color:#334155;font-size:15px;line-height:1.65;">{body_html}</div>
      </div>
    </body></html>
    """


def send_html_email(to: str, subject: str, body_html: str, attachments: Optional[list] = None) -> None:
    """Send through the existing Zoho SMTP account. Raises on failure. attachments: [(filename, bytes, 'type/subtype')]."""
    smtp_user = os.environ.get("SMTP_USER")
    smtp_password = os.environ.get("SMTP_PASSWORD")
    if not smtp_password or not to:
        raise RuntimeError("SMTP non configurato o destinatario mancante")
    msg = MIMEMultipart("mixed" if attachments else "alternative")
    msg["Subject"] = subject
    msg["From"] = smtp_user
    msg["To"] = to
    msg.attach(MIMEText(wrap_email_html(body_html), "html"))
    for name, data, mime in attachments or []:
        part = MIMEBase(*mime.split("/", 1))
        part.set_payload(data)
        encoders.encode_base64(part)
        part.add_header("Content-Disposition", "attachment", filename=name)
        msg.attach(part)
    with smtplib.SMTP(os.environ.get("SMTP_SERVER", "smtp.zoho.eu"), int(os.environ.get("SMTP_PORT", 587))) as srv:
        srv.starttls()
        srv.login(smtp_user, smtp_password)
        srv.send_message(msg)


def safe_send(to: str, subject: str, body_html: str, attachments: Optional[list] = None) -> bool:
    try:
        send_html_email(to, subject, body_html, attachments)
        return True
    except Exception as e:  # notification emails must never break the request
        logger.warning(f"CRM email to {to} failed: {e}")
        return False
