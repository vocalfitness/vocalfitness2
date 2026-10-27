"""CRM offers: editable offer templates per prospect type, offers per lead, public offer page."""

from __future__ import annotations

import secrets
import threading
import uuid
from datetime import datetime, timedelta, timezone
from html import escape
from typing import Callable, List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from routers.crm_common import (
    PROSPECT_TYPES, get_scoped_lead, log_activity, mark_action, norm_stage, now_iso, safe_send, send_html_email,
)

EXAMPLE_NOTE = "Prezzi di esempio: modificali dal pannello Template offerte."
DEFAULT_TEMPLATES = [
    {"name": "Percorso individuale", "prospect_type": "privato",
     "intro": "<p>Ciao {{name}},</p><p>ecco la proposta per il tuo percorso individuale VocalFitness, calibrato sul livello <strong>{{englishLevel}}</strong>.</p>",
     "items": [{"description": "Sessione diagnostica (60 min)", "qty": 1, "unit_price": 0},
               {"description": "Pacchetto 10 lezioni individuali (60 min)", "qty": 1, "unit_price": 650},
               {"description": "Accesso Area Clienti e LMS fonetico — 3 mesi", "qty": 1, "unit_price": 0}]},
    {"name": "Corso di gruppo", "prospect_type": "gruppo",
     "intro": "<p>Ciao {{name}},</p><p>ecco la proposta per un corso di gruppo VocalFitness (4–8 partecipanti).</p>",
     "items": [{"description": "Sessioni di gruppo (90 min)", "qty": 12, "unit_price": 120},
               {"description": "Accesso LMS per partecipante — 3 mesi", "qty": 6, "unit_price": 30}]},
    {"name": "Percorso asincrono guidato", "prospect_type": "asincrono",
     "intro": "<p>Ciao {{name}},</p><p>ecco la proposta per il percorso asincrono: studi quando vuoi, con feedback audio personalizzati.</p>",
     "items": [{"description": "Accesso LMS fonetico completo — 6 mesi", "qty": 1, "unit_price": 290},
               {"description": "Feedback audio personalizzati", "qty": 4, "unit_price": 35}]},
    {"name": "Programma corporate", "prospect_type": "corporate",
     "intro": "<p>Gentile {{name}},</p><p>come concordato, ecco la proposta VocalFitness per il team di <strong>{{company}}</strong> (settore {{sector}}).</p>",
     "items": [{"description": "Assessment iniziale del team", "qty": 1, "unit_price": 900},
               {"description": "Sessioni di coaching (60 min)", "qty": 20, "unit_price": 150},
               {"description": "Report finale e piano di mantenimento", "qty": 1, "unit_price": 400}]},
]


class OfferItem(BaseModel):
    description: str
    qty: float = 1
    unit_price: float = 0


class OfferTemplateIn(BaseModel):
    name: str = Field(min_length=1)
    prospect_type: str = "privato"
    intro: str = ""
    items: List[OfferItem] = []
    discount_pct: float = 0
    vat_pct: float = 22
    validity_days: int = 30
    terms: str = "Prezzi IVA esclusa. Pagamento: 50% all'accettazione, saldo a metà percorso."


class OfferUpdate(BaseModel):
    title: Optional[str] = None
    intro: Optional[str] = None
    items: Optional[List[OfferItem]] = None
    discount_pct: Optional[float] = None
    vat_pct: Optional[float] = None
    valid_until: Optional[str] = None
    terms: Optional[str] = None


class AcceptBody(BaseModel):
    name: str = Field(min_length=2)


class DeclineBody(BaseModel):
    reason: str = ""


def _totals(o: dict) -> dict:
    subtotal = sum(float(i.get("qty", 0)) * float(i.get("unit_price", 0)) for i in o.get("items", []))
    discount = subtotal * float(o.get("discount_pct") or 0) / 100
    taxable = subtotal - discount
    vat = taxable * float(o.get("vat_pct") or 0) / 100
    o.update({"subtotal": round(subtotal, 2), "discount": round(discount, 2), "taxable": round(taxable, 2),
              "vat": round(vat, 2), "total": round(taxable + vat, 2)})
    return o


def _render(text: str, lead: dict) -> str:
    vars_ = {"name": lead.get("name", ""), "company": lead.get("company") or lead.get("name", ""),
             "englishLevel": lead.get("englishLevel") or "—", "role": lead.get("role") or "—",
             "sector": lead.get("sector") or "—"}
    for k, v in vars_.items():
        text = text.replace("{{" + k + "}}", escape(str(v)))
    return text


PUBLIC_FIELDS = {"number", "title", "intro", "items", "discount_pct", "vat_pct", "subtotal", "discount", "taxable",
                 "vat", "total", "valid_until", "terms", "status", "client_name", "client_company", "created_at",
                 "accepted_at", "accepted_name", "currency"}


def build_crm_offers_router(db, get_crm_user: Callable, frontend_url: str) -> APIRouter:
    router = APIRouter()

    async def _seed_templates():
        if await db.offer_templates.count_documents({}) == 0:
            for t in DEFAULT_TEMPLATES:
                doc = OfferTemplateIn(**t, ).model_dump()
                doc.update({"id": str(uuid.uuid4()), "created_at": now_iso(), "note": EXAMPLE_NOTE})
                await db.offer_templates.insert_one(doc)

    async def _next_number() -> str:
        year = datetime.now(timezone.utc).year
        c = await db.counters.find_one_and_update({"id": f"offer-{year}"}, {"$inc": {"seq": 1}}, upsert=True, return_document=True)
        return f"VF-{year}-{int(c['seq']):04d}"

    async def _get_offer(offer_id: str, user: dict) -> dict:
        o = await db.offers.find_one({"id": offer_id}, {"_id": 0})
        if not o:
            raise HTTPException(status_code=404, detail="Offerta non trovata")
        await get_scoped_lead(db, o["lead_id"], user)
        return o

    # ---- TEMPLATES ---- #
    @router.get("/admin/offer-templates")
    async def list_templates(user: dict = Depends(get_crm_user)):
        await _seed_templates()
        return await db.offer_templates.find({}, {"_id": 0}).sort("name", 1).to_list(200)

    @router.post("/admin/offer-templates", status_code=201)
    async def create_template(body: OfferTemplateIn, user: dict = Depends(get_crm_user)):
        _admin_only(user)
        if body.prospect_type not in PROSPECT_TYPES:
            raise HTTPException(status_code=400, detail="Tipo prospect non valido")
        doc = {**body.model_dump(), "id": str(uuid.uuid4()), "created_at": now_iso()}
        await db.offer_templates.insert_one(doc)
        doc.pop("_id", None)
        return doc

    def _admin_only(user: dict):
        if user.get("role") != "admin":
            raise HTTPException(status_code=403, detail="Solo l'amministratore può modificare i listini")

    @router.put("/admin/offer-templates/{tid}")
    async def update_template(tid: str, body: OfferTemplateIn, user: dict = Depends(get_crm_user)):
        _admin_only(user)
        if body.prospect_type not in PROSPECT_TYPES:
            raise HTTPException(status_code=400, detail="Tipo prospect non valido")
        res = await db.offer_templates.update_one({"id": tid}, {"$set": {**body.model_dump(), "note": ""}})
        if res.matched_count == 0:
            raise HTTPException(status_code=404, detail="Template non trovato")
        return await db.offer_templates.find_one({"id": tid}, {"_id": 0})

    @router.delete("/admin/offer-templates/{tid}")
    async def delete_template(tid: str, user: dict = Depends(get_crm_user)):
        _admin_only(user)
        res = await db.offer_templates.delete_one({"id": tid})
        if res.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Template non trovato")
        return {"ok": True}

    # ---- OFFERS ---- #
    @router.get("/admin/leads/{lead_id}/offers")
    async def lead_offers(lead_id: str, user: dict = Depends(get_crm_user)):
        await get_scoped_lead(db, lead_id, user)
        return await db.offers.find({"lead_id": lead_id}, {"_id": 0}).sort("created_at", -1).to_list(100)

    @router.post("/admin/leads/{lead_id}/offers", status_code=201)
    async def create_offer(lead_id: str, payload: dict, user: dict = Depends(get_crm_user)):
        lead = await get_scoped_lead(db, lead_id, user)
        tpl = await db.offer_templates.find_one({"id": payload.get("template_id")}, {"_id": 0})
        if not tpl:
            raise HTTPException(status_code=404, detail="Template non trovato")
        valid_until = (datetime.now(timezone.utc) + timedelta(days=int(tpl.get("validity_days") or 30))).date().isoformat()
        doc = _totals({
            "id": str(uuid.uuid4()), "number": await _next_number(), "lead_id": lead_id, "template_id": tpl["id"],
            "prospect_type": tpl["prospect_type"], "title": f"{tpl['name']} — {lead.get('company') or lead.get('name', '')}",
            "intro": _render(tpl.get("intro", ""), lead), "items": tpl.get("items", []),
            "discount_pct": tpl.get("discount_pct", 0), "vat_pct": tpl.get("vat_pct", 22), "currency": "EUR",
            "terms": tpl.get("terms", ""), "valid_until": valid_until, "status": "draft",
            "client_name": lead.get("name", ""), "client_email": lead.get("email", ""), "client_company": lead.get("company", ""),
            "public_token": secrets.token_urlsafe(24), "created_by": user.get("full_name") or user.get("username"),
            "created_at": now_iso(),
        })
        await db.offers.insert_one(doc)
        doc.pop("_id", None)
        await db.bookings.update_one({"id": lead_id}, {"$set": {"prospect_type": tpl["prospect_type"], "estimated_value": doc["total"]}})
        await log_activity(db, lead_id, "offer", f"Offerta {doc['number']} creata (bozza)", user, detail=f"{doc['total']:.2f} €")
        return doc

    @router.put("/admin/offers/{offer_id}")
    async def update_offer(offer_id: str, body: OfferUpdate, user: dict = Depends(get_crm_user)):
        o = await _get_offer(offer_id, user)
        if o["status"] == "accepted":
            raise HTTPException(status_code=400, detail="Offerta già accettata: non modificabile")
        patch = {k: v for k, v in body.model_dump().items() if v is not None}
        if "items" in patch:
            patch["items"] = [i if isinstance(i, dict) else i.model_dump() for i in patch["items"]]
        o.update(patch)
        _totals(o)
        await db.offers.update_one({"id": offer_id}, {"$set": {k: o[k] for k in list(patch) + ["subtotal", "discount", "taxable", "vat", "total"]}})
        await db.bookings.update_one({"id": o["lead_id"]}, {"$set": {"estimated_value": o["total"]}})
        return o

    @router.delete("/admin/offers/{offer_id}")
    async def delete_offer(offer_id: str, user: dict = Depends(get_crm_user)):
        o = await _get_offer(offer_id, user)
        await db.offers.delete_one({"id": offer_id})
        await log_activity(db, o["lead_id"], "offer", f"Offerta {o['number']} eliminata", user)
        return {"ok": True}

    @router.post("/admin/offers/{offer_id}/send")
    async def send_offer(offer_id: str, payload: dict, user: dict = Depends(get_crm_user)):
        o = await _get_offer(offer_id, user)
        link = f"{frontend_url.rstrip('/')}/offerta/{o['public_token']}"
        message = (payload or {}).get("message") or ""
        body = (
            f"<p>Ciao {escape(o['client_name'])},</p>"
            + (f"<p>{escape(message)}</p>" if message else "<p>come promesso, ecco la tua proposta VocalFitness.</p>")
            + f"<p><strong>{escape(o['title'])}</strong><br>Totale: <strong>{o['total']:.2f} €</strong> · valida fino al {o['valid_until']}</p>"
            + f'<p><a href="{link}" style="display:inline-block;background:#f59e0b;color:#0f172a;padding:12px 22px;border-radius:999px;'
              f'font-weight:700;text-decoration:none;">Apri la proposta</a></p>'
            + "<p>Dalla pagina puoi scaricarla in PDF e confermarla con un clic.</p><p>— Il Team VocalFitness</p>"
        )
        try:
            send_html_email(o["client_email"], f"La tua proposta VocalFitness {o['number']}", body)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Invio email fallito: {e}")
        await db.offers.update_one({"id": offer_id}, {"$set": {"status": "sent" if o["status"] in ("draft", "sent") else o["status"], "sent_at": now_iso()}})
        lead = await db.bookings.find_one({"id": o["lead_id"]}, {"_id": 0, "status": 1})
        if norm_stage(lead.get("status")) in ("new", "contacted", "call_scheduled"):
            await db.bookings.update_one({"id": o["lead_id"]}, {"$set": {"status": "offer_sent"}})
        await mark_action(db, o["lead_id"], "offer_sent", user)
        await log_activity(db, o["lead_id"], "offer_sent", f"Offerta {o['number']} inviata", user, detail=f"{o['total']:.2f} € · {link}")
        return {"sent": True, "link": link}

    # ---- PUBLIC ---- #
    async def _public(token: str) -> dict:
        o = await db.offers.find_one({"public_token": token}, {"_id": 0})
        if not o or o["status"] == "draft":
            raise HTTPException(status_code=404, detail="Proposta non trovata")
        return o

    def _notify_team(o: dict, subject: str, text: str):
        recipients = o.get("_notify", [])
        threading.Thread(target=lambda: [safe_send(r, subject, text) for r in recipients], daemon=True).start()

    async def _team_emails(lead_id: str) -> list:
        lead = await db.bookings.find_one({"id": lead_id}, {"_id": 0, "owner_id": 1})
        ids = [lead.get("owner_id")] if lead and lead.get("owner_id") else []
        users = await db.users.find({"$or": [{"role": "admin"}, {"id": {"$in": ids}}]}, {"_id": 0, "email": 1}).to_list(20)
        return list({u["email"] for u in users if u.get("email")})

    @router.get("/offers/public/{token}")
    async def public_offer(token: str):
        o = await _public(token)
        if o["status"] == "sent":
            await db.offers.update_one({"id": o["id"]}, {"$set": {"status": "viewed", "viewed_at": now_iso()}})
            await mark_action(db, o["lead_id"], "offer_viewed")
            await log_activity(db, o["lead_id"], "offer_viewed", f"Offerta {o['number']} aperta dal cliente")
            o["status"] = "viewed"
        return {k: v for k, v in o.items() if k in PUBLIC_FIELDS}

    @router.post("/offers/public/{token}/accept")
    async def accept_offer(token: str, body: AcceptBody):
        o = await _public(token)
        if o["status"] in ("accepted", "declined"):
            raise HTTPException(status_code=400, detail="Proposta già chiusa")
        if o.get("valid_until") and o["valid_until"] < datetime.now(timezone.utc).date().isoformat():
            raise HTTPException(status_code=400, detail="Proposta scaduta: contattaci per rinnovarla")
        await db.offers.update_one({"id": o["id"]}, {"$set": {"status": "accepted", "accepted_at": now_iso(), "accepted_name": body.name.strip()}})
        await db.bookings.update_one({"id": o["lead_id"]}, {"$set": {"status": "won"}})
        await mark_action(db, o["lead_id"], "offer_accepted")
        await log_activity(db, o["lead_id"], "offer_accepted", f"Offerta {o['number']} ACCETTATA da {body.name.strip()}", detail=f"{o['total']:.2f} €")
        o["_notify"] = await _team_emails(o["lead_id"])
        _notify_team(o, f"Offerta {o['number']} accettata", f"<p><strong>{escape(body.name)}</strong> ha accettato l'offerta <strong>{escape(o['title'])}</strong> ({o['total']:.2f} €).</p>")
        return {"ok": True, "status": "accepted"}

    @router.post("/offers/public/{token}/decline")
    async def decline_offer(token: str, body: DeclineBody):
        o = await _public(token)
        if o["status"] in ("accepted", "declined"):
            raise HTTPException(status_code=400, detail="Proposta già chiusa")
        await db.offers.update_one({"id": o["id"]}, {"$set": {"status": "declined", "declined_at": now_iso(), "decline_reason": body.reason[:500]}})
        await db.bookings.update_one({"id": o["lead_id"]}, {"$set": {"status": "negotiation"}})
        await log_activity(db, o["lead_id"], "offer_declined", f"Offerta {o['number']} rifiutata dal cliente", detail=body.reason[:500])
        o["_notify"] = await _team_emails(o["lead_id"])
        _notify_team(o, f"Offerta {o['number']} rifiutata", f"<p>Il cliente ha rifiutato l'offerta <strong>{escape(o['title'])}</strong>.</p><p>Motivo: {escape(body.reason) or '—'}</p>")
        return {"ok": True, "status": "declined"}

    return router
