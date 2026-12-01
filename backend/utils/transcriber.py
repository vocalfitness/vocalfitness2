"""Text → IPA transcriber (segmental). Deterministic: CMUdict (US) + Britfone (RP), never an LLM.

Word status: dict (dictionary) · derived (inflection of a dictionary word) · estimated (RP converted
from the US entry) · uncertain (estimated, vowel not decidable from US) · missing (not transcribed).
"""
import json
import re
from functools import lru_cache
from pathlib import Path

from utils.dialect_rule import BRITFONE_NOTATION, _britfone_raw, _is_vowel, _render

WEAK_FILE = Path(__file__).resolve().parent.parent / "data" / "weak_forms.json"
EXCEPTIONS_FILE = Path(__file__).resolve().parent.parent / "data" / "rp_exceptions.json"
RP_LETTERS = {"a": "eɪ", "b": "biː", "c": "siː", "d": "diː", "e": "iː", "f": "ef", "g": "dʒiː", "h": "eɪtʃ", "i": "aɪ", "j": "dʒeɪ",
              "k": "keɪ", "l": "el", "m": "em", "n": "en", "o": "əʊ", "p": "piː", "q": "kjuː", "r": "ɑː", "s": "es", "t": "tiː",
              "u": "juː", "v": "viː", "w": "dʌbəljuː", "x": "eks", "y": "waɪ", "z": "zed"}
TOKEN_RE = re.compile(r"[A-Za-z]+(?:['’][A-Za-z]+)*|\d+(?:[.,]\d+)*|[^A-Za-z\d]+")
VOWEL_RE = re.compile(r"[aeiouy]+")
VOWEL_Y_RE = re.compile(r"[aeiou]*y|[aeiou]+")
KEEP_ABBR = {"mrs", "ms"}
DAY_RE = re.compile(r"(mon|tues|wednes|thurs|fri|satur|sun)days?")
ALIAS = {"mr": "mister", "dr": "doctor"}

CONS = {"B": "b", "CH": "tʃ", "D": "d", "DH": "ð", "F": "f", "G": "ɡ", "HH": "h", "JH": "dʒ", "K": "k", "L": "l",
        "M": "m", "N": "n", "NG": "ŋ", "P": "p", "R": "ɹ", "S": "s", "SH": "ʃ", "T": "t", "TH": "θ", "V": "v",
        "W": "w", "Y": "j", "Z": "z", "ZH": "ʒ"}
US_VOWEL = {"AA": "ɑ", "AE": "æ", "AO": "ɔ", "AW": "aʊ", "AY": "aɪ", "EH": "ɛ", "EY": "eɪ", "IH": "ɪ", "IY": "iː",
            "OW": "oʊ", "OY": "ɔɪ", "UH": "ʊ", "UW": "uː"}
RP_VOWEL = {"AW": "aʊ", "AY": "aɪ", "EH": "e", "EY": "eɪ", "IH": "ɪ", "OW": "əʊ", "OY": "ɔɪ", "UH": "ʊ", "UW": "uː"}
STRESS = {"1": "ˈ", "2": "ˌ"}
SIBILANT = {"s", "z", "ʃ", "ʒ", "tʃ", "dʒ"}
VOICELESS = {"p", "t", "k", "f", "θ", "s", "ʃ", "tʃ"}
BATH_AFTER = {("F",), ("S",), ("TH",), ("N", "S"), ("N", "T"), ("N", "CH"), ("M", "P")}


@lru_cache(maxsize=1)
def _cmu() -> dict:
    import cmudict
    return cmudict.dict()


def _strip(pron: list) -> list:
    return [p.rstrip("012") for p in pron]


@lru_cache(maxsize=None)
def cmu_pron(word: str):
    """First CMUdict entry, skipping abbreviations expanded to another word (dr → drive, feb → february)."""
    prons = _cmu().get(word)
    if not prons:
        return None
    pron = prons[0]
    if len(pron) > len(word) + 1 and word not in KEEP_ABBR and (len(word) <= 4 or not re.search(r"[aeiouy]", word)) and not spelled(word):
        return None
    return pron


def _letters_us(word: str) -> list:
    return [x for ch in word for x in (["EY1"] if ch == "a" else _cmu()[ch][0])]


def spelled(word: str) -> bool:
    """CMUdict reads the word letter by letter (tv, bbc, usa)."""
    prons = _cmu().get(word)
    return bool(prons) and len(word) > 1 and word.isalpha() and _strip(prons[0]) == _strip(_letters_us(word))


def spell(word: str, rp: bool) -> str:
    if rp:
        names = [RP_LETTERS[ch] for ch in word]
        return "".join(("ˈ" if i == len(names) - 1 else "ˌ" if i == 0 else "") + n for i, n in enumerate(names))
    return _show(us_phones(_letters_us(word)))


@lru_cache(maxsize=1)
def rp_exceptions() -> dict:
    return json.loads(EXCEPTIONS_FILE.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def weak_forms() -> dict:
    return json.loads(WEAK_FILE.read_text(encoding="utf-8"))


def _is_v(ph) -> bool:
    return bool(ph) and ph[-1].isdigit()


def us_phones(pron: list) -> list:
    out = []
    for ph in pron:
        if not _is_v(ph):
            out.append((CONS[ph], ""))
            continue
        base, d = ph[:-1], ph[-1]
        tok = {"AH": "ə" if d == "0" else "ʌ", "ER": "ɚ" if d == "0" else "ɝ"}.get(base) or {"IY0": "i", "UW0": "u"}.get(ph) or US_VOWEL[base]
        out.append((tok, STRESS.get(d, "")))
    return out


def _vowel_letters(word: str, n: int):
    """Spelling of each vowel phone (letters, text before, text after), or None when it cannot be aligned."""
    for rx in (VOWEL_RE, VOWEL_Y_RE):
        for w in (word, re.sub(r"(?<=[^aeiouy])e(s|d)?$", "", word) if len(word) > 3 else word):
            hits = [m for m in rx.finditer(w) if not (m.group() == "y" and m.start() == 0)]
            if len(hits) == n:
                return [(m.group(), word[:m.start()], word[m.end():]) for m in hits]
    return None


def _schwa(word, g, after, pron, i, vi, n_v) -> str:
    """Unstressed CMU AH0 → RP ə / ɪ / ʊ / aɪ from the spelling."""
    nxt = pron[i + 1] if i + 1 < len(pron) else None
    last = vi == n_v - 1
    if g == "i" and ((last and after == "le") or after.startswith("zation") or after.startswith("sation")):
        return "aɪ"
    if vi == 0 and i == 0 and word.startswith(("un", "up")):
        return "ʌ"
    if g in ("i", "y", "ui"):
        return "ɪ"
    if g == "u" and i and pron[i - 1] == "Y":
        return "ʊ"
    if g == "e" and (vi == 0 or (last and after in ("s", "d", "t", "ss", "st", "ts")) or (not last and nxt in ("S", "T", "K", "G"))):
        return "ɪ"
    if g == "a" and last and after in ("ge", "te", "ges"):
        return "ɪ"
    return "ə"


def us_to_rp(word: str, pron: list):
    """General American (CMUdict) → RP in library notation. Returns (phones, uncertain)."""
    n_v = sum(_is_v(p) for p in pron)
    letters = _vowel_letters(word, n_v)
    out, unsure, vi, i = [], False, -1, 0
    while i < len(pron):
        ph = pron[i]
        nxt = pron[i + 1] if i + 1 < len(pron) else None
        nxt2 = pron[i + 2] if i + 2 < len(pron) else None
        if not _is_v(ph):
            if ph == "R":
                if _is_v(nxt):
                    out.append(("ɹ", ""))
            else:
                out.append((CONS[ph], ""))
                if ph in ("T", "D", "N") and nxt and nxt[:-1] in ("UW", "UH") and letters \
                        and re.match(r"u(?!i)|ew|eu", letters[vi + 1][0] + letters[vi + 1][2][:1]) and (nxt[:-1] == "UW" or nxt2 == "R"):
                    out.append(("j", ""))
            i += 1
            continue
        vi += 1
        base, d = ph[:-1], ph[-1]
        st = STRESS.get(d, "")
        if ph == "AH0" and nxt == "W" and _is_v(nxt2) and i:
            out.append(("ʊ", ""))
            i += 2
            continue
        g, before, after = letters[vi] if letters else ("", "", "")
        coda_r = nxt == "R" and not _is_v(nxt2)
        pre_r = nxt == "R" and _is_v(nxt2)
        tok = None
        if base == "ER":
            if d == "0":
                tok = "ə"
            elif _is_v(nxt) and (g in ("o", "ou") or (g == "u" and after.startswith("rr"))):
                tok = "ʌ"
            else:
                tok = "ɜː"
            out.append((tok, st))
            if _is_v(nxt):
                out.append(("ɹ", ""))
            i += 1
            continue
        if nxt == "R":
            if base == "AA":
                tok = "ɒ" if pre_r and g.startswith("o") else "ɑː"
            elif base == "AO":
                tok = "ɔː"
                if pre_r and d != "1" and after == "ry":
                    tok, st = "ə", ""
                elif pre_r and g == "o" and d == "1":
                    tok = "ɒ"
                    unsure = unsure or not after.startswith("rr")
            elif base in ("IH", "IY"):
                tok = "ɪ" if pre_r and (g in ("i", "y") or d == "0") else "ɪə"
                unsure = unsure or (pre_r and d != "0" and g in ("e", ""))
            elif base == "EH":
                tok = "eə"
                if pre_r and d != "1" and after == "ry":
                    tok, st = "ə", ""
                elif pre_r and g in ("e", ""):
                    tok = "e"
                    unsure = unsure or not g
                elif pre_r and re.fullmatch(r"r(e|es|ed|ing|er|ers)", after):
                    tok = "eə"
                elif pre_r:
                    tok = "æ"
                    unsure = unsure or not after.startswith("rr")
            elif base in ("UH", "UW"):
                tok = "ʊə"
            elif base in ("AW", "AY") and (coda_r or d == "1"):
                tok = RP_VOWEL[base] + "ə"
            if tok:
                out.append((tok, st))
                i += 2 if coda_r else 1
                continue
        if base == "AA":
            if g in ("au", "aw"):
                tok = "ɔː"
            elif g.startswith("o") or g in ("e", "ua") or (g == "a" and re.search(r"(w|wh|qu)$", before)):
                tok = "ɒ"
            else:
                tok, unsure = ("ɑː" if g else "ɒ"), True
        elif base == "AO":
            if not g:
                tok, unsure = "ɔː", True
            else:
                tok = "ɒ" if g == "o" else "ɔː"
        elif base == "AE":
            tok = "æ"
            ctx = tuple(pron[i + 1:i + 3])
            hit = ctx[:1] if ctx[:1] in BATH_AFTER else ctx if ctx in BATH_AFTER else None
            if d != "0" and hit and hit != ("M", "P"):
                unsure = True
                rest = pron[i + 1 + len(hit):]
                if d == "1" and hit in (("F",), ("S",), ("N", "S")) and not (rest and _is_v(rest[0])):
                    tok = "ɑː"
        elif base == "AH":
            tok = "ʌ" if d != "0" else _schwa(word, g, after, pron, i, vi, n_v)
        elif base == "IY":
            final = nxt is None or (nxt in ("Z", "D") and nxt2 is None)
            tok = "i" if final and d != "1" and n_v > 1 else "ɪ" if d == "0" or nxt == "AH0" else "iː"
        elif base == "UW":
            tok = "ʊ" if d == "0" and _is_v(nxt) else "uː"
        elif base == "IH" and d == "0" and g == "i" and (after.startswith(("zation", "sation")) or (vi == n_v - 1 and after == "le")):
            tok = "aɪ"
        else:
            tok = RP_VOWEL[base]
        out.append((tok, st))
        i += 1
    vs = [k for k, (t, _) in enumerate(out) if _is_vowel(t)]
    for n, k in enumerate(vs):
        t, s_ = out[k]
        nxt_primary = n + 1 < len(vs) and out[vs[n + 1]][1] == "ˈ"
        if s_ == "ˌ" and ((t in ("ɪ", "e", "æ", "ə") and nxt_primary) or (n == len(vs) - 1 and t == "i")):
            out[k] = (t, "")
    return out, unsure


def _rp_dict(word: str):
    raw = _britfone_raw().get(word)
    if not raw:
        return None
    best = next((p for p in raw if any(s == "ˈ" for _, s in p)), raw[0])
    if DAY_RE.fullmatch(word):
        best = next((p for p in raw if p[-1][0] == "eɪ" or p[-2][0] == "eɪ"), best)
        best = [(t, "" if s == "ˌ" else s) for t, s in best]
    return [(BRITFONE_NOTATION.get(t, t), s) for t, s in best]


def _us_dict(word: str):
    pron = cmu_pron(word)
    return us_phones(pron) if pron else None


def _plural(last: str) -> list:
    return [("ɪ", ""), ("z", "")] if last in SIBILANT else [("s" if last in VOICELESS else "z", "")]


def _past(last: str) -> list:
    return [("ɪ", ""), ("d", "")] if last in ("t", "d") else [("t" if last in VOICELESS else "d", "")]


def _suffixes(rp: bool) -> list:
    er = "ə" if rp else "ɚ"
    weak = "ɪ" if rp else "ə"
    fixed = lambda *toks: (lambda last: [(t, "") for t in toks])  # noqa: E731
    return [
        ("'m", [""], fixed("m"), False), ("'ve", [""], fixed("v"), False), ("'ll", [""], fixed("l"), False), ("'d", [""], fixed("d"), False),
        ("'s", [""], _plural, False), ("ies", ["y"], fixed("z"), False), ("es", ["", "e"], _plural, False), ("s", [""], _plural, False),
        ("ied", ["y"], fixed("d"), False), ("ed", ["", "e", "-"], _past, False),
        ("ing", ["", "e", "-"], fixed("ɪ", "ŋ"), True),
        ("ily", ["y"], fixed("l", "i"), False), ("ly", [""], fixed("l", "i"), False),
        ("iest", ["y"], fixed(weak, "s", "t"), True), ("ier", ["y"], fixed(er), True),
        ("est", ["", "e", "-"], fixed(weak, "s", "t"), True), ("er", ["", "e", "-"], fixed(er), True),
        ("ness", [""], fixed("n", weak, "s"), False), ("less", [""], fixed("l", weak, "s"), False),
        ("ful", [""], fixed("f", "ə", "l"), False), ("ment", [""], fixed("m", "ə", "n", "t"), False),
    ]


def inherit(word: str, lookup, rp: bool):
    """Pronunciation of an inflected word from its dictionary base (classes ← class)."""
    for suf, bases, tail, vowel_initial in _suffixes(rp):
        if not word.endswith(suf) or len(word) - len(suf) < (1 if suf[0] == "'" else 2):
            continue
        stem = word[:-len(suf)]
        if "e" in bases and re.fullmatch(r"[^aeiou]*[aeiou][^aeiouwxy]", stem):
            bases = ["e"] + [b for b in bases if b != "e"]
        for b in bases:
            if b == "-":
                if len(stem) < 3 or stem[-1] != stem[-2]:
                    continue
                base = stem[:-1]
            else:
                base = stem + b
            ph = lookup(base) if len(base) >= 3 or suf[0] == "'" else None
            if not ph:
                continue
            ph = list(ph)
            if suf in ("ily", "iest", "ier") and ph[-1][0] == "i":
                ph[-1] = ("ɪ", ph[-1][1])
            if suf == "ly" and ph[-1][0] == "l":
                return ph + [("i", "")]
            if vowel_initial and base.endswith("le") and len(ph) > 2 and ph[-1][0] == "l" and ph[-2][0] == "ə":
                del ph[-2]
            if rp and vowel_initial and re.search(r"re?$", base) and ph[-1][0] != "ɹ":
                ph.append(("ɹ", ""))
            return ph + tail(ph[-1][0])
    return None


REDUCED = {"ə", "ɪ", "i", "ʊ"}
SAME_SET = [{"æ", "ɑː"}, {"ɒ", "ɔː", "ɑː"}, {"ɒ", "ʌ"}, {"e", "eə", "æ"}, {"ɪ", "ɪə", "iː"}, {"ʌ", "ɜː"}, {"uː", "ʊə", "ɔː"}]


def _flat(ph: list) -> list:
    """Comparable form: ɪ+ə ≡ ɪə, ʊ+ə ≡ ʊə; yod ignored."""
    out = []
    for t, s in ph:
        if t in ("ɪə", "ʊə"):
            out += [(t[0], s), ("ə", "")]
        elif t != "j":
            out.append((t, s))
    return out


def _agree(a: list, b: list) -> bool:
    """Inherited form vs the estimate from the US entry: same consonants, stress and compatible vowels."""
    a, b = _flat(a), _flat(b)
    if len(a) != len(b):
        return False
    for (x, sx), (y, sy) in zip(a, b):
        if x == y:
            continue
        if (sx == "ˈ") != (sy == "ˈ") or not (_is_vowel(x) and _is_vowel(y)):
            return False
        if not ((x in REDUCED and y in REDUCED) or any(x in s and y in s for s in SAME_SET)):
            return False
    return True


def derive(w: str, rp: bool):
    ph = inherit(w, _rp_dict if rp else _us_dict, rp)
    us = cmu_pron(w) if rp else None
    if ph and us and (sum(_is_v(p) for p in us) != sum(_is_vowel(t) for t, _ in ph) or not _agree(ph, us_to_rp(w.replace("'", ""), us)[0])):
        return None
    return ph


def _show(phones: list) -> str:
    prim = [i for i, (_, s) in enumerate(phones) if s == "ˈ"]
    phones = [(t, "ˌ" if i in prim[:-1] else s) for i, (t, s) in enumerate(phones)]
    toks = ["g" if t == "ɡ" else t for t, _ in phones]
    return _render(toks, {i: s for i, (_, s) in enumerate(phones) if s}).strip("/").replace("g", "ɡ")


def word_ipa(word: str, dialect: str, weak: bool = False, next_vowel: bool = False):
    """→ (ipa | None, status)."""
    w = word.lower().replace("’", "'")
    rp = dialect == "RP"
    if word == "US":
        return spell("us", rp), "dict"
    entry = weak_forms().get(w)
    if entry:
        f = entry["RP" if rp else "US"]
        if weak:
            return (f.get("weak_before_vowel") if next_vowel else None) or f["weak"], "dict"
        return f["strong"], "dict"
    w = ALIAS.get(w, w)
    if rp and w in rp_exceptions():
        return rp_exceptions()[w], "estimated" if rp_exceptions()[w] else "missing"
    if spelled(w):
        return spell(w, rp), "dict"
    lookup = _rp_dict if rp else _us_dict
    ph = lookup(w)
    if ph:
        return _show(ph), "dict"
    ph = derive(w, rp)
    if ph:
        return _show(ph), "derived"
    if rp:
        flags = []

        def estimate(base):
            pron = cmu_pron(base)
            if not pron:
                return None
            est, unsure = us_to_rp(base.replace("'", ""), pron)
            flags.append(unsure)
            return est
        ph = estimate(w) or inherit(w, estimate, True)
        if ph:
            return _show(ph), "uncertain" if flags[-1] else "estimated"
    if word.isupper() and word.isalpha() and 2 <= len(word) <= 5:
        return spell(w, rp), "dict"
    return None, "missing"


def transcribe(text: str, dialect: str = "RP", weak: bool = False) -> list:
    """→ [{text, ipa, status}] for words, {text} for everything in between (spaces, punctuation)."""
    raw = TOKEN_RE.findall(text)
    out = []
    for i, tok in enumerate(raw):
        if tok[0].isdigit():
            out.append({"text": tok, "ipa": None, "status": "missing"})
        elif not tok[0].isalpha():
            out.append({"text": tok})
        else:
            nxt = next((t for t in raw[i + 1:] if t[0].isalnum()), None) if raw[i + 1:i + 2] and raw[i + 1].isspace() else None
            nv = False
            if weak and nxt and nxt[0].isalpha():
                n_ipa, _ = word_ipa(nxt, dialect)
                nv = bool(n_ipa) and n_ipa.lstrip("ˈˌ")[0] in "aeiouæɑɒɔəɛɜɪʊʌɚɝ"
            ipa, status = word_ipa(tok, dialect, weak, nv)
            out.append({"text": tok, "ipa": ipa, "status": status})
    return out
