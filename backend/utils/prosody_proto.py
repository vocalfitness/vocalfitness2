"""PROTOTYPE (preview only): measured prosody = Praat pitch/intensity/pauses + Whisper word times."""
import re
import time

import numpy as np
import parselmouth
from parselmouth.praat import call

from utils.transcriber import transcribe, weak_forms

STEP = 0.01
SIL_DB, SIL_MIN = 25.0, 0.15
NOISE_Q, NOISE_MARGIN = 10, 3.0


def silence_threshold(iv) -> dict:
    p95 = float(np.percentile(iv, 95))
    live = iv[iv > p95 - 60]
    noise = float(np.percentile(live, NOISE_Q)) if NOISE_Q else None
    thr = max(p95 - SIL_DB, noise + NOISE_MARGIN) if NOISE_Q else p95 - SIL_DB
    return {"thr": thr, "p95": p95, "noise": noise}
NUCLEUS = re.compile(r"eɪ|aɪ|ɔɪ|aʊ|əʊ|oʊ|ɪə|eə|ʊə|[aeiouæɑɒɔəɛɜɪʊʌɚɝ]ː?|[nlm]̩")


def _jumps(f):
    v = f > 0
    both = v[1:] & v[:-1]
    st = np.abs(12 * np.log2(np.where(both, f[1:] / np.where(f[:-1] > 0, f[:-1], 1), 1)))
    return int((st > 3).sum()), int(both.sum())


def _runs(mask):
    out, s = [], None
    for i, m in enumerate(list(mask) + [False]):
        if m and s is None:
            s = i
        elif not m and s is not None:
            out.append((s, i))
            s = None
    return out


def _peaks(x, min_prom=2.0):
    cand = [i for i in range(len(x)) if (i == 0 or x[i] >= x[i - 1]) and (i == len(x) - 1 or x[i] > x[i + 1])]
    kept = []
    for i in cand:
        if not kept:
            kept.append(i)
            continue
        dip = x[kept[-1]:i + 1].min()
        if min(x[kept[-1]], x[i]) - dip >= min_prom:
            kept.append(i)
        elif x[i] > x[kept[-1]]:
            kept[-1] = i
    return kept


def _clean(f):
    f = f.copy()
    for a, b in _runs(f > 0):
        if b - a < 4:
            f[a:b] = 0
            continue
        seg = f[a:b].copy()
        f[a:b] = [np.median(seg[max(0, i - 2):i + 3]) for i in range(len(seg))]
    return f


def _punct(text, words):
    out, pos = [], 0
    for w in words:
        i = text.find(w["word"], pos)
        if i < 0:
            out.append("")
            continue
        pos = i + len(w["word"])
        m = re.match(r"\s*([,.;:!?–—])", text[pos:pos + 3])
        out.append(m.group(1) if m else "")
    return out


def _z(a):
    a = np.array(a, dtype=float)
    ok = ~np.isnan(a)
    sd = a[ok].std() or 1.0
    return np.where(ok, (a - a[ok].mean()) / sd, -1.0)


def gap_features(out: list, itt, silent, pt, st) -> list:
    gaps = []
    for i in range(len(out) - 1):
        a, b = out[i]["raw_end"], out[i + 1]["raw_start"]
        m = (itt >= min(a, b) - 0.05) & (itt <= max(a, b) + 0.05)
        runs = _runs(silent[m])
        pause = round(max((y - x for x, y in runs), default=0) * STEP, 3)
        pre = st[(pt >= a - 0.2) & (pt <= a)]
        post = st[(pt >= b) & (pt <= b + 0.2)]
        pre, post = pre[~np.isnan(pre)][-10:], post[~np.isnan(post)][:10]
        reset = round(float(np.median(post) - np.median(pre)), 2) if len(pre) >= 3 and len(post) >= 3 else None
        gaps.append({"after": i, "pause": pause, "reset": reset})
    return gaps


def is_cut(g: dict, cfg: dict) -> bool:
    r = g["reset"] if g["reset"] is not None else -99
    return g["pause"] >= cfg["p_long"] or (g["pause"] >= cfg["p_short"] and r >= cfg["reset"]) or r >= cfg["reset_only"]


def analyze(path: str, words: list, text: str, dialect: str, align: list = None, cut_cfg: dict = None) -> dict:
    t0 = time.perf_counter()
    snd = parselmouth.Sound(path).convert_to_mono()
    p0 = snd.to_pitch_ac(time_step=STEP, pitch_floor=60, pitch_ceiling=500)
    f_raw = p0.selected_array["frequency"]
    q1, q3 = np.percentile(f_raw[f_raw > 0], [25, 75])
    floor, ceil = max(50.0, 0.75 * q1), min(600.0, 1.5 * q3)
    p1 = snd.to_pitch_ac(time_step=STEP, pitch_floor=floor, pitch_ceiling=ceil)
    f_fit = p1.selected_array["frequency"]
    f = _clean(f_fit)
    pt = p1.xs()
    med = float(np.median(f[f > 0]))
    st = np.where(f > 0, 12 * np.log2(np.where(f > 0, f, med) / med), np.nan)

    it = snd.to_intensity(minimum_pitch=100, time_step=STEP)
    iv, itt = it.values[0], it.xs()
    imax = float(iv.max())
    sil = silence_threshold(iv)
    thr = sil["thr"]
    silent = iv < thr
    bp = call(snd, "Filter (pass Hann band)", 300, 3000, 100).to_intensity(minimum_pitch=100, time_step=STEP)
    bv, bt = bp.values[0], bp.xs()
    bthr = float(np.percentile(bv, 95)) - SIL_DB
    pauses = [{"start": float(itt[a]), "end": float(itt[b - 1]), "dur": round(float(itt[b - 1] - itt[a]), 2)}
              for a, b in _runs(silent) if itt[b - 1] - itt[a] >= SIL_MIN and itt[a] > 0.05 and itt[b - 1] < snd.duration - 0.05]
    praat_ms = int((time.perf_counter() - t0) * 1000)

    punct = _punct(text, words)
    weak = set(weak_forms())
    vowel_stats, short_phones = [], []
    out = []
    for wi, (w, pu) in enumerate(zip(words, punct)):
        al = align[wi] if align and align[wi].get("phones") else None
        ra, rb = (al["start"], al["end"]) if al else (w["start"], w["end"])
        snd_idx = np.where((itt >= ra) & (itt <= rb) & ~silent)[0]
        a, b = (ra, rb) if al else (float(itt[snd_idx[0]]), float(itt[snd_idx[-1]])) if len(snd_idx) >= 3 else (ra, rb)
        pm, im, bm = (pt >= a) & (pt <= b), (itt >= a) & (itt <= b), (bt >= a) & (bt <= b)
        sv = st[pm][~np.isnan(st[pm])]
        clean = re.sub(r"[^A-Za-z']", "", w["word"])
        ipa = next((t.get("ipa") for t in transcribe(clean, dialect) if t.get("ipa")), None) if clean else None
        nsyl = max(1, len(NUCLEUS.findall(ipa))) if ipa else 1
        seg = np.convolve(bv[bm], np.ones(3) / 3, mode="same")[1:-1] if bm.sum() >= 5 else bv[bm]
        tt = bt[bm][1:-1] if bm.sum() >= 5 else bt[bm]
        pk = [i for i in _peaks(seg) if seg[i] > bthr and np.any(f_fit[(pt >= tt[i] - 0.02) & (pt <= tt[i] + 0.02)] > 0)] if len(seg) else []
        if len(pk) == nsyl and nsyl > 1:
            syl, how = [float(tt[pk[k] + int(np.argmin(seg[pk[k]:pk[k + 1]]))]) for k in range(nsyl - 1)], "measured"
        else:
            syl, how = [a + (b - a) * k / nsyl for k in range(1, nsyl)], "estimated" if nsyl > 1 else "single"
        dur_feat = (b - a + 0.01) / nsyl
        if al:
            ph = al["phones"]
            nuc = [k for k, x in enumerate(ph) if x["stress"] is not None]
            if nuc:
                nsyl, how = len(nuc), "aligned"
                syl = [ph[n2 - 1]["start"] if n2 - n1 > 1 else ph[n2]["start"] for n1, n2 in zip(nuc, nuc[1:])]
                k = next((j for j, n in enumerate(nuc) if ph[n]["stress"] == 1), 0)
                bounds = [a] + syl + [b]
                pm, im = (pt >= bounds[k]) & (pt <= bounds[k + 1]), (itt >= bounds[k]) & (itt <= bounds[k + 1])
                sv = st[pm][~np.isnan(st[pm])]
                dur_feat = ph[nuc[k]]["end"] - ph[nuc[k]]["start"] + 0.01
                for n in nuc:
                    fr = f_fit[(pt >= ph[n]["start"]) & (pt <= ph[n]["end"])]
                    vowel_stats.append(bool(len(fr) and (fr > 0).mean() >= 0.5))
            short_phones.extend(x["end"] - x["start"] < 0.03 for x in ph)
        out.append({"word": w["word"], "phones": al["phones"] if al else [], "dur_feat": dur_feat, "start": a, "end": b, "raw_start": ra, "raw_end": rb, "punct": pu, "ipa": ipa, "nsyl": nsyl, "syl": syl, "syl_how": how,
                    "peaks": len(pk), "f0_max": float(sv.max()) if len(sv) else None, "int_max": float(iv[im].max()) if im.sum() else None,
                    "function": clean.lower() in weak,
                    "silent_frac": float(silent[(itt >= ra) & (itt <= rb)].mean()) if ((itt >= ra) & (itt <= rb)).sum() else 1.0})

    score = (_z([o["int_max"] if o["int_max"] is not None else np.nan for o in out])
             + _z([o["f0_max"] if o["f0_max"] is not None else np.nan for o in out])
             + _z([np.log(o["dur_feat"]) for o in out])) / 3 if out else []
    for i, o in enumerate(out):
        o["score"] = round(float(score[i]), 2)
        o["accent"] = bool(score[i] > 0.35 and (i == 0 or score[i] >= score[i - 1] - 0.2) and (i == len(out) - 1 or score[i] >= score[i + 1] - 0.2))

    gaps = gap_features(out, itt, silent, pt, st)
    legacy = set()
    for p in pauses:
        mid = (p["start"] + p["end"]) / 2
        before = [i for i, o in enumerate(out) if (o["start"] + o["end"]) / 2 < mid]
        if before and before[-1] < len(out) - 1:
            legacy.add(before[-1])
    cuts = {g["after"] for g in gaps if is_cut(g, cut_cfg)} if cut_cfg else legacy
    groups, cur = [], []
    for i, o in enumerate(out):
        cur.append(i)
        if i == len(out) - 1 or i in cuts:
            groups.append(cur)
            cur = []
    tgs = []
    for g in groups:
        a, b = out[g[0]]["start"], out[g[-1]]["end"]
        acc = [i for i in g if out[i]["accent"]]
        tail = st[(pt >= b - 0.5) & (pt <= b + 0.1)]
        tail = tail[~np.isnan(tail)]
        move = float(np.median(tail[-5:]) - np.median(tail[:5])) if len(tail) >= 10 else None
        tgs.append({"start": a, "end": b, "words": g, "tonic": acc[-1] if acc else None, "end_move": move,
                    "contour": None if move is None else "fall" if move < -2 else "rise" if move > 2 else "level"})
        if acc:
            out[acc[-1]]["tonic"] = True

    def near(vals, x):
        return min((abs(v - x) for v in vals), default=None)
    offs = [d for p in pauses for d in (near([o["raw_end"] for o in out], p["start"]), near([o["raw_start"] for o in out], p["end"])) if d is not None]
    p_punct = sum(1 for g in groups[:-1] if out[g[-1]]["punct"])
    n_punct = sum(1 for o in out[:-1] if o["punct"])
    multi = [o for o in out if o["nsyl"] > 1]
    rj, rn = _jumps(f_raw)
    fj, fn = _jumps(f_fit)
    cj, cn = _jumps(f)
    return {
        "duration": float(snd.duration), "dialect": dialect, "text": text, "words": out, "pauses": pauses, "groups": tgs, "gaps": gaps,
        "cuts": {"rule": "calibrated" if cut_cfg else "legacy", "legacy": sorted(legacy), "active": sorted(cuts)},
        "pitch": {"t": [round(float(x), 3) for x in pt[f > 0]], "st": [round(float(x), 2) for x in st[f > 0]],
                  "raw_t": [round(float(x), 3) for x in p0.xs()[f_raw > 0]],
                  "raw_st": [round(float(12 * np.log2(x / med)), 2) for x in f_raw[f_raw > 0]]},
        "intensity": {"t": [round(float(x), 3) for x in itt[::2]], "db": [round(float(x), 1) for x in iv[::2]], "max": imax, "thr": thr,
                      "p95": round(sil["p95"], 1), "noise": round(sil["noise"], 1) if sil["noise"] is not None else None},
        "metrics": {
            "praat_ms": praat_ms, "median_hz": round(med), "floor_hz": round(floor), "ceil_hz": round(ceil),
            "voiced_frac": round(float((f > 0).mean()), 2),
            "jumps_raw": rj, "jumps_fitted": fj, "jumps_clean": cj, "voiced_pairs": cn,
            "pauses": len(pauses), "pauses_at_punct": p_punct, "punct_total": n_punct,
            "punct_with_pause": sum(1 for g in groups[:-1] if out[g[-1]]["punct"]),
            "boundary_offset_median_ms": round(float(np.median(offs)) * 1000) if offs else None,
            "boundary_offset_p90_ms": round(float(np.percentile(offs, 90)) * 1000) if offs else None,
            "trim_median_ms": round(float(np.median([(o["start"] - o["raw_start"]) + (o["raw_end"] - o["end"]) for o in out])) * 1000) if out else 0,
            "trim_over_150ms": sum(1 for o in out if (o["start"] - o["raw_start"]) + (o["raw_end"] - o["end"]) > 0.15),
            "aligned": bool(align), "zero_dur_words": sum(1 for o in out if o["raw_end"] - o["raw_start"] < 0.03),
            "vowels": len(vowel_stats), "vowels_voiced": sum(vowel_stats), "phones": len(short_phones), "phones_under_30ms": int(sum(short_phones)),
            "vs_whisper_median_ms": round(float(np.median([abs(o["raw_start"] - w["start"]) for o, w in zip(out, words)] + [abs(o["raw_end"] - w["end"]) for o, w in zip(out, words)])) * 1000) if align else None,
            "accented_function_words": [o["word"] for o in out if o["accent"] and o["function"]],
            "words": len(out), "words_mostly_silent": sum(1 for o in out if o["silent_frac"] > 0.4),
            "multi_syl_words": len(multi), "multi_syl_peaks_match": sum(1 for o in multi if o["syl_how"] == "measured"),
            "accents": sum(1 for o in out if o["accent"]), "accents_on_function_words": sum(1 for o in out if o["accent"] and o["function"]),
        },
    }
