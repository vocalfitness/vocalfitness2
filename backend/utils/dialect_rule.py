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
