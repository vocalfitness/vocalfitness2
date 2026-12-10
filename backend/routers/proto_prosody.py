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

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from asr import whisper
from utils.prosody_align import AlignerError, align, align_phones, fill_missing, phones_for
from utils.spoken_text import expand
from utils import prosody_compare as pc
from utils.prosody_proto import analyze, is_cut
from utils.cpu_pool import run_cpu

DIR = Path(__file__).resolve().parent.parent / "data" / "proto_prosody"
SAMPLES = {
    "rp_golding": {"label": "RP · Ruth Golding legge Conan Doyle (LibriVox, pubblico dominio)", "dialect": "RP"},
    "us_nelson": {"label": "US · Mark Nelson legge H. G. Wells (LibriVox, pubblico dominio)", "dialect": "US"},
    "us_obama": {"label": "US · Obama, Weekly Address 28/03/2015 (opera del governo USA, pubblico dominio)", "dialect": "US"},
    "rp_golding_magic": {"label": "RP · Ruth Golding, E. Nesbit, The Magic City cap. 1 (LibriVox, pubblico dominio)", "dialect": "RP"},
    "lv_meade": {"label": "US · lettore LibriVox, The Heart of a Mystery cap. 1 (pubblico dominio, accento americano confermato)", "dialect": "US"},
    "lv_williamagain": {"label": "RP · lettore LibriVox, William Again cap. 1 (SOLO prova tecnica: rumore e testo ripetuto, fuori catalogo)", "dialect": "RP"},
}
CALIB = DIR / "calibration.json"
JOB_TIMEOUT_S = 150
STALE_S = 300
GRID = {"p_long": [x / 100 for x in range(10, 65, 5)], "p_short": [0.0, 0.03, 0.05, 0.08, 0.1],
        "reset": [x / 2 for x in range(1, 11)], "reset_only": [3.0, 4.0, 5.0, 6.0, 8.0, 99.0]}


def _cfg() -> dict | None:
    return json.loads(CALIB.read_text(encoding="utf-8")) if CALIB.exists() else None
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
        res = await run_cpu(analyze, f.name, words, g(r, "text") or "", dialect, al["words"] if al else None, _cfg())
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
    return model_segment(_model(sid), str(DIR / f"{sid}.wav"), SAMPLES[sid]["dialect"], seg)


def model_segment(full: dict, wav_path: str, dialect: str, seg: dict) -> tuple[dict, list]:
    import parselmouth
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
        parselmouth.Sound(wav_path).extract_part(a, b).save(f.name, "WAV")
        res = analyze(f.name, words, text, dialect, al, _cfg())
    prons = [[p["p"] + ("" if p["stress"] is None else str(p["stress"])) for p in w["phones"]] for w in ws]
    return res, prons


async def _compare(sid: str, seg: dict, data: bytes) -> dict:
    return await compare_attempt(_model(sid), str(DIR / f"{sid}.wav"), SAMPLES[sid]["dialect"], seg, data)


async def compare_attempt(full: dict, wav_path: str, dialect: str, seg: dict, data: bytes) -> dict:
    model, prons = await run_cpu(model_segment, full, wav_path, dialect, seg)
    def opener():
        buf = io.BytesIO(data)
        buf.name = "student.wav"
        return buf
    r = await whisper(opener, "proto_prosody_compare", language="en")
    heard = expand((r.get("text") if isinstance(r, dict) else getattr(r, "text", "")) or "", dialect == "RP").split()
    gate = pc.text_gate([w["word"] for w in model["words"]], heard)
    base = {"segment": seg, "gate": gate}
    if not gate["ok"]:
        return base
    t0 = time.perf_counter()
    al = await align_phones(data, prons, strict=True)
    if not al:
        raise AlignerError("Allineatore non configurato")
    align_ms = int((time.perf_counter() - t0) * 1000)
    fill_missing(al["words"])
    words = [{"word": m["word"], "start": a["start"], "end": a["end"]} for m, a in zip(model["words"], al["words"])]
    with tempfile.NamedTemporaryFile(suffix=".wav") as f:
        f.write(data)
        f.flush()
        student = await run_cpu(analyze, f.name, words, model["text"], model["dialect"], al["words"], _cfg())
    student["metrics"].update(align_ms=align_ms, aligner=al["meta"])
    return {**base, "model": model, "student": student, "comparison": pc.compare(model, student)}


async def _rebuild(sid: str) -> dict:
    wav, dialect = DIR / f"{sid}.wav", SAMPLES[sid]["dialect"]
    base_f, al_f = DIR / f"{sid}.json", DIR / f"{sid}.align.json"
    if not base_f.exists():
        base_f.write_text(json.dumps(await _run(wav.read_bytes(), wav.name, dialect, use_align=False), ensure_ascii=False), encoding="utf-8")
    base = json.loads(base_f.read_text(encoding="utf-8"))
    words = [{"word": w["word"], "start": w["raw_start"], "end": w["raw_end"]} for w in base["words"]]
    if not al_f.exists():
        al = await align_phones(wav.read_bytes(), phones_for([w["word"] for w in words], dialect), strict=True)
        al_f.write_text(json.dumps(al, ensure_ascii=False), encoding="utf-8")
    al = json.loads(al_f.read_text(encoding="utf-8"))
    res = await run_cpu(analyze, str(wav), words, base["text"], dialect, al["words"], _cfg())
    res["metrics"].update(whisper_ms=base["metrics"]["whisper_ms"], aligner=al["meta"])
    (DIR / f"{sid}.aligned.json").write_text(json.dumps(res, ensure_ascii=False), encoding="utf-8")
    return res


def _score(marks: set, pred: set) -> dict:
    return {"matched": len(marks & pred), "missed": len(marks - pred), "extra": len(pred - marks)}


def _fit(clips: list) -> dict:
    best = None
    for pl in GRID["p_long"]:
        for ps in GRID["p_short"]:
            for r in GRID["reset"]:
                for ro in GRID["reset_only"]:
                    cfg = {"p_long": pl, "p_short": ps, "reset": r, "reset_only": ro}
                    tp = fp = fn = 0
                    for gaps, marks in clips:
                        pred = {g["after"] for g in gaps if is_cut(g, cfg)}
                        tp, fp, fn = tp + len(marks & pred), fp + len(pred - marks), fn + len(marks - pred)
                    f1 = 2 * tp / max(1, 2 * tp + fp + fn)
                    if not best or f1 > best[0] + 1e-9:
                        best = (f1, cfg)
    return best[1]


def build_proto_prosody_router(get_admin_user, db) -> APIRouter:
    jobs = db.prosody_jobs
    calib = db.prosody_calibration
    running = set()

    async def work(jid: str, coro):
        try:
            res = await asyncio.wait_for(coro, JOB_TIMEOUT_S)
            upd = {"status": "done", "result": res}
        except asyncio.TimeoutError:
            upd = {"status": "failed", "error": f"L'analisi ha superato il tempo massimo di {JOB_TIMEOUT_S} secondi: riprova."}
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
        if aligned:
            return await _rebuild(sid)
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
            seconds = await run_cpu(_duration, data, os.path.splitext(name)[1].lower())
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
            seconds = await run_cpu(_duration, data, ".wav")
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

    async def expire_stale():
        cutoff = datetime.fromtimestamp(time.time() - STALE_S, timezone.utc).isoformat()
        await jobs.update_many({"status": "running", "created_at": {"$lt": cutoff}},
                               {"$set": {"status": "failed", "error": "Analisi interrotta (server riavviato o tempo scaduto): riprova."}})

    @router.get("/calibration")
    async def calibration():
        marks = {d["_id"]: d["gaps"] async for d in calib.find({})}
        clips = []
        for sid, meta in SAMPLES.items():
            m = _model(sid) if (DIR / f"{sid}.aligned.json").exists() else await _rebuild(sid)
            if "gaps" not in m:
                m = await _rebuild(sid)
            clips.append({"id": sid, **meta, "words": [{"word": w["word"], "punct": w["punct"], "start": w["raw_start"], "end": w["raw_end"]} for w in m["words"]],
                          "gaps": m["gaps"], "legacy": m["cuts"]["legacy"], "active": m["cuts"]["active"], "marks": marks.get(sid)})
        return {"cfg": _cfg(), "clips": clips}

    @router.put("/calibration/marks/{sid}")
    async def save_marks(sid: str, body: dict = Body(...)):
        if sid not in SAMPLES:
            raise HTTPException(404, "Clip non trovata")
        gaps = sorted({int(x) for x in body.get("gaps", [])})
        await calib.update_one({"_id": sid}, {"$set": {"gaps": gaps, "updated_at": datetime.now(timezone.utc).isoformat()}}, upsert=True)
        return {"id": sid, "gaps": gaps}

    @router.post("/calibration/fit")
    async def fit():
        marks = {d["_id"]: set(d["gaps"]) async for d in calib.find({}) if d["gaps"]}
        data = [(sid, _model(sid), marks[sid]) for sid in SAMPLES if sid in marks]
        if not data:
            raise HTTPException(400, "Segna prima i confini su almeno una clip")
        cfg = await asyncio.to_thread(_fit, [(m["gaps"], mk) for _, m, mk in data])
        rows = []
        for sid, m, mk in data:
            after = {g["after"] for g in m["gaps"] if is_cut(g, cfg)}
            others = [(m2["gaps"], mk2) for s2, m2, mk2 in data if s2 != sid]
            cv = await asyncio.to_thread(_fit, others) if others else cfg
            held = {g["after"] for g in m["gaps"] if is_cut(g, cv)}
            rows.append({"id": sid, "marked": len(mk), "before": _score(mk, set(m["cuts"]["legacy"])), "after": _score(mk, after), "held_out": _score(mk, held)})
        tot = lambda k: {x: sum(r[k][x] for r in rows) for x in ("matched", "missed", "extra")}  # noqa: E731
        return {"cfg": cfg, "rows": rows, "total": {"marked": sum(r["marked"] for r in rows), "before": tot("before"), "after": tot("after"), "held_out": tot("held_out")},
                "grid": {k: [v[0], v[-1]] for k, v in GRID.items()}}

    @router.post("/calibration/apply")
    async def apply(body: dict = Body(...)):
        cfg = {k: float(body[k]) for k in GRID}
        CALIB.write_text(json.dumps(cfg), encoding="utf-8")
        for sid in SAMPLES:
            await _rebuild(sid)
        return {"cfg": cfg}

    @router.get("/jobs")
    async def list_jobs(kind: str = "analyze"):
        await expire_stale()
        q = {"kind": "compare"} if kind == "compare" else {"kind": {"$ne": "compare"}}
        docs = await jobs.find(q, {"result": 0}).sort("created_at", -1).to_list(20)
        return [{"id": d.pop("_id"), **d} for d in docs]

    @router.get("/jobs/{jid}")
    async def get_job(jid: str):
        await expire_stale()
        d = await jobs.find_one({"_id": jid})
        if not d:
            raise HTTPException(404, "Analisi non trovata")
        return {"id": d.pop("_id"), **d}

    return router
