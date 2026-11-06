"""Standard procedure for isolated RP phonemes (owner decision 06/11/2026).

ElevenLabs cannot voice a phoneme from IPA alone (verified on George: truncated / wrong vowel). So:
extract the vowel from a George word where it sounds right → lengthen (overlap-add, pitch kept)
→ gentle fade in/out → check F1/F2 against Deterding (1997) RP male means.
"""
import os
import tempfile

import numpy as np
import parselmouth
from parselmouth.praat import call

from data.formant_references import _DET

DET_SYMBOL = {"ɛ": "e"}


def deterding(ipa: str):
    sym = DET_SYMBOL.get(ipa, ipa)
    return next(((f1, f2) for s, f1, f2 in _DET["male"] if s == sym), None)


def extract(src: bytes, ext: str, start: float = 0.30, end: float = 0.85, duration: float = 0.6,
            fade_in: float = 0.02, fade_out: float = 0.12) -> dict:
    """start/end: fraction of the word's voiced span to keep (the steady part of the vowel)."""
    with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as f:
        f.write(src)
    try:
        s = parselmouth.Sound(f.name).convert_to_mono()
    finally:
        os.unlink(f.name)
    it = s.to_intensity()
    ts = [t for t in it.xs() if it.get_value(t) > it.values.max() - 10]
    t0, t1 = ts[0], ts[-1]
    part = s.extract_part(t0 + start * (t1 - t0), t0 + end * (t1 - t0), parselmouth.WindowShape.RECTANGULAR, 1, False)
    out = part
    while out.duration < duration - 0.005:  # Praat caps a single overlap-add stretch: do it in steps
        out = call(out, "Lengthen (overlap-add)", 75, 400, min(3.0, duration / out.duration))
    v = out.values[0]
    n, sr = len(v), out.sampling_frequency
    env = np.ones(n)
    a, b = int(fade_in * sr), int(fade_out * sr)
    env[:a] = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, a))           # raised-cosine attack
    env[n - b:] = np.exp(-np.linspace(0, 5, b)) * (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, b)))  # natural decay to 0
    v *= env
    v *= 0.9 / max(1e-6, np.abs(v).max())
    snd = parselmouth.Sound(v[np.newaxis, :], sampling_frequency=sr)
    fm = snd.to_formant_burg(maximum_formant=5000)
    mid = np.linspace(0.15 * snd.duration, 0.6 * snd.duration, 9)
    f1 = float(np.nanmedian([fm.get_value_at_time(1, t) for t in mid]))
    f2 = float(np.nanmedian([fm.get_value_at_time(2, t) for t in mid]))
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as g:
        path = g.name
    snd.save(path, "WAV")
    data = open(path, "rb").read()
    os.unlink(path)
    return {"wav": data, "f1": round(f1), "f2": round(f2), "duration": round(snd.duration, 2)}
