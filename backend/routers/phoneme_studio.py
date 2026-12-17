"""Phoneme Studio — one linear flow per card: Testi → Audio → Immagini → Pubblica."""
import asyncio
import base64
import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, Body, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel

from utils import studio_model as sm
from utils.dialect_rule import ame_ipa, rp_ipa, word_dialects

AUDIO_EXT = {"mp3": "audio/mpeg", "wav": "audio/wav", "ogg": "audio/ogg", "m4a": "audio/mp4", "flac": "audio/flac", "aac": "audio/aac"}
TTS_ARGS = dict(uploads_dir=Path("/app/backend/uploads"), stability=0.42, similarity_boost=0.88, style=0.05, use_speaker_boost=True,
                model_id="eleven_multilingual_v2", output_format="mp3_44100_128")
IMG_EXT = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp"}


class Word(BaseModel):
    w: str
    ipa: str = ""
    orig: Optional[int] = None  # index before editing, so audio + verification follow the word


class Example(BaseModel):
    text: str
    highlights: List[str] = []


class Texts(BaseModel):
    examples: List[Example]
    mnemonic: str
    words: List[Word]
    guide: str = ""


class Mark(BaseModel):
    keys: List[str]
    state: str  # verified | redo


class Gen(BaseModel):
    keys: List[str]


class Extract(BaseModel):
    from_key: str
    start: float = 0.30
    end: float = 0.85
    duration: float = 0.6
    fade_out: float = 0.12
    install: bool = False


class ImgGen(BaseModel):
    prompt: str


def build_phoneme_studio_router(db, get_admin_user, emergent_put) -> APIRouter:
    router = APIRouter()
    coll = db.phoneme_cards

    async def load(card_id: str, init: bool = True) -> dict:
        doc = await coll.find_one({"id": card_id}, {"_id": 0})
        if not doc:
            raise HTTPException(404, "Scheda non trovata")
        if init and not doc.get("studio"):
            await coll.update_one({"id": card_id}, {"$set": sm.normalize_legacy(doc)})
            doc = await coll.find_one({"id": card_id}, {"_id": 0})
        return doc

    def settings() -> dict:
        return {"voice_AmE": sm.voice_for("AmE"), "voice_RP": sm.voice_for("RP"), "locked": True}

    def state(doc: dict) -> dict:
        g = doc.get("pronunciationGuide") or {}
        return {
            "card": {"id": doc["id"], "ipa": doc.get("ipa"), "displayIpa": doc.get("displayIpa"), "examples": doc.get("examples") or [],
                     "dialects": sm.card_dialects(doc), "published": bool(doc.get("published")),
                     "displayIpaByDialect": {d: (doc.get("displayIpaByDialect") or {}).get(d) or doc.get("displayIpa") or "" for d in sm.DIALECTS}},
            "texts": {"examples": [{"text": (e or {}).get("text") or "", "highlights": (e or {}).get("highlights") or []} for e in doc.get("exampleSentences") or []],
                      "mnemonic": (doc.get("mnemonic") or {}).get("phrase") or "",
                      "words": [{"w": (w or {}).get("w") or "", "ipa": (w or {}).get("ipa") or "",
                                 "dialects": word_dialects((w or {}).get("w") or "", doc.get("ipa") or "", sm.card_dialects(doc)),
                                 "ipa_ame": ame_ipa((w or {}).get("w") or "", doc.get("ipa") or ""),
                                 "rp": rp_ipa((w or {}).get("w") or "", doc.get("ipa") or "")} for w in doc.get("commonWords") or []],
                      "guide": g.get("body") or ""},
            "clips": sm.annotated(doc), "images": sm.images(doc), "summary": sm.summary(doc),
        }

    async def link(card_id: str, slot: dict, state_: str, url: Optional[str] = None, **extra):
        await coll.update_one({"id": card_id}, {"$set": {f"studio.clips.{slot['key']}": {
            "url": url if url is not None else slot["url"], "text": slot["text"], "state": state_, "at": sm.now_iso(), **extra}}})

    @router.get("/admin/studio/overview")
    async def overview(_: dict = Depends(get_admin_user)):
        docs = await coll.find({}, {"_id": 0}).sort([("order", 1), ("id", 1)]).to_list(500)
        cards = [{"id": d["id"], "displayIpa": d.get("displayIpa") or f"/{d.get('ipa')}/", "examples": d.get("examples") or [],
                  "published": bool(d.get("published")), "in_studio": bool(d.get("studio")), **sm.summary(d)} for d in docs]
        return {"cards": cards, "verified": sum(c["verified"] for c in cards), "total": len(cards)}

    @router.get("/admin/studio/settings")
    async def get_settings(_: dict = Depends(get_admin_user)):
        return settings()

    @router.post("/admin/studio/voice-test")
    async def voice_test(body: dict = Body(...), _: dict = Depends(get_admin_user)):
        from routers.elevenlabs import synthesize_and_store
        d = body.get("dialect") if body.get("dialect") in sm.DIALECTS else "AmE"
        text = sm.norm(body.get("text") or "cat")[:120]
        res = await asyncio.to_thread(synthesize_and_store, text=text, voice_id=sm.voice_for(d), emergent_put=emergent_put, **TTS_ARGS,
                                      filename_hint=f"voice-test_{d}")
        return {"url": res["relative_url"], "dialect": d, "text": text}

    @router.get("/admin/studio/{card_id}")
    async def get_card(card_id: str, _: dict = Depends(get_admin_user)):
        return state(await load(card_id))

    @router.put("/admin/studio/{card_id}/texts")
    async def put_texts(card_id: str, body: Texts, admin: dict = Depends(get_admin_user)):
        doc = await load(card_id)
        old_words, old_links = doc.get("commonWords") or [], (doc.get("studio") or {}).get("clips") or {}
        words, links = [], {k: v for k, v in old_links.items() if not k.startswith("word-")}
        for w in body.words:
            if not sm.norm(w.w):
                continue
            j = len(words)
            base = dict(old_words[w.orig]) if w.orig is not None and 0 <= w.orig < len(old_words) else {}
            words.append({**base, "w": sm.norm(w.w), "ipa": w.ipa.strip()})
            for d in sm.DIALECTS:
                if w.orig is not None and f"word-{w.orig}-{d}" in old_links:
                    links[f"word-{j}-{d}"] = old_links[f"word-{w.orig}-{d}"]
        old_ex = doc.get("exampleSentences") or []
        examples = [{**(old_ex[i] if i < len(old_ex) else {}), "text": sm.norm(e.text), "highlights": [h.strip() for h in e.highlights if h.strip()]}
                    for i, e in enumerate(body.examples)]
        await coll.update_one({"id": card_id}, {"$set": {
            "exampleSentences": examples, "mnemonic.phrase": sm.norm(body.mnemonic), "commonWords": words,
            "pronunciationGuide.body": body.guide.strip(), "studio.clips": links,
            "updatedAt": sm.now_iso(), "updatedBy": admin.get("username")}})
        return state(await load(card_id))

    @router.put("/admin/studio/{card_id}/identity")
    async def put_identity(card_id: str, body: dict = Body(...), admin: dict = Depends(get_admin_user)):
        doc = await load(card_id)
        sym = {}
        for d in sm.DIALECTS:
            v = ((body.get("displayIpaByDialect") or {}).get(d) or "").strip().strip("/").strip()
            if v:
                sym[d] = f"/{v}/"
        if not sym:
            raise HTTPException(422, "Scrivi almeno un simbolo")
        await coll.update_one({"id": card_id}, {"$set": {"displayIpaByDialect": sym, "updatedAt": sm.now_iso(), "updatedBy": admin.get("username")}})
        return state(await load(card_id))

    @router.post("/admin/studio/{card_id}/clips/mark")
    async def mark(card_id: str, body: Mark, _: dict = Depends(get_admin_user)):
        if body.state not in ("verified", "redo"):
            raise HTTPException(400, "Stato non valido")
        doc = await load(card_id)
        by_key = {s["key"]: s for s in sm.slots(doc)}
        for k in body.keys:
            if k in by_key and by_key[k]["url"]:
                await link(card_id, by_key[k], body.state)
        return state(await load(card_id))

    @router.post("/admin/studio/{card_id}/clips/generate")
    async def generate(card_id: str, body: Gen, _: dict = Depends(get_admin_user)):
        from routers.elevenlabs import synthesize_and_store
        doc = await load(card_id)
        by_key = {s["key"]: s for s in sm.slots(doc)}
        errors = []
        for k in body.keys[:6]:
            s = by_key.get(k)
            if not s:
                continue
            try:
                res = await asyncio.to_thread(
                    synthesize_and_store, text=s["text"], voice_id=sm.voice_for(s["dialect"]), emergent_put=emergent_put, **TTS_ARGS,
                    filename_hint=f"{card_id}_{k}", ipa_phoneme=s["text"] if s["group"] == "isolated" else None)
                url = res["relative_url"]
                cur = await coll.find_one({"id": card_id}, {"_id": 0})
                await coll.update_one({"id": card_id}, {"$set": sm.set_slot_url(cur, k, url)})
                await link(card_id, s, "verified", url)
            except Exception as exc:  # noqa: BLE001 — one bad clip must not stop the others
                errors.append({"key": k, "error": str(exc)[:200]})
        return {**state(await load(card_id)), "errors": errors}

    jobs = db.studio_jobs

    def credit_error(exc: Exception) -> str:
        t = str(exc).lower()
        if any(k in t for k in ("quota", "credit", "insufficient", "exceeds your", "payment_required", "status_code: 402")):
            return "Crediti ElevenLabs esauriti"
        return re.sub(r"<[^>]+>", " ", str(exc)).strip()[:160] or "Generazione non riuscita"

    async def run_job(job_id: str, card_id: str, keys: list):
        from routers.elevenlabs import synthesize_and_store
        for k in keys:
            doc = await coll.find_one({"id": card_id}, {"_id": 0})
            s = {x["key"]: x for x in sm.slots(doc)}.get(k)
            if not s or s["group"] == "isolated":
                await jobs.update_one({"id": job_id}, {"$inc": {"done": 1}, "$push": {"errors": {"key": k, "error": "Saltato"}}})
                continue
            vid = sm.voice_for(s["dialect"])
            try:
                res = await asyncio.to_thread(synthesize_and_store, text=s["text"], voice_id=vid, emergent_put=emergent_put, **TTS_ARGS,
                                              filename_hint=f"{card_id}_{k}")
            except Exception as exc:  # noqa: BLE001
                err = credit_error(exc)
                await jobs.update_one({"id": job_id}, {"$inc": {"done": 1}, "$push": {"errors": {"key": k, "error": err}}})
                if err == "Crediti ElevenLabs esauriti":
                    await jobs.update_one({"id": job_id}, {"$set": {"state": "stopped", "message": err, "ended_at": sm.now_iso()}})
                    return
                continue
            url = res["relative_url"]
            cur = await coll.find_one({"id": card_id}, {"_id": 0})
            await coll.update_one({"id": card_id}, {"$set": sm.set_slot_url(cur, k, url)})
            await link(card_id, s, "unverified", url, source="tts", voice=sm.VOICE_PREFIX.get(vid[:8], vid), model=res.get("model_id"))
            await jobs.update_one({"id": job_id}, {"$inc": {"done": 1, "chars": len(s["text"])}})
        await jobs.update_one({"id": job_id}, {"$set": {"state": "done", "ended_at": sm.now_iso()}})

    @router.post("/admin/studio/{card_id}/clips/generate-job")
    async def generate_job(card_id: str, body: Gen, _: dict = Depends(get_admin_user)):
        doc = await load(card_id)
        valid = {x["key"] for x in sm.slots(doc) if x["group"] != "isolated"}
        keys = [k for k in dict.fromkeys(body.keys) if k in valid]
        if not keys:
            raise HTTPException(422, "Niente da generare: il fonema isolato si registra o si ritaglia")
        if await jobs.find_one({"card_id": card_id, "state": "running"}):
            raise HTTPException(409, "C'è già una generazione in corso su questa scheda")
        job = {"id": uuid.uuid4().hex, "card_id": card_id, "keys": keys, "total": len(keys), "done": 0, "chars": 0, "errors": [],
               "state": "running", "created_at": sm.now_iso()}
        await jobs.insert_one(dict(job))
        asyncio.create_task(run_job(job["id"], card_id, keys))
        job.pop("_id", None)
        return job

    def doc_url_is_hand(doc: dict, key: str) -> bool:
        url = next((x["url"] for x in sm.slots(doc) if x["key"] == key), "")
        return bool(url) and not sm.is_tts(url)

    @router.post("/admin/studio/{card_id}/isolated/{dialect}/extract-hd")
    async def extract_hd(card_id: str, dialect: str, force: bool = False, _: dict = Depends(get_admin_user)):
        from routers.shadowing import tts_audio
        from utils.hd_carriers import CARRIERS, kind_for, span
        from utils.hd_extract import cut
        from utils.prosody_align import AlignerError, align_phones
        doc = await load(card_id)
        if dialect not in sm.card_dialects(doc) or card_id not in CARRIERS:
            raise HTTPException(422, "Nessuna parola h_d prevista per questa scheda o dialetto")
        key = f"isolated-{dialect}"
        cur = ((doc.get("studio") or {}).get("clips") or {}).get(key) or {}
        hand = cur.get("source") in ("recorded", "upload") or (not cur and doc_url_is_hand(doc, key))
        if hand and not force:
            raise HTTPException(409, "Il fonema isolato è registrato a mano: non lo sostituisco")
        word, prons, keep = CARRIERS[card_id]
        try:
            mp3 = await asyncio.to_thread(tts_audio, f"{word[0].upper()}{word[1:]}.", "US" if dialect == "AmE" else "UK")
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(502, credit_error(exc))
        try:
            res = await align_phones(mp3, [prons[dialect]], strict=True)
        except AlignerError as exc:
            raise HTTPException(502, str(exc))
        sp = span(res["words"][0]["phones"], keep)
        if not sp:
            raise HTTPException(502, "L'allineatore non ha trovato il fonema nella parola: riprova")
        kind, target = kind_for(card_id, dialect)
        out = await asyncio.to_thread(cut, mp3, "mp3", sp[0], sp[1], sp[2], kind, target)
        name = f"isolated-hd/{card_id}_{dialect}_{word.replace(chr(39), '')}_{int(datetime.now(timezone.utc).timestamp())}.wav"
        if not emergent_put(name, out["wav"], "audio/wav"):
            raise HTTPException(502, "Salvataggio del file non riuscito")
        url = f"/api/uploads/{name}"
        await coll.update_one({"id": card_id}, {"$set": sm.set_slot_url(doc, key, url)})
        s = {x["key"]: x for x in sm.slots(await load(card_id))}[key]
        await link(card_id, s, "unverified" if out["stop"] else "verified", url, source="extracted",
                   voice="Steve Dapper US" if dialect == "AmE" else "George", model="eleven_v4" if dialect == "AmE" else "eleven_multilingual_v2",
                   extracted={"from": word, "method": "h_d", "aligned": out["aligned"], "label": "ritagliato (da verificare)" if out["stop"] else "ritagliato"})
        return state(await load(card_id))

    @router.get("/admin/studio-jobs/{job_id}")
    async def job_status(job_id: str, _: dict = Depends(get_admin_user)):
        job = await jobs.find_one({"id": job_id}, {"_id": 0})
        if not job:
            raise HTTPException(404, "Generazione non trovata")
        if job["state"] == "running" and job["created_at"] < (datetime.now(timezone.utc) - timedelta(minutes=30)).isoformat():
            job["state"], job["message"] = "stopped", "Interrotta (riavvio del server): riprova sulle righe rimaste"
        return {**job, "card": state(await load(job["card_id"])) if job["state"] != "running" else None}

    @router.get("/admin/studio-audit/voices")
    async def voice_audit(_: dict = Depends(get_admin_user)):
        out = []
        async for doc in coll.find({"published": True, "id": {"$nin": list(sm.AME_VARIANTS_ON_HOLD)}}, {"_id": 0}).sort("order", 1):
            pub = sm.public_filter(dict(doc)) if doc.get("studio") else doc
            clips = sm.annotated(pub)
            bad = [{k: c[k] for k in ("key", "label", "dialect", "voice", "model", "made_at", "url")} for c in clips if c["url"] and not c["compliant"]]
            silent = [c["key"] for c in clips if not c["url"]]
            out.append({"id": doc["id"], "ipa": doc.get("ipa"), "to_redo": bad, "silent_if_strict": silent})
        return {"cards": out, "cards_with_silent": sum(1 for c in out if c["silent_if_strict"])}

    @router.post("/admin/studio/{card_id}/clips/{key}/extract")
    async def extract_clip(card_id: str, key: str, body: Extract, _: dict = Depends(get_admin_user)):
        """Isolated phoneme = vowel extracted from a word of the same voice (standard procedure)."""
        from storage_helper import get_object
        from utils.vowel_extract import deterding, extract
        doc = await load(card_id)
        by_key = {x["key"]: x for x in sm.slots(doc)}
        s, src = by_key.get(key), by_key.get(body.from_key)
        if not s or s["group"] != "isolated" or not src or not src["url"] or src["dialect"] != s["dialect"]:
            raise HTTPException(400, "Serve un fonema isolato e una parola con audio dello stesso dialetto")
        path = src["url"][len("/api/uploads/"):]
        local = Path("/app/backend/uploads") / path
        raw = local.read_bytes() if local.is_file() else (get_object(path) or (None,))[0]
        if not raw:
            raise HTTPException(404, "Audio della parola non trovato")
        r = await asyncio.to_thread(extract, raw, path.rsplit(".", 1)[-1], body.start, body.end, body.duration, 0.02, body.fade_out)
        url = await put(r["wav"], "audio/wav", f"studio/extracted/{card_id}_{key}_{uuid.uuid4().hex[:8]}.wav")
        ref = deterding(doc.get("ipa") or "")
        info = {"from": src["label"], "from_key": body.from_key, "f1": r["f1"], "f2": r["f2"], "duration": r["duration"],
                "ref": {"f1": ref[0], "f2": ref[1], "source": "Deterding 1997, RP maschile"} if ref and s["dialect"] == "RP" else None}
        if body.install:
            cur = await coll.find_one({"id": card_id}, {"_id": 0})
            await coll.update_one({"id": card_id}, {"$set": sm.set_slot_url(cur, key, url)})
            await link(card_id, s, "verified", url, source="extracted", extracted=info)
            return {**state(await load(card_id)), "candidate": {"url": url, **info}}
        return {"candidate": {"url": url, **info}}

    @router.post("/admin/studio/{card_id}/clips/{key}/upload")
    async def upload_clip(card_id: str, key: str, file: UploadFile = File(...), _: dict = Depends(get_admin_user)):
        doc = await load(card_id)
        s = {x["key"]: x for x in sm.slots(doc)}.get(key)
        if not s:
            raise HTTPException(404, "Testo non trovato")
        url = await store(file, AUDIO_EXT, f"manual/{card_id}_{key}", 8)
        await coll.update_one({"id": card_id}, {"$set": sm.set_slot_url(doc, key, url)})
        await link(card_id, s, "verified", url, source="recorded", voice="registrazione di Steve", model="—")
        return state(await load(card_id))

    async def store(file: UploadFile, allowed: dict, stem: str, max_mb: int) -> str:
        raw = await file.read()
        ext = (file.filename or "").rsplit(".", 1)[-1].lower()
        if ext not in allowed:
            raise HTTPException(415, f"Formato non supportato: .{ext}")
        if not raw or len(raw) > max_mb * 1024 * 1024:
            raise HTTPException(413, f"File vuoto o oltre {max_mb} MB")
        return await put(raw, allowed[ext], f"{stem}_{uuid.uuid4().hex[:8]}.{ext}")

    async def put(raw: bytes, mime: str, name: str) -> str:
        name = re.sub(r"[^a-zA-Z0-9_./-]+", "_", name)
        if not await asyncio.to_thread(emergent_put, name, raw, mime):
            raise HTTPException(502, "Salvataggio file non riuscito, riprova")
        return f"/api/uploads/{name}"

    def check_slot(slot: str):
        if slot not in {s["slot"] for s in sm.IMAGE_SLOTS}:
            raise HTTPException(404, "Posto immagine non valido")

    @router.post("/admin/studio/{card_id}/images/{slot}/upload")
    async def upload_image(card_id: str, slot: str, file: UploadFile = File(...), _: dict = Depends(get_admin_user)):
        check_slot(slot)
        await load(card_id)
        url = await store(file, IMG_EXT, f"studio/{card_id}_{slot}", 10)
        await coll.update_one({"id": card_id}, {"$set": {f"assets.{slot}": url, "updatedAt": sm.now_iso()}})
        return state(await load(card_id))

    @router.post("/admin/studio/{card_id}/images/{slot}/generate")
    async def generate_image(card_id: str, slot: str, body: ImgGen, _: dict = Depends(get_admin_user)):
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        check_slot(slot)
        await load(card_id)
        chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"studio-{card_id}-{uuid.uuid4().hex[:6]}",
                       system_message="You create clean, accurate educational phonetics illustrations.")
        chat.with_model("gemini", "gemini-3.1-flash-image-preview").with_params(modalities=["image", "text"])
        try:
            _, imgs = await chat.send_message_multimodal_response(UserMessage(text=body.prompt))
        except Exception as exc:  # noqa: BLE001
            raise HTTPException(502, f"Generazione non riuscita: {str(exc)[:150]}")
        if not imgs:
            raise HTTPException(502, "L'AI non ha restituito un'immagine, riprova con un'altra descrizione")
        mime = imgs[0].get("mime_type") or "image/png"
        url = await put(base64.b64decode(imgs[0]["data"]), mime, f"studio/{card_id}_{slot}_ai_{uuid.uuid4().hex[:8]}.{mime.split('/')[-1]}")
        await coll.update_one({"id": card_id}, {"$set": {f"assets.{slot}": url, "updatedAt": sm.now_iso()}})
        return state(await load(card_id))

    @router.delete("/admin/studio/{card_id}/images/{slot}")
    async def remove_image(card_id: str, slot: str, _: dict = Depends(get_admin_user)):
        check_slot(slot)
        await coll.update_one({"id": card_id}, {"$set": {f"assets.{slot}": "", "updatedAt": sm.now_iso()}})
        return state(await load(card_id))

    @router.post("/admin/studio/{card_id}/publish")
    async def publish(card_id: str, body: dict = Body(...), admin: dict = Depends(get_admin_user)):
        doc = await load(card_id)
        want = bool(body.get("published"))
        if want and card_id in sm.AME_VARIANTS_ON_HOLD:
            raise HTTPException(409, "Variante americana sospesa: il simbolo AmE si mostra sulla scheda originale")
        if want and not sm.summary(doc)["ready"]:
            raise HTTPException(409, "La scheda non è pronta: " + "; ".join(sm.summary(doc)["blockers"]))
        await coll.update_one({"id": card_id}, {"$set": {"published": want, "updatedAt": sm.now_iso(), "updatedBy": admin.get("username")}})
        return state(await load(card_id))

    return router
