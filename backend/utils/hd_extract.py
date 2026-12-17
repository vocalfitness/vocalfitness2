"""Isolated phoneme from an h_d carrier word: TTS (Steve Dapper US v4 / George) → Charsiu alignment (Modal) → clean cut.

Vowels/diphthongs/fricatives/nasals/liquids: steady centre only (≈15 % trimmed each side), lengthened with overlap-add
when too short for the fades. Stops: closure + burst, no following vowel, flagged «ritagliato (da verificare)».
Cuts on zero crossings, raised-cosine fade-in ≈40 ms, fade-out ≈100 ms (stops: short release fade), 250 ms clean
silence each side, loudness matched to the carrier word.
"""
import os
import tempfile

import numpy as np
import parselmouth
from parselmouth.praat import call

STOPS = {"P", "B", "T", "D", "K", "G"}
CONTINUANT_MIN_S = 0.45
PAD_S = 0.25
FADE_IN_S = 0.04
FADE_OUT_S = 0.10
STOP_FADE_OUT_S = 0.012


def _sound(src: bytes, ext: str) -> parselmouth.Sound:
    with tempfile.NamedTemporaryFile(suffix=f".{ext}", delete=False) as f:
        f.write(src)
    try:
        return parselmouth.Sound(f.name).convert_to_mono()
    finally:
        os.unlink(f.name)


def _zero_cross(v: np.ndarray, i: int, sr: float) -> int:
    w = int(0.005 * sr)
    lo, hi = max(1, i - w), min(len(v) - 1, i + w)
    idx = np.where(np.signbit(v[lo - 1:hi - 1]) != np.signbit(v[lo:hi]))[0]
    return int(lo + idx[np.argmin(np.abs(idx + lo - i))]) if len(idx) else i


def _rms(v: np.ndarray) -> float:
    return float(np.sqrt(np.mean(v ** 2))) if len(v) else 0.0


def _voiced_rms(snd: parselmouth.Sound) -> float:
    it = snd.to_intensity()
    top = it.values.max()
    v, sr = snd.values[0], snd.sampling_frequency
    keep = [t for t in it.xs() if it.get_value(t) > top - 10]
    if not keep:
        return _rms(v)
    return _rms(v[int(keep[0] * sr):int(keep[-1] * sr)])


def cut(src: bytes, ext: str, start: float, end: float, phone: str) -> dict:
    snd = _sound(src, ext)
    v, sr = snd.values[0].copy(), snd.sampling_frequency
    stop = phone in STOPS
    if stop:
        a, b = start, end
    else:
        d = end - start
        a, b = start + 0.15 * d, end - 0.15 * d
    ia, ib = _zero_cross(v, int(a * sr), sr), _zero_cross(v, int(b * sr), sr)
    seg = v[ia:ib]
    if not stop and len(seg) / sr < CONTINUANT_MIN_S:
        part = parselmouth.Sound(seg[np.newaxis, :], sampling_frequency=sr)
        while part.duration < CONTINUANT_MIN_S - 0.005:
            part = call(part, "Lengthen (overlap-add)", 75, 400, min(3.0, CONTINUANT_MIN_S / part.duration))
        seg = part.values[0].copy()
    n = len(seg)
    fi = min(int(FADE_IN_S * sr), n // 3)
    fo = min(int((STOP_FADE_OUT_S if stop else FADE_OUT_S) * sr), n // 2)
    env = np.ones(n)
    env[:fi] = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, fi))
    env[n - fo:] = 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, fo))
    seg = seg * env
    target = _voiced_rms(snd)
    gain = target / max(1e-6, _rms(seg[fi:n - fo] if n - fo > fi else seg))
    seg = seg * gain
    peak = np.abs(seg).max()
    if peak > 0.95:
        seg *= 0.95 / peak
    pad = np.zeros(int(PAD_S * sr))
    out = parselmouth.Sound(np.concatenate([pad, seg, pad])[np.newaxis, :], sampling_frequency=sr)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as g:
        path = g.name
    out.save(path, "WAV")
    data = open(path, "rb").read()
    os.unlink(path)
    return {"wav": data, "duration": round(out.duration, 2), "core_s": round(n / sr, 3), "stop": stop,
            "aligned": [round(start, 3), round(end, 3)]}
