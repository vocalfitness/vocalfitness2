"""Daily CRM digest — triggered by the platform cron (.emergent/crons.yml)."""

from __future__ import annotations

import asyncio
import hmac
import logging
import os
from datetime import datetime, timedelta, timezone
from html import escape

from fastapi import APIRouter, BackgroundTasks, HTTPException, Request

from routers.crm_common import FRONTEND_PATH_CRM, now_iso, safe_send

logger = logging.getLogger(__name__)


def _dt(v):
    if isinstance(v, datetime):
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _li(rows):
    return "".join(f"<li style='margin-bottom:6px'>{r}</li>" for r in rows) or "<li>—</li>"


async def build_digest_for(db, user: dict, frontend_url: str) -> str | None:
    now = datetime.now(timezone.utc)
    end_today = now.replace(hour=23, minute=59, second=59).isoformat()
    since = (now - timedelta(hours=24)).isoformat()
    tq = {"done": False, "due_at": {"$ne": "", "$lte": end_today}}
    tq["assignee_id"] = {"$in": [user["id"], "", None]} if user.get("role") == "admin" else user["id"]
    tasks = await db.lead_tasks.find(tq, {"_id": 0}).sort("due_at", 1).to_list(200)
    lq = {} if user.get("role") == "admin" else {"owner_id": user["id"]}
    recent_leads = [l for l in await db.bookings.find(lq, {"_id": 0, "name": 1, "email": 1, "source": 1, "created_at": 1})
                    .sort("created_at", -1).limit(100).to_list(100) if (_dt(l.get("created_at")) or now) >= now - timedelta(hours=24)]
    eq = {"type": {"$in": ["offer_viewed", "offer_accepted", "offer_declined"]}, "at": {"$gte": since}}
    if user.get("role") != "admin":
        eq["lead_id"] = {"$in": [l["id"] for l in await db.bookings.find({"owner_id": user["id"]}, {"_id": 0, "id": 1}).to_list(2000)]}
    events = await db.lead_activities.find(eq, {"_id": 0}).to_list(100)
    if not (tasks or recent_leads or events):
        return None
    now_s = now.isoformat()
    late = '<b style="color:#dc2626">IN RITARDO</b> · '
    task_rows = [f"{late if t['due_at'] < now_s else ''}<b>{escape(t['title'])}</b> — {escape(t.get('lead_name', ''))} "
                 f"<span style='color:#64748b'>({t['due_at'][:16].replace('T', ' ')})</span>" for t in tasks]
    lead_rows = [f"<b>{escape(l.get('name') or l.get('email', ''))}</b> <span style='color:#64748b'>· {escape(l.get('source') or 'modulo')}</span>" for l in recent_leads]
    event_rows = [escape(e["title"]) for e in events]
    link = f"{frontend_url.rstrip('/')}{FRONTEND_PATH_CRM if user.get('role') != 'admin' else '/admin?tab=leads'}"
    return (
        f"<p>Buongiorno {escape(user.get('full_name') or user.get('username', ''))},</p>"
        f"<p>ecco il riepilogo CRM di oggi.</p>"
        f"<h3 style='margin:18px 0 6px'>Da fare oggi / in ritardo ({len(tasks)})</h3><ul>{_li(task_rows)}</ul>"
        f"<h3 style='margin:18px 0 6px'>Nuovi lead nelle ultime 24h ({len(recent_leads)})</h3><ul>{_li(lead_rows)}</ul>"
        f"<h3 style='margin:18px 0 6px'>Offerte: aperture e risposte ({len(events)})</h3><ul>{_li(event_rows)}</ul>"
        f'<p><a href="{link}" style="display:inline-block;background:#f59e0b;color:#0f172a;padding:10px 20px;border-radius:999px;font-weight:700;text-decoration:none;">Apri il CRM</a></p>'
    )


async def run_digest(db, frontend_url: str) -> int:
    sent = 0
    team = await db.users.find({"role": {"$in": ["admin", "lead_manager", "collaborator"]}, "email": {"$nin": ["", None]}}, {"_id": 0}).to_list(50)
    for u in team:
        html = await build_digest_for(db, u, frontend_url)
        if html and await asyncio.to_thread(safe_send, u["email"], "VocalFitness CRM — riepilogo di oggi", html):
            sent += 1
    return sent


def build_crm_digest_router(db, frontend_url: str) -> APIRouter:
    router = APIRouter()

    @router.post("/cron/crm-digest", status_code=202)
    async def crm_digest(request: Request, background: BackgroundTasks):
        # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
        secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
        auth = request.headers.get("authorization", "")
        token = auth[7:] if auth.lower().startswith("bearer ") else ""
        if not secret or not token or not hmac.compare_digest(token, secret):
            raise HTTPException(status_code=401, detail="Unauthorized")
        try:
            envelope = await request.json()
        except Exception:
            envelope = {}
        if not isinstance(envelope, dict):
            raise HTTPException(status_code=400, detail="Invalid body")
        run_id = request.headers.get("x-webhook-id") or envelope.get("run_id") or now_iso()[:10]
        res = await db.cron_runs.update_one({"id": f"crm-digest:{run_id}"}, {"$setOnInsert": {"at": now_iso()}}, upsert=True)
        if res.upserted_id is None:
            return {"accepted": True, "duplicate": True}

        async def job():
            try:
                n = await run_digest(db, frontend_url)
                logger.info(f"CRM digest sent to {n} team members")
            except Exception as e:
                logger.error(f"CRM digest failed: {e}")

        background.add_task(job)
        return {"accepted": True}

    return router
