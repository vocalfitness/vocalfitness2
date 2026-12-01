"""Connected speech layer over the segmental transcription (canonical v1.0). Premium only: never sent to free users.

Cascade order: weak forms → elision → assimilation → linking → flapping. Level 1 = linking only.
"""
import json
import re
from functools import lru_cache
from pathlib import Path

VOWELS = "aeiouæɑɒɔəɛɜɪʊʌɚɝ"
PHONES = sorted(["aɪə", "aʊə", "tʃ", "dʒ", "aɪ", "aʊ", "eɪ", "ɔɪ", "əʊ", "oʊ", "ɪə", "eə", "ʊə", "iː", "uː", "ɑː", "ɔː", "ɜː"], key=len, reverse=True)
SPACE_RE = re.compile(r"[ \t]+")


@lru_cache(maxsize=1)
def lexicon() -> dict:
    return json.loads((Path(__file__).resolve().parent.parent / "data" / "cs_lexicon.json").read_text(encoding="utf-8"))


RULES = {
    "LINK-01": {"name": "Linking /r/", "level": 1, "dialects": ["RP"], "grade": "Obbligatoria in RP",
                "text": "La parola finisce con una ‹r› scritta e la successiva inizia per vocale: la /ɹ/ si pronuncia e lega le due parole."},
    "LINK-03": {"name": "Linking /j/", "level": 1, "dialects": ["RP", "US"], "grade": "Obbligatoria",
                "text": "Dopo /iː/, /aɪ/, /eɪ/, /ɔɪ/ e prima di vocale compare un /j/ di transizione: è un glide leggero, non una consonante piena."},
    "LINK-04": {"name": "Linking /w/", "level": 1, "dialects": ["RP", "US"], "grade": "Obbligatoria",
                "text": "Dopo /uː/, /aʊ/, /əʊ/ e prima di vocale compare un /w/ di transizione: è un glide leggero, non una consonante piena."},
    "LINK-05": {"name": "Catenation", "level": 1, "dialects": ["RP", "US"], "grade": "Obbligatoria",
                "text": "La consonante finale si lega alla vocale iniziale della parola successiva: i suoni non cambiano, cambia la sillabazione percepita."},
}
RULES.update({
    "ELID-01": {"name": "Elisione di /t/ e /d/", "level": 2, "dialects": ["RP", "US"], "grade": "Comune",
                "text": "/t/ o /d/ finale stretta tra due consonanti cade (next day, hand made). Vale per /st/, /ft/, /nd/, /ld/, mai per il passato in -ed. Il /d/ di \"and\" cade sempre."},
    "ELID-02": {"name": "Semplificazione del cluster", "level": 2, "dialects": ["RP", "US"], "grade": "Comune",
                "text": "In un gruppo di tre o più consonanti cade quella centrale (acts, months, exactly)."},
    "ELID-03": {"name": "Caduta di /h/ nelle parole funzionali", "level": 2, "dialects": ["RP", "US"], "grade": "Comune",
                "text": "he, him, his, her, has, have, had atoni perdono la /h/, tranne a inizio frase o dopo una pausa. Non cade mai nelle parole piene (house, happy)."},
    "ELID-04": {"name": "Caduta dello schwa", "level": 2, "dialects": ["RP", "US"], "grade": "Comune",
                "text": "Lo /ə/ di una sillaba atona cade e la parola perde una sillaba (memory, family, different)."},
    "ELID-05": {"name": "\"of\" senza /v/", "level": 2, "dialects": ["RP", "US"], "grade": "Comune",
                "text": "Davanti a consonante \"of\" si riduce a /ə/ (cup of tea). Davanti a vocale la /v/ resta e lega."},
    "ASSIM-02": {"name": "Yod-coalescence", "level": 2, "dialects": ["RP", "US"], "grade": "Comune",
                 "text": "/t/ + /j/ si fondono in /tʃ/, /d/ + /j/ in /dʒ/ (don't you, did you)."},
    "ASSIM-03": {"name": "Yod-coalescence in sillaba tonica", "level": 1, "dialects": ["RP"], "grade": "Variante RP",
                 "text": "Forma di riferimento RP con /tj/, /dj/. La variante moderna con /tʃ/, /dʒ/ è comune ma non ancora categorica: qui è mostrata accanto, non applicata."},
    "LINK-02": {"name": "Intrusive /r/", "level": 2, "dialects": ["RP"], "grade": "Comune",
                "text": "Dopo /ə/, /ɑː/, /ɔː/ senza ‹r› scritta e prima di vocale si inserisce una /ɹ/ non etimologica (law and order).",
                "note": "Comune nel parlato naturale; alcuni contesti formali lo evitano."},
    "FLAP-01": {"name": "Flapping", "level": 2, "dialects": ["US"], "grade": "Obbligatoria in GenAm colloquiale",
                "text": "/t/ e /d/ tra vocali (o dopo /ɹ/) diventano il tap /ɾ/: dentro la parola solo se la vocale seguente è atona (better, city), a fine parola davanti a qualsiasi vocale (get it, shut up)."},
})
RULES.update({
    "ASSIM-01": {"name": "Assimilazione di luogo", "level": 3, "dialects": ["RP", "US"], "grade": "Parlato veloce / informale", "fast": True,
                 "text": "/t/, /d/, /n/ finali prendono il luogo della consonante che segue: davanti a /p b m/ diventano /p b m/, davanti a /k ɡ/ diventano /k ɡ ŋ/ (good boy, ten girls). È una forma possibile nel parlato veloce, non la norma."},
    "ASSIM-04": {"name": "Yod-coalescence di /s/ e /z/", "level": 3, "dialects": ["RP", "US"], "grade": "Parlato veloce / informale", "fast": True,
                 "text": "/s/ + /j/ si fondono in /ʃ/, /z/ + /j/ in /ʒ/ (this year, miss you). È una forma possibile nel parlato veloce, non la norma."},
    "FLAP-02": {"name": "Nasal flap", "level": 3, "dialects": ["US"], "grade": "Colloquiale GenAm", "fast": True,
                "text": "/nt/ tra vocali, davanti a vocale atona, perde la /t/: winter suona come winner. È una variante colloquiale americana; nel parlato attento la /t/ resta."},
})
RULES.update({
    "GLOT-01": {"name": "Glottide prima di /n/ sillabica", "level": {"US": 2, "RP": 3}, "dialects": ["RP", "US"], "grade": {"US": "Comune, quasi categorica in GenAm", "RP": "Parlato veloce / informale"},
                "text": "Nelle parole in -ten, -ton, -tain la vocale atona scompare, la /n/ fa sillaba da sola e la /t/ diventa un colpo di glottide (button, mountain, important). In americano qui non c'è mai il flap."},
    "GLOT-02": {"name": "Glottide prima di consonante", "level": 2, "dialects": ["RP", "US"], "grade": "Comune",
                "text": "La /t/ finale, dopo vocale, /l/, /ɹ/ o /n/, davanti a una consonante diventa un colpo di glottide (that movie, not now). La /t/ non cade: perde l'esplosione."},
    "GLOT-03": {"name": "Glottide prima di pausa", "level": 2, "dialects": ["RP", "US"], "grade": "Comune",
                "text": "La /t/ finale, dopo vocale, /l/, /ɹ/ o /n/, prima di una pausa o a fine frase diventa un colpo di glottide (What? Wait. Right.)."},
    "GLOT-04": {"name": "Glottide prima di vocale", "level": 3, "dialects": ["US"], "grade": "Parlato veloce / informale", "fast": True,
                "text": "A confine di parola, davanti a vocale, l'americano veloce può usare la glottide al posto del flap (get off). Sono due rese entrambe reali: qui il flap resta nella riga e la glottide è mostrata accanto."},
})
RULES.update({
    "UNREL-01": {"name": "Occlusiva non rilasciata", "level": 2, "dialects": ["RP", "US"], "grade": "Comune", "light": True,
                 "text": "Quando un'occlusiva (/p b t d k ɡ/) è seguita subito da un'altra occlusiva, dentro la parola o tra due parole, la prima non esplode: si scrive con un piccolo angolo dopo la lettera (that boy, doctor, good dog). Il suono resta, non è un'elisione, e non cambia luogo.",
                 "note": "Occlusiva non rilasciata: la senti trattenuta, non esplode."},
    "ASSIM-01-N": {"name": "Assimilazione di luogo della /n/", "level": 2, "dialects": ["RP", "US"], "grade": "Comune",
                   "text": "La /n/ finale davanti a /p b m/ diventa /m/ (ten men, in bed). La nasale prende il luogo della consonante seguente più facilmente di /t/ e /d/, per questo è già del parlato naturale."},
})
N_BILABIAL_LEVEL = 2
STOPS = {"p", "b", "t", "d", "k", "ɡ"}
PLACE = {"p": "pbm", "b": "pbm", "m": "pbm", "k": "kɡŋ", "ɡ": "kɡŋ"}
SIBILANT = {"s": "ʃ", "z": "ʒ"}
INTRUSIVE = {"ə", "ɑː", "ɔː", "ɪə", "eə", "ʊə"}
H_WORDS = {"he", "him", "his", "her", "has", "have", "had"}
ELID_PAIRS = {("s", "t"), ("f", "t"), ("n", "d"), ("l", "d")}
YOD = {"t": "tʃ", "d": "dʒ"}
R_VOWELS = {"ə", "ɑː", "ɔː", "ɜː", "ɪə", "eə", "ʊə", "aɪə", "aʊə"}
J_VOWELS = {"iː", "i", "aɪ", "eɪ", "ɔɪ"}
W_VOWELS = {"uː", "u", "aʊ", "əʊ", "oʊ"}


def is_vowel(tok: str) -> bool:
    return any(ch in VOWELS for ch in tok)


def parse_ipa(ipa: str) -> list:
    """'ˈwɔːtə' → [(phone, stress)], stress carried by the vowel of the marked syllable."""
    out, pending, i = [], "", 0
    while i < len(ipa):
        if ipa[i] in "ˈˌ":
            pending, i = ipa[i], i + 1
            continue
        tok = next((p for p in PHONES if ipa.startswith(p, i)), ipa[i])
        i += len(tok)
        if is_vowel(tok) and pending:
            out.append((tok, pending))
            pending = ""
        else:
            out.append((tok, ""))
    return out


def segments(ipa: str) -> list:
    """IPA string → segments {m: stress mark as written, t: phone, s: stress of the vowel}."""
    out, mark, pending, i = [], "", "", 0
    while i < len(ipa or ""):
        if ipa[i] in "ˈˌ":
            mark = pending = ipa[i]
            i += 1
            continue
        tok = next((p for p in PHONES if ipa.startswith(p, i)), ipa[i])
        i += len(tok)
        out.append({"m": mark, "t": tok, "s": pending if is_vowel(tok) else ""})
        if is_vowel(tok):
            pending = ""
        mark = ""
    return out


def _live(w: dict) -> list:
    return [x for x in w["segs"] if not x.get("gone")]


def _first(w):
    return _live(w)[0]["t"]


def _last(w):
    return _live(w)[-1]


def _change(seg: dict, rule: str, to: str = None):
    seg.update(rule=rule, was=seg.get("was") or seg["t"])
    if to is None:
        seg["gone"] = True
    else:
        seg["t"] = to


def _words(tokens: list) -> list:
    """Word list with `nxt` (next word when only a space separates them) and `pause` (punctuation, line break or end of text follows)."""
    words, gap = [], "start"
    for t in tokens:
        if "status" not in t:
            gap = "space" if gap == "" and SPACE_RE.fullmatch(t["text"]) else "pause"
            if gap == "pause" and words:
                words[-1]["pause"] = True
            continue
        w = {"text": t["text"], "low": t["text"].lower().replace("’", "'"), "status": t["status"], "ipa": t["ipa"], "segs": segments(t["ipa"]), "nxt": None, "prev": None}
        if words and gap == "space" and w["segs"] and words[-1]["segs"]:
            words[-1]["nxt"], w["prev"] = w, words[-1]
        words.append(w)
        gap = ""
    if words:
        words[-1]["pause"] = True
    return words


def _lexical(w: dict, dialect: str):
    for rule in ("ELID-02", "ELID-04"):
        form = lexicon()[rule].get(w["low"], {}).get(dialect)
        if form and form != w["ipa"]:
            w["lex"] = {"rule": rule, "was": w["ipa"]}
            w["segs"] = segments(form)


def _elide(words: list):
    for w in words:
        live = _live(w)
        if w["low"] == "and" and len(live) > 1 and live[-1]["t"] == "d":
            _change(live[-1], "ELID-01")
        if w["low"] in H_WORDS and w["prev"] and live[0]["t"] == "h" and len(live) > 1:
            _change(live[0], "ELID-03")
    for w in words:
        live, nxt = _live(w), w["nxt"]
        if not nxt or is_vowel(_first(nxt)):
            continue
        if w["low"] == "of" and len(live) == 2 and live[-1]["t"] == "v":
            _change(live[-1], "ELID-05")
        elif len(live) > 2 and (live[-2]["t"], live[-1]["t"]) in ELID_PAIRS and not w["low"].endswith("ed") and _first(nxt) not in ("j", "h"):
            _change(live[-1], "ELID-01")


def _assimilate(words: list, level: int):
    for w in words:
        nxt, live = w["nxt"], _live(w)
        last = live[-1]
        if not nxt or len(_live(nxt)) < 2:
            continue
        first = _first(nxt)
        fuse = {**YOD, **(SIBILANT if level >= 3 else {})}
        if first == "j" and last["t"] in fuse:
            rule = "ASSIM-02" if last["t"] in YOD else "ASSIM-04"
            _change(last, rule, fuse[last["t"]])
            _change(_live(nxt)[0], rule)
        elif first in PLACE and last["t"] in "tdn" and len(live) > 1 and is_vowel(live[-2]["t"]):
            early = last["t"] == "n" and first in "pbm" and N_BILABIAL_LEVEL == 2
            to = PLACE[first]["tdn".index(last["t"])]
            if to != last["t"] and level >= (2 if early else 3):
                _change(last, "ASSIM-01-N" if early else "ASSIM-01", to)


def _after_ok(seg: dict) -> bool:
    """What may precede a glottalised /t/: vowel, /l/, /ɹ/, /n/ (also syllabic)."""
    return is_vowel(seg["t"]) or seg["t"] in ("l", "ɹ", "n") or seg["t"].endswith("n̩")


def _syllabic(words: list):
    """GLOT-01: /t/ + unstressed schwa + /n/ (word-final or before a consonant) → /ʔn̩/."""
    for w in words:
        live = _live(w)
        tain = re.search(r"tains?$", w["low"])
        for i in range(1, len(live) - 2):
            t, v, n = live[i:i + 3]
            after = live[i + 3]["t"] if i + 3 < len(live) else None
            if t["t"] == "t" and n["t"] == "n" and not v["s"] and (v["t"] == "ə" or (v["t"] == "ɪ" and tain)) \
                    and _after_ok(live[i - 1]) and not (after and is_vowel(after)):
                t.update(rule="GLOT-01", was="t" + v["t"] + "n", t="ʔn̩")
                if live[i - 1]["t"] == "n":
                    live[i - 1].update(gone=True, hide=True)
                    t["was"] = "n" + t["was"]
                v.update(gone=True, hide=True)
                n.update(gone=True, hide=True)


def _glottal(words: list, dialect: str, level: int):
    """Final /t/ continuum, one outcome per level: GLOT-02 before a consonant, GLOT-03 before a pause, GLOT-04 shown as variant."""
    for w in words:
        live = _live(w)
        last = live[-1]
        if len(live) < 2 or not _after_ok(live[-2]):
            continue
        if last.get("rule") == "FLAP-01" and last["was"] == "t" and level >= 3:
            w["variant"] = {"ipa": "".join(x["m"] + ("ʔ" if x is last else x["t"]) for x in live), "rule": "GLOT-04"}
        if last["t"] != "t" or last.get("rule"):
            continue
        if w.get("pause"):
            _change(last, "GLOT-03", "ʔ")
        elif w["nxt"] and not is_vowel(_first(w["nxt"])) and (dialect == "US" or _first(w["nxt"]) not in STOPS):
            _change(last, "GLOT-02", "ʔ")


def _unreleased(words: list):
    """UNREL-01: a stop right before another stop loses its release; in a run of two, only the later one (word boundary) is marked."""
    for w in words:
        live = _live(w)
        after = live[1:] + ([_live(w["nxt"])[0]] if w["nxt"] else [])
        for i, (x, nxt) in enumerate(zip(live, after)):
            later = i + 1 < len(after) and nxt["t"] in STOPS and after[i + 1]["t"] in STOPS and not nxt.get("rule")
            if x["t"] in STOPS and nxt["t"] in STOPS and not x.get("rule") and not later:
                _change(x, "UNREL-01", x["t"] + "̚")


def _variant(w: dict):
    """ASSIM-03 (RP): stressed /tj/, /dj/ shown with the modern variant, never applied."""
    live = _live(w)
    mono = sum(is_vowel(x["t"]) for x in live) == 1
    for i in range(len(live) - 2):
        if live[i]["t"] in YOD and live[i + 1]["t"] == "j" and (live[i + 2]["s"] == "ˈ" or mono):
            alt = [dict(x) for x in live]
            alt[i]["t"] = YOD[alt[i]["t"]]
            del alt[i + 1]
            return {"ipa": "".join(x["m"] + x["t"] for x in alt), "rule": "ASSIM-03"}
    return None


def _link(w: dict, dialect: str, level: int):
    nxt = w["nxt"]
    if not nxt or not is_vowel(_first(nxt)):
        return None
    last = _last(w)["t"]
    if not is_vowel(last) or last in ("ɚ", "ɝ"):
        return {"kind": "cat", "rule": "LINK-05"}
    if dialect == "RP" and last in R_VOWELS:
        if re.search(r"re?$", w["low"]):
            return {"kind": "r", "rule": "LINK-01"}
        if level >= 2 and last in INTRUSIVE:
            return {"kind": "ir", "rule": "LINK-02"}
    if last in J_VOWELS:
        return {"kind": "j", "rule": "LINK-03"}
    if last in W_VOWELS:
        return {"kind": "w", "rule": "LINK-04"}
    return None


def _flap(words: list):
    for w in words:
        live = _live(w)
        for i, x in enumerate(live):
            if x["t"] not in ("t", "d") or i == 0 or not (is_vowel(live[i - 1]["t"]) or live[i - 1]["t"] == "ɹ"):
                continue
            inside = i + 1 < len(live) and is_vowel(live[i + 1]["t"]) and not live[i + 1]["s"]
            final = i + 1 == len(live) and w["nxt"] and is_vowel(_first(w["nxt"]))
            if inside or final:
                _change(x, "FLAP-01", "ɾ")


def _nasal_flap(words: list):
    for w in words:
        live = _live(w)
        for i in range(2, len(live) - 1):
            if w["low"] != "into" and live[i]["t"] == "t" and live[i - 1]["t"] == "n" and is_vowel(live[i - 2]["t"]) and is_vowel(live[i + 1]["t"]) and not live[i + 1]["s"]:
                _change(live[i], "FLAP-02")


def _parts(w: dict) -> list:
    parts, mark, lex = [], "", w.get("lex")
    for x in w["segs"]:
        if x.get("hide"):
            continue
        if x.get("gone"):
            mark = mark or x["m"]
            parts.append({"t": "", "rule": x["rule"], "was": x["was"], "gone": True})
            continue
        text, mark = (x["m"] or mark) + x["t"], ""
        if x.get("rule"):
            parts.append({"t": text, "rule": x["rule"], "was": x["was"]})
        elif parts and not parts[-1].get("was") or parts and lex and parts[-1].get("rule") == lex["rule"] and not parts[-1].get("gone") and parts[-1].get("was") == lex["was"]:
            parts[-1]["t"] += text
        else:
            parts.append({"t": text, **({"rule": lex["rule"], "was": lex["was"]} if lex else {})})
    return parts


def connect(tokens: list, dialect: str, level: int = 1) -> list:
    """Segmental tokens (weak forms on) → tokens with `parts`, `link` (how the word joins the next) and `variant`."""
    every = _words(tokens)
    words = [w for w in every if w["segs"]]
    if level >= 2:
        for w in words:
            if w["segs"]:
                _lexical(w, dialect)
        _elide(words)
        _assimilate(words, level)
    if level >= RULES["GLOT-01"]["level"][dialect]:
        _syllabic(words)
    for w in words:
        if w["segs"]:
            w["link"] = _link(w, dialect, level)
            w["variant"] = _variant(w) if dialect == "RP" else None
    if level >= 2 and dialect == "US":
        _flap(words)
    if level >= 3 and dialect == "US":
        _nasal_flap(words)
    if level >= 2:
        _glottal(words, dialect, level)
        _unreleased(words)
    out, it = [], iter(every)
    for t in tokens:
        if "status" not in t:
            out.append(dict(t))
            continue
        w = next(it)
        res = {"text": w["text"], "status": w["status"], "parts": _parts(w)}
        res.update({k: w[k] for k in ("link", "variant") if w.get(k)})
        out.append(res)
    return out


def plain(tokens: list) -> str:
    """Text form: ‿ = catenation / linking r, ʲ ʷ = glides."""
    out, skip = [], False
    for t in tokens:
        if "status" not in t:
            if not skip:
                out.append(t["text"])
            skip = False
            continue
        out.append("".join(p["t"] for p in t["parts"]) or f"[{t['text']}]")
        kind = t.get("link", {}).get("kind")
        out.append({"cat": "‿", "r": "ɹ‿", "ir": "ɹ‿", "j": "ʲ", "w": "ʷ"}.get(kind, ""))
        skip = kind in ("cat", "r", "ir")
    return "".join(out)


def used_rules(levels: dict, dialect: str = "RP") -> dict:
    ids = {t["link"]["rule"] for toks in levels.values() for t in toks if t.get("link")}
    ids |= {p["rule"] for toks in levels.values() for t in toks for p in t.get("parts", []) if p.get("rule")}
    ids |= {t["variant"]["rule"] for toks in levels.values() for t in toks if t.get("variant")}
    out = {}
    for i in sorted(ids):
        r = dict(RULES[i])
        if isinstance(r["level"], dict):
            r["level"], r["grade"] = r["level"][dialect], r["grade"][dialect]
            r["fast"] = r["level"] == 3
        out[i] = r
    return out
