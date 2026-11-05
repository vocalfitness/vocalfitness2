"""Whisper (whisper-1) key routing + health telemetry, shared by Level Test and Vocal Lab.

Priority: the owner's OPENAI_API_KEY; the Emergent universal key is only an emergency
fallback. Keys are read from env at call time and NEVER logged (errors are logged by
exception class only, because provider messages can echo a masked key).
"""
import logging
import os
import time
from datetime import datetime, timedelta, timezone

try:
    from emergentintegrations.llm.openai import OpenAISpeechToText
except Exception:  # noqa: BLE001
    OpenAISpeechToText = None

logger = logging.getLogger(__name__)
_PLACEHOLDERS = {"", "REPLACE_IN_PANEL"}
_DB = None


def set_asr_db(database):
    global _DB
    _DB = database


def _keys():
    own = os.environ.get("OPENAI_API_KEY", "").strip()
    uni = os.environ.get("EMERGENT_LLM_KEY", "").strip()
    out = []
    if own not in _PLACEHOLDERS and not own.startswith("sk-emergent"):
        out.append(("own", own))
    if uni:
        out.append(("universal", uni))
    return out


def asr_configured() -> bool:
    return bool(OpenAISpeechToText) and bool(_keys())


def active_source() -> str | None:
    k = _keys()
    return k[0][0] if k else None


async def _record(ok: bool, source: str, ms: int, where: str, fallback: bool = False):
    if _DB is None:
        return
    now = datetime.now(timezone.utc).isoformat()
    upd = {"$set": {"key": "asr_health", f"last_{'success' if ok else 'failure'}": now, "last_source": source},
           "$push": {"calls": {"$each": [{"t": now, "ok": ok, "ms": ms, "source": source, "where": where, "fallback": fallback}], "$slice": -500}}}
    if not ok:
        upd["$push"]["failures"] = {"$each": [now], "$slice": -200}
    try:
        await _DB.lms_config.update_one({"key": "asr_health"}, upd, upsert=True)
    except Exception:  # noqa: BLE001
        logger.debug("asr health persist failed")


async def with_openai_key(where: str, call, record: bool = False):
    """Run `call(api_key)` with the owner key first, universal key as fallback.
    `record=True` feeds the Whisper health telemetry."""
    keys = _keys()
    if not keys:
        raise RuntimeError("OpenAI key not configured")
    last = None
    for i, (source, key) in enumerate(keys):
        t0 = time.perf_counter()
        try:
            resp = await call(key)
            if record:
                await _record(True, source, int((time.perf_counter() - t0) * 1000), where, fallback=i > 0)
            return resp
        except Exception as e:  # noqa: BLE001
            last = e
            logger.warning("openai %s failed with %s key: %s", where, source, type(e).__name__)
            if record:
                await _record(False, source, int((time.perf_counter() - t0) * 1000), where, fallback=i > 0)
    raise RuntimeError(f"OpenAI call failed ({type(last).__name__})")


async def whisper(file_factory, where: str, **kwargs):
    """Whisper with key priority. `file_factory()` returns a fresh file per attempt."""
    if not asr_configured():
        raise RuntimeError("ASR not configured")
    return await with_openai_key(
        where, lambda key: OpenAISpeechToText(api_key=key).transcribe(file=file_factory(), model="whisper-1", **kwargs), record=True)


async def health(db) -> dict:
    doc = await db.lms_config.find_one({"key": "asr_health"}, {"_id": 0, "key": 0}) or {}
    cutoff = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat()
    calls = [c for c in (doc.get("calls") or []) if c.get("t", "") >= cutoff]
    ok_ms = [c["ms"] for c in calls if c.get("ok")]
    by = {s: [c["ms"] for c in calls if c.get("ok") and c.get("source") == s] for s in ("own", "universal")}
    ls, lf = doc.get("last_success"), doc.get("last_failure")
    return {
        "configured": asr_configured(),
        "active_key": active_source(),
        "status": "degraded" if (lf and (not ls or lf >= ls)) else "ok",
        "last_success": ls,
        "last_failure": lf,
        "last_source": doc.get("last_source"),
        "failures_24h": len([t for t in (doc.get("failures") or []) if t >= cutoff]),
        "calls_24h": len(calls),
        "avg_latency_ms_24h": round(sum(ok_ms) / len(ok_ms)) if ok_ms else None,
        "avg_latency_ms_by_key_24h": {s: (round(sum(v) / len(v)) if v else None) for s, v in by.items()},
        "fallbacks_24h": len([c for c in calls if c.get("ok") and c.get("fallback")]),
    }
