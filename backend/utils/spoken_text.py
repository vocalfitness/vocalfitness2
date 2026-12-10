"""Turns a typed text into the exact words the TTS voice will say (numbers, symbols, abbreviations, acronyms),
with a pronunciation for every word so the aligner can place each one on the generated audio."""
import re

import inflect

from utils.transcriber import cmu_pron, spelled

_inf = inflect.engine()
ABBR = {"Mr.": "Mister", "Mrs.": "Missus", "Ms.": "Miz", "Dr.": "Doctor", "Prof.": "Professor", "St.": "Saint", "Jr.": "Junior",
        "Sr.": "Senior", "vs.": "versus", "etc.": "et cetera", "e.g.": "for example", "i.e.": "that is", "approx.": "approximately",
        "U.S.": "US", "U.K.": "UK", "E.U.": "EU", "U.N.": "UN", "a.m.": "AM", "p.m.": "PM"}
SCALE = r"(thousand|million|billion|trillion)"
CURRENCY = {"$": ("dollar", "dollars"), "€": ("euro", "euros"), "£": ("pound", "pounds")}
CLUSTER_END = {"ST", "NT", "ND", "CK", "SH", "TH", "NG", "RT", "RD", "LT", "SK", "SP", "LD", "LK", "MP", "NK", "RN", "RM", "RS", "PS", "TS", "DS", "NS"}
VOWELS = "AEIOU"
G2P = [("tion", ["SH", "AH0", "N"]), ("sion", ["ZH", "AH0", "N"]), ("ough", ["AO1"]), ("igh", ["AY1"]), ("tch", ["CH"]), ("sch", ["SH"]),
       ("ch", ["CH"]), ("sh", ["SH"]), ("th", ["TH"]), ("ph", ["F"]), ("wh", ["W"]), ("ck", ["K"]), ("ng", ["NG"]), ("qu", ["K", "W"]),
       ("ee", ["IY1"]), ("ea", ["IY1"]), ("oo", ["UW1"]), ("ou", ["AW1"]), ("ow", ["OW1"]), ("ai", ["EY1"]), ("ay", ["EY1"]),
       ("oi", ["OY1"]), ("oy", ["OY1"]), ("au", ["AO1"]), ("aw", ["AO1"]), ("ie", ["IY1"]), ("ei", ["EY1"]), ("ey", ["IY0"]),
       ("a", ["AE1"]), ("e", ["EH1"]), ("i", ["IH1"]), ("o", ["AA1"]), ("u", ["AH1"]), ("y", ["IY0"]), ("b", ["B"]), ("c", ["K"]),
       ("d", ["D"]), ("f", ["F"]), ("g", ["G"]), ("h", ["HH"]), ("j", ["JH"]), ("k", ["K"]), ("l", ["L"]), ("m", ["M"]), ("n", ["N"]),
       ("p", ["P"]), ("q", ["K"]), ("r", ["R"]), ("s", ["S"]), ("t", ["T"]), ("v", ["V"]), ("w", ["W"]), ("x", ["K", "S"]), ("z", ["Z"])]


def _num(n: str, rp: bool) -> str:
    return _inf.number_to_words(n, andword="and" if rp else "").replace(",", "").replace("  ", " ").strip()


def _year(y: int, rp: bool) -> str:
    if 2000 <= y <= 2009:
        return "two thousand" + ("" if y == 2000 else (" and " if rp else " ") + _num(str(y % 10), rp))
    hi, lo = divmod(y, 100)
    if lo == 0:
        return _num(str(hi), rp) + " hundred"
    return _num(str(hi), rp) + " " + ("oh " + _num(str(lo), rp) if lo < 10 else _num(str(lo), rp))


def expand(text: str, rp: bool = False) -> str:
    """Rewrites symbols, numbers and abbreviations as the words the voice reads."""
    t = text.replace("“", '"').replace("”", '"').replace("’", "'").replace("‘", "'").replace("&", " and ")
    t = re.sub(r"\(([^)]*)\)", r", \1,", t)
    t = re.sub(r"\[([^\]]*)\]", r", \1,", t)
    t = re.sub(r",\s*([–—])", r" \1", t)
    t = re.sub(r"\b([ap])\.m\.(?=\s*$|\s+[A-Z])", lambda m: m.group(1).upper() + "M.", t)
    for k, v in ABBR.items():
        t = re.sub(r"(?<![\w.])" + re.escape(k), v, t)
    t = re.sub(r"\bNo\.\s?(?=\d)", "number ", t)

    def money(m):
        n = m.group(2).replace(",", "")
        one, many = CURRENCY[m.group(1)]
        whole, _, cents = n.partition(".")
        words = f"{_num(whole, rp)} {one if whole == '1' else many}"
        return words + (f" {_num(cents, rp)} {'cent' if cents == '01' else 'cents'}" if cents and int(cents) else "")
    t = re.sub(r"([$€£])\s?(\d[\d,]*(?:\.\d+)?)\s?" + SCALE + r"\b",
               lambda m: f"{m.group(2)} {m.group(3)} {CURRENCY[m.group(1)][1]}", t)
    t = re.sub(r"([$€£])\s?(\d[\d,]*(?:\.\d{1,2})?)", money, t)
    t = re.sub(r"(\d[\d,]*(?:\.\d+)?)\s?%", r"\1 percent", t)
    t = re.sub(r"\b(\d+)(st|nd|rd|th)\b", lambda m: _inf.number_to_words(_inf.ordinal(int(m.group(1))), andword="and" if rp else "").replace(",", ""), t)
    t = re.sub(r"(?<![\d.,])(1[1-9]\d\d|20\d\d)s\b", lambda m: _inf.plural(_year(int(m.group(1)), rp).split()[-1]).join(
        [" ".join(_year(int(m.group(1)), rp).split()[:-1]) + " ", ""]), t)
    t = re.sub(r"(?<![\d.,])(1[1-9]\d\d|20\d\d)(?![\d,.%]\d)", lambda m: _year(int(m.group(1)), rp), t)
    t = re.sub(r"(\d+)\.(\d+)", lambda m: _num(m.group(1), rp) + " point " + " ".join(_num(d, rp) for d in m.group(2)), t)
    t = re.sub(r"\d[\d,]*", lambda m: _num(m.group(0).replace(",", ""), rp), t)
    t = re.sub(r"\s+([,.;:!?])", r"\1", t)
    t = re.sub(r",\s*,", ",", t)
    t = re.sub(r"([,;:])\s*([.!?])", r"\2", t)
    return re.sub(r"\s+", " ", t).strip()


def _pronounceable(w: str) -> bool:
    if len(w) < 4 or not re.fullmatch(r"[^AEIOU]{0,2}([AEIOU]{1,2}[^AEIOU]{1,2})*[AEIOU]{0,2}", w):
        return False
    tail = re.search(r"[^AEIOU]+$", w)
    return not tail or len(tail.group(0)) == 1 or tail.group(0) in CLUSTER_END


def _letters(w: str) -> list:
    out = []
    for ch in w.lower():
        out += ["EY1"] if ch == "a" else list(cmu_pron(ch) or [])
    return out


def g2p(word: str) -> list:
    w, out = word.lower(), []
    i = 0
    while i < len(w):
        for k, ph in G2P:
            if w.startswith(k, i):
                out += ph
                i += len(k)
                break
        else:
            i += 1
    if len(out) > 1 and w.endswith("e") and out[-1] == "EH1":
        out.pop()
    seen = False
    for k, p in enumerate(out):
        if p[-1].isdigit():
            out[k] = p[:-1] + ("0" if seen else "1")
            seen = True
    return out or ["AH0"]


def _pron(core: str) -> list:
    parts = [x for x in re.split(r"-", core) if x]
    out = []
    for part in parts:
        key = re.sub(r"[^a-z']", "", part.lower()).strip("'")
        p = cmu_pron(key) if key else None
        if not p and key.endswith("'s"):
            base = cmu_pron(key[:-2])
            p = base + ["Z"] if base else None
        out += list(p) if p else g2p(key)
    return out


def tokens(text: str, rp: bool = False) -> dict:
    """display = what the student reads; tts = what the voice receives; words/prons = one entry per spoken word."""
    display = expand(text, rp)
    tts_parts, words, prons = [], [], []
    for raw in display.split(" "):
        m = re.fullmatch(r"([\"'(\[]*)(.*?)([\"'),.;:!?\]–—]*)", raw)
        lead, core, tail = m.groups()
        if not re.search(r"[A-Za-z]", core):
            tts_parts.append(raw)
            continue
        acr = re.fullmatch(r"([A-Z]{2,6})(s?)", core)
        if acr:
            letters, plural = acr.groups()
            known = cmu_pron(letters.lower())
            if not spelled(letters.lower()) and (_pronounceable(letters) or (known and len(letters) > 3)):
                pron = list(known) if known else g2p(letters)
                tts_core = letters.capitalize() + plural
            else:
                pron = _letters(letters)
                tts_core = core if plural else ".".join(letters)
            pron += ["Z"] if plural else []
            tts_parts.append(lead + tts_core + tail)
        else:
            pron = _pron(core)
            tts_parts.append(raw)
        words.append(core)
        prons.append(pron)
    return {"display": display, "tts": " ".join(tts_parts), "words": words, "prons": prons}
