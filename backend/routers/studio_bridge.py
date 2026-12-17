"""Preview → production bridge for one Studio card.

Export (preview): a self-contained JSON bundle with the card's Studio content (texts, audio, images,
verification states) AND the bytes of every referenced file, each with its SHA-256.
Import (production): dry-run first (diff + checks, writes nothing), then apply: files are written and
read back to verify their hash, the previous card values are backed up, and one click restores them.
"""
import asyncio
import base64
import hashlib
import json
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response

from storage_helper import guess_content_type as guess_mime
from utils import studio_model as sm

FORMAT = "vf-studio-card/1"
FIELDS = ["displayIpa", "displayIpaByDialect", "hotspots", "videoLesson", "examples", "dialects", "exampleSentences", "mnemonic", "commonWords", "pronunciationGuide", "audio", "assets", "studio"]
PREFIX = "/api/uploads/"


def _urls(obj, out: set) -> set:
    if isinstance(obj, str) and obj.startswith(PREFIX):
        out.add(obj[len(PREFIX):].split("?")[0])
    elif isinstance(obj, dict):
        for v in obj.values():
            _urls(v, out)
    elif isinstance(obj, list):
        for v in obj:
            _urls(v, out)
    return out


def _sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


def build_studio_bridge_router(db, get_admin_user, emergent_put, emergent_get, uploads_dir) -> APIRouter:
    router = APIRouter()
    coll = db.phoneme_cards

    def read(path: str) -> Optional[bytes]:
        p = uploads_dir / path
        if p.is_file():
            return p.read_bytes()
        obj = emergent_get(path)
        return obj[0] if obj else None

    def write(path: str, data: bytes, mime: str) -> bool:
        p = uploads_dir / path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        emergent_put(path, data, mime)  # persistent copy; 409 "already exists" counts as success
        return read(path) == data

    @router.get("/admin/studio/{card_id}/export")
    async def export(card_id: str, admin: dict = Depends(get_admin_user)):
        doc = await coll.find_one({"id": card_id}, {"_id": 0})
        if not doc or not doc.get("studio"):
            raise HTTPException(404, "Scheda non trovata o non ancora aperta nello Studio")
        content = {k: doc.get(k) for k in FIELDS if k in doc}
        files, missing = {}, []
        for path in sorted(_urls(content, set())):
            data = await asyncio.to_thread(read, path)
            if data is None:
                missing.append(path)
                continue
            files[path] = {"b64": base64.b64encode(data).decode(), "sha256": _sha(data), "mime": guess_mime(path)}
        if missing:
            raise HTTPException(409, f"{len(missing)} file non trovati, esportazione annullata: {', '.join(missing[:3])}")
        bundle = {"format": FORMAT, "card_id": card_id, "exported_at": sm.now_iso(), "exported_by": admin.get("username"),
                  "summary": sm.summary(doc), "content": content, "files": files}
        name = f"studio_{card_id}_{bundle['exported_at'][:16].replace(':', '')}.json"
        return Response(json.dumps(bundle, ensure_ascii=False), media_type="application/json",
                        headers={"Content-Disposition": f'attachment; filename="{name}"'})

    @router.post("/admin/studio/import")
    async def import_card(file: UploadFile = File(...), dry_run: str = Form("1"), admin: dict = Depends(get_admin_user)):
        try:
            b = json.loads(await file.read())
        except Exception:
            raise HTTPException(400, "File non valido: non è un'esportazione dello Studio")
        if b.get("format") != FORMAT:
            raise HTTPException(400, "File non valido: formato sconosciuto")
        card_id, content, files = b["card_id"], b["content"], b.get("files") or {}
        cur = await coll.find_one({"id": card_id}, {"_id": 0})
        if not cur:
            raise HTTPException(404, f"La scheda {card_id} non esiste in questo ambiente")
        if not set(content) <= set(FIELDS):
            raise HTTPException(400, "Il file contiene campi non ammessi")
        decoded = {}
        for path, f in files.items():
            data = base64.b64decode(f["b64"])
            if _sha(data) != f["sha256"] or ".." in path or path.startswith("/"):
                raise HTTPException(400, f"File danneggiato nel pacchetto: {path}")
            decoded[path] = (data, f.get("mime") or "application/octet-stream")
        if _urls(content, set()) - set(decoded):
            raise HTTPException(400, "Il pacchetto non contiene tutti i file a cui la scheda fa riferimento")

        after = {**cur, **content}
        t_cur, t_new = cur.get("exampleSentences") or [], content.get("exampleSentences") or []
        diff = {
            "card_id": card_id, "exported_at": b["exported_at"], "exported_by": b.get("exported_by"),
            "before": sm.summary(cur) if cur.get("studio") else None, "after": sm.summary(after),
            "examples_changed": sum(1 for i, e in enumerate(t_new) if i >= len(t_cur) or sm.norm((t_cur[i] or {}).get("text")) != sm.norm(e.get("text"))),
            "mnemonic_changed": sm.norm((cur.get("mnemonic") or {}).get("phrase")) != sm.norm((content.get("mnemonic") or {}).get("phrase")),
            "words_before": len(cur.get("commonWords") or []), "words_after": len(content.get("commonWords") or []),
            "images_changed": [s["slot"] for s in sm.IMAGE_SLOTS if (cur.get("assets") or {}).get(s["slot"]) != (content.get("assets") or {}).get(s["slot"])],
            "files": len(decoded), "published": bool(cur.get("published")),
            "warning": "La scheda qui è stata modificata dopo l'esportazione: verrebbe sovrascritta." if (cur.get("updatedAt") or "") > b["exported_at"] else None,
        }
        if dry_run != "0":
            return {"dry_run": True, **diff}

        bad = [p for p, (data, mime) in decoded.items() if not await asyncio.to_thread(write, p, data, mime)]
        if bad:
            raise HTTPException(502, f"{len(bad)} file non verificati dopo la scrittura: import annullato, scheda non modificata")
        backup = {"card_id": card_id, "at": sm.now_iso(), "by": admin.get("username"), "reason": "studio-import",
                  "fields": {k: cur.get(k) for k in FIELDS}, "bundle_exported_at": b["exported_at"]}
        await db.phoneme_card_backups.insert_one(dict(backup))
        studio = {**(content.get("studio") or {}), "imported_from": {"exported_at": b["exported_at"], "at": sm.now_iso()}}
        await coll.update_one({"id": card_id}, {"$set": {**content, "studio": studio, "updatedAt": sm.now_iso(), "updatedBy": admin.get("username")}})
        final = await coll.find_one({"id": card_id}, {"_id": 0})
        return {"dry_run": False, **diff, "after": sm.summary(final), "files_verified": len(decoded), "backup_at": backup["at"]}

    @router.post("/admin/studio/{card_id}/restore-backup")
    async def restore(card_id: str, admin: dict = Depends(get_admin_user)):
        bk = await db.phoneme_card_backups.find_one({"card_id": card_id}, {"_id": 0}, sort=[("at", -1)])
        if not bk:
            raise HTTPException(404, "Nessun backup per questa scheda")
        fields = {k: v for k, v in bk["fields"].items() if v is not None}
        unset = {k: "" for k, v in bk["fields"].items() if v is None}
        ops = {"$set": {**fields, "updatedAt": sm.now_iso(), "updatedBy": admin.get("username")}}
        if unset:
            ops["$unset"] = unset
        await coll.update_one({"id": card_id}, ops)
        await db.phoneme_card_backups.delete_one({"card_id": card_id, "at": bk["at"]})
        return {"restored_from": bk["at"]}

    return router
