"""The music of the opening film: "The Blue Danube" by Johann Strauss II (1866),
in a new arrangement for a sampled orchestra and a small synthesizer.

    python art/score.py <MuseScore_General_Full.sf2> <out.mp3>

Needs numpy, fluidsynth and ffmpeg. The sound font is MuseScore General (MIT).
The waltz runs at 150 beats a minute, so a bar lasts 1.2 s and a city of the
film eight bars. The drums fall where the walls and roofs of the film land:
those moments are read from the models themselves (see `landings`, and `on the
beat` in src/opening/city.js). Every group of players is rendered dry, then
placed in one hall together. Last come the quiet sounds of the machine itself:
the gears, and the umbrella.
"""
import json
import random
import struct
import subprocess
import sys
import tempfile
import wave
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

FONT, OUT = sys.argv[1], sys.argv[2]
RATE, TICKS, BEAT = 44100, 480, 0.4
random.seed(11)
STEPS = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)


def pitch(name):
    return 12 * (int(name[-1]) + 1) + STEPS[name[0]] + name.count("#") - name[1:].count("b")


# players: bank, program, pan (-1 left to 1 right), how far back, loudness in dB
PLAYERS = {
    "violins": (20, 48, -0.5, 0.35, -23), "violins_long": (20, 49, -0.45, 0.38, -17), "seconds": (25, 49, -0.2, 0.42, -23),
    "violas_long": (30, 49, 0.15, 0.42, -22), "celli_long": (40, 49, 0.25, 0.38, -18), "basses": (50, 45, 0.3, 0.4, -16), "basses_long": (50, 49, 0.25, 0.45, -20),
    "tremolo": (20, 44, -0.4, 0.5, -24), "plucked": (0, 45, 0.05, 0.38, -19), "harp": (0, 46, -0.55, 0.4, -20),
    "horns": (17, 60, -0.35, 0.55, -19), "trombones": (17, 57, 0.3, 0.6, -21), "trumpets": (17, 56, 0.2, 0.6, -21), "tuba": (17, 58, 0.25, 0.6, -20),
    "flute": (17, 73, -0.1, 0.45, -20), "clarinet": (17, 71, 0.15, 0.42, -20), "bassoons": (17, 70, 0.1, 0.42, -18), "choir": (17, 52, 0, 0.75, -23),
    "timpani": (0, 47, 0.2, 0.6, -19), "taiko": (0, 116, -0.1, 0.55, -20), "drum": (8, 116, 0, 0.6, -17), "kit": (128, 48, 0.1, 0.5, -20), "bells": (0, 9, 0.35, 0.5, -26),
}
for i, (pan, back) in enumerate(((0.05, 0.2), (0.35, 0.28), (-0.12, 0.3))):  # three solo cellos, side by side
    PLAYERS[f"cello{i}"] = (17, 42, pan, back, -18 - i)
DETUNE = {"cello0": -4, "cello1": 5, "cello2": -8}  # cents
notes = {name: [] for name in PLAYERS}
swells = {name: [] for name in PLAYERS}


def play(who, name, at, long, loud=80, loose=0.012):
    """at and long in beats from the start of the piece."""
    key = name if isinstance(name, int) else pitch(name)
    notes[who].append((max(0, at * BEAT + random.gauss(0, loose) * (0 if at == 0 else 1)), long * BEAT, key, int(np.clip(loud + random.gauss(0, 3.5), 1, 126))))


def swell(who, *points):
    """(beat, 0..127) pairs: how loud a held sound is on the way."""
    swells[who] += points


def line(who, bar, text, loud=85, up=0, lap=1.03):
    """'E4:2 D4:1' : a tune, note by note. '-' rests. Each note grows and fades a little."""
    at = bar * 3
    for word in text.split():
        name, long = word.split(":")
        long = float(long)
        if name != "-":
            play(who, pitch(name) + up, at, long * lap, loud, 0.008)
            if PLAYERS[who][0] == 17:
                top = min(127, loud + 18)
                swell(who, (at, top * 0.78), (at + min(long * 0.45, 1.2), top), (at + long * 0.95, top * 0.8))
        at += long


def chords(who, bar, text, loud=70, bars=1, shape=(0.75, 1, 0.8)):
    """'E3+G3+B3 | ...' : one chord a bar."""
    for i, chord in enumerate(text.split("|")):
        at = (bar + i * bars) * 3
        for name in chord.split("+"):
            play(who, name.strip(), at, 3 * bars * 1.05, loud, 0.02)
        swell(who, *((at + 3 * bars * k / (len(shape) - 1), min(127, loud * 1.35 * v)) for k, v in enumerate(shape)))


def run(who, bar, roots, figure, loud=72, accents=(1.22, 0.8, 0.88, 1.05, 0.8, 0.9), short=0.42):
    """Six quavers a bar over a list of (root, third, fifth) chords."""
    for i, chord in enumerate(roots):
        for k, step in enumerate(figure[i % len(figure)]):
            if step is None:
                continue
            play(who, chord[step % 3] + 12 * (step // 3), (bar + i) * 3 + k * 0.5, short, loud * accents[k], 0.007)


def triad(root, kind="m"):
    r = pitch(root)
    return (r, r + (3 if kind == "m" else 4), r + 7)


def beats(who, bar, count, hits):
    for i in range(count):
        for at, key, loud in hits:
            play(who, key, (bar + i) * 3 + at, 1, loud, 0.006)


def roll(who, key, at, long, soft, loud):
    n = int(long * 5)
    for i in range(n):
        play(who, key, at + long * i / n, 0.4, soft + (loud - soft) * (i / n) ** 1.6, 0.01)


def crash(at, loud=95):  # cymbal, bass drum and kettledrum together
    play("kit", 49, at, 6, loud, 0.004)
    play("drum", 36, at, 4, min(120, loud + 12), 0.004)
    play("timpani", "D2", at, 3, loud, 0.004)


def rise_to(at, long=3, loud=88):
    roll("timpani", pitch("A2"), at - long, long, 26, loud)
    roll("kit", 57, at - long, long, 8, 60)


deep, sparks = [], []  # (seconds, seconds, frequency, loudness): a low sine wave; and the synthesizer's notes


def synth(key, at, long, loud=1.0, pan=0.0):
    sparks.append((at * BEAT, long * BEAT, key, loud, pan))


def boom(at, loud=1.0):
    deep.append((at * BEAT, 0, 0, loud * 0.75))
    play("drum", 36, at, 5, 62 + 50 * loud, 0.003)
    play("timpani", "D2", at, 4, 50 + 50 * loud, 0.003)


def landings(city, bar, bars=6, folder=Path(__file__).resolve().parent.parent / "public/models/opening"):
    """Light drum strokes where the parts of a city land, louder for more or bigger ones."""
    data = (folder / f"{city}.glb").read_bytes()
    nodes = json.loads(data[20:20 + struct.unpack("<I", data[12:16])[0]])["nodes"]
    slots, quavers = {}, bars * 6
    for node in nodes:
        how = node.get("extras", {})
        if how.get("move") not in ("drop", "turn", "screw") or node["name"].startswith(("dais", "floor", "window", "light", "lamp", "canopy", "rib")):
            continue
        when = how["at"] + how["over"] * (1 if how["move"] == "screw" else 0.72)
        slots.setdefault(round(when * quavers), []).append(how["move"])
    for slot, moves in slots.items():
        at, size = bar * 3 + slot * 0.5, min(1, len(moves) / 14)
        play("kit", 76 if slot % 2 else 77, at, 0.5, 50 + 24 * size, 0.003)  # wood on wood
        if "turn" in moves or size > 0.4:
            play("taiko", 38, at, 1.5, 54 + 40 * size, 0.003)
        if size > 0.3:
            play("kit", 38, at, 0.5, 34 + 40 * size, 0.003)


# ---------------------------------------------------------------- what Strauss wrote
# The first waltz theme: (beat, note, length), counted from its first full bar.
TUNE = """-1 D4 1, 0 D4 1, 1 F#4 1, 2 A4 1, 3 A4 2, 11 D4 1, 12 D4 1, 13 F#4 1, 14 A4 1, 15 A4 2, 23 C#4 1, 24 C#4 1, 25 E4 1, 26 B4 1,
27 B4 2, 35 C#4 1, 36 C#4 1, 37 E4 1, 38 B4 1, 39 B4 2, 47 D4 1, 48 D4 1, 49 F#4 1, 50 A4 1, 51 D5 2, 59 D4 1, 60 D4 1, 61 F#4 1, 62 A4 1,
63 D5 2, 71 E4 1, 72 E4 1, 73 G4 1, 74 B4 1, 75 B4 4, 79 G#4 1, 80 A4 1, 81 F#5 4, 85 D5 1, 86 F#4 1, 87 F#4 2, 89 E4 1, 90 B4 2, 92 A4 1,
93 D4 1.5, 94.5 D5 0.5, 95 D5 1, 96 D5 1"""
TUNE = [(float(b), pitch(n), float(d)) for b, n, d in (x.split() for x in TUNE.replace("\n", " ").split(","))]
# The answer of the high instruments, always on three and then on one.
ANSWER = [(5, "F#5+A5"), (8, "D5+F#5"), (17, "G5+A5"), (20, "C#5+G5"), (29, "G5+B5"), (32, "C#5+G5"), (41, "F#5+B5"), (44, "D5+F#5"),
          (53, "A5+D6"), (56, "F#5+A5"), (65, "B5+D6"), (68, "G5+B5")]
# Harmony, bar by bar: bass on one, chord on two and three.
D_, A7, G_, E_, A_, F_ = ("D2", "F#3+A3+D4"), ("A1", "G3+A3+C#4"), ("G1", "G3+B3+E4"), ("E2", "G3+B3+E4"), ("C#2", "G3+A3+E4"), ("F#2", "F#3+A3+D4")
WALTZ = [D_] * 5 + [A7, ("E2", "G3+A3+C#4")] * 4 + [D_, D_, D_, D_, F_, F_, D_, D_] + [G_, G_, G_, E_, A7, A_, D_, F_, ("G1", "G3+B3+D4"), A7, D_]
assert len(WALTZ) == 32


def waltz(bar, first, last, tune, answer=(), beat=("plucked",), loud=70, up=0, swing=0.0, drums=0, low=True, grow=1.0):
    """Bars first..last of the theme from the given bar on. tune: (player, octaves, loudness)."""
    home, lo, hi = (bar - first + 1) * 3, (first - 1) * 3 - 1, last * 3 - 1
    size = lambda b: grow + (1 - grow) * (b - lo) / (hi - lo)  # from soft to full
    for who, octave, force in tune:
        for b, key, long in TUNE:
            if lo <= b < hi:
                force_ = force * size(b) * (1.06 if b % 3 == 0 else 1)
                at, held = home + b, long * (1.02 if long > 1 else 0.96)
                play(who, key + up + 12 * octave, at, held, force_, 0.008)
                if PLAYERS[who][0] == 17:
                    top = min(127, force_ + 16)
                    swell(who, (at, top * 0.86), (at + min(long * 0.4, 1), top), (at + long * 0.96, top * 0.82))
    for b, pair in ANSWER:
        for k in (0, 1):
            if lo <= b + k < hi + 1:
                for i, name in enumerate(pair.split("+")):
                    for who, octave, force in answer:
                        key = pitch(name) + up + 12 * octave
                        if who == "synth":
                            synth(key, home + b + k, 0.8, force / 100 * size(b), 0.45 - 0.9 * k)
                        else:
                            play(who, key, home + b + k, 0.5, force * size(b), 0.006)
                            if PLAYERS[who][0] == 17:
                                swell(who, (home + b + k, force), (home + b + k + 0.45, force * 0.8))
    for i in range(first - 1, last):
        root, chord = WALTZ[i]
        at, force = (bar - first + 1 + i) * 3, loud * size(i * 3)
        if low:
            play("basses", pitch(root) + (up if up < 6 else up - 12), at, 1.2, force + 14, 0.006)
            key = pitch(root) + up
            deep.append((at * BEAT, 1.6 * BEAT, 440 * 2 ** (((key if key < 36 else key - 12) - 69) / 12), force / 105))
        for who in beat:
            for name in chord.split("+"):
                for k in (1, 2):  # the Viennese lilt: the second beat comes a little early
                    play(who, pitch(name) + up, at + k - (0.05 if k == 1 else 0), 0.45, force - (4 if k == 2 else 0), 0.006)
        if drums:
            play("kit", 38, at + 1, 0.3, 30 * drums, 0.004)
            play("kit", 38, at + 2, 0.3, 26 * drums, 0.004)
            play("drum", 36, at, 2, 62 * drums, 0.004)


def held(bar, first, last, who, loud, up=0, octave=0):
    """The harmony again, as long soft chords."""
    for i in range(first - 1, last):
        at = (bar - first + 1 + i) * 3
        for name in WALTZ[i][1].split("+"):
            play(who, pitch(name) + up + 12 * octave, at, 3.05, loud, 0.02)
        swell(who, (at, loud), (at + 1.5, loud * 1.2), (at + 2.9, loud))


def ripple(bar, first, last, loud=0.5, up=0):
    """The synthesizer: quavers that run up and down the chord like water."""
    for i in range(first - 1, last):
        keys = [pitch(n) + up + 12 for n in WALTZ[i][1].split("+")]
        for k, step in enumerate((0, 1, 2, 3, 2, 1)):
            synth(keys[step % 3] + 12 * (step // 3), (bar - first + 1 + i) * 3 + k * 0.5, 0.6, loud * (1 if k == 0 else 0.7), 0.5 * (-1) ** k)


# ---------------------------------------------------------------- the arrangement
# 0  The lamp: shimmering violins, and a horn that tries the tune out in A.
boom(0, 0.35)
chords("tremolo", 0, "E5+A5 | E5+A5 | E5+G5", 46, 2, (0.5, 0.9, 0.8))
chords("basses_long", 0, "A1 | A1", 54, 3, (0.4, 0.9, 0.7))
line("horns", 1, "A3:1 C#4:1 E4:1 E4:3 -:2 A3:1 A3:1 C#4:1 E4:1 F#4:3", 84)
for at, keys in ((9, "C#5+E5"), (10, "C#5+E5"), (18, "D5+F#5"), (19, "C#5+G5")):
    for n in keys.split("+"):
        play("flute", n, at, 0.5, 70)
        synth(pitch(n), at, 0.8, 0.5, 0.3)
swell("flute", (8, 84), (30, 84))
for k, n in enumerate(("A2", "E2", "A1")):  # three steps down, and in we go
    play("basses", n, 21 + k, 1, 82, 0.004)
    play("harp", pitch(n) + 12, 21 + k, 2, 74, 0.004)

# 1  Penn State: cellos and horn, as Strauss has it, with a harp.
waltz(8, 1, 8, [("cello0", -1, 96), ("cello1", -1, 92), ("cello2", -1, 90), ("celli_long", -1, 76), ("horns", -1, 62)],
      [("flute", 0, 66), ("synth", 0, 62)], ("plucked", "harp"), 62)
boom(24, 0.5)
landings("university", 8)

# 2  The Andes: clarinets and violins join.
waltz(16, 9, 16, [("cello0", -1, 98), ("cello1", -1, 94), ("celli_long", -1, 82), ("clarinet", 0, 80), ("violins_long", 0, 66)],
      [("flute", 0, 76), ("synth", 0, 70), ("violins", 0, 60)], ("plucked", "harp"), 70)
held(16, 9, 16, "violas_long", 48)
boom(48, 0.5)
landings("memanalyzer", 16)

# 3  The ocean: the tune climbs to the top D, the whole string section with it.
waltz(24, 17, 24, [("violins_long", 0, 90), ("celli_long", -1, 90), ("cello0", -1, 98), ("horns", -1, 84), ("clarinet", 0, 82)],
      [("flute", 0, 84), ("violins", 0, 78), ("synth", 0, 78), ("trumpets", -1, 58)], ("plucked", "seconds"), 80, drums=1.1)
held(24, 17, 24, "violas_long", 56)
ripple(24, 17, 24, 0.34)
boom(72, 0.7)
landings("distkv", 24)
rise_to(96, 3, 92)

# 4  The castle: everybody, to the end of the theme.
crash(96, 86)
boom(96, 0.9)
waltz(32, 25, 32, [("violins_long", 1, 98), ("violins", 0, 80), ("celli_long", -1, 96), ("cello0", -1, 96), ("horns", -1, 100), ("trumpets", 0, 70), ("flute", 1, 84)],
      (), ("plucked", "seconds"), 90, drums=1.5)
held(32, 25, 32, "trombones", 66, 0, -1)
held(32, 25, 32, "violas_long", 66)
ripple(32, 25, 32, 0.42)
landings("siegeseal", 32)

# 5  Babel: the tune again a fourth higher, for plucked strings, clarinet and synthesizer.
waltz(40, 1, 8, [("clarinet", 0, 92), ("plucked", 0, 84), ("bells", 1, 58)], [("synth", 0, 84), ("flute", 0, 70)], ("plucked",), 64, 5)
ripple(40, 1, 8, 0.3, 5)
for i in range(8):
    play("kit", 81, (40 + i) * 3, 1, 44)  # triangle
landings("babel", 40)

# 6  Mumbai: the same key, now sung by the strings.
waltz(48, 9, 16, [("violins_long", 0, 88), ("cello0", -1, 98), ("cello1", -1, 94), ("celli_long", -1, 84), ("flute", 1, 72)],
      [("synth", 0, 80), ("clarinet", 0, 76), ("violins", 0, 70)], ("plucked", "harp"), 76, 5, drums=0.9)
held(48, 9, 16, "violas_long", 54, 5)
ripple(48, 9, 16, 0.36, 5)
boom(144, 0.5)
landings("mumbai", 48)

# 7  The forge: a dancing bear. Bassoons and tuba take the tune, the anvil answers.
waltz(56, 1, 8, [("bassoons", -1, 100), ("tuba", -2, 92), ("trombones", -1, 74), ("celli_long", -2, 80)], [("synth", 0, 58), ("flute", 1, 66)], ("plucked",), 74, drums=1.3)
for b, _ in ANSWER[:4]:
    for k in (0, 1):
        play("kit", 80 + k, 56 * 3 + b + k, 0.5, 96, 0.003)
        play("bells", "D6", 56 * 3 + b + k, 0.5, 70, 0.003)
boom(168, 0.7)
landings("forgekey", 56)

# 8  Ensuretech: it starts small, and swells until the umbrella opens.
waltz(64, 9, 16, [("violins_long", 0, 96), ("cello0", -1, 104), ("celli_long", -1, 96), ("horns", -1, 96), ("clarinet", 0, 90)],
      [("flute", 0, 92), ("synth", 0, 90), ("violins", 0, 88)], ("plucked", "harp"), 90, drums=1.3, grow=0.5)
ripple(64, 9, 16, 0.4)
chords("choir", 68, "A4+C#5 | A4+D5 | A4+D5 | A4+D5", 62, 1, (0.6, 0.8, 1))
landings("ensuretech", 64, 9)
rise_to(216, 6, 116)
for k in range(12):  # a run up to it
    play("violins", [57, 59, 61, 62, 64, 66, 67, 69, 71, 73, 74, 76][k] + 12, 213 + k * 0.25, 0.3, 70 + k * 3, 0.004)
crash(216, 116)
boom(216, 1)
FULL = [("violins_long", 1, 106), ("violins", 0, 92), ("celli_long", 0, 98), ("cello0", -1, 98), ("horns", -1, 112), ("trumpets", 0, 92), ("trombones", -1, 80), ("choir", 0, 84), ("flute", 1, 92)]
waltz(72, 21, 24, FULL, [("violins", 0, 96), ("synth", 0, 100), ("flute", 0, 96), ("trumpets", -1, 84), ("bells", 1, 70)], ("plucked", "seconds"), 100, drums=2)
crash(222, 78)

# 9  The whole map, and the end of the theme.
waltz(76, 25, 32, FULL, (), ("plucked", "seconds"), 102, drums=2)
for bar, first, last in ((72, 21, 24), (76, 25, 31)):
    held(bar, first, last, "trombones", 76, 0, -1)
    held(bar, first, last, "violas_long", 72)
    ripple(bar, first, last, 0.5)
boom(228, 0.9)
crash(228, 104)
rise_to(249, 5, 118)
for at, loud in ((249, 104), (250.5, 84), (251, 98), (252, 118)):
    long = 6 if at == 252 else 0.6
    boom(at, loud / 118)
    for who, text in (("violins_long", "F#5+A5+D6"), ("seconds", "D5+F#5"), ("violas_long", "A3+D4+F#4"), ("celli_long", "D3+A3"), ("basses_long", "D1+D2"), ("horns", "D3+A3+D4"), ("trombones", "D3+F#3+A3"), ("trumpets", "D5"), ("tuba", "D2")):
        for n in text.split("+"):
            play(who, n, at, long, loud, 0.004)
        swell(who, (at, loud), (at + long * 0.4, loud * 0.85), (at + long, loud * (0.12 if long > 1 else 0.8)))
crash(252, 112)
for k in range(10):
    synth([62, 66, 69, 74, 78, 81, 86, 90, 93, 98][k], 252 + k * 0.25, 2.5, 0.6, (-1) ** k * 0.5)
    play("harp", [50, 54, 57, 62, 66, 69, 74, 78, 81, 86][k], 252 + k * 0.25, 4, 88, 0.004)


def sparkle():
    """The synthesizer: two saw waves a hair apart, whose brightness closes like a filter."""
    out = np.zeros((LENGTH, 2), np.float32)
    kept = {}
    for at, long, key, loud, pan in sparks:
        n = int(RATE * (long + 0.7))
        if (key, n) not in kept:
            t = np.arange(n) / RATE
            wave_ = np.zeros(n)
            for cents, side in ((-6, 1), (6, 1)):
                f = 440 * 2 ** ((key - 69 + cents / 100) / 12)
                for h in range(1, 13):
                    if f * h < 12000:
                        wave_ += np.sin(2 * np.pi * f * h * t + h * side * cents) / h * np.exp(-t * (2.2 + 1.9 * h))
            kept[key, n] = (wave_ * np.clip(t / 0.004, 0, 1) * np.clip((n / RATE - t) / 0.1, 0, 1)).astype(np.float32)
        i, sound = int(at * RATE), kept[key, n]
        n = min(n, LENGTH - i)
        for side, share in ((0, 1 - pan), (1, 1 + pan)):
            out[i:i + n, side] += sound[:n] * loud * share * 0.05
            j = i + int(RATE * BEAT * 0.75)  # an echo from the other side
            m = min(n, LENGTH - j)
            if m > 0:
                out[j:j + m, 1 - side] += sound[:m] * loud * share * 0.014
    return out


def underworld():
    """The sine waves under the basses, and the skin of the great drum."""
    out = np.zeros(LENGTH, np.float32)
    for at, long, f, loud in deep:
        n = int(RATE * (long + 0.5 if long else 2.4))
        t = np.arange(n) / RATE
        if long:
            shape = np.clip(t / 0.09, 0, 1) * np.clip((long + 0.45 - t) / 0.5, 0, 1) * (1 - 0.35 * np.clip(t / long, 0, 1))
            sound = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(4 * np.pi * f * t) + 0.12 * np.sin(6 * np.pi * f * t)) * shape * 0.16
        else:
            sound = np.sin(2 * np.pi * (36.7 * t + 45 / 18 * (1 - np.exp(-18 * t)))) * np.exp(-t * 2.6) * np.clip(t / 0.004, 0, 1) * 0.42
        i = int(at * RATE)
        n = min(n, LENGTH - i)
        out[i:i + n] += (sound[:n] * loud).astype(np.float32)
    return out


# ---------------------------------------------------------------- playing it
def number(n):
    out = [n & 127]
    while n := n >> 7:
        out.insert(0, n & 127 | 128)
    return bytes(out)


def midi(who):
    bank, program, *_ = PLAYERS[who]
    channel = 9 if bank == 128 else 0
    events = [(0, 0, bytes((0xB0 | channel, 0, bank if bank < 128 else 0))), (0, 1, bytes((0xC0 | channel, program))), (0, 2, bytes((0xB0 | channel, 91, 0))), (0, 2, bytes((0xB0 | channel, 93, 0)))]
    bend = 8192 + int(DETUNE.get(who, 0) / 200 * 8192)
    events.append((0, 2, bytes((0xE0 | channel, bend & 127, bend >> 7))))
    tick = lambda s: int(s / BEAT * TICKS)
    for at, long, key, loud in notes[who]:
        events += [(tick(at), 5, bytes((0x90 | channel, key, loud))), (max(tick(at) + 10, tick(at + long)), 4, bytes((0x80 | channel, key, 0)))]
    points = sorted({round(b, 3): v for b, v in swells[who]}.items())
    control = 2 if bank == 17 else 11
    for (a, x), (b, y) in zip(points, points[1:]):
        for k in range(max(1, int((b - a) * 10))):
            u = k / max(1, int((b - a) * 10))
            events.append((int((a + (b - a) * u) * TICKS), 3, bytes((0xB0 | channel, control, int(np.clip(x + (y - x) * (u * u * (3 - 2 * u)), 1, 127))))))
    events.sort(key=lambda e: e[:2])
    track, last = b"\0\xff\x51\x03" + int(BEAT * 1e6).to_bytes(3, "big"), 0
    for at, _, data in events:
        track += number(at - last) + data
        last = at
    track += number(TICKS * 12) + b"\xff\x2f\0"
    return b"MThd" + struct.pack(">IHHH", 6, 0, 1, TICKS) + b"MTrk" + struct.pack(">I", len(track)) + track


LENGTH = int(106 * RATE)


def render(who):
    with tempfile.TemporaryDirectory() as d:
        (Path(d) / "a.mid").write_bytes(midi(who))
        subprocess.run(["fluidsynth", "-ni", "-q", "-R", "0", "-C", "0", "-g", "0.35", "-r", str(RATE), "-o", "synth.midi-bank-select=gs", "-F", f"{d}/a.wav", FONT, f"{d}/a.mid"], check=True, capture_output=True)
        with wave.open(f"{d}/a.wav") as w:
            raw = np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, 2).astype(np.float32) / 32768
    out = np.zeros((LENGTH, 2), np.float32)
    out[: min(LENGTH, len(raw))] = raw[:LENGTH]
    return who, out


def filtered(x, low_cut=0, high_cut=0, shelf=0):
    n = len(x) * 2 if len(x) < RATE * 20 else len(x)
    f = np.fft.rfftfreq(n, 1 / RATE)
    curve = np.ones_like(f)
    if low_cut:
        curve *= 1 / np.sqrt(1 + (low_cut / np.maximum(f, 1)) ** 4)
    if high_cut:
        curve *= 1 / np.sqrt(1 + (f / high_cut) ** 4)
    if shelf:
        curve *= 1 + (10 ** (shelf / 20) - 1) / (1 + (3500 / np.maximum(f, 1)) ** 2)
    return np.fft.irfft(np.fft.rfft(x, n, axis=0) * curve[:, None], n, axis=0)[: len(x)].astype(np.float32)


def hall(seconds=2.6):
    """The echo of a large hall: a few early walls, then a tail that darkens as it dies."""
    rng, n = np.random.default_rng(5), int(RATE * 4)
    t = np.arange(n) / RATE
    tail = np.zeros((n, 2), np.float32)
    for lo, hi, life in ((60, 300, 1.15), (300, 1200, 1.0), (1200, 4000, 0.72), (4000, 9000, 0.42)):
        tail += filtered(rng.standard_normal((n, 2)).astype(np.float32), lo, hi) * np.exp(-6.9 * t / (seconds * life))[:, None]
    tail *= np.clip((t - 0.018) / 0.06, 0, 1)[:, None]
    tail /= np.sqrt((tail ** 2).sum(0))
    for k in range(14):
        at = int(RATE * (0.012 + 0.075 * rng.random()))
        tail[at, k % 2] += 0.16 * rng.choice((-1, 1)) * (1 - at / RATE * 6)
    return tail


def convolve(x, h):
    n = 1 << int(np.ceil(np.log2(len(x) + len(h))))
    return np.fft.irfft(np.fft.rfft(x, n, axis=0) * np.fft.rfft(h, n, axis=0), n, axis=0)[: len(x)].astype(np.float32)


def loudness(x, block):
    n = len(x) // block
    return (x[: n * block] ** 2).mean(1).reshape(n, block).mean(1)


GEARS, UMBRELLA = 0.75, 1.9  # how loud, against what the music does in the same range at that moment


def machinery(music):
    """The wheels under each city and the umbrella's cloth, timed like the pictures.

    A city turns 1.9 radians on a wheel of 76 teeth (`pose` in src/opening/main.js),
    and every tooth that passes makes a small click, so the clicks quicken and slow
    down with the wheel. The umbrella opens as `land` in src/opening/city.js does:
    faster and faster, then taut.
    """
    rng = np.random.default_rng(8)
    out = {"gears": np.zeros((LENGTH, 2), np.float32), "umbrella": np.zeros((LENGTH, 2), np.float32)}

    def put(kind, at, sound, loud, pan):
        i = int(at * RATE)
        n = min(len(sound), LENGTH - i)
        turn = (pan + 1) * np.pi / 4
        out[kind][i:i + n] += np.outer(sound[:n] * loud, (np.cos(turn), np.sin(turn)))

    def noise(seconds, lo, hi):
        x = filtered(rng.standard_normal((int(seconds * RATE), 1)).astype(np.float32), lo, hi)[:, 0]
        return x / np.sqrt((x ** 2).mean())

    def click(size):
        """Brass on brass: a tap, and a few short, uneven rings."""
        t = np.arange(int(RATE * 0.12)) / RATE
        ring = sum(a * np.sin(2 * np.pi * f * size * t + rng.random() * 6) * np.exp(-t * d) for f, a, d in ((1730, 1, 70), (2690, 0.7, 95), (4210, 0.45, 130), (610, 0.6, 60)))
        return (ring + noise(0.12, 1500, 6000) * np.exp(-t * 420) * 0.8) * np.clip(t / 0.0006, 0, 1)

    ease = lambda u: u * u * (3 - 2 * u)
    for i in range(8):
        start, long, pan = (3 * BEAT) * 8 * (i + 1), (3 * BEAT) * (9 if i == 7 else 6), -0.35 if i % 2 else 0.35  # the city stands opposite its caption
        u = np.linspace(0, 1, 4000)
        teeth = ease(u) * 1.9 / (2 * np.pi) * 76
        for tooth in range(1, int(teeth[-1]) + 1):
            at = np.interp(tooth, teeth, u)
            put("gears", start + at * long, click((0.94 if tooth % 2 else 1.0) * (1 + 0.02 * rng.standard_normal())), (0.55 + 0.45 * 4 * at * (1 - at)) * rng.uniform(0.8, 1.1), pan)
        t = np.arange(int(long * RATE)) / RATE / long
        put("gears", start, noise(long, 250, 900) * 4 * t * (1 - t), 0.1, pan)  # the axle

    opened, takes = 86.4, 0.26 * 0.72 * 9 * (3 * BEAT)  # its cloth goes taut on a downbeat
    long = takes + 0.9
    t = np.arange(int(long * RATE)) / RATE
    u = t / takes
    folds = np.interp(t, np.arange(0, long + 0.1, 0.045), rng.uniform(0.25, 1, len(np.arange(0, long + 0.1, 0.045))))
    swish = np.where(u < 1, np.clip(u, 0, 1) ** 1.6, np.exp(-(t - takes) * 7)) * folds
    put("umbrella", opened - takes, noise(long, 900, 5200)[: len(t)] * swish, 0.55, -0.35)
    for k in range(1, 9):  # the ribs
        put("umbrella", opened - takes + takes * np.sqrt(k / 9), click(0.7), 0.35, -0.35)
    t = np.arange(int(RATE * 0.45)) / RATE
    put("umbrella", opened, (noise(0.45, 90, 700) * np.exp(-t * 16) + 0.6 * noise(0.45, 700, 4000) * np.exp(-t * 28)) * np.clip(t / 0.004, 0, 1), 1.0, -0.35)

    # Always just under the music, whether that is a lone horn or the whole orchestra.
    block = RATE // 10
    near = np.sqrt(np.convolve(np.pad(loudness(filtered(music, 1200, 6000), block), 5, mode="edge"), np.ones(11) / 11, "valid"))
    follow = np.interp(np.arange(LENGTH), (np.arange(len(near)) + 0.5) * block, near)[:, None]
    dry = (out["gears"] * GEARS + out["umbrella"] * UMBRELLA) * follow * 1.41
    return dry + filtered(convolve(dry, hall()), 200, 6000) * 0.25


if __name__ == "__main__":
    direct, sent = np.zeros((LENGTH, 2), np.float32), np.zeros((LENGTH, 2), np.float32)
    with ThreadPoolExecutor(3) as pool:
        for who, stem in pool.map(render, [w for w in PLAYERS if notes[w]]):
            _, _, pan, back, level = PLAYERS[who]
            middle, side = stem.mean(1), (stem[:, 0] - stem[:, 1]) / 2 * 0.6
            turn = (pan + 1) * np.pi / 4
            # As loud as its busy moments ask for, whatever level it was recorded at.
            power = loudness(stem, RATE // 5)
            level -= 10 * np.log10(np.percentile(power[power > power.max() * 1e-3], 90))
            placed = np.stack([middle * np.cos(turn) * 1.41 + side, middle * np.sin(turn) * 1.41 - side], 1) * 10 ** (level / 20)
            print(f"{who:13} {len(notes[who]):5} notes, loudest {20 * np.log10(np.abs(placed).max() + 1e-9):6.1f} dB, average {20 * np.log10(np.sqrt((placed ** 2).mean()) + 1e-9):6.1f} dB")
            direct += placed * (1 - back * 0.55)
            sent += placed * back
    below = underworld()
    shine = sparkle()
    direct += shine
    sent += shine * 0.35
    wet = filtered(convolve(sent, hall()), 90, 7500)
    both = direct + wet * 0.8
    both -= 0.28 * (filtered(both, 180, 420))  # less mud, so that the cellos speak
    mix = filtered(both, 32, 0, 6) + below[:, None]
    # A slow leveller, then a limiter that looks ahead, so that nothing clips.
    block = RATE // 50
    power = np.sqrt(np.convolve(np.pad(loudness(mix, block), 12, mode="edge"), np.ones(25) / 25, "valid") + 1e-10)
    aim = np.median(power[power > power.max() * 0.1])
    gain = np.clip((aim / power), 0.4, 2.2) ** 0.12
    mix *= np.interp(np.arange(LENGTH), np.arange(len(gain)) * block, gain)[:, None]
    mix *= 10 ** (-13.5 / 20) / np.sqrt(np.mean(mix[RATE * 10:RATE * 100] ** 2))
    effects = machinery(mix)
    mix += effects
    peak = np.abs(mix).max(1)
    need = np.minimum(1, 0.84 / np.maximum(np.maximum.reduceat(peak, np.arange(0, LENGTH, 256)), 1e-6))
    need = np.array([need[max(0, i - 3): i + 4].min() for i in range(len(need))])
    need = np.convolve(np.pad(need, 3, mode="edge"), np.ones(7) / 7, "valid")
    mix *= np.interp(np.arange(LENGTH), np.arange(len(need)) * 256 + 128, need)[:, None]
    mix[-RATE * 3:] *= np.linspace(1, 0, RATE * 3)[:, None] ** 2
    print("peak", np.abs(mix).max(), "limited at most", 20 * np.log10(need.min()), "dB")
    data = (np.clip(mix, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "2", "-i", "-", "-c:a", "libmp3lame", "-b:a", "160k", "-metadata", "title=The Blue Danube (Johann Strauss II), arranged for the opening film", OUT], input=data, check=True)
