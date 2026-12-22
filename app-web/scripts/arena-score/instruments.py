"""The players. Each function returns one note or hit (mono, or stereo for a section). Pitches are MIDI numbers."""
from functools import lru_cache

import numpy as np
from scipy import signal

from dsp import SR, bp, decay, drive, env, hp, hz, lp, modes, noise, pan, peak, rng, saw, secs, stereo, sweep

# ---------------------------------------------------------------- strings


def _section(midi, n, voices, cents, vib=0.0, vib_hz=5.4):
    """Many players on one note: each a little out of tune, in their own chair, with their own vibrato."""
    out = np.zeros((2, n))
    t = np.arange(n) / SR
    for i in range(voices):
        rate = vib_hz * rng.uniform(0.88, 1.12)
        wob = vib * np.sin(2 * np.pi * rate * t + rng.random() * 6.3) * np.minimum(1, t / 0.35)
        f = hz(midi + rng.normal(0, cents) / 100 + wob / 100)
        out += pan(saw(f, n), np.linspace(-0.85, 0.85, voices)[i])
    return out / np.sqrt(voices)


def _wood(x, bright):
    x = peak(peak(peak(x, 290, 1.6, 4), 520, 2, 2.5), 1150, 1.4, -2)
    return hp(lp(peak(x, 2700, 1.1, 4), bright), 60)


def strings(midi, dur, vel=0.8, attack=0.22, release=0.5):
    n = int((dur + release) * SR)
    x = _section(midi, n, 14, 8, vib=13)
    swell = env(n, attack, release)
    return _wood(x, 2200 + 4200 * vel) * swell * vel * 0.3


@lru_cache(maxsize=600)
def _spic(midi, vel10, take):
    vel = vel10 / 10
    n = int(0.42 * SR)
    x = _section(midi, n, 9, 9)
    e = np.minimum(1, np.arange(n) / (0.006 * SR)) * (0.25 * decay(n, 0.9) + 0.75 * decay(n, 0.22))
    bite = bp(noise(n), 1800, 6500) * decay(n, 0.05) * 0.9
    return _wood(x * e + stereo(bite), 3000 + 5000 * vel) * vel * env(n, 0.002, 0.08) * 0.42


def spiccato(midi, vel=0.8):
    """A short bounced bow: what drives a chase."""
    return _spic(midi, int(round(vel * 10)), int(rng.integers(3)))


def tremolo(midi, dur, vel=0.7):
    x = strings(midi, dur, vel, 0.3, 0.6)
    t = np.arange(x.shape[1]) / SR
    return x * (0.6 + 0.4 * np.sin(2 * np.pi * 11.5 * t + np.array([[0], [1.3]])))


# ------------------------------------------------------------------ brass


def brass(midi, dur, vel=0.9, players=4, attack=0.07, release=0.25, growl=0.0, fall=0.0):
    """Horns and trombones: the louder the note at any moment, the more of its upper tones are heard."""
    n = int((dur + release) * SR)
    t = np.arange(n) / SR
    e = env(n, attack, release) * (0.72 + 0.28 * np.exp(-t / 0.18)) * (0.9 + 0.1 * np.minimum(1, t / max(0.2, dur)))
    out = np.zeros((2, n))
    base = float(hz(midi))
    count = int(min(34, 9000 / base))
    for i in range(players):
        scoop = -0.7 * np.exp(-t / 0.028) + fall * np.maximum(0, t - dur * 0.6) + rng.normal(0, 0.06)
        vib = 0.09 * np.sin(2 * np.pi * rng.uniform(4.6, 5.4) * t + rng.random() * 6) * np.clip((t - 0.4) / 0.4, 0, 1)
        ph = 2 * np.pi * np.cumsum(hz(midi + scoop + vib)) / SR + rng.random() * 6
        y = np.zeros(n)
        open_ = np.clip(e * vel, 0, 1)
        for k in range(1, count + 1):
            y += np.sin(ph * k) * k**-0.55 * np.exp(-(k - 1) * (0.62 - 0.52 * open_))
        if growl:
            y *= 1 + growl * np.sin(2 * np.pi * rng.uniform(26, 34) * t)
        out += pan(y * e, rng.uniform(-0.55, 0.55))
    out = peak(peak(out, 480, 1.1, 3), 1500, 1.2, 3)
    return drive(out / players * 0.9, 1.4) * vel * 0.5


def braam(midi, dur=3.2, vel=1.0):
    """The great low horn of a film trailer: brass, distortion and sub, all at once."""
    n = int((dur + 1.2) * SR)
    t = np.arange(n) / SR
    low = np.zeros((2, n))
    for m, g in [(midi, 1), (midi + 12, 0.9), (midi + 19, 0.45), (midi + 24, 0.35)]:
        b = brass(m, dur, vel, 5, 0.045, 1.2, growl=0.35, fall=-0.35)
        low[:, : b.shape[1]] += b[:, :n] * g
    e = env(n, 0.03, 1.2) * (0.55 + 0.45 * np.exp(-t / 0.7))
    dirt = sweep(saw(hz(midi), n) + saw(hz(midi + 0.12), n) + saw(hz(midi + 12.08), n), 300 + 3400 * np.exp(-t / 0.9), 1.1)
    dirt = drive(dirt * 1.3, 3) * e * 0.34
    sub = np.sin(2 * np.pi * np.cumsum(hz(midi) * (1 + 0.25 * np.exp(-t / 0.05))) / SR) * e * 0.4
    return low * 0.9 + stereo(dirt + drive(sub, 2))


# ------------------------------------------------------------------ voices

FORMANTS = {
    "ah": [(720, 90, 1.0), (1180, 110, 0.62), (2650, 160, 0.32), (3400, 220, 0.2)],
    "oh": [(480, 80, 1.0), (840, 100, 0.55), (2600, 170, 0.16), (3300, 220, 0.1)],
    "oo": [(330, 70, 1.0), (720, 90, 0.3), (2500, 180, 0.07), (3200, 240, 0.05)],
    "eh": [(560, 80, 1.0), (1800, 130, 0.6), (2550, 170, 0.4), (3500, 230, 0.2)],
}


def _throat(x, vowel, size=1.0):
    y = np.zeros_like(x)
    for f, w, g in FORMANTS[vowel]:
        f *= size
        b, a = signal.iirpeak(f, f / (w * 1.4), fs=SR)
        y += signal.lfilter(b, a, x) * g
    return y


def choir(midi, dur, vel=0.7, vowel="ah", singers=9, attack=0.35, release=0.7):
    n = int((dur + release) * SR)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for i in range(singers):
        drift = np.interp(t, np.linspace(0, t[-1], 8), rng.normal(0, 7, 8))
        vib = 26 * np.sin(2 * np.pi * rng.uniform(4.9, 6) * t + rng.random() * 6) * np.clip(t / 0.7, 0, 1)
        x = saw(hz(midi + (drift + vib + rng.normal(0, 7)) / 100), n)
        x = lp(x, 3800, 1) + noise(n) * 0.05
        size = (1.0 if midi < 60 else 1.13) * rng.uniform(0.95, 1.06)
        late = int(rng.uniform(0, 0.05) * SR)
        out += np.roll(pan(_throat(x, vowel, size) * env(n, attack, release), np.linspace(-0.9, 0.9, singers)[i]), late, axis=1)
    return hp(out, 110) / np.sqrt(singers) * vel * 1.5


def shout(midi=50, vowel="eh", people=14, dur=0.24, drop=5.0):
    """A crew's "hey!": many throats at once, falling."""
    n = int((dur + 0.25) * SR)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for _ in range(people):
        late = int(rng.uniform(0, 0.028) * SR)
        x = saw(hz(midi + rng.normal(0, 2.2) + 2 * np.exp(-t / 0.03) - drop * t / dur * 0.6), n) + noise(n) * 0.35
        y = _throat(x, vowel, rng.uniform(0.92, 1.12)) * np.minimum(1, t / 0.012) * np.exp(-np.maximum(0, t - dur * 0.55) / 0.07)
        out += np.roll(pan(y, rng.uniform(-0.9, 0.9)), late, axis=1)
    return drive(hp(out, 150) / np.sqrt(people) * 2.6, 1.6) * 0.8


def crowd(dur, people=70, rise=0.5, joy=1.0):
    """A town cheering. Each voice slides about; together they roar."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for _ in range(people):
        length = rng.uniform(0.5, 1.5)
        at = rng.uniform(0, max(0.05, dur - length - 0.2)) * rng.uniform(0.5, 1)
        m = int(length * SR)
        tt = np.arange(m) / SR
        base = rng.choice([52, 57, 62, 66]) + rng.normal(0, 2.5)
        bend = rng.uniform(1, 6) * joy * np.sin(np.pi * tt / length)
        x = saw(hz(base + bend), m) + noise(m) * 0.5
        y = _throat(x, rng.choice(["ah", "eh", "oh"]), rng.uniform(0.92, 1.2)) * np.sin(np.pi * tt / length) ** 0.7
        i = int(at * SR)
        m = min(m, n - i)
        out[:, i : i + m] += pan(y, rng.uniform(-1, 1))[:, :m]
    air = np.stack([bp(noise(n), 500, 3800) for _ in range(2)]) * 0.5
    swell = np.minimum(1, t / rise) * np.clip((dur - t) / (dur * 0.5), 0, 1)
    return (out / np.sqrt(people) * 1.6 + air) * swell * 0.55


# ------------------------------------------------------------------- drums


@lru_cache(maxsize=80)
def _taiko(f, vel10, take):
    vel = vel10 / 10
    n = int((0.9 + 40 / f) * SR)
    skin = modes(n, [(f, 0.95, 1), (f * 1.59, 0.5, 0.55), (f * 2.14, 0.34, 0.4), (f * 2.3, 0.3, 0.3), (f * 2.92, 0.22, 0.25), (f * 3.6, 0.16, 0.2)], 0.55, 0.028)
    stick = bp(noise(n), 900, 5200) * decay(n, 0.045) * (0.5 + vel * 0.9)
    room = bp(noise(n), 140, 900) * decay(n, 0.28) * 0.28
    return drive((skin + stick * 0.55 + room) * (0.8 + vel), 1.8) * vel


def taiko(f=68, vel=0.9, drummers=5):
    """A line of big drums struck together, never quite together."""
    parts = []
    for _ in range(drummers):
        ff = round(f * float(rng.choice([0.94, 1.0, 1.05])), 1)
        parts.append((_taiko(ff, int(round(vel * 10)), int(rng.integers(3))), int(rng.uniform(0, 0.016) * SR), rng.uniform(-0.8, 0.8)))
    n = max(len(x) + late for x, late, _ in parts)
    out = np.zeros((2, n))
    for x, late, p in parts:
        out[:, late : late + len(x)] += pan(x, p)
    return out / drummers**0.7


def impact(vel=1.0, dur=3.6, low=38):
    """The hit that ends a trailer: a drop, a slam and a long dark tail."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    drop = np.sin(2 * np.pi * np.cumsum(low + 130 * np.exp(-t / 0.045)) / SR) * decay(n, dur * 0.75)
    slam = lp(noise(n), 2600) * decay(n, 0.35) + bp(noise(n), 2000, 9000) * decay(n, 0.09) * 0.7
    tail = np.stack([sweep(noise(n), 180 + 2600 * np.exp(-t / 0.5), 0.7) for _ in range(2)]) * decay(n, dur * 0.6) * 0.5
    metal = modes(n, [(f, rng.uniform(0.8, 2.6), rng.uniform(0.2, 0.6)) for f in (173, 287, 411, 566, 803, 1190, 1740)]) * 0.12
    return (stereo(drive(drop * 1.5 + slam * 0.8, 2.2) + metal) + tail) * vel * 0.8


def talking(notes, vel=0.9):
    """A talking drum: the hand squeezes the cords and the pitch slides. notes: (start, from, to, length)."""
    end = max(s + d for s, _, _, d in notes) + 0.3
    out = np.zeros(int(end * SR))
    for s, a, b, d in notes:
        n = int((d + 0.28) * SR)
        t = np.arange(n) / SR
        f = hz(a + (b - a) * np.clip(t / max(0.02, d * 0.8), 0, 1) ** 0.7)
        ph = 2 * np.pi * np.cumsum(f) / SR
        y = (np.sin(ph) + 0.42 * np.sin(2.02 * ph) * decay(n, 0.2) + 0.25 * np.sin(3.1 * ph) * decay(n, 0.1)) * decay(n, 0.42)
        y += bp(noise(n), 700, 4200) * decay(n, 0.022) * 0.9
        i = int(s * SR)
        out[i : i + n] += drive(y, 1.5)[: len(out) - i]
    return out * vel * 0.8


@lru_cache(maxsize=40)
def _djembe(kind, take):
    n = int(0.5 * SR)
    if kind == "bass":
        return drive(modes(n, [(76, 0.4, 1.2), (150, 0.18, 0.4)], 0.5, 0.02) + bp(noise(n), 300, 1600) * decay(n, 0.03) * 0.5, 1.5)
    if kind == "tone":
        return drive(modes(n, [(212, 0.26, 1), (338, 0.16, 0.6), (520, 0.12, 0.3)], 0.12, 0.012) + bp(noise(n), 900, 4000) * decay(n, 0.02) * 0.6, 1.4)
    return modes(n, [(330, 0.1, 0.7), (712, 0.1, 0.6), (1080, 0.08, 0.5)]) + bp(noise(n), 1500, 8000) * decay(n, 0.075) * 1.1


def djembe(kind, vel=0.8):
    return _djembe(kind, int(rng.integers(4))) * vel * 0.8


def shekere(vel=0.6, long=False):
    n = int((0.16 if long else 0.085) * SR)
    t = np.arange(n) / SR
    beads = bp(noise(n), 3800, 11000) * (np.minimum(1, t / (0.03 if long else 0.008)) * np.exp(-t / (0.045 if long else 0.02)))
    grit = np.zeros(n)
    grit[rng.integers(0, n, 60)] = rng.normal(0, 3, 60)
    return (beads + bp(grit, 3000, 9000) * np.exp(-t / 0.04)) * vel * 0.8


def agogo(high=True, vel=0.5):
    f = 1120 if high else 762
    n = int(0.6 * SR)
    return (modes(n, [(f, 0.38, 1), (f * 1.52, 0.24, 0.5), (f * 2.62, 0.16, 0.45), (f * 3.9, 0.1, 0.3)]) + hp(noise(n), 5000) * decay(n, 0.012)) * vel * 0.45


def clap(vel=0.7, people=8):
    n = int(0.3 * SR)
    out = np.zeros((2, n))
    for _ in range(people):
        x = bp(noise(n), 800, 3200) * decay(n, rng.uniform(0.06, 0.12))
        out += np.roll(pan(x, rng.uniform(-0.9, 0.9)), int(rng.uniform(0, 0.022) * SR), axis=1)
    return out / np.sqrt(people) * vel * 1.6


def anvil(vel=0.6):
    n = int(1.4 * SR)
    f = 540 * rng.uniform(0.98, 1.02)
    return (modes(n, [(f * r, rng.uniform(0.4, 1.3), g) for r, g in ((1, 0.6), (2.32, 0.8), (3.7, 0.7), (5.21, 0.6), (7.4, 0.45), (9.9, 0.3))]) * 0.4 + hp(noise(n), 3000) * decay(n, 0.03)) * vel * 0.7


def crash(vel=0.7, dur=3.0):
    n = int(dur * SR)
    parts = [(f, rng.uniform(0.5, dur * 0.8), rng.uniform(0.1, 0.5)) for f in rng.uniform(380, 9500, 46)]
    shine = np.stack([hp(noise(n), 3500) * decay(n, dur * 0.55) + modes(n, parts) * 0.09 for _ in range(2)])
    return shine * vel * 0.55


def swell(dur, vel=0.7, end=9000):
    """A cymbal rolled louder and louder, or air rushing in: lands exactly at its end."""
    n = int(dur * SR)
    k = np.linspace(0, 1, n)
    x = np.stack([sweep(noise(n), 300 + (end - 300) * k**2.4, 0.9) for _ in range(2)])
    return hp(x, 200) * (k**2.6)[None, :] * vel * 0.8


# ------------------------------------------------------------ plucks, bells


@lru_cache(maxsize=300)
def _kora(midi, take):
    f = float(hz(midi))
    n = int(2.4 * SR)
    period = SR / f
    N = int(period - 0.5)
    frac = period - 0.5 - N
    burst = np.zeros(n)
    burst[: N + 1] = lp(rng.uniform(-1, 1, N + 1), 6500, 1)
    a = np.zeros(N + 2)
    a[0] = 1
    g = 0.996 if midi < 60 else 0.9945
    a[N] -= g * (1 - frac) * 0.5
    a[N + 1] -= g * 0.5
    a[N - 1] -= g * frac * 0.5
    y = signal.lfilter([1], a, burst)
    y = peak(peak(y, 240, 1.4, 5), 1900, 1.2, 3)
    return hp(y, 90) * env(n, 0.001, 0.4)


def kora(midi, vel=0.7):
    return _kora(int(midi), int(rng.integers(2))) * vel * 0.75


@lru_cache(maxsize=300)
def _balafon(midi, take):
    f = float(hz(midi))
    n = int(0.9 * SR)
    bar = modes(n, [(f, 0.6, 1), (f * 3.93, 0.14, 0.42), (f * 9.3, 0.06, 0.2)])
    buzz = bp(drive(np.sin(2 * np.pi * f * np.arange(n) / SR) * 3, 4), 1400, 5200) * decay(n, 0.3) * 0.2
    return bar + buzz + bp(noise(n), 600, 3500) * decay(n, 0.018) * 0.8


def balafon(midi, vel=0.7):
    return _balafon(int(midi), int(rng.integers(2))) * vel * 0.6


def kalimba(midi, vel=0.6, dur=1.8):
    f = float(hz(midi))
    n = int(dur * SR)
    return (modes(n, [(f, dur * 0.7, 1), (f * 2.0, 0.5, 0.18), (f * 5.42, 0.16, 0.24), (f * 9.1, 0.06, 0.12)]) + bp(noise(n), 900, 3600) * decay(n, 0.014) * 0.5) * vel * 0.55


def bell(midi, vel=0.6, dur=4.5):
    f = float(hz(midi))
    n = int(dur * SR)
    parts = [(0.5, 1, 0.5), (1, 0.85, 1), (1.19, 0.65, 0.6), (1.5, 0.5, 0.5), (2.0, 0.45, 0.6), (2.52, 0.3, 0.35), (3.01, 0.24, 0.3), (4.1, 0.16, 0.24), (5.4, 0.1, 0.16)]
    return modes(n, [(f * r, dur * t, a) for r, t, a in parts]) * vel * 0.32


def flute(midi, dur, vel=0.6, bend=0.0):
    n = int((dur + 0.18) * SR)
    t = np.arange(n) / SR
    vib = 0.28 * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.25) / 0.4, 0, 1)
    ph = 2 * np.pi * np.cumsum(hz(midi + bend * np.exp(-t / 0.07) + vib)) / SR
    tone = np.sin(ph) + 0.32 * np.sin(2 * ph) + 0.16 * np.sin(3 * ph) + 0.05 * np.sin(4 * ph)
    f = float(hz(midi))
    air = bp(noise(n), f * 0.9, min(f * 3.2, 12000)) * 0.32
    return (tone * (0.9 + 0.1 * np.sin(2 * np.pi * 5.2 * t)) + air) * env(n, 0.06, 0.18) * vel * 0.4


# ------------------------------------------------------------------- synths


def pulse(midi, dur, vel=0.7, bright=2600, q=1.6):
    """A plucked synth note, its filter snapping shut: the engine room of the space music."""
    n = int((dur + 0.12) * SR)
    t = np.arange(n) / SR
    x = np.stack([saw(hz(midi + c), n) + saw(hz(midi - c), n) for c in (0.07, 0.1)])
    e = np.minimum(1, t / 0.003) * np.exp(-t / (dur * 0.8)) * env(n, 0.001, 0.08)
    return np.stack([sweep(x[c], 180 + bright * vel * np.exp(-t / 0.09), q, block=128) for c in range(2)]) * e * vel * 0.32


def pad(midi, dur, vel=0.5, bright=1400, attack=1.2, release=1.8):
    n = int((dur + release) * SR)
    x = _section(midi, n, 10, 11, vib=5, vib_hz=0.7)
    return lp(x, bright) * env(n, attack, release) * vel * 0.36


def sub(midi, dur, vel=0.7):
    """Low enough to feel, with just enough overtone that a laptop still speaks it."""
    n = int((dur + 0.3) * SR)
    ph = 2 * np.pi * hz(midi) * np.arange(n) / SR
    return drive(np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.2 * np.sin(3 * ph), 1.6) * env(n, 0.03, 0.3) * vel * 0.4


def organ(midi, dur, vel=0.6, attack=0.05, release=0.6):
    n = int((dur + release) * SR)
    out = np.zeros((2, n))
    t = np.arange(n) / SR
    for h, a in [(0.5, 0.5), (1, 1), (2, 0.75), (3, 0.35), (4, 0.5), (6, 0.2), (8, 0.28)]:
        f = float(hz(midi)) * h
        if f < 9000:
            out += np.stack([np.sin(2 * np.pi * f * (1 + d) * t + rng.random() * 6) for d in (-0.0009, 0.0011)]) * a
    return out * env(n, attack, release) * vel * 0.13
