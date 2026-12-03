"""Phoneme alignment via the external Replicate model. Returns None on any failure (caller falls back to Praat-only)."""
import asyncio
import json
import logging
import os
import re
import time

import httpx

from utils.transcriber import cmu_pron

API = "https://api.replicate.com/v1"
MODEL = "vocalfitness/phoneme-aligner"
TIMEOUT_S = 150
VOWEL = re.compile(r"\d$")
log = logging.getLogger(__name__)


def phones_for(words: list, dialect: str) -> list:
    keys = [re.sub(r"[^a-z']", "", w.lower()).strip("'") for w in words]
    prons = [list(cmu_pron(k) or []) if k else [] for k in keys]
    if dialect != "RP":
        return prons
    out = []
    for i, pron in enumerate(prons):
        nxt_word = next((p for p in prons[i + 1:i + 2] if p), None)
        kept = []
        for k, p in enumerate(pron):
            nxt = pron[k + 1] if k + 1 < len(pron) else (nxt_word[0] if nxt_word else None)
            if p == "R" and k > 0 and VOWEL.search(pron[k - 1]) and not (nxt and VOWEL.search(nxt)):
                continue
            kept.append(p)
        out.append(kept)
    return out


async def align(wav: bytes, words: list, dialect: str) -> dict | None:
    token = os.environ.get("REPLICATE_API_TOKEN")
    if not token:
        return None
    head = {"Authorization": f"Bearer {token}"}
    t0 = time.perf_counter()
    file_id = None
    try:
        async with httpx.AsyncClient(timeout=60) as c:
            up = await c.post(f"{API}/files", headers=head, files={"content": ("clip.wav", wav, "audio/wav")})
            up.raise_for_status()
            file_id = up.json()["id"]
            ver = (await c.get(f"{API}/models/{MODEL}", headers=head)).json()["latest_version"]["id"]
            r = await c.post(f"{API}/predictions", headers=head,
                             json={"version": ver, "input": {"audio": up.json()["urls"]["get"], "phones": json.dumps(phones_for(words, dialect))}})
            r.raise_for_status()
            pred = r.json()
            while pred["status"] not in ("succeeded", "failed", "canceled"):
                if time.perf_counter() - t0 > TIMEOUT_S:
                    await c.post(pred["urls"]["cancel"], headers=head)
                    raise TimeoutError("replicate timeout")
                await asyncio.sleep(1.5)
                pred = (await c.get(pred["urls"]["get"], headers=head)).json()
        if pred["status"] != "succeeded":
            raise RuntimeError(pred.get("error") or pred["status"])
        res = json.loads(pred["output"])
        res["meta"].update(total_s=round(time.perf_counter() - t0, 1), predict_s=(pred.get("metrics") or {}).get("predict_time"),
                           prediction_id=pred["id"])
        return res
    except Exception as e:  # noqa: BLE001
        log.warning("Replicate align failed: %s", e)
        return None
    finally:
        if file_id:
            try:
                async with httpx.AsyncClient(timeout=15) as c:
                    await c.delete(f"{API}/files/{file_id}", headers=head)
            except Exception:  # noqa: BLE001
                pass
