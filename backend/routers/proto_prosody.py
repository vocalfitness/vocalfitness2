"""PROTOTYPE, admin-only, not linked anywhere: prosody measured from a reference clip."""
import asyncio
import io
import json
import os
import tempfile
import time
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from asr import whisper
from utils.prosody_proto import analyze

DIR = Path(__file__).resolve().parent.parent / "data" / "proto_prosody"
SAMPLES = {
    "rp_golding": {"label": "RP · Ruth Golding legge Conan Doyle (LibriVox, pubblico dominio)", "dialect": "RP"},
    "us_nelson": {"label": "US · Mark Nelson legge H. G. Wells (LibriVox, pubblico dominio)", "dialect": "US"},
    "us_obama": {"label": "US · Obama, Weekly Address 28/03/2015 (opera del governo USA, pubblico dominio)", "dialect": "US"},
}
READABLE = {".mp3", ".wav", ".flac", ".ogg"}


async def _run(data: bytes, name: str, dialect: str) -> dict:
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
    with tempfile.NamedTemporaryFile(suffix=ext) as f:
        f.write(data)
        f.flush()
        res = await asyncio.to_thread(analyze, f.name, words, g(r, "text") or "", dialect)
    res["metrics"]["whisper_ms"] = whisper_ms
    return res


def build_proto_prosody_router(get_admin_user) -> APIRouter:
    router = APIRouter(prefix="/proto/prosody", dependencies=[Depends(get_admin_user)])

    @router.get("/samples")
    async def samples():
        return [{"id": k, **v} for k, v in SAMPLES.items()]

    @router.get("/samples/{sid}")
    async def sample(sid: str, refresh: bool = False):
        if sid not in SAMPLES:
            raise HTTPException(404, "Clip non trovata")
        cache = DIR / f"{sid}.json"
        if cache.exists() and not refresh:
            return json.loads(cache.read_text(encoding="utf-8"))
        res = await _run((DIR / f"{sid}.mp3").read_bytes(), f"{sid}.mp3", SAMPLES[sid]["dialect"])
        cache.write_text(json.dumps(res, ensure_ascii=False), encoding="utf-8")
        return res

    @router.get("/audio/{sid}")
    async def audio(sid: str):
        if sid not in SAMPLES:
            raise HTTPException(404, "Clip non trovata")
        return FileResponse(DIR / f"{sid}.mp3", media_type="audio/mpeg")

    @router.post("/analyze")
    async def run(file: UploadFile = File(...), dialect: str = Form("RP")):
        data = await file.read()
        if not data or len(data) > 10 * 1024 * 1024:
            raise HTTPException(400, "Audio vuoto o oltre 10 MB")
        return await _run(data, file.filename or "clip.mp3", "US" if dialect == "US" else "RP")

    return router
