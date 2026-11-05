"""Read-only provenance inventory of every phoneme-card audio file (Lab refs + words + mnemonic).

Usage: python /app/tools/audit_provenance.py <base_url> <admin_user> <admin_pass> <out.json>
Only GET requests on cards and audio files (first 16 KB). Never writes.
"""
import asyncio
import json
import re
import struct
import sys

import httpx

VOICES = {"mIrm7gNC": "ElevenLabs · voce clonata Prof. Dapper", "JBFqnCBs": "ElevenLabs · George (RP)"}
LIBS = {"soundsamerican": "Sounds American", "sounds_american": "Sounds American", "rachel": "Rachel's English",
        "forvo": "Forvo", "cambridge": "Cambridge", "oxford": "Oxford", "youglish": "YouGlish",
        "wiki": "Wikimedia", "commons": "Wikimedia", "seeingspeech": "Seeing Speech", "ipachart": "IPA chart"}
IPA_WORDS = {"open", "close", "mid", "near", "front", "back", "central", "rounded", "unrounded", "vowel", "consonant",
             "fricative", "plosive", "stop", "nasal", "approximant", "affricate", "lateral", "voiced", "voiceless",
             "alveolar", "bilabial", "dental", "labiodental", "velar", "glottal", "palatal", "postalveolar", "retroflex",
             "sibilant", "tap", "flap", "trill", "schwa", "diphthong"}
BR1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
BR2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
SR = {3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000]}


def id3_tags(b: bytes) -> dict:
    if b[:3] != b"ID3":
        return {}
    size = (b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]
    i, end, out = 10, min(10 + size, len(b)), {}
    while i + 10 <= end and b[i:i + 4].strip(b"\0"):
        fid = b[i:i + 4].decode("latin1", "ignore")
        ln = struct.unpack(">I", b[i + 4:i + 8])[0]
        data = b[i + 10:i + 10 + ln]
        if fid[0] in "TC" or fid == "COMM":
            txt = data[1:].replace(b"\0", b" ").decode("utf-16" if data[:1] in (b"\x01", b"\x02") else "latin1", "ignore").strip()
            if txt:
                out[fid] = txt[:80]
        i += 10 + ln
    return out


def audio_fmt(b: bytes, size: int) -> dict:
    if b[:4] == b"RIFF":
        ch, sr = struct.unpack("<HI", b[22:28])
        return {"fmt": "wav", "sr": sr, "ch": ch}
    if b[:4] == b"OggS":
        return {"fmt": "ogg"}
    j = 0
    if b[:3] == b"ID3":
        j = 10 + ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9])
    while j < len(b) - 4:
        if b[j] == 0xFF and b[j + 1] & 0xE0 == 0xE0:
            ver, bi, si, mode = (b[j + 1] >> 3) & 3, b[j + 2] >> 4, (b[j + 2] >> 2) & 3, b[j + 3] >> 6
            if ver != 1 and si < 3 and bi not in (0, 15):
                kbps = (BR1 if ver == 3 else BR2)[bi]
                enc = "LAME" if b"LAME" in b else ("Lavf" if b"Lavf" in b else "")
                return {"fmt": "mp3", "kbps": kbps, "sr": SR[ver][si], "ch": 1 if mode == 3 else 2,
                        "sec": round(size * 8 / (kbps * 1000), 2), "encoder": enc}
        j += 1
    return {"fmt": "?"}


def classify(url: str, meta: dict) -> tuple[str, str]:
    name = url.rsplit("/", 1)[-1].lower()
    if "test_" in name or "example.com" in url:
        return "Test/segnaposto", "nome di test"
    for k, lib in LIBS.items():
        if k in name:
            return "Libreria esterna", f"nome contiene '{k}' ({lib})"
    if "/uploads/elevenlabs/" in url:
        vid = next((v for v in VOICES if v in url), None)
        return ("ElevenLabs", VOICES[vid]) if vid else ("ElevenLabs", "altra voce: " + (re.findall(r"_([A-Za-z0-9]{8})_\d{9,}", name) or ["?"])[0])
    tokens = set(re.split(r"[_\-.\s]+", re.sub(r"_\d{9,}\.\w+$", "", name)))
    if len(tokens & IPA_WORDS) >= 2:
        return "Libreria esterna (probabile)", "nome identico ai file IPA di Wikimedia Commons (es. 'Near-open front unrounded vowel')"
    if "customer-assets.emergentagent.com" in url:
        return "Mia voce reale (probabile)", "file caricato dal Prof. come allegato in chat"
    if meta.get("TSSE", "").startswith("Lavf") or meta.get("encoder") == "Lavf":
        return "Incerta", "convertito con ffmpeg, origine non desumibile"
    return "Incerta", "nessun indizio nel nome o nei metadati"


async def main(base, user, pwd, out):
    async with httpx.AsyncClient(timeout=25, follow_redirects=True) as c:
        tok = (await c.post(f"{base}/api/auth/login", json={"username": user, "password": pwd})).json()["access_token"]
        h = {"Authorization": f"Bearer {tok}"}
        cards = (await c.get(f"{base}/api/admin/phonemes", headers=h)).json()
        rows, sem = [], asyncio.Semaphore(int(__import__("os").environ.get("CONC", "6")))
        for s in cards:
            d = (await c.get(f"{base}/api/admin/phonemes/{s['id']}", headers=h)).json()
            for dia in ("AmE", "RP"):
                a = (d.get("audio") or {}).get(dia) or {}
                slots = [("lab", "isolated", a.get("isolated"))] + [("lab", f"frase {i + 1}", u) for i, u in enumerate(a.get("examples") or [])]
                for n, w in enumerate(d.get("commonWords") or []):
                    slots.append(("parola", f"parola {n + 1} {w.get('word', '')}", w.get(f"audio{dia}")))
                for kind, slot, u in slots:
                    rows.append({"card": d["id"], "ipa": d.get("ipa"), "published": d.get("published"), "dialect": dia, "kind": kind, "slot": slot, "url": u or ""})
            m = (d.get("mnemonic") or {}).get("audio")
            rows.append({"card": d["id"], "ipa": d.get("ipa"), "published": d.get("published"), "dialect": "-", "kind": "mnemonic", "slot": "mnemonic", "url": m or ""})

        async def probe(r):
            if not r["url"]:
                r["class"], r["why"] = "Vuoto", ""
                return
            u = r["url"] if r["url"].startswith("http") else base + r["url"]
            async with sem:
                try:
                    resp = await c.get(u, headers={"Range": "bytes=0-16383"})
                    size = int((resp.headers.get("content-range") or "/0").split("/")[-1] or 0) or len(resp.content)
                    r["status"], r["bytes"] = resp.status_code, size
                    meta = {**audio_fmt(resp.content, size), **id3_tags(resp.content)} if resp.status_code in (200, 206) else {}
                except Exception as e:  # noqa: BLE001
                    r["status"], meta = type(e).__name__, {}
            r["meta"] = meta
            r["class"], r["why"] = classify(r["url"], meta)
        await asyncio.gather(*(probe(r) for r in rows))
    json.dump(rows, open(out, "w"), ensure_ascii=False, indent=1)
    print(base, "slot", len(rows))


if __name__ == "__main__":
    asyncio.run(main(*sys.argv[1:5]))
