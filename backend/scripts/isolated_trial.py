"""Trial (owner request 17/12/2026): h_d isolated phonemes for 6 cards × AmE/RP, emailed for listening. Writes nothing to the cards."""
import asyncio
import os
import sys
import time

sys.path.insert(0, "/app/backend")
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")

from routers.crm_common import safe_send
from routers.shadowing import tts_audio
from storage_helper import init_storage, put_object
from utils.hd_extract import cut
from utils.prosody_align import align_phones

TRIAL = [
    ("u-foot", "/ʊ/", "hood", {"AmE": ["HH", "UH1", "D"], "RP": ["HH", "UH1", "D"]}, "UH"),
    ("i-fleece", "/iː/ · AmE /i/", "heed", {"AmE": ["HH", "IY1", "D"], "RP": ["HH", "IY1", "D"]}, "IY"),
    ("ae-trap", "/æ/", "had", {"AmE": ["HH", "AE1", "D"], "RP": ["HH", "AE1", "D"]}, "AE"),
    ("ei-face", "/eɪ/", "hayed", {"AmE": ["HH", "EY1", "D"], "RP": ["HH", "EY1", "D"]}, "EY"),
    ("s-sip", "/s/", "essay", {"AmE": ["EH1", "S", "EY0"], "RP": ["EH1", "S", "EY0"]}, "S"),
    ("p-pen", "/p/", "upper", {"AmE": ["AH1", "P", "ER0"], "RP": ["AH1", "P", "AH0"]}, "P"),
]
VOICE = {"AmE": ("US", "Steve Dapper US · eleven_v4"), "RP": ("UK", "George")}


async def one(card, word, pron, target, dialect):
    accent, voice = VOICE[dialect]
    mp3 = await asyncio.to_thread(tts_audio, f"{word.capitalize()}.", accent)
    res = await align_phones(mp3, [pron], strict=True)
    ph = next((p for p in res["words"][0]["phones"] if p["p"] == target), None)
    if not ph:
        raise RuntimeError(f"allineatore: {target} non trovato in {res['words'][0]['phones']}")
    out = await asyncio.to_thread(cut, mp3, "mp3", ph["start"], ph["end"], target)
    name = f"isolated-trial/{card}_{dialect}_{word}_{int(time.time())}.wav"
    put_object(name, out["wav"], "audio/wav")
    put_object(name.replace(".wav", "_carrier.mp3"), mp3, "audio/mpeg")
    return {"card": card, "dialect": dialect, "word": word, "voice": voice, "file": f"/api/uploads/{name}",
            "label": "ritagliato (da verificare)" if out["stop"] else "ritagliato", "wav": out["wav"], "carrier": mp3, **out}


async def main():
    init_storage()
    rows, files = [], []
    for card, sym, word, prons, target in TRIAL:
        for d in ("AmE", "RP"):
            try:
                r = await one(card, word, prons[d], target, d)
                rows.append(f"<tr><td>{sym}</td><td>{d}</td><td>{word}</td><td>{r['voice']}</td><td>{r['aligned'][0]}–{r['aligned'][1]} s</td>"
                            f"<td>{r['core_s']} s</td><td>{r['label']}</td></tr>")
                files += [(f"{card}_{d}_{word}.wav", r["wav"], "audio/wav"), (f"{card}_{d}_{word}_parola.mp3", r["carrier"], "audio/mpeg")]
                print("OK", card, d, r["aligned"], r["core_s"], r["file"])
            except Exception as e:  # noqa: BLE001
                rows.append(f"<tr><td>{sym}</td><td>{d}</td><td>{word}</td><td colspan=4>ERRORE: {e}</td></tr>")
                print("ERR", card, d, e)
    html = ("<p>Prova fonema isolato (metodo h_d). Per ogni fonema: il ritaglio (.wav) e la parola di partenza (_parola.mp3).</p>"
            "<table border=1 cellpadding=4 style='border-collapse:collapse'><tr><th>Fonema</th><th>Dialetto</th><th>Parola</th><th>Voce</th>"
            "<th>Segmento allineato</th><th>Parte tenuta</th><th>Stato</th></tr>" + "".join(rows) + "</table>")
    print("MAIL", safe_send("admissions+prova-isolati@vocalfitness.org", "Prova fonemi isolati h_d (5 fonemi + FACE)", html, files))


if __name__ == "__main__":
    asyncio.run(main())
