"""
Renders the Arena's score and sound effects to public/sounds/arena. Needs numpy, scipy and soundfile:
  python scripts/arena-score/render.py            everything
  python scripts/arena-score/render.py regatta    one world (music and effects)
Music files hold a little of the loop before its start and after its end, so a player can loop them without a seam
whatever delay the file format adds. Offsets go to features/arena-sound/cues.json.
"""
import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

from dsp import SR, loudness, master, peak
from scores import LAYERS, PIECES

APP = Path(__file__).resolve().parents[2]
OUT = APP / "public/sounds/arena"
CUES = APP / "features/arena-sound/cues.json"
LEAD, TRAIL = 0.25, 0.4
# How loud each layer is alone. Together, with everything in, a piece is about -15 LUFS.
LEVEL = {"calm": -21.0, "drive": -19.0, "full": -17.5}


# Tone, per layer: (centre Hz, width, dB). Laptop speakers play nothing below about 200 Hz, so the drums are given their
# knock and crack there and higher up, and lose some of the depth only a cinema would hear.
TONE = {
    "calm": [(3000, 0.6, 3), (7000, 0.7, 5)],
    "drive": [(48, 0.7, -5), (190, 0.8, 5), (420, 0.8, 4), (2600, 0.7, 8), (6500, 0.7, 7)],
    "full": [(48, 0.7, -3), (2400, 0.6, 3.5), (6500, 0.6, 5)],
}


def tone(x, layer):
    y = np.concatenate([x, x], axis=1)
    for f, q, db in TONE[layer]:
        y = peak(y, f, q, db)
    return y[:, x.shape[1] :]


def write(path, x, kbps=96):
    path.parent.mkdir(parents=True, exist_ok=True)
    sf.write(path, x.T.astype(np.float32), SR, format="MP3", subtype="MPEG_LAYER_III", bitrate_mode="CONSTANT", compression_level=(320 - kbps) / 288)


def music(name):
    began = time.time()
    piece = PIECES[name]()
    layers = {k: d.mix() for k, d in piece.desks.items() if np.abs(d.dry).max() > 0}
    if name == "hall":  # one layer is enough on the front page
        layers = {"calm": sum(layers.values())}
    made = {k: master(tone(x, k), LEVEL[k] if name != "hall" else -18.0, loop=True) for k, x in layers.items()}
    for k, x in made.items():
        a, b = int(LEAD * SR), int(TRAIL * SR)
        write(OUT / f"{name}-{k}.mp3", np.concatenate([x[:, -a:], x, x[:, :b]], axis=1))
    if name == "hall":
        return name, {"loop": round(piece.length, 5), "layers": ["calm"]}, f"hall: {piece.length:.1f}s, {time.time() - began:.0f}s"
    return name, {"loop": round(piece.length, 5), "layers": list(made)}, f"{name}: {piece.length:.1f}s, all layers {loudness(sum(made.values())):.1f} LUFS, {time.time() - began:.0f}s"


def effects(name):
    from effects import SETS

    began, parts, at, cues = time.time(), [], 0.06, {}
    parts.append(np.zeros((2, int(0.06 * SR))))
    for cue, (make, lufs) in SETS[name].items():
        x = make()
        x = master(x, lufs, 0.94)
        x[:, -int(0.03 * SR) :] *= np.linspace(1, 0, int(0.03 * SR))
        cues[cue] = [round(at, 4), round(x.shape[1] / SR, 4)]
        parts += [x, np.zeros((2, int(0.12 * SR)))]
        at += x.shape[1] / SR + 0.12
    write(OUT / f"{name}-fx.mp3", np.concatenate(parts, axis=1), 112)
    return name, cues, f"{name} effects: {len(cues)} in {at:.0f}s, {time.time() - began:.0f}s"


def main():
    from effects import SETS

    only = sys.argv[1:]
    book = json.loads(CUES.read_text()) if CUES.exists() else {"lead": LEAD, "music": {}, "effects": {}}
    with ProcessPoolExecutor(4) as pool:
        jobs = [pool.submit(music, n) for n in PIECES if not only or n in only or "music" in only] + [pool.submit(effects, n) for n in SETS if not only or n in only or "effects" in only]
        kinds = {id(j): ("music" if j in jobs[: len([n for n in PIECES if not only or n in only or "music" in only])] else "effects") for j in jobs}
        for j in jobs:
            name, info, line = j.result()
            book[kinds[id(j)]][name] = info
            print(line, flush=True)
    CUES.parent.mkdir(parents=True, exist_ok=True)
    CUES.write_text(json.dumps(book, indent=1) + "\n", newline="\n")


if __name__ == "__main__":
    main()
