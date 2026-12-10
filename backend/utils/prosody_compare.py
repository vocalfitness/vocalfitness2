"""PROTOTYPE (preview only): student vs model prosody comparison (canonical v1.2, block 1: tonality + tone)."""
import re

import numpy as np

GATE_MAX_ERR = 0.20
SENTENCE_MAX_S = 15.5
GATE_MSG = "Ripeti il segmento così com'è, parola per parola."
DIRS_IT = {"fall": "scende", "rise": "sale", "fall-rise": "scende-sale", "rise-fall": "sale-scende", "level": "piatta"}


def norm(w: str) -> str:
    return re.sub(r"[^a-z0-9']", "", w.lower()).strip("'")


def segments(model: dict) -> list:
    words, out = model["words"], []

    def seg(sid, kind, a, b):
        return {"id": sid, "kind": kind, "first": a, "last": b, "start": words[a]["raw_start"], "end": words[b]["raw_end"],
                "dur": round(words[b]["raw_end"] - words[a]["raw_start"], 2),
                "text": " ".join(w["word"] + w["punct"] for w in words[a:b + 1])}
    for i, g in enumerate(model["groups"]):
        if len(g["words"]) >= 2:
            out.append(seg(f"g{i}", "group", g["words"][0], g["words"][-1]))
    run = []
    for i, g in enumerate(model["groups"]):
        run.append(g)
        if words[g["words"][-1]]["punct"] in (".", "?", "!"):
            a, b = run[0]["words"][0], run[-1]["words"][-1]
            if len(run) > 1 and words[b]["raw_end"] - words[a]["raw_start"] <= SENTENCE_MAX_S:
                out.append(seg(f"s{i}", "sentence", a, b))
            run = []
    return out


def text_gate(model_words: list, heard: list) -> dict:
    ref, hyp = [norm(w) for w in model_words], [norm(w) for w in heard if norm(w)]
    n, m = len(ref), len(hyp)
    d = np.zeros((n + 1, m + 1), dtype=int)
    d[:, 0], d[0, :] = range(n + 1), range(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (ref[i - 1] != hyp[j - 1]))
    i, j, missing, wrong, extra = n, m, [], [], 0
    while i or j:
        if i and j and d[i, j] == d[i - 1, j - 1] + (ref[i - 1] != hyp[j - 1]):
            if ref[i - 1] != hyp[j - 1]:
                wrong.append(model_words[i - 1])
            i, j = i - 1, j - 1
        elif i and d[i, j] == d[i - 1, j] + 1:
            missing.append(model_words[i - 1])
            i -= 1
        else:
            extra += 1
            j -= 1
    err = (len(missing) + len(wrong)) / max(1, n)
    return {"ok": err <= GATE_MAX_ERR, "error_rate": round(err, 2), "missing": missing[::-1], "wrong": wrong[::-1], "extra": extra,
            "heard": " ".join(heard), "message": None if err <= GATE_MAX_ERR else GATE_MSG}


def _window(a: dict, t0: float, t1: float) -> np.ndarray:
    t, st = np.array(a["pitch"]["t"]), np.array(a["pitch"]["st"])
    v = st[(t >= t0) & (t <= t1)]
    return np.convolve(v, np.ones(5) / 5, mode="valid") if len(v) >= 9 else np.array([])


def direction(v: np.ndarray) -> dict:
    if len(v) < 5:
        return {"dir": None, "range_st": None}
    k = 3
    s, e, lo, hi = float(np.median(v[:k])), float(np.median(v[-k:])), float(v.min()), float(v.max())
    rng = round(hi - lo, 1)
    imin, imax, edge = int(v.argmin()), int(v.argmax()), len(v) // 5
    if rng < 2:
        d = "level"
    elif edge <= imin < len(v) - edge and s - lo > 1.5 and e - lo > 1.5:
        d = "fall-rise"
    elif edge <= imax < len(v) - edge and hi - s > 1.5 and hi - e > 1.5:
        d = "rise-fall"
    elif e - s <= -1.5:
        d = "fall"
    elif e - s >= 1.5:
        d = "rise"
    else:
        d = "level"
    return {"dir": d, "range_st": rng}


def _cuts(a: dict) -> set:
    return {g["words"][-1] for g in a["groups"][:-1]}


def _lexical(a: dict, g: dict) -> list:
    return [i for i in g["words"] if not a["words"][i]["function"]][::-1] or g["words"][::-1]


def _tone_start(w: dict) -> float:
    stressed = [p for p in w["phones"] if p["stress"] == 1] or [p for p in w["phones"] if p["stress"] is not None]
    return stressed[0]["start"] if stressed else w["raw_start"]


def _tone(a: dict, nuc: int, last: int) -> dict:
    t1 = a["words"][last]["raw_end"]
    d = direction(_window(a, _tone_start(a["words"][nuc]), t1))
    return d if d["dir"] else direction(_window(a, a["words"][nuc]["raw_start"], t1))


def time_normalize(model: dict, student: dict) -> dict:
    mw, sw = model["words"], student["words"]
    knots_s, knots_m = [], []
    for m, s in zip(mw, sw):
        knots_s += [s["raw_start"], s["raw_end"]]
        knots_m += [m["raw_start"], m["raw_end"]]
    t, st = np.array(student["pitch"]["t"]), np.array(student["pitch"]["st"])
    keep = (t >= knots_s[0]) & (t <= knots_s[-1])
    tm = np.interp(t[keep], knots_s, knots_m)
    ratios = [round((s["raw_end"] - s["raw_start"]) / max(0.01, m["raw_end"] - m["raw_start"]), 2) for m, s in zip(mw, sw)]
    return {"t": [round(float(x), 3) for x in tm], "st": [round(float(x), 2) for x in st[keep]], "word_dur_ratio": ratios,
            "total_ratio": round((knots_s[-1] - knots_s[0]) / max(0.01, knots_m[-1] - knots_m[0]), 2)}


def compare(model: dict, student: dict) -> dict:
    words = [w["word"] for w in model["words"]]
    mc, sc = _cuts(model), _cuts(student)
    gap = lambda i: f"{words[i]} ‖ {words[i + 1]}"  # noqa: E731
    tonality = {"model_boundaries": [gap(i) for i in sorted(mc)], "student_boundaries": [gap(i) for i in sorted(sc)],
                "matched": [gap(i) for i in sorted(mc & sc)], "missing": [gap(i) for i in sorted(mc - sc)], "extra": [gap(i) for i in sorted(sc - mc)]}
    tonality["outcome"] = "coincide" if not tonality["missing"] and not tonality["extra"] else "da allenare"
    tones = []
    for g in model["groups"]:
        last = g["words"][-1]
        nuc = _lexical(model, g)[0]
        md, sd = _tone(model, nuc, last), _tone(student, nuc, last)
        ratio = round(sd["range_st"] / md["range_st"], 2) if sd["range_st"] and md["range_st"] else None
        same = None if not md["dir"] or not sd["dir"] else md["dir"] == sd["dir"]
        tones.append({"group": " ".join(words[i] for i in g["words"]), "tone_word": words[nuc],
                      "model": md, "student": sd, "same": same, "range_ratio": ratio,
                      "model_it": DIRS_IT.get(md["dir"]), "student_it": DIRS_IT.get(sd["dir"]),
                      "note": None if md["dir"] and sd["dir"] else "melodia non misurabile sulla parola del nucleo (voce sorda o cricchiata)"})
    measured = [x for x in tones if x["same"] is not None]
    tone = {"groups": tones, "outcome": None if not measured else "coincide" if all(x["same"] for x in measured) else "da allenare"}
    return {"tonality": tonality, "tone": tone, "time": time_normalize(model, student),
            "pitch_median_hz": {"model": model["metrics"]["median_hz"], "student": student["metrics"]["median_hz"]}}
