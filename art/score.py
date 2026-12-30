"""The score of the opening film: an original piece, played by a sampled orchestra.

    python art/score.py <MuseScore_General_Full.sf2> <out.mp3>

Needs numpy, fluidsynth and ffmpeg. The sound font is MuseScore General (MIT).
It is in D minor, 3/4 at 150 beats a minute, so a bar lasts 1.2 s and a city
of the film eight bars. One theme, made for cellos, comes back in every city.
The drums fall where the walls and roofs of the film land: those moments are
read from the models themselves (see `landings`, and `land on the beat` in
src/opening/city.js). Every group of players is rendered dry, then placed in
one hall together.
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
    "violins_long": (20, 49, -0.5, 0.4, -20), 
    "violas": (30, 48, 0.15, 0.4, -22), "violas_long": (30, 49, 0.2, 0.42, -23), "celli": (40, 48, 0.2, 0.35, -15.5), "celli_long": (40, 49, 0.2, 0.4, -17),
    "basses": (50, 48, 0.25, 0.4, -15.5), "basses_long": (50, 49, 0.2, 0.45, -15), "tremolo": (20, 44, -0.4, 0.5, -21), 
    "horns": (17, 60, -0.45, 0.6, -17), "trombones": (17, 57, 0.25, 0.6, -18.5), "trumpets": (17, 56, 0.2, 0.6, -22),
    "tuba": (17, 58, 0.2, 0.6, -19), "choir": (17, 52, 0, 0.75, -19), "horn_english": (17, 69, 0.12, 0.35, -16.5), 
    "timpani": (0, 47, 0.2, 0.6, -17.5), "taiko": (0, 116, -0.1, 0.55, -15), "drum": (8, 116, 0, 0.6, -14), "kit": (128, 48, 0.1, 0.55, -21), 
}
for i, (pan, back) in enumerate(((0.05, 0.2), (0.35, 0.28), (-0.12, 0.3), (0.55, 0.32))):  # four solo cellos, side by side
    PLAYERS[f"cello{i}"] = (17, 42, pan, back, -13.5 - i)
PLAYERS["bassoons"] = (17, 70, -0.1, 0.5, -24)
DETUNE = {"cello0": -4, "cello1": 5, "cello2": -8, "cello3": 9}  # cents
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
    play("timpani", "E2", at, 3, loud, 0.004)


def rise_to(at, long=3, loud=88):
    roll("timpani", pitch("B2"), at - long, long, 26, loud)
    roll("kit", 57, at - long, long, 8, 60)


def cellos(bar, text, loud=95, up=0, count=4):
    for i in range(count):
        line(f"cello{i}", bar, text, loud - 3 * i, up, 1.05)


deep = []  # (seconds, seconds, frequency, loudness): felt more than heard


def pedal(bar, roots, loud=1.0, bars=1):
    """Basses, and a sine wave an octave under them."""
    for i, name in enumerate(roots.split()):
        key = pitch(name)
        at = (bar + i * bars) * 3
        play("basses_long", key, at, 3 * bars * 1.04, 60 + 45 * loud, 0.01)
        swell("basses_long", (at, 70 + 40 * loud), (at + 3 * bars * 0.9, 60 + 35 * loud))
        low_key = key if key < 36 else key - 12
        deep.append((at * BEAT, 3 * bars * BEAT, 440 * 2 ** ((low_key - 69) / 12), loud))


def boom(at, loud=1.0):
    """The largest drum there is."""
    deep.append((at * BEAT, 0, 0, loud))
    play("drum", 36, at, 5, 70 + 50 * loud, 0.003)
    play("taiko", 36, at, 4, 60 + 55 * loud, 0.003)
    play("timpani", "D2", at, 4, 55 + 55 * loud, 0.003)


def landings(city, bar, bars=6, folder=Path(__file__).resolve().parent.parent / "public/models/opening"):
    """Drum strokes where the parts of a city land, louder for more or bigger ones."""
    data = (folder / f"{city}.glb").read_bytes()
    nodes = json.loads(data[20:20 + struct.unpack("<I", data[12:16])[0]])["nodes"]
    slots, quavers = {}, bars * 6
    for node in nodes:
        how = node.get("extras", {})
        if how.get("move") not in ("drop", "turn", "screw") or node["name"].startswith(("dais", "floor", "window", "light", "lamp")):
            continue
        when = how["at"] + how["over"] * (1 if how["move"] == "screw" else 0.72)
        if node["name"].startswith(("canopy", "rib")):
            continue  # the umbrella has the whole orchestra
        slots.setdefault(round(when * quavers), []).append(how["move"])
    for slot, moves in slots.items():
        at, size = bar * 3 + slot * 0.5, min(1, len(moves) / 14)
        play("taiko", 38 if slot % 2 else 36, at, 1.5, 62 + 42 * size, 0.003)
        if "turn" in moves or size > 0.4:
            play("drum", 36, at, 2, 58 + 40 * size, 0.003)
        play("kit", 76 if slot % 2 else 77, at, 0.5, 52, 0.003)  # wood on wood


# ---------------------------------------------------------------- the piece
Dm, Bb, C, Gm, F, A = triad("D3"), triad("Bb2", "M"), triad("C3", "M"), triad("G2"), triad("F3", "M"), triad("A2", "M")
THEME = "A3:2 Bb3:1 A3:1.5 F3:1.5 G3:2 A3:1 E3:3 F3:2 G3:1 F3:1.5 D3:1.5 E3:2 C#3:1 D3:3"
ROAD = [Dm, F, Gm, A, Bb, Bb, A, Dm]
ROOTS = "D2 F1 G1 A1 Bb1 Bb1 A1 D2"
HYMN = "D4:2 F4:1 E4:1.5 C4:1.5 D4:2 Bb3:1 C4:3 Bb3:2 C4:1 D4:1.5 G4:1.5 F4:2 E4:1 C#4:3"
SKY = [Bb, C, Gm, F, Gm, Gm, Dm, A]
SKY_ROOTS = "Bb1 C2 G1 F1 G1 G1 D2 A1"
UNDER = "D3:3 C3:3 Bb2:2 D3:1 C#3:3 D3:3 Bb2:2 D3:1 A2:3 A2:3"  # a second voice below the theme
OVER = "F4:3 F4:2 E4:1 D4:3 C#4:3 D4:3 D4:2 F4:1 E4:3 F4:3"
PADS = "D3+A3 | C3+F3 | Bb2+G3 | A2+E3 | Bb2+F3 | Bb2+D3 | A2+E3 | D3+A3"
CHOIR = "F3+A3 | F3+A3 | G3+Bb3 | E3+A3 | F3+Bb3 | F3+Bb3 | E3+A3 | F3+A3"
MARCH = [(0, 0, 2, 0, 0, 2), (0, 0, 2, 0, 3, 2)]
WEIGHT = (1.3, 0.72, 0.9, 1.1, 0.72, 0.95)


low = lambda chords_, by=12: [tuple(n - by for n in c) for c in chords_]


def march(bar, chords_, loud, violas=True, basses=True):
    """The engine: cellos and basses, low and even, leaning on the first of three."""
    run("celli", bar, low(chords_), MARCH, loud, WEIGHT, 0.4)
    if basses:
        run("basses", bar, low(chords_, 24), [(0, None, None, 0, None, None)], loud + 6, WEIGHT, 0.7)
    if violas:
        run("violas", bar, chords_, [(0, 2, 1, 2, 0, 2)], loud - 14, WEIGHT, 0.4)


# 0  The lamp: a drone, a single drum, and the first bars of the theme from far away.
boom(0, 0.7)
pedal(0, "D2 D2", 0.7, 4)
chords("celli_long", 0, "D2+A2 | D2+A2", 58, 4, (0.25, 0.9, 0.7))
line("cello0", 2, "A3:2 Bb3:1 A3:3 F3:2 G3:1 E3:3 D3:3", 84)
boom(12, 0.45)
chords("choir", 4, "D3+A3 | C#3+A3", 52, 2, (0.2, 0.8, 0.9))
rise_to(24, 3, 84)

# 1  Penn State: the engine starts, and four cellos take the theme.
boom(24, 0.8)
march(8, ROAD, 78, violas=False)
pedal(8, ROOTS, 0.6)
cellos(8, THEME, 96)
landings("university", 8)

# 2  The Andes: a second voice joins below, horns far off.
boom(48, 0.8)
march(16, ROAD, 84)
pedal(16, ROOTS, 0.7)
cellos(16, THEME, 102)
line("celli_long", 16, UNDER, 84)
chords("horns", 16, PADS, 58)
landings("memanalyzer", 16)

# 3  The ocean: violins an octave above the cellos, low brass underneath.
rise_to(72, 3, 92)
boom(72, 0.95)
crash(72, 78)
march(24, ROAD, 90)
pedal(24, ROOTS, 0.85)
cellos(24, THEME, 106)
line("violins_long", 24, THEME, 86, 12)
line("violas_long", 24, UNDER, 78, 12)
chords("trombones", 24, PADS, 68, 1, (0.9, 0.8, 0.65))
chords("tuba", 24, " | ".join(ROOTS.split()), 78, 1, (1, 0.8, 0.6))
landings("distkv", 24)

# 4  The castle: brass and choir. The first summit.
rise_to(96, 3, 108)
boom(96, 1)
crash(96, 98)
march(32, ROAD, 98)
pedal(32, ROOTS, 1)
for who, up, loud in (("horns", 0, 108), ("trombones", 0, 88), ("celli_long", 0, 96)):
    line(who, 32, THEME, loud, up)
cellos(32, THEME, 108)
line("violins_long", 32, OVER, 84, 12)
chords("choir", 32, CHOIR, 84, 1, (1, 0.9, 0.85))
chords("tuba", 32, " | ".join(ROOTS.split()), 90, 1, (1, 0.85, 0.7))
for bar in range(32, 40):
    boom(bar * 3, 0.75 if bar % 2 else 0.9)
landings("siegeseal", 32)

# 5  Babel: everything falls away. A reed asks, one cello answers, over a drum.
boom(120, 0.9)
pedal(40, ROOTS, 0.55)
run("celli", 40, low(ROAD), [(0, None, None, 2, None, 0)], 66, WEIGHT, 0.6)
line("horn_english", 40, "A3:2 Bb3:0.5 A3:0.5 A3:1.5 G3:0.5 F3:1 G3:2 A3:0.5 G3:0.5 E3:3", 94)
line("cello0", 44, "F3:2 G3:1 F3:1.5 D3:1.5 E3:2 C#3:1 D3:3", 98)
chords("violas_long", 40, PADS, 50)
beats("taiko", 40, 8, ((0, 36, 66), (1.5, 40, 46), (2, 38, 52)))
landings("babel", 40)

# 6  Mumbai: the clouds part. The only long line that looks up.
rise_to(144, 3, 88)
boom(144, 0.85)
march(48, SKY, 84)
pedal(48, SKY_ROOTS, 0.8)
cellos(48, HYMN, 104)
line("violins_long", 48, HYMN, 90, 12)
chords("horns", 48, "F3+Bb3 | E3+G3 | D3+G3 | F3+A3 | D3+G3 | D3+Bb3 | D3+A3 | E3+A3", 70)
chords("choir", 48, "D4+F4 | C4+E4 | Bb3+D4 | A3+C4 | Bb3+D4 | Bb3+D4 | A3+D4 | A3+C#4", 60)
landings("mumbai", 48)

# 7  The forge: the theme at the very bottom, hammered out.
rise_to(168, 3, 100)
boom(168, 1)
crash(168, 90)
run("celli", 56, low(ROAD), [(0, 0, 0, 0, 0, 0)], 96, WEIGHT, 0.34)
run("basses", 56, low(ROAD, 24), [(0, 0, 0, 0, 0, 0)], 92, WEIGHT, 0.34)
pedal(56, ROOTS, 0.95)
line("trombones", 56, THEME, 100, -12)
line("tuba", 56, THEME, 88, -12)
line("bassoons", 56, THEME, 90, -12)
cellos(56, THEME, 98, -12, 2)
chords("choir", 56, "D3+A3 | C3+A3 | Bb2+G3 | C#3+A3 | D3+Bb3 | D3+Bb3 | C#3+A3 | D3+A3", 76, 1, (0.7, 0.9, 1))
for i in range(8):
    boom((56 + i) * 3, 0.8)
    for at, loud in ((0, 96), (2, 70)):
        play("kit", 80 + (at == 0), (56 + i) * 3 + at, 0.5, loud, 0.003)  # the anvil
landings("forgekey", 56)

# 8  Ensuretech: one cello alone, then the climb, then the umbrella.
boom(192, 0.7)
pedal(64, "D2", 0.5, 2)
line("cello0", 64, "A3:2 Bb3:1 A3:3", 92)
CLIMB = [Dm, Bb, Gm, Dm, Gm, A]
run("celli", 66, low(CLIMB), MARCH, 84, WEIGHT, 0.4)
run("violas", 66, CLIMB, [(0, 2, 1, 2, 0, 2)], 76, WEIGHT, 0.4)
pedal(66, "D2 Bb1 G1 D2 G1 A1", 0.8)
cellos(66, "D3:2 E3:1 F3:2 G3:1 G3:2 A3:1 A3:1.5 F3:1.5 Bb3:2 D4:1 C#4:3", 102)
chords("horns", 68, "D3+G3 | F3+A3 | G3+Bb3 | A3+C#4", 84, 1, (0.6, 0.8, 1))
chords("trombones", 69, "D3+A3 | D3+G3 | C#3+E3", 84, 1, (0.6, 0.8, 1))
chords("tremolo", 68, "G4+Bb4 | A4+D5 | Bb4+D5 | A4+C#5", 74, 1, (0.5, 0.75, 1))
chords("choir", 68, "G3+Bb3 | A3+D4 | Bb3+D4 | A3+C#4", 78, 1, (0.5, 0.75, 1))
landings("ensuretech", 64, 9)
rise_to(216, 5, 118)


def everyone(bar, theme, chords_, roots, pads, choir, over, loud):
    march(bar, chords_, loud)
    pedal(bar, roots, 1)
    cellos(bar, theme, loud + 12)
    for who, up, more in (("horns", 0, 12), ("celli_long", 0, 2), ("violins_long", 12, 0), ("trombones", 0, -8)):
        line(who, bar, theme, loud + more, up)
    chords("choir", bar, choir, loud, 1, (1, 0.9, 0.9))
    chords("tuba", bar, " | ".join(roots.split()), loud - 4, 1, (1, 0.85, 0.7))
    line("violas_long", bar, over, loud - 8)
    line("trumpets", bar, over, loud - 16)
    for i in range(len(chords_)):
        boom((bar + i) * 3, 0.95)
        for at, key, hit in ((1, 38, 72), (1.5, 38, 78), (2, 36, 92), (2.5, 38, 80)):
            play("taiko", key, (bar + i) * 3 + at, 1, hit, 0.005)


boom(216, 1)
crash(216, 116)
everyone(72, "A3:2 Bb3:1 A3:1.5 F3:1.5 G3:2 A3:1 E3:3", ROAD[:4], "D2 F1 G1 A1", PADS, " | ".join(CHOIR.split(" | ")[:4]), "F4:3 F4:2 E4:1 D4:3 C#4:3", 98)
rise_to(228, 3, 112)

# 9  The whole map: the theme once more, straight home, to a bare low fifth.
crash(228, 112)
everyone(76, "A3:2 Bb3:1 A3:1.5 F3:1.5 G3:2 A3:1 F3:1.5 D3:1.5 G3:2 Bb3:1 E3:2 C#3:1", [Dm, F, Gm, Bb, Gm, A], "D2 F1 G1 Bb1 G1 A1", PADS, "F3+A3 | F3+A3 | G3+Bb3 | F3+Bb3 | G3+Bb3 | E3+A3", "F4:3 F4:2 E4:1 D4:3 D4:3 D4:3 C#4:3", 102)
rise_to(246, 4, 118)
boom(246, 1)
crash(246, 112)
pedal(82, "D2", 1, 3)
for who, text, loud in (("violins_long", "D4+A4+D5", 88), ("violas_long", "D3+A3+D4", 88), ("celli_long", "D2+A2+D3", 98), ("horns", "D3+A3", 98), ("trombones", "D2+A2+D3", 94), ("tuba", "D1+D2", 92), ("choir", "D3+A3+D4", 94), ("bassoons", "D2+A2", 90)):
    chords(who, 82, text, loud, 3, (1, 0.8, 0.45, 0.1))
boom(252, 0.55)
line("cello0", 84, "A3:1 Bb3:1 A3:1 D3:4", 84)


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


def hall(seconds=3.3):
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
    wet = filtered(convolve(sent, hall()), 90, 7500)
    below = underworld()
    both = direct + wet * 0.95
    both -= 0.28 * (filtered(both, 180, 420))  # less mud, so that the cellos speak
    mix = filtered(both, 32, 0, 6) + below[:, None]
    # A slow leveller, then a limiter that looks ahead, so that nothing clips.
    block = RATE // 50
    power = np.sqrt(np.convolve(np.pad(loudness(mix, block), 12, mode="edge"), np.ones(25) / 25, "valid") + 1e-10)
    aim = np.median(power[power > power.max() * 0.1])
    gain = np.clip((aim / power), 0.4, 2.2) ** 0.12
    mix *= np.interp(np.arange(LENGTH), np.arange(len(gain)) * block, gain)[:, None]
    mix *= 10 ** (-13.5 / 20) / np.sqrt(np.mean(mix[RATE * 10:RATE * 100] ** 2))
    peak = np.abs(mix).max(1)
    need = np.minimum(1, 0.84 / np.maximum(np.maximum.reduceat(peak, np.arange(0, LENGTH, 256)), 1e-6))
    need = np.array([need[max(0, i - 3): i + 4].min() for i in range(len(need))])
    need = np.convolve(np.pad(need, 3, mode="edge"), np.ones(7) / 7, "valid")
    mix *= np.interp(np.arange(LENGTH), np.arange(len(need)) * 256 + 128, need)[:, None]
    mix[-RATE * 3:] *= np.linspace(1, 0, RATE * 3)[:, None] ** 2
    print("peak", np.abs(mix).max(), "limited at most", 20 * np.log10(need.min()), "dB")
    data = (np.clip(mix, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "2", "-i", "-", "-c:a", "libmp3lame", "-b:a", "160k", "-metadata", "title=Opening titles", OUT], input=data, check=True)
