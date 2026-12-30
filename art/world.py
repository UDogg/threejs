"""Builds the cities of the opening sequence in Blender, bakes their surfaces
and exports one GLB each.

    python art/world.py <parts folder> <output folder> <name> [samples]

name is university, memanalyzer, distkv, siegeseal, babel, mumbai, forgekey,
ensuretech, sky, gears or chart. Every object that moves carries its motion as custom properties, which end up in
userData: move ("rise", "turn", "screw", "slide" or "drop"), from (distance or
degrees), at and over (when it starts and how long it takes, 0 to 1), axis.
"""
import json
import random
import sys
from math import cos, degrees, pi, radians, sin
from pathlib import Path

import bpy  # first: it brings the other two

import bmesh
from mathutils import Matrix, Vector

PARTS, OUT, NAME = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 24
OUT.mkdir(parents=True, exist_ok=True)
random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = False

# ---------------------------------------------------------------- surfaces
SURFACES = {  # light, dark, worn edge, metalness, roughness, grain stretch
    "wood": ("#b07a45", "#5d3519", "#d9a86c", 0.0, 0.55, (1.2, 9, 9)),
    "darkwood": ("#6d4024", "#331a0e", "#a8703f", 0.0, 0.5, (1.2, 10, 10)),
    "stone": ("#d8c7a4", "#b9a57f", "#f3e6c8", 0.0, 0.8, (3, 3, 3)),
    "brass": ("#e0a850", "#8a5a22", "#ffe0a0", 1.0, 0.32, (4, 4, 4)),
    "iron": ("#6e7278", "#2f3238", "#b9c0c8", 0.9, 0.42, (4, 4, 4)),
    "copper": ("#c8693c", "#3f7a68", "#f3a878", 0.9, 0.4, (2.5, 2.5, 2.5)),
    "wax": ("#b3231a", "#5e0d0a", "#e8594a", 0.0, 0.3, (2, 2, 2)),
    "rock": ("#7a6555", "#3a2f2a", "#a58d76", 0.0, 0.9, (2.5, 2.5, 2.5)),
    "cloth": ("#1f7f86", "#0f4a55", "#5fb8b4", 0.0, 0.75, (6, 6, 6)),
    "glow": ("#ffb45a", "#ffb45a", "#ffb45a", 0.0, 1.0, (1, 1, 1)),
}


def linear(code):
    c = [int(code[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c] + [1]


def surface(kind):
    """Grain, stains, worn edges and soft shadows in corners, all as one colour to bake."""
    if kind in bpy.data.materials:
        return bpy.data.materials[kind]
    light, dark, edge, _, _, stretch = SURFACES[kind]
    m = bpy.data.materials.new(kind)
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links
    n.clear()
    out, emit = n.new("ShaderNodeOutputMaterial"), n.new("ShaderNodeEmission")
    link.new(emit.outputs[0], out.inputs[0])
    if kind == "glow":
        emit.inputs[0].default_value = linear(light)
        return m
    where, fit = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeMapping")
    fit.inputs["Scale"].default_value = stretch
    link.new(where.outputs["Object"], fit.inputs[0])
    noise = n.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 2.2
    noise.inputs["Detail"].default_value = 9
    noise.inputs["Roughness"].default_value = 0.66
    link.new(fit.outputs[0], noise.inputs["Vector"])
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.36, 0.66
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = linear(dark), linear(light)
    link.new(noise.outputs[0], ramp.inputs[0])
    # Worn edges: where a rounded normal differs from the real one.
    bevel, geo, dot = n.new("ShaderNodeBevel"), n.new("ShaderNodeNewGeometry"), n.new("ShaderNodeVectorMath")
    bevel.samples = 4
    bevel.inputs["Radius"].default_value = 0.03
    dot.operation = "DOT_PRODUCT"
    link.new(bevel.outputs[0], dot.inputs[0])
    link.new(geo.outputs["True Normal"], dot.inputs[1])
    wear = n.new("ShaderNodeMapRange")
    wear.inputs["From Min"].default_value, wear.inputs["From Max"].default_value = 0.995, 0.85
    link.new(dot.outputs["Value"], wear.inputs[0])
    worn = n.new("ShaderNodeMix")
    worn.data_type = "RGBA"
    link.new(wear.outputs[0], worn.inputs["Factor"])
    link.new(ramp.outputs[0], worn.inputs["A"])
    worn.inputs["B"].default_value = linear(edge)
    ao, dirt, mix = n.new("ShaderNodeAmbientOcclusion"), n.new("ShaderNodeMapRange"), n.new("ShaderNodeMix")
    ao.samples = 8
    ao.inputs["Distance"].default_value = 0.9
    dirt.inputs["From Min"].default_value, dirt.inputs["From Max"].default_value = 0.1, 0.85
    dirt.inputs["To Min"].default_value = 0.22
    link.new(ao.outputs["AO"], dirt.inputs[0])
    mix.data_type, mix.blend_type = "RGBA", "MULTIPLY"
    mix.inputs["Factor"].default_value = 1
    link.new(worn.outputs["Result"], mix.inputs["A"])
    link.new(dirt.outputs[0], mix.inputs["B"])
    link.new(mix.outputs["Result"], emit.inputs[0])
    return m


# ---------------------------------------------------------------- shapes
def add(mesh, name, kind, at=(0, 0, 0), turn=(0, 0, 0), smooth=False, **motion):
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    obj.location, obj.rotation_euler = at, [radians(a) for a in turn]
    mesh.materials.clear()
    mesh.materials.append(surface(kind))
    if smooth:
        mesh.shade_smooth()
        mesh.set_sharp_from_angle(angle=radians(35))
    for key, value in motion.items():
        obj[key.rstrip("_")] = value
    return obj


def solid(build):
    mesh, bm = bpy.data.meshes.new("part"), bmesh.new()
    build(bm)
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def box(x, y, z, bevel=0.02):
    def build(bm):
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, z / 2)) @ Matrix.Diagonal((x, y, z, 1)))
        if bevel:
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, x / 4, y / 4, z / 4), segments=1, affect="EDGES")
    return solid(build)


def cone(r1, r2, z, n=24):
    return solid(lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r1, radius2=r2, depth=z, matrix=Matrix.Translation((0, 0, z / 2))))


def lathe(profile, n=32):
    def build(bm):
        rows = [[bm.verts.new((r * cos(2 * pi * i / n), r * sin(2 * pi * i / n), z)) for i in range(n)] for r, z in profile]
        for a, b in zip(rows, rows[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        bm.faces.new(reversed(rows[0]))
        bm.faces.new(rows[-1])
        bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-4)
    return solid(build)


def dome(r, squash=1.0):
    return lathe([(r * cos(a), r * squash * sin(a)) for a in [i * pi / 2 / 10 for i in range(10)]] + [(0.03, r * squash), (0.025, r * squash + r * 0.5), (0.004, r * squash + r * 0.75)])


def prism(x, y, z):
    """A pitched roof along x."""
    def build(bm):
        v = [bm.verts.new(p) for p in ((-x / 2, -y / 2, 0), (x / 2, -y / 2, 0), (x / 2, y / 2, 0), (-x / 2, y / 2, 0), (-x / 2, 0, z), (x / 2, 0, z))]
        for f in ((3, 2, 1, 0), (0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)):
            bm.faces.new([v[i] for i in f])
    return solid(build)


def rod(a, b, r=0.02, n=8):
    a, b = Vector(a), Vector(b)
    turn = Vector((0, 0, 1)).rotation_difference(b - a).to_matrix().to_4x4()
    return solid(lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r, depth=(b - a).length, matrix=Matrix.Translation((a + b) / 2) @ turn))


def cad(name):
    before = set(bpy.data.objects)
    bpy.ops.wm.stl_import(filepath=str(PARTS / f"{name}.stl"))
    obj = (set(bpy.data.objects) - before).pop()
    mesh = obj.data
    bpy.data.objects.remove(obj)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    bmesh.ops.dissolve_limit(bm, angle_limit=radians(1), verts=bm.verts[:], edges=bm.edges[:])
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def window(at, turn=0, w=0.1, h=0.22, **motion):
    return add(box(w, 0.03, h, 0), "window", "glow", at, (0, 0, turn), **motion)


def rise(at, over=0.3, far=None, **more):
    return {"move": "rise", "from_": far or 3, "at_": at, "over": over, **more}


def base():
    add(cad("dais"), "dais", "brass", smooth=True, **{"move": "screw", "from_": 1.6, "at_": 0, "over": 0.3})
    add(cone(3.3, 3.3, 0.08, 64), "floor", "stone", (0, 0, 0.5), **{"move": "screw", "from_": 1.6, "at_": 0, "over": 0.3})


TOP = 0.58  # height of the floor

# ---------------------------------------------------------------- the cities
def university():
    """A main hall with a portico and a bell tower, and the oaks round it."""
    base()
    for i in range(3):
        add(box(4.6 - i * 0.2, 2.2 - i * 0.2, 0.08), "step", "stone", (0, 0.2, TOP + i * 0.08), **rise(0.12 + i * 0.03))
    z = TOP + 0.24
    add(box(3.6, 1.3, 1.25), "hall", "stone", (0, 0.4, z), **rise(0.2, 0.32))
    for s in (-1, 1):
        add(box(0.9, 1.7, 1.12), "wing", "stone", (s * 1.7, 0.4, z), **rise(0.26, 0.3))
        for k in range(2):
            for j in range(3):
                window((s * 2.16, 0.0 + j * 0.42, z + 0.2 + k * 0.45), 90, **rise(0.26, 0.3))
            for j in (-1, 1):
                window((s * 1.7 + j * 0.2, -0.46, z + 0.2 + k * 0.45), **rise(0.26, 0.3))
        # Roofs fold shut like the lid of a box.
        add(prism(0.98, 1.8, 0.42), "roof", "copper", (s * 1.7, 0.4, z + 1.12), move="turn", axis="y", from_=s * 115, at_=0.5, over=0.2)
    add(prism(2.6, 1.4, 0.5), "roof", "copper", (0, 0.4, z + 1.25), move="turn", axis="x", from_=-110, at_=0.48, over=0.22)
    for k in range(2):
        for i in range(8):
            window((-1.02 + i * 0.29, 1.06, z + 0.2 + k * 0.5), **rise(0.2, 0.32))
    # The portico: columns come up one after another.
    for i in range(8):
        at = (-0.84 + i * 0.24, -0.62, z)
        add(lathe([(0.09, 0), (0.09, 0.05), (0.066, 0.08), (0.056, 1.12), (0.085, 1.17), (0.085, 1.22)], 16), "column", "stone", at, smooth=True, **{"move": "screw", "from_": 2.2, "at_": 0.36 + i * 0.022, "over": 0.16})
    add(box(1.95, 0.55, 0.14), "beam", "stone", (0, -0.45, z + 1.22), **{"move": "drop", "from_": 5, "at_": 0.56, "over": 0.14})
    add(prism(0.6, 2.0, 0.42), "pediment", "stone", (0, -0.45, z + 1.36), (0, 0, 90), **{"move": "drop", "from_": 5, "at_": 0.6, "over": 0.14})
    # The bell tower opens like a telescope.
    add(box(0.95, 0.95, 0.75), "tower", "stone", (0, 0.4, z + 1.4), **rise(0.5, 0.2, 2.4))
    for a in range(4):
        add(cone(0.2, 0.2, 0.03, 24), "clock", "glow", (sin(radians(90 * a)) * 0.49, 0.4 - cos(radians(90 * a)) * 0.49, z + 1.8), (90, 0, 90 * a), **rise(0.5, 0.2, 2.4))
    add(box(0.8, 0.8, 0.12), "tower", "stone", (0, 0.4, z + 2.15), **rise(0.58, 0.18, 2.4))
    add(cad("belfry"), "belfry", "stone", (0, 0.4, z + 2.27), **{"move": "screw", "from_": 2.4, "at_": 0.64, "over": 0.18})
    add(lathe([(0.12, 0), (0.15, 0.03), (0.09, 0.14), (0.05, 0.22), (0.01, 0.24)], 20), "bell", "brass", (0, 0.4, z + 2.5), smooth=True, **{"move": "screw", "from_": 2.4, "at_": 0.64, "over": 0.18})
    add(dome(0.43, 0.8), "dome", "copper", (0, 0.4, z + 3.06), smooth=True, **{"move": "screw", "from_": 2.6, "at_": 0.72, "over": 0.2})
    for i in range(26):
        a, r = random.uniform(0, 2 * pi), random.uniform(2.45, 3.15)
        x, y = r * cos(a), r * sin(a)
        if abs(x) < 1 and y < 0:
            continue
        h, t = random.uniform(0.45, 0.8), 0.45 + 0.35 * random.random()
        add(cone(0.03, 0.02, h * 0.4, 8), "trunk", "darkwood", (x, y, TOP), **rise(t, 0.15, 1.4))
        for k in range(3):
            add(cone(0.24 - k * 0.055, 0.03, h * 0.42, 9), "tree", "copper", (x, y, TOP + h * (0.25 + k * 0.24)), **{"move": "screw", "from_": 1.6, "at_": t + 0.03 * k, "over": 0.15})


def distkv():
    """Five towers of storage in a ring. One wears the crown: the leader."""
    base()
    add(cad("gear48"), "core", "iron", (0, 0, TOP), smooth=True, spin=0.35, **rise(0.15, 0.25, 1))
    add(cad("ratchet"), "escape", "brass", (0, 0, TOP + 0.46), smooth=True, spin=-0.8, **rise(0.2, 0.25, 1.4))
    for i in range(5):
        a = pi / 2 + 2 * pi * i / 5
        x, y, t = 2.35 * cos(a), 2.35 * sin(a), 0.22 + i * 0.07
        tall = 2.5 if i == 0 else 2.0
        turn = i * 72
        add(box(1.0, 0.86, 0.16), "plinth", "darkwood", (x, y, TOP), (0, 0, turn), **rise(t, 0.2, 1.2))
        n = int(tall / 0.25)
        for k in range(n):
            z = TOP + 0.16 + k * 0.25
            late = {"move": "screw" if k % 2 else "rise", "from_": 3.2, "at_": t + 0.05 + k * 0.022, "over": 0.2}
            add(box(0.8, 0.68, 0.2, 0.025), "disk", "iron" if k % 3 else "brass", (x, y, z), (0, 0, turn), **late)
            out = Vector((cos(a), sin(a), 0))
            side = Vector((-sin(a), cos(a), 0))
            for j in range(3 if k % 2 else 5):
                p = Vector((x, y, z + 0.07)) - out * 0.35 + side * (-0.26 + j * 0.13)
                add(box(0.07, 0.03, 0.06, 0), "light", "glow", p, (0, 0, turn), **late)
        z = TOP + 0.16 + n * 0.25
        if i == 0:
            add(cone(0.44, 0.5, 0.12, 10), "crown", "brass", (x, y, z), **{"move": "drop", "from_": 4, "at_": 0.74, "over": 0.18})
            for k in range(10):
                b = 2 * pi * k / 10
                add(cone(0.075, 0.005, 0.42, 4), "crown", "brass", (x + 0.44 * cos(b), y + 0.44 * sin(b), z + 0.1), **{"move": "drop", "from_": 4, "at_": 0.74, "over": 0.18})
            add(solid(lambda bm: bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.16)), "jewel", "glow", (x, y, z + 0.34), **{"move": "drop", "from_": 4, "at_": 0.76, "over": 0.2})
        else:
            add(cone(0.36, 0.1, 0.3, 4), "cap", "copper", (x, y, z), (0, 0, turn + 45), **{"move": "drop", "from_": 4, "at_": 0.6 + i * 0.03, "over": 0.16})
    # Every server is joined to every other, by pipes laid along the floor and overhead.
    tops = [Vector((2.35 * cos(pi / 2 + 2 * pi * i / 5), 2.35 * sin(pi / 2 + 2 * pi * i / 5), TOP + 1.75)) for i in range(5)]
    for i in range(5):
        for j in range(i + 1, 5):
            near = (j - i) in (1, 4)
            z = 0 if near else -0.5
            way = (tops[j] - tops[i]).normalized() * 0.42
            add(rod(tops[i] + way + Vector((0, 0, z)), tops[j] - way + Vector((0, 0, z)), 0.035 if near else 0.022), "pipe", "copper", smooth=True, **{"move": "rise", "from_": -4, "at_": 0.62 + 0.02 * (i + j), "over": 0.18})


def siegeseal():
    """A castle whose gate only opens for the right seal."""
    base()
    ring = 2.5
    for i in range(6):
        a = 2 * pi * i / 6
        add(cad("tower"), "tower", "stone", (ring * cos(a), ring * sin(a), TOP), (0, 0, i * 60), smooth=True, **{"move": "screw", "from_": 3.4, "at_": 0.14 + i * 0.045, "over": 0.24})
        add(cone(0.6, 0.02, 0.85, 20), "roof", "copper", (ring * cos(a), ring * sin(a), TOP + 2.42), smooth=True, **{"move": "drop", "from_": 5, "at_": 0.5 + i * 0.03, "over": 0.16})
        b = a + pi / 6
        far = ring * cos(pi / 6)
        turn = i * 60 + 120
        if i == 4:  # the side that faces the visitor
            add(cad("gatehouse"), "gatehouse", "stone", (far * cos(b), far * sin(b), TOP), (0, 0, 0), **rise(0.36, 0.22, 2.4))
            add(cad("portcullis"), "portcullis", "iron", (far * cos(b), far * sin(b) - 0.1, TOP + 0.42), move="rise", from_=0.42, at_=0.84, over=0.14)
            add(box(0.72, 1.0, 0.07), "drawbridge", "darkwood", (far * cos(b), far * sin(b) - 0.42, TOP), (0, 0, 0), move="turn", axis="x", from_=-86, at_=0.8, over=0.18)
        else:
            add(cad("wall"), "wall", "stone", (far * cos(b), far * sin(b), TOP), (0, 0, turn), move="turn", axis="x", from_=92, at_=0.32 + i * 0.035, over=0.18)
    add(box(1.5, 1.5, 1.9), "keep", "stone", (0, 0.3, TOP), **rise(0.4, 0.24, 3))
    add(box(1.66, 1.66, 0.14), "keep", "stone", (0, 0.3, TOP + 1.9), **rise(0.4, 0.24, 3))
    for i in range(4):
        x, y = (0.75 if i % 2 else -0.75), 0.3 + (0.75 if i // 2 else -0.75)
        add(cad("keep_tower"), "tower", "stone", (x, y, TOP), smooth=True, **{"move": "screw", "from_": 4, "at_": 0.46 + 0.04 * i, "over": 0.22})
        add(cone(0.42, 0.01, 0.8, 18), "roof", "copper", (x, y, TOP + 3.42), smooth=True, **{"move": "drop", "from_": 5, "at_": 0.68 + i * 0.03, "over": 0.14})
    add(prism(1.2, 1.2, 0.6), "roof", "copper", (0, 0.3, TOP + 2.04), **{"move": "drop", "from_": 5, "at_": 0.64, "over": 0.16})
    for k in range(3):
        for s in (-1, 1):
            window((s * 0.3, -0.46, TOP + 0.4 + k * 0.5), w=0.09, **rise(0.4, 0.24, 3))
    # The wax seal over the gate, with its ribbon.
    far = ring * cos(pi / 6)
    seal = {"move": "drop", "from_": 5, "at_": 0.74, "over": 0.16}
    add(cone(0.36, 0.33, 0.09, 22), "seal", "wax", (0, -far - 0.4, TOP + 1.62), (90, 0, 0), smooth=True, **seal)
    add(cone(0.24, 0.23, 0.07, 6), "seal", "wax", (0, -far - 0.47, TOP + 1.62), (90, 0, 0), **seal)
    for s in (-1, 1):
        add(box(0.12, 0.02, 0.6, 0), "ribbon", "wax", (s * 0.13, -far - 0.42, TOP + 0.98), (0, s * 10, 0), **seal)


def mumbai():
    """The arch on the harbour, the bridge over the sea and the towers behind."""
    base()
    add(box(4.2, 2.1, 0.12), "quay", "stone", (-0.2, -1.3, TOP), **rise(0.12, 0.24, 1.4))
    add(cad("gateway"), "gateway", "stone", (-0.2, -1.3, TOP + 0.12), **rise(0.2, 0.34, 3.2))
    for x in (-0.55, 0.55):
        for y in (-0.62, 0.62):
            at = (-0.2 + x * 1.18, -1.3 + y, TOP + 2.45)
            add(cone(0.13, 0.13, 0.42, 8), "turret", "stone", at, **{"move": "screw", "from_": 3.2, "at_": 0.46, "over": 0.18})
            add(dome(0.16), "dome", "copper", (*at[:2], at[2] + 0.42), smooth=True, **{"move": "drop", "from_": 4, "at_": 0.58, "over": 0.16})
    add(dome(0.46, 0.75), "dome", "copper", (-0.2, -1.3, TOP + 2.46), smooth=True, **{"move": "screw", "from_": 3.2, "at_": 0.52, "over": 0.2})
    # Towers of the city, each of three stages that slide out of one another.
    for i in range(16):
        x = -2.6 + (i % 8) * 0.66 + random.uniform(-0.08, 0.08)
        y = 1.45 + (i // 8) * 0.72
        if x * x + y * y > 3.05 ** 2:
            continue
        h, w, t = random.uniform(0.7, 1.35), random.uniform(0.36, 0.46), 0.34 + 0.3 * random.random()
        z = TOP
        for k in range(3):
            tall = h * (1 - k * 0.24)
            late = rise(t + k * 0.07, 0.18, 3.6)
            add(box(w * (1 - k * 0.2), w * (1 - k * 0.2), tall), "tower", ("darkwood", "stone", "brass")[k], (x, y, z), **late)
            for f in range(int(tall / 0.17) - 1):
                for s in (-1, 1):
                    if random.random() < 0.62:
                        window((x + s * w * 0.2 * (1 - k * 0.2), y - w * (1 - k * 0.2) / 2, z + 0.12 + f * 0.17), w=0.07, h=0.07, **late)
            z += tall
        add(cone(0.02, 0.004, 0.45, 6), "mast", "iron", (x, y, z), **rise(t + 0.2, 0.18, 3.6))
    # The sea link: two pylons, a deck laid piece by piece, then its cables.
    y, deck = 0.55, TOP + 0.82
    for s in (-1, 1):
        add(cad("pylon"), "pylon", "stone", (s * 1.35, y, TOP), **rise(0.42, 0.24, 4))
    for i in range(18):
        x = -2.9 + i * 0.34
        add(box(0.33, 0.6, 0.07, 0.01), "deck", "iron", (x, y, deck), **{"move": "turn", "axis": "y", "from_": 100 * (1 if x > 0 else -1), "at_": 0.56 + abs(x) * 0.05, "over": 0.14})
    for s in (-1, 1):
        for k in range(1, 7):
            for e in (-1, 1):
                x = s * 1.35 + e * k * 0.22
                add(rod((s * 1.35, y, TOP + 3.45 - k * 0.12), (x, y - 0.26, deck + 0.07), 0.008, 5), "cable", "iron", **{"move": "rise", "from_": -3, "at_": 0.76 + k * 0.015, "over": 0.12})
                add(rod((s * 1.35, y, TOP + 3.45 - k * 0.12), (x, y + 0.26, deck + 0.07), 0.008, 5), "cable", "iron", **{"move": "rise", "from_": -3, "at_": 0.76 + k * 0.015, "over": 0.12})


def palm(x, y, t, h=0.6):
    add(rod((0, 0, 0), (0.05, 0, h), 0.022, 6), "trunk", "darkwood", (x, y, TOP), (0, 0, random.uniform(0, 360)), **rise(t, 0.15, 1.4))
    for k in range(7):
        leaf = solid(lambda bm: (bmesh.ops.create_cone(bm, cap_ends=True, segments=4, radius1=0.05, radius2=0.004, depth=0.34, matrix=Matrix.Translation((0.17, 0, 0)) @ Matrix.Rotation(pi / 2, 4, "Y") @ Matrix.Diagonal((0.3, 1, 1, 1)))))
        add(leaf, "leaf", "copper", (x + 0.02, y, TOP + h), (0, 28, k * 360 / 7), move="turn", axis="y", from_=60, at_=t + 0.08, over=0.12)


def memanalyzer():
    """An observatory in the Andes. It watches the heap, and the bug that runs round it."""
    base()
    for i, r in enumerate((3.0, 2.55, 2.1)):
        add(cone(r + 0.08, r, 0.28, 18), "terrace", "rock", (0, 0.15, TOP + i * 0.28), (0, 0, i * 9), **{"move": "screw", "from_": 1.6, "at_": 0.1 + i * 0.05, "over": 0.22})
    z = TOP + 0.84
    for i in range(9):  # the stairs up to it
        add(box(0.9, 0.2, 0.0934 * (i + 1), 0), "stair", "stone", (0, -3.05 + i * 0.13, TOP), **rise(0.24 + i * 0.012, 0.16, 1.4))
    add(cone(1.24, 1.2, 0.95, 40), "drum", "stone", (0, 0.35, z), smooth=True, **rise(0.24, 0.26))
    for i in range(14):
        a = 2 * pi * (i + 0.5) / 14
        window((1.21 * sin(a), 0.35 - 1.21 * cos(a), z + 0.3), degrees(a), w=0.12, h=0.34, **rise(0.24, 0.26))
    add(cone(1.34, 1.34, 0.1, 48), "rail", "brass", (0, 0.35, z + 0.95), smooth=True, **rise(0.3, 0.24))
    add(cad("observatory"), "observatory", "copper", (0, 0.35, z + 1.05), (0, 0, 14), smooth=True, **{"move": "screw", "from_": 2.9, "at_": 0.42, "over": 0.26})
    # The telescope slides out of the dome, one tube from another.
    aim = Vector((0.18, -0.78, 0.62)).normalized()
    turn = [degrees(a) for a in Vector((0, 0, 1)).rotation_difference(aim).to_euler()]
    start = Vector((0, 0.35, z + 1.2))
    for i, (r, far, long) in enumerate(((0.235, 0.1, 1.25), (0.2, 0.9, 0.95), (0.165, 1.6, 0.7))):
        add(lathe([(r, 0), (r, long - 0.08), (r + 0.035, long - 0.08), (r + 0.035, long), (r - 0.02, long)], 24), "tube", ("iron", "brass", "brass")[i], start + aim * far, turn, smooth=True, move="slide", from_=far + 0.4, at_=0.62 + i * 0.05, over=0.2)
    add(cone(0.15, 0.15, 0.02, 24), "lens", "glow", start + aim * 2.31, turn, move="slide", from_=2.0, at_=0.72, over=0.2)
    for s in (-1, 1):
        add(cone(0.52, 0.5, 0.55, 28), "drum", "stone", (s * 1.62, 0.95, z - 0.28), smooth=True, **rise(0.36, 0.22))
        add(dome(0.5, 0.95), "dome", "copper", (s * 1.62, 0.95, z + 0.27), smooth=True, **{"move": "screw", "from_": 2.2, "at_": 0.52, "over": 0.2})
        for a in (-40, 0, 40):
            window((s * 1.62 + 0.51 * sin(radians(a)), 0.95 - 0.51 * cos(radians(a)), z - 0.08), a, w=0.09, h=0.2, **rise(0.36, 0.22))
    # The heap: blocks of memory stacked behind, some in use.
    for i in range(17):
        a = radians(18 + i * 9)
        x, y = 2.72 * cos(a), 0.05 + 2.72 * sin(a)
        for k in range(2 + (i * 7) % 4 + (4 if 5 < i < 11 else 1)):
            kind = "glow" if (i * 5 + k * 3) % 11 == 0 else "iron" if (i + k) % 3 else "brass"
            add(box(0.38, 0.3, 0.24, 0.02), "block", kind, (x, y, TOP + 0.28 + k * 0.25), (0, 0, degrees(a) + 90), **{"move": "drop", "from_": 5, "at_": 0.4 + i * 0.012 + k * 0.03, "over": 0.16})
    # The bug, running laps of the terrace.
    def bug(bm):
        for at, size in (((0, 0, 0.16), (0.3, 0.2, 0.15)), ((0.3, 0, 0.13), (0.12, 0.13, 0.09))):
            bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=1, matrix=Matrix.Translation((0, -2.32, 0)) @ Matrix.Translation(at) @ Matrix.Diagonal((*size, 1)))
    how = dict(spin=0.35, **{"move": "drop", "from_": 5, "at_": 0.8, "over": 0.16})
    add(solid(bug), "bug", "brass", (0, 0.15, TOP + 0.56), smooth=True, **how)
    for s in (-1, 1):
        for x in (-0.16, 0.02, 0.2):
            def leg(bm, s=s, x=x):
                for a, b in (((x, s * 0.12, 0.16), (x + 0.02, s * 0.3, 0.22)), ((x + 0.02, s * 0.3, 0.22), (x + 0.03, s * 0.38, 0))):
                    a, b = Vector(a) + Vector((0, -2.32, 0)), Vector(b) + Vector((0, -2.32, 0))
                    bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.02, radius2=0.012, depth=(b - a).length, matrix=Matrix.Translation((a + b) / 2) @ Vector((0, 0, 1)).rotation_difference(b - a).to_matrix().to_4x4())
            add(solid(leg), "leg", "iron", (0, 0.15, TOP + 0.56), **how)


def babel():
    """The tower of many languages: storeys that turn on their own, over a market."""
    base()
    z = TOP
    radii, highs, counts = (2.15, 1.78, 1.42, 1.08, 0.76), (0.74, 0.68, 0.62, 0.56, 0.5), (24, 20, 16, 12, 9)
    for i in range(5):
        r, h, n = radii[i], highs[i], counts[i]
        late = {"move": "screw", "from_": 2.6 + i * 0.5, "at_": 0.12 + i * 0.09, "over": 0.26}
        add(cad(f"storey{i}"), "storey", "stone", (0, 0.35, z), smooth=True, **late)
        add(cone(r - 0.34, r - 0.34, h - 0.08, 32), "inside", "darkwood", (0, 0.35, z), **late)
        for k in range(n):
            if k % 3 == 2:
                continue
            a = 2 * pi * k / n
            add(box(0.1, 0.03, h * 0.3, 0), "window", "glow", ((r - 0.33) * sin(a), 0.35 - (r - 0.33) * cos(a), z + 0.06), (0, 0, degrees(a)), move="rise", from_=late["from_"], at_=late["at_"], over=late["over"])
        if i < 4:
            for k in range(n // 2):  # banners in the colours of every quarter
                a = 2 * pi * (k + 0.5) / (n // 2)
                add(box(0.13, 0.02, h * 0.42, 0), "banner", ("cloth", "wax", "brass", "copper")[(k + i) % 4], ((r + 0.08) * sin(a), 0.35 - (r + 0.08) * cos(a), z + h * 0.5), (0, 0, degrees(a)), **{"move": "drop", "from_": 4, "at_": 0.62 + i * 0.03 + 0.004 * k, "over": 0.14})
        z += h
    # The top is never finished: columns, and a crane still at work.
    for i in range(7):
        a = 2 * pi * i / 9
        add(cone(0.05, 0.045, 0.24 + 0.07 * i, 10), "column", "stone", (0.5 * cos(a), 0.35 + 0.5 * sin(a), z), **{"move": "drop", "from_": 4, "at_": 0.66 + i * 0.015, "over": 0.14})
    crane = {"spin": 0.22, "move": "drop", "from_": 5, "at_": 0.78, "over": 0.16}
    for a, b, r in (((0, 0, 0), (0, 0, 0.95), 0.045), ((-0.35, 0, 0.78), (1.15, 0, 1.12), 0.035), ((0, 0, 0.95), (1.1, 0, 1.1), 0.012), ((1.1, 0, 1.1), (1.1, 0, 0.45), 0.01)):
        add(rod(a, b, r), "crane", "darkwood", (0, 0.35, z), **crane)
    add(solid(lambda bm: bmesh.ops.create_cube(bm, size=0.2, matrix=Matrix.Translation((1.1, 0, 0.36)))), "load", "stone", (0, 0.35, z), **crane)
    # The bazaar: every stall stands by itself.
    for i in range(15):
        a = radians(-90 + (i - 7) * 19)
        x, y, t, turn = 2.92 * cos(a), 0.05 + 2.92 * sin(a), 0.5 + (i * 7 % 15) * 0.018, degrees(a) + 90
        out, side = Vector((cos(a), sin(a), 0)), Vector((-sin(a), cos(a), 0))
        add(box(0.46, 0.26, 0.17), "table", "darkwood", (x, y, TOP), (0, 0, turn), **rise(t, 0.14, 1.4))
        for s in (-1, 1):
            p = Vector((x, y, TOP)) + side * 0.24 * s + out * 0.1
            add(cone(0.014, 0.014, 0.5, 6), "post", "darkwood", p, **rise(t, 0.14, 1.4))
        add(prism(0.58, 0.46, 0.17), "awning", ("cloth", "wax", "stone")[i % 3], (x, y, TOP + 0.47), (0, 0, turn), **{"move": "drop", "from_": 4, "at_": t + 0.1, "over": 0.14})
        for k in range(4):
            p = Vector((x, y, TOP + 0.17)) + side * (-0.165 + k * 0.11)
            add(dome(0.045), "goods", ("glow", "brass", "wax", "copper")[(i + k) % 4], p, **{"move": "drop", "from_": 4, "at_": t + 0.12, "over": 0.12})
    for i in range(6):
        a = radians(-90 + (i - 2.5) * 38)
        palm(2.52 * cos(a), 0.12 + 2.52 * sin(a), 0.56 + i * 0.02, 0.62)


def forgekey():
    """A forge in a volcano. The key is pulled out of the fire."""
    base()
    from mathutils import noise
    steps, around = 16, 56

    def slope(u, a, lift=0.0):  # u from the foot to the rim
        r = 2.75 - 2.02 * u ** 0.72
        bump = noise.noise(Vector((cos(a) * 1.7, sin(a) * 1.7, u * 2.2))) * 0.3 * (1 - u * 0.7) + 0.09 * noise.noise(Vector((cos(a) * 6, sin(a) * 6, u * 7)))
        r += bump + lift
        return Vector((r * cos(a), r * sin(a), 2.15 * u ** 1.25))

    def mountain(bm):
        rows = [[bm.verts.new(slope(i / steps, 2 * pi * k / around)) for k in range(around)] for i in range(steps + 1)]
        for r, z in ((0.5, 2.0), (0.46, 1.6)):
            rows.append([bm.verts.new((r * cos(2 * pi * k / around), r * sin(2 * pi * k / around), z)) for k in range(around)])
        for a, b in zip(rows, rows[1:]):
            for k in range(around):
                bm.faces.new((a[k], a[(k + 1) % around], b[(k + 1) % around], b[k]))
    grow = {"move": "rise", "from_": 3.2, "at_": 0.1, "over": 0.34}
    add(solid(mountain), "mountain", "rock", (0, 0.45, TOP), **grow)
    add(cone(0.5, 0.5, 0.04, 28), "lava", "glow", (0, 0.45, TOP + 1.8), **grow)
    for start, wide in ((-1.95, 0.085), (-0.9, 0.06), (3.5, 0.07)):
        def stream(bm, start=start, wide=wide):
            rows = []
            for i in range(steps * 2 + 1):
                u = 1 - i / (steps * 2) * 0.94
                a = start + 0.16 * sin(u * 9) + 0.05 * sin(u * 23)
                half = wide * (0.6 + 0.9 * (1 - u)) / max(0.7, slope(u, a).xy.length)
                rows.append([bm.verts.new(slope(u, a + s * half, 0.035)) for s in (-1, 1)])
            for a, b in zip(rows, rows[1:]):
                bm.faces.new((b[0], b[1], a[1], a[0]))
        add(solid(stream), "stream", "glow", (0, 0.45, TOP + 0.012), **grow)
    add(cad("key"), "key", "brass", (0, 0.45, TOP + 1.86), (0, 0, -20), smooth=True, **{"move": "screw", "from_": 3.6, "at_": 0.56, "over": 0.36})
    # The workshop at the foot, with the anvil outside.
    add(box(1.5, 0.95, 0.1), "yard", "stone", (0, -2.55, TOP), **rise(0.3, 0.2, 1.4))
    add(cone(0.24, 0.2, 0.26, 12), "block", "darkwood", (0, -2.62, TOP + 0.1), **rise(0.4, 0.18, 1.4))
    add(cad("anvil"), "anvil", "iron", (0, -2.62, TOP + 0.36), **{"move": "drop", "from_": 4, "at_": 0.54, "over": 0.16})
    add(box(0.5, 0.07, 0.035, 0), "ingot", "glow", (0.02, -2.62, TOP + 0.88), **{"move": "drop", "from_": 4, "at_": 0.62, "over": 0.14})
    def hammer(bm):
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, 0.09)) @ Matrix.Diagonal((0.2, 0.2, 0.3, 1)))
        bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.032, radius2=0.032, depth=1.2, matrix=Matrix.Translation((0.55, 0, 0.12)) @ Matrix.Rotation(pi / 2, 4, "Y"))
    def swing(bm):
        hammer(bm)
        bmesh.ops.translate(bm, verts=bm.verts[:], vec=(-1.05, 0, 0))
    add(solid(swing), "hammer", "iron", (1.05, -2.62, TOP + 0.99), (0, 0, 0), move="turn", axis="y", from_=80, at_=0.76, over=0.2)
    add(box(0.16, 0.3, 1.1), "post", "darkwood", (1.06, -2.62, TOP), **rise(0.42, 0.18, 1.6))
    for s, x, y, turn in ((-1, -1.75, -2.0, -40), (1, 2.05, -1.75, 48)):
        late = rise(0.34 + 0.05 * s, 0.22, 2)
        spot = Vector((x, y, TOP))
        way, side = Vector((cos(radians(turn)), sin(radians(turn)), 0)), Vector((sin(radians(turn)), -cos(radians(turn)), 0))
        add(box(0.95, 0.62, 0.55), "shop", "stone", spot, (0, 0, turn), **late)
        for k in (-1, 0, 1):
            window(spot + way * 0.28 * k + side * 0.31 + Vector((0, 0, 0.12)), turn, w=0.15, h=0.26, **late)
        add(prism(1.08, 0.78, 0.34), "roof", "copper", spot + Vector((0, 0, 0.55)), (0, 0, turn), **{"move": "drop", "from_": 4, "at_": 0.58, "over": 0.16})
        for k in (-1, 1):
            p = spot + way * 0.3 * k - side * 0.12 + Vector((0, 0, 0.5))
            add(cone(0.1, 0.075, 0.85, 12), "chimney", "rock", p, **{"move": "screw", "from_": 2.4, "at_": 0.6, "over": 0.18})
            add(cone(0.05, 0.05, 0.02, 10), "ember", "glow", p + Vector((0, 0, 0.85)), **{"move": "screw", "from_": 2.4, "at_": 0.6, "over": 0.18})
    for i in range(9):
        a = radians(20 + i * 17.5)
        palm(3.06 * cos(a), 3.06 * sin(a), 0.5 + 0.03 * i, random.uniform(0.5, 0.75))


def ensuretech():
    """Five houses, five bridges and one shared hall, all under one umbrella."""
    base()
    for i, r in enumerate((1.5, 1.3)):
        add(cone(r, r, 0.12, 40), "step", "stone", (0, 0, TOP + i * 0.12), **{"move": "screw", "from_": 1.6, "at_": 0.08 + i * 0.03, "over": 0.2})
    z = TOP + 0.24
    hall = {"move": "screw", "from_": 2.6, "at_": 0.14, "over": 0.24}
    add(cad("rotunda"), "rotunda", "stone", (0, 0, z), smooth=True, **hall)
    add(cone(0.6, 0.6, 1.0, 20), "record", "glow", (0, 0, z), **rise(0.14, 0.24, 2.6))
    add(cad("lantern"), "lantern", "stone", (0, 0, z + 1.15), smooth=True, **{**hall, "from_": 3.2, "at_": 0.22})
    add(cone(0.34, 0.34, 0.62, 16), "record", "glow", (0, 0, z + 1.15), **rise(0.22, 0.24, 3.2))
    add(dome(0.64, 0.7), "dome", "copper", (0, 0, z + 1.85), smooth=True, **{**hall, "from_": 3.6, "at_": 0.3})
    # Brokers, administrators, insurers, employers and HR teams: a house each.
    for i in range(5):
        a = radians(-54 + 72 * i)
        turn, t = degrees(a) + 90, 0.24 + i * 0.045
        out, side = Vector((cos(a), sin(a), 0)), Vector((-sin(a), cos(a), 0))
        spot = out * 2.75 + Vector((0, 0, TOP))
        tall = (1.45, 1.75, 1.95, 1.65, 1.45)[i]
        late = rise(t, 0.22, 2.6)
        add(box(0.92, 0.82, 0.12), "plinth", "stone", spot, (0, 0, turn), **late)
        add(box(0.72, 0.62, tall), "house", "stone", spot + Vector((0, 0, 0.12)), (0, 0, turn), **late)
        add(box(0.82, 0.72, 0.1), "cornice", "brass", spot + Vector((0, 0, tall + 0.1)), (0, 0, turn), **late)
        for k in range(int((tall - 0.2) / 0.32)):
            for j in (-1, 0, 1):
                for face in (1, -1):
                    if face < 0 and k < 2 and j == 0:
                        continue  # the bridge arrives here
                    window(spot + side * 0.2 * j + out * 0.31 * face + Vector((0, 0, 0.3 + k * 0.32)), turn, w=0.09, h=0.18, **late)
        top = spot + Vector((0, 0, tall + 0.2))
        roof = {"move": "drop", "from_": 5, "at_": t + 0.2, "over": 0.15}
        if i == 0:
            add(prism(0.82, 0.74, 0.42), "roof", "copper", top, (0, 0, turn), **roof)
        elif i == 1:
            add(dome(0.33, 0.9), "roof", "copper", top, smooth=True, **roof)
        elif i == 2:
            add(cone(0.5, 0.02, 0.8, 4), "roof", "copper", top, (0, 0, turn + 45), **roof)
        elif i == 3:
            for s in (-1, 1):
                add(cone(0.17, 0.01, 0.55, 14), "roof", "copper", top + side * 0.18 * s, smooth=True, **roof)
        else:
            add(box(0.5, 0.42, 0.24), "roof", "stone", top, (0, 0, turn), **roof)
            add(cone(0.24, 0.02, 0.36, 8), "roof", "copper", top + Vector((0, 0, 0.24)), **roof)
        # The bridges fall into place one by one, towards the middle.
        add(cad("viaduct"), "viaduct", "stone", out * 2.44 + Vector((0, 0, TOP)), (0, 0, degrees(a) + 180), move="turn", axis="y", from_=-88, at_=0.42 + i * 0.045, over=0.16, grow=1)
        for k in range(4):
            p = out * (1.18 + k * 0.32) + Vector((0, 0, TOP + 0.9))
            for s in (-1, 1):
                add(cone(0.02, 0.02, 0.1, 6), "lamp", "glow", p + side * 0.145 * s, **{"move": "drop", "from_": 3, "at_": 0.62 + i * 0.02, "over": 0.12})
        b = a + radians(36)
        for k in (-1, 0, 1):
            c = b + k * 0.16
            add(cone(0.15, 0.02, 0.5 + 0.12 * (k == 0), 9), "tree", "copper", (2.95 * cos(c), 2.95 * sin(c), TOP), **{"move": "screw", "from_": 1.6, "at_": 0.5 + i * 0.02, "over": 0.15})
    # The umbrella: a mast, eight panels that open, and a ring of lanterns and files.
    apex, reach, panels = TOP + 4.9, 2.75, 10
    add(cone(0.075, 0.06, apex - z - 1.9, 14), "mast", "brass", (0, 0, z + 2.2), smooth=True, **{"move": "rise", "from_": 4.4, "at_": 0.44, "over": 0.2})
    half = pi / panels

    def drop(r, a):  # the cloth sags a little between the ribs
        u = r / reach
        return -1.25 * u ** 1.9 - 0.1 * u * (1 - (a / half) ** 2)

    def panel(bm):
        rows, thick = 9, 0.045
        sides = []
        for under in (0, 1):
            grid = []
            for i in range(1, rows + 1):
                r = reach * i / rows
                grid.append([bm.verts.new((r * cos(a), r * sin(a), drop(r, a) - under * thick)) for a in [half * (k / 4 - 1) for k in range(9)]])
            tip = bm.verts.new((0, 0, -under * thick))
            way = (lambda f: tuple(reversed(f))) if under else (lambda f: f)
            for p, q in zip(grid, grid[1:]):
                for k in range(8):
                    bm.faces.new(way((p[k], q[k], q[k + 1], p[k + 1])))
            for k in range(8):
                bm.faces.new(way((tip, grid[0][k], grid[0][k + 1])))
            sides.append(grid[-1])
        for k in range(8):  # the hem closes the cloth
            bm.faces.new((sides[0][k], sides[1][k], sides[1][k + 1], sides[0][k + 1]))
    cloth = solid(panel)
    def rib(bm):
        pts = [Vector((reach * i / 9 * 1.01, 0, drop(reach * i / 9, half) + 0.015)) for i in range(10)]
        for p, q in zip(pts, pts[1:]):
            bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.026, radius2=0.026, depth=(q - p).length, matrix=Matrix.Translation((p + q) / 2) @ Vector((0, 0, 1)).rotation_difference(q - p).to_matrix().to_4x4())
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=0.055, matrix=Matrix.Translation(pts[-1]))
    ribs = solid(rib)
    for i in range(panels):
        late = {"axis": "y", "move": "turn", "from_": 58, "at_": 0.68 + 0.004 * (i % 2), "over": 0.26, "grow": 1}
        add(cloth.copy(), "canopy", ("cloth", "stone")[i % 2], (0, 0, apex), (0, 0, i * 360 / panels), smooth=True, **late)
        add(ribs.copy(), "rib", "brass", (0, 0, apex), (0, 0, (i + 0.5) * 360 / panels), smooth=True, **late)
    add(lathe([(0.16, 0), (0.1, 0.08), (0.05, 0.12), (0.045, 0.3), (0.09, 0.36), (0.05, 0.44), (0.004, 0.62)], 18), "finial", "brass", (0, 0, apex - 0.02), smooth=True, **{"move": "rise", "from_": 4.4, "at_": 0.44, "over": 0.2})
    ring = {"spin": 0.16, "move": "rise", "from_": -3.5, "at_": 0.74, "over": 0.2}
    level = TOP + 3.15
    add(cad("ring_a"), "ring", "brass", (0, 0, level), smooth=True, **ring)
    for i in range(12):
        a = 2 * pi * i / 12
        at = Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((1.56, 0, 0))
        add(solid(lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=0.008, radius2=0.008, depth=0.34, matrix=at @ Matrix.Translation((0, 0, -0.2)))), "string", "brass", (0, 0, level), **ring)
        if i % 2:
            add(solid(lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.06, radius2=0.075, depth=0.16, matrix=at @ Matrix.Translation((0, 0, -0.42)))), "lantern", "glow", (0, 0, level), **ring)
        else:  # a sheet of records, with its seal
            add(solid(lambda bm: bmesh.ops.create_cube(bm, size=1, matrix=at @ Matrix.Translation((0, 0, -0.54)) @ Matrix.Diagonal((0.02, 0.27, 0.36, 1)))), "sheet", "stone", (0, 0, level), **ring)
            add(solid(lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=0.05, radius2=0.05, depth=0.05, matrix=at @ Matrix.Translation((0, 0.06, -0.65)) @ Matrix.Rotation(pi / 2, 4, "Y"))), "seal", "wax", (0, 0, level), **ring)
    for i in range(5):  # struts from the mast to the ring
        a = 2 * pi * i / 5
        add(solid(lambda bm: bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.014, radius2=0.014, depth=1.5, matrix=Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((0.78, 0, 0)) @ Matrix.Rotation(pi / 2, 4, "Y"))), "strut", "brass", (0, 0, level), **ring)


def sky():
    """The armillary that lights the table: three rings round three suns."""
    for i, name in enumerate(("ring_a", "ring_b", "ring_c")):
        add(cad(name), f"ring{i}", ("brass", "copper", "brass")[i], (0, 0, 0), smooth=True)


def gears():
    for z in (12, 18, 24, 36, 48):
        add(cad(f"gear{z}"), f"gear{z}", "brass" if z in (12, 24, 48) else "iron", (z * 0.6, 0, 0), smooth=True)
    add(cad("ratchet"), "ratchet", "copper", (0, 0, 0), smooth=True)


def chart():
    """The land in layers, coloured by one picture taken from straight above."""
    from bpy_extras.object_utils import world_to_camera_view  # noqa: F401
    west, east, south, north = -34, 34, -14, 20
    layers = json.loads((PARTS / "layers.json").read_text())
    plates = []
    for i, layer in enumerate(layers):
        curve = bpy.data.curves.new("land", "CURVE")
        curve.dimensions, curve.fill_mode = "2D", "BOTH"
        curve.extrude, curve.bevel_depth, curve.bevel_resolution = 0.075, 0.018, 0
        for polygon in layer:
            for ring in polygon:
                spline = curve.splines.new("POLY")
                spline.points.add(len(ring) - 1)
                for p, (x, y) in zip(spline.points, ring):
                    p.co = (x, y, 0, 1)
                spline.use_cyclic_u = True
        obj = bpy.data.objects.new("land", curve)
        scene.collection.objects.link(obj)
        obj.location.z = 0.07 + i * 0.15
        mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(obj)
        plates.append(add(mesh, f"land{i}", ("darkwood", "wood", "wood", "stone")[i], (0, 0, 0.07 + i * 0.15)))
    sea = add(solid(lambda bm: bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5, matrix=Matrix.Translation(((west + east) / 2, (south + north) / 2, 0)) @ Matrix.Diagonal((east - west, north - south, 1, 1)))), "sea", "wood")
    for obj in (*plates, sea):
        uv = obj.data.uv_layers.new(name="map") if not obj.data.uv_layers else obj.data.uv_layers[0]
        for loop in obj.data.loops:
            p = obj.data.vertices[loop.vertex_index].co
            uv.data[loop.index].uv = ((p.x - west) / (east - west), (p.y - south) / (north - south))
    m = surface("darkwood").copy()
    m.name = "sea"
    n, link = m.node_tree.nodes, m.node_tree.links
    picture = n.new("ShaderNodeTexImage")
    picture.image = bpy.data.images.load(str(PARTS / "sea.png"))
    link.new(picture.outputs[0], next(x for x in n if x.bl_idname == "ShaderNodeMix" and x.blend_type == "MIX").inputs["A"])
    sea.data.materials[0] = m
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.location = ((west + east) / 2, (south + north) / 2, 20)
    cam.data.type, cam.data.ortho_scale = "ORTHO", east - west
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 4096, 2048
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "Standard"
    image = OUT / "chart.png"
    scene.render.filepath = str(image)
    bpy.ops.render.render(write_still=True)
    done = finished("land", bpy.data.images.load(str(image)), 0, 0.6)
    water = finished("sea", done.node_tree.nodes["Image Texture"].image, 0, 0.35)
    for obj in plates:
        obj.data.materials[0] = done
    sea.data.materials[0] = water


# ---------------------------------------------------------------- bake and export
def finished(name, image, metal, rough):
    m = bpy.data.materials.new(name + "_done")
    m.use_nodes = True
    shader = m.node_tree.nodes["Principled BSDF"]
    shader.inputs["Metallic"].default_value, shader.inputs["Roughness"].default_value = metal, rough
    tex = m.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    m.node_tree.links.new(tex.outputs[0], shader.inputs["Base Color"])
    return m


def bake(size):
    objects = [o for o in scene.objects if o.type == "MESH" and not o.data.materials[0].name.startswith("glow")]
    image = bpy.data.images.new(NAME, size, size)
    for m in {o.data.materials[0] for o in objects}:
        node = m.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        m.node_tree.nodes.active = node
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=radians(66), island_margin=0.0006, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(margin=0.0008, rotate=True)
    bpy.ops.object.mode_set(mode="OBJECT")
    # One joined copy bakes in one pass, many times faster than piece by piece.
    bpy.ops.object.duplicate()
    bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
    bpy.ops.object.join()
    whole = bpy.context.view_layer.objects.active
    for o in objects:
        o.hide_render = True
    bpy.ops.object.bake(type="EMIT", margin=3, use_clear=True)
    bpy.data.objects.remove(whole)
    image.filepath_raw = str(OUT / f"{NAME}.png")
    image.file_format = "PNG"
    image.save()
    ready = {}
    for o in scene.objects:
        if o.type != "MESH":
            continue
        kind = o.data.materials[0].name
        if kind == "glow":
            continue
        ready.setdefault(kind, finished(kind, image, *SURFACES[kind][3:5]))
        o.data.materials[0] = ready[kind]


globals()[NAME]()
if NAME != "chart":
    bake(1024 if NAME in ("gears", "sky") else 2048)
bpy.ops.export_scene.gltf(
    filepath=str(OUT / f"{NAME}.glb"), export_format="GLB", export_extras=True, export_apply=False,
    export_image_format="WEBP", export_image_quality=82, export_animations=False, export_cameras=False, export_lights=False,
)
tris = sum(len(p.vertices) - 2 for o in scene.objects if o.type == "MESH" for p in o.data.polygons)
print("MADE", NAME, len([o for o in scene.objects]), "objects", tris, "triangles", (OUT / f"{NAME}.glb").stat().st_size // 1000, "kB")
