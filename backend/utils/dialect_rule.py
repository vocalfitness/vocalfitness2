"""Dialect rule for example words (rule B, owner decision 06/11/2026).

In the card of phoneme X, a word is shown for a dialect only if, in THAT dialect, the word really
contains X. Words whose vowel changes between AmE and RP (lexical sets BATH, LOT/CLOTH, SQUARE…)
therefore disappear from the dialect where they would teach the wrong sound. Never decided by hand
and never by an LLM: AmE = CMUdict, RP = Britfone 3.0.1 (MIT, J. Llarena, Standard Southern British).
A word missing from a dictionary is kept (we only remove what a dictionary proves wrong).
"""
import re
from functools import lru_cache
from pathlib import Path
from typing import Optional

BRITFONE = Path(__file__).resolve().parent.parent / "data" / "britfone.main.3.0.1.csv"
# Card IPA symbol → Britfone symbol (Britfone writes DRESS ɛ, STRUT ɐ, GOAT əʊ, SQUARE ɛə, ɹ, g).
RP_SYMBOL = {"e": "ɛ", "ʌ": "ɐ", "oʊ": "əʊ", "eə": "ɛə", "r": "ɹ", "ɡ": "g"}


@lru_cache(maxsize=1)
def _britfone() -> dict:
    out = {}
    for line in BRITFONE.read_text(encoding="utf-8").splitlines():
        if "," not in line:
            continue
        word, pron = line.split(",", 1)
        word = re.sub(r"\(\d+\)$", "", word.strip()).lower()
        out.setdefault(word, []).append([p.replace("ˈ", "").replace("ˌ", "") for p in pron.split()])
    return out


def rp_pron(word: str) -> Optional[str]:
    prons = _britfone().get((word or "").strip().lower())
    return " / ".join("/" + "".join(p) + "/" for p in prons) if prons else None


def rp_has(word: str, ipa: str) -> Optional[bool]:
    prons = _britfone().get((word or "").strip().lower())
    if not prons:
        return None
    target = RP_SYMBOL.get(ipa, ipa)
    return any(target in p for p in prons)


def ame_has(word: str, ipa: str) -> Optional[bool]:
    from routers.phoneme_lexicon_rule import _IPA_TO_ARPABET, word_contains_phoneme, word_to_ipa
    if word_to_ipa(word) is None or not (_IPA_TO_ARPABET.get(ipa) or _IPA_TO_ARPABET.get(ipa[:1])):
        return None
    return word_contains_phoneme(word, ipa)


def word_dialects(word: str, ipa: str, card_dialects: list) -> list:
    """Dialects of the card in which `word` is a valid example of `ipa`."""
    check = {"AmE": ame_has, "RP": rp_has}
    return [d for d in card_dialects if check[d](word, ipa) is not False]


def highlights_by_dialect(highlights: list, ipa: str, card_dialects: list) -> dict:
    return {d: [h for h in highlights or [] if d in word_dialects(h, ipa, card_dialects)] for d in card_dialects}


# ---------------------------------------------------------------------------
# Per-dialect IPA for display. AmE from CMUdict, RP from Britfone — never invented.
# Same conventions for both: stress mark at the start of the stressed syllable
# (maximal legal onset), none on monosyllables; Britfone notation → library notation.
# ---------------------------------------------------------------------------
VOWEL_CHARS = set("aeiouæɑɒɔəɛɜɪʊʌɐɚɝ")
ONSETS = {
    "pl", "pɹ", "bl", "bɹ", "tɹ", "dɹ", "tw", "dw", "kl", "kɹ", "kw", "gl", "gɹ", "gw", "fl", "fɹ", "θɹ", "θw", "ʃɹ",
    "sp", "st", "sk", "sm", "sn", "sl", "sw", "sf", "spl", "spɹ", "stɹ", "skɹ", "skw", "skl",
    "pj", "bj", "tj", "dj", "kj", "gj", "mj", "nj", "fj", "vj", "hj", "lj", "sj", "spj", "stj", "skj",
}
BRITFONE_NOTATION = {"ɐ": "ʌ", "ɛ": "e", "ɛə": "eə", "g": "ɡ"}


def _is_vowel(tok: str) -> bool:
    return any(ch in VOWEL_CHARS for ch in tok)


def _legal_onset(cons: list) -> bool:
    return len(cons) <= 1 and (not cons or cons[0] not in ("ŋ",)) or "".join(cons) in ONSETS


def _render(tokens: list, stress: dict) -> str:
    """tokens: phones; stress: {vowel_index: 'ˈ'|'ˌ'} → '/…/' with marks at syllable onsets."""
    vowels = [i for i, t in enumerate(tokens) if _is_vowel(t)]
    marks = {}
    if len(vowels) > 1:
        for v in vowels:
            if v not in stress:
                continue
            prev = max([p for p in vowels if p < v], default=-1)
            start = v
            while start - 1 > prev and _legal_onset(tokens[start - 1:v]):
                start -= 1
            marks[start] = stress[v]
    return "/" + "".join(marks.get(i, "") + t for i, t in enumerate(tokens)) + "/"


def _pick(prons: list, target: str) -> list:
    """Variant that contains the card's phoneme (strong form); among those the fullest (citation form)."""
    hits = [p for p in prons if target in [t for t, _ in p]]
    return max(hits, key=len) if hits else prons[0]


def rp_ipa(word: str, target_ipa: str) -> Optional[str]:
    raw = _britfone_raw().get((word or "").strip().lower())
    if not raw:
        return None
    p = _pick(raw, RP_SYMBOL.get(target_ipa, target_ipa))
    tokens = [BRITFONE_NOTATION.get(t, t) for t, _ in p]
    return _render(tokens, {i: s for i, (_, s) in enumerate(p) if s})


def ame_ipa(word: str, target_ipa: str) -> Optional[str]:
    from routers.phoneme_lexicon_rule import _arpabet_phone_to_ipa, _get_cmudict
    prons = _get_cmudict().get((word or "").strip().lower())
    if not prons:
        return None
    conv = []
    for pron in prons:
        out = []
        for ph in pron:
            dig = ph[-1] if ph[-1].isdigit() else ""
            tok = {"IY0": "i", "UW0": "u"}.get(ph) or _arpabet_phone_to_ipa(ph)
            out.append((tok, {"1": "ˈ", "2": "ˌ"}.get(dig, "")))
        conv.append(out)
    p = _pick(conv, target_ipa)
    return _render([t for t, _ in p], {i: s for i, (_, s) in enumerate(p) if s})


@lru_cache(maxsize=1)
def _britfone_raw() -> dict:
    out = {}
    for line in BRITFONE.read_text(encoding="utf-8").splitlines():
        if "," not in line:
            continue
        word, pron = line.split(",", 1)
        word = re.sub(r"\(\d+\)$", "", word.strip()).lower()
        toks = [(t.lstrip("ˈˌ"), t[0] if t[0] in "ˈˌ" else "") for t in pron.split()]
        out.setdefault(word, []).append(toks)
    return out
