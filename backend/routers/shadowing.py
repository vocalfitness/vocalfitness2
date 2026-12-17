"""Shadowing Lab (student-facing, premium): catalog clips, own audio, transcriber readings; attempts compared with the model."""
import asyncio
import logging
import hashlib
import os
import tempfile
import time
import uuid
from datetime import datetime, timezone

import numpy as np
from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from routers.proto_prosody import DIR, MAX_CLIP_S, READABLE, SAMPLES, _cfg, _duration, _model, _run, compare_attempt, too_long_message
from storage_helper import get_object, put_object
from utils import prosody_compare as pc
from utils.access import can
from utils.cpu_pool import run_cpu
from utils.prosody_align import align_phones, fill_missing
from utils.prosody_proto import analyze
from utils.prosody_rules import predict
from utils.spoken_text import tokens as spoken_tokens
from utils.studio_model import RP_VOICE_GEORGE, US_VOICE_STEVE, voice_profile

CATALOG = {
    "rp_golding": {"name": "Ruth Golding", "desc": "legge Conan Doyle · racconto", "level": "facile"},
    "rp_golding_magic": {"name": "Ruth Golding", "desc": "legge E. Nesbit · The Magic City", "level": "facile"},
    "us_nelson": {"name": "Mark Nelson", "desc": "legge H. G. Wells · racconto", "level": "medio"},
    "us_obama": {"name": "Barack Obama", "desc": "discorso settimanale · 2015", "level": "medio"},
    "lv_meade": {"name": "Lettore LibriVox", "desc": "The Heart of a Mystery · romanzo", "level": "medio"},
}
log = logging.getLogger(__name__)
TTS_MAX = 300
MIN_PIECE_S = 1.0
TTS_PER_DAY = 20
MIN_SNR_DB = 24.0
GEORGE_TTS = {"model_id": "eleven_multilingual_v2", "stability": 0.45, "similarity_boost": 0.85, "style": 0.0, "use_speaker_boost": True}
TTS_VERSION = "v3"
NOISY_MSG = "C'è rumore di fondo: spostati in un posto più silenzioso e riprova."
JOB_TIMEOUT_S = 150
GENERIC_FAIL = "Qualcosa non ha funzionato. Riprova."
CACHE = os.path.join(tempfile.gettempdir(), "shadowing")
DIRS = {"fall": "scendere", "rise": "salire", "fall-rise": "scendere e poi risalire", "rise-fall": "salire e poi scendere", "level": "restare piatta"}


class StudentError(Exception):
    """Message already written for the student, in Italian."""


def friendly(e: Exception) -> str:
    if isinstance(e, StudentError):
        return str(e)
    if isinstance(e, HTTPException) and e.status_code < 500 and isinstance(e.detail, str):
        return e.detail
    return GENERIC_FAIL


def _accent(dialect: str) -> str:
    return "US" if dialect == "US" else "RP"


def _curve(a: dict, t0: float, t1: float, n: int = 24) -> list:
    t, st = np.array(a["pitch"]["t"]), np.array(a["pitch"]["st"])
    m = (t >= t0) & (t <= t1)
    if m.sum() < 4:
        return []
    tm, sm = t[m], st[m]
    win = max(9, (len(sm) // 12) | 1)
    h = win // 2
    smooth = np.array([np.median(sm[max(0, i - h):i + h + 1]) for i in range(len(sm))])
    smooth = np.convolve(np.pad(smooth, h, mode="edge"), np.ones(win) / win, mode="valid")
    idx = np.linspace(0, len(sm) - 1, min(n, len(sm))).astype(int)
    return [[round(float((tm[i] - t0) / max(0.01, t1 - t0)), 3), round(float(smooth[i]), 1)] for i in idx]


def _wp(w: dict) -> str:
    return w["word"] + (" " + w["punct"] if w["punct"] in ("–", "—") else w["punct"])


def _piece(full: dict, a: int, b: int) -> dict:
    allw = full["words"]
    ws = allw[a:b + 1]
    start, end = ws[0]["raw_start"], ws[-1]["raw_end"]
    prev_end = allw[a - 1]["raw_end"] if a else 0.0
    next_start = allw[b + 1]["raw_start"] if b + 1 < len(allw) else full["duration"]
    seg = {"id": f"p{a}-{b}", "first": a, "last": b, "start": start, "end": end,
           "play_start": round(max(prev_end + (start - prev_end) / 2, start - 0.1, 0.0), 3),
           "play_end": round(min(end + (next_start - end) / 2, end + 0.12), 3),
           "dur": round(end - start, 2), "text": " ".join(_wp(w) for w in ws)}
    acc, _ = pc.nucleus(full, list(range(a, b + 1)))
    aw = full["words"][acc]
    mid = (aw["raw_start"] + aw["raw_end"]) / 2
    return {**seg, "words": [_wp(w) for w in ws], "accent": acc - a,
            "accent_x": round((mid - seg["start"]) / max(0.01, seg["dur"]), 3), "melody": _curve(full, seg["start"], seg["end"]),
            "ipa": " ".join(t["ipa"] or "…" for t in pc.transcribe(" ".join(w["word"] for w in ws), full["dialect"], weak=True) if "ipa" in t)}


LONG_PIECE_S = 2.6
STARTERS = {"and", "but", "or", "so", "because", "that", "which", "who", "when", "where", "while", "if", "by", "with", "for", "on", "in",
            "at", "from", "to", "into", "has", "have", "had", "is", "are", "was", "were", "will", "would", "can", "could", "should", "as",
            "than", "after", "before", "about", "through", "without", "since", "until", "unless", "although"}
NO_END = {"a", "an", "the", "of", "to", "in", "on", "for", "by", "with", "and", "or", "but", "its", "his", "her", "their", "my", "your",
          "our", "this", "that", "these", "those", "is", "are", "was", "were", "has", "have", "very", "far", "some", "any", "no", "from",
          "at", "as", "more", "most", "so", "not", "be", "been", "will", "would", "can", "could"}

NUMBER_WORDS = {"zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
                "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty", "thirty", "forty", "fifty", "sixty",
                "seventy", "eighty", "ninety", "hundred", "thousand", "million", "billion", "trillion", "point", "oh"}


def _numberish(w: str) -> bool:
    return all(x in NUMBER_WORDS for x in w.split("-") if x)


def _split_long(words: list, g: list) -> list:
    """Splits a long TTS phrase into thought-group-sized pieces at the most natural word boundary."""
    span = lambda x: words[x[-1]]["raw_end"] - words[x[0]]["raw_start"]  # noqa: E731
    if span(g) <= LONG_PIECE_S or len(g) < 6:
        return [g]
    best, at = None, None
    for k in range(2, len(g) - 1):
        left, right = g[:k], g[k:]
        if span(left) < 0.8 or span(right) < 0.8:
            continue
        prev, nxt = words[g[k - 1]], words[g[k]]
        pw, nw = _clean(prev["word"]).lower(), _clean(nxt["word"]).lower()
        score = 10 * max(0.0, nxt["raw_start"] - prev["raw_end"])
        score += 2.0 if prev["punct"] in (",", ";", ":", "–", "—") else 0.0
        score += 1.0 if nw in STARTERS else 0.4 if nw == "of" else 0.0
        score -= 1.5 if pw in NO_END or _numberish(pw) else 0.0
        if _numberish(pw) and (_numberish(nw) or nw in ("and", "percent", "dollars", "euros", "pounds", "cents")):
            continue
        score -= 1.0 if prev["word"][:1].isupper() and nxt["word"][:1].isupper() else 0.0
        score -= abs(span(left) - span(right)) / span(g)
        if best is None or score > best:
            best, at = score, k
    if at is None:
        return [g]
    return _split_long(words, g[:at]) + _split_long(words, g[at:])


def lesson(full: dict, skip_partial: bool, rules: bool = False) -> list:
    words, sentences, run = full["words"], [], []
    end = lambda i: words[i]["punct"] in (".", "?", "!")  # noqa: E731
    groups = []
    for g in full["groups"]:
        cur = []
        for i in g["words"]:
            cur.append(i)
            if end(i):
                groups.append(cur)
                cur = []
        if cur:
            groups.append(cur)
    dur = lambda g: words[g[-1]]["raw_end"] - words[g[0]]["raw_start"]  # noqa: E731
    merged = []
    for g in groups:
        if merged and not end(merged[-1][-1]) and (len(merged[-1]) == 1 or dur(merged[-1]) < MIN_PIECE_S):
            merged[-1] += g
        else:
            merged.append(g)
    for k in range(len(merged) - 1, 0, -1):
        if (len(merged[k]) == 1 or dur(merged[k]) < MIN_PIECE_S) and not end(merged[k - 1][-1]):
            merged[k - 1] += merged.pop(k)
    if rules:
        merged = [x for g in merged for x in _split_long(words, g)]
    for g in merged:
        run.append(g)
        if words[g[-1]]["punct"] in (".", "?", "!") or g is merged[-1]:
            sentences.append(run)
            run = []
    if skip_partial and len(sentences) > 1 and words[0]["word"][:1].islower():
        sentences = sentences[1:]
    out = [{"pieces": [_piece(full, g[0], g[-1]) for g in s]} for s in sentences]
    if rules:
        for p in (p for s in out for p in s["pieces"]):
            g = predict(" ".join(p["words"]), full["dialect"])
            if len(g) == 1 and len(g[0]["words"]) == len(p["words"]):
                p["rule_accent"] = g[0]["accent"]
    return out


def _clean(w: str) -> str:
    return w.strip(",.;:!?\"'")


def _join(ws: list) -> str:
    ws = [f"**{w}**" for w in dict.fromkeys(ws)]
    return ws[0] if len(ws) == 1 else ", ".join(ws[:-1]) + " e " + ws[-1]


def tips(c: dict, words: list) -> list:
    out, t = [], c["tonality"]
    miss = [_clean(x.split(" ‖ ")[0]) for x in t["missing"]]
    extra = [x.split(" ‖ ")[0] for x in t["extra"]]
    if miss:
        out.append(f"Fai una pausa dopo {_join(miss)}, come il modello.")
    if extra:
        commas = len(extra) > 1 and all(f"{_clean(x)}," in words for x in extra)
        names = _join([_clean(x) for x in extra])
        out.append(f"Non fermarti alle virgole: dopo {names} il modello continua." if commas
                   else f"Non fermarti dopo {names}: il modello continua.")
    acc = [g for g in c["tonicity"]["groups"] if not g["same"]]
    if acc:
        out.append(f"Metti l'accento su {_join([g['model'] for g in acc])}, non su {_join([g['student'] for g in acc])}.")
    tone = [g for g in c["tone"]["groups"] if g["same"] is False]
    if tone:
        g = tone[-1]
        out.append(f"Dopo **{g['tone_word']}** fai {DIRS[g['model']['dir']]} la voce fino alla fine, come il modello.")
    r = c["rhythm"]
    if r["long_function_words"]:
        out.append(f"Dì più veloce **{' '.join(r['long_function_words'][:3])}**: sono parole piccole, il modello le comprime.")
    elif r["syllable_timed"] or r["function_words_heavy"]:
        out.append("Accorcia le sillabe senza accento: il modello le dice più veloci.")
    return out[:3]


def student_view(r: dict, piece: dict) -> dict:
    g = r["gate"]
    if not g["ok"]:
        return {"gate": {"ok": False, "message": g["message"], "missing": g["missing"], "wrong": g["wrong"]}}
    c, m = r["comparison"], r["model"]
    w0, w1 = m["words"][0]["raw_start"], m["words"][-1]["raw_end"]
    tt, ss = np.array(c["time"]["t"]), np.array(c["time"]["st"])
    keep = (tt >= w0) & (tt <= w1)
    idx = np.linspace(0, max(0, keep.sum() - 1), min(60, int(keep.sum()))).astype(int) if keep.sum() else []
    student = _curve({"pitch": {"t": tt[keep].tolist(), "st": ss[keep].tolist()}}, w0, w1) if len(idx) else []
    cards = {k: c[src]["outcome"] for k, src in (("pause", "tonality"), ("accent", "tonicity"), ("melody", "tone"), ("rhythm", "rhythm"))}
    bad = sum(1 for v in cards.values() if v == "da allenare")
    return {"gate": {"ok": True}, "cards": cards, "tips": tips(c, piece["words"]),
            "headline": "Come il modello!" if not bad else "Ci sei quasi" if bad <= 2 else "Continua ad allenarti",
            "curves": {"model": _curve(m, w0, w1), "student": student},
            "word_times": {"model": [[round(piece["start"] + w["raw_start"] - w0, 3), round(piece["start"] + w["raw_end"] - w0, 3)] for w in m["words"]],
                           "student": [[w["raw_start"], w["raw_end"]] for w in r["student"]["words"]]}}


def _stale(d: dict) -> bool:
    return d.get("status") == "running" and (d.get("started_at") or d.get("created_at") or "") < datetime.fromtimestamp(time.time() - 300, timezone.utc).isoformat()


def tts_audio(text: str, accent: str, speed: float | None = None) -> bytes:
    from routers.elevenlabs import _get_elevenlabs_client
    from elevenlabs import VoiceSettings
    vid = US_VOICE_STEVE if accent == "US" else RP_VOICE_GEORGE
    cfg = dict(voice_profile(vid) or GEORGE_TTS)
    model_id = cfg.pop("model_id")
    if speed and abs(speed - 1.0) > 0.01:
        cfg["speed"] = max(0.7, min(1.2, float(speed)))
    return b"".join(_get_elevenlabs_client().text_to_speech.convert(
        text=text, voice_id=vid, model_id=model_id, voice_settings=VoiceSettings(**cfg), output_format="mp3_44100_128"))


def snr_db(data: bytes) -> float:
    import parselmouth
    with tempfile.NamedTemporaryFile(suffix=".wav") as f:
        f.write(data)
        f.flush()
        iv = parselmouth.Sound(f.name).convert_to_mono().to_intensity(minimum_pitch=100, time_step=0.01).values[0]
    p95 = float(np.percentile(iv, 95))
    live = iv[iv > p95 - 60]
    return round(p95 - float(np.percentile(live, 5)), 1)


def build_shadowing_router(db, get_current_user) -> APIRouter:
    router = APIRouter(prefix="/shadowing")
    sources, attempts = db.shadow_sources, db.shadow_attempts
    running = set()
    os.makedirs(CACHE, exist_ok=True)

    async def student(user: dict = Depends(get_current_user)) -> dict:
        if not await can("shadowing-lab", user):
            raise HTTPException(403, "Lo Shadowing Lab è riservato agli abbonati")
        return user

    def spawn(coro):
        task = asyncio.create_task(coro)
        running.add(task)
        task.add_done_callback(running.discard)

    async def source(src: str, user: dict) -> tuple:
        if src in CATALOG:
            return _model(src), str(DIR / f"{src}.wav"), SAMPLES[src]["dialect"], {"name": CATALOG[src]["name"], "kind": "catalog"}
        d = await sources.find_one({"_id": src})
        if not d or (d["kind"] == "upload" and d["owner"] != user["username"]):
            raise HTTPException(404, "Audio non trovato")
        if d["status"] != "ready":
            raise HTTPException(409, "Audio ancora in preparazione")
        path = os.path.join(CACHE, f"{src}{d['ext']}")
        if not os.path.exists(path):
            blob = await asyncio.to_thread(get_object, d["audio_key"])
            if not blob:
                raise HTTPException(404, "Audio non disponibile")
            with open(path, "wb") as f:
                f.write(blob[0])
        return d["analysis"], path, d["dialect"], {"name": d["name"], "kind": d["kind"]}

    async def build_source(sid: str, data: bytes, ext: str, dialect: str):
        try:
            key = f"shadowing/{sid}{ext}"
            if not await asyncio.to_thread(put_object, key, data, "audio/mpeg" if ext == ".mp3" else "audio/wav"):
                raise RuntimeError("audio upload failed")
            res = await asyncio.wait_for(_run(data, f"clip{ext}", dialect), JOB_TIMEOUT_S)
            if res.get("degraded") or not res["words"]:
                raise StudentError("Non riesco ad analizzare questo audio: prova con una voce sola e chiara.")
            await sources.update_one({"_id": sid}, {"$set": {"status": "ready", "analysis": res, "audio_key": key}})
        except Exception as e:  # noqa: BLE001
            log.exception("shadowing source %s failed", sid)
            await sources.update_one({"_id": sid}, {"$set": {"status": "failed", "error": friendly(e), "detail": repr(e)[:500]}})

    async def build_tts_source(sid: str, data: bytes, dialect: str, tk: dict):
        try:
            key = f"shadowing/{sid}.mp3"
            if not await asyncio.to_thread(put_object, key, data, "audio/mpeg"):
                raise RuntimeError("audio upload failed")
            al = await asyncio.wait_for(align_phones(data, tk["prons"], strict=True), JOB_TIMEOUT_S)
            fill_missing(al["words"])
            words = [{"word": w, "start": a["start"], "end": a["end"]} for w, a in zip(tk["words"], al["words"])]
            with tempfile.NamedTemporaryFile(suffix=".mp3") as f:
                f.write(data)
                f.flush()
                res = await run_cpu(analyze, f.name, words, tk["display"], dialect, al["words"], _cfg())
            res["metrics"].update(aligner=al["meta"], source="known_text")
            await sources.update_one({"_id": sid}, {"$set": {"status": "ready", "analysis": res, "audio_key": key}})
        except Exception as e:  # noqa: BLE001
            log.exception("shadowing tts source %s failed", sid)
            await sources.update_one({"_id": sid}, {"$set": {"status": "failed", "error": friendly(e), "detail": repr(e)[:500]}})

    @router.get("/clips")
    async def clips(accent: str = "RP", _: dict = Depends(student)):
        out = []
        for sid, meta in CATALOG.items():
            if _accent(SAMPLES[sid]["dialect"]) != _accent(accent):
                continue
            les = lesson(_model(sid), True)
            secs = sum(p["dur"] for s in les for p in s["pieces"])
            out.append({"id": sid, **meta, "accent": _accent(accent), "sentences": len(les), "minutes": max(1, round(secs * 12 / 60))})
        return out

    @router.get("/lesson/{src}")
    async def get_lesson(src: str, user: dict = Depends(student)):
        full, _, dialect, meta = await source(src, user)
        return {"id": src, **meta, "accent": _accent(dialect), "sentences": lesson(full, meta["kind"] == "catalog", meta["kind"] == "tts")}

    @router.get("/audio/{src}")
    async def audio(src: str, user: dict = Depends(student)):
        _, path, _, _ = await source(src, user)
        return FileResponse(path, headers={"Cache-Control": "private, no-store"})

    @router.post("/upload")
    async def upload(file: UploadFile = File(...), accent: str = Form("RP"), user: dict = Depends(student)):
        data = await file.read()
        ext = os.path.splitext(file.filename or "")[1].lower()
        if ext not in READABLE or not data or len(data) > 10 * 1024 * 1024:
            raise HTTPException(400, "Carica un file audio (mp3, wav, ogg) fino a 10 MB")
        try:
            seconds = await run_cpu(_duration, data, ext)
        except Exception:  # noqa: BLE001
            raise HTTPException(400, "Non riesco a leggere questo file audio")
        if seconds > MAX_CLIP_S + 0.5:
            raise HTTPException(400, too_long_message(seconds))
        sid = f"u_{uuid.uuid4().hex[:16]}"
        await sources.insert_one({"_id": sid, "kind": "upload", "owner": user["username"], "dialect": _accent(accent), "ext": ext,
                                  "name": file.filename or "Il tuo audio", "status": "running", "created_at": datetime.now(timezone.utc).isoformat()})
        spawn(build_source(sid, data, ext, _accent(accent)))
        return {"id": sid, "status": "running"}

    async def generate(sid: str, text: str, accent: str):
        try:
            cached = os.path.join(CACHE, f"{sid}.mp3")
            if os.path.exists(cached):
                os.remove(cached)
            tk = spoken_tokens(text, accent == "RP")
            await sources.update_one({"_id": sid}, {"$set": {"display": tk["display"], "tts_text": tk["tts"]}})
            data = await asyncio.wait_for(asyncio.to_thread(tts_audio, tk["tts"], accent), 60)
        except Exception as e:  # noqa: BLE001
            log.exception("shadowing tts %s failed", sid)
            await sources.update_one({"_id": sid}, {"$set": {"status": "failed", "error": GENERIC_FAIL, "detail": repr(e)[:500]}})
            return
        await build_tts_source(sid, data, accent, tk)

    async def regenerate(d: dict):
        await sources.update_one({"_id": d["_id"]}, {"$set": {"status": "running", "version": TTS_VERSION, "error": None,
                                                              "started_at": datetime.now(timezone.utc).isoformat()}})
        await generate(d["_id"], d["text"], d["dialect"])

    booted_at = datetime.now(timezone.utc).isoformat()

    async def regenerate_outdated():
        """System job: re-reads every saved reading with the current voice settings (never counts toward the daily limit)."""
        await asyncio.sleep(30)
        done = 0
        async for d in sources.find({"kind": "tts", "$or": [{"version": {"$ne": TTS_VERSION}}, {"status": "running"}]},
                                     {"text": 1, "dialect": 1, "status": 1, "version": 1, "started_at": 1, "created_at": 1}):
            if d["status"] == "running" and (d.get("started_at") or d.get("created_at") or "") >= booted_at:
                continue
            try:
                await regenerate(d)
                done += 1
            except Exception:  # noqa: BLE001
                log.exception("shadowing regen %s failed", d["_id"])
        if done:
            log.info("shadowing: %d saved readings regenerated with voice settings %s", done, TTS_VERSION)

    @router.on_event("startup")
    async def _regen_on_start():
        spawn(regenerate_outdated())

    @router.post("/tts")
    async def tts(body: dict = Body(...), user: dict = Depends(student)):
        text, accent = (body.get("text") or "").strip(), _accent(body.get("accent"))
        if not text or len(text) > TTS_MAX:
            raise HTTPException(400, f"Testo vuoto o oltre {TTS_MAX} caratteri")
        sid = "t_" + hashlib.sha256(f"{accent}|{text}".encode()).hexdigest()[:20]
        d = await sources.find_one({"_id": sid}, {"status": 1, "version": 1, "text": 1, "dialect": 1, "started_at": 1, "created_at": 1})
        if d and (_stale(d) or (d.get("version") != TTS_VERSION and d["status"] != "running")):
            spawn(regenerate(d))
            return {"id": sid, "status": "running"}
        if d and d["status"] != "failed":
            return {"id": sid, "status": d["status"]}
        day = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        if not d and await sources.count_documents({"kind": "tts", "created_by": user["username"], "created_at": {"$gte": day}}) >= TTS_PER_DAY:
            raise HTTPException(429, f"Hai già creato {TTS_PER_DAY} letture nuove oggi: domani potrai crearne altre. "
                                     "Le letture che hai già fatto restano sempre disponibili.")
        now = datetime.now(timezone.utc).isoformat()
        await sources.update_one({"_id": sid}, {"$set": {"kind": "tts", "owner": None, "dialect": accent, "ext": ".mp3", "text": text, "version": TTS_VERSION,
                                                         "name": "Voce di George (britannico)" if accent == "RP" else "Voce di Steve (americano)",
                                                         "status": "running", "started_at": now},
                                                "$setOnInsert": {"created_by": user["username"], "created_at": now}}, upsert=True)
        spawn(generate(sid, text, accent))
        return {"id": sid, "status": "running"}

    @router.get("/sources/{src}")
    async def source_status(src: str, user: dict = Depends(student)):
        d = await sources.find_one({"_id": src}, {"analysis": 0})
        if not d or (d["kind"] == "upload" and d["owner"] != user["username"]):
            raise HTTPException(404, "Audio non trovato")
        if _stale(d):
            d["status"], d["error"] = "failed", GENERIC_FAIL
        return {"id": src, "status": d["status"], "error": d.get("error")}

    @router.post("/predict")
    async def rules(body: dict = Body(...), _: dict = Depends(student)):
        text = (body.get("text") or "")[:2000]
        return {"label": "Prevista dalle regole", "groups": predict(text, _accent(body.get("accent"))),
                "notice": "Previsione dalle regole: un parlante reale può spezzare, accentare e intonare diversamente secondo l'intenzione."}

    @router.post("/attempt")
    async def attempt(src: str = Form(...), piece: str = Form(...), file: UploadFile = File(...), user: dict = Depends(student)):
        data = await file.read()
        if not data or len(data) > 10 * 1024 * 1024:
            raise HTTPException(400, "Registrazione non valida: riprova")
        jid = uuid.uuid4().hex
        await attempts.insert_one({"_id": jid, "owner": user["username"], "src": src, "piece": piece, "status": "running",
                                   "created_at": datetime.now(timezone.utc).isoformat()})

        async def work():
            try:
                full, path, dialect, _ = await source(src, user)
                try:
                    a, b = (int(x) for x in piece[1:].split("-"))
                    p = _piece(full, a, b)
                except (ValueError, IndexError):
                    raise StudentError("Pezzo non trovato: torna alle voci e riprova.")
                try:
                    seconds = await run_cpu(_duration, data, ".wav")
                except Exception:  # noqa: BLE001
                    raise StudentError("Non riesco a leggere la registrazione: riprova.")
                if seconds > p["dur"] + 3.5:
                    raise StudentError("Registrazione troppo lunga per questo pezzo: riprova.")
                snr = await run_cpu(snr_db, data)
                if snr < MIN_SNR_DB:
                    await attempts.update_one({"_id": jid}, {"$set": {"status": "done", "snr_db": snr,
                                                                      "result": {"gate": {"ok": False, "noisy": True, "message": NOISY_MSG, "missing": [], "wrong": []}}}})
                    return
                r = await asyncio.wait_for(compare_attempt(full, path, dialect, p, data), JOB_TIMEOUT_S)
                upd = {"status": "done", "result": student_view(r, p), "snr_db": snr}
            except Exception as e:  # noqa: BLE001
                log.exception("shadowing attempt %s failed (src=%s piece=%s)", jid, src, piece)
                upd = {"status": "failed", "error": friendly(e), "detail": repr(e)[:500]}
            await attempts.update_one({"_id": jid}, {"$set": upd})
        spawn(work())
        return {"id": jid, "status": "running"}

    @router.post("/client-error")
    async def client_error(body: dict = Body(...), user: dict = Depends(get_current_user)):
        doc = {k: str(body.get(k, ""))[:2000] for k in ("message", "stack", "component", "stage", "src", "piece", "ua", "url")}
        doc.update(owner=user.get("username"), created_at=datetime.now(timezone.utc).isoformat())
        await db.shadow_client_errors.insert_one(doc)
        log.warning("SHADOWING_CLIENT_ERROR owner=%s stage=%s src=%s piece=%s msg=%s ua=%s", doc["owner"], doc["stage"], doc["src"], doc["piece"], doc["message"], doc["ua"][:120])
        return {"ok": True}

    @router.get("/attempts")
    async def history(src: str, piece: str, user: dict = Depends(student)):
        docs = await attempts.find({"owner": user["username"], "src": src, "piece": piece, "status": "done", "result.gate.ok": True},
                                   {"result.cards": 1, "result.headline": 1, "created_at": 1}).sort("created_at", 1).to_list(50)
        return [{"id": d["_id"], "created_at": d["created_at"], "cards": d["result"]["cards"]} for d in docs]

    @router.get("/attempts/{jid}")
    async def get_attempt(jid: str, user: dict = Depends(student)):
        d = await attempts.find_one({"_id": jid, "owner": user["username"]})
        if not d:
            raise HTTPException(404, "Tentativo non trovato")
        if d["status"] == "running" and d.get("started_at", d["created_at"]) < datetime.fromtimestamp(time.time() - 300, timezone.utc).isoformat():
            d["status"], d["error"] = "failed", GENERIC_FAIL
        return {"id": d.pop("_id"), **{k: d.get(k) for k in ("status", "result", "error", "piece", "src")}}

    return router
