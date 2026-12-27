# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""LoD2-CityGML -> ein Dreiecksnetz mit Fassaden-Attributen, dazu Grundrisse fuer die Kollision."""
import zlib
import xml.etree.ElementTree as ET
import math
import numpy as np
import shapely
from shapely.geometry import Polygon

G = '{http://www.opengis.net/gml}'; B = '{http://www.opengis.net/citygml/building/1.0}'
PLASTER = [(250, 226, 170), (244, 196, 104), (240, 164, 122), (252, 240, 214), (170, 206, 178), (160, 196, 220), (222, 122, 88), (250, 214, 122), (240, 184, 172), (206, 218, 160), (255, 248, 232), (236, 150, 96)]
TILES = [(204, 88, 52), (188, 74, 46), (218, 106, 64), (168, 66, 46), (128, 72, 60), (198, 96, 70)]
FLAT = [(160, 156, 148), (144, 146, 150), (176, 168, 154)]
HALL = [(214, 222, 228), (150, 186, 208), (232, 220, 190), (184, 200, 190)]
TRIM = (244, 238, 226)
# Flaechenarten im Spiel: 0 Ziegeldach, 1 Flachdach, 2 Wohnwand, 3 Laden im Erdgeschoss, 4 Halle, 5 Garage, 6 blank
SMALL = {'2463', '2723', '2513', '2523'}; SHOP = {'1123', '2050', '2020', '1122', '2010', '2081'}; WORK = {'2112', '2140', '2120', '2143', '2111', '1131', '2513'}


class Mesh:
    def __init__(self): self.pos, self.nor, self.col, self.uv, self.wall = [], [], [], [], []
    cuts = ()

    def open(self, pg, P, o, u, v):
        """Schneidet Durchfahrten aus einer senkrechten Wand."""
        s = P @ u; a, b = P[s.argmin(), :2], P[s.argmax(), :2]
        if np.hypot(*(b - a)) < .3: return pg
        l = shapely.LineString([a, b])
        for q in self.cuts:
            if not l.intersects(q['cut']): continue
            g = l.intersection(q['cut'])
            if g.length < .3: continue
            c = shapely.get_coordinates(g); w = (np.c_[c, np.zeros(len(c))] - [o[0], o[1], 0]) @ u; z0, z1 = sorted(((q['top'] - 9 - o[2]) * v[2], (q['top'] - o[2]) * v[2])); pg = pg.difference(shapely.box(w.min(), z0, w.max(), z1))
        return pg

    def poly(self, rings, color, kind, base, eave, seed, gable=0):
        """gable: Meter, um die der Giebel in der Mitte ueber die Traufe steigt (steckt als Bruchteil in der Art)."""
        P = rings[0]; n = np.zeros(3); Q = np.roll(P, -1, 0)
        n[0] = ((P[:, 1] - Q[:, 1]) * (P[:, 2] + Q[:, 2])).sum(); n[1] = ((P[:, 2] - Q[:, 2]) * (P[:, 0] + Q[:, 0])).sum(); n[2] = ((P[:, 0] - Q[:, 0]) * (P[:, 1] + Q[:, 1])).sum()
        L = np.linalg.norm(n)
        if L < 1e-3: return
        n /= L
        u = np.array([-n[1], n[0], 0.0]); lu = np.linalg.norm(u)
        u = u / lu if lu > 1e-3 else np.array([1.0, 0, 0])
        v = np.cross(n, u); o = P.mean(0)
        try:
            pg = Polygon((rings[0] - o) @ np.c_[u, v], [(r - o) @ np.c_[u, v] for r in rings[1:] if len(r) > 2])
            if not pg.is_valid: pg = shapely.make_valid(pg)
            if self.cuts and kind >= 2 and abs(n[2]) < .1: pg = self.open(pg, P, o, u, v)
            tri = shapely.get_parts(shapely.constrained_delaunay_triangles(pg))
        except Exception: return
        if not len(tri): return
        c = shapely.get_coordinates(tri).reshape(-1, 4, 2)[:, :3]
        a = (c[:, 1, 0] - c[:, 0, 0]) * (c[:, 2, 1] - c[:, 0, 1]) - (c[:, 2, 0] - c[:, 0, 0]) * (c[:, 1, 1] - c[:, 0, 1])
        c[a < 0] = c[a < 0][:, ::-1]; c = c[np.abs(a) > 1e-4].reshape(-1, 2)
        if not len(c): return
        X = o + c[:, :1] * u + c[:, 1:] * v
        us = X @ u; us -= ((P @ u).min()); vs = X[:, 2] - base if kind >= 2 else X @ v
        self.pos.append(X); self.nor.append(np.tile(n, (len(X), 1))); self.col.append(np.tile(color, (len(X), 1)))
        self.uv.append(np.c_[us, vs]); self.wall.append(np.tile([np.ptp(P @ u), max(eave - base, 0), seed, kind + min(max(gable, 0), 11.5) / 25], (len(X), 1)))
    def arrays(self):
        return [np.concatenate(x) for x in (self.pos, self.nor, self.col, self.uv, self.wall)]


def rings_of(s, off):
    for pg in s.iter(G + 'Polygon'):
        out = []
        for r in pg.iter(G + 'posList'):
            a = np.array(r.text.split(), float).reshape(-1, 3) - off
            if len(a) > 3: out.append(a[:-1])
        if out: yield out


def seed_of(s): return (zlib.crc32(s.encode()) % 9973) / 9973


def pierce(edges, cuts):
    """Kanten an Durchfahrten: ueber der Oeffnung bleibt die Wand stehen, darunter ist frei."""
    out = []
    for e in edges:
        l = shapely.LineString([e[:2], e[2:4]]); hit = [(q, l.intersection(q['cut'])) for q in cuts if e[4] < q['top'] - 1 and l.intersects(q['cut'])]; hit = [(q, g) for q, g in hit if g.geom_type == 'LineString' and g.length > .3]
        if not hit: out.append(e); continue
        q, g = hit[0]; rest = l.difference(q['cut'].buffer(.01)); out += pierce([(*r.coords[0], *r.coords[-1], e[4], e[5]) for r in shapely.get_parts(rest) if r.length > .05], cuts[1:] if len(cuts) > 1 else [])
        if e[5] > q['top']: out.append((*g.coords[0], *g.coords[-1], q['top'], e[5]))
    return out


def footprint_edges(pg, base, top):
    out = []
    for p in shapely.get_parts(pg):
        if p.geom_type != 'Polygon': continue
        for r in [p.exterior, *p.interiors]:
            c = np.array(r.simplify(0.05).coords)
            out += [(*c[i], *c[i + 1], base, top) for i in range(len(c) - 1)]
    return out


def parse(xml, off):
    """CityGML -> Liste der Baukoerper (noch ohne Netz), damit Nachbarn auch ueber Kachelgrenzen bekannt sind."""
    out = []
    for nr, b in enumerate(ET.fromstring(xml).iter(B + 'Building') if xml else []):
        fn = (b.findtext(B + 'function') or '').split('_'); grp, code = fn[0], fn[-1]
        if grp == '53001': continue  # Bruecken kommen aus OSM
        seed = seed_of(b.get(G + 'id', '')); parts = [p.find(B + 'BuildingPart') for p in b.findall(B + 'consistsOfBuildingPart')] or [b]
        for p in parts:
            S = {k: [] for k in ('GroundSurface', 'WallSurface', 'RoofSurface')}
            for bb in p.findall(B + 'boundedBy'):
                for s in bb:
                    k = s.tag.replace(B, '')
                    if k in S: S[k] += list(rings_of(s, off))
            if not S['RoofSurface']: continue
            zs = np.concatenate([r[0][:, 2] for r in S['RoofSurface']]); eave, top = float(zs.min()), float(zs.max())
            gz = [r[0][:, 2].min() for r in S['GroundSurface']]; base = float(min(gz)) if gz else eave - 3
            fp = shapely.union_all([Polygon(r[0][:, :2]).buffer(0) for r in (S['GroundSurface'] or S['RoofSurface'])])
            if fp.area < 2 or top - base < 0.8: continue
            out.append(dict(nr=nr, code=code, seed=seed, wall=S['WallSurface'], roof=S['RoofSurface'], eave=eave, top=top, base=base, fp=fp))
    return out


def overhang(ring, busy, eave=0.6, gable=0.45):
    """Schiebt freie Dachkanten in der Dachebene nach aussen. busy(punkt, hoehe): steht dort ein Haus im Weg? Liefert (neuer Ring, freie Kanten)."""
    keep = [i for i in range(len(ring)) if np.linalg.norm(ring[i, :2] - ring[i - 1, :2]) > .02]; P = ring[keep]; n = len(P)
    if n < 3: return ring, []
    c, *_ = np.linalg.lstsq(np.c_[P[:, :2] - P[0, :2], np.ones(n)], P[:, 2], rcond=None); z = lambda q: float((q - P[0, :2]) @ c[:2] + c[2])
    Q = np.roll(P, -1, 0); area = ((P[:, 0] - P[0, 0]) * (Q[:, 1] - P[0, 1]) - (Q[:, 0] - P[0, 0]) * (P[:, 1] - P[0, 1])).sum()
    if area <= 0.2 or np.hypot(*c[:2]) > 3: return ring, []
    d2 = Q[:, :2] - P[:, :2]; L = np.linalg.norm(d2, axis=1); t = d2 / L[:, None]; nor = np.c_[t[:, 1], -t[:, 0]]; off = np.zeros(n)
    for i in range(n):
        want = eave if abs(Q[i, 2] - P[i, 2]) / L[i] < .1 else gable
        if not any(busy(P[i, :2] + d2[i] * f + nor[i] * .12, P[i, 2] + (Q[i, 2] - P[i, 2]) * f) for f in (.08, .35, .65, .92)): off[i] = want
    if not off.any(): return ring, []
    out, edge = [], []
    for i in range(n):  # Ecke i liegt zwischen Kante i-1 und Kante i
        a, b = i - 1, i; cr = t[a][0] * t[b][1] - t[a][1] * t[b][0]; p = P[i, :2]; first = len(out)
        if abs(cr) < .05:
            pts = [p + nor[a] * off[a]] if abs(off[a] - off[b]) < 1e-6 else [p + nor[a] * off[a], p + nor[b] * off[b]]
        else:
            A = np.array([nor[a], nor[b]]); m = np.linalg.solve(A, off[[a, b]]); k = np.linalg.norm(m); pts = [p + m * min(1, 1.6 / k) if k > 0 else p]
        out += [np.array([*q, z(q)]) for q in pts]; edge.append((first, len(out) - 1))
    R = np.array(out); pg = Polygon(R[:, :2])
    if not pg.is_valid or pg.area < area / 2 * .98: return ring, []
    return R, [(R[edge[i][1]], R[edge[(i + 1) % n][0]]) for i in range(n) if off[i]]


def roof_mesh(mesh, r, color, base, eave, seed, busy, small):
    T, dz = 0.2, np.array([0, 0, .05]); k = .5 if small else 1; R, free = overhang(r[0], busy, .6 * k, .45 * k)
    mesh.poly([R + dz, *[h + dz for h in r[1:]]], color, 0, base, eave, seed)
    if not free: return
    mesh.poly([(R + dz - [0, 0, T])[::-1]], TRIM, 6, base, eave, seed)
    for a, b in free: mesh.poly([np.array([a + dz - [0, 0, T], b + dz - [0, 0, T], b + dz, a + dz])], TRIM, 6, base, eave, seed)


def real_edges(p):
    """Kanten zum Anstossen nur dort, wo unten wirklich eine Wand steht. Frei stehende Daecher bleiben durchfahrbar."""
    low = [shapely.LineString(r[0][:, :2]) for r in p['wall'] if r[0][:, 2].min() < p['base'] + 2.2 and len(r[0]) > 1]; E = footprint_edges(p['fp'], p['base'], p['top'])
    if not low: return [], len(E)
    t = shapely.STRtree(low); keep = [e for e in E if len(t.query(shapely.Point((e[0] + e[2]) / 2, (e[1] + e[3]) / 2).buffer(.35), 'intersects'))]; return keep, len(E) - len(keep)


def modelled(pg, code, eave):
    """Wahrzeichen, die das Spiel selbst modelliert (game/js/wahrzeichen.js): 'block' = nur Kanten behalten, 'weg' = ganz weglassen."""
    c = pg.centroid; near = lambda x, z, r: math.hypot(c.x - x, c.y + z) < r
    if code == '2050' and near(1603, -1600, 45): return 'block'
    if near(1125, -565, 8) and code == '3012' and eave > 44: return 'block'
    if near(1125, -552, 6) and pg.area < 90: return 'weg'
    if near(-1727, -3474, 12): return 'weg'
    if near(-272, -77, 9): return 'weg' if code == '1610' else 'block'  # Zollpilz an der Grenze


ARC = (-162.31, 339.84, 19.26)  # Rundbau an der Hauptstrasse: Mittelpunkt und Radius


def dress(p):
    """Eigene Fassaden nach Fotos (Art 7..10 in game/js/materials.js): (Art, Putzfarbe, Kennzahl, Dach) oder None. Kennzahl .1 = mit rotem Obergeschoss, .5 = schlicht."""
    c = p['fp'].centroid; x, z, code, h = c.x, -c.y, p['code'], p['eave'] - p['base']
    if code == '2050' and -408 < x < -222 and -320 < z < -128: return 7, (232, 182, 88), .1 if h > 23.7 or 19 < h < 20.5 else .3 if h > 22 else .5, None
    if code == '1123' and -182 < x < -79 and -362 < z < -304: return 8, (203, 200, 193), .4, None
    if code == '2050' and -83 < x < -37 and -401 < z < -356: return 9, (233, 237, 240), .2, (222, 227, 231)
    if code == '2050' and math.hypot(x + 32, z + 476) < 15: return 10, (214, 210, 200), .6, None
    if math.hypot(x + 1115, z + 4116) < 9 and p['fp'].area > 12: return 2, (240, 228, 198), .5, (120, 84, 64)  # Gasthaus in Maerkt
    if math.hypot(x - 2681, z + 630) < 7: return 2, (243, 239, 229), .5, (126, 80, 60)  # Stapflehus
    if math.hypot(x - 2016, z + 3728) < 17 and code == '3041': return 2, (244, 240, 230), .5, (132, 80, 58)  # Kirche Oetlingen
    if code == '2140' and 200 < x < 292 and -420 < z < -340: return 4, (228, 219, 196), .5, None  # Kesselhaus


def settle(parts, all_parts, ground):
    """Hebt eingesunkene Haeuser an: Das Gebaeudemodell kennt nur eine Fusshoehe je Haus, das Gelaende liegt oft darueber.
    Grosse Haeuser behalten ihre Dachhoehe, ihre Fassade beginnt neu am tiefsten Punkt des Bodens; Garagen, Schuppen und zu niedrige Haeuser ruecken als Ganzes hoch."""
    fps = np.array([p['fp'] for p in all_parts], object); tree = shapely.STRtree(fps); info = []; group = {}
    for p in parts:
        r = shapely.get_parts(p['fp'].buffer(.8)); r = max(r, key=lambda q: q.area).exterior; q = shapely.get_coordinates(r.segmentize(1.5)); pt = shapely.points(q); busy = np.zeros(len(q), bool)
        for i in tree.query(r, 'intersects'):
            if fps[i] is not p['fp']: busy |= shapely.contains(fps[i], pt)
        z = np.sort(ground(q[:, 0], q[:, 1])); f = np.sort(ground(q[~busy, 0], q[~busy, 1])) if (~busy).sum() > 1 else None; info.append((z, f))
        if f is not None: k = (p['nr'], round(p['base'], 1)); group[k] = min(group.get(k, 1e9), f[0])
    out = []; n = [0, 0, 0]
    for p, (z, f) in zip(parts, info):
        own = f if f is not None else z; low = float(own[0]); p = dict(p); out.append(p)
        if low < p['base'] - .5: p['deep'] = p['base'] - low + .4; n[2] += 1
        if 'cut' in p or p['code'] == '1610' or modelled(p['fp'], p['code'], p['eave']) or dress(p): continue
        small = p['code'] in SMALL or p['eave'] - p['base'] < 2.4 or p['fp'].area < 28 and p['eave'] - p['base'] < 4.5
        if small: d = min(low + .8, float(np.percentile(own, 60))) - p['base']; lift = d if d > .12 else 0
        else:
            g = group.get((p['nr'], round(p['base'], 1)), low); low = g if low - g < 1.4 else low; d = low - p['base']; lift = 0
            if d > .12: p['base'] = low; n[0] += 1; lift = max(0, min(2.6, p['eave'] - p['base'] + d) - (p['eave'] - p['base']))
        if lift > 0:
            n[1] += 1; up = np.array([0, 0, lift])
            for k in ('wall', 'roof'): p[k] = [[q + up for q in r] for r in p[k]]
            for k in ('eave', 'top'): p[k] += lift
            if small: p['base'] += lift
            if 'tops' in p: p['tops'] = [t + lift for t in p['tops']]
    return out, n


def upper(rings, eave):
    """Traufe und Giebelhoehe einer einzelnen Wand: Haeuser haben Teile mit verschieden hohen Daechern."""
    P = rings[0]; Q = np.roll(P, -1, 0); d = Q[:, :2] - P[:, :2]; i = int(np.argmax(np.hypot(*d.T))); L = np.hypot(*d[i])
    if L < .5: return eave, 0
    u = P[:, :2] @ (d[i] / L); a, b = u.min(), u.max(); e = min(P[abs(u - a) < .08, 2].max(), P[abs(u - b) < .08, 2].max()); k = int(np.argmax(P[:, 2])); t = P[k, 2] - e
    return float(e), float(t) if t > 1 and .3 < (u[k] - a) / max(b - a, .1) < .7 else 0


def build(parts, all_parts, osm_buildings, shops, ground, cuts=()):
    """parts = Baukoerper dieser Kachel, all_parts = alle bekannten. Liefert (Mesh, Kanten, Grundrisse, Anzahl, einfache Koerper fuer die Ferne)."""
    mesh, edges, prints, far, seen = Mesh(), [], [], [], set(); mesh.cuts = list(cuts); shop_tree = shapely.STRtree(shops) if len(shops) else None
    fps = np.array([p['fp'] for p in all_parts], object); tree = shapely.STRtree(fps); tops = np.array([p['top'] for p in all_parts])
    def busy(q, z):
        hit = tree.query(shapely.Point(q), 'intersects'); return len(hit) > 0 and tops[hit].max() > z - .3
    for p in parts:
        seed, code, fp, base, eave, top = (p[k] for k in ('seed', 'code', 'fp', 'base', 'eave', 'top')); canopy = code == '1610'; mine = modelled(fp, code, eave)
        if mine: edges += real_edges(p)[0] if mine == 'block' else []; prints += [fp] * (mine == 'block'); seen.add(p['nr']); continue
        shop = code in SHOP or (shop_tree is not None and len(shop_tree.query(fp.buffer(3), 'intersects')) > 0)
        if canopy: kind = 6
        elif eave - base < 2.4 or (code in SMALL or fp.area < 28) and eave - base < 4.5: kind = 5 if code == '2463' else 4 if fp.area > 60 and eave - base > 2.4 else 6
        elif code in WORK or fp.area > 1500: kind = 4
        else: kind = 3 if shop else 2
        thin = fp.area / max(fp.length / 2, 1) < 1.6 and fp.length > 24 and eave - base < 7.5 and not any(fps[i] is not fp and fps[i].area > 60 for i in tree.query(fp.buffer(.2), 'intersects'))  # frei stehende Laermschutz- und Stuetzmauern
        if thin: kind = 6
        wc = (196, 190, 176) if thin else HALL[int(seed * 997) % len(HALL)] if kind == 4 else PLASTER[int(seed * 997) % len(PLASTER)]
        own = dress(p); seed0 = seed
        if own: kind, wc, seed = own[:3]
        for w, r in enumerate(p['wall']):
            rr = [q.copy() for q in r]
            for q in rr: q[q[:, 2] < base + 0.06, 2] -= max(.9, p.get('deep', 0))  # Sockel in den Boden ziehen
            if 'cut' in p:  # Tiefgarage darunter
                for q in rr: q[:, 2] = np.maximum(q[:, 2], p['cut'])
            m = len(mesh.uv); top_, gab = upper(r, eave) if kind in (2, 3, 4) else (p['tops'][w] if 'tops' in p else eave, 0)
            if kind in (2, 3, 4) and top_ < base + 1: top_ = eave
            mesh.poly(rr, wc, kind, base, top_, seed, 6 if kind == 4 and shop else 0 if kind == 4 else gab)
            if kind == 8 and len(mesh.uv) > m:  # Rundung: die Fassade laeuft ueber die kurzen Wandstuecke durch
                a = np.vstack(rr)[:, :2] - ARC[:2]
                if abs(np.hypot(*a.T) - ARC[2]).max() < .6: X = mesh.pos[-1]; mesh.uv[-1][:, 0] = -np.unwrap(np.arctan2(X[:, 1] - ARC[1], -(X[:, 0] - ARC[0]))) * ARC[2] + 60; mesh.wall[-1][:, 0] = 120
        seed = seed0
        steep = False; solid, gaps = real_edges(p); airy = not canopy and gaps > .5 * (len(solid) + gaps)
        for r in p['roof']:
            if own and own[3]:
                if kind == 2 and np.ptp(r[0][:, 2]) > .25: steep = True; roof_mesh(mesh, r, own[3], base, eave, seed, busy, False)
                else: mesh.poly(r, own[3], 6, base, eave, seed)
                continue
            if airy or canopy: mesh.poly([(q - [0, 0, .16])[::-1] for q in r], (206, 200, 186), 6, base, eave, seed)  # Unterseite
            if np.ptp(r[0][:, 2]) < 0.25: mesh.poly(r, FLAT[int(seed * 7919) % 3], 1, base, eave, seed)
            elif thin: mesh.poly(r, wc, 6, base, eave, seed)
            else: steep = True; roof_mesh(mesh, r, TILES[int(seed * 7919) % 6], base, eave, seed, busy, kind in (5, 6))
        if canopy:
            c = np.array(fp.minimum_rotated_rectangle.exterior.coords)[:4] if fp.area > 8 else []
            for x, y in c:
                x += (fp.centroid.x - x) * .06; y += (fp.centroid.y - y) * .06; box_wall(mesh, Polygon([(x - .1, y - .1), (x + .1, y - .1), (x + .1, y + .1), (x - .1, y + .1)]), ground(x, y) - .3, eave, (120, 120, 120), 6, seed)
        else: edges += [(*e[:4], max(e[4], p['cut']), e[5]) for e in solid] if 'cut' in p else solid
        prints.append(fp); seen.add(p['nr'])
        if fp.area > 25: far.append((fp, base, (eave + top) / 2, wc, TILES[int(seed * 7919) % 6] if steep else FLAT[int(seed * 7919) % 3]))
    count = 0
    for i, (pg, tags) in enumerate(osm_buildings):  # Luecken: OSM-Grundrisse als einfache Koerper
        if modelled(pg, None, 0): continue
        near = tree.query(pg, 'intersects')
        if pg.area < 6 or tags.get('building') in ('roof', 'no') or (len(near) and shapely.union_all(fps[near]).intersection(pg).area > 0.2 * pg.area): continue
        seed = seed_of(str(tags['_id'])); num = lambda k, d: float(tags[k].split()[0]) if tags.get(k, '').replace('.', '').split(' ')[0].isdigit() else d
        k = tags['building']; small = k in ('garage', 'garages', 'shed', 'hut', 'carport') or pg.area < 28
        work = k in ('industrial', 'warehouse', 'silo', 'hangar', 'storage_tank') or pg.area > 1500
        h = num('height', num('building:levels', 0.8 if small else 3.2 if work else 2 + seed * 1.6) * 3.0 + 0.4); base = min(ground(x, y) for x, y in pg.exterior.coords)
        kind = 6 if small else 4 if work else 2; col = HALL[int(seed * 997) % len(HALL)] if work else PLASTER[int(seed * 997) % len(PLASTER)]
        box_wall(mesh, pg, base - 0.9, base + h, col, kind, seed, base)
        box = pg.minimum_rotated_rectangle; ridge = tags.get('ridge'); gable = kind == 2 and pg.area < 420 and pg.area > .86 * box.area and h < 14 and (ridge is None or ridge > .8); hip = not gable and kind == 2 and ridge is not None and ridge > 1.2 and pg.area < 900; roof = TILES[int(seed * 7919) % 6]
        if gable:  # rechteckige Haeuser bekommen ein eigenes Satteldach
            q = np.array(shapely.geometry.polygon.orient(box).exterior.coords)[:4]
            if np.hypot(*(q[1] - q[0])) < np.hypot(*(q[2] - q[1])): q = np.roll(q, -1, 0)
            w = np.hypot(*(q[2] - q[1])); H0, H1 = base + h, base + h + (min(max(ridge, w * .3), w * .65) if ridge else w * .42); m1, m0 = (q[1] + q[2]) / 2, (q[3] + q[0]) / 2; P3 = lambda a, z: np.array([*a, z]); own = Polygon(q)
            stop = lambda pt, z: own.contains(shapely.Point(pt)) or busy(pt, z)
            for r in ([P3(q[0], H0), P3(q[1], H0), P3(m1, H1), P3(m0, H1)], [P3(q[2], H0), P3(q[3], H0), P3(m0, H1), P3(m1, H1)]): roof_mesh(mesh, [np.array(r)], roof, base, base + h, seed, stop, False)
            for r in ([P3(q[1], H0), P3(q[2], H0), P3(m1, H1)], [P3(q[3], H0), P3(q[0], H0), P3(m0, H1)]): mesh.poly([np.array(r)], col, 2, base, base + h, seed, H1 - H0)
        elif hip: hip_roof(mesh, pg, base + h, ridge, roof, base, seed, fps[near] if len(near) else [])
        else:
            for t in shapely.get_parts(pg):
                z = lambda r: np.c_[np.array(r.coords)[:-1], np.full(len(r.coords) - 1, base + h)]
                t = shapely.geometry.polygon.orient(t); mesh.poly([z(t.exterior), *[z(r) for r in t.interiors]], FLAT[int(seed * 7919) % 3], 1, base, base + h, seed)
        edges += footprint_edges(pg, base, base + h); prints.append(pg); count += 1
        if pg.area > 25: far.append((pg, base, base + h, col, roof if gable or hip else FLAT[0]))
    return mesh, pierce(edges, list(cuts)) if cuts else edges, shapely.union_all(prints), {'lod2': len(seen), 'osm': count}, far


def hip_roof(mesh, pg, eave, ridge, color, base, seed, others):
    """Walmdach ueber beliebigem Grundriss: Traufring aussen, eingerueckter Ring oben."""
    for t in shapely.get_parts(pg):
        lo, hi = 0., 12.
        for _ in range(12):  # groesster Abstand, bei dem innen noch etwas uebrig bleibt
            m = (lo + hi) / 2; lo, hi = (m, hi) if not t.buffer(-m, join_style='mitre').is_empty else (lo, m)
        d = min(lo * .93, max(ridge, 1.2) * 1.5); inner = t.buffer(-d, join_style='mitre').simplify(.05); H = min(max(ridge, d * .35), d * 1.1); out = t.buffer(.5, join_style='mitre', mitre_limit=2)
        if len(others): out = shapely.union(out.difference(shapely.union_all(others)), t)
        out = max(shapely.get_parts(out), key=lambda q: q.area); out = Polygon(out.exterior); slope = H / d; rim = shapely.boundary(inner)
        for a in shapely.get_parts(shapely.constrained_delaunay_triangles(out.difference(inner))):
            c = np.array(shapely.geometry.polygon.orient(a).exterior.coords)[:3]; z = [eave + H if rim.distance(shapely.Point(q)) < .02 else eave - .5 * slope if t.distance(shapely.Point(q)) > .1 else eave for q in c]; mesh.poly([np.c_[c, z]], color, 0, base, eave, seed); mesh.poly([np.c_[c, np.array(z) - .15][::-1]], TRIM, 6, base, eave, seed)
        for q in shapely.get_parts(inner):
            q = shapely.geometry.polygon.orient(q); mesh.poly([np.c_[np.array(r.coords)[:-1], np.full(len(r.coords) - 1, eave + H)] for r in [q.exterior, *q.interiors]], color, 0, base, eave, seed)
        c = np.array(shapely.geometry.polygon.orient(out).exterior.coords)
        for a, b in zip(c, c[1:]): z = eave - .5 * slope; mesh.poly([np.array([[*a, z - .15], [*b, z - .15], [*b, z], [*a, z]])], TRIM, 6, base, eave, seed)


def box_wall(mesh, pg, lo, hi, col, kind, seed, base=None):
    for t in shapely.get_parts(pg):
        t = shapely.geometry.polygon.orient(t)
        for r in [t.exterior, *t.interiors]:
            c = np.array(r.coords)
            for a, b in zip(c[:-1], c[1:]):
                if np.hypot(*(b - a)) > 0.05:
                    mesh.poly([np.array([[*a, lo], [*b, lo], [*b, hi], [*a, hi]])], col, kind, lo if base is None else base, hi, seed)
