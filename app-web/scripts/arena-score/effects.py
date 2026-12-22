"""The hits, whooshes, roars and fanfares. Each entry is how to make it and how loud it should be (LUFS)."""
import numpy as np

import instruments as i
from dsp import SR, Desk, bp, decay, drive, env, hall, hp, hz, lp, modes, noise, pan, rng, saw, stereo, sweep
from scores import whale

HALL = hall(2.4, seed=9)
CAVE = hall(4.5, seed=12, dark=1.3)


def desk(length, ir=HALL):
    return Desk(length, False, ir)


def scene(length, *parts, ir=HALL):
    """parts: (sound, when, gain, pan, room)."""
    d = desk(length, ir)
    for sound, at, *rest in parts:
        gain, p, room = (list(rest) + [1.0, 0.0, 0.3][len(rest) :])[:3]
        d.add(sound, at, gain, p, room)
    return d.mix()


def whoosh(dur=0.7, top=4200, low=200, where=0.55, q=1.1):
    n = int(dur * SR)
    k = np.linspace(0, 1, n)
    shape = np.exp(-(((k - where) / 0.2) ** 2))
    y = sweep(noise(n), low + (top - low) * shape, q, "band")
    p = np.linspace(-0.8, 0.8, n)
    a = (p + 1) * np.pi / 4
    return np.stack([y * np.cos(a), y * np.sin(a)]) * shape * 2.6


def splash(size=1.0):
    n = int((0.5 + 0.5 * size) * SR)
    t = np.arange(n) / SR
    body = sweep(noise(n), 500 + 4200 * np.exp(-t / 0.12), 0.9) * np.minimum(1, t / 0.012) * decay(n, 0.45 * size + 0.15)
    drops = np.zeros(n)
    for _ in range(int(26 * size)):
        at = int(rng.uniform(0.05, 0.8) ** 1.4 * n)
        m = min(int(0.05 * SR), n - at)
        f = rng.uniform(900, 3400)
        tt = np.arange(m) / SR
        drops[at : at + m] += np.sin(2 * np.pi * (f + 5200 * tt) * tt) * np.exp(-tt / 0.012) * rng.uniform(0.1, 0.4)
    return np.stack([body + drops, np.roll(body, 90) + np.roll(drops, 300)]) * 0.9


def bubbles(dur=1.6, n_bubbles=60, up=True):
    n = int(dur * SR)
    out = np.zeros((2, n))
    for _ in range(n_bubbles):
        at = rng.uniform(0, 0.88)
        m = min(int(rng.uniform(0.03, 0.09) * SR), n - int(at * n))
        tt = np.arange(m) / SR
        f = rng.uniform(280, 1300) * (1 + 0.8 * at if up else 1.8 - at)
        y = np.sin(2 * np.pi * np.cumsum(f * (1 + 9 * tt)) / SR) * np.sin(np.pi * np.arange(m) / m) ** 0.8
        out[:, int(at * n) : int(at * n) + m] += pan(y, rng.uniform(-0.8, 0.8)) * rng.uniform(0.2, 0.7)
    return out


def rise(dur, start=38, end=62, vel=0.8):
    """Strings and synth climbing: something is about to happen."""
    n = int(dur * SR)
    k = np.linspace(0, 1, n)
    out = np.zeros((2, n))
    for c in np.linspace(-0.3, 0.3, 7):
        for o in (0, 12, 19):
            out += pan(saw(hz(start + o + c + (end - start) * k**1.6), n), c * 2.6)
    out = np.stack([sweep(ch, 250 + 5200 * k**2, 1.2) for ch in out])
    return out / 8 * k**1.7 * vel


def growl(dur, midi=26, open_=1.0):
    """Something very large, breathing out."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = hz(midi + 5 * np.sin(np.pi * t / dur) + 0.6 * np.sin(2 * np.pi * 7 * t))
    x = saw(f, n) + saw(f * 1.503, n) * 0.7 + noise(n) * 0.5
    x *= 1 + 0.75 * np.sin(2 * np.pi * np.cumsum(22 + 9 * np.sin(np.pi * t / dur)) / SR)
    a = i._throat(x, "oh", 0.55) + i._throat(x, "ah", 0.62) * np.sin(np.pi * t / dur) * open_
    return drive(hp(a, 34) * 1.6, 3) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.7


def fanfare(key, beat, brighter=False):
    """The Arena's four notes, answered: you won."""
    d = desk(8.5)
    line = [(0, 7, 0.75), (0.75, 5, 0.25), (1, 7, 1), (2, 10 if not brighter else 9, 1), (3, 12, 1.5), (4.5, 14, 0.5), (5, 16, 5)]
    for b, deg, long in line:
        for shift, g in ((0, 0.9), (12, 0.6), (-12, 0.4)):
            d.add(i.brass(key + deg + shift, long * beat * 0.95, 1.0), b * beat, g, 0, 0.35)
        d.add(i.strings(key + deg + 24, long * beat, 0.9, 0.05, 0.3), b * beat, 0.6, 0, 0.35)
    for b, c in ((0, (0, 4, 7)), (2, (5, 9, 12)), (3, (7, 11, 14)), (5, (0, 4, 7, 12))):
        long = 5 if b == 5 else 1
        for deg in c:
            d.add(i.choir(key + 12 + deg, long * beat, 0.9, "ah", attack=0.06), b * beat, 0.5, 0, 0.45)
            d.add(i.brass(key + deg - 12, long * beat, 0.9), b * beat, 0.4, 0, 0.35)
    for b, v in ((0, 1), (1, 0.7), (2, 0.9), (2.5, 0.6), (3, 1), (3.5, 0.7), (4, 0.8), (4.25, 0.8), (4.5, 0.9), (4.75, 0.95)):
        d.add(i.taiko(64, v, 7), b * beat, 0.9, 0, 0.3)
    d.add(i.impact(1.0, 4), 5 * beat, 0.9, 0, 0.3)
    d.add(i.crash(1.0, 4), 5 * beat, 0.9, 0, 0.3)
    d.add(i.swell(1.6 * beat, 0.7), 3.4 * beat, 0.6, 0, 0.2)
    return d


def won(key, beat, extra=(), brighter=False):
    d = fanfare(key, beat, brighter)
    for sound, at, g in extra:
        d.add(sound, at, g, 0, 0.3)
    x = d.mix()
    return x * np.minimum(1, np.arange(x.shape[1])[::-1] / (1.8 * SR))


def lost(key):
    """Quiet, warm and unfinished: the kind of ending that wants another go."""
    d = desk(6.5)
    for b, chord in ((0, (0, 3, 7)), (1.3, (-4, 0, 3)), (2.6, (5, 8, 12)), (3.9, (7, 11, 14))):
        for deg in chord:
            d.add(i.strings(key + 12 + deg, 1.5, 0.6, 0.2, 0.7), b, 0.8, 0, 0.5)
            d.add(i.choir(key + 12 + deg, 1.4, 0.6, "oo"), b, 0.4, 0, 0.5)
        d.add(i.brass(key + chord[0], 1.2, 0.5), b, 0.6, 0, 0.45)
        d.add(i.taiko(46, 0.6), b, 0.7, 0, 0.4)
    for b, deg in ((0, 7), (0.9, 5), (1.3, 7), (2.6, 8), (3.9, 7)):
        d.add(i.kalimba(key + 24 + deg, 0.6), b, 0.7, 0, 0.5)
    x = d.mix()
    return x * np.minimum(1, np.arange(x.shape[1])[::-1] / (1.5 * SR))


def countdown():
    """Six seconds, a drum for each, and the drop. The game begins as it lands."""
    d = desk(8.2)
    for s in range(6):
        d.add(i.taiko(60 - s, 0.6 + s * 0.08, 5 + s), s, 0.8 + s * 0.05, 0, 0.35)
        d.add(i.anvil(0.4 + s * 0.06), s, 0.35, 0.3, 0.4)
        for b in range(1, 4) if s > 2 else ():
            d.add(i.taiko(92, 0.25 + 0.05 * s + b * 0.06, 3), s + b / 4, 0.7, 0, 0.3)
    d.add(rise(3.9, 38, 62, 0.8), 2.1, 0.5, 0, 0.25)
    d.add(i.swell(2.6, 0.8), 3.4, 0.7, 0, 0.2)
    d.add(i.braam(26, 1.4, 1), 6, 0.8, 0, 0.3)
    d.add(i.impact(1.0, 2.2), 6, 1.0, 0, 0.3)
    return d.mix()


def right(step):
    """A right answer: a struck chord and a small drum, climbing as a run goes on."""
    base = 62 + [0, 2, 5, 7, 10, 12][step]
    parts = [(i.taiko(84, 0.75, 3), 0, 0.7, 0, 0.2), (whoosh(0.35, 6000, 500), 0, 0.25, 0, 0.2)]
    for k, deg in enumerate((0, 7, 12, 16 if step > 2 else 15)):
        parts += [(i.balafon(base + deg, 0.9), k * 0.045, 0.7, -0.4 + k * 0.27, 0.35), (i.kalimba(base + 12 + deg, 0.7), k * 0.045, 0.6, 0.4 - k * 0.27, 0.45)]
    if step > 2:
        parts.append((i.choir(base, 0.5, 0.7, "ah", 6, 0.04, 0.5), 0.03, 0.35, 0, 0.5))
    if step > 4:
        parts += [(i.brass(base - 12, 0.5, 1.0), 0, 0.6, 0, 0.35), (i.crash(0.6, 1.4), 0, 0.5, 0, 0.3)]
    return scene(1.7, *parts)


def wrong():
    """Soft: a door closing a little way off, not a buzzer."""
    return scene(0.9, (i.taiko(58, 0.5, 2), 0, 0.7, 0, 0.35), (i.kalimba(56, 0.5), 0.02, 0.6, -0.2, 0.4), (i.kalimba(53, 0.5), 0.13, 0.6, 0.2, 0.4))


def crackle(dur, f=9000):
    n = int(dur * SR)
    gate = (noise(n) > 2.4).astype(float)
    return bp(np.convolve(gate, np.exp(-np.arange(90) / 14), "same") * noise(n), 1200, f) * decay(n, dur * 0.9)


def beam():
    """A city's light, let go: it gathers, tears across the sky and lands."""
    n = int(1.15 * SR)
    t = np.arange(n) / SR
    tear = np.zeros((2, n))
    for c in (-0.2, -0.07, 0.08, 0.21):
        tear += pan(saw(hz(45 + c + 26 * np.exp(-t / 0.05) - 5 * t), n) + saw(hz(57 + c + 30 * np.exp(-t / 0.04) - 5 * t), n), c * 4)
    tear = np.stack([sweep(ch, 900 + 7000 * np.exp(-t / 0.35), 1.6) for ch in tear])
    tear = drive(tear / 4 * (1 + 0.5 * np.sin(2 * np.pi * 31 * t)), 3.2) * np.minimum(1, t / 0.004) * decay(n, 1.3)
    return scene(3.4, (rise(0.62, 57, 81, 0.9), 0, 0.5, 0, 0.3), (tear, 0.6, 0.9, 0, 0.3), (stereo(crackle(1.0)), 0.6, 0.4, 0, 0.3), (i.braam(33, 0.7), 0.6, 0.6, 0, 0.3), (i.impact(0.9, 2.2), 0.62, 0.8, 0, 0.3))


def shield_hold():
    glass = modes(int(2.2 * SR), [(f, rng.uniform(0.5, 1.8), rng.uniform(0.3, 1)) for f in (523, 784, 1046, 1318, 1975, 2637, 3520, 4698)])
    return scene(2.8, (glass * 0.3, 0, 0.9, 0, 0.5), (i.taiko(52, 1, 5), 0, 0.8, 0, 0.35), (stereo(crackle(0.7)), 0, 0.6, 0, 0.3), (whoosh(0.8, 7000, 600, 0.2), 0, 0.6, 0, 0.3))


def power_down(dur=2.6):
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = sum(saw(hz(57 + c - 36 * (t / dur) ** 0.7), n) for c in (0, 0.13, 12.05)) / 3
    return stereo(sweep(x, 3400 * np.exp(-t / 0.8) + 60, 1.4) * env(n, 0.004, dur * 0.5) * 0.9)


def power_up(key=57):
    d = desk(3.4)
    n = int(1.0 * SR)
    t = np.arange(n) / SR
    d.add(stereo(sweep(sum(saw(hz(33 + c + 24 * t**0.6), n) for c in (0, 0.1, 12)) / 3, 200 + 4200 * t**2, 1.3) * t**1.3), 0, 0.7, 0, 0.25)
    for k in range(4):
        d.add(i.anvil(0.5) if k == 3 else i.djembe("slap", 0.7), 0.42 + k * 0.17, 0.5, -0.5 + k * 0.33, 0.35)
    for deg in (0, 4, 7, 12):
        d.add(i.choir(key + deg, 1.2, 0.9, "ah", attack=0.08), 1.0, 0.6, 0, 0.5)
        d.add(i.brass(key + deg - 12, 1.0, 0.95), 1.0, 0.5, 0, 0.35)
    d.add(i.impact(0.8, 2.2), 1.0, 0.8, 0, 0.3)
    return d.mix()


def thunder(size=1.0):
    n = int(3.6 * SR)
    t = np.arange(n) / SR
    crack = bp(noise(n), 900, 10000) * decay(n, 0.11) + bp(noise(n), 300, 3000) * (np.exp(-(((t - 0.09) / 0.03) ** 2)) + 0.6 * np.exp(-(((t - 0.2) / 0.05) ** 2)))
    slow = np.interp(t, np.linspace(0, 3.6, 40), rng.uniform(0.35, 1, 40))
    roll = np.stack([lp(noise(n), 240) + lp(noise(n), 900) * 0.25 for _ in range(2)]) * slow * decay(n, 3.4) * 2.6
    return drive(stereo(crack * 1.1) + roll, 1.8) * size + stereo(i.impact(0.9, 3.6)[0]) * 0.5


def wind(dur, loud=1.0, low=250, high=1400):
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = []
    for ch in range(2):
        gust = np.interp(t, np.linspace(0, dur, int(dur * 1.6) + 4), rng.uniform(0.25, 1, int(dur * 1.6) + 4))
        out.append(sweep(noise(n), low + (high - low) * gust**2, 2.2, "band") * gust * 1.8 + lp(noise(n), 300) * gust * 0.5)
    return np.stack(out) * loud


def sandstorm():
    d = desk(7.5)
    n = int(7 * SR)
    t = np.arange(n) / SR
    shape = np.exp(-(((t - 2.9) / 1.7) ** 2))
    wall = wind(7, 1.3, 180, 2600) * shape + np.stack([lp(noise(n), 160) * 2.4 for _ in range(2)]) * shape
    d.add(drive(wall, 1.7), 0, 0.9, 0, 0.2)
    d.add(stereo(bp(noise(n), 3500, 10000) * shape * 0.35), 0, 0.8, 0, 0.1)
    d.add(i.braam(28, 2.6), 1.4, 0.8, 0, 0.35)
    for b in (0.5, 1.0, 1.4, 1.8, 2.1, 2.4, 2.7, 3.0, 3.3):
        d.add(i.taiko(52, 0.6 + b * 0.12, 6), b, 0.8, 0, 0.3)
    return d.mix() * np.minimum(1, np.arange(int(7.5 * SR))[::-1] / SR)


def ambience(kind):
    """Sixteen seconds of place, made to loop."""
    L = 16.0
    d = Desk(L, True, HALL if kind != "bronzes" else CAVE)
    if kind == "regatta":
        d.add(wind(L, 0.12, 300, 900), 0, 1, 0, 0.1)
        for at in np.arange(0, L, 0.9):
            d.add(splash(rng.uniform(0.2, 0.5)), at + rng.uniform(0, 0.5), 0.13, rng.uniform(-0.8, 0.8), 0.2)
        for at in (0, 7.5):
            d.add(i.crowd(7.5, 60, 2.5, 0.6), at, 0.16, 0, 0.6)
        for at in (3, 9.4, 13):
            d.add(bird(), at, 0.12, rng.uniform(-0.9, 0.9), 0.6)
    elif kind == "bronzes":
        d.add(np.stack([lp(noise(int(L * SR)), 220) for _ in range(2)]) * 1.4, 0, 0.8, 0, 0.2)
        for at in (1, 6, 11.5):
            d.add(bubbles(2.2, 30), at, 0.1, rng.uniform(-0.7, 0.7), 0.5)
        d.add(whale(4.5, 40), 4, 0.35, -0.7, 0.9)
        d.add(whale(3.8, 47), 11, 0.25, 0.7, 0.9)
        for at in (0, 8):
            d.add(growl(4, 22, 0.2), at, 0.1, 0, 0.7)
    elif kind == "green-wall":
        d.add(wind(L, 0.5, 300, 1500), 0, 1, 0, 0.1)
        for at in (2, 5.5, 8, 11.7, 14):
            d.add(bird(), at, 0.1, rng.uniform(-0.9, 0.9), 0.4)
    elif kind == "sky-cities":
        n = int(L * SR)
        hum = sum(np.sin(2 * np.pi * round(f * L) / L * np.arange(n) / SR + rng.random() * 6) * a for f, a in ((55, 0.5), (82.5, 0.3), (110, 0.35), (165.3, 0.2), (220.4, 0.15), (331, 0.07)))
        d.add(np.stack([hum, np.roll(hum, 3000)]) * 0.4, 0, 1, 0, 0.3)
        d.add(np.stack([lp(noise(n), 500) for _ in range(2)]) * 0.3, 0, 1, 0, 0.2)
        for at in (3, 7.2, 12.8):
            d.add(i.bell(rng.choice([81, 84, 88]), 0.3, 3), at, 0.12, rng.uniform(-0.9, 0.9), 0.9)
    else:
        n = int(L * SR)
        hum = sum(np.sin(2 * np.pi * f * np.arange(n) / SR) * a for f, a in ((50, 0.5), (100, 0.5), (150, 0.3), (250, 0.12), (350, 0.08)))
        d.add(stereo(drive(hum, 1.5)) * 0.3, 0, 1, 0, 0.05)
        d.add(wind(L, 0.4, 200, 900), 0, 1, 0, 0.2)
        for at in (5, 12.4):
            d.add(thunder(0.5), at, 0.12, 0, 0.9)
    return d.mix()


def bird():
    n = int(0.9 * SR)
    t = np.arange(n) / SR
    y = np.zeros(n)
    f0 = rng.uniform(1700, 2900)
    for k in range(rng.integers(2, 5)):
        s = np.clip((t - k * 0.19) / 0.12, 0, 1)
        y += np.sin(2 * np.pi * np.cumsum(f0 * (1 + 0.28 * np.sin(np.pi * s) + 0.03 * k)) / SR) * np.sin(np.pi * s) ** 1.2
    return y


def horn_call(key, deg=(0, 7, 12)):
    d = desk(2.6)
    for k, x in enumerate(deg):
        last = k == len(deg) - 1
        for o, g in ((0, 0.9), (-12, 0.6)):
            d.add(i.brass(key + x + o, 0.9 if last else 0.16, 1.0), k * 0.17, g, 0, 0.4)
        d.add(i.taiko(66, 0.9), k * 0.17, 0.7, 0, 0.3)
    return d.mix()


def wake():
    """She opens her eyes."""
    d = desk(6.2, CAVE)
    d.add(i.swell(0.9, 0.9, 5000), 0, 0.7, 0, 0.3)
    d.add(i.braam(24, 3.0), 0.9, 1.0, 0, 0.35)
    d.add(i.braam(25, 2.6), 0.94, 0.5, 0, 0.35)
    d.add(growl(3.4, 28), 1.0, 1.0, 0, 0.4)
    d.add(i.impact(1.0, 4.5, 32), 0.9, 1.0, 0, 0.35)
    for deg in (0, 1, 6, 7):
        d.add(i.tremolo(60 + deg, 2.6, 0.9), 1.0, 0.45, 0, 0.45)
        d.add(i.choir(60 + deg, 2.4, 0.9, "ah", attack=0.05), 1.0, 0.4, 0, 0.5)
    d.add(whoosh(1.2, 1800, 120), 2.6, 0.9, 0, 0.4)
    d.add(i.taiko(40, 1, 8), 3.4, 1.0, 0, 0.4)
    return d.mix()


def up_nepa():
    key = 50
    return won(key, 0.46, ((power_up(62), 0, 0.7), (i.crowd(7.5, 110, 0.5, 1.3), 2.0, 1.0), (i.shout(55, "eh", 26, 0.4, 2), 2.3, 0.9)))


def plant():
    parts = [(i.djembe("bass", 0.9), 0, 0.9, 0, 0.2), (i.taiko(70, 0.7, 3), 0, 0.5, 0, 0.2), (splash(0.25), 0.02, 0.2, 0, 0.1)]
    for k, deg in enumerate((0, 4, 7, 9, 12, 16)):
        parts.append((i.balafon(64 + deg, 0.7), 0.07 + k * 0.052, 0.6, -0.5 + k * 0.2, 0.35))
    for _ in range(10):
        parts.append((i.shekere(0.4), rng.uniform(0.05, 0.45), 0.5, rng.uniform(-0.8, 0.8), 0.2))
    return scene(1.5, *parts)


BOTH = {
    "countdown": (countdown, -13),
    **{f"right{k + 1}": ((lambda k=k: right(k)), -15) for k in range(6)},
    "wrong": (wrong, -20),
    "tick": (lambda: scene(0.4, (i.djembe("tone", 0.7), 0, 0.8, 0, 0.2), (i.anvil(0.3), 0, 0.15, 0, 0.2)), -21),
    "joined": (lambda: scene(1.2, (i.kalimba(74, 0.6), 0, 0.8, -0.3, 0.4), (i.kalimba(81, 0.6), 0.09, 0.8, 0.3, 0.4)), -22),
    "press": (lambda: scene(0.35, (i.djembe("slap", 0.6), 0, 0.6, 0, 0.15), (i.balafon(74, 0.6), 0, 0.5, 0, 0.2)), -23),
    "choose": (lambda: scene(0.8, (i.balafon(69, 0.7), 0, 0.7, -0.2, 0.3), (i.balafon(76, 0.7), 0.07, 0.7, 0.2, 0.3)), -22),
    "reveal": (lambda: scene(1.6, (i.taiko(56, 0.9, 6), 0, 0.9, 0, 0.35), (whoosh(0.6, 3500), 0, 0.5, 0, 0.3)), -18),
    "lead": (lambda: horn_call(62), -15),
}

SETS = {
    "arena": BOTH,
    "regatta": {
        "stroke1": (lambda: scene(1.2, (splash(0.6), 0.05, 0.9, 0, 0.15), (whoosh(0.4, 1800), 0, 0.5, 0, 0.1), (i.taiko(74, 0.7, 3), 0, 0.6, 0, 0.25)), -18),
        "stroke2": (lambda: scene(1.2, (splash(0.5), 0.05, 0.9, 0.2, 0.15), (whoosh(0.4, 1500), 0, 0.5, 0, 0.1), (i.taiko(80, 0.7, 3), 0, 0.6, 0, 0.25)), -18),
        "power": (lambda: scene(2.4, (whoosh(0.7, 3800, 150, 0.5), 0, 1, 0, 0.2), (splash(1.3), 0.18, 1, 0, 0.2), (i.taiko(54, 1, 8), 0.16, 1, 0, 0.35), (i.shout(48, "eh", 22, 0.3), 0.14, 0.9, 0, 0.35)), -14),
        "drum": (lambda: scene(2.0, (i.talking([(0, 52, 64, 0.16), (0.17, 64, 57, 0.12), (0.34, 57, 69, 0.2), (0.6, 69, 52, 0.4)], 1.0), 0, 1, -0.2, 0.3), (i.taiko(62, 0.9, 6), 0.34, 0.8, 0, 0.3), (i.taiko(62, 1, 7), 0.6, 0.9, 0, 0.3), (i.shout(52, "eh", 18), 0.6, 0.7, 0, 0.35)), -14),
        "mark": (lambda: scene(3.6, (i.crowd(3.2, 80, 0.25), 0, 1, 0, 0.35), (horn_call(62, (0, 7)), 0, 0.5, 0, 0.3)), -17),
        "won": (lambda: won(50, 0.46, ((i.crowd(7.8, 110, 0.4, 1.2), 0.4, 0.9), (splash(1.4), 0, 0.5)), True), -13),
        "lost": (lambda: lost(50), -18),
        "place": (lambda: ambience("regatta"), -27),
    },
    "bronzes": {
        "lift": (lambda: scene(3.4, (i.bell(67, 0.8, 3.2), 0.1, 0.9, -0.2, 0.6), (i.bell(74, 0.7, 3), 0.24, 0.7, 0.3, 0.6), (i.anvil(0.5), 0.1, 0.4, 0, 0.6), (bubbles(1.4, 40), 0, 0.4, 0, 0.4), (i.choir(67, 0.8, 0.7, "ah", attack=0.1), 0.2, 0.4, 0, 0.6), ir=CAVE), -17),
        "deeper": (lambda: scene(3.6, (i.sub(31, 2.2, 1), 0, 1, 0, 0.2), (bubbles(2.4, 60, False), 0, 0.5, 0, 0.4), (stereo(power_down(2.4)[0]) * 0.4, 0, 0.7, 0, 0.5), (i.anvil(0.3), 0.5, 0.25, -0.5, 0.9), (i.taiko(40, 0.9, 6), 0, 0.9, 0, 0.5), ir=CAVE), -17),
        "home": (lambda: scene(5.0, (bubbles(2.6, 130), 0, 0.7, 0, 0.35), *[(i.bell(67 + d, 0.7, 3), 0.3 * k, 0.55, -0.5 + 0.25 * k, 0.6) for k, d in enumerate((0, 4, 7, 12, 16))], (i.brass(55, 1.6, 0.9), 1.5, 0.7, 0, 0.4), (i.brass(62, 1.6, 0.9), 1.5, 0.6, 0, 0.4), (i.choir(67, 1.8, 0.9, "ah"), 1.4, 0.6, 0, 0.55), (i.choir(71, 1.8, 0.9, "ah"), 1.4, 0.5, 0, 0.55), (i.taiko(54, 1, 6), 1.5, 0.8, 0, 0.4), ir=CAVE), -15),
        "wake": (wake, -12),
        "stirs": (lambda: scene(3.6, (growl(2.8, 26, 0.4), 0, 0.9, 0, 0.5), (i.taiko(38, 0.8, 5), 0.2, 0.9, 0, 0.5), ir=CAVE), -18),
        "last": (lambda: scene(5.5, (i.bell(48, 1, 5), 0, 1, 0, 0.6), (i.impact(0.9, 4), 0, 0.9, 0, 0.4), (i.choir(60, 2.6, 0.8, "oo"), 0.2, 0.5, 0, 0.6), (i.choir(63, 2.6, 0.8, "oo"), 0.2, 0.5, 0, 0.6), ir=CAVE), -15),
        "won": (lambda: won(48, 0.5, ((i.bell(72, 0.8, 5), 2.5, 0.6), (i.crowd(5, 50, 0.6), 2.6, 0.5))), -13),
        "lost": (lambda: lost(48), -18),
        "place": (lambda: ambience("bronzes"), -26),
    },
    "green-wall": {
        "plant": (plant, -16),
        "trample": (lambda: scene(1.4, (i.taiko(58, 1, 6), 0, 1, 0, 0.25), (i.taiko(62, 0.9, 5), 0.13, 0.9, 0.2, 0.25), (splash(0.5), 0, 0.35, 0, 0.1), (i.shout(46, "oh", 12, 0.2), 0.02, 0.6, 0, 0.3)), -16),
        "take": (lambda: scene(2.2, (plant(), 0.1, 0.8, 0, 0.1), (i.taiko(60, 1, 7), 0, 0.9, 0, 0.3), (i.brass(52, 0.5, 1), 0, 0.6, 0, 0.35), (i.brass(59, 0.5, 1), 0, 0.6, 0, 0.35)), -15),
        "wind": (lambda: scene(5.5, (wind(5, 1.0, 250, 2000) * np.linspace(0.1, 1, int(5 * SR)), 0, 0.9, 0, 0.25), (rise(4.6, 40, 58, 0.6), 0.3, 0.3, 0, 0.3), *[(i.taiko(48, 0.5 + 0.08 * k, 5), k * 0.8, 0.8, 0, 0.35) for k in range(6)]), -17),
        "storm": (sandstorm, -12),
        "won": (lambda: won(52, 0.45, ((i.crowd(6, 70, 0.5, 1.1), 2.2, 0.6), (plant(), 2.2, 0.6)), True), -13),
        "lost": (lambda: lost(52), -18),
        "place": (lambda: ambience("green-wall"), -27),
    },
    "sky-cities": {
        "beam": (beam, -12),
        "shield": (shield_hold, -14),
        "raise": (lambda: scene(2.0, (rise(0.9, 57, 69, 0.8), 0, 0.5, 0, 0.4), (whoosh(1.0, 5000, 300, 0.7), 0, 0.8, 0, 0.3), (i.choir(69, 0.7, 0.7, "oo", attack=0.2), 0.3, 0.5, 0, 0.5)), -19),
        "mend": (lambda: scene(2.6, *[(i.organ(57 + d, 1.3, 0.8, 0.25), 0.05 * k, 0.8, 0, 0.5) for k, d in enumerate((0, 4, 7, 12, 16))], *[(i.kalimba(81 + d, 0.6), 0.1 * k, 0.5, -0.5 + k * 0.25, 0.6) for k, d in enumerate((0, 4, 7, 12, 16))]), -18),
        "dark": (lambda: scene(4.4, (power_down(3), 0, 0.9, 0, 0.35), (i.impact(1, 3.6), 0.05, 0.9, 0, 0.35), (stereo(crackle(1.6)), 0, 0.5, 0, 0.3)), -14),
        "relit": (lambda: power_up(57), -13),
        "eclipse": (lambda: scene(6.0, (i.impact(1, 5, 30), 0, 1, 0, 0.35), (i.braam(21, 3), 0, 0.8, 0, 0.35), *[(i.choir(57 + d, 3.2, 0.9, "oo" if d < 3 else "ah", attack=0.8), 0.2, 0.5, 0, 0.6) for d in (0, 1, 7, 8, 13)]), -14),
        "won": (lambda: won(45, 0.47, ((power_up(57), 0, 0.6), (i.crowd(5, 60, 0.6), 2.5, 0.4))), -13),
        "lost": (lambda: lost(45), -18),
        "place": (lambda: ambience("sky-cities"), -27),
    },
    "blackout": {
        "lights": (lambda: scene(1.9, *[(i.djembe("slap", 0.8), k * 0.085, 0.6, -0.6 + 0.3 * k, 0.3) for k in range(5)], (stereo(power_up(62)[0, int(0.5 * SR) : int(2.0 * SR)]), 0, 0.5, 0, 0.2), *[(i.kalimba(74 + d, 0.8), 0.05 * k, 0.6, 0, 0.4) for k, d in enumerate((0, 4, 7, 12, 16))]), -15),
        "strike": (lambda: thunder(1.0), -12),
        "cut": (lambda: scene(5.0, (power_down(2.6), 0, 0.9, 0, 0.3), (thunder(1), 0.35, 0.8, 0, 0.3), (i.braam(23, 2.2), 0.4, 0.8, 0, 0.35), (growl(2.4, 30, 0.7), 0.9, 0.5, 0, 0.4)), -12),
        "shield": (shield_hold, -14),
        "charge": (lambda: scene(1.6, (rise(0.7, 50, 74, 0.9), 0, 0.5, 0, 0.2), (i.anvil(0.6), 0.68, 0.6, 0, 0.35), (stereo(crackle(0.8)), 0.1, 0.4, 0, 0.2), (i.brass(62, 0.3, 1), 0.68, 0.5, 0, 0.3)), -16),
        "won": (up_nepa, -12),
        "lost": (lambda: lost(47), -18),
        "place": (lambda: ambience("blackout"), -28),
    },
}
