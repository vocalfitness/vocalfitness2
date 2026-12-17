"""h_d carrier words for isolated vowels (owner method 17/12/2026): text, ARPAbet per dialect, phones to keep."""
_H = lambda v: ["HH", v, "D"]  # noqa: E731

CARRIERS = {
    "i-fleece": ("heed", {"AmE": _H("IY1"), "RP": _H("IY1")}, ["IY"]),
    "i-kit": ("hid", {"AmE": _H("IH1"), "RP": _H("IH1")}, ["IH"]),
    "e-dress": ("head", {"AmE": _H("EH1"), "RP": _H("EH1")}, ["EH"]),
    "ae-trap": ("had", {"AmE": _H("AE1"), "RP": _H("AE1")}, ["AE"]),
    "ah-strut": ("hud", {"AmE": _H("AH1"), "RP": _H("AH1")}, ["AH"]),
    "o-lot": ("hod", {"AmE": _H("AA1"), "RP": _H("AA1")}, ["AA"]),
    "a-palm": ("hard", {"AmE": ["HH", "AA1", "R", "D"], "RP": _H("AA1")}, ["AA"]),
    "o-thought": ("hoard", {"AmE": ["HH", "AO1", "R", "D"], "RP": _H("AO1")}, ["AO"]),
    "u-foot": ("hood", {"AmE": _H("UH1"), "RP": _H("UH1")}, ["UH"]),
    "u-goose": ("who'd", {"AmE": _H("UW1"), "RP": _H("UW1")}, ["UW"]),
    "er-nurse": ("heard", {"AmE": _H("ER1"), "RP": _H("ER1")}, ["ER"]),
    "schwa": ("sofa", {"AmE": ["S", "OW1", "F", "AH0"], "RP": ["S", "OW1", "F", "AH0"]}, ["AH"]),
    "ei-face": ("hayed", {"AmE": _H("EY1"), "RP": _H("EY1")}, ["EY"]),
    "ai-price": ("hide", {"AmE": _H("AY1"), "RP": _H("AY1")}, ["AY"]),
    "oi-choice": ("hoyed", {"AmE": _H("OY1"), "RP": _H("OY1")}, ["OY"]),
    "ou-goat": ("hoed", {"AmE": _H("OW1"), "RP": _H("OW1")}, ["OW"]),
    "au-mouth": ("how'd", {"AmE": _H("AW1"), "RP": _H("AW1")}, ["AW"]),
    "ie-near": ("here'd", {"AmE": ["HH", "IH1", "R", "D"], "RP": ["HH", "IH1", "AH0", "D"]}, ["IH", "R", "AH"]),
    "ee-square": ("haired", {"AmE": ["HH", "EH1", "R", "D"], "RP": ["HH", "EH1", "AH0", "D"]}, ["EH", "R", "AH"]),
    "ue-cure": ("toured", {"AmE": ["T", "UH1", "R", "D"], "RP": ["T", "UH1", "AH0", "D"]}, ["UH", "R", "AH"]),
    "p-pen": ("par", {"AmE": ["P", "AA1", "R"], "RP": ["P", "AA1"]}, ["P"]),
    "t-ten": ("tar", {"AmE": ["T", "AA1", "R"], "RP": ["T", "AA1"]}, ["T"]),
    "k-cat": ("car", {"AmE": ["K", "AA1", "R"], "RP": ["K", "AA1"]}, ["K"]),
    "b-bin": ("bar", {"AmE": ["B", "AA1", "R"], "RP": ["B", "AA1"]}, ["B"]),
    "d-din": ("dark", {"AmE": ["D", "AA1", "R", "K"], "RP": ["D", "AA1", "K"]}, ["D"]),
    "g-get": ("guard", {"AmE": ["G", "AA1", "R", "D"], "RP": ["G", "AA1", "D"]}, ["G"]),
    "s-sip": ("essay", {"AmE": ["EH1", "S", "EY0"], "RP": ["EH1", "S", "EY0"]}, ["S"]),
}


def span(phones: list, keep: list):
    """First contiguous run of kept phones after the onset (skips the leading consonant)."""
    run = []
    for p in phones:
        if p["p"] in keep and (run or p["p"] != "HH"):
            run.append(p)
        elif run:
            break
    return (run[0]["start"], run[-1]["end"], run[0]["p"]) if run else None


SHORT_S, LONG_S = 0.28, 0.50
_SHORT = {"i-kit", "e-dress", "ae-trap", "ah-strut", "o-lot", "u-foot", "schwa"}
_DIPH = {"ei-face", "ai-price", "oi-choice", "ou-goat", "au-mouth", "ie-near", "ee-square", "ue-cure"}
_STOP = {"p-pen", "t-ten", "k-cat", "b-bin", "d-din", "g-get"}


def kind_for(card_id: str, dialect: str):
    """(kind, target seconds). AmE LOT /ɑ/ is long; every other short vowel stays short in both dialects."""
    if card_id in _STOP:
        return "stop", None
    if card_id in _DIPH:
        return "diphthong", LONG_S
    if card_id in _SHORT and not (card_id == "o-lot" and dialect == "AmE"):
        return "short", SHORT_S
    if card_id in CARRIERS and card_id != "s-sip":
        return "long", LONG_S
    return "continuant", None
