"""Phoneme alignment via an external provider (ALIGNER_PROVIDER = modal | replicate). Returns None on any failure (caller falls back to Praat-only)."""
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
MODAL_APP, MODAL_CLS = "vocalfitness-aligner", "Aligner"
TIMEOUT_S = 150
MODAL_TIMEOUT_S = 60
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


async def _replicate(wav: bytes, phones: str) -> dict:
    head = {"Authorization": f"Bearer {os.environ['REPLICATE_API_TOKEN']}"}
    t0 = time.perf_counter()
    file_id = None
    try:
        async with httpx.AsyncClient(timeout=60) as c:
            up = await c.post(f"{API}/files", headers=head, files={"content": ("clip.wav", wav, "audio/wav")})
            up.raise_for_status()
            file_id = up.json()["id"]
            ver = (await c.get(f"{API}/models/{MODEL}", headers=head)).json()["latest_version"]["id"]
            r = await c.post(f"{API}/predictions", headers=head, json={"version": ver, "input": {"audio": up.json()["urls"]["get"], "phones": phones}})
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
        res["meta"].update(predict_s=(pred.get("metrics") or {}).get("predict_time"), prediction_id=pred["id"])
        return res
    finally:
        if file_id:
            try:
                async with httpx.AsyncClient(timeout=15) as c:
                    await c.delete(f"{API}/files/{file_id}", headers=head)
            except Exception:  # noqa: BLE001
                pass


async def _modal(wav: bytes, phones: str) -> dict:
    import modal
    aligner = modal.Cls.from_name(MODAL_APP, MODAL_CLS)()
    return json.loads(await asyncio.wait_for(aligner.align.remote.aio(wav, phones), MODAL_TIMEOUT_S))


PROVIDERS = {"modal": _modal, "replicate": _replicate}


async def align(wav: bytes, words: list, dialect: str) -> dict | None:
    return await align_phones(wav, phones_for(words, dialect))


class AlignerError(RuntimeError):
    pass


async def align_phones(wav: bytes, prons: list, strict: bool = False) -> dict | None:
    provider = (os.environ.get("ALIGNER_PROVIDER") or "modal").strip().lower()
    if provider not in PROVIDERS:
        return None
    t0 = time.perf_counter()
    try:
        res = await PROVIDERS[provider](wav, json.dumps(prons))
        res["meta"].update(provider=provider, total_s=round(time.perf_counter() - t0, 1))
        return res
    except Exception as e:  # noqa: BLE001
        log.warning("%s align failed: %s", provider, e)
        if strict:
            raise AlignerError(f"L'allineatore non ha risposto entro {MODAL_TIMEOUT_S} secondi: riprova tra poco."
                               if isinstance(e, asyncio.TimeoutError) else "Allineatore non disponibile: riprova tra poco.") from e
        return None


def fill_missing(words: list) -> list:
    """Gives a time span to words the aligner could not place (no phones), between their neighbours."""
    known = [i for i, w in enumerate(words) if "start" in w]
    if not known:
        raise AlignerError("Allineatore non disponibile: riprova tra poco.")
    for i, w in enumerate(words):
        if "start" in w:
            continue
        prev = next((words[k]["end"] for k in range(i - 1, -1, -1) if "start" in words[k]), words[known[0]]["start"])
        nxt = next((words[k]["start"] for k in range(i + 1, len(words)) if "start" in words[k]), max(prev, words[known[-1]]["end"]))
        w["start"], w["end"] = prev, max(prev, nxt)
    return words
