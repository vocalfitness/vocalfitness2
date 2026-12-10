"""PROTOTYPE (preview only): student vs model prosody comparison (canonical v1.2): tonality, tonicity (estimate), tone, rhythm."""
import re

import numpy as np

from utils.transcriber import transcribe

SENTENCE_MAX_S = 15.5
MIN_VOICED = 15
GATE_MSG = "Ripeti il segmento così com'è, parola per parola."
DIRS_IT = {"fall": "scende", "rise": "sale", "fall-rise": "scende-sale", "rise-fall": "sale-scende", "level": "piatta"}
FUNCTION = set("""a an the this that these those my your his her its our their some any no every each either neither all both half
i me you he him she it we us they them myself yourself himself herself itself ourselves yourselves themselves one ones
who whom whose which what that there here
of to in on at by for with from into onto upon about above below over under after before since until till through throughout
between among against during without within along across around behind beyond near off out up down than as like
and or but nor so yet if because although though while whereas whether unless when where then
am is are was were be been being have has had having do does did shall should will would can could may might must
not n't 's 're 've 'd 'll just very too also only even""".split())
NUM = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten"}


def norm(w: str) -> str:
    w = re.sub(r"[^a-z0-9']", "", w.lower()).strip("'")
    return NUM.get(w, w)


def is_function(w: str) -> bool:
    return norm(w) in FUNCTION


def segments(model: dict) -> list:
    words, out = model["words"], []

    def seg(sid, kind, a, b):
        ws = words[a:b + 1]
        return {"id": sid, "kind": kind, "first": a, "last": b, "start": ws[0]["raw_start"], "end": ws[-1]["raw_end"],
                "dur": round(ws[-1]["raw_end"] - ws[0]["raw_start"], 2), "text": " ".join(w["word"] + w["punct"] for w in ws),
                "ipa": " ".join(t["ipa"] or "…" for t in transcribe(" ".join(w["word"] for w in ws), model["dialect"], weak=True) if "ipa" in t)}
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


def _lev(a: str, b: str) -> int:
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, d[0] = d[0], i
        for j, y in enumerate(b, 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (x != y))
    return d[-1]


def _stem(w: str) -> str:
    return re.sub(r"(ing|ed|es|s|d)$", "", w)


def same_word(a: str, b: str) -> bool:
    return a == b or _stem(a) == _stem(b) or (min(len(a), len(b)) >= 4 and _lev(a, b) <= 1)


def _disp(w: str) -> str:
    return re.sub(r"[^\w'-]", "", w)


def text_gate(model_words: list, heard: list) -> dict:
    ref, hyp = [norm(w) for w in model_words], [norm(w) for w in heard if norm(w)]
    n, m = len(ref), len(hyp)
    d = np.zeros((n + 1, m + 1), dtype=int)
    d[:, 0], d[0, :] = range(n + 1), range(m + 1)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (not same_word(ref[i - 1], hyp[j - 1])))
    i, j, missing, wrong = n, m, [], []
    while i or j:
        if i and j and d[i, j] == d[i - 1, j - 1] + (not same_word(ref[i - 1], hyp[j - 1])):
            if not same_word(ref[i - 1], hyp[j - 1]) and not is_function(model_words[i - 1]):
                wrong.append(_disp(model_words[i - 1]))
            i, j = i - 1, j - 1
        elif i and d[i, j] == d[i - 1, j] + 1:
            if not is_function(model_words[i - 1]):
                missing.append(_disp(model_words[i - 1]))
            i -= 1
        else:
            j -= 1
    content = sum(1 for w in model_words if not is_function(w))
    allowed = 1 if content < 6 else int(0.2 * content)
    ok = not missing and len(wrong) <= allowed
    return {"ok": ok, "content_words": content, "missing": missing[::-1], "wrong": wrong[::-1], "allowed_wrong": allowed,
            "heard": " ".join(heard), "message": None if ok else GATE_MSG}


def _window(a: dict, t0: float, t1: float) -> np.ndarray:
    t, st = np.array(a["pitch"]["t"]), np.array(a["pitch"]["st"])
    v = st[(t >= t0) & (t <= t1)]
    return np.convolve(v, np.ones(5) / 5, mode="valid") if len(v) >= MIN_VOICED else np.array([])


def direction(v: np.ndarray) -> dict:
    if len(v) < 5:
        return {"dir": None, "range_st": None}
    s, e, lo, hi = float(np.median(v[:3])), float(np.median(v[-3:])), float(v.min()), float(v.max())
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


def _lexical(words: list, g: list) -> list:
    return [i for i in g if not is_function(words[i]["word"])][::-1] or g[::-1]


def _tone_start(w: dict) -> float:
    stressed = [p for p in w["phones"] if p["stress"] == 1] or [p for p in w["phones"] if p["stress"] is not None]
    return stressed[0]["start"] if stressed else w["raw_start"]


def _tone(a: dict, nuc: int, last: int) -> dict:
    return direction(_window(a, _tone_start(a["words"][nuc]), a["words"][last]["raw_end"]))


def nucleus(a: dict, g: list) -> tuple:
    ws = a["words"]
    acc = [i for i in g if ws[i]["accent"] and not is_function(ws[i]["word"])]
    contrast = [i for i in g if is_function(ws[i]["word"]) and ws[i]["accent"]
                and ws[i]["score"] >= max((ws[k]["score"] for k in g if k != i), default=-9) + 0.5]
    cand = sorted(acc + contrast)
    if cand:
        return cand[-1], "contrastive" if cand[-1] in contrast else "measured"
    return _lexical(ws, g)[0], "default"


def tonicity(model: dict, student: dict) -> dict:
    words = [w["word"] for w in model["words"]]
    out = []
    for g in model["groups"]:
        (mi, mh), (si, sh) = nucleus(model, g["words"]), nucleus(student, g["words"])
        out.append({"group": " ".join(words[i] for i in g["words"]), "model": words[mi], "model_how": mh,
                    "student": words[si], "student_how": sh, "same": mi == si})
    return {"estimate": True, "label": "stima", "groups": out, "outcome": "coincide" if all(x["same"] for x in out) else "da allenare"}


def tone(model: dict, student: dict) -> dict:
    words = [w["word"] for w in model["words"]]
    tones = []
    for g in model["groups"]:
        last, cands = g["words"][-1], _lexical(model["words"], g["words"])[:2]
        pick = None
        for k, nuc in enumerate(cands):
            md, sd = _tone(model, nuc, last), _tone(student, nuc, last)
            if md["dir"] and sd["dir"]:
                pick = (nuc, md, sd, k > 0)
                break
        nuc, md, sd, fallback = pick or (cands[0], *[_tone(x, cands[0], last) for x in (model, student)], False)
        same = md["dir"] == sd["dir"] if pick else None
        ratio = round(sd["range_st"] / md["range_st"], 2) if pick and md["range_st"] else None
        tones.append({"group": " ".join(words[i] for i in g["words"]), "tone_word": words[nuc], "fallback": fallback,
                      "model": md, "student": sd, "same": same, "range_ratio": ratio,
                      "model_it": DIRS_IT.get(md["dir"]), "student_it": DIRS_IT.get(sd["dir"]),
                      "note": None if pick else "melodia non misurabile sulle ultime due parole piene (voce sorda o cricchiata)"})
    measured = [x for x in tones if x["same"] is not None]
    return {"groups": tones, "outcome": None if not measured else "coincide" if all(x["same"] for x in measured) else "da allenare",
            "known_limit": "Con un focus contrastivo anticipato la direzione, misurata dall'ultima parola piena, può risultare «piatta»."}


def _rhythm_stats(a: dict) -> dict:
    stressed, weak, fdur, cdur = [], [], [], []
    for w in a["words"]:
        fn = is_function(w["word"])
        (fdur if fn else cdur).append(w["raw_end"] - w["raw_start"])
        for p in w["phones"]:
            if p["stress"] is None:
                continue
            (weak if fn or p["stress"] == 0 else stressed if p["stress"] == 1 else []).append(p["end"] - p["start"])
    r = lambda x, y: round(float(np.mean(x) / np.mean(y)), 2) if x and y else None  # noqa: E731
    return {"stressed_vs_weak": r(stressed, weak), "function_vs_content": r(fdur, cdur), "stressed_n": len(stressed), "weak_n": len(weak)}


def rhythm(model: dict, student: dict, total_ratio: float) -> dict:
    m, s = _rhythm_stats(model), _rhythm_stats(student)
    long_fn = [mw["word"] for mw, sw in zip(model["words"], student["words"]) if is_function(mw["word"])
               and (sw["raw_end"] - sw["raw_start"]) > 1.5 * total_ratio * max(0.01, mw["raw_end"] - mw["raw_start"])]
    flat = bool(s["stressed_vs_weak"] and m["stressed_vs_weak"] and s["stressed_vs_weak"] < 0.75 * m["stressed_vs_weak"])
    heavy = bool(s["function_vs_content"] and m["function_vs_content"] and s["function_vs_content"] > 1.33 * m["function_vs_content"])
    return {"model": m, "student": s, "long_function_words": long_fn, "syllable_timed": flat, "function_words_heavy": heavy,
            "outcome": "da allenare" if flat or heavy else "coincide"}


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
    tn = time_normalize(model, student)
    return {"tonality": tonality, "tonicity": tonicity(model, student), "tone": tone(model, student), "rhythm": rhythm(model, student, tn["total_ratio"]),
            "time": tn, "pitch_median_hz": {"model": model["metrics"]["median_hz"], "student": student["metrics"]["median_hz"]}}
