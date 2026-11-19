"""Resource registry API: access map, gated lesson bundles, admin CRUD."""
import re
from pathlib import Path
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field

from utils.resource_registry import ACCESS_TYPES, parse_dt

BUNDLES_DIR = Path(__file__).resolve().parent.parent / "protected_bundles"
AUDIO_DIRS = {"lesson-connected-speech": Path(__file__).resolve().parent.parent / "lesson_audio" / "connected-speech"}
_AUDIO_RE = re.compile(r"^[a-z0-9]{2,8}-(nat|slow)\.mp3$")
_ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{1,60}$")


class ResourceIn(BaseModel):
    label: str = Field(..., min_length=1, max_length=120)
    kind: str = Field("tool", max_length=30)
    path: str = Field("", max_length=200)
    access: Literal[ACCESS_TYPES] = "premium"  # type: ignore[valid-type]
    roles: List[str] = []
    upsell_roles: List[str] = []
    slug: str = Field("", max_length=80)
    ends_at: str = Field("", max_length=40)
    lecture_grant: bool = False
    active: bool = True


def build_resources_router(registry, get_admin_user, get_optional_user) -> APIRouter:
    router = APIRouter()

    @router.get("/resources/access")
    async def access_map(user: Optional[dict] = Depends(get_optional_user)):
        return await registry.access_map(user)

    @router.get("/resources/mine")
    async def mine(user: Optional[dict] = Depends(get_optional_user)):
        """Dashboard list: every registered resource the user can open or is offered (cards live inside the library)."""
        out = []
        for rid, r in (await registry.all()).items():
            if r.get("kind") == "card":
                continue
            st = registry.status(r, user)
            if st != "closed":
                out.append({"id": rid, "label": r.get("label", rid), "kind": r.get("kind", "tool"), "path": r.get("path", ""), "status": st})
        order = {"library": 0, "tool": 1, "lesson": 2, "lecture": 3}
        return sorted(out, key=lambda x: (order.get(x["kind"], 9), x["id"] != "lesson-vowels", x["label"]))

    @router.get("/resources/{resource_id}/bundle")
    async def bundle(resource_id: str, user: Optional[dict] = Depends(get_optional_user)):
        res = (await registry.all()).get(resource_id)
        if not res or not res.get("bundle"):
            raise HTTPException(404, "Risorsa non trovata")
        if not registry.allowed(res, user):
            raise HTTPException(403, "Contenuto riservato agli abbonati")
        f = BUNDLES_DIR / Path(res["bundle"]).name
        if not f.is_file():
            raise HTTPException(404, "Contenuto non disponibile")
        return Response(f.read_bytes(), media_type="application/javascript", headers={"Cache-Control": "private, no-store"})

    @router.get("/resources/{resource_id}/audio/{name}")
    async def lesson_audio(resource_id: str, name: str, user: Optional[dict] = Depends(get_optional_user)):
        res = (await registry.all()).get(resource_id)
        folder = AUDIO_DIRS.get(resource_id)
        if not res or not folder or not _AUDIO_RE.match(name):
            raise HTTPException(404, "Audio non trovato")
        if not registry.allowed(res, user):
            raise HTTPException(403, "Contenuto riservato agli abbonati")
        f = folder / name
        if not f.is_file():
            raise HTTPException(404, "Audio non trovato")
        return Response(f.read_bytes(), media_type="audio/mpeg", headers={"Cache-Control": "private, max-age=3600"})

    @router.get("/admin/resource-registry")
    async def list_resources(_: dict = Depends(get_admin_user)):
        return sorted((await registry.all()).values(), key=lambda r: (not r.get("builtin"), r["id"]))

    @router.put("/admin/resource-registry/{resource_id}")
    async def upsert_resource(resource_id: str, body: ResourceIn, _: dict = Depends(get_admin_user)):
        if not _ID_RE.match(resource_id):
            raise HTTPException(400, "Identificativo non valido (minuscole, numeri, trattini)")
        data = body.model_dump()
        if data["ends_at"] and not parse_dt(data["ends_at"]):
            raise HTTPException(400, "Data di fine non valida")
        data["ends_at"] = parse_dt(data["ends_at"]).isoformat() if data["ends_at"] else ""
        prev = (await registry.all()).get(resource_id) or {}
        # A simulated end date stays simulated unless the admin consciously sets a different real one.
        same = lambda a, b: bool(a and b) and a.replace(second=0, microsecond=0) == b.replace(second=0, microsecond=0)  # noqa: E731
        data["simulated"] = bool(prev.get("simulated") and same(parse_dt(prev.get("ends_at")), parse_dt(data["ends_at"])))
        await registry.coll.update_one({"id": resource_id}, {"$set": {"id": resource_id, **data}, "$setOnInsert": {"builtin": False}}, upsert=True)
        registry.invalidate()
        return (await registry.all())[resource_id]

    @router.delete("/admin/resource-registry/{resource_id}")
    async def delete_resource(resource_id: str, _: dict = Depends(get_admin_user)):
        res = (await registry.all()).get(resource_id)
        if not res:
            raise HTTPException(404, "Risorsa non trovata")
        if res.get("builtin"):
            raise HTTPException(400, "Le risorse di sistema si disattivano, non si eliminano")
        await registry.coll.delete_one({"id": resource_id})
        registry.invalidate()
        return {"success": True}

    return router
