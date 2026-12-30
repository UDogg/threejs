"""The score of the opening film: an original piece, played by a sampled orchestra.

    python art/score.py <MuseScore_General_Full.sf2> <out.mp3>

Needs numpy, fluidsynth and ffmpeg. The sound font is MuseScore General (MIT).
It is in E minor, 3/4 at 150 beats a minute, so a bar lasts 1.2 s and a city
of the film eight bars. Every group of players is rendered dry, then placed
in one hall together.
"""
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
    "violins": (20, 48, -0.55, 0.35, -23), "violins_long": (20, 49, -0.5, 0.4, -16.5), "seconds": (25, 49, -0.2, 0.42, -24),
    "violas": (30, 48, 0.15, 0.4, -21.5), "violas_long": (30, 49, 0.2, 0.42, -23), "celli": (40, 48, 0.45, 0.35, -18), "celli_long": (40, 49, 0.45, 0.4, -19.5),
    "basses": (50, 48, 0.65, 0.4, -19), "basses_long": (50, 49, 0.6, 0.45, -18.5), "tremolo": (20, 44, -0.4, 0.5, -21), "plucked": (0, 45, 0.1, 0.4, -20),
    "cello": (17, 42, 0.12, 0.22, -14.5), "violin": (17, 40, -0.2, 0.25, -20), "horns": (17, 60, -0.45, 0.6, -16.5), "trombones": (17, 57, 0.4, 0.6, -19), "trumpets": (17, 56, 0.2, 0.6, -22),
    "tuba": (17, 58, 0.45, 0.6, -21), "choir": (17, 52, 0, 0.75, -19.5), "flute": (17, 73, -0.1, 0.45, -19), "horn_english": (17, 69, 0.12, 0.35, -15), "clarinet": (17, 71, 0.1, 0.45, -24),
    "harp": (0, 46, -0.6, 0.4, -20), "timpani": (0, 47, 0.2, 0.6, -17), "taiko": (0, 116, -0.1, 0.55, -15.5), "drum": (8, 116, 0, 0.6, -15.5), "bells": (0, 14, 0.5, 0.65, -25), "kit": (128, 48, 0.1, 0.55, -20), "sitar": (0, 104, 0.3, 0.3, -21),
}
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


Em, C, G, Am, D, B, Bm, F = triad("E3"), triad("C3", "M"), triad("G3", "M"), triad("A2"), triad("D3", "M"), triad("B2", "M"), triad("B2"), triad("F3", "M")
ROAD = [Em, Em, C, G, Am, Em, D, B]
FIELDS = [C, D, Bm, Em, C, D, Em, B]
GALLOP = [(0, 2, 3, 2, 1, 2), (0, 2, 3, 4, 3, 2)]
low = lambda chords_, by=12: [tuple(n - by for n in c) for c in chords_]
high = lambda chords_, by=12: [tuple(n + by for n in c) for c in chords_]

ROAD_TUNE = "B3:2 E4:1 G4:1.5 F#4:0.5 E4:1 E4:1.5 D4:0.5 C4:1 D4:2 B3:1 C4:1 E4:1 A4:1 G4:2 E4:1 F#4:1.5 G4:0.5 A4:1 F#4:3"
FIELDS_TUNE = "E4:1 G4:2 F#4:1.5 E4:0.5 D4:1 D4:1 F#4:1 B4:1 G4:2 F#4:0.5 E4:0.5 E4:1 C4:1 G4:1 A4:2 G4:0.5 F#4:0.5 G4:1 F#4:1 E4:1 D#4:3"
ROAD_LONG = "E3+B3 | E3+B3 | C3+G3 | G3+D4 | A3+E4 | E3+B3 | D3+A3 | B3+F#4"
ROAD_HIGH = "G4+B4 | G4+B4 | G4+C5 | G4+B4 | A4+C5 | G4+B4 | F#4+A4 | F#4+B4"
FIELDS_LONG = "C3+G3 | D3+A3 | B2+F#3 | E3+B3 | C3+G3 | D3+A3 | E3+B3 | B2+F#3"
FIELDS_HIGH = "E4+G4 | F#4+A4 | D4+F#4 | G4+B4 | E4+G4 | F#4+A4 | G4+B4 | D#4+F#4"
ROAD_BASS = "E2 | E2 | C2 | G1 | A1 | E2 | D2 | B1"
FIELDS_BASS = "C2 | D2 | B1 | E2 | C2 | D2 | E2 | B1"

# 0  The lamp over the table: a drone, a harp, one voice.
chords("basses_long", 0, "E1+E2 | E1+E2", 66, 4, (0.3, 0.9, 0.8))
chords("celli_long", 0, "E2+B2 | C2+G2", 58, 4, (0.2, 0.8, 0.9))
chords("choir", 2, "E4+B4 | C4+G4 | B3+F#4", 50, 2, (0.2, 0.8, 0.7))
for bar, c in ((1, Em), (3, Em), (5, C), (7, B)):
    for k, s in enumerate((0, 2, 3, 4, 5, 6)):
        play("harp", c[s % 3] + 12 * (s // 3), bar * 3 + k * 0.5, 3, 62 + k * 3)
line("cello", 2, "B2:3 E3:3 G3:2 F#3:1 E3:3 D#3:2 -:1", 72)
rise_to(24, 3)
crash(24, 78)

# 1  Penn State: the road sets off under a single cello.
run("celli", 8, low(ROAD), GALLOP, 74)
run("basses", 8, low(ROAD, 24), [(0, None, None, 0, None, None)], 70)
line("cello", 8, ROAD_TUNE, 98)
chords("violas_long", 10, "G3+C4 | G3+B3 | A3+C4 | G3+B3 | F#3+A3 | F#3+B3", 48)
beats("taiko", 12, 4, ((0, 38, 62), (2, 40, 44), (2.5, 40, 40)))
rise_to(48, 2, 74)

# 2  The Andes: a flute above it, the violins begin to run.
crash(48, 72)
run("celli", 16, low(ROAD), GALLOP, 78)
run("violas", 16, ROAD, [(3, 2, 1, 2, 3, 2)], 62)
run("basses", 16, low(ROAD, 24), [(0, None, None, 0, None, 2)], 78)
line("flute", 16, ROAD_TUNE, 86, 12)
line("violin", 16, ROAD_TUNE, 78, 12)
line("cello", 16, "E3:3 B3:2 G3:1 G3:3 B3:2 G3:1 A3:3 B3:3 A3:2 F#3:1 D#3:3", 80)
beats("taiko", 16, 8, ((0, 36, 78), (1, 40, 40), (2, 38, 58), (2.5, 40, 48)))
rise_to(72, 3)

# 3  Five towers in the ocean: the wide tune, strings and horns.
crash(72, 92)
run("celli", 24, low(FIELDS), GALLOP, 82)
run("violas", 24, FIELDS, [(3, 2, 1, 2, 3, 2), (3, 4, 3, 2, 1, 2)], 68)
chords("basses_long", 24, FIELDS_BASS, 84)
chords("seconds", 24, FIELDS_HIGH, 60)
for who, up, loud in (("violins_long", 12, 88), ("celli_long", 0, 80), ("horns", 0, 78)):
    line(who, 24, FIELDS_TUNE, loud, up)
beats("taiko", 24, 8, ((0, 36, 86), (1.5, 40, 50), (2, 38, 66), (2.5, 40, 52)))
rise_to(96, 3, 96)

# 4  The castle: brass, drums and the road again.
crash(96, 104)
run("celli", 32, low(ROAD), [(0, 0, 0, 2, 0, 0)], 92, short=0.36)
run("violas", 32, ROAD, [(0, 0, 0, 2, 0, 0)], 78, short=0.36)
run("violins", 32, high(ROAD), [(3, 2, 1, 2, 3, 2)], 62)
chords("tuba", 32, ROAD_BASS, 82, 1, (1, 0.85, 0.7))
chords("basses_long", 32, ROAD_BASS, 88)
line("horns", 32, ROAD_TUNE, 104)
line("trombones", 32, ROAD_TUNE, 84, -12)
chords("trumpets", 36, "A4+C5 | G4+B4 | F#4+A4 | F#4+B4", 66, 1, (0.6, 0.8, 1))
beats("drum", 32, 8, ((0, 36, 96), (2, 36, 66)))
beats("taiko", 32, 8, ((0, 36, 98), (0.5, 40, 54), (1, 38, 74), (1.5, 40, 56), (2, 38, 84), (2.5, 38, 66)))
beats("timpani", 32, 8, ((0, 40, 84), (2.5, 35, 62)))

# 5  The tower of languages: an older scale, a reed and hand drums.
crash(120, 74)
E7, Fm = triad("E3", "M"), F
SOUK = [E7, E7, Fm, E7, Fm, Am, Fm, E7]
run("plucked", 40, SOUK, [(0, None, 2, 0, 3, 2)], 80)
chords("basses_long", 40, "E1+E2 | E1+E2 | F1+F2 | E1+E2 | F1+F2 | A1+A2 | F1+F2 | E1+E2", 64)
chords("violas_long", 40, "E3+B3 | E3+B3 | F3+C4 | E3+B3 | F3+C4 | E3+A3 | F3+C4 | E3+B3", 48)
line("horn_english", 40, "B3:1.5 C4:0.5 B3:0.5 A3:0.5 G#3:2 A3:0.5 B3:0.5 C4:1 D4:0.5 C4:0.5 B3:0.5 A3:0.5 B3:3 C4:1 F4:1 E4:0.5 D4:0.5 E4:1.5 D4:0.5 C4:0.5 B3:0.5 A3:1 C4:0.5 B3:0.5 A3:0.5 F3:0.5 G#3:3", 98)
line("clarinet", 44, "F3:3 A3:3 F3:3 E3:3", 62)
beats("kit", 40, 8, ((0, 64, 78), (0.5, 63, 44), (1, 63, 62), (1.5, 64, 60), (2, 63, 72), (2.5, 63, 48), (0, 54, 40), (1.5, 54, 34), (2.5, 54, 36)))
rise_to(144, 2, 78)

# 6  Mumbai: the wide tune over a drone, with a sitar answering.
crash(144, 86)
run("celli", 48, low(FIELDS), GALLOP, 80)
run("plucked", 48, FIELDS, [(3, 2, 1, 2, 3, 4)], 66)
run("sitar", 48, FIELDS, [(3, None, 5, 4, 3, 2), (3, 4, 5, None, 4, 3)], 74, short=0.8)
chords("basses_long", 48, FIELDS_BASS, 82)
chords("violas_long", 48, FIELDS_LONG, 60)
line("violins_long", 48, FIELDS_TUNE, 86, 12)
line("flute", 48, FIELDS_TUNE, 78, 12)
line("violin", 48, FIELDS_TUNE, 74, 12)
beats("kit", 48, 8, ((0, 64, 74), (1, 63, 58), (1.5, 63, 46), (2, 64, 60), (2.5, 63, 54)))
beats("taiko", 48, 8, ((0, 36, 78), (2, 38, 54)))
rise_to(168, 3, 92)

# 7  The forge: everything sinks, and a hammer keeps time.
crash(168, 100)
FIRE = [Em, F, Em, F, C, Am, F, B]
run("celli", 56, low(FIRE), [(0, 0, 2, 0, 0, 2)], 90, short=0.34)
run("basses", 56, low(FIRE, 24), [(0, 0, None, 0, 0, None)], 88, short=0.34)
chords("trombones", 56, "E2+B2 | F2+C3 | E2+B2 | F2+C3 | C2+G2 | A2+E3 | F2+C3 | B2+F#3", 82, 1, (1, 0.7, 0.55))
chords("tuba", 56, "E1 | F1 | E1 | F1 | C2 | A1 | F1 | B1", 82, 1, (1, 0.8, 0.6))
chords("choir", 56, "E3+B3 | F3+C4 | G3+E4 | A3+F4 | G3+E4 | A3+E4 | A3+F4 | B3+F#4", 74, 1, (0.6, 0.9, 1))
line("horns", 56, "E3:2 G3:1 F3:3 G3:2 B3:1 A3:3 C4:2 B3:1 A3:3 C4:1.5 B3:0.5 A3:1 B3:3", 94)
for i in range(8):  # the anvil
    for at, loud in ((0, 96), (2, 66)):
        play("bells", "E5", (56 + i) * 3 + at, 0.5, loud * 0.5)
        play("kit", 80 + (at == 0), (56 + i) * 3 + at, 0.5, loud, 0.004)
beats("taiko", 56, 8, ((0, 36, 96), (0.5, 38, 58), (1.5, 38, 76), (2, 36, 70)))
beats("drum", 56, 8, ((0, 36, 92),))

# 8  EnsureTech: from almost nothing, up and up, until the umbrella opens.
crash(192, 60)
line("cello", 64, "B3:2 E4:1 G4:1.5 F#4:0.5 E4:1 G4:2 A4:1 B4:3", 90)
chords("choir", 64, "E3+B3 | E3+B3 | C4+G4 | D4+G4", 48, 1, (0.6, 0.8, 0.8))
for i, c in enumerate((Em, Em, C, G)):
    for k, s in enumerate((0, 2, 3, 4, 5, 4)):
        play("harp", c[s % 3] + 12 * (s // 3), (64 + i) * 3 + k * 0.5, 2, 66)
chords("basses_long", 64, "E1+E2 | E1+E2 | C2 | G1", 60)
CLIMB = [Am, triad("B2"), C, triad("B2", "M")]
run("celli", 68, low(CLIMB), GALLOP, 84)
run("violas", 68, CLIMB, [(3, 2, 1, 2, 3, 2)], 78)
run("violins", 68, high(CLIMB), [(0, 1, 2, 3, 4, 5)], 74)
chords("tremolo", 68, "A4+C5 | B4+D5 | C5+E5 | B4+D#5", 72, 1, (0.6, 0.8, 1))
chords("basses_long", 68, "A1 | B1 | C2 | B1", 88)
line("horns", 68, "A3:2 C4:1 B3:2 D4:1 C4:2 E4:1 D#4:3", 98)
chords("trombones", 70, "C3+G3 | B2+F#3", 82, 1, (0.6, 0.8, 1))
beats("taiko", 68, 4, ((0, 36, 84), (1, 38, 62), (1.5, 38, 66), (2, 38, 74), (2.5, 38, 80)))
rise_to(216, 5, 112)
crash(216, 118)
# In the major now.
EM, A_, Bj, Cs, FsM = triad("E3", "M"), triad("A2", "M"), triad("B2", "M"), triad("C#3"), triad("F#3")
OPEN = [EM, A_, Bj, Cs]
run("celli", 72, low(OPEN), GALLOP, 90)
run("violas", 72, OPEN, [(3, 2, 1, 2, 3, 2)], 80)
run("violins", 72, high(OPEN), [(3, 2, 1, 2, 3, 4)], 72)
for who, up, loud in (("violins_long", 12, 100), ("horns", 0, 108), ("choir", 0, 88), ("trumpets", 0, 84), ("violin", 12, 80)):
    line(who, 72, "G#4:1 B4:2 C#5:1.5 B4:0.5 A4:1 F#4:1 B4:2 G#4:3", loud, up)
chords("trombones", 72, "E3+B3 | E3+A3 | F#3+B3 | E3+C#4", 88)
chords("basses_long", 72, "E1+E2 | A1 | B1 | C#2", 96)
chords("tuba", 72, "E2 | A1 | B1 | C#2", 88)
beats("taiko", 72, 4, ((0, 36, 100), (1, 38, 60), (1.5, 38, 62), (2, 38, 84), (2.5, 38, 64)))
beats("timpani", 72, 4, ((0, 40, 90), (2, 35, 74)))
play("kit", 49, 222, 6, 84)
rise_to(228, 3, 104)

# 9  The whole map: everybody, the road in full, and home in the major.
crash(228, 116)
HOME = [Em, C, G, D, Am, B]
run("celli", 76, low(HOME), GALLOP, 92)
run("violas", 76, HOME, [(3, 2, 1, 2, 3, 2)], 84)
run("violins", 76, high(HOME), [(3, 2, 1, 2, 3, 4)], 74)
HOME_TUNE = "B3:2 E4:1 G4:1.5 F#4:0.5 E4:1 D4:1 G4:1 B4:1 A4:2 F#4:1 C5:1.5 B4:0.5 A4:1 B4:3"
for who, up, loud in (("violins_long", 12, 104), ("horns", 0, 112), ("choir", 0, 96), ("trombones", -12, 92), ("celli_long", 0, 90), ("trumpets", 0, 78)):
    line(who, 76, HOME_TUNE, loud, up)
chords("basses_long", 76, "E1+E2 | C2 | G1 | D2 | A1 | B1", 98)
chords("tuba", 76, "E2 | C2 | G1 | D2 | A1 | B1", 92)
beats("taiko", 76, 6, ((0, 36, 104), (0.5, 40, 56), (1, 38, 74), (1.5, 40, 58), (2, 38, 90), (2.5, 38, 70)))
beats("drum", 76, 6, ((0, 36, 98),))
rise_to(246, 4, 116)
crash(246, 118)
for who, text, loud in (("violins_long", "E5+G#5+B5", 96), ("seconds", "B4+E5", 88), ("violas_long", "G#3+B3+E4", 88), ("celli_long", "E3+B3", 90), ("basses_long", "E1+E2", 98), ("horns", "E3+B3+E4", 100), ("trombones", "E3+B3", 90), ("tuba", "E2", 90), ("choir", "E4+G#4+B4", 98)):
    chords(who, 82, text, loud, 3, (1, 0.85, 0.5, 0.12))
play("bells", "E4", 246, 9, 92)
for k, s in enumerate((0, 2, 3, 4, 5, 6, 7, 8, 9)):
    play("harp", EM[s % 3] + 12 * (s // 3), 247 + k * 0.33, 6, 78 - k * 2)
line("cello", 83, "B3:2 E4:4", 88)

# Each city is finished on the seventh bar of its phrase: a stroke for that.
for i, root in enumerate(("D2", "D2", "E2", "D2", "F2", "E2", "F2")):
    at = (8 * (i + 1) + 6) * 3
    play("timpani", root, at, 3, 92, 0.004)
    play("drum", 36, at, 3, 88, 0.004)
    play("kit", 49, at, 5, 58, 0.004)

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


def hall(seconds=2.7):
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
    wet = filtered(convolve(sent, hall()), 120, 9000)
    mix = filtered(direct + wet * 0.85, 28, 0, 3)
    # A slow leveller, then a limiter that looks ahead, so that nothing clips.
    block = RATE // 50
    power = np.sqrt(np.convolve(np.pad(loudness(mix, block), 12, mode="edge"), np.ones(25) / 25, "valid") + 1e-10)
    aim = np.median(power[power > power.max() * 0.1])
    gain = np.clip((aim / power), 0.4, 2.2) ** 0.2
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
