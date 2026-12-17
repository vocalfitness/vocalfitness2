"""Phoneme Studio model: every audio clip remembers the exact text it was made from.

Clip status (per text x dialect):
  ok         link.url == slot url, link.text == current text, confirmed/generated
  redo       text changed after the audio, or manually flagged → hidden from the public card
  unverified audio exists but its origin is unknown (pre-Studio) → admin must listen & confirm
  missing    no audio
"""
import re
from datetime import datetime, timezone

DIALECTS = ("AmE", "RP")
IMAGE_SLOTS = [
    {"slot": "sideView", "label": "Vista laterale (sagittale)", "required": False},
    {"slot": "frontView", "label": "Vista frontale", "required": True},
    {"slot": "frontViewClean", "label": "Vista frontale ritagliata", "required": False},
    {"slot": "articulatory", "label": "Immagine articolatoria", "required": True},
]
MIN_WORDS = 20
AME_VARIANTS_ON_HOLD = {"epsilon-dress-ame", "ah-palm-ame", "oh-thought-ame", "er-nurse-ame", "schwar-letter-ame", "u-goose-ame",
                        "ou-goat-ame", "i-fleece-ame"}  # unpublished 17/12/2026 by the owner: kept, not regenerated
AME_SYMBOLS = {"e-dress": "/ɛ/", "a-palm": "/ɑ/", "o-thought": "/ɔ/", "er-nurse": "/ɝ/", "u-goose": "/u/"}
# Owner's table 17/12/2026: symbol shown per dialect on the 20 vowel cards (written only when the card has none).
VOWEL_SYMBOLS = {
    "i-fleece": ("iː", "i"), "i-kit": ("ɪ", "ɪ"), "e-dress": ("e", "ɛ"), "ae-trap": ("æ", "æ"), "ah-strut": ("ʌ", "ʌ"),
    "o-lot": ("ɒ", "ɑ"), "a-palm": ("ɑː", "ɑ"), "o-thought": ("ɔː", "ɔ"), "u-foot": ("ʊ", "ʊ"), "u-goose": ("uː", "u"),
    "er-nurse": ("ɜː", "ɝ"), "schwa": ("ə", "ə"), "ei-face": ("eɪ", "eɪ"), "ai-price": ("aɪ", "aɪ"), "oi-choice": ("ɔɪ", "ɔɪ"),
    "ou-goat": ("əʊ", "oʊ"), "au-mouth": ("aʊ", "aʊ"), "ie-near": ("ɪə", "ɪr"), "ee-square": ("eə", "ɛr"), "ue-cure": ("ʊə", "ʊr"),
}
RP_VOICE_GEORGE = "JBFqnCBsd6RMkjVDRZzb"  # library-wide RP voice (George, British) — locked by the owner
US_VOICE_STEVE = "6GbJjwgRO844U2uhpyKK"  # Steve Dapper (US): Shadowing Lab "Ascolta e allenati", locked by the owner
# Official generation settings for Steve Dapper US (owner's choice "D", 10/12/2026): every Steve clip uses exactly these.
STEVE_TTS = {"model_id": "eleven_v4", "stability": 0.40, "similarity_boost": 0.75, "style": 0.25, "use_speaker_boost": True}
RP_VOICE_DANIEL_RETIRED = "onwK4e9ZLuTAKqWW03F9"  # retired RP voice → always replaced by George
ADAM_VOICE_RETIRED = "wBXNqKUATyqu0RtYt25i"  # Adam: retired everywhere (was Level Test US)


def voice_profile(voice_id: str):
    """Locked model + settings for a voice, or None when the caller's settings apply."""
    return STEVE_TTS if voice_id == US_VOICE_STEVE else None


def level_test_voice(dialect: str) -> str:
    """Level Test follows the library rule: Steve Dapper US (v4) / George (Adam retired 16/12/2026)."""
    return voice_for(dialect)


def retired_voice_replacement(voice_id: str):
    """Retired voices map to their locked replacement; None if the id is not retired."""
    import os
    if voice_id == os.environ.get("ELEVENLABS_DEFAULT_VOICE_ID", "").strip():
        return voice_for("AmE")
    if voice_id == RP_VOICE_DANIEL_RETIRED:
        return RP_VOICE_GEORGE
    if voice_id == ADAM_VOICE_RETIRED:
        return voice_for("AmE")
    return None


def voice_for(dialect: str) -> str:
    """The ONLY voice allowed for a dialect. Locked by construction, never chosen by hand."""
    import os
    return os.environ["ELEVENLABS_VOICE_US"] if dialect == "AmE" else RP_VOICE_GEORGE
from utils.dialect_rule import ame_ipa, highlights_by_dialect, rp_ipa, word_dialects

MARKUP = re.compile(r"\[([^\]|]+)\|[^\]]*\]")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def norm(t: str) -> str:
    return " ".join((t or "").split())


def plain(t: str) -> str:
    return MARKUP.sub(r"\1", t or "")


def card_dialects(card: dict) -> list:
    ds = [d for d in DIALECTS if d in (card.get("dialects") or [])]
    return ds or list(DIALECTS)


VOICE_PREFIX = {US_VOICE_STEVE[:8]: "Steve Dapper US", RP_VOICE_GEORGE[:8]: "George", "mIrm7gNC": "vecchio clone IT",
                ADAM_VOICE_RETIRED[:8]: "Adam", RP_VOICE_DANIEL_RETIRED[:8]: "Daniel"}
STEVE_V4_SINCE = 1796860800  # 10/12/2026: Steve clips before this were made on eleven_multilingual_v2
TTS_NAME = re.compile(r"_(?P<vid>[A-Za-z0-9]{8})_(?P<ts>\d{9,11})\.\w+$")


def file_meta(url: str, group: str = "") -> dict:
    """Voice / model / date of a clip: from the saved record when present, else deduced from the file name."""
    m = TTS_NAME.search(url or "") if is_tts(url) else None
    if not m:
        return {"voice": None, "model": None, "made_at": None, "deduced": True}
    ts, voice = int(m["ts"]), VOICE_PREFIX.get(m["vid"], f"altra voce ({m['vid']})")
    model = None
    if voice == "Steve Dapper US":
        model = "eleven_v4" if ts >= STEVE_V4_SINCE else "eleven_multilingual_v2"
    return {"voice": voice, "model": model, "made_at": datetime.fromtimestamp(ts, tz=timezone.utc).isoformat(), "deduced": True}


def compliant(dialect: str, meta: dict) -> bool:
    if dialect == "AmE":
        return meta.get("voice") == "Steve Dapper US" and meta.get("model") == "eleven_v4"
    return meta.get("voice") == "George"


def isolated_origin(src: str, url: str) -> str:
    if not url:
        return "manca"
    return {"recorded": "registrato da Steve", "extracted": "ritagliato"}.get(src, "generato (vecchio)" if is_tts(url) else "caricato (da verificare)")


def is_tts(url: str) -> bool:
    return "/elevenlabs/" in (url or "")


def _examples(card: dict, d: str) -> list:
    ex = ((card.get("audio") or {}).get(d) or {}).get("examples") or []
    if isinstance(ex, dict):
        ex = [ex.get(str(k), "") for k in sorted(ex, key=lambda s: int(s) if str(s).isdigit() else 0)]
    return list(ex)


def slots(card: dict) -> list:
    """All (text, dialect) audio slots of a card with their current URL."""
    out, ds, audio = [], card_dialects(card), card.get("audio") or {}
    ipa = (card.get("ipa") or "").strip()
    for d in ds:
        out.append({"key": f"isolated-{d}", "group": "isolated", "dialect": d, "index": 0, "text": ipa,
                    "label": card.get("displayIpa") or f"/{ipa}/", "url": ((audio.get(d) or {}).get("isolated") or "")})
    for i, ex in enumerate(card.get("exampleSentences") or []):
        txt = (ex or {}).get("text") or ""
        for d in ds:
            arr = _examples(card, d)
            out.append({"key": f"example-{i}-{d}", "group": "examples", "dialect": d, "index": i, "text": txt,
                        "label": txt, "url": arr[i] if i < len(arr) else ""})
    mn = card.get("mnemonic") or {}
    for d in ds:
        out.append({"key": f"mnemonic-{d}", "group": "mnemonic", "dialect": d, "index": 0, "text": mn.get("phrase") or "",
                    "label": plain(mn.get("phrase") or ""), "url": mn.get(f"audio{d}") or ""})
    for i, w in enumerate(card.get("commonWords") or []):
        for d in word_dialects((w or {}).get("w") or "", ipa, ds):
            out.append({"key": f"word-{i}-{d}", "group": "words", "dialect": d, "index": i, "text": (w or {}).get("w") or "",
                        "label": (w or {}).get("w") or "", "ipa": (w or {}).get("ipa") or "", "url": (w or {}).get(f"audio{d}") or ""})
    return [s for s in out if norm(s["text"])]


def status(slot: dict, link: dict) -> str:
    if not slot["url"]:
        return "missing"
    if not link or link.get("url") != slot["url"]:
        return "unverified"
    if norm(link.get("text")) != norm(slot["text"]) or link.get("state") == "redo":
        return "redo"
    return "ok" if link.get("state") == "verified" else "unverified"


def annotated(card: dict) -> list:
    links = ((card.get("studio") or {}).get("clips")) or {}
    res = []
    for s in slots(card):
        link = links.get(s["key"]) or {}
        st = status(s, link)
        src = link.get("source") if link.get("source") and link.get("url") == s["url"] else ("tts" if is_tts(s["url"]) else ("upload" if s["url"] else ""))
        meta = ({"voice": link.get("voice"), "model": link.get("model"), "made_at": link.get("at"), "deduced": False}
                if link.get("voice") and link.get("url") == s["url"] else file_meta(s["url"]))
        if src in ("recorded", "upload") and meta["deduced"] and not meta["voice"]:
            meta = {**meta, "voice": "registrazione" if src == "recorded" else None}
        res.append({**s, "status": st, "source": src, "extracted": link.get("extracted") if src == "extracted" else None,
                    "made_from": link.get("text") if st == "redo" and norm(link.get("text")) != norm(s["text"]) else None,
                    **meta, "compliant": src in ("recorded", "extracted") or compliant(s["dialect"], meta),
                    "origin": ((link.get("extracted") or {}).get("label") if src == "extracted" and isinstance(link.get("extracted"), dict) else None) or isolated_origin(src, s["url"]) if s["group"] == "isolated" else None})
    return res


def normalize_legacy(card: dict) -> dict:
    """One-off on first Studio open: legacy single `audio` on mnemonic/words → dialect field.
    The admin's own recordings (non-ElevenLabs) win over TTS, per product rule."""
    target = card_dialects(card)[0]
    replaced = []

    def fix(entity: dict, where: str):
        legacy = entity.get("audio")
        if not isinstance(legacy, str):
            return
        if not legacy:
            entity.pop("audio", None)
            return
        cur = entity.get(f"audio{target}") or ""
        newer = is_tts(legacy) and is_tts(cur) and (file_meta(legacy)["made_at"] or "") > (file_meta(cur)["made_at"] or "")
        if not cur or (not is_tts(legacy) and is_tts(cur)) or newer:
            if cur:
                replaced.append({"where": where, "url": cur})
            entity[f"audio{target}"] = legacy
        entity.pop("audio", None)

    mn = dict(card.get("mnemonic") or {})
    fix(mn, "mnemonic")
    words = [dict(w or {}) for w in card.get("commonWords") or []]
    for i, w in enumerate(words):
        fix(w, f"word-{i}")
    audio = dict(card.get("audio") or {})
    for d in DIALECTS:
        if d in audio:
            audio[d] = {**(audio[d] or {}), "examples": _examples(card, d)}
    return {"mnemonic": mn, "commonWords": words, "audio": audio,
            "studio": {"clips": {}, "initialized_at": now_iso(), "replaced_tts": replaced}}


def set_slot_url(card: dict, key: str, url: str) -> dict:
    """Return the $set ops writing `url` into the slot `key`."""
    kind, *rest = key.split("-")
    d = rest[-1]
    if kind == "isolated":
        return {f"audio.{d}.isolated": url}
    if kind == "example":
        i = int(rest[0])
        arr = _examples(card, d)
        arr += [""] * (i + 1 - len(arr))
        arr[i] = url
        return {f"audio.{d}.examples": arr}
    if kind == "mnemonic":
        return {f"mnemonic.audio{d}": url}
    if kind == "word":
        return {f"commonWords.{int(rest[0])}.audio{d}": url}
    raise ValueError(key)


def images(card: dict) -> list:
    a = card.get("assets") or {}
    return [{**s, "url": a.get(s["slot"]) or ""} for s in IMAGE_SLOTS]


def summary(card: dict) -> dict:
    clips = annotated(card)
    counts = {k: sum(1 for c in clips if c["status"] == k) for k in ("ok", "redo", "unverified", "missing")}
    ex = [e for e in card.get("exampleSentences") or [] if norm((e or {}).get("text"))]
    words = [w for w in card.get("commonWords") or [] if norm((w or {}).get("w"))]
    ipa, ds = (card.get("ipa") or "").strip(), card_dialects(card)
    per_dialect = {d: sum(1 for w in words if d in word_dialects(w["w"], ipa, ds)) for d in ds}
    texts = {"examples": len(ex) >= 3, "mnemonic": bool(norm((card.get("mnemonic") or {}).get("phrase"))),
             "words": all(n >= MIN_WORDS for n in per_dialect.values()), "guide": bool(norm((card.get("pronunciationGuide") or {}).get("body")))}
    imgs = images(card)
    blockers = []
    if not texts["examples"]:
        blockers.append("Servono 3 frasi d'esempio")
    if not texts["mnemonic"]:
        blockers.append("Manca la frase mnemonica")
    for d, n in per_dialect.items():
        if n < MIN_WORDS:
            blockers.append(f"Servono almeno {MIN_WORDS} parole comuni valide in {d} (ora {n})")
    if counts["missing"]:
        blockers.append(f"{counts['missing']} audio mancanti")
    if counts["redo"]:
        blockers.append(f"{counts['redo']} audio da rifare")
    for im in imgs:
        if im["required"] and not im["url"]:
            blockers.append(f"Manca l'immagine: {im['label']}")
    return {"clips": counts, "clips_total": len(clips), "texts": texts, "words_per_dialect": per_dialect,
            "images_have": sum(1 for i in imgs if i["url"]), "images_total": len(imgs),
            "verified": bool(card.get("studio")) and counts["unverified"] == 0,
            "blockers": blockers, "ready": not blockers}


def public_filter(doc: dict) -> dict:
    """Studio cards only: hide 'redo' clips and apply the dialect rule (word shown only where it has the phoneme)."""
    if not doc.get("studio"):
        return doc
    ipa, ds = (doc.get("ipa") or "").strip(), card_dialects(doc)
    for w in doc.get("commonWords") or []:
        w["dialects"] = word_dialects(w.get("w") or "", ipa, ds)
        w["ipaAmE"], w["ipaRP"] = ame_ipa(w.get("w") or "", ipa), rp_ipa(w.get("w") or "", ipa)
        for d in DIALECTS:
            if d not in w["dialects"]:
                w.pop(f"audio{d}", None)
    for e in doc.get("exampleSentences") or []:
        e["highlightsByDialect"] = highlights_by_dialect(e.get("highlights"), ipa, ds)
    if doc.get("mnemonic"):
        doc["mnemonic"]["highlightsByDialect"] = highlights_by_dialect(doc["mnemonic"].get("highlights"), ipa, ds)
    for c in annotated(doc):
        if c["status"] != "redo":
            continue
        kind, d, i = c["group"], c["dialect"], c["index"]
        if kind == "isolated":
            doc["audio"][d]["isolated"] = ""
        elif kind == "examples":
            doc["audio"][d]["examples"][i] = ""
        elif kind == "mnemonic":
            doc["mnemonic"][f"audio{d}"] = ""
        else:
            doc["commonWords"][i][f"audio{d}"] = ""
    doc.pop("studio", None)
    return doc
