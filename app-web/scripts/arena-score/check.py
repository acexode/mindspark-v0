"""Measures the rendered files: balance, what small speakers can play, key, seams and timing. Prints; changes nothing."""
import json
import sys

import numpy as np
import soundfile as sf

from dsp import SR, hp, loudness
from render import CUES, OUT
from scores import PIECES

book = json.loads(CUES.read_text())
KEYS = {"regatta": 50, "bronzes": 48, "green-wall": 52, "sky-cities": 45, "blackout": 47, "hall": 50}
BANDS = [(30, 80), (80, 200), (200, 500), (500, 1200), (1200, 3000), (3000, 7000), (7000, 15000)]


def bands(x):
    f = np.abs(np.fft.rfft(x.mean(axis=0))) ** 2
    w = np.fft.rfftfreq(x.shape[1], 1 / SR)
    tot = f.sum()
    return " ".join(f"{10 * np.log10(f[(w >= a) & (w < b)].sum() / tot + 1e-9):6.1f}" for a, b in BANDS)


def chroma(x, key):
    n = 16384
    y = x.mean(axis=0)
    y = y[: len(y) // n * n].reshape(-1, n) * np.hanning(n)
    mag = np.abs(np.fft.rfft(y, axis=1)).sum(axis=0)
    w = np.fft.rfftfreq(n, 1 / SR)
    ok = (w > 110) & (w < 1200)
    pc = (np.round(12 * np.log2(w[ok] / 440) + 69).astype(int) - key) % 12
    c = np.bincount(pc, weights=mag[ok] ** 2, minlength=12)
    return c / c.sum()


print("bands Hz:", BANDS)
for name, m in book["music"].items():
    total = 0
    for layer in m["layers"]:
        x, _ = sf.read(OUT / f"{name}-{layer}.mp3")
        x = x.T
        i, n = int(0.3 * SR), int(m["loop"] * SR)
        cut = x[:, i : i + n]
        total = total + cut
        seam = np.abs(x[:, i + n - 1] - x[:, i - 1]).max(), np.abs(np.diff(x[:, i + n - 40 : i + n + 40], axis=1)).max()
        print(f"{name:10} {layer:5} {loudness(cut):6.1f} LUFS, small speaker {loudness(hp(cut, 220, 4)):6.1f} | {bands(cut)} | seam {seam[0]:.3f}/{seam[1]:.3f}")
    c = chroma(total, KEYS[name])
    out = {k: round(float(c[k]), 3) for k in (1, 4, 6, 9)}
    print(f"{'':10} ALL   {loudness(total):6.1f} LUFS, small speaker {loudness(hp(total, 220, 4)):6.1f} | {bands(total)} | peak {np.abs(total).max():.2f} | outside the key {out}")
if "fx" in sys.argv:
    for name, cues in book["effects"].items():
        x, _ = sf.read(OUT / f"{name}-fx.mp3")
        x = x.T
        for cue, (at, long) in cues.items():
            y = x[:, int(at * SR) : int((at + long) * SR)]
            loud = np.abs(y).max(axis=0)
            first = int(np.argmax(loud > loud.max() * 0.15)) / SR
            print(f"{name:10} {cue:10} {long:5.2f}s {loudness(y):6.1f} LUFS, small {loudness(hp(y, 220, 4)):6.1f}, peak {loud.max():.2f}, first heard {first * 1000:4.0f} ms, loudest {np.argmax(loud) / SR:.2f}s")
