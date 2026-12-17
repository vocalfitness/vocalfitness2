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
    "s-sip": ("essay", {"AmE": ["EH1", "S", "EY0"], "RP": ["EH1", "S", "EY0"]}, ["S"]),
    "p-pen": ("upper", {"AmE": ["AH1", "P", "ER0"], "RP": ["AH1", "P", "AH0"]}, ["P"]),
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
