"""PROTOTYPE, admin-only, not linked anywhere: prosody measured from a reference clip."""
import asyncio
import io
import json
import os
import tempfile
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from asr import whisper
from utils.prosody_align import align, align_phones
from utils import prosody_compare as pc
from utils.prosody_proto import analyze

DIR = Path(__file__).resolve().parent.parent / "data" / "proto_prosody"
SAMPLES = {
    "rp_golding": {"label": "RP · Ruth Golding legge Conan Doyle (LibriVox, pubblico dominio)", "dialect": "RP"},
    "us_nelson": {"label": "US · Mark Nelson legge H. G. Wells (LibriVox, pubblico dominio)", "dialect": "US"},
    "us_obama": {"label": "US · Obama, Weekly Address 28/03/2015 (opera del governo USA, pubblico dominio)", "dialect": "US"},
}
READABLE = {".mp3", ".wav", ".flac", ".ogg"}
MAX_CLIP_S = 60


async def _run(data: bytes, name: str, dialect: str, use_align: bool = True) -> dict:
    ext = os.path.splitext(name)[1].lower()
    if ext not in READABLE:
        raise HTTPException(400, "Prototipo: solo mp3, wav, flac, ogg")

    def opener():
        buf = io.BytesIO(data)
        buf.name = name
        return buf
    t0 = time.perf_counter()
    r = await whisper(opener, "proto_prosody", language="en", response_format="verbose_json", timestamp_granularities=["word"])
    whisper_ms = int((time.perf_counter() - t0) * 1000)
    g = (lambda o, k: o.get(k) if isinstance(o, dict) else getattr(o, k, None))
    words = [{"word": g(w, "word"), "start": float(g(w, "start")), "end": float(g(w, "end"))} for w in (g(r, "words") or [])]
    t1 = time.perf_counter()
    al = await align(data, [w["word"] for w in words], dialect) if use_align and words else None
    align_ms = int((time.perf_counter() - t1) * 1000)
    with tempfile.NamedTemporaryFile(suffix=ext) as f:
        f.write(data)
        f.flush()
        res = await asyncio.to_thread(analyze, f.name, words, g(r, "text") or "", dialect, al["words"] if al else None)
    res["metrics"].update(whisper_ms=whisper_ms, align_ms=align_ms if use_align else None, aligner=al["meta"] if al else None)
    res["degraded"] = bool(use_align and not al)
    if res["degraded"]:
        for w in res["words"]:
            w.update(accent=False, syl=[], phones=[], syl_how="unavailable")
            w.pop("tonic", None)
        for grp in res["groups"]:
            grp["tonic"] = None
    return res


def too_long_message(seconds: float) -> str:
    return f"La clip dura {round(seconds)} secondi: il limite è {MAX_CLIP_S} secondi. Taglia la parte che ti interessa e ricaricala."


def _duration(data: bytes, ext: str) -> float:
    import parselmouth
    with tempfile.NamedTemporaryFile(suffix=ext) as f:
        f.write(data)
        f.flush()
        return parselmouth.Sound(f.name).duration


def _model(sid: str) -> dict:
    return json.loads((DIR / f"{sid}.aligned.json").read_text(encoding="utf-8"))


def _model_segment(sid: str, seg: dict) -> tuple[dict, list]:
    import parselmouth
    full = _model(sid)
    ws = full["words"][seg["first"]:seg["last"] + 1]
    prev = full["words"][seg["first"] - 1]["raw_end"] if seg["first"] else 0.0
    nxt = full["words"][seg["last"] + 1]["raw_start"] if seg["last"] + 1 < len(full["words"]) else full["duration"]
    a = max(0.0, seg["start"] - min(0.3, (seg["start"] - prev) / 2))
    b = min(full["duration"], seg["end"] + min(0.3, (nxt - seg["end"]) / 2))
    sh = lambda x: round(x - a, 3)  # noqa: E731
    al = [{"start": sh(w["raw_start"]), "end": sh(w["raw_end"]),
           "phones": [{**p, "start": sh(p["start"]), "end": sh(p["end"])} for p in w["phones"]]} for w in ws]
    words = [{"word": w["word"], "start": x["start"], "end": x["end"]} for w, x in zip(ws, al)]
    text = " ".join(w["word"] + w["punct"] for w in ws)
    with tempfile.NamedTemporaryFile(suffix=".wav") as f:
        parselmouth.Sound(str(DIR / f"{sid}.wav")).extract_part(a, b).save(f.name, "WAV")
        res = analyze(f.name, words, text, SAMPLES[sid]["dialect"], al)
    prons = [[p["p"] + ("" if p["stress"] is None else str(p["stress"])) for p in w["phones"]] for w in ws]
    return res, prons


async def _compare(sid: str, seg: dict, data: bytes) -> dict:
    model, prons = await asyncio.to_thread(_model_segment, sid, seg)
    def opener():
        buf = io.BytesIO(data)
        buf.name = "student.wav"
        return buf
    r = await whisper(opener, "proto_prosody_compare", language="en")
    heard = ((r.get("text") if isinstance(r, dict) else getattr(r, "text", "")) or "").split()
    gate = pc.text_gate([w["word"] for w in model["words"]], heard)
    base = {"segment": seg, "gate": gate}
    if not gate["ok"]:
        return base
    t0 = time.perf_counter()
    al = await align_phones(data, prons)
    if not al:
        raise RuntimeError("Allineatore non disponibile: riprova tra poco")
    align_ms = int((time.perf_counter() - t0) * 1000)
    words = [{"word": m["word"], "start": a["start"], "end": a["end"]} for m, a in zip(model["words"], al["words"])]
    with tempfile.NamedTemporaryFile(suffix=".wav") as f:
        f.write(data)
        f.flush()
        student = await asyncio.to_thread(analyze, f.name, words, model["text"], model["dialect"], al["words"])
    student["metrics"].update(align_ms=align_ms, aligner=al["meta"])
    return {**base, "model": model, "student": student, "comparison": pc.compare(model, student)}


def build_proto_prosody_router(get_admin_user, db) -> APIRouter:
    jobs = db.prosody_jobs
    running = set()

    async def work(jid: str, coro):
        try:
            res = await coro
            upd = {"status": "done", "result": res}
        except Exception as e:  # noqa: BLE001
            upd = {"status": "failed", "error": getattr(e, "detail", None) or str(e)}
        await jobs.update_one({"_id": jid}, {"$set": {**upd, "finished_at": datetime.now(timezone.utc).isoformat()}})

    router = APIRouter(prefix="/proto/prosody", dependencies=[Depends(get_admin_user)])

    @router.get("/samples")
    async def samples():
        return [{"id": k, **v} for k, v in SAMPLES.items()]

    @router.get("/samples/{sid}")
    async def sample(sid: str, refresh: bool = False, mode: str = "whisper"):
        if sid not in SAMPLES:
            raise HTTPException(404, "Clip non trovata")
        if mode == "live":
            return await _run((DIR / f"{sid}.wav").read_bytes(), f"{sid}.wav", SAMPLES[sid]["dialect"])
        al_file = DIR / f"{sid}.align.json"
        aligned = mode == "aligned" and al_file.exists()
        cache = DIR / (f"{sid}.aligned.json" if aligned else f"{sid}.json")
        if cache.exists() and not refresh:
            return json.loads(cache.read_text(encoding="utf-8"))
        al = json.loads(al_file.read_text(encoding="utf-8")) if aligned else None
        if al:
            base = json.loads((DIR / f"{sid}.json").read_text(encoding="utf-8"))
            words = [{"word": w["word"], "start": w["raw_start"], "end": w["raw_end"]} for w in base["words"]]
            res = await asyncio.to_thread(analyze, str(DIR / f"{sid}.wav"), words, base["text"], SAMPLES[sid]["dialect"], al["words"])
            res["metrics"].update(whisper_ms=base["metrics"]["whisper_ms"], aligner=al["meta"])
        else:
            res = await _run((DIR / f"{sid}.wav").read_bytes(), f"{sid}.wav", SAMPLES[sid]["dialect"], use_align=False)
        cache.write_text(json.dumps(res, ensure_ascii=False), encoding="utf-8")
        return res

    @router.get("/audio/{sid}")
    async def audio(sid: str):
        if sid not in SAMPLES:
            raise HTTPException(404, "Clip non trovata")
        return FileResponse(DIR / f"{sid}.wav", media_type="audio/wav")

    @router.post("/analyze")
    async def run(file: UploadFile = File(...), dialect: str = Form("RP")):
        data = await file.read()
        if not data or len(data) > 10 * 1024 * 1024:
            raise HTTPException(400, "Audio vuoto o oltre 10 MB")
        name = file.filename or "clip.mp3"
        if os.path.splitext(name)[1].lower() not in READABLE:
            raise HTTPException(400, "Prototipo: solo mp3, wav, flac, ogg")
        try:
            seconds = await asyncio.to_thread(_duration, data, os.path.splitext(name)[1].lower())
        except Exception:  # noqa: BLE001
            raise HTTPException(400, "Non riesco a leggere questo file audio")
        if seconds > MAX_CLIP_S + 0.5:
            raise HTTPException(400, too_long_message(seconds))
        jid = uuid.uuid4().hex
        await jobs.insert_one({"_id": jid, "kind": "analyze", "status": "running", "name": name, "dialect": dialect,
                               "provider": os.environ.get("ALIGNER_PROVIDER"), "created_at": datetime.now(timezone.utc).isoformat()})
        task = asyncio.create_task(work(jid, _run(data, name, "US" if dialect == "US" else "RP")))
        running.add(task)
        task.add_done_callback(running.discard)
        return {"job_id": jid, "status": "running"}

    @router.get("/samples/{sid}/segments")
    async def list_segments(sid: str):
        if sid not in SAMPLES:
            raise HTTPException(404, "Clip non trovata")
        return pc.segments(_model(sid))

    @router.post("/compare")
    async def compare(sid: str = Form(...), segment: str = Form(...), file: UploadFile = File(...)):
        if sid not in SAMPLES:
            raise HTTPException(404, "Clip non trovata")
        seg = next((s for s in pc.segments(_model(sid)) if s["id"] == segment), None)
        if not seg:
            raise HTTPException(404, "Segmento non trovato")
        data = await file.read()
        if not data or len(data) > 10 * 1024 * 1024:
            raise HTTPException(400, "Audio vuoto o oltre 10 MB")
        try:
            seconds = await asyncio.to_thread(_duration, data, ".wav")
        except Exception:  # noqa: BLE001
            raise HTTPException(400, "Non riesco a leggere questa registrazione")
        limit = seg["dur"] + 3
        if seconds > limit + 0.5:
            raise HTTPException(400, f"La registrazione dura {round(seconds)} secondi: per questo segmento il massimo è {round(limit)} secondi.")
        jid = uuid.uuid4().hex
        await jobs.insert_one({"_id": jid, "kind": "compare", "status": "running", "name": seg["text"], "sid": sid, "segment": segment,
                               "dialect": SAMPLES[sid]["dialect"], "provider": os.environ.get("ALIGNER_PROVIDER"),
                               "created_at": datetime.now(timezone.utc).isoformat()})
        task = asyncio.create_task(work(jid, _compare(sid, seg, data)))
        running.add(task)
        task.add_done_callback(running.discard)
        return {"job_id": jid, "status": "running"}

    @router.get("/jobs")
    async def list_jobs(kind: str = "analyze"):
        q = {"kind": "compare"} if kind == "compare" else {"kind": {"$ne": "compare"}}
        docs = await jobs.find(q, {"result": 0}).sort("created_at", -1).to_list(20)
        return [{"id": d.pop("_id"), **d} for d in docs]

    @router.get("/jobs/{jid}")
    async def get_job(jid: str):
        d = await jobs.find_one({"_id": jid})
        if not d:
            raise HTTPException(404, "Analisi non trovata")
        return {"id": d.pop("_id"), **d}

    return router
