"""Replicate model: audio (any format) + known phones per word → phoneme-level forced alignment (Charsiu wav2vec2-FC)."""
import json
import subprocess
import tempfile
import time

import imageio_ffmpeg
import numpy as np
import soundfile as sf
import torch
from cog import BasePredictor, Input, Path
from transformers import Wav2Vec2ForCTC

VOCAB = {"[SIL]": 0, "NG": 1, "F": 2, "M": 3, "AE": 4, "R": 5, "UW": 6, "N": 7, "IY": 8, "AW": 9, "V": 10, "UH": 11, "OW": 12, "AA": 13,
         "ER": 14, "HH": 15, "Z": 16, "K": 17, "CH": 18, "W": 19, "EY": 20, "ZH": 21, "T": 22, "EH": 23, "Y": 24, "AH": 25, "B": 26, "P": 27,
         "TH": 28, "DH": 29, "AO": 30, "G": 31, "L": 32, "JH": 33, "OY": 34, "SH": 35, "D": 36, "AY": 37, "S": 38, "IH": 39}
MAX_SECONDS = 120


def viterbi(logp, ids, opt):
    T, S = logp.shape[0], len(ids)
    em = logp[:, ids]
    score = np.full(S, -np.inf)
    score[0] = em[0, 0]
    if opt[0] and S > 1:
        score[1] = em[0, 1]
    back = np.zeros((T, S), dtype=np.int8)
    skip = np.array([False, False] + [bool(opt[j - 1]) for j in range(2, S)])[:S]
    for t in range(1, T):
        c1 = np.concatenate(([-np.inf], score[:-1]))
        c2 = np.where(skip, np.concatenate(([-np.inf, -np.inf], score[:-2]))[:S], -np.inf)
        st = np.stack([score, c1, c2])
        back[t] = st.argmax(0)
        score = st.max(0) + em[t]
    j = S - 1 if not opt[-1] or S < 2 or score[S - 1] >= score[S - 2] else S - 2
    path = np.zeros(T, dtype=int)
    for t in range(T - 1, -1, -1):
        path[t] = j
        j -= int(back[t, j])
    return path


class Predictor(BasePredictor):
    def setup(self):
        self.model = Wav2Vec2ForCTC.from_pretrained("/src/weights").eval()

    def predict(
        self,
        audio: Path = Input(description="Audio or video file with one speaker (any format ffmpeg can read)"),
        phones: str = Input(description='JSON: one list of ARPAbet phones per word, e.g. [["HH","AY1"],["DH","EH1","R"]]. Empty list = skip word.'),
    ) -> str:
        t0 = time.perf_counter()
        prons = json.loads(phones)
        with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
            subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-i", str(audio), "-vn", "-ac", "1", "-ar", "16000",
                            "-t", str(MAX_SECONDS), tmp.name], check=True)
            wav, sr = sf.read(tmp.name, dtype="float32")
        convert_s = time.perf_counter() - t0
        t1 = time.perf_counter()
        x = torch.tensor((wav - wav.mean()) / (wav.std() + 1e-7)).unsqueeze(0)
        with torch.no_grad():
            logp = torch.log_softmax(self.model(x).logits[0], -1).numpy()
        infer_s = time.perf_counter() - t1
        ids, opt, owner = [0], [True], [None]
        for i, pr in enumerate(prons):
            for k, p in enumerate(pr):
                ids.append(VOCAB[p.rstrip("012")])
                opt.append(False)
                owner.append((i, k))
            if pr:
                ids.append(0)
                opt.append(True)
                owner.append(None)
        t2 = time.perf_counter()
        path = viterbi(logp, ids, opt)
        out = [{"phones": []} for _ in prons]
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
        meta = {"model": "charsiu/en_w2v2_fc_10ms", "audio_s": round(len(wav) / sr, 2), "convert_s": round(convert_s, 2),
                "infer_s": round(infer_s, 2), "viterbi_s": round(time.perf_counter() - t2, 2), "threads": torch.get_num_threads()}
        return json.dumps({"meta": meta, "words": out})
