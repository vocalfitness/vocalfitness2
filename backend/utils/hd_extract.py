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


def _stretch(seg: np.ndarray, sr: float, target: float) -> np.ndarray:
    """Uniform overlap-add time change to ``target`` seconds (pitch kept); Praat caps each pass at ×3."""
    part = parselmouth.Sound(seg[np.newaxis, :], sampling_frequency=sr)
    for _ in range(4):
        f = target / part.duration
        if abs(f - 1) < 0.02:
            break
        part = call(part, "Lengthen (overlap-add)", 75, 400, max(0.34, min(3.0, f)))
    return part.values[0].copy()


def cut(src: bytes, ext: str, start: float, end: float, phone: str, kind: str = "long", target_s: float | None = None) -> dict:
    """kind: short | long | diphthong | stop | continuant. target_s: final core duration (vowels)."""
    snd = _sound(src, ext)
    v, sr = snd.values[0].copy(), snd.sampling_frequency
    stop = kind == "stop" or phone in STOPS
    d = end - start
    trim = 0.0 if stop else (0.065 if kind == "diphthong" else 0.15)
    a, b = start + trim * d, end - trim * d
    ia, ib = _zero_cross(v, int(a * sr), sr), _zero_cross(v, int(b * sr), sr)
    seg = v[ia:ib]
    goal = target_s or (None if stop else CONTINUANT_MIN_S)
    if goal and not stop:
        seg = _stretch(seg, sr, goal)
    n = len(seg)
    fi = min(int((0.005 if stop else FADE_IN_S) * sr), n // 3)  # stops: keep the burst crisp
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
