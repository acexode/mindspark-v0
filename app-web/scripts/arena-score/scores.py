"""
The music. Six original pieces, one for each world and one for the Arena's front page. Each is sixteen bars that loop,
in three layers that are played together and brought in as a game heats up:
  calm  - the place itself, always there
  drive - drums and racing strings
  full  - brass, choir and everything else
One four-note figure (fifth, fourth, fifth, seventh) opens every melody, so the worlds belong to each other.
"""
import numpy as np

import instruments as i
from dsp import Desk, SR, hall, pan

LAYERS = ("calm", "drive", "full")


class Piece:
    def __init__(self, key, bpm, bars=16, beats=4, room=2.6, dark=1.0):
        self.key, self.beat, self.bars, self.beats = key, 60 / bpm, bars, beats
        self.length = bars * beats * self.beat
        self.desks = {k: Desk(self.length, True, hall(room, seed=5, dark=dark)) for k in LAYERS}

    def at(self, bar, beat=0.0):
        return (bar * self.beats + beat) * self.beat

    def play(self, layer, sound, bar, beat=0.0, gain=1.0, p=0.0, room=0.3):
        self.desks[layer].add(sound, self.at(bar, beat), gain, p, room)

    def chord(self, layer, voice, degrees, bar, beats, gain=1.0, room=0.35, **kw):
        for d in degrees:
            self.play(layer, voice(self.key + d, beats * self.beat, **kw), bar, 0, gain, 0, room)

    def tune(self, layer, voice, notes, bar=0, shift=0, gain=1.0, room=0.35, p=0.0, legato=1.0, **kw):
        """notes: (beat, degree, beats long), counted from `bar`."""
        for b, d, long in notes:
            self.play(layer, voice(self.key + shift + d, long * self.beat * legato, **kw), bar, b, gain, p, room)


def triad(root, minor=True, seventh=False):
    return [root, root + (3 if minor else 4), root + 7] + ([root + (10 if minor else 11)] if seventh else [])


# Degrees above the key note: i, III, VI, iv, VII, v and a bright V.
I, III, VI, IV, VII, V, DOM = triad(0), triad(3, False), triad(-4, False), triad(5), triad(-2, False), triad(7), triad(7, False)

# The Arena's own melody: eight bars, then again with a harder ending.
THEME = [(0, 7, 1.5), (1.5, 5, 0.5), (2, 7, 2), (4, 10, 1.5), (5.5, 8, 0.5), (6, 7, 2), (8, 12, 3), (11, 10, 1), (12, 7, 4),
         (16, 8, 1.5), (17.5, 7, 0.5), (18, 8, 2), (20, 10, 1.5), (21.5, 8, 0.5), (22, 10, 2), (24, 12, 2), (26, 15, 2), (28, 14, 4)]
THEME_END = THEME[:-3] + [(24, 15, 1.5), (25.5, 14, 0.5), (26, 12, 2), (28, 14, 2), (30, 11, 2)]
PATH = [I, III, VI, III, IV, VII, VI, VII, I, III, VI, III, IV, VII, VI, DOM]


def ostinato(p, layer, path, pattern, per_beat, shift, gain, vel=0.75, room=0.22, accents=(1.0, 0.62)):
    """Short bows running through each chord: pattern holds steps into the chord (3 is its root an octave up)."""
    steps = p.beats * per_beat
    for bar, c in enumerate(path):
        tones = [c[0], c[1], c[2], c[0] + 12, c[1] + 12, c[2] + 12]
        for s in range(steps):
            t = pattern[s % len(pattern)]
            if t is None:
                continue
            v = vel * (accents[0] if s % per_beat == 0 else accents[1])
            p.play(layer, i.spiccato(p.key + shift + tones[t], v), bar, s / per_beat, gain, 0, room)


def regatta():
    """The River Chooses. A paddling song in twelve-eight: drums that talk, a crew that shouts, brass over the water."""
    p = Piece(50, 116)  # D minor; each beat holds three
    t3 = 1 / 3
    for bar, c in enumerate(PATH):
        p.chord("calm", i.pad, [c[0], c[1] + 12, c[2]], bar, 4, 0.8, vel=0.5, bright=1500)
        # Balafon, a figure that rocks like a boat.
        for s, d in enumerate([c[0], c[2], c[0] + 12, c[2], c[1] + 12, c[2], c[0] + 12, c[2], c[1] + 12, c[2] + 12, c[1] + 12, c[2]]):
            p.play("calm", i.balafon(p.key + 12 + d, 0.8 if s % 3 == 0 else 0.5), bar, s * t3, 0.75, -0.35, 0.25)
        for s in range(12):
            p.play("calm", i.shekere(0.55 if s % 3 == 0 else 0.3, s % 6 == 3), bar, s * t3, 0.5, 0.45, 0.12)
        for s, high in ((0, 1), (2, 1), (4, 0), (5, 1), (7, 1), (9, 0), (11, 1)):  # the bell pattern everything hangs on
            p.play("calm", i.agogo(bool(high), 0.5), bar, s * t3, 0.42, 0.6, 0.2)
        p.play("calm", i.sub(p.key - 12 + c[0] % 12 - (12 if c[0] % 12 > 7 else 0), 3.4 * p.beat, 0.7), bar, 0, 0.7, 0, 0.05)

        for s, v in ((0, 1), (4, 0.55), (5, 0.6), (6, 0.95), (9, 0.7), (11, 0.6)):
            p.play("drive", i.taiko(66, v), bar, s * t3, 0.85, 0, 0.3)
        for s, k in ((0, "bass"), (2, "tone"), (3, "slap"), (5, "tone"), (6, "bass"), (8, "slap"), (9, "tone"), (10, "tone"), (11, "slap")):
            p.play("drive", i.djembe(k, 0.75), bar, s * t3, 0.6, 0.25, 0.18)
        if bar % 2:
            p.play("drive", i.talking([(0, 55, 62, 0.2), (0.17, 62, 57, 0.14), (0.34, 57, 64, 0.22), (0.69, 64, 52, 0.3)], 0.9), bar, 2, 0.8, -0.4, 0.28)
        else:
            p.play("drive", i.talking([(0, 52, 59, 0.16), (0.34, 59, 52, 0.24)], 0.8), bar, 3, 0.7, -0.4, 0.28)
        p.play("drive", i.shout(50, "eh"), bar, 0 if bar % 2 == 0 else 2, 0.62, 0, 0.4)
        if bar % 4 == 3:
            for s in range(6):
                p.play("drive", i.taiko(88, 0.4 + s * 0.1, 3), bar, 2 + s * t3, 0.7, 0, 0.25)
    ostinato(p, "drive", PATH, [0, 2, 3, 2, 3, 4, 3, 2, 3, 2, 1, 2], 3, 0, 0.8)
    ostinato(p, "drive", PATH, [0, None, 0, 0, None, 0], 3, -12, 0.9, 0.9)

    for bar, c in enumerate(PATH):
        p.chord("full", i.brass, [c[0] - 12, c[2] - 12], bar, 3.7, 0.55, vel=0.85)
        p.chord("full", i.choir, [c[0] + 12, c[1] + 12], bar, 4, 0.55, vel=0.75, vowel="ah")
        p.play("full", i.taiko(50, 1.0, 7), bar, 0, 1.0, 0, 0.35)
        p.play("full", i.taiko(50, 0.85, 7), bar, 2 if bar % 2 else 2 + 2 * t3, 0.9, 0, 0.35)
    p.tune("full", i.brass, THEME, 0, 0, 0.95, vel=1.0, legato=0.94)
    p.tune("full", i.brass, THEME_END, 8, 0, 0.9, vel=1.0, legato=0.94)
    p.tune("full", i.strings, THEME_END, 8, 12, 1.0, vel=0.95, attack=0.08, release=0.25)
    p.tune("full", i.choir, THEME_END, 8, 12, 0.7, vel=0.9, attack=0.1, release=0.3)
    for bar in (0, 8):
        p.play("full", i.crash(0.8), bar, 0, 0.8, 0, 0.3)
        p.play("full", i.impact(0.8), bar, 0, 0.7, 0, 0.2)
        p.play("full", i.swell(2 * p.beat, 0.7), bar - 1 + p.bars * (bar == 0), 2, 0.7, 0, 0.2)
    return p


def bronzes():
    """Bring Them Home. Slow and deep: a heartbeat, a far choir, thumb piano like light on metal, and then the brass."""
    p = Piece(48, 72, room=4.2, dark=1.2)  # C minor
    path = [I, I, VI, VI, IV, IV, triad(8 - 12, False), DOM, I, I, III, III, VI, IV, VII, DOM]
    for bar, c in enumerate(path):
        p.chord("calm", i.pad, [c[0] - 12, c[0], c[2]], bar, 4, 1.0, vel=0.62, bright=900)
        p.chord("calm", i.choir, [c[1] + 12, c[2] + 12], bar, 4, 0.34, 0.6, vel=0.6, vowel="oo", attack=1.0, release=1.4)
        p.play("calm", i.sub(p.key - 12 + (c[0] if c[0] <= 5 else c[0] - 12), 3.6 * p.beat, 0.7), bar, 0, 0.9, 0, 0.1)
        for b, d in ((0, 12), (0.75, 19), (1.5, 15), (2.5, 24 if bar % 2 else 22), (3.25, 19)):
            tone = d if c is I else d + (c[0] if abs(c[0]) < 6 else 0)
            p.play("calm", i.kalimba(p.key + 12 + tone, 0.55), bar, b, 0.7, 0.5 * np.sin(bar + b), 0.55)
        if bar % 4 == 2:
            p.play("calm", whale(3.4, 43 + bar % 3), bar, 1, 0.5, 0.6 if bar % 8 == 2 else -0.6, 0.8)

        for b, v in ((0, 0.95), (0.42, 0.6)) + (((2, 0.8), (2.42, 0.5)) if bar % 2 else ()):
            p.play("drive", i.taiko(46, v, 4), bar, b, 1.0, 0, 0.35)
        for b in (1, 3):
            p.play("drive", i.djembe("tone", 0.45), bar, b, 0.5, -0.3, 0.45)
            p.play("drive", i.djembe("tone", 0.35), bar, b + 0.5, 0.45, 0.3, 0.45)
        for s in range(8):
            p.play("drive", i.shekere(0.28 + 0.2 * (s % 4 == 2)), bar, s / 2, 0.45, 0.3, 0.3)
        if bar % 4 == 3:
            p.play("drive", i.anvil(0.55), bar, 3, 0.5, 0.5, 0.6)
        p.chord("drive", i.tremolo, [c[0], c[1]], bar, 4, 0.55, 0.45, vel=0.6)
    ostinato(p, "drive", path, [0, 2, 0, 1, 0, 2, 3, 2], 2, 0, 1.0, 0.8, 0.4)
    ostinato(p, "drive", path, [0, 0, None, 0], 2, -12, 1.0, 0.75, 0.35)

    tune = [(0, 7, 2.5), (2.5, 5, 0.5), (3, 7, 1), (4, 10, 4), (8, 8, 2), (10, 7, 1), (11, 3, 1), (12, 5, 4), (16, 8, 2.5), (18.5, 7, 0.5), (19, 8, 1), (20, 12, 4), (24, 10, 1.5), (25.5, 8, 0.5), (26, 7, 2), (28, 11, 4)]
    end = [(0, 12, 2.5), (2.5, 10, 0.5), (3, 12, 1), (4, 15, 4), (8, 14, 2), (10, 12, 1), (11, 10, 1), (12, 10, 4), (16, 12, 2), (18, 15, 2), (20, 17, 2), (22, 15, 2), (24, 14, 2), (26, 17, 2), (28, 14, 2), (30, 11, 2)]
    p.tune("full", i.brass, tune, 0, 0, 0.9, 0.5, vel=0.9)
    p.tune("full", i.brass, end, 8, 0, 0.85, 0.5, vel=1.0)
    p.tune("full", i.choir, end, 8, 12, 0.7, 0.55, vel=0.9, vowel="ah", attack=0.18)
    p.tune("full", i.strings, end, 8, 12, 0.8, 0.45, vel=0.9, attack=0.12)
    for bar, c in enumerate(path):
        p.chord("full", i.choir, [c[0], c[1], c[2]], bar, 4, 0.42, 0.5, vel=0.8, vowel="oh" if bar < 8 else "ah")
        p.chord("full", i.brass, [c[0] - 12], bar, 3.8, 0.8, 0.4, vel=0.8)
        p.play("full", i.taiko(42, 1.0, 7), bar, 0, 1.0, 0, 0.4)
        if bar % 4 == 0:
            p.play("full", i.bell(p.key + 12, 0.7, 6), bar, 0, 0.6, 0, 0.6)
            p.play("full", i.impact(0.8, 4.5, 34), bar, 0, 0.8, 0, 0.35)
    return p


def whale(dur, midi):
    n = int(dur * SR)
    t = np.arange(n) / SR
    glide = midi + 7 * np.sin(np.pi * t / dur) + 2.4 * np.sin(2 * np.pi * 0.9 * t) * (t / dur)
    ph = 2 * np.pi * np.cumsum(i.hz(glide)) / SR
    y = np.sin(ph) + 0.4 * np.sin(2 * ph) + 0.22 * np.sin(3 * ph + 1)
    return i.lp(y, 1400) * np.sin(np.pi * t / dur) ** 1.3 * 0.35


def green_wall():
    """The Green Wall. Hot wind and a harp of strings, hand drums on the run, and a melody that opens like rain."""
    p = Piece(52, 108, room=2.2)  # E, minor with a bright sixth: the desert's own colour
    im, bVII, iv, bVI, v, bIII = triad(0), triad(-2, False), triad(5, False), triad(-4, False), triad(7), triad(3, False)
    path = [im, bVII, iv, im, bIII, bVII, iv, v, im, bVII, iv, im, bVI, bVII, iv, DOM]
    for bar, c in enumerate(path):
        run = [c[0], c[2], c[0] + 12, c[1] + 12, c[2] + 12, c[1] + 12, c[0] + 12, c[2]]
        for s in range(16):
            d = run[s % 8] + (12 if s in (6, 12) else 0)
            p.play("calm", i.kora(p.key + d, 0.8 if s % 4 == 0 else 0.5), bar, s / 4, 1.1, 0.3 if s % 2 else -0.3, 0.28)
        p.play("calm", i.sub(p.key - 12 + (c[0] if c[0] <= 5 else c[0] - 12), 3.5 * p.beat, 0.6), bar, 0, 0.7, 0, 0.05)
        p.chord("calm", i.pad, [c[0], c[2]], bar, 4, 0.7, vel=0.45, bright=1300)
        for s in range(8):
            p.play("calm", i.shekere(0.5 if s % 2 else 0.3), bar, s / 2, 0.45, 0.4, 0.12)
    call = [(0, 7, 0.75), (0.75, 5, 0.25), (1, 7, 1.5), (3, 10, 0.5), (3.5, 9, 0.5), (4, 7, 3), (8, 9, 1), (9, 10, 0.5), (9.5, 9, 0.5), (10, 7, 1), (11, 5, 1), (12, 7, 3)]
    p.tune("calm", i.flute, call, 0, 12, 0.7, 0.5, 0.35, vel=0.6, bend=-1.5)
    p.tune("calm", i.flute, call, 8, 12, 0.7, 0.5, -0.35, vel=0.6, bend=-1.5)

    grid = [("bass", 1), None, ("tone", 0.6), ("slap", 0.8), None, ("tone", 0.6), ("bass", 0.8), ("tone", 0.55), ("slap", 0.95), None, ("tone", 0.6), ("bass", 0.8), ("slap", 0.7), ("tone", 0.6), ("tone", 0.65), ("slap", 0.8)]
    for bar, c in enumerate(path):
        for s, hit in enumerate(grid):
            if hit:
                p.play("drive", i.djembe(hit[0], hit[1]), bar, s / 4, 0.85, 0.22 if s % 2 else -0.22, 0.2)
        for b, v in ((0, 1), (1.5, 0.75), (2, 0.6), (3, 0.85), (3.5, 0.6)):
            p.play("drive", i.taiko(72, v), bar, b, 0.75, 0, 0.28)
        for b in (1, 3):
            p.play("drive", i.clap(0.8), bar, b, 0.6, 0, 0.3)
        p.play("drive", i.talking([(0, 57, 64, 0.12), (0.14, 64, 57, 0.12), (0.28, 57, 62, 0.2)], 0.8), bar, 3, 0.65, 0.45, 0.25)
    ostinato(p, "drive", path, [0, 3, 2, 3, 0, 3, 4, 3], 4, 0, 0.7, 0.75)
    ostinato(p, "drive", path, [0, None, 0, 0], 4, -12, 0.8, 0.8)

    tune = [(0, 7, 1.5), (1.5, 5, 0.5), (2, 7, 2), (4, 10, 2), (6, 9, 2), (8, 9, 1.5), (9.5, 7, 0.5), (10, 5, 2), (12, 7, 4), (16, 10, 1.5), (17.5, 12, 0.5), (18, 14, 2), (20, 14, 1.5), (21.5, 12, 0.5), (22, 10, 2), (24, 9, 2), (26, 12, 2), (28, 10, 4)]
    end = tune[:9] + [(16, 12, 1.5), (17.5, 14, 0.5), (18, 15, 2), (20, 14, 2), (22, 17, 2), (24, 17, 1.5), (25.5, 14, 0.5), (26, 12, 2), (28, 14, 2), (30, 11, 2)]
    p.tune("full", i.strings, tune, 0, 12, 1.1, vel=0.95, attack=0.09, release=0.3)
    p.tune("full", i.brass, tune, 0, 0, 0.8, vel=0.9, legato=0.95)
    p.tune("full", i.strings, end, 8, 12, 1.1, vel=1.0, attack=0.09, release=0.3)
    p.tune("full", i.choir, end, 8, 12, 0.75, vel=0.95, attack=0.1, release=0.3)
    p.tune("full", i.brass, end, 8, 0, 0.9, vel=1.0, legato=0.95)
    for bar, c in enumerate(path):
        p.chord("full", i.brass, [c[0] - 12, c[2] - 12], bar, 3.6, 0.55, vel=0.85)
        p.chord("full", i.choir, c, bar, 4, 0.36, vel=0.75, vowel="ah")
        for b in (0, 2.5):
            p.play("full", i.taiko(52, 1.0, 7), bar, b, 0.95, 0, 0.32)
        if bar % 8 == 0:
            p.play("full", i.crash(0.8), bar, 0, 0.8, 0, 0.3)
            p.play("full", i.impact(0.8), bar, 0, 0.6, 0, 0.2)
        if bar % 8 == 7:
            p.play("full", i.swell(3 * p.beat, 0.7), bar, 1, 0.7, 0, 0.2)
    return p


def sky_cities():
    """Sky Cities. An engine of synths, an organ for the old sun, and a full orchestra when the beams start."""
    p = Piece(45, 126, room=3.2)  # A minor
    path = [I, I, VI, VI, III, III, VII, VII, I, I, VI, VI, IV, IV, DOM, DOM]
    for bar, c in enumerate(path):
        up = [c[0], c[2], c[0] + 12, c[1] + 12]
        for s in range(16):
            d = up[[0, 1, 2, 3, 2, 1, 2, 3][s % 8]]
            p.play("calm", i.pulse(p.key + 12 + d, p.beat / 4, 0.8 if s % 4 == 0 else 0.55, 1500 + 900 * np.sin(bar * 0.8 + s / 8)), bar, s / 4, 0.85, 0, 0.35)
        if bar % 2 == 0:
            p.chord("calm", i.organ, [c[0], c[2], c[1] + 12, c[0] + 12], bar, 7.6, 0.85, 0.5, vel=0.6, attack=0.6)
            p.chord("calm", i.pad, [c[0], c[1]], bar, 8, 0.8, vel=0.5, bright=1800)
        for b in range(4):
            p.play("calm", i.sub(p.key - 12 + (c[0] if c[0] >= -5 else c[0] + 12) % 12, 0.6 * p.beat, 0.8), bar, b, 0.75, 0, 0.03)
        if bar % 4 == 1:
            p.play("calm", i.bell(p.key + 36 + c[2], 0.35, 3), bar, 2, 0.6, 0.6, 0.7)

        for b, v in ((0, 1), (0.75, 0.6), (1.5, 0.7), (2, 0.95), (2.75, 0.6), (3.25, 0.65), (3.5, 0.75)):
            p.play("drive", i.taiko(70, v), bar, b, 0.85, 0, 0.3)
        for b in (1, 3):
            p.play("drive", i.anvil(0.5), bar, b, 0.55, 0.4, 0.35)
            p.play("drive", i.clap(0.7), bar, b, 0.55, 0, 0.35)
        for s in range(16):
            p.play("drive", i.shekere(0.45 if s % 4 == 2 else 0.24), bar, s / 4, 0.42, -0.4, 0.12)
            p.play("drive", i.pulse(p.key - 12 + 12 * (s % 8 == 6) + (c[0] if c[0] >= -5 else c[0]), p.beat / 4, 0.9, 1100, 2.6), bar, s / 4, 0.95, 0, 0.08)
    ostinato(p, "drive", path, [0, 0, 3, 0, 2, 0, 3, 0], 4, 12, 0.72, 0.8)
    ostinato(p, "drive", path, [0, None, 0, 0, None, 0, 0, None], 4, 0, 0.75, 0.85)

    tune = [(0, 7, 3), (3, 5, 1), (4, 7, 4), (8, 12, 3), (11, 10, 1), (12, 8, 4), (16, 10, 3), (19, 7, 1), (20, 15, 4), (24, 14, 3), (27, 12, 1), (28, 10, 4)]
    end = [(0, 12, 3), (3, 10, 1), (4, 12, 4), (8, 15, 3), (11, 14, 1), (12, 12, 4), (16, 17, 3), (19, 15, 1), (20, 12, 2), (22, 15, 2), (24, 14, 4), (28, 16, 2), (30, 14, 1), (31, 11, 1)]
    p.tune("full", i.brass, tune, 0, 12, 0.85, 0.4, vel=0.95)
    p.tune("full", i.strings, tune, 0, 24, 0.75, 0.4, vel=0.85, attack=0.1)
    p.tune("full", i.brass, end, 8, 0, 1.0, 0.4, vel=1.0)
    p.tune("full", i.choir, end, 8, 12, 0.85, 0.45, vel=1.0, attack=0.1)
    p.tune("full", i.strings, end, 8, 24, 0.8, 0.4, vel=0.95, attack=0.08)
    for bar, c in enumerate(path):
        p.chord("full", i.choir, [c[0] + 12, c[1] + 12, c[2] + 12], bar, 4, 0.36, 0.45, vel=0.8)
        p.play("full", i.taiko(48, 1.0, 8), bar, 0, 1.0, 0, 0.35)
        p.play("full", i.taiko(48, 0.9, 8), bar, 2.5, 0.9, 0, 0.35)
        if bar % 4 == 0:
            p.play("full", i.braam(p.key - 12 + (c[0] if c[0] >= -5 else c[0]), 2.6), bar, 0, 0.42, 0, 0.35)
            p.play("full", i.crash(0.75), bar, 0, 0.75, 0, 0.3)
        if bar % 8 == 7:
            p.play("full", i.swell(4 * p.beat, 0.8), bar, 0, 0.7, 0, 0.2)
    return p


def blackout():
    """Bring Back the Light. The city against the storm: low, electric, relentless, with the light in the high strings."""
    p = Piece(47, 138, room=2.8, dark=1.1)  # B minor
    flat2 = triad(1, False)
    path = [I, I, VI, VI, I, I, flat2, DOM, I, I, VI, VI, IV, III, flat2, DOM]
    for bar, c in enumerate(path):
        for s in range(8):
            p.play("calm", i.pulse(p.key - 12 + (c[0] if c[0] >= -5 else c[0]), p.beat / 2, 0.9 if s % 4 == 0 else 0.65, 700 + 60 * bar, 2.8), bar, s / 2, 1.0, 0, 0.12)
        p.chord("calm", i.pad, [c[0], c[1], c[2]], bar, 4, 0.75, vel=0.5, bright=1000)
        if bar % 2 == 0:
            p.chord("calm", i.tremolo, [c[0] + 24], bar, 7.5, 0.4, 0.55, vel=0.5)
        p.play("calm", i.taiko(48, 0.5, 3), bar, 0, 0.8, 0, 0.45)
        for b, v in ((0, 1), (1.5, 0.7), (2.5, 0.9), (3, 0.55), (3.5, 0.75)):
            p.play("drive", i.taiko(62, v), bar, b, 0.95, 0, 0.3)
        p.play("drive", i.taiko(110, 0.95, 4), bar, 2, 0.8, 0, 0.35)
        p.play("drive", i.clap(0.9), bar, 2, 0.6, 0, 0.35)
        for s in range(16):
            p.play("drive", i.shekere(0.42 if s % 4 == 2 else 0.22), bar, s / 4, 0.4, 0.4, 0.1)
        if bar % 4 == 3:
            for s in range(8):
                p.play("drive", i.taiko(92, 0.35 + s * 0.08, 3), bar, 2 + s / 4, 0.75, 0, 0.25)
    ostinato(p, "drive", path, [0, 0, 1, 0, 2, 0, 1, 0], 4, 12, 0.72, 0.8)
    ostinato(p, "drive", path, [0, 0, None, 0], 4, 0, 0.75, 0.85)
    p.tune("full", i.brass, [(b * 2, d, long * 2) for b, d, long in THEME[:9]], 0, 0, 0.95, 0.35, vel=1.0, legato=0.96)
    high = [(0, 12, 4), (4, 15, 3), (7, 14, 1), (8, 12, 4), (12, 15, 4), (16, 17, 3), (19, 15, 1), (20, 15, 4), (24, 13, 4), (28, 14, 2), (30, 11, 2)]
    p.tune("full", i.brass, high, 8, 0, 0.9, 0.35, vel=1.0)
    p.tune("full", i.strings, high, 8, 12, 0.95, 0.35, vel=0.95, attack=0.08)
    p.tune("full", i.choir, high, 8, 12, 0.75, 0.4, vel=0.95, attack=0.1)
    for bar, c in enumerate(path):
        p.chord("full", i.choir, [c[0] + 12, c[1] + 12], bar, 4, 0.4, 0.4, vel=0.8, vowel="oh" if bar < 8 else "ah")
        p.play("full", i.taiko(46, 1.0, 8), bar, 0, 1.0, 0, 0.35)
        if bar % 4 == 0:
            p.play("full", i.braam(p.key - 12 + (c[0] if c[0] >= -5 else c[0]), 2.4), bar, 0, 0.5, 0, 0.3)
        if bar % 8 == 0:
            p.play("full", i.crash(0.8), bar, 0, 0.75, 0, 0.3)
        if bar % 8 == 7:
            p.play("full", i.swell(4 * p.beat, 0.8), bar, 0, 0.7, 0, 0.2)
    return p


def hall_theme():
    """The front page: the Arena's melody told quietly first, then by everyone."""
    p = Piece(50, 88, room=3.4)
    for bar, c in enumerate(PATH):
        late = bar >= 8
        run = [c[0], c[2], c[0] + 12, c[1] + 12, c[2] + 12, c[1] + 12, c[0] + 12, c[2]]
        for s, d in enumerate(run):
            p.play("calm", i.kora(p.key + d, 0.75 if s % 4 == 0 else 0.5), bar, s / 2, 1.0, 0.3 if s % 2 else -0.3, 0.4)
        p.chord("calm", i.strings, [c[0], c[1], c[2]], bar, 4, 0.4 if not late else 0.6, 0.45, vel=0.65, attack=0.6)
        p.play("calm", i.sub(p.key - 12 + (c[0] if c[0] <= 5 else c[0] - 12), 3.5 * p.beat, 0.6), bar, 0, 0.7, 0, 0.05)
        for b, v in ((0, 0.9), (2, 0.6), (3.5, 0.5)):
            p.play("calm" if late else "drive", i.taiko(52, v), bar, b, 0.75, 0, 0.4)
        if late:
            p.chord("calm", i.choir, [c[0] + 12, c[1] + 12], bar, 4, 0.36, 0.5, vel=0.7)
    p.tune("calm", i.flute, THEME, 0, 12, 0.75, 0.55, vel=0.6, bend=-1)
    p.tune("calm", i.brass, THEME_END, 8, 0, 0.8, 0.5, vel=0.85)
    p.tune("calm", i.strings, THEME_END, 8, 12, 0.7, 0.45, vel=0.85, attack=0.12)
    return p


PIECES = {"regatta": regatta, "bronzes": bronzes, "green-wall": green_wall, "sky-cities": sky_cities, "blackout": blackout, "hall": hall_theme}
