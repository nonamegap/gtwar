# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Rebberge: teilt die Rebflaechen aus OSM in Parzellen und legt Zeilen in Falllinie hinein. Eine Zeile besteht aus Stuecken von hoechstens 6 m."""
import math
import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import LineString, box

ROW, PIECE, PW, PH = 2.3, 6.0, 74, 118  # Zeilenabstand, Stuecklaenge, Parzelle


def rnd(i, j, k=0): v = math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5; return v - math.floor(v)


def rows(tile, polys, block, ground, height):
    """tile = Kachel, block = was frei bleibt, ground(x, y) = Hoehe an einem Punkt (fuer die Richtung), height(X, Y) = Hoehen im Feld. Liefert [x0, y0, z0, x1, y1, z1, Sorte]."""
    out = []
    area = [p.intersection(tile.buffer(-.5)) for p in polys if p.intersects(tile)]
    if not area: return np.zeros((0, 7), np.float32), shapely.Polygon()
    area = shapely.union_all(area).difference(block)
    if area.is_empty: return np.zeros((0, 7), np.float32), area
    shapely.prepare(area); x0, y0, x1, y1 = area.bounds
    for i in range(math.floor(x0 / PW), math.floor(x1 / PW) + 1):
        for j in range(math.floor(y0 / PH), math.floor(y1 / PH) + 1):
            cell = box(i * PW, j * PH, i * PW + PW, j * PH + PH)
            if not area.intersects(cell) or rnd(i, j) < .06: continue  # hier und da liegt eine Parzelle brach
            cx, cy = (i + .5) * PW, (j + .5) * PH; g = [(ground(cx + a, cy + b) - ground(cx - a, cy - b)) / 40 for a, b in ((20, 0), (0, 20))]; ang = math.degrees(math.atan2(g[1], g[0])) if math.hypot(*g) > .03 else 62 + 20 * rnd(i, j, 1)
            ang = round(ang / 7.5) * 7.5; zone = area.intersection(cell.buffer(-1.4, join_style='mitre'))
            if zone.area < 60: continue
            turned = affinity.rotate(zone, -ang, origin=(0, 0)); a, b, c, d = turned.bounds; Y = np.arange(math.ceil(b / ROW) * ROW, d, ROW); lines = shapely.linestrings(np.stack([np.c_[np.full(len(Y), a - 1), Y], np.c_[np.full(len(Y), c + 1), Y]], 1)); r = math.radians(ang); co, si = math.cos(r), math.sin(r); kind = int(rnd(i, j, 2) * 3)
            for q in shapely.get_parts(shapely.intersection(lines, turned)):
                if q.geom_type != 'LineString' or q.length < 3: continue
                n = max(1, math.ceil(q.length / PIECE)); X = np.linspace(q.coords[0][0], q.coords[-1][0], n + 1); y = q.coords[0][1]; W = np.c_[X * co - y * si, X * si + y * co]; out += [(*W[k], *W[k + 1], kind) for k in range(n)]
    if not out: return np.zeros((0, 7), np.float32), area
    A = np.array(out); za, zb = height(A[:, 0], A[:, 1]), height(A[:, 2], A[:, 3]); return np.c_[A[:, 0], za, -A[:, 1], A[:, 2], zb, -A[:, 3], A[:, 4]].astype(np.float32), area
