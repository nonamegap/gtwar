# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Parkplaetze: Buchten auf den Parkflaechen aus OSM und zusaetzlich Reihen vor Gewerbebauten, wo sonst nur leere Betonflaeche waere.
Eine Bucht ist (x, y, ux, uy, behindert): Mitte und Richtung von der Gasse in die Bucht."""
import json, math
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
import verkehr
from buildings import SHOP, WORK
from fetch import ROOT

FILE = ROOT / 'data' / 'parken.json'
DRIVE = {'footway', 'path', 'steps', 'cycleway', 'pedestrian', 'track', 'bridleway', 'corridor'}


def write(park): FILE.write_text(json.dumps(park, separators=(',', ':')))
def read(): return json.loads(FILE.read_text())


def quad(o, a, b, s0, s1, d0, d1): return Polygon([o + a * s0 + b * d0, o + a * s1 + b * d0, o + a * s1 + b * d1, o + a * s0 + b * d1])


def make(world, parts, garages, ways):
    H = [p['fp'] for p in parts if p['code'] != '1610'] + [g for g, _ in world.buildings]; ht = shapely.STRtree(H); shops = shapely.STRtree(world.shops)
    roads = []
    for P, t in world.ways:
        hw = t.get('highway')
        if len(P) < 2 or t.get('area') == 'yes' or t.get('tunnel', 'no') != 'no': continue
        if t.get('railway') in ('rail', 'tram'): roads.append((LineString(P).buffer(3), 0))
        elif hw in world.R['highway']: w = world.width(t); roads.append((LineString(P).buffer(w / 2 + .4 if hw in DRIVE else 2.8 if hw == 'service' else w / 2 + 3), hw not in DRIVE))
        elif t.get('barrier') in world.R['barrier']: roads.append((LineString(P).buffer(.5), 0))
    rt = shapely.STRtree([g for g, _ in roads]); no = shapely.STRtree([g['zone'] for g in garages] + [g['ramp'].buffer(1) for g in garages] + [g for g, c in ways if c == 'service'] + [g for g, c in world.areas if c in ('water', 'forest', 'grass', 'pitch', 'gravel', 'ballast')]); near = lambda T, g: [T.geometries[i] for i in T.query(g)]
    out, lots = [], []
    for pg in world.parks:
        block = shapely.union_all([*near(ht, pg), *[g for g in near(rt, pg)], *[g['zone'] for g in garages if g['zone'].intersects(pg)]]); S = [[*s, 0] for s in verkehr.stalls(pg, block)]
        if len(S) >= 8:  # Behindertenplaetze naechst am Eingang; aus drei Buchten werden zwei breite
            c = [min([h.distance(Point(s[:2])) for h in near(ht, Point(s[:2]).buffer(60))] or [99]) for s in S]; want = 1 + len(S) // 40
            for i in np.argsort(c, kind='stable'):
                if want < 1: break
                a = np.array(S[i][:2]); t = np.array([S[i][3], -S[i][2]]); m = [j for j, s in enumerate(S) if not s[4] and math.dist(s[:2], a + t * 2.5) < .3]
                if S[i][4] or not m: continue
                S[i] = [*(a + t * .75), *S[i][2:4], 1]; S[m[0]][4] = 2; want -= 1  # 2: Platz geht im breiten Feld auf
        out += [s for s in S if s[4] != 2]
    taken = shapely.STRtree(world.parks); mine = []
    beton = [g if g.is_valid else g.buffer(0) for g, c in world.areas if c == 'concrete']; bt = shapely.STRtree(beton)
    for p in sorted(parts, key=lambda p: -p['fp'].area):
        fp = p['fp']; trade = len(shops.query(fp.buffer(5), 'intersects')) > 0
        if fp.area < 140 or not (trade or p['code'] in SHOP or p['code'] in WORK) or not len(bt.query(fp, 'intersects')): continue
        ring = fp.buffer(26); free = shapely.union_all([g.intersection(ring) for g in near(bt, ring)]).buffer(-.6).difference(shapely.union_all([*[g.buffer(1) for g in near(ht, ring)], *near(rt, ring), *near(no, ring), *[g.buffer(1) for g in near(taken, ring)], *[g.buffer(1) for g in mine if g.intersects(ring)]]))
        if free.area < 120: continue
        shapely.prepare(free); drive = [roads[i][0] for i in rt.query(fp.buffer(60)) if roads[i][1]]
        if not drive: continue
        lane = shapely.union_all(drive); cand = []
        for part in shapely.get_parts(fp):
            C = np.array(shapely.geometry.polygon.orient(part.simplify(.5)).exterior.coords)
            for a, b in zip(C, C[1:]):
                l = np.linalg.norm(b - a)
                if l < 8: continue
                t = (b - a) / l; n = np.array([t[1], -t[0]]); m = (a + b) / 2; cand.append((lane.distance(Point(m + n * 9)) - min(l, 40) * .4 - (15 if len(shops.query(LineString([a, b]).buffer(6), 'intersects')) else 0), a, t, n, l))
        rows = 0; count = 0
        for _, a, t, n, l in sorted(cand, key=lambda c: c[0]):
            if rows >= (3 if fp.area > 2500 else 2) or count >= 36: break
            run = []; s = .6; best = []; gap = 2.4 if trade else 3.2
            while s < l - 2:
                dis = not run; w = 3.5 if dis else 2.5
                if s + w < l + .5 and free.contains(quad(a, t, n, s, s + w, gap, gap + 5)) and free.contains(quad(a, t, n, s, s + w, gap + 5, gap + 10.6)): run.append((s, w)); s += w
                else:
                    if len(run) > len(best): best = run
                    run = []; s += 1
            best = max(best, run, key=len)[:26]
            if len(best) < 4: continue
            lot = quad(a, t, n, best[0][0] - .3, best[-1][0] + best[-1][1] + .3, gap - .3, gap + 10.9)
            if lane.distance(lot) > 22: continue
            if any(lot.intersects(q) for q in mine): continue
            for k, (s, w) in enumerate(best): c = a + t * (s + w / 2) + n * (gap + 2.5); out.append([*c, *-n, int(k == 0)])
            mine.append(lot); lots.append((lot.intersection(free.buffer(1.2)), 'service')); rows += 1; count += len(best)
    return [[round(float(v), 3) for v in s[:4]] + [s[4]] for s in out], lots
