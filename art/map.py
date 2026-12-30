"""Joins the parts written by map.mjs into the picture on the three-body page.

    python art/map.py <out.png> <part.json>...
"""
import json
import sys

import numpy as np
from PIL import Image

rows = sorted((r for f in sys.argv[2:] for r in json.load(open(f))), key=lambda r: r[0])
quarter = np.array([r[1] for r in rows], dtype=np.float32)  # row, column, (who, when)
colours = np.array([[255, 122, 69], [150, 110, 255], [255, 214, 70]], dtype=np.float32)


def paint(part, mirrored):
    who = part[..., 0].astype(int)
    if mirrored:  # left and right swap the two resting bodies
        who = np.where(who == 0, 1, np.where(who == 1, 0, who))
    light = 0.16 + 0.84 * np.exp(-part[..., 1] / 16)
    return np.where(who[..., None] < 0, np.array([10, 7, 20], np.float32), colours[who.clip(0)] * light[..., None])


top = np.concatenate([paint(quarter, True)[:, ::-1], paint(quarter, False)], axis=1)[::-1]
Image.fromarray(np.concatenate([top, top[::-1]]).round().astype(np.uint8)).save(sys.argv[1], optimize=True)
