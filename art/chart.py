"""The map table: layered outlines of the land, and the engraved sea.

    python art/chart.py <land.geojson> <output folder>

Land comes from Natural Earth (public domain) by way of world-atlas.
"""
import json
import sys
from math import cos, pi, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapely.affinity import scale, translate
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

SCALE = 0.25  # units per degree
W, H = 4096, 2048
WEST, EAST, SOUTH, NORTH = -34, 34, -14, 20  # the part of the table that is made, in units
out = Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)

polygons = []
for feature in json.loads(Path(sys.argv[1]).read_text())["features"]:
    for rings_ in feature["geometry"]["coordinates"] if feature["geometry"]["type"] == "MultiPolygon" else [feature["geometry"]["coordinates"]]:
        whole = []
        for ring in rings_:  # follow land across the date line instead of jumping back
            turn, line = 0, [tuple(ring[0])]
            for (a, _), (b, y) in zip(ring, ring[1:]):
                turn += 360 if b - a < -180 else -360 if b - a > 180 else 0
                line.append((b + turn, y))
            if abs(turn) > 1:  # goes round the pole
                line += [(line[-1][0], -90), (line[0][0], -90)]
            whole.append(line)
        g = Polygon(whole[0], whole[1:]).buffer(0)
        polygons += [g, translate(g, 360), translate(g, -360)]
land = scale(unary_union(polygons), SCALE, SCALE, origin=(0, 0)).intersection(box(WEST, SOUTH, EAST, NORTH))
land = land.buffer(0.05).buffer(-0.05).simplify(0.018)


def rings(geometry, least):
    parts = geometry.geoms if hasattr(geometry, "geoms") else [geometry]
    return [[list(r.coords)[:-1] for r in (p.exterior, *(i for i in p.interiors if i.length > 0.8))] for p in parts if p.area > least]


layers = [rings(land, 0.03)]
for inset, least in ((0.3, 0.15), (0.75, 0.3), (1.35, 0.5)):
    layers.append(rings(land.buffer(-inset).buffer(0.12).simplify(0.03), least))
(out / "layers.json").write_text(json.dumps(layers))
print("land layers", [len(l) for l in layers], "points", sum(len(r) for l in layers for p in l for r in p))

px = lambda x, y: ((x - WEST) / (EAST - WEST) * W, (NORTH - y) / (NORTH - SOUTH) * H)
lines = Image.new("L", (W, H), 0)
d = ImageDraw.Draw(lines)
for lon in range(-180, 181, 15):
    d.line([px(lon * SCALE, SOUTH), px(lon * SCALE, NORTH)], fill=120, width=3)
for lat in range(-60, 91, 15):
    d.line([px(WEST, lat * SCALE), px(EAST, lat * SCALE)], fill=200 if lat == 0 else 120, width=5 if lat == 0 else 3)
for i, reach in enumerate((0.14, 0.32, 0.56, 0.88)):  # the coast repeated out to sea, as engravers did
    g = land.buffer(reach).simplify(0.02)
    for p in g.geoms if hasattr(g, "geoms") else [g]:
        for r in (p.exterior, *p.interiors):
            d.line([px(*c) for c in r.coords], fill=(210, 150, 100, 60)[i], width=3, joint="curve")
for cx, cy, size in ((-4, -7, 2.8), (20, -8.5, 2.6)):  # wind roses
    for k in range(32):
        a = k * pi / 16
        d.line([px(cx, cy), px(cx + cos(a) * 60, cy + sin(a) * 60)], fill=46, width=2)
    for r in (size, size * 0.94, size * 0.5):
        d.ellipse([px(cx - r, cy + r), px(cx + r, cy - r)], outline=255, width=4)
    for k in range(16):
        a = k * pi / 8
        long = size * (0.9 if k % 4 == 0 else 0.68 if k % 2 == 0 else 0.45)
        tip = px(cx + cos(a) * long, cy + sin(a) * long)
        for s in (1, -1):
            side = px(cx + cos(a + s * pi / 8) * size * 0.16, cy + sin(a + s * pi / 8) * size * 0.16)
            d.polygon([px(cx, cy), side, tip], outline=255, fill=230 if s > 0 else 0)
lines = lines.filter(ImageFilter.GaussianBlur(0.7))
mask = np.asarray(lines, dtype=np.float32) / 255

rng = np.random.default_rng(4)
def cloud(w, h):
    small = Image.fromarray((rng.random((h, w)) * 255).astype(np.uint8))
    return np.asarray(small.resize((W, H), Image.BICUBIC), dtype=np.float32) / 255
grain = 0.5 * cloud(48, 512) + 0.3 * cloud(140, 1024) + 0.2 * cloud(24, 12)
sea = np.array([14, 40, 48], np.float32) * (0.6 + 0.8 * grain[..., None]) + np.array([6, 10, 14], np.float32) * cloud(16, 8)[..., None]
brass = np.array([214, 158, 78], np.float32) * (0.75 + 0.4 * grain[..., None])
Image.fromarray(np.clip(sea * (1 - mask[..., None]) + brass * mask[..., None], 0, 255).astype(np.uint8)).save(out / "sea.png")
lines.resize((2048, 1024), Image.LANCZOS).save(out / "inlay.png")
