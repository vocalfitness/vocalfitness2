"""Admin: move every card's hotspots onto the shared rest-position header image, with backup + restore."""
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException

from utils.rest_hotspots import CONS, consonant_hotspots, vowel_hotspots

IPA_ALIAS = {"r": "ɹ"}


def build_hotspot_layout_router(db, get_admin_user):
    router = APIRouter(prefix="/admin/phonemes/hotspot-layout")
    backups = db.phoneme_hotspot_backups

    @router.get("/status")
    async def status(admin: dict = Depends(get_admin_user)):
        rows = await backups.find({}, {"_id": 0, "cards": 0}).sort("created_at", -1).to_list(20)
        return {"backups": rows}

    @router.post("/apply")
    async def apply(admin: dict = Depends(get_admin_user)):
        cards = await db.phoneme_cards.find({}, {"_id": 0, "id": 1, "ipa": 1, "category": 1, "voicing": 1, "hotspots": 1, "hotspots_locked": 1}).to_list(500)
        batch_id = uuid.uuid4().hex[:12]
        await backups.insert_one({
            "batch_id": batch_id, "created_at": datetime.now(timezone.utc).isoformat(),
            "created_by": admin.get("username") or admin.get("email"), "count": len(cards), "restored_at": None,
            "cards": [{"id": c["id"], "hotspots": c.get("hotspots") or [], "hotspots_locked": bool(c.get("hotspots_locked"))} for c in cards],
        })
        moved = 0
        for c in cards:
            if c["id"] in CONS:
                ipa = (c.get("ipa") or "").strip("/")
                canon = await db.canonical_phonemes.find_one({"dialect": "RP", "ipa": IPA_ALIAS.get(ipa, ipa)}, {"_id": 0}) or {}
                canon["voicing"] = c.get("voicing") or canon.get("voicing")
                hs = consonant_hotspots(c["id"], ipa, canon)
            elif c.get("category") in ("vowel", "diphthong"):
                hs = vowel_hotspots(c.get("hotspots"))
            else:
                continue
            await db.phoneme_cards.update_one({"id": c["id"]}, {"$set": {"hotspots": hs, "hotspots_locked": True}})
            moved += 1
        return {"batch_id": batch_id, "moved": moved, "total": len(cards)}

    @router.post("/restore")
    async def restore(payload: Optional[dict] = Body(None), admin: dict = Depends(get_admin_user)):
        batch_id = (payload or {}).get("batch_id")
        q = {"batch_id": batch_id} if batch_id else {}
        # default: the oldest save = the coordinates from before the first apply
        b = await backups.find_one(q, sort=[("created_at", 1)])
        if not b:
            raise HTTPException(404, "Nessun salvataggio da ripristinare")
        for c in b["cards"]:
            await db.phoneme_cards.update_one({"id": c["id"]}, {"$set": {"hotspots": c["hotspots"], "hotspots_locked": c["hotspots_locked"]}})
        await backups.update_one({"_id": b["_id"]}, {"$set": {"restored_at": datetime.now(timezone.utc).isoformat()}})
        return {"batch_id": b["batch_id"], "restored": len(b["cards"])}

    return router
