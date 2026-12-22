"""Signal tools for the Arena's score: oscillators, filters, a hall, a mix desk. Everything is numpy arrays at 44.1 kHz."""
import numpy as np
from scipy import signal

SR = 44100
rng = np.random.default_rng(1960)


def hz(midi):
    return 440.0 * 2 ** ((np.asarray(midi, dtype=float) - 69) / 12)


def secs(n):
    return np.arange(int(n * SR)) / SR


def noise(n):
    return rng.standard_normal(int(n))


def saw(freq, n, phase=None):
    """A band-limited saw. `freq` is a number or one value per sample."""
    f = np.broadcast_to(np.asarray(freq, dtype=float), (n,))
    dt = f / SR
    p = (np.cumsum(dt) + (rng.random() if phase is None else phase)) % 1.0
    y = 2 * p - 1
    low, high = p < dt, p > 1 - dt
    a = p[low] / dt[low]
    y[low] -= a + a - a * a - 1
    b = (p[high] - 1) / dt[high]
    y[high] -= b * b + b + b + 1
    return y


def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, min(f, SR * 0.45), "low", fs=SR, output="sos"), x, axis=-1)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, "high", fs=SR, output="sos"), x, axis=-1)


def bp(x, lo, hi, order=2):
    return signal.sosfilt(signal.butter(order, [lo, min(hi, SR * 0.45)], "band", fs=SR, output="sos"), x, axis=-1)


def peak(x, f, q, db):
    """A bell EQ."""
    a, w = 10 ** (db / 40), 2 * np.pi * f / SR
    al = np.sin(w) / (2 * q)
    b = [1 + al * a, -2 * np.cos(w), 1 - al * a]
    d = [1 + al / a, -2 * np.cos(w), 1 - al / a]
    return signal.lfilter(np.array(b) / d[0], np.array(d) / d[0], x, axis=-1)


def sweep(x, freqs, q=0.8, kind="low", block=256):
    """A filter whose frequency moves: freqs holds one value per sample (read once a block)."""
    out = np.zeros_like(x)
    z = np.zeros((1, 2))
    for i in range(0, len(x), block):
        f = float(np.clip(freqs[min(i, len(freqs) - 1)], 20, SR * 0.44))
        w = 2 * np.pi * f / SR
        al, c = np.sin(w) / (2 * q), np.cos(w)
        if kind == "low":
            b = np.array([(1 - c) / 2, 1 - c, (1 - c) / 2])
        elif kind == "high":
            b = np.array([(1 + c) / 2, -(1 + c), (1 + c) / 2])
        else:
            b = np.array([al, 0, -al])
        a = np.array([1 + al, -2 * c, 1 - al])
        sos = np.concatenate([b, a])[None, :] / a[0]
        out[i : i + block], z = signal.sosfilt(sos, x[i : i + block], zi=z)
    return out


def env(n, attack, release, sustain=1.0, curve=1.0):
    """Up over `attack`, held, down over the last `release` seconds."""
    a, r = max(1, int(attack * SR)), max(1, int(release * SR))
    e = np.full(n, float(sustain))
    a = min(a, n)
    e[:a] = np.linspace(0, 1, a) ** curve * sustain
    r = min(r, n)
    e[-r:] *= np.linspace(1, 0, r) ** 1.5
    return e


def decay(n, t60):
    return np.exp(-6.91 * np.arange(n) / (t60 * SR))


def modes(n, parts, drop=0.0, drop_t=0.05):
    """Struck things: (frequency, ring time, loudness) for each way they shake; `drop` starts the pitch higher."""
    t = np.arange(n) / SR
    bend = 1 + drop * np.exp(-t / drop_t)
    ph = np.cumsum(bend) / SR
    y = np.zeros(n)
    for f, t60, a in parts:
        if f < SR * 0.45:
            y += a * np.sin(2 * np.pi * f * ph + rng.random() * 0.4) * decay(n, t60)
    return y


def drive(x, amount):
    return np.tanh(x * amount) / np.tanh(amount)


def pan(x, p):
    """Mono to stereo; p from -1 (left) to 1."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)]) * 1.2


def stereo(x):
    return x if x.ndim == 2 else np.stack([x, x])


def hall(seconds=2.6, bright=5200, pre=0.022, seed=3, dark=1.0):
    """A big room: noise that dies away, the highs first, after a few early echoes."""
    r = np.random.default_rng(seed)
    n = int((seconds * 1.25 + pre) * SR)
    out = np.zeros((2, n))
    start = int(pre * SR)
    for ch in range(2):
        x = r.standard_normal(n - start)
        for lo, hi, t in [(40, 250, seconds * 1.1), (250, 1500, seconds), (1500, bright, seconds * 0.62 * dark), (bright, 12000, seconds * 0.3 * dark)]:
            out[ch, start:] += bp(x, lo, hi, 1) * decay(n - start, t)
        out[ch, start:] *= np.minimum(1, np.arange(n - start) / (0.03 * SR)) ** 0.6
        for _ in range(9):
            at = start + int(r.uniform(0.002, 0.06) * SR)
            out[ch, at] += r.choice([-1, 1]) * r.uniform(0.6, 1.6) * 3
    return out / np.sqrt((out**2).sum(axis=1, keepdims=True))


def wet(x, ir):
    x = stereo(x)
    return np.stack([signal.fftconvolve(x[c], ir[c]) for c in range(2)])


class Desk:
    """A stereo mix `length` seconds long. A looping one wraps: what rings past the end is heard at the start."""

    def __init__(self, length, loop=False, ir=None):
        self.n = int(round(length * SR))
        self.loop = loop
        self.ir = ir if ir is not None else hall()
        self.dry = np.zeros((2, self.n))
        self.send = np.zeros((2, self.n))

    def _put(self, bus, x, at):
        i, m = int(round(at * SR)), x.shape[1]
        if self.loop:
            idx = (i + np.arange(m)) % self.n
            for s in range(0, m, self.n):
                bus[:, idx[s : s + self.n]] += x[:, s : s + self.n]
            return
        if i < 0:
            x, m, i = x[:, -i:], m + i, 0
        m = min(m, self.n - i)
        if m > 0:
            bus[:, i : i + m] += x[:, :m]

    def add(self, x, at, gain=1.0, p=0.0, room=0.25):
        x = (x if x.ndim == 2 else pan(x, p)) * gain
        self._put(self.dry, x * (1 - room * 0.45), at)
        self._put(self.send, x * room, at)

    def mix(self):
        tail = wet(self.send, self.ir)
        out = self.dry.copy()
        self._put_into(out, tail)
        return out

    def _put_into(self, out, tail):
        for s in range(0, tail.shape[1], self.n):
            part = tail[:, s : s + self.n]
            if s and not self.loop:
                break
            out[:, : part.shape[1]] += part


def follow(x, attack=0.008, release=0.16):
    """How loud a mix is, moment to moment (a smoothed level, both channels together)."""
    level = np.sqrt((x**2).mean(axis=0) + 1e-12)
    fast = signal.lfilter([1 - np.exp(-1 / (attack * SR))], [1, -np.exp(-1 / (attack * SR))], level)
    slow = signal.lfilter([1 - np.exp(-1 / (release * SR))], [1, -np.exp(-1 / (release * SR))], level)
    return np.maximum(fast, slow)


def glue(x, threshold_db=-18, ratio=2.5, loop=False):
    """Bus compression: holds the peaks so the whole can be louder."""
    src = np.concatenate([x, x], axis=1) if loop else x
    lev = 20 * np.log10(follow(src) + 1e-9)
    if loop:
        lev = lev[x.shape[1] :]
    over = np.maximum(0, lev - threshold_db)
    return x * 10 ** (-over * (1 - 1 / ratio) / 20)


def loudness(x):
    """Integrated loudness in LUFS, near enough to BS.1770."""
    x = stereo(x)
    k = signal.sosfilt(signal.butter(2, 60, "high", fs=SR, output="sos"), x, axis=1)
    k = peak(k, 3500, 0.5, 3.5)
    b = int(0.4 * SR)
    if k.shape[1] < b:
        k = np.pad(k, ((0, 0), (0, b - k.shape[1])))
    p = np.array([(k[:, i : i + b] ** 2).mean(axis=1).sum() for i in range(0, k.shape[1] - b + 1, b // 4)])
    p = p[p > 10 ** (-7)]
    if len(p) == 0:
        return -99.0
    p = p[p > p.mean() * 0.1]
    return float(-0.691 + 10 * np.log10(p.mean()))


def master(x, lufs, ceiling=0.89, loop=False):
    """To a set loudness, with peaks rounded off rather than cut."""
    x = hp(np.concatenate([x, x], axis=1), 28)[:, x.shape[1] :] if loop else hp(x, 28)
    x = glue(x / (np.abs(x).max() + 1e-9) * 0.8, loop=loop)
    for _ in range(3):
        x = x * 10 ** ((lufs - loudness(x)) / 20)
        x = np.where(np.abs(x) > 0.6, np.sign(x) * (0.6 + (ceiling - 0.6) * np.tanh((np.abs(x) - 0.6) / (ceiling - 0.6))), x)
    return x
