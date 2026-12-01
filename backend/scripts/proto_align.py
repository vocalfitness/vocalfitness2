"""PROTOTYPE, offline only (run with a separate venv that has torch): phoneme forced alignment of the sample clips.
Usage: /tmp/al/bin/python scripts/proto_align.py  → data/proto_prosody/<id>.align.json"""
import json
import re
import resource
import sys
import time
from pathlib import Path

import cmudict
import numpy as np
import soundfile as sf
import torch
from transformers import Wav2Vec2ForCTC

DIR = Path(__file__).resolve().parent.parent / "data" / "proto_prosody"
WAV = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/pp")
VOCAB = {"[SIL]": 0, "NG": 1, "F": 2, "M": 3, "AE": 4, "R": 5, "UW": 6, "N": 7, "IY": 8, "AW": 9, "V": 10, "UH": 11, "OW": 12, "AA": 13,
         "ER": 14, "HH": 15, "Z": 16, "K": 17, "CH": 18, "W": 19, "EY": 20, "ZH": 21, "T": 22, "EH": 23, "Y": 24, "AH": 25, "B": 26, "P": 27,
         "TH": 28, "DH": 29, "AO": 30, "G": 31, "L": 32, "JH": 33, "OY": 34, "SH": 35, "D": 36, "AY": 37, "S": 38, "IH": 39}
EXTRA = {"trammels": ["T", "R", "AE1", "M", "AH0", "L", "Z"], "5": ["F", "AY1", "V"]}
CLIPS = {"rp_golding": "RP", "us_nelson": "US", "us_obama": "US"}
CMU = cmudict.dict()
VOWEL = re.compile(r"\d$")


def phones(word, dialect, next_vowel):
    key = re.sub(r"[^a-z0-9']", "", word.lower())
    pron = EXTRA.get(key) or (CMU.get(key) or [None])[0]
    if not pron:
        return None
    if dialect == "RP":
        out = []
        for i, p in enumerate(pron):
            nxt = pron[i + 1] if i + 1 < len(pron) else None
            if p == "R" and i > 0 and VOWEL.search(pron[i - 1]) and not (VOWEL.search(nxt) if nxt else next_vowel):
                continue
            out.append(p)
        pron = out
    return pron


def viterbi(logp, ids, opt):
    T, S = logp.shape[0], len(ids)
    em = logp[:, ids]
    score = np.full(S, -np.inf)
    score[0] = em[0, 0]
    if opt[0]:
        score[1] = em[0, 1]
    back = np.zeros((T, S), dtype=np.int8)
    skip = np.array([False, False] + [bool(opt[j - 1]) for j in range(2, S)])
    for t in range(1, T):
        c0 = score
        c1 = np.concatenate(([-np.inf], score[:-1]))
        c2 = np.where(skip, np.concatenate(([-np.inf, -np.inf], score[:-2])), -np.inf)
        st = np.stack([c0, c1, c2])
        back[t] = st.argmax(0)
        score = st.max(0) + em[t]
    j = S - 1 if not opt[-1] or score[S - 1] >= score[S - 2] else S - 2
    path = np.zeros(T, dtype=int)
    for t in range(T - 1, -1, -1):
        path[t] = j
        j -= int(back[t, j])
    return path


def main():
    t0 = time.perf_counter()
    model = Wav2Vec2ForCTC.from_pretrained("charsiu/en_w2v2_fc_10ms").eval()
    load_s = time.perf_counter() - t0
    for cid, dialect in CLIPS.items():
        words = json.loads((DIR / f"{cid}.json").read_text())["words"]
        wav, sr = sf.read(WAV / f"{cid}.wav", dtype="float32")
        x = torch.tensor((wav - wav.mean()) / (wav.std() + 1e-7)).unsqueeze(0)
        t1 = time.perf_counter()
        with torch.no_grad():
            logp = torch.log_softmax(model(x).logits[0], -1).numpy()
        infer_s = time.perf_counter() - t1
        ids, opt, owner = [0], [True], [None]
        prons = []
        for i, w in enumerate(words):
            nxt = phones(words[i + 1]["word"], "US", False) if i + 1 < len(words) else None
            pr = phones(w["word"], dialect, bool(nxt and VOWEL.search(nxt[0])))
            prons.append(pr)
            for k, p in enumerate(pr or []):
                ids.append(VOCAB[p.rstrip("012")])
                opt.append(False)
                owner.append((i, k))
            if pr:
                ids.append(0)
                opt.append(True)
                owner.append(None)
        t2 = time.perf_counter()
        path = viterbi(logp, ids, opt)
        vit_s = time.perf_counter() - t2
        out = [{"word": w["word"], "phones": []} for w in words]
        for s in range(len(ids)):
            fr = np.where(path == s)[0]
            if owner[s] is None or not len(fr):
                continue
            i, k = owner[s]
            p = prons[i][k]
            out[i]["phones"].append({"p": p.rstrip("012"), "stress": int(p[-1]) if p[-1].isdigit() else None,
                                     "start": round(float(fr[0]) * 0.01, 2), "end": round(float(fr[-1] + 1) * 0.01, 2),
                                     "logp": round(float(logp[fr, ids[s]].mean()), 2)})
        for o in out:
            if o["phones"]:
                o["start"], o["end"] = o["phones"][0]["start"], o["phones"][-1]["end"]
        meta = {"model": "charsiu/en_w2v2_fc_10ms", "load_s": round(load_s, 1), "infer_s": round(infer_s, 2), "viterbi_s": round(vit_s, 2),
                "audio_s": round(len(wav) / sr, 1), "peak_rss_mb": round(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024)}
        (DIR / f"{cid}.align.json").write_text(json.dumps({"meta": meta, "words": out}, ensure_ascii=False))
        print(cid, meta, "unaligned:", [w["word"] for w, p in zip(words, prons) if not p])


main()
