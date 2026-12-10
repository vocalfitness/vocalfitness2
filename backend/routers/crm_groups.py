"""CRM — user groups, resource links, group/individual broadcast, admin notifications.

Endpoints:
* ``GET/POST           /admin/groups``                 — list / create groups
* ``PUT/DELETE         /admin/groups/{group_id}``      — update / delete
* ``POST               /admin/groups/{group_id}/members`` — add/remove members
* ``GET                /admin/resources``              — linkable resources (folders, contents, phonemes, pages)
* ``POST               /admin/messages/broadcast``     — send to users and/or groups (optional resource link)
* ``GET                /admin/notifications``          — unread messages + new leads summary
* ``POST               /admin/notifications/leads-seen`` — mark current leads as seen
"""

from __future__ import annotations

import threading
import uuid
from datetime import datetime, timezone
from html import escape
from typing import Callable, List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

STAFF_ROLES = {"admin", "manager", "editor"}

SITE_PAGES = [
    {"id": "vocali-rp-us", "title": "Lezione: Vocali RP e General American", "link": "/lezioni/vocali-rp-us"},
    {"id": "consonanti-rp-us", "title": "Lezione: Consonanti RP e General American", "link": "/lezioni/consonanti-rp-us"},
    {"id": "phonemes", "title": "Libreria fonemi (LMS)", "link": "/lms/phonemes"},
    {"id": "risorse", "title": "Risorse didattiche", "link": "/risorse"},
    {"id": "level-test", "title": "Level Test — Scopri il tuo livello", "link": "/scopri-il-tuo-livello"},
    {"id": "speak-right-101", "title": "Speak Right 101", "link": "/speak-right-101"},
]


class GroupCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    description: str = ""
    color: str = "amber"
    member_ids: List[str] = []


class GroupUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    description: Optional[str] = None
    color: Optional[str] = None
    member_ids: Optional[List[str]] = None


class GroupMembersChange(BaseModel):
    user_ids: List[str]
    action: Literal["add", "remove"] = "add"


class ResourceRef(BaseModel):
    kind: Literal["content", "folder", "phoneme", "page"]
    id: str


class BroadcastCreate(BaseModel):
    user_ids: List[str] = []
    group_ids: List[str] = []
    content: str = ""
    content_html: str = ""
    message_type: str = "text"
    media_url: str = ""
    file_name: str = ""
    task_description: str = ""
    task_due_date: str = ""
    resource: Optional[ResourceRef] = None
    grant_access: bool = True


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _as_dt(value) -> Optional[datetime]:
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    if isinstance(value, str) and value:
        try:
            dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        except ValueError:
            return None
    return None


def build_crm_groups_router(
    db,
    get_admin_user: Callable,
    get_conversation_id: Callable[[str, str], str],
    send_notification_email: Callable,
    frontend_url: str,
) -> APIRouter:
    router = APIRouter()

    async def _group_out(g: dict) -> dict:
        g.pop("_id", None)
        g["member_count"] = len(g.get("member_ids", []))
        return g

    async def _valid_user_ids(ids: List[str]) -> List[str]:
        if not ids:
            return []
        docs = await db.users.find(
            {"id": {"$in": list(set(ids))}, "role": {"$nin": list(STAFF_ROLES)}}, {"_id": 0, "id": 1},
        ).to_list(5000)
        return [d["id"] for d in docs]

    # ---- GROUPS ---- #
    @router.get("/admin/groups")
    async def list_groups(admin: dict = Depends(get_admin_user)):
        groups = await db.user_groups.find({}, {"_id": 0}).sort("name", 1).to_list(500)
        return [await _group_out(g) for g in groups]

    @router.post("/admin/groups", status_code=201)
    async def create_group(body: GroupCreate, admin: dict = Depends(get_admin_user)):
        name = body.name.strip()
        if await db.user_groups.find_one({"name": {"$regex": f"^{_re_escape(name)}$", "$options": "i"}}):
            raise HTTPException(status_code=409, detail="Esiste già un gruppo con questo nome")
        doc = {
            "id": str(uuid.uuid4()),
            "name": name,
            "description": body.description.strip(),
            "color": body.color,
            "member_ids": await _valid_user_ids(body.member_ids),
            "created_at": _now_iso(),
            "updated_at": _now_iso(),
        }
        await db.user_groups.insert_one(doc)
        return await _group_out(doc)

    @router.put("/admin/groups/{group_id}")
    async def update_group(group_id: str, body: GroupUpdate, admin: dict = Depends(get_admin_user)):
        if not await db.user_groups.find_one({"id": group_id}):
            raise HTTPException(status_code=404, detail="Gruppo non trovato")
        patch = {k: v for k, v in body.model_dump().items() if v is not None}
        if "name" in patch:
            patch["name"] = patch["name"].strip()
            dup = await db.user_groups.find_one(
                {"name": {"$regex": f"^{_re_escape(patch['name'])}$", "$options": "i"}, "id": {"$ne": group_id}})
            if dup:
                raise HTTPException(status_code=409, detail="Esiste già un gruppo con questo nome")
        if "member_ids" in patch:
            patch["member_ids"] = await _valid_user_ids(patch["member_ids"])
        patch["updated_at"] = _now_iso()
        await db.user_groups.update_one({"id": group_id}, {"$set": patch})
        return await _group_out(await db.user_groups.find_one({"id": group_id}, {"_id": 0}))

    @router.post("/admin/groups/{group_id}/members")
    async def change_members(group_id: str, body: GroupMembersChange, admin: dict = Depends(get_admin_user)):
        if not await db.user_groups.find_one({"id": group_id}):
            raise HTTPException(status_code=404, detail="Gruppo non trovato")
        if body.action == "add":
            op = {"$addToSet": {"member_ids": {"$each": await _valid_user_ids(body.user_ids)}}}
        else:
            op = {"$pull": {"member_ids": {"$in": body.user_ids}}}
        await db.user_groups.update_one({"id": group_id}, {**op, "$set": {"updated_at": _now_iso()}})
        return await _group_out(await db.user_groups.find_one({"id": group_id}, {"_id": 0}))

    @router.delete("/admin/groups/{group_id}")
    async def delete_group(group_id: str, admin: dict = Depends(get_admin_user)):
        res = await db.user_groups.delete_one({"id": group_id})
        if res.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Gruppo non trovato")
        return {"ok": True}

    # ---- RESOURCES ---- #
    @router.get("/admin/resources")
    async def list_resources(admin: dict = Depends(get_admin_user)):
        return await _all_resources()

    async def _all_resources() -> list:
        folders = await db.folders.find({}, {"_id": 0, "id": 1, "name": 1, "is_public": 1}).sort("order", 1).to_list(1000)
        folder_map = {f["id"]: f["name"] for f in folders}
        contents = await db.member_content.find(
            {}, {"_id": 0, "id": 1, "title": 1, "content_type": 1, "folder_id": 1, "is_public": 1},
        ).sort("order", 1).to_list(2000)
        phonemes = await db.phoneme_cards.find(
            {"published": True}, {"_id": 0, "id": 1, "displayIpa": 1, "examples": 1},
        ).sort("order", 1).to_list(500)
        items = [
            {"kind": "folder", "id": f["id"], "title": f["name"], "subtitle": "Cartella",
             "is_public": f.get("is_public", True), "link": f"/area-clienti?cartella={f['id']}"}
            for f in folders
        ]
        items += [
            {"kind": "content", "id": c["id"], "title": c["title"],
             "subtitle": f"{(c.get('content_type') or '').upper()} · {folder_map.get(c.get('folder_id'), 'Senza cartella')}",
             "is_public": c.get("is_public", True), "link": f"/area-clienti?risorsa={c['id']}"}
            for c in contents
        ]
        items += [
            {"kind": "phoneme", "id": p["id"], "title": f"Scheda fonema {p.get('displayIpa', '')}",
             "subtitle": ", ".join((p.get("examples") or [])[:3]), "is_public": True, "link": f"/lms/phoneme/{p['id']}"}
            for p in phonemes
        ]
        items += [{"kind": "page", **p, "subtitle": "Pagina del sito", "is_public": True} for p in SITE_PAGES]
        return items

    # ---- GLOBAL SEARCH ---- #
    @router.get("/admin/search")
    async def global_search(q: str = "", admin: dict = Depends(get_admin_user)):
        q = q.strip()
        if len(q) < 2:
            return {"users": [], "groups": [], "leads": [], "resources": []}
        rx = {"$regex": _re_escape(q), "$options": "i"}
        users = await db.users.find(
            {"role": {"$nin": list(STAFF_ROLES)},
             "$or": [{"full_name": rx}, {"username": rx}, {"email": rx}, {"company_name": rx}, {"phone": rx}]},
            {"_id": 0, "id": 1, "full_name": 1, "username": 1, "email": 1, "company_name": 1, "role": 1},
        ).limit(8).to_list(8)
        groups = await db.user_groups.find(
            {"$or": [{"name": rx}, {"description": rx}]}, {"_id": 0, "id": 1, "name": 1, "member_ids": 1},
        ).limit(6).to_list(6)
        leads = await db.bookings.find(
            {"$or": [{"name": rx}, {"email": rx}, {"phone": rx}, {"company": rx}, {"motivation": rx}]},
            {"_id": 0, "id": 1, "name": 1, "email": 1, "source": 1, "status": 1, "created_at": 1},
        ).sort("created_at", -1).limit(6).to_list(6)
        low = q.lower()
        resources = [r for r in await _all_resources() if low in f"{r['title']} {r['subtitle']}".lower()][:8]
        return {
            "users": users,
            "groups": [{"id": g["id"], "name": g["name"], "member_count": len(g.get("member_ids", []))} for g in groups],
            "leads": leads,
            "resources": resources,
        }

    async def _resolve_resource(ref: ResourceRef) -> dict:
        if ref.kind == "folder":
            f = await db.folders.find_one({"id": ref.id}, {"_id": 0})
            if not f:
                raise HTTPException(status_code=404, detail="Cartella non trovata")
            return {"kind": "folder", "id": f["id"], "title": f["name"], "link": f"/area-clienti?cartella={f['id']}",
                    "is_public": f.get("is_public", True)}
        if ref.kind == "content":
            c = await db.member_content.find_one({"id": ref.id}, {"_id": 0})
            if not c:
                raise HTTPException(status_code=404, detail="Contenuto non trovato")
            return {"kind": "content", "id": c["id"], "title": c["title"], "link": f"/area-clienti?risorsa={c['id']}",
                    "is_public": c.get("is_public", True), "content_type": c.get("content_type", "")}
        if ref.kind == "phoneme":
            p = await db.phoneme_cards.find_one({"id": ref.id}, {"_id": 0, "id": 1, "displayIpa": 1})
            if not p:
                raise HTTPException(status_code=404, detail="Scheda fonema non trovata")
            return {"kind": "phoneme", "id": p["id"], "title": f"Scheda fonema {p.get('displayIpa', '')}",
                    "link": f"/lms/phoneme/{p['id']}", "is_public": True}
        page = next((p for p in SITE_PAGES if p["id"] == ref.id), None)
        if not page:
            raise HTTPException(status_code=404, detail="Pagina non trovata")
        return {"kind": "page", **page, "is_public": True}

    # ---- BROADCAST ---- #
    @router.post("/admin/messages/broadcast")
    async def broadcast(body: BroadcastCreate, admin: dict = Depends(get_admin_user)):
        if not (body.content.strip() or body.media_url or body.task_description or body.resource):
            raise HTTPException(status_code=400, detail="Messaggio vuoto")
        ids = set(body.user_ids)
        if body.group_ids:
            groups = await db.user_groups.find({"id": {"$in": body.group_ids}}, {"_id": 0, "member_ids": 1}).to_list(500)
            for g in groups:
                ids.update(g.get("member_ids", []))
        recipients = await db.users.find(
            {"id": {"$in": list(ids)}, "role": {"$nin": list(STAFF_ROLES)}},
            {"_id": 0, "id": 1, "email": 1, "full_name": 1, "username": 1, "role": 1},
        ).to_list(5000)
        if not recipients:
            raise HTTPException(status_code=400, detail="Nessun destinatario valido")

        resource = await _resolve_resource(body.resource) if body.resource else None
        recipient_ids = [r["id"] for r in recipients]
        if resource and body.grant_access and not resource["is_public"]:
            coll = db.folders if resource["kind"] == "folder" else db.member_content
            await coll.update_one({"id": resource["id"]}, {"$addToSet": {"assigned_users": {"$each": recipient_ids}}})

        admin_id = admin["id"]
        sender_name = admin.get("full_name") or admin.get("username", "Admin")
        broadcast_id = str(uuid.uuid4()) if len(recipients) > 1 or body.group_ids else ""
        message_type = "resource" if resource else body.message_type
        email_html = body.content_html or escape(body.content).replace("\n", "<br>")
        if resource:
            url = f"{frontend_url.rstrip('/')}{resource['link']}"
            email_html += (
                f'<br><br><a href="{escape(url)}" style="display:inline-block;background:#0f172a;color:#fff;'
                f'padding:10px 18px;border-radius:8px;text-decoration:none;">Apri la risorsa: {escape(resource["title"])}</a>'
            )

        docs = []
        now = datetime.now(timezone.utc)
        for r in recipients:
            docs.append({
                "id": str(uuid.uuid4()),
                "conversation_id": get_conversation_id(admin_id, r["id"]),
                "sender_id": admin_id,
                "sender_name": sender_name,
                "recipient_id": r["id"],
                "content": body.content,
                "content_html": body.content_html,
                "message_type": message_type,
                "media_url": body.media_url,
                "embed_code": "",
                "task_description": body.task_description,
                "task_due_date": body.task_due_date,
                "task_completed": False,
                "file_name": body.file_name,
                "resource_kind": resource["kind"] if resource else "",
                "resource_id": resource["id"] if resource else "",
                "resource_title": resource["title"] if resource else "",
                "resource_link": resource["link"] if resource else "",
                "broadcast_id": broadcast_id,
                "group_ids": body.group_ids,
                "read": False,
                "created_at": now,
            })
        await db.messages.insert_many(docs)
        for d in docs:
            d.pop("_id", None)

        preview = body.content or body.task_description or (resource["title"] if resource else f"Nuovo {message_type}")

        def _send_all():
            for r in recipients:
                send_notification_email(r.get("email", ""), sender_name, preview, message_type, email_html)

        threading.Thread(target=_send_all, daemon=True).start()

        return {
            "sent": len(docs),
            "lead_count": sum(1 for r in recipients if r.get("role") == "lead"),
            "access_granted": bool(resource and body.grant_access and not resource["is_public"]),
            "messages": docs,
        }

    # ---- NOTIFICATIONS ---- #
    @router.get("/admin/notifications")
    async def notifications(admin: dict = Depends(get_admin_user)):
        admin_id = admin["id"]
        pipeline = [
            {"$match": {"recipient_id": admin_id, "read": False}},
            {"$sort": {"created_at": -1}},
            {"$group": {"_id": "$sender_id", "count": {"$sum": 1}, "last": {"$first": "$$ROOT"}}},
            {"$sort": {"last.created_at": -1}},
        ]
        grouped = await db.messages.aggregate(pipeline).to_list(100)
        sender_ids = [g["_id"] for g in grouped]
        users = {u["id"]: u for u in await db.users.find(
            {"id": {"$in": sender_ids}}, {"_id": 0, "id": 1, "full_name": 1, "username": 1, "role": 1},
        ).to_list(100)}
        conversations = []
        for g in grouped:
            last, u = g["last"], users.get(g["_id"], {})
            created = _as_dt(last.get("created_at"))
            conversations.append({
                "user_id": g["_id"],
                "name": u.get("full_name") or u.get("username") or last.get("sender_name", "Utente"),
                "role": u.get("role", ""),
                "count": g["count"],
                "preview": (last.get("content") or last.get("task_description")
                            or (f"Risorsa: {last['resource_title']}" if last.get("resource_title") else f"[{last.get('message_type', 'messaggio')}]"))[:120],
                "created_at": created.isoformat() if created else None,
            })

        seen_at = _as_dt(admin.get("leads_seen_at")) or datetime.fromtimestamp(0, tz=timezone.utc)
        recent = await db.bookings.find(
            {}, {"_id": 0, "id": 1, "name": 1, "email": 1, "source": 1, "created_at": 1, "status": 1},
        ).sort("created_at", -1).limit(200).to_list(200)
        new_leads = []
        for b in recent:
            created = _as_dt(b.get("created_at"))
            if created and created > seen_at:
                new_leads.append({**b, "created_at": created.isoformat()})
        new_leads.sort(key=lambda b: b["created_at"], reverse=True)

        end_today = datetime.now(timezone.utc).replace(hour=23, minute=59, second=59).isoformat()
        tasks_due = await db.lead_tasks.find(
            {"done": False, "due_at": {"$ne": "", "$lte": end_today}, "assignee_id": {"$in": [admin_id, "", None]}},
            {"_id": 0, "id": 1, "lead_id": 1, "lead_name": 1, "title": 1, "due_at": 1},
        ).sort("due_at", 1).to_list(50)
        offer_events = await db.lead_activities.find(
            {"type": {"$in": ["offer_viewed", "offer_accepted", "offer_declined"]},
             "at": {"$gt": (_as_dt(admin.get("offers_seen_at")) or datetime.fromtimestamp(0, tz=timezone.utc)).isoformat()}},
            {"_id": 0, "id": 1, "lead_id": 1, "type": 1, "title": 1, "at": 1},
        ).sort("at", -1).to_list(20)

        class_events = await db.group_class_events.find(
            {"at": {"$gt": (_as_dt(admin.get("classes_seen_at")) or datetime.fromtimestamp(0, tz=timezone.utc)).isoformat()}},
            {"_id": 0, "id": 1, "type": 1, "title": 1, "at": 1, "class_id": 1},
        ).sort("at", -1).to_list(20)

        unread = sum(c["count"] for c in conversations)
        return {
            "unread_messages": unread,
            "conversations": conversations[:8],
            "new_leads_count": len(new_leads),
            "new_leads": new_leads[:6],
            "tasks_due_count": len(tasks_due),
            "tasks_due": tasks_due[:6],
            "offer_events": offer_events[:6],
            "class_events": class_events[:8],
            "total": unread + len(new_leads) + len(tasks_due) + len(offer_events) + len(class_events),
        }

    @router.post("/admin/notifications/leads-seen")
    async def leads_seen(what: str = "leads", admin: dict = Depends(get_admin_user)):
        fields = {"leads": ["leads_seen_at"], "offers": ["offers_seen_at"], "classes": ["classes_seen_at"],
                  "all": ["leads_seen_at", "offers_seen_at", "classes_seen_at"]}.get(what, ["leads_seen_at"])
        await db.users.update_one({"id": admin["id"]}, {"$set": {f: _now_iso() for f in fields}})
        return {"ok": True}

    return router


def _re_escape(s: str) -> str:
    import re
    return re.escape(s)
