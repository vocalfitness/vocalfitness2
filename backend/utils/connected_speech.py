"""Connected speech layer over the segmental transcription (canonical v1.0). Premium only: never sent to free users.

Cascade order: weak forms → elision → assimilation → linking → flapping. Level 1 = linking only.
"""
import re

VOWELS = "aeiouæɑɒɔəɛɜɪʊʌɚɝ"
PHONES = sorted(["aɪə", "aʊə", "tʃ", "dʒ", "aɪ", "aʊ", "eɪ", "ɔɪ", "əʊ", "oʊ", "ɪə", "eə", "ʊə", "iː", "uː", "ɑː", "ɔː", "ɜː"], key=len, reverse=True)
SPACE_RE = re.compile(r"[ \t]+")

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


def _link(word: dict, nxt: dict, dialect: str):
    a, b = parse_ipa(word["ipa"]), parse_ipa(nxt["ipa"])
    if not a or not b or not is_vowel(b[0][0]):
        return None
    last = a[-1][0]
    if not is_vowel(last) or last in ("ɚ", "ɝ"):
        return {"kind": "cat", "rule": "LINK-05"}
    spelled_r = re.search(r"re?$", word["text"].lower().replace("’", "'"))
    if dialect == "RP" and spelled_r and last in R_VOWELS:
        return {"kind": "r", "rule": "LINK-01"}
    if last in J_VOWELS:
        return {"kind": "j", "rule": "LINK-03"}
    if last in W_VOWELS:
        return {"kind": "w", "rule": "LINK-04"}
    return None


def connect(tokens: list, dialect: str, level: int = 1) -> list:
    """Segmental tokens (weak forms on) → tokens with `parts` and `link` (link = how the word joins the next one)."""
    out = []
    for i, t in enumerate(tokens):
        if "status" not in t:
            out.append(dict(t))
            continue
        w = {"text": t["text"], "status": t["status"], "parts": [{"t": t["ipa"]}] if t["ipa"] else []}
        gap, nxt = tokens[i + 1:i + 2], tokens[i + 2:i + 3]
        if t["ipa"] and gap and nxt and "status" not in gap[0] and SPACE_RE.fullmatch(gap[0]["text"]) and nxt[0].get("ipa"):
            link = _link(t, nxt[0], dialect)
            if link:
                w["link"] = link
        out.append(w)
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
        out.append({"cat": "‿", "r": "ɹ‿", "j": "ʲ", "w": "ʷ"}.get(kind, ""))
        skip = kind in ("cat", "r")
    return "".join(out)


def used_rules(levels: dict) -> dict:
    ids = {t["link"]["rule"] for toks in levels.values() for t in toks if t.get("link")}
    ids |= {p["rule"] for toks in levels.values() for t in toks for p in t.get("parts", []) if p.get("rule")}
    return {i: RULES[i] for i in sorted(ids)}
