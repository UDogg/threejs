"""CAD parts for the opening sequence, made with CadQuery.

    python art/parts.py <output folder>

Writes one STL per part (for Blender, see world.py) and one STEP file of the
gears. Gears have true involute teeth, so a pair meshes when its centres are
MODULE * (z1 + z2) / 2 apart.
"""
import sys
from math import acos, cos, hypot, pi, sin, sqrt, tan
from pathlib import Path

import cadquery as cq

OUT = Path(sys.argv[1])
MODULE = 0.1
PRESSURE = 20 * pi / 180


def involute_profile(z, m=MODULE, backlash=0.03):
    """Points round a spur gear with z teeth; the first tooth is centred on +x."""
    pitch = m * z / 2
    base = pitch * cos(PRESSURE)
    tip = pitch + m
    root = pitch - 1.25 * m
    inv = lambda a: tan(a) - a
    half = pi / (2 * z) * (1 - backlash)  # half a tooth at the pitch circle, as an angle

    def flank(r):  # half the tooth's angle at radius r
        a = acos(min(1, base / r))
        return half + inv(PRESSURE) - inv(a)

    start = max(base, root)
    radii = [start + (tip - start) * i / 6 for i in range(7)]
    points = []
    for tooth in range(z):
        mid = 2 * pi * tooth / z
        side = [(root, flank(start))] if root < start else []
        side += [(r, flank(r)) for r in radii]
        points += [(r * cos(mid - a), r * sin(mid - a)) for r, a in side]
        points += [(r * cos(mid + a), r * sin(mid + a)) for r, a in reversed(side)]
    return points


def gear(z, width=0.32, spokes=5):
    pitch = MODULE * z / 2
    body = cq.Workplane("XY").polyline(involute_profile(z)).close().extrude(width)
    hub = max(0.16, pitch * 0.2)
    rim = pitch - 3.2 * MODULE
    if rim - hub > 0.35:
        # Openings between the spokes, with rounded corners, and a raised hub.
        ring = cq.Workplane("XY").circle(rim).circle(hub + 0.1).extrude(width)
        arm = max(0.09, pitch * 0.13)
        for i in range(spokes):
            bar = cq.Workplane("XY").rect(rim * 1.02, arm * 2).extrude(width).translate((rim * 0.51, 0, 0))
            ring = ring.cut(bar.rotate((0, 0, 0), (0, 0, 1), 360 / spokes * i))
        ring = ring.edges("|Z").fillet(min(0.06, arm * 0.5))
        body = body.cut(ring)
        # A shallow step, so that the web is thinner than the rim.
        web = cq.Workplane("XY", origin=(0, 0, width - 0.07)).circle(rim - 0.02).circle(hub + 0.06).extrude(0.1)
        body = body.cut(web)
    body = body.union(cq.Workplane("XY").circle(hub).extrude(width + 0.12).faces(">Z").chamfer(0.03))
    return body.faces(">Z").workplane().circle(hub * 0.42).cutThruAll()


def ratchet(z=24, radius=1.3, width=0.2):
    """The escape wheel of a clock."""
    points = []
    for i in range(z):
        a = 2 * pi * i / z
        points += [(radius * cos(a), radius * sin(a)), ((radius - 0.24) * cos(a + 0.03), (radius - 0.24) * sin(a + 0.03))]
    wheel = cq.Workplane("XY").polyline(points).close().extrude(width)
    holes = cq.Workplane("XY").polarArray(radius * 0.52, 0, 360, 6).circle(radius * 0.2).extrude(width)
    return wheel.cut(holes).union(cq.Workplane("XY").circle(0.18).extrude(width + 0.1))


def crenellated_tower(radius=0.5, height=2.2):
    body = cq.Workplane("XY").circle(radius * 1.12).workplane(offset=0.35).circle(radius).loft()
    body = body.union(cq.Workplane("XY").circle(radius).extrude(height))
    top = cq.Workplane("XY", origin=(0, 0, height - 0.12)).circle(radius).workplane(offset=0.16).circle(radius * 1.24).loft()
    top = top.union(cq.Workplane("XY", origin=(0, 0, height + 0.04)).circle(radius * 1.24).circle(radius * 0.96).extrude(0.36))
    for i in range(4):
        slot = cq.Workplane("XY", origin=(0, 0, height + 0.32)).rect(radius * 3, radius * 0.36).extrude(0.2)
        top = top.cut(slot.rotate((0, 0, 0), (0, 0, 1), 45 * i))
    body = body.union(top)
    for i in range(6):  # arrow slits
        slit = cq.Workplane("XY").rect(0.2, 0.05).extrude(0.34).translate((radius, 0, 0.7 + 0.5 * (i % 3)))
        body = body.cut(slit.rotate((0, 0, 0), (0, 0, 1), 60 * i))
    return body


def curtain_wall(length=2.4, height=1.15, depth=0.34):
    wall = cq.Workplane("XY").box(length, depth, height, centered=(True, True, False))
    for y in (1, -1):
        n = int(length / 0.3)
        for i in range(n):
            wall = wall.union(cq.Workplane("XY").box(0.17, 0.08, 0.2, centered=(True, True, False)).translate((-length / 2 + (i + 0.5) * length / n, y * (depth / 2 - 0.04), height)))
    return wall


def arch_cut(width, height, depth):
    """A pointed arch opening, standing on z = 0, cut along y."""
    r = width * 0.8
    spring = height - sqrt(max(1e-6, r * r - (r - width / 2) ** 2))
    return (cq.Workplane("XZ").moveTo(-width / 2, 0).lineTo(-width / 2, spring)
            .radiusArc((0, height), r).radiusArc((width / 2, spring), r).lineTo(width / 2, 0).close()
            .extrude(depth / 2, both=True))


def gateway():
    """A triumphal arch on the water, after the Gateway of India."""
    body = cq.Workplane("XY").box(3.5, 1.5, 1.75, centered=(True, True, False)).edges("|Z").chamfer(0.05)
    middle = cq.Workplane("XY").box(1.55, 1.7, 2.35, centered=(True, True, False)).edges("|Z").chamfer(0.05)
    body = body.union(middle).cut(arch_cut(0.95, 1.75, 4))
    for x in (-1.25, 1.25):
        body = body.cut(arch_cut(0.55, 1.15, 4).translate((x, 0, 0)))
    for z, w, d in ((1.62, 3.66, 1.64), (2.2, 1.72, 1.86)):
        lip = cq.Workplane("XY", origin=(0, 0, z)).rect(w, d).extrude(0.1)
        body = body.union(lip.cut(cq.Workplane("XY", origin=(0, 0, z)).rect(w - 0.4, d - 0.4).extrude(0.1)))
    row = cq.Workplane("XY")
    for i in range(9):  # a frieze of small niches
        body = body.cut(cq.Workplane("XY").box(0.09, 0.1, 0.24, centered=(True, True, False)).translate((-0.56 + i * 0.14, -0.86, 1.88)))
    return body


def pylon(height=3.6):
    """One leg pair of a cable-stayed bridge, joined at the top."""
    leg = lambda s: (cq.Workplane("XY").center(0, s * 0.62).rect(0.26, 0.16).workplane(offset=height * 0.62).center(0, -s * 0.5).rect(0.2, 0.14).loft())
    top = cq.Workplane("XY", origin=(0, 0, height * 0.6)).rect(0.22, 0.36).workplane(offset=height * 0.4).rect(0.1, 0.12).loft()
    beam = cq.Workplane("XY").box(0.2, 1.16, 0.12).translate((0, 0, 0.82))
    return leg(1).union(leg(-1)).union(top).union(beam)


def graduated_ring(radius, width=0.16, depth=0.09, ticks=72):
    ring = cq.Workplane("XY").circle(radius).circle(radius - depth).extrude(width).translate((0, 0, -width / 2))
    cuts = cq.Workplane("XY")
    marks = None
    for i in range(ticks):
        long = i % 6 == 0
        mark = cq.Workplane("XY").box(0.05, 0.02 + 0.012 * long, width * (0.75 if long else 0.4)).translate((radius, 0, 0)).rotate((0, 0, 0), (0, 0, 1), 360 / ticks * i)
        marks = mark if marks is None else marks.add(mark)
    return ring.cut(marks.combine()) if marks is not None else ring


def belfry(radius=0.42, height=0.72):
    drum = cq.Workplane("XY").polygon(8, radius * 2).extrude(height).cut(cq.Workplane("XY").polygon(8, radius * 1.55).extrude(height - 0.08))
    for i in range(4):
        drum = drum.cut(arch_cut(0.2, 0.55, 2).rotate((0, 0, 0), (0, 0, 1), 22.5 + 45 * i).translate((0, 0, 0.06)))
    return drum.union(cq.Workplane("XY", origin=(0, 0, height)).polygon(8, radius * 2.25).extrude(0.07))


def portcullis(width=0.62, height=0.95):
    grid = cq.Workplane("XY")
    for i in range(5):
        x = -width / 2 + width * i / 4
        grid = grid.union(cq.Workplane("XY").box(0.04, 0.04, height, centered=(True, True, False)).translate((x, 0, 0.08)))
        grid = grid.union(cq.Workplane("XY", origin=(x, 0, 0.08)).rect(0.04, 0.04).workplane(offset=-0.08).rect(0.005, 0.005).loft())
    for i in range(6):
        grid = grid.union(cq.Workplane("XY").box(width + 0.04, 0.03, 0.035).translate((0, 0, 0.18 + i * 0.155)))
    return grid


def arcade(radius, height, arches, depth=0.2):
    """A round storey, open on all sides through pointed arches."""
    wall = cq.Workplane("XY").circle(radius).circle(radius - depth).extrude(height)
    wide = 2 * pi * radius / arches * 0.56
    for i in range(arches):
        cut = arch_cut(wide, height * 0.72, depth * 3).translate((0, -radius + depth / 2, height * 0.06))
        wall = wall.cut(cut.rotate((0, 0, 0), (0, 0, 1), 360 / arches * i))
    lip = cq.Workplane("XY", origin=(0, 0, height - 0.09)).circle(radius + 0.06).circle(radius - depth).extrude(0.09)
    floor = cq.Workplane("XY", origin=(0, 0, height - 0.06)).circle(radius - 0.02).extrude(0.05)
    return wall.union(lip).union(floor)


def viaduct(length=1.5, height=0.8, width=0.34, arches=3):
    """A bridge on arches that starts at the origin and runs along x."""
    body = cq.Workplane("XY").box(length, width, height, centered=(False, True, False))
    step = length / arches
    for i in range(arches):
        body = body.cut(arch_cut(step * 0.72, height * 0.78, 2).translate((step * (i + 0.5), 0, 0)))
    for s in (-1, 1):
        body = body.union(cq.Workplane("XY").box(length, 0.05, 0.1, centered=(False, True, False)).translate((0, s * (width / 2 - 0.025), height)))
    return body


def observatory_dome(radius=1.2, slit=0.5):
    """A shell with an opening from the front to just past the top."""
    shell = cq.Workplane("XY").sphere(radius).cut(cq.Workplane("XY").sphere(radius - 0.07))
    shell = shell.intersect(cq.Workplane("XY").box(radius * 3, radius * 3, radius * 2, centered=(True, True, False)))
    shell = shell.cut(cq.Workplane("XY").box(slit, radius * 1.3, radius * 2, centered=(True, True, False)).translate((0, -radius * 0.65 + 0.28, 0.12)))
    for s in (-1, 1):  # the rails of the shutter
        x = s * (slit / 2 + 0.03)
        rail = cq.Workplane("YZ", origin=(x - 0.03, 0, 0)).circle(sqrt(radius ** 2 - x * x) + 0.06).circle(sqrt(radius ** 2 - x * x) - 0.03).extrude(0.06)
        shell = shell.union(rail.intersect(cq.Workplane("XY").box(3, radius * 1.4, radius * 2, centered=(True, True, False)).translate((0, -radius * 0.7 + 0.28, 0.02))))
    return shell


def key(length=2.3):
    """A key that stands on its bit, with a pierced bow on top."""
    shaft = cq.Workplane("XY").circle(0.12).extrude(length)
    for z in (length - 0.12, length - 0.36):
        shaft = shaft.union(cq.Workplane("XY", origin=(0, 0, z)).circle(0.2).extrude(0.1).edges().chamfer(0.02))
    bow = cq.Workplane("XZ", origin=(0, 0.09, length + 0.52)).circle(0.56).extrude(0.18)
    for a in (90, 210, 330):
        bow = bow.cut(cq.Workplane("XZ", origin=(0.27 * cos(a * pi / 180), 0.5, length + 0.52 + 0.27 * sin(a * pi / 180))).circle(0.17).extrude(1))
    bow = bow.edges().chamfer(0.025)
    bit = cq.Workplane("XY").box(0.62, 0.12, 0.72, centered=(False, True, False)).translate((0.05, 0, 0.08))
    for x, z, w, h in ((0.5, 0.2, 0.3, 0.1), (0.4, 0.44, 0.3, 0.1), (0.56, 0.62, 0.3, 0.3)):
        bit = bit.cut(cq.Workplane("XY").box(w, 1, h).translate((x + w / 2 - 0.05, 0, z)))
    return shaft.union(bow).union(bit)


def anvil():
    side = [(-0.62, 0.5), (-0.3, 0.36), (-0.2, 0.24), (-0.3, 0.0), (0.3, 0.0), (0.2, 0.24), (0.42, 0.36), (0.42, 0.52), (-0.3, 0.52)]
    return cq.Workplane("XZ").polyline(side).close().extrude(0.16, both=True).edges("|Y").fillet(0.02)


PARTS = {
    **{f"gear{z}": (lambda z=z: gear(z, spokes=4 if z < 30 else 6)) for z in (12, 18, 24, 36, 48)},
    "dais": lambda: gear(76, width=0.42, spokes=6).union(cq.Workplane("XY", origin=(0, 0, 0.2)).circle(3.55).extrude(0.32).faces(">Z").edges().chamfer(0.05)),
    "ratchet": ratchet,
    "tower": crenellated_tower,
    "keep_tower": lambda: crenellated_tower(0.34, 3.2),
    "wall": curtain_wall,
    "gateway": gateway,
    "pylon": pylon,
    "belfry": belfry,
    "portcullis": portcullis,
    "gatehouse": lambda: curtain_wall(1.5, 1.6, 0.8).cut(arch_cut(0.66, 1.1, 3)),
    **{f"storey{i}": (lambda r=r, h=h, n=n: arcade(r, h, n)) for i, (r, h, n) in enumerate(((2.15, 0.74, 24), (1.78, 0.68, 20), (1.42, 0.62, 16), (1.08, 0.56, 12), (0.76, 0.5, 9)))},
    "rotunda": lambda: arcade(1.0, 1.15, 10, 0.16),
    "lantern": lambda: arcade(0.62, 0.7, 8, 0.12),
    "viaduct": viaduct,
    "observatory": observatory_dome,
    "key": key,
    "anvil": anvil,
    "ring_a": lambda: graduated_ring(1.6),
    "ring_b": lambda: graduated_ring(1.42),
    "ring_c": lambda: graduated_ring(1.24),
}

if __name__ == "__main__":
    only = sys.argv[2:]  # names, to make just some of them
    OUT.mkdir(parents=True, exist_ok=True)
    gears = cq.Assembly()
    for name, make in PARTS.items():
        if only and name not in only:
            continue
        part = make()
        solid = part.val()
        assert solid.isValid(), name
        cq.exporters.export(part, str(OUT / f"{name}.stl"), tolerance=0.004, angularTolerance=0.16)
        if name.startswith("gear"):
            gears.add(part, name=name)
        print(f"{name:12} volume {solid.Volume():7.3f}")
    if not only:
        gears.export(str(OUT / "gears.step"))
