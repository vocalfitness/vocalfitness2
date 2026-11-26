"""Measure US→RP estimate and base-word inheritance against Britfone (words present in both dictionaries)."""
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from utils.dialect_rule import BRITFONE_NOTATION, _britfone_raw  # noqa: E402
from utils.transcriber import _cmu, _flat, derive, us_to_rp, weak_forms  # noqa: E402

VOW = "aeiouæɑɒɔəɜɪʊʌ"
seg = lambda p: [t for t, _ in _flat(p)]  # noqa: E731
main_stress = lambda p: [i for i, (_, s) in enumerate(p) if s == "ˈ"]  # noqa: E731


def gold(word):
    return [[(BRITFONE_NOTATION.get(t, t), s) for t, s in p] for p in _britfone_raw()[word]]


def diff(a, b):
    if len(a) != len(b):
        return "lunghezza diversa (suono in più/in meno)"
    d = [(x, y) for x, y in zip(a, b) if x != y]
    return " + ".join(f"{y}→{x}" for x, y in d[:2]) if len(d) <= 2 else "più differenze"


def run(verbose=True, rare=False):
    brit, cmu = _britfone_raw(), _cmu()
    words = [w for w in brit if re.fullmatch(r"[a-z]+", w) and w in cmu and w not in weak_forms() and len(w) > 1]
    if rare:
        import wordfreq
        words = sorted(words, key=lambda w: wordfreq.zipf_frequency(w, "en"))[:len(words) // 3]
    tot = Counter()
    kinds, examples = Counter(), {}
    for w in words:
        est, unsure = us_to_rp(w, cmu[w][0])
        golds = gold(w)
        key = "incerta" if unsure else "stimata"
        tot[key] += 1
        ok_seg = any(seg(est) == seg(g) for g in golds)
        weakeq = lambda p: [("ə" if t == "ɪ" and not s else t) for t, s in p]  # noqa: E731
        ok_weak = ok_seg or any(weakeq(est) == weakeq(g) for g in golds)
        tot[key + "_ok"] += ok_seg
        tot[key + "_ok_weak"] += ok_weak
        tot[key + "_ok_stress"] += ok_seg and any(seg(est) == seg(g) and (len([t for t in seg(g) if any(c in VOW for c in t)]) < 2 or main_stress(est) == main_stress(g)) for g in golds)
        if not ok_weak and not unsure:
            k = diff(seg(est), seg(golds[0]))
            kinds[k] += 1
            examples.setdefault(k, []).append(f"{w}: {''.join(seg(est))} ≠ {''.join(seg(golds[0]))}")
    inh = Counter()
    bad = []
    for w in words:
        got = derive(w, True)
        if got:
            inh["n"] += 1
            ok = any(seg(got) == seg(g) for g in gold(w))
            inh["ok"] += ok
            if not ok:
                bad.append(f"{w}: {''.join(seg(got))} ≠ {''.join(seg(gold(w)[0]))}")
    if verbose:
        print("parole confrontate:", len(words))
        for key in ("stimata", "incerta"):
            n = tot[key]
            print(f"{key}: {n} · segmenti esatti {tot[key+'_ok']/n:.1%} · esatti a meno di ə/ɪ atona {tot[key+'_ok_weak']/n:.1%} · esatti con accento {tot[key+'_ok_stress']/n:.1%}")
        print("\nerrori tipici (stimate, esclusa variazione ə/ɪ):")
        for k, n in kinds.most_common(25):
            print(f"  {n:4d}  {k:28s} {' · '.join(examples[k][:4])}")
        print(f"\neredità: {inh['n']} parole · esatte {inh['ok']/max(1, inh['n']):.1%}")
        print("  errori:", " · ".join(bad[:40]))
    return tot, kinds, inh


if __name__ == "__main__":
    run(rare="--rare" in sys.argv)
