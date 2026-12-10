"""Speak Right 101 · automatic class management: enrollment (100 per class), class states, survey, calendar, reminders, «La mia classe»."""
import asyncio
import csv
import hmac
import html as _html
import io
import logging
import os
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, BackgroundTasks, Body, Depends, HTTPException, Request
from fastapi.responses import Response

from routers.account_security import existing_account_html, setup_block_html
from routers.crm_common import log_activity, safe_send
from routers.paywall_activation import ADMIN_NOTIFY_TO
from utils.group_class_copy import (ROME, STATUS_LABEL, calendar_html, ics, long_date, merged_copy, render, rome_dt, slot_label)

log = logging.getLogger(__name__)
ACTIVE = ("open", "closed", "survey", "scheduled", "running")
DEFAULT_CAPACITY = 100


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def build_group_classes_router(db, get_admin_user, get_current_user, site: str):
    router = APIRouter()
    lock = asyncio.Lock()

    async def copy() -> dict:
        return merged_copy(((await db.lms_config.find_one({"key": "group_class_copy"}, {"_id": 0})) or {}).get("value"))

    async def capacity() -> int:
        cfg = (await db.lms_config.find_one({"key": "group_class_settings"}, {"_id": 0})) or {}
        return int(cfg.get("capacity") or DEFAULT_CAPACITY)

    async def new_class() -> dict:
        last = await db.group_classes.find_one({}, {"_id": 0, "number": 1}, sort=[("number", -1)])
        n = (last or {}).get("number", 0) + 1
        doc = {"id": str(uuid.uuid4()), "number": n, "name": f"Classe {n}", "status": "open", "created_at": now_iso(),
               "slots": [], "lessons": [], "chosen_slot_id": None, "recordings_folder_id": None}
        await db.group_classes.insert_one(dict(doc))
        return doc

    async def open_class() -> dict:
        return (await db.group_classes.find_one({"status": "open"}, {"_id": 0}, sort=[("number", 1)])) or await new_class()

    async def crm_lead(email: str, name: str) -> str:
        b = await db.bookings.find_one({"email": {"$regex": f"^{re.escape(email)}$", "$options": "i"}}, {"_id": 0, "id": 1})
        if b:
            return b["id"]
        lead = {"id": str(uuid.uuid4()), "name": name, "email": email, "phone": "", "type": "gruppo", "status": "won", "source": "group_course",
                "created_at": now_iso(), "message": "Iscritto al corso di gruppo Speak Right 101", "role": "", "language": "it"}
        await db.bookings.insert_one(dict(lead))
        return lead["id"]

    async def send(en: dict, key: str, subject: str, body: str, text: str, attachments=None, extra: dict = None) -> bool:
        ok = await asyncio.to_thread(safe_send, en["email"], subject, body, attachments)
        entry = {"key": key, "subject": subject, "at": now_iso(), "ok": ok, **(extra or {})}
        await db.group_enrollments.update_one({"id": en["id"]}, {"$push": {"emails": entry}})
        try:
            lead_id = await crm_lead(en["email"], en.get("name", ""))
            await log_activity(db, lead_id, "email", f"Email inviata: {subject}", None, detail=text,
                               meta={"subject": subject, "template": f"group_class_{key}", "ok": ok, "class_id": en["class_id"]})
        except Exception:  # noqa: BLE001
            log.exception("CRM log failed for %s", en["email"])
        return ok

    def base_values(en: dict, cls: dict) -> dict:
        first = (en.get("name") or "").split(" ")[0] or "ciao"
        return {"nome": first, "classe": cls["name"], "link_portale": f"{site}/lms", "link_mia_classe": f"{site}/lms/la-mia-classe",
                "link_sondaggio": f"{site}/sondaggio-classe/{en['survey_token']}"}

    async def event(type_: str, title: str, **meta):
        await db.group_class_events.insert_one({"id": str(uuid.uuid4()), "type": type_, "title": title, "at": now_iso(), "seen": False, **meta})

    async def enroll(user: dict, name: str, email: str, method: str, order_id: str = "", setup_link: str = None, notify_admin: bool = True, admin_added: bool = False) -> dict:
        """Places a paying customer in the open class (max capacity), or flags a duplicate payment. Idempotent per order."""
        async with lock:
            if order_id and await db.group_enrollments.find_one({"order_id": order_id}):
                return {"status": "already_processed"}
            dup = await db.group_enrollments.find_one({"user_id": user["id"], "class_status": {"$in": list(ACTIVE)}}, {"_id": 0})
            if dup and admin_added:
                return {"status": "duplicate", "class": dup["class_name"]}
            if dup:
                await event("duplicate", f"Pagamento doppio: {name or email} è già iscritto alla {dup['class_name']}",
                            email=email, name=name, class_id=dup["class_id"], method=method, order_id=order_id)
                await asyncio.to_thread(safe_send, ADMIN_NOTIFY_TO, f"⚠ Pagamento doppio Speak Right 101 — {email}",
                                        f"<p>{_html.escape(name or email)} ({_html.escape(email)}) ha pagato di nuovo ma è già iscritto alla "
                                        f"<b>{_html.escape(dup['class_name'])}</b>. Non l'ho iscritto una seconda volta: verifica se serve un rimborso.</p>"
                                        f"<p>Metodo: {method} · Ordine: {_html.escape(order_id or '—')}</p>")
                return {"status": "duplicate", "class": dup["class_name"]}
            cls = await open_class()
            en = {"id": str(uuid.uuid4()), "class_id": cls["id"], "class_name": cls["name"], "class_status": "open", "user_id": user["id"],
                  "email": email, "name": name, "method": method, "order_id": order_id, "enrolled_at": now_iso(), "emails": [],
                  "survey": None, "survey_token": secrets.token_urlsafe(18)}
            await db.group_enrollments.insert_one(dict(en))
            if await db.group_enrollments.count_documents({"class_id": cls["id"]}) >= await capacity():
                await set_status(cls["id"], "closed")
                await event("class_full", f"{cls['name']} è al completo: le prossime iscrizioni vanno nella classe nuova", class_id=cls["id"])
        c = await copy()
        access = ("Per entrare la prima volta imposta la tua password con il pulsante «Imposta la tua password» (link personale, valido 7 giorni)."
                  if setup_link else f"Accedi con il tuo account di sempre ({user['username']}).")
        subj, body, text = render(c["welcome"], base_values(en, cls),
                                  {"accesso": setup_block_html(setup_link) if setup_link else existing_account_html(user["username"])})
        await send(en, "welcome", subj, body, text.replace("{accesso}", access))
        await event("enrolled", f"Nuovo iscritto: {name or email} · {cls['name']}", email=email, name=name, class_id=cls["id"], method=method)
        if notify_admin:
            await asyncio.to_thread(safe_send, ADMIN_NOTIFY_TO, f"Nuovo iscritto Speak Right 101 — {cls['name']}",
                                    f"<p><b>{_html.escape(name or '—')}</b> · {_html.escape(email)}<br>Classe: <b>{_html.escape(cls['name'])}</b> · "
                                    f"Metodo: {'bonifico' if method == 'bank' else 'PayPal/carta'}</p><p><a href=\"{site}/admin\">Apri l'admin</a></p>")
        return {"status": "enrolled", "class": cls["name"], "enrollment_id": en["id"]}

    router.enroll = enroll

    async def set_status(class_id: str, status: str, **extra):
        await db.group_classes.update_one({"id": class_id}, {"$set": {"status": status, f"{status}_at": now_iso(), **extra}})
        await db.group_enrollments.update_many({"class_id": class_id}, {"$set": {"class_status": status}})

    async def get_class(class_id: str) -> dict:
        cls = await db.group_classes.find_one({"id": class_id}, {"_id": 0})
        if not cls:
            raise HTTPException(404, "Classe non trovata")
        return cls

    async def survey_counts(cls: dict) -> dict:
        ens = await db.group_enrollments.find({"class_id": cls["id"]}, {"_id": 0, "survey": 1}).to_list(5000)
        total, answered = len(ens), [e for e in ens if e.get("survey")]
        rows = []
        for s in cls["slots"]:
            n = sum(1 for e in answered if s["id"] in e["survey"]["slot_ids"])
            rows.append({**s, "label": slot_label(s), "count": n, "pct": round(100 * n / total) if total else 0})
        return {"total": total, "answered": len(answered), "slots": rows}

    # ---------- admin ----------
    @router.get("/admin/group-classes")
    async def list_classes(_: dict = Depends(get_admin_user)):
        out = []
        async for c in db.group_classes.find({}, {"_id": 0}).sort("number", -1):
            c["enrolled"] = await db.group_enrollments.count_documents({"class_id": c["id"]})
            c["status_label"] = STATUS_LABEL[c["status"]]
            out.append(c)
        alerts = await db.group_class_events.find({"type": "duplicate", "seen": False}, {"_id": 0}).sort("at", -1).to_list(50)
        return {"classes": out, "capacity": await capacity(), "alerts": alerts}

    @router.post("/admin/group-classes/alerts/seen")
    async def alerts_seen(_: dict = Depends(get_admin_user)):
        await db.group_class_events.update_many({"type": "duplicate"}, {"$set": {"seen": True}})
        return {"ok": True}

    @router.put("/admin/group-classes/settings")
    async def put_settings(body: dict = Body(...), _: dict = Depends(get_admin_user)):
        cap = int(body.get("capacity") or 0)
        if not 1 <= cap <= 500:
            raise HTTPException(422, "Capienza tra 1 e 500")
        await db.lms_config.update_one({"key": "group_class_settings"}, {"$set": {"capacity": cap}}, upsert=True)
        return {"capacity": cap}

    @router.get("/admin/group-classes/copy")
    async def get_copy(_: dict = Depends(get_admin_user)):
        return await copy()

    @router.put("/admin/group-classes/copy")
    async def put_copy(body: dict = Body(...), _: dict = Depends(get_admin_user)):
        from utils.group_class_copy import DEFAULT_COPY
        override = {}
        for k, v in DEFAULT_COPY.items():
            new = body.get(k)
            if k == "faq":
                if isinstance(new, list) and all(isinstance(x, list) and len(x) == 2 and all(isinstance(y, str) for y in x) for x in new) and new != v:
                    override[k] = new
            elif isinstance(new, dict):
                diff = {f: new[f] for f in ("subject", "body") if isinstance(new.get(f), str) and new[f].strip() and new[f] != v[f]}
                if diff:
                    override[k] = diff
        await db.lms_config.update_one({"key": "group_class_copy"}, {"$set": {"value": override}}, upsert=True)
        return await copy()

    @router.post("/admin/group-classes/enroll")
    async def add_enrollee(body: dict = Body(...), _: dict = Depends(get_admin_user)):
        from routers.group_course import EMAIL_RE, fulfil_user
        name, email = (body.get("name") or "").strip()[:120], (body.get("email") or "").strip().lower()
        if len(name) < 2 or not EMAIL_RE.match(email):
            raise HTTPException(422, "Nome o email non validi")
        method = "paypal" if body.get("method") == "paypal" else "bank"
        outcome, user, setup_link = await fulfil_user(db, email, name, now_iso(), site)
        if outcome == "staff":
            raise HTTPException(409, "Questa email appartiene a un account dello staff")
        return {**await enroll(user, name, email, method, f"manual-{uuid.uuid4()}", setup_link, admin_added=True), "account": outcome}

    @router.post("/admin/group-classes/{class_id}/close")
    async def close(class_id: str, _: dict = Depends(get_admin_user)):
        cls = await get_class(class_id)
        if cls["status"] != "open":
            raise HTTPException(409, "Le iscrizioni di questa classe sono già chiuse")
        await set_status(class_id, "closed")
        return await get_class(class_id)

    @router.post("/admin/group-classes/{class_id}/start")
    async def start(class_id: str, body: dict = Body(...), _: dict = Depends(get_admin_user)):
        cls = await get_class(class_id)
        if cls["status"] not in ("open", "closed", "survey"):
            raise HTTPException(409, "Il calendario di questa classe è già fissato")
        slots = []
        for s in body.get("slots") or []:
            day, t = int(s.get("day", -1)), str(s.get("time") or "")
            if 0 <= day <= 6 and re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", t):
                slots.append({"id": s.get("id") or str(uuid.uuid4())[:8], "day": day, "time": t})
        if not slots:
            raise HTTPException(422, "Inserisci almeno una fascia (giorno e orario)")
        first = cls["status"] != "survey"
        await db.group_classes.update_one({"id": class_id}, {"$set": {"slots": slots}})
        await set_status(class_id, "survey")
        cls = await get_class(class_id)
        sent = 0
        if first:
            c = await copy()
            async for en in db.group_enrollments.find({"class_id": class_id}, {"_id": 0}):
                subj, body_html, text = render(c["survey"], base_values(en, cls))
                sent += await send(en, "survey", subj, body_html, text)
        return {**cls, "survey_sent": sent}

    @router.get("/admin/group-classes/{class_id}/enrollments")
    async def enrollments(class_id: str, _: dict = Depends(get_admin_user)):
        cls = await get_class(class_id)
        labels = {s["id"]: slot_label(s) for s in cls["slots"]}
        items = await db.group_enrollments.find({"class_id": class_id}, {"_id": 0, "survey_token": 0}).sort("enrolled_at", 1).to_list(5000)
        for e in items:
            e["survey_labels"] = [labels.get(i, i) for i in (e.get("survey") or {}).get("slot_ids", [])]
        return {"class": cls, "items": items, "survey": await survey_counts(cls)}

    @router.get("/admin/group-classes/{class_id}/export.csv")
    async def export(class_id: str, _: dict = Depends(get_admin_user)):
        data = await enrollments(class_id, _)
        buf = io.StringIO()
        w = csv.writer(buf, delimiter=";")
        w.writerow(["Nome", "Email", "Classe", "Data iscrizione", "Metodo", "Mail inviate", "Sondaggio: fasce scelte", "Sondaggio: risposto il"])
        for e in data["items"]:
            w.writerow([e["name"], e["email"], e["class_name"], e["enrolled_at"][:16].replace("T", " "),
                        "Bonifico" if e["method"] == "bank" else "PayPal/carta",
                        " | ".join(f"{m['subject']} ({m['at'][:10]}{'' if m['ok'] else ', NON inviata'})" for m in e.get("emails", [])),
                        " | ".join(e["survey_labels"]), ((e.get("survey") or {}).get("answered_at") or "")[:16].replace("T", " ")])
        name = data["class"]["name"].replace(" ", "_")
        return Response("\ufeff" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                        headers={"Content-Disposition": f'attachment; filename="SpeakRight101_{name}.csv"'})

    @router.post("/admin/group-classes/{class_id}/survey/remind")
    async def remind(class_id: str, _: dict = Depends(get_admin_user)):
        cls = await get_class(class_id)
        if cls["status"] != "survey":
            raise HTTPException(409, "Il sondaggio di questa classe non è aperto")
        c, sent = await copy(), 0
        async for en in db.group_enrollments.find({"class_id": class_id, "survey": None}, {"_id": 0}):
            subj, body_html, text = render(c["survey_reminder"], base_values(en, cls))
            sent += await send(en, "survey_reminder", subj, body_html, text)
        return {"sent": sent}

    @router.post("/admin/group-classes/{class_id}/schedule")
    async def schedule(class_id: str, body: dict = Body(...), _: dict = Depends(get_admin_user)):
        cls = await get_class(class_id)
        if cls["status"] != "survey":
            raise HTTPException(409, "Prima fai partire la classe e raccogli il sondaggio")
        slot = next((s for s in cls["slots"] if s["id"] == body.get("slot_id")), None)
        lessons = body.get("lessons") or []
        if not slot:
            raise HTTPException(422, "Scegli una fascia")
        if len(lessons) != 12:
            raise HTTPException(422, "Servono le date di tutte le 12 lezioni")
        clean = []
        for l in lessons:
            try:
                rome_dt(l["date"], l.get("time") or slot["time"])
            except (KeyError, ValueError):
                raise HTTPException(422, "Data non valida")
            clean.append({"date": l["date"], "time": l.get("time") or slot["time"], "link": (l.get("link") or "").strip(), "reminder_sent_at": None})
        clean.sort(key=lambda x: (x["date"], x["time"]))
        await db.group_classes.update_one({"id": class_id}, {"$set": {"chosen_slot_id": slot["id"], "lessons": clean}})
        await set_status(class_id, "scheduled")
        cls = await get_class(class_id)
        c, sent = await copy(), 0
        att = [(f"SpeakRight101_{cls['name'].replace(' ', '_')}.ics", ics(cls["name"], clean, site), "text/calendar")]
        when = f"{slot_label(slot).split(' ore ')[0].lower()} alle {slot['time']}"
        async for en in db.group_enrollments.find({"class_id": class_id}, {"_id": 0}):
            subj, body_html, text = render(c["ready"], {**base_values(en, cls), "giorno_ora": when}, {"calendario": calendar_html(clean)})
            sent += await send(en, "ready", subj, body_html, text, att)
        return {**cls, "ready_sent": sent}

    @router.put("/admin/group-classes/{class_id}")
    async def update(class_id: str, body: dict = Body(...), _: dict = Depends(get_admin_user)):
        cls = await get_class(class_id)
        upd = {}
        if "recordings_folder_id" in body:
            upd["recordings_folder_id"] = body["recordings_folder_id"] or None
        if "lesson_links" in body and cls["lessons"]:
            links = body["lesson_links"]
            upd["lessons"] = [{**l, "link": (links[i] if i < len(links) else l["link"]) or ""} for i, l in enumerate(cls["lessons"])]
        if body.get("status") == "done":
            await set_status(class_id, "done")
        if upd:
            await db.group_classes.update_one({"id": class_id}, {"$set": upd})
        return await get_class(class_id)

    # ---------- public survey (link from email, no login) ----------
    async def by_token(token: str) -> tuple:
        en = await db.group_enrollments.find_one({"survey_token": token}, {"_id": 0})
        if not en:
            raise HTTPException(404, "Link non valido")
        return en, await get_class(en["class_id"])

    def survey_view(en: dict, cls: dict) -> dict:
        return {"name": (en.get("name") or "").split(" ")[0], "class_name": cls["name"], "open": cls["status"] == "survey",
                "slots": [{"id": s["id"], "label": slot_label(s)} for s in cls["slots"]], "chosen": (en.get("survey") or {}).get("slot_ids", [])}

    async def save_survey(en: dict, cls: dict, slot_ids: list) -> dict:
        if cls["status"] != "survey":
            raise HTTPException(409, "Il sondaggio è chiuso: il calendario è già stato fissato.")
        valid = {s["id"] for s in cls["slots"]}
        ids = [i for i in slot_ids if i in valid]
        if not ids:
            raise HTTPException(422, "Scegli almeno una fascia")
        await db.group_enrollments.update_one({"id": en["id"]}, {"$set": {"survey": {"slot_ids": ids, "answered_at": now_iso()}}})
        en["survey"] = {"slot_ids": ids}
        return survey_view(en, cls)

    @router.get("/group-survey/{token}")
    async def survey_get(token: str):
        return survey_view(*await by_token(token))

    @router.post("/group-survey/{token}")
    async def survey_post(token: str, body: dict = Body(...)):
        en, cls = await by_token(token)
        return await save_survey(en, cls, body.get("slot_ids") or [])

    # ---------- «La mia classe» ----------
    async def my_enrollment(user: dict) -> dict:
        return await db.group_enrollments.find_one({"user_id": user["id"]}, {"_id": 0}, sort=[("enrolled_at", -1)])

    @router.get("/my-class")
    async def my_class(user: dict = Depends(get_current_user)):
        en = await my_enrollment(user)
        c = await copy()
        if not en:
            return {"enrolled": False, "faq": c["faq"]}
        cls = await get_class(en["class_id"])
        now = datetime.now(ROME)
        lessons = [{"n": i + 1, "date": l["date"], "time": l["time"], "label": f"{long_date(rome_dt(l['date'], l['time'])).capitalize()}, ore {l['time']}",
                    "past": rome_dt(l["date"], l["time"]) + timedelta(minutes=60) < now, "link": l.get("link") or ""} for i, l in enumerate(cls["lessons"])]
        nxt = next((l for l in lessons if not l["past"]), None)
        st = cls["status"]
        if st in ("open", "closed"):
            headline = "In formazione: ti avvisiamo appena è pronta"
        elif st == "survey":
            headline = "Sondaggio aperto: scegli i tuoi orari" if not en.get("survey") else "Sondaggio aperto: hai già risposto, puoi cambiare le tue scelte"
        elif nxt:
            headline = f"Prossima lezione: {nxt['label'][0].lower()}{nxt['label'][1:]}"
        else:
            headline = "Corso concluso: le registrazioni restano qui"
        recs = []
        if cls.get("recordings_folder_id"):
            recs = await db.member_content.find({"folder_id": cls["recordings_folder_id"]},
                                                {"_id": 0, "id": 1, "title": 1, "url": 1, "thumbnail_url": 1, "order": 1}).sort("order", 1).to_list(200)
        faq = c["faq"]
        if st in ("scheduled", "running", "done"):
            faq = [[q, "Il calendario della tua classe è fissato: lo trovi in questa pagina, con il link di ogni diretta."] if q == "Quando sono le lezioni?" else [q, a] for q, a in faq]
        return {"enrolled": True, "class_name": cls["name"], "status": st, "headline": headline,
                "survey": survey_view(en, cls) if st == "survey" else None,
                "lessons": lessons if st in ("scheduled", "running", "done") else [],
                "next": nxt if nxt and st in ("scheduled", "running") else None,
                "recordings": recs, "faq": faq}

    @router.post("/my-class/survey")
    async def my_survey(body: dict = Body(...), user: dict = Depends(get_current_user)):
        en = await my_enrollment(user)
        if not en:
            raise HTTPException(404, "Non risulti iscritto a una classe")
        return await save_survey(en, await get_class(en["class_id"]), body.get("slot_ids") or [])

    # ---------- cron: reminders + automatic states ----------
    async def daily():
        c, now = await copy(), datetime.now(ROME)
        tomorrow, sent = (now + timedelta(days=1)).strftime("%Y-%m-%d"), 0
        async for cls in db.group_classes.find({"status": {"$in": ["scheduled", "running"]}}, {"_id": 0}):
            ls = cls["lessons"]
            if ls and ls[0]["date"] <= now.strftime("%Y-%m-%d") and cls["status"] == "scheduled":
                await set_status(cls["id"], "running")
            if ls and rome_dt(ls[-1]["date"], ls[-1]["time"]) + timedelta(minutes=60) < now:
                await set_status(cls["id"], "done")
                continue
            for i, l in enumerate(ls):
                if l["date"] != tomorrow or l.get("reminder_sent_at"):
                    continue
                if not l.get("link"):
                    await event("missing_link", f"{cls['name']}: manca il link della lezione {i + 1} di domani, promemoria non inviato", class_id=cls["id"])
                    await asyncio.to_thread(safe_send, ADMIN_NOTIFY_TO, f"⚠ Manca il link della diretta — {cls['name']}, lezione {i + 1}",
                                            f"<p>Domani c'è la lezione {i + 1} della {cls['name']} ma il link della diretta non è inserito: il promemoria agli studenti non è partito.</p>")
                    continue
                dt = rome_dt(l["date"], l["time"])
                async for en in db.group_enrollments.find({"class_id": cls["id"]}, {"_id": 0}):
                    vals = {**base_values(en, cls), "numero": i + 1, "data": long_date(dt), "ora": l["time"], "link_diretta": l["link"]}
                    subj, body_html, text = render(c["lesson_reminder"], vals)
                    sent += await send(en, "lesson_reminder", subj, body_html, text, extra={"lesson": i + 1})
                await db.group_classes.update_one({"id": cls["id"]}, {"$set": {f"lessons.{i}.reminder_sent_at": now_iso()}})
        return sent

    router.daily = daily

    @router.on_event("startup")
    async def _indexes():
        await db.group_enrollments.create_index("order_id", unique=True, sparse=True)
        await db.group_enrollments.create_index("user_id")
        await db.group_enrollments.create_index("survey_token", unique=True)

    @router.post("/cron/group-class-reminders", status_code=202)
    async def cron(request: Request, background: BackgroundTasks):
        secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
        auth = request.headers.get("authorization", "")
        token = auth[7:] if auth.lower().startswith("bearer ") else ""
        if not secret or not token or not hmac.compare_digest(token, secret):
            raise HTTPException(401, "Unauthorized")
        run_id = request.headers.get("x-webhook-id") or datetime.now(timezone.utc).isoformat()[:13]
        res = await db.cron_runs.update_one({"id": f"group-class-reminders:{run_id}"}, {"$setOnInsert": {"at": now_iso()}}, upsert=True)
        if res.upserted_id is None:
            return {"accepted": True, "duplicate": True}

        async def job():
            try:
                log.info("group class reminders sent: %s", await daily())
            except Exception:  # noqa: BLE001
                log.exception("group class reminders failed")
        background.add_task(job)
        return {"accepted": True}

    return router
