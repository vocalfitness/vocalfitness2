"""
Admin Leads / CRM — REST API router.

Exposes the small CRM API surface used by the admin lead inbox:

* ``GET    /admin/leads``                — list bookings with filters
* ``PATCH  /admin/leads/{lead_id}``      — update ``status`` / ``internal_notes``
* ``POST   /admin/leads/{lead_id}/email`` — send a templated (or free-form)
  rich-text email through Zoho SMTP with variable substitution and log
  the touch on the lead document.

Templates are inlined here (EN + IT) so the admin can pick a template key
(``welcome`` | ``followup`` | ``proposal``) *or* pass a fully custom
``subject`` / ``body`` override. Variable placeholders are the double-brace
mustache form ``{{name}}`` — kept intentionally simple; no template engine.
"""

from __future__ import annotations

import html as _html
import logging
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from routers.crm_common import (
    PROSPECT_TYPES, STAGE_LABELS, STAGES, get_scoped_lead, lead_scope, log_activity, mark_action,
    norm_stage, now_iso, send_html_email,
)

logger = logging.getLogger(__name__)


# --------------------------------------------------------------------------- #
# Email templates (EN + IT)
# --------------------------------------------------------------------------- #
_TEMPLATES: Dict[str, Dict[str, Dict[str, str]]] = {
    "welcome": {
        "en": {
            "subject": "Welcome to VocalFitness — your diagnostic assessment",
            "body": (
                "<p>Hi {{name}},</p>"
                "<p>Thank you for completing your VocalFitness onboarding. Based on your profile "
                "(<strong>{{englishLevel}} · {{role}}</strong>), we are preparing a tailored diagnostic session.</p>"
                "<p>You will hear from us within 48 hours with the proposed schedule and a brief preparation note.</p>"
                "<p>In the meantime, feel free to reply to this email with any context you'd like us to know.</p>"
                "<p>— VocalFitness Team</p>"
            ),
        },
        "it": {
            "subject": "Benvenuto in VocalFitness — la tua valutazione diagnostica",
            "body": (
                "<p>Ciao {{name}},</p>"
                "<p>Grazie per aver completato l'onboarding di VocalFitness. In base al tuo profilo "
                "(<strong>{{englishLevel}} · {{role}}</strong>), stiamo preparando una sessione diagnostica su misura.</p>"
                "<p>Ti contatteremo entro 48 ore con la pianificazione proposta e una breve nota di preparazione.</p>"
                "<p>Nel frattempo, sentiti libero di rispondere a questa email con eventuali contesti utili.</p>"
                "<p>— Il Team VocalFitness</p>"
            ),
        },
    },
    "followup": {
        "en": {
            "subject": "Follow-up: VocalFitness diagnostic — next steps",
            "body": (
                "<p>Hi {{name}},</p>"
                "<p>Following up on your VocalFitness onboarding submission. Given your <strong>{{englishLevel}}</strong> "
                "level and your role as <strong>{{role}}</strong> in the <strong>{{sector}}</strong> sector, "
                "we have outlined a recommended path that integrates with your current schedule.</p>"
                "<p>Would you have 20 minutes this week for a brief diagnostic call? Reply with two preferred slots and we'll lock one in.</p>"
                "<p>— VocalFitness Team</p>"
            ),
        },
        "it": {
            "subject": "Follow-up: diagnostica VocalFitness — prossimi passi",
            "body": (
                "<p>Ciao {{name}},</p>"
                "<p>Ti scrivo come follow-up della tua compilazione di onboarding VocalFitness. Considerando il tuo livello "
                "<strong>{{englishLevel}}</strong> e il ruolo di <strong>{{role}}</strong> nel settore <strong>{{sector}}</strong>, "
                "abbiamo delineato un percorso consigliato che si integra con il tuo calendario attuale.</p>"
                "<p>Avresti 20 minuti questa settimana per una breve call diagnostica? Rispondi con due slot preferiti e ne fissiamo uno.</p>"
                "<p>— Il Team VocalFitness</p>"
            ),
        },
    },
    "proposal": {
        "en": {
            "subject": "Custom proposal — VocalFitness for {{role}}",
            "body": (
                "<p>Hi {{name}},</p>"
                "<p>As discussed, please find below an outline of a tailored VocalFitness programme calibrated to "
                "<strong>{{englishLevel}}</strong> level and <strong>{{role}}</strong> use cases:</p>"
                "<ul>"
                "<li>Diagnostic assessment (90 min, complimentary)</li>"
                "<li>Articulatory & prosody focus modules — 6 sessions</li>"
                "<li>Application sessions in {{sector}} contexts — 4 sessions</li>"
                "</ul>"
                "<p>I can send the full proposal PDF on request, or set a 20-minute call to walk you through it.</p>"
                "<p>— VocalFitness Team</p>"
            ),
        },
        "it": {
            "subject": "Proposta su misura — VocalFitness per {{role}}",
            "body": (
                "<p>Ciao {{name}},</p>"
                "<p>Come discusso, trovi qui sotto la traccia di un programma VocalFitness su misura calibrato sul livello "
                "<strong>{{englishLevel}}</strong> e sui casi d'uso del ruolo <strong>{{role}}</strong>:</p>"
                "<ul>"
                "<li>Sessione diagnostica (90 min, gratuita)</li>"
                "<li>Moduli focus articolazione e prosodia — 6 sessioni</li>"
                "<li>Sessioni di applicazione in contesti {{sector}} — 4 sessioni</li>"
                "</ul>"
                "<p>Posso inviare il PDF completo della proposta su richiesta, oppure fissare una call di 20 minuti per illustrartela.</p>"
                "<p>— Il Team VocalFitness</p>"
            ),
        },
    },
}


def _render(template: str, variables: Dict[str, str], html: bool = True) -> str:
    """Very small mustache-style replacement — good enough for our fixed keys."""
    out = template
    for k, v in variables.items():
        val = _html.escape(str(v)) if html else " ".join(str(v).split())  # lead data is user-submitted
        out = out.replace("{{" + k + "}}", val)
    return out


# --------------------------------------------------------------------------- #
# Router factory
# --------------------------------------------------------------------------- #
TEMPLATE_LABELS = {"welcome": "Benvenuto onboarding", "followup": "Follow-up dopo 48h", "proposal": "Richiesta proposta su misura"}
ACTIVITY_KINDS = {"note": "Nota", "call": "Telefonata", "meeting": "Incontro / call video", "whatsapp": "WhatsApp", "email_manual": "Email manuale"}


class EmailTemplateIn(BaseModel):
    name: str
    subject: str
    body: str


class ActivityCreate(BaseModel):
    type: str = "note"
    title: str = ""
    detail: str = ""


def _legacy_actions(lead: dict) -> dict:
    done = dict(lead.get("actions_done") or {})
    for t in lead.get("touches") or []:
        key = f"email_{t.get('template')}" if t.get("template") else None
        if key and key not in done:
            done[key] = {"at": t.get("at"), "by": t.get("by", "")}
    return done


def build_admin_leads_router(db, get_crm_user: Callable) -> APIRouter:
    """Lead CRM API. ``get_crm_user`` allows admin + lead_manager (scoped)."""
    router = APIRouter()

    async def _attach_tasks(items: list) -> None:
        ids = [l["id"] for l in items]
        tasks = await db.lead_tasks.find({"lead_id": {"$in": ids}, "done": False}, {"_id": 0}).sort("due_at", 1).to_list(5000)
        by_lead: Dict[str, list] = {}
        for t in tasks:
            by_lead.setdefault(t["lead_id"], []).append(t)
        now = now_iso()
        for l in items:
            open_t = by_lead.get(l["id"], [])
            l["status"] = norm_stage(l.get("status"))
            l["actions_done"] = _legacy_actions(l)
            l["open_tasks"] = len(open_t)
            l["next_task"] = open_t[0] if open_t else None
            l["overdue"] = bool(open_t and open_t[0].get("due_at") and open_t[0]["due_at"] < now)

    @router.get("/admin/leads")
    async def get_admin_leads(
        user: dict = Depends(get_crm_user),
        source: Optional[str] = None,
        englishLevel: Optional[str] = None,
        role: Optional[str] = None,
        sector: Optional[str] = None,
        nativeLanguage: Optional[str] = None,
        status: Optional[str] = None,
        search: Optional[str] = None,
        owner: Optional[str] = None,
        prospect_type: Optional[str] = None,
        limit: int = 300,
    ):
        query: Dict[str, Any] = {}
        for k, v in {"source": source, "englishLevel": englishLevel, "role": role, "sector": sector,
                     "nativeLanguage": nativeLanguage, "prospect_type": prospect_type}.items():
            if v:
                query[k] = v
        if status:
            query["status"] = {"$in": [status] + [k for k, v in {"pending": "new", "qualified": "call_scheduled", "closed": "lost"}.items() if v == status]}
        if owner == "me":
            query["owner_id"] = user["id"]
        elif owner == "none":
            query["owner_id"] = {"$in": [None, ""]}
        elif owner:
            query["owner_id"] = owner
        and_clauses = [query, lead_scope(user)]
        if search:
            rx = {"$regex": re.escape(search), "$options": "i"}
            and_clauses.append({"$or": [{"name": rx}, {"email": rx}, {"phone": rx}, {"motivation": rx}, {"company": rx}]})
        cursor = db.bookings.find({"$and": and_clauses}, {"_id": 0}).sort("created_at", -1).limit(min(limit, 1000))
        items = await cursor.to_list(length=None)
        await _attach_tasks(items)
        return {"items": items, "count": len(items)}

    @router.get("/admin/leads/{lead_id}")
    async def get_admin_lead(lead_id: str, user: dict = Depends(get_crm_user)):
        lead = await get_scoped_lead(db, lead_id, user)
        await _attach_tasks([lead])
        return lead

    @router.patch("/admin/leads/{lead_id}")
    async def update_admin_lead(lead_id: str, payload: dict, user: dict = Depends(get_crm_user)):
        lead = await get_scoped_lead(db, lead_id, user)
        allowed = {k: v for k, v in payload.items()
                   if k in {"status", "internal_notes", "owner_id", "prospect_type", "estimated_value", "lost_reason", "company"}}
        if not allowed:
            raise HTTPException(status_code=400, detail="No valid fields to update")
        if "status" in allowed and allowed["status"] not in STAGES:
            raise HTTPException(status_code=400, detail="Fase non valida")
        if allowed.get("prospect_type") and allowed["prospect_type"] not in PROSPECT_TYPES:
            raise HTTPException(status_code=400, detail="Tipo prospect non valido")
        if "owner_id" in allowed:
            if user.get("role") != "admin" and allowed["owner_id"] not in ("", user["id"]):
                raise HTTPException(status_code=403, detail="Puoi assegnare i lead solo a te stesso")
            owner = await db.users.find_one({"id": allowed["owner_id"]}, {"_id": 0, "full_name": 1, "username": 1}) if allowed["owner_id"] else None
            allowed["owner_name"] = (owner.get("full_name") or owner.get("username")) if owner else ""
        await db.bookings.update_one({"id": lead_id}, {"$set": allowed})
        old_stage = norm_stage(lead.get("status"))
        if "status" in allowed and allowed["status"] != old_stage:
            await log_activity(db, lead_id, "stage", f"Fase: {STAGE_LABELS[old_stage]} → {STAGE_LABELS[allowed['status']]}", user,
                               detail=allowed.get("lost_reason", "") if allowed["status"] == "lost" else "")
        if "owner_id" in allowed and allowed["owner_id"] != lead.get("owner_id", ""):
            await log_activity(db, lead_id, "assigned", f"Responsabile: {allowed['owner_name'] or 'nessuno'}", user)
        if "prospect_type" in allowed and allowed["prospect_type"] != lead.get("prospect_type"):
            await log_activity(db, lead_id, "update", f"Tipo prospect: {allowed['prospect_type']}", user)
        return await get_admin_lead(lead_id, user)

    @router.get("/admin/leads/{lead_id}/timeline")
    async def lead_timeline(lead_id: str, user: dict = Depends(get_crm_user)):
        lead = await get_scoped_lead(db, lead_id, user)
        items = await db.lead_activities.find({"lead_id": lead_id}, {"_id": 0}).to_list(2000)
        logged_subjects = {(a.get("meta") or {}).get("subject") for a in items if a["type"] == "email"}
        for t in lead.get("touches") or []:
            if t.get("subject") not in logged_subjects:
                items.append({"id": f"touch-{t.get('at')}", "type": "email", "title": f"Email inviata: {TEMPLATE_LABELS.get(t.get('template'), t.get('template') or 'email')}",
                              "detail": t.get("subject", ""), "by_name": t.get("by", ""), "at": t.get("at")})
        created = lead.get("created_at")
        items.append({"id": "created", "type": "created", "title": f"Lead creato da {lead.get('source') or 'modulo sito'}",
                      "detail": "", "by_name": "Sistema", "at": created.isoformat() if isinstance(created, datetime) else created})
        items.sort(key=lambda a: str(a.get("at") or ""), reverse=True)
        return items

    @router.post("/admin/leads/{lead_id}/activities", status_code=201)
    async def add_activity(lead_id: str, body: ActivityCreate, user: dict = Depends(get_crm_user)):
        await get_scoped_lead(db, lead_id, user)
        if body.type not in ACTIVITY_KINDS:
            raise HTTPException(status_code=400, detail="Tipo attività non valido")
        title = body.title.strip() or ACTIVITY_KINDS[body.type]
        doc = await log_activity(db, lead_id, body.type, title, user, detail=body.detail.strip())
        if body.type in {"call", "meeting", "whatsapp"}:
            await mark_action(db, lead_id, body.type, user)
        return doc

    # ---- EMAIL TEMPLATES (editable library) ---- #
    async def _seed_email_templates():
        if await db.email_templates.count_documents({}) == 0:
            for key, label in TEMPLATE_LABELS.items():
                it = _TEMPLATES[key]["it"]
                await db.email_templates.insert_one({"id": str(uuid.uuid4()), "key": key, "name": label,
                                                     "subject": it["subject"], "body": it["body"], "created_at": now_iso()})

    def _admin_only(user: dict):
        if user.get("role") != "admin":
            raise HTTPException(status_code=403, detail="Solo l'amministratore può modificare i template email")

    @router.get("/admin/email-templates")
    async def list_email_templates(user: dict = Depends(get_crm_user)):
        await _seed_email_templates()
        return await db.email_templates.find({}, {"_id": 0}).sort("created_at", 1).to_list(200)

    @router.post("/admin/email-templates", status_code=201)
    async def create_email_template(body: EmailTemplateIn, user: dict = Depends(get_crm_user)):
        _admin_only(user)
        slug = re.sub(r"[^a-z0-9]+", "_", body.name.lower()).strip("_")[:30] or "tpl"
        doc = {"id": str(uuid.uuid4()), "key": f"{slug}_{uuid.uuid4().hex[:4]}", **body.model_dump(), "created_at": now_iso()}
        await db.email_templates.insert_one(doc)
        doc.pop("_id", None)
        return doc

    @router.put("/admin/email-templates/{tid}")
    async def update_email_template(tid: str, body: EmailTemplateIn, user: dict = Depends(get_crm_user)):
        _admin_only(user)
        res = await db.email_templates.update_one({"id": tid}, {"$set": body.model_dump()})
        if res.matched_count == 0:
            raise HTTPException(status_code=404, detail="Template non trovato")
        return await db.email_templates.find_one({"id": tid}, {"_id": 0})

    @router.delete("/admin/email-templates/{tid}")
    async def delete_email_template(tid: str, user: dict = Depends(get_crm_user)):
        _admin_only(user)
        res = await db.email_templates.delete_one({"id": tid})
        if res.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Template non trovato")
        return {"ok": True}

    def _vars(lead: dict) -> Dict[str, str]:
        return {
            "name": lead.get("name", ""), "englishLevel": lead.get("englishLevel", "") or "—",
            "role": lead.get("role", "") or "—", "sector": lead.get("sector", "") or "—",
            "nativeLanguage": lead.get("nativeLanguage", "") or "—", "email": lead.get("email", ""),
            "company": lead.get("company", "") or "—",
        }

    async def _find_template(key: Optional[str]) -> Optional[dict]:
        if not key:
            return None
        await _seed_email_templates()
        return await db.email_templates.find_one({"key": key}, {"_id": 0})

    @router.post("/admin/leads/{lead_id}/email/preview")
    async def preview_lead_email(lead_id: str, payload: dict, user: dict = Depends(get_crm_user)):
        lead = await get_scoped_lead(db, lead_id, user)
        tpl = await _find_template(payload.get("template"))
        if payload.get("template") and not tpl:
            raise HTTPException(status_code=404, detail="Template non trovato")
        v = _vars(lead)
        return {"to": lead.get("email", ""), "subject": _render((tpl or {}).get("subject", ""), v, html=False),
                "body": _render((tpl or {}).get("body", ""), v), "name": (tpl or {}).get("name", "Email personalizzata")}

    @router.post("/admin/leads/{lead_id}/email")
    async def send_lead_email(lead_id: str, payload: dict, user: dict = Depends(get_crm_user)):
        template_key   = payload.get("template") or "custom"
        custom_subject = (payload.get("subject") or "").strip()
        custom_body    = (payload.get("body") or "").strip()
        lang           = payload.get("language", "it")

        lead = await get_scoped_lead(db, lead_id, user)
        tpl = await _find_template(template_key) if template_key != "custom" else None
        if not tpl and not custom_body:
            raise HTTPException(status_code=400, detail="Template non trovato o testo mancante")
        label = tpl["name"] if tpl else "Email personalizzata"
        v = _vars(lead)
        subject_raw = _render(custom_subject or (tpl or {}).get("subject", "VocalFitness"), v, html=False)
        body_raw    = _render(custom_body or (tpl or {}).get("body", ""), v)

        if not os.environ.get("SMTP_PASSWORD"):
            raise HTTPException(status_code=503, detail="SMTP not configured")
        if not lead.get("email"):
            raise HTTPException(status_code=400, detail="Il lead non ha un indirizzo email")
        try:
            send_html_email(lead.get("email", ""), subject_raw, body_raw)
        except Exception as e:
            logger.error(f"Lead email send failed: {e}")
            raise HTTPException(status_code=500, detail=f"Email send failed: {e}")

        touch = {"type": "email", "template": template_key, "subject": subject_raw, "language": lang,
                 "by": user.get("full_name") or user.get("username", "admin"), "at": now_iso()}
        update: Dict[str, Any] = {"$push": {"touches": touch}, "$set": {"last_contacted_at": touch["at"]}}
        if norm_stage(lead.get("status")) == "new":
            update["$set"]["status"] = "contacted"
        await db.bookings.update_one({"id": lead_id}, update)
        await mark_action(db, lead_id, f"email_{template_key}", user, label=label)
        await log_activity(db, lead_id, "email", f"Email inviata: {label}", user,
                           detail=subject_raw, meta={"subject": subject_raw, "template": template_key})
        return {"sent": True, "subject": subject_raw, "to": lead.get("email", "")}

    # ---- TASKS / NEXT ACTIONS ---- #
    @router.get("/admin/leads/{lead_id}/tasks")
    async def list_tasks(lead_id: str, user: dict = Depends(get_crm_user)):
        await get_scoped_lead(db, lead_id, user)
        return await db.lead_tasks.find({"lead_id": lead_id}, {"_id": 0}).sort([("done", 1), ("due_at", 1)]).to_list(500)

    @router.post("/admin/leads/{lead_id}/tasks", status_code=201)
    async def create_task(lead_id: str, payload: dict, user: dict = Depends(get_crm_user)):
        lead = await get_scoped_lead(db, lead_id, user)
        title = (payload.get("title") or "").strip()
        if not title:
            raise HTTPException(status_code=400, detail="Titolo obbligatorio")
        assignee_id = payload.get("assignee_id") or lead.get("owner_id") or user["id"]
        assignee = await db.users.find_one({"id": assignee_id}, {"_id": 0, "full_name": 1, "username": 1}) or {}
        doc = {
            "id": str(uuid.uuid4()), "lead_id": lead_id, "lead_name": lead.get("name", ""),
            "title": title, "due_at": payload.get("due_at") or "", "assignee_id": assignee_id,
            "assignee_name": assignee.get("full_name") or assignee.get("username", ""),
            "done": False, "done_at": None, "created_by": user.get("full_name") or user.get("username"), "created_at": now_iso(),
        }
        await db.lead_tasks.insert_one(doc)
        doc.pop("_id", None)
        await log_activity(db, lead_id, "task", f"Prossima azione: {title}", user,
                           detail=f"Scadenza {doc['due_at'][:16].replace('T', ' ')}" if doc["due_at"] else "")
        return doc

    @router.patch("/admin/lead-tasks/{task_id}")
    async def update_task(task_id: str, payload: dict, user: dict = Depends(get_crm_user)):
        task = await db.lead_tasks.find_one({"id": task_id}, {"_id": 0})
        if not task:
            raise HTTPException(status_code=404, detail="Attività non trovata")
        await get_scoped_lead(db, task["lead_id"], user)
        patch = {k: v for k, v in payload.items() if k in {"title", "due_at", "done", "assignee_id"}}
        if patch.get("due_at"):
            try:
                datetime.fromisoformat(str(patch["due_at"]).replace("Z", "+00:00"))
            except ValueError:
                raise HTTPException(status_code=400, detail="Data di scadenza non valida")
        if "assignee_id" in patch:
            assignee = await db.users.find_one({"id": patch["assignee_id"], "role": {"$in": ["admin", "lead_manager", "collaborator"]}}, {"_id": 0, "full_name": 1, "username": 1})
            if not assignee:
                raise HTTPException(status_code=400, detail="Assegnatario non valido")
            patch["assignee_name"] = assignee.get("full_name") or assignee.get("username", "")
        if "done" in patch:
            patch["done_at"] = now_iso() if patch["done"] else None
        await db.lead_tasks.update_one({"id": task_id}, {"$set": patch})
        if patch.get("done") and not task.get("done"):
            await log_activity(db, task["lead_id"], "task_done", f"Completata: {task['title']}", user)
        return await db.lead_tasks.find_one({"id": task_id}, {"_id": 0})

    @router.delete("/admin/lead-tasks/{task_id}")
    async def delete_task(task_id: str, user: dict = Depends(get_crm_user)):
        task = await db.lead_tasks.find_one({"id": task_id}, {"_id": 0})
        if not task:
            raise HTTPException(status_code=404, detail="Attività non trovata")
        await get_scoped_lead(db, task["lead_id"], user)
        await db.lead_tasks.delete_one({"id": task_id})
        return {"ok": True}

    @router.get("/admin/lead-tasks")
    async def my_tasks(user: dict = Depends(get_crm_user), scope: str = "mine"):
        q: Dict[str, Any] = {"done": False}
        if scope == "mine" or user.get("role") != "admin":
            q["assignee_id"] = user["id"]
        return await db.lead_tasks.find(q, {"_id": 0}).sort("due_at", 1).to_list(500)

    # ---- TEAM & STATS ---- #
    @router.get("/admin/crm/team")
    async def crm_team(user: dict = Depends(get_crm_user)):
        return await db.users.find({"role": {"$in": ["admin", "lead_manager", "collaborator"]}},
                                   {"_id": 0, "id": 1, "full_name": 1, "username": 1, "role": 1, "email": 1}).to_list(100)

    @router.get("/admin/crm/stats")
    async def crm_stats(user: dict = Depends(get_crm_user)):
        leads = await db.bookings.find(lead_scope(user), {"_id": 0, "id": 1, "status": 1, "estimated_value": 1}).to_list(5000)
        lead_ids = [l["id"] for l in leads]
        by_stage = {s: 0 for s in STAGES}
        value = 0.0
        for l in leads:
            st = norm_stage(l.get("status"))
            by_stage[st] += 1
            if st not in {"won", "lost"}:
                try:
                    value += float(l.get("estimated_value") or 0)
                except (TypeError, ValueError):
                    pass
        tq: Dict[str, Any] = {"done": False}
        if user.get("role") != "admin":
            tq["assignee_id"] = user["id"]
        open_tasks = await db.lead_tasks.find(tq, {"_id": 0, "due_at": 1}).to_list(5000)
        now = now_iso()
        today_end = datetime.now(timezone.utc).replace(hour=23, minute=59, second=59).isoformat()
        return {
            "by_stage": by_stage, "total": len(leads), "pipeline_value": round(value, 2),
            "tasks_overdue": sum(1 for t in open_tasks if t.get("due_at") and t["due_at"] < now),
            "tasks_today": sum(1 for t in open_tasks if t.get("due_at") and now <= t["due_at"] <= today_end),
            "offers_sent": await db.offers.count_documents({"status": {"$in": ["sent", "viewed"]}, "lead_id": {"$in": lead_ids}}),
            "offers_accepted": await db.offers.count_documents({"status": "accepted", "lead_id": {"$in": lead_ids}}),
        }

    return router


async def migrate_lead_stages(db) -> None:
    for old, new in {"pending": "new", "qualified": "call_scheduled", "closed": "lost"}.items():
        await db.bookings.update_many({"status": old}, {"$set": {"status": new}})
    await db.lead_activities.create_index("lead_id")
    await db.lead_tasks.create_index([("assignee_id", 1), ("done", 1)])
