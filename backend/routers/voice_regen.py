"""Mass regeneration of retired-voice clips, in waves, with per-clip backup + restore."""
import asyncio
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import APIRouter, Body, Depends, HTTPException
from pydantic import BaseModel

from utils import studio_model as sm

WAVES = {1: "Test di livello", 2: "Vocali core", 3: "Consonanti", 4: "Varianti -ame e resto"}
STALE = timedelta(minutes=5)


def retired_tokens() -> list:
    return [t for t in (os.environ.get("ELEVENLABS_DEFAULT_VOICE_ID", "").strip()[:8], sm.RP_VOICE_DANIEL_RETIRED[:8], "_daniel_") if t]


def is_retired(url: str) -> bool:
    fn = (url or "").rsplit("/", 1)[-1]
    return bool(fn) and any(t in fn for t in retired_tokens())


def in_wave(doc: dict, wave: int) -> bool:
    cid, cat = doc.get("id") or "", doc.get("category")
    if cid in sm.AME_VARIANTS_ON_HOLD:
        return False
    if wave == 2:
        return cat == "vowel" and not cid.endswith("-ame")
    if wave == 3:
        return cat == "consonant"
    return wave == 4 and not (cat == "consonant" or (cat == "vowel" and not cid.endswith("-ame")))


def plan_card(doc: dict):
    """Slots to regenerate + the legacy-normalisation $set (or None). Neutral retired clips → every dialect slot."""
    neutral = set()
    if isinstance((doc.get("mnemonic") or {}).get("audio"), str) and is_retired(doc["mnemonic"]["audio"]):
        neutral.add(("mnemonic", 0))
    for i, w in enumerate(doc.get("commonWords") or []):
        if isinstance((w or {}).get("audio"), str) and is_retired(w["audio"]):
            neutral.add(("words", i))
    norm_ops = None if doc.get("studio") else sm.normalize_legacy(doc)
    work = {**doc, **norm_ops} if norm_ops else doc
    todo = [s for s in sm.slots(work) if is_retired(s["url"]) or (not s["url"] and (s["group"], s["index"]) in neutral)]
    return todo, norm_ops


def build_voice_regen_router(db, get_admin_user, emergent_put) -> APIRouter:
    from routers.phoneme_studio import TTS_ARGS
    router = APIRouter(prefix="/admin/audio/regen")
    coll, jobs, logs, backups = db.phoneme_cards, db.voice_regen_jobs, db.voice_regen_log, db.voice_regen_backups

    def now() -> str:
        return datetime.now(timezone.utc).isoformat()

    def voice(dialect: str, wave: int) -> str:
        return sm.level_test_voice(dialect) if wave == 1 else sm.voice_for(dialect)

    async def synth(text: str, voice_id: str, hint: str, isolated: bool) -> str:
        from routers.elevenlabs import synthesize_and_store
        res = await asyncio.to_thread(synthesize_and_store, text=text, voice_id=voice_id, emergent_put=emergent_put,
                                      **TTS_ARGS, filename_hint=hint, ipa_phoneme=text if isolated else None)
        return res["relative_url"]

    async def plan(wave: int) -> list:
        """[{card_id, items:[{key, dialect, text, group, url}]}] — read-only."""
        if wave == 1:
            from data.level_test_word_examples import LEVEL_TEST_WORD_EXAMPLES
            out = {}
            for s in LEVEL_TEST_WORD_EXAMPLES:
                card = await coll.find_one({"id": s["card_id"]}, {"_id": 0, "audio": 1}) or {}
                cur = (((card.get("audio") or {}).get(s["dialect"]) or {}).get("wordExample") or {}).get("url", "")
                out.setdefault(s["card_id"], []).append({"key": f"wordExample-{s['dialect']}", "dialect": s["dialect"], "text": s["word"],
                                                         "group": "test_di_livello", "url": cur, "ipa": s["ipa"]})
            return [{"card_id": k, "items": v} for k, v in out.items()]
        res = []
        async for d in coll.find({}, {"_id": 0}).sort([("order", 1), ("id", 1)]):
            if in_wave(d, wave):
                todo, _ = plan_card(d)
                if todo:
                    res.append({"card_id": d["id"], "items": [{k: s.get(k) for k in ("key", "dialect", "text", "group", "url")} for s in todo]})
        return res

    async def write(card_id: str, key: str, url: str, item: dict):
        if key.startswith("wordExample-"):
            d = key.split("-", 1)[1]
            await coll.update_one({"id": card_id}, {"$set": {f"audio.{d}.wordExample": {"word": item["text"], "ipa": item.get("ipa", ""), "url": url}}})
        else:
            cur = await coll.find_one({"id": card_id}, {"_id": 0})
            await coll.update_one({"id": card_id}, {"$set": sm.set_slot_url(cur, key, url)})

    async def run(job_id: str, wave: int):
        done = errors = 0
        try:
            for entry in await plan(wave):
                cid = entry["card_id"]
                doc = await coll.find_one({"id": cid}, {"_id": 0})
                await backups.insert_one({"job_id": job_id, "card_id": cid, "doc": doc, "at": now()})
                if wave != 1:
                    _, norm_ops = plan_card(doc)
                    if norm_ops:
                        await coll.update_one({"id": cid}, {"$set": norm_ops})
                for it in entry["items"]:
                    log = {"id": uuid.uuid4().hex, "job_id": job_id, "wave": wave, "card_id": cid, "key": it["key"], "dialect": it["dialect"],
                           "text": it["text"], "ipa": it.get("ipa", ""), "group": it["group"], "old_url": it["url"], "voice": voice(it["dialect"], wave), "at": now(), "restored": False}
                    try:
                        url = await synth(sm.plain(it["text"]), log["voice"], f"{cid}_{it['key']}", it["group"] == "isolated")
                        await write(cid, it["key"], url, it)
                        log.update(new_url=url, status="done")
                        done += 1
                    except Exception as exc:  # noqa: BLE001 — one bad clip must not stop the wave
                        log.update(new_url="", status="error", error=str(exc)[:200])
                        errors += 1
                    await logs.insert_one(log)
                    await jobs.update_one({"id": job_id}, {"$set": {"done": done, "errors": errors, "updated_at": now()}})
            await jobs.update_one({"id": job_id}, {"$set": {"status": "finished", "updated_at": now()}})
        except Exception as exc:  # noqa: BLE001
            await jobs.update_one({"id": job_id}, {"$set": {"status": "failed", "error": str(exc)[:300], "updated_at": now()}})

    @router.get("/plan")
    async def get_plan(wave: int, _: dict = Depends(get_admin_user)):
        if wave not in WAVES:
            raise HTTPException(400, "Ondata non valida")
        p = await plan(wave)
        return {"wave": wave, "label": WAVES[wave], "cards": len(p), "clips": sum(len(c["items"]) for c in p), "plan": p}

    @router.post("/start")
    async def start(body: dict = Body(...), admin: dict = Depends(get_admin_user)):
        wave = int((body or {}).get("wave") or 0)
        if wave not in WAVES:
            raise HTTPException(400, "Ondata non valida")
        cutoff = (datetime.now(timezone.utc) - STALE).isoformat()
        if await jobs.find_one({"status": "running", "updated_at": {"$gt": cutoff}}):
            raise HTTPException(409, "Un'ondata è già in corso")
        p = await plan(wave)
        job = {"id": uuid.uuid4().hex, "wave": wave, "label": WAVES[wave], "status": "running", "total": sum(len(c["items"]) for c in p),
               "done": 0, "errors": 0, "started_at": now(), "updated_at": now(), "by": admin.get("username")}
        await jobs.insert_one(dict(job))
        asyncio.create_task(run(job["id"], wave))
        return job

    @router.get("/jobs")
    async def list_jobs(_: dict = Depends(get_admin_user)):
        out = await jobs.find({}, {"_id": 0}).sort("started_at", -1).to_list(50)
        for j in out:
            j["restored"] = await logs.count_documents({"job_id": j["id"], "restored": True})
        return {"jobs": out}

    @router.get("/jobs/{job_id}/clips")
    async def job_clips(job_id: str, _: dict = Depends(get_admin_user)):
        return {"clips": await logs.find({"job_id": job_id}, {"_id": 0}).sort("at", 1).to_list(5000)}

    class Restore(BaseModel):
        job_id: str
        clip_ids: Optional[List[str]] = None  # None = whole wave

    @router.post("/restore")
    async def restore(body: Restore, _: dict = Depends(get_admin_user)):
        q = {"job_id": body.job_id, "status": "done", "restored": False}
        if body.clip_ids is not None:
            q["id"] = {"$in": body.clip_ids}
        n = 0
        for lg in await logs.find(q, {"_id": 0}).to_list(5000):
            await write(lg["card_id"], lg["key"], lg["old_url"], lg)
            await logs.update_one({"id": lg["id"]}, {"$set": {"restored": True, "restored_at": now()}})
            n += 1
        return {"restored": n}

    @router.get("/steve-inventory")
    async def steve_inventory(_: dict = Depends(get_admin_user)):
        """Read-only: published clips whose file name carries the Steve Dapper US voice id."""
        import re
        from bson import json_util
        tag = re.compile(r"[\w/.-]*" + sm.US_VOICE_STEVE[:8] + r"[\w.-]*")
        out, total = {}, 0
        for name in await db.list_collection_names():
            if name.startswith(("voice_regen", "shadow_")):
                continue
            per = {}
            async for d in db[name].find({}):
                urls = set(tag.findall(json_util.dumps(d)))
                if urls:
                    per[str(d.get("id") or d.get("_id"))] = len(urls)
            if per:
                out[name] = {"docs": len(per), "clips": sum(per.values()), "by_doc": per}
                total += sum(per.values())
        return {"voice_id": sm.US_VOICE_STEVE, "total_clips": total, "collections": out}

    return router
