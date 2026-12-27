# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Unterfuehrungen und Hausdurchfahrten. Das Gelaendemodell zeigt nur die Oberflaeche; hier entsteht darunter eine befahrbare Roehre.
collect() liest die Tunnel aus OSM, das Laengsprofil (profil.py) fuehrt die Fahrbahn unten durch, shape() legt Oeffnung, Decke und Portale fest."""
import math
import numpy as np
import shapely
from shapely.geometry import LineString, Point, box

ROOM = {True: 3.9, False: 2.6}; LEAST = {True: 2.6, False: 2.05}  # lichte Hoehe: gewuenscht und mindestens (Auto, zu Fuss)
OUT, STEP = 3.0, 1.0                                             # so weit reicht der Einschnitt vor das Portal, Abstand der Stuetzpunkte
key = lambda p: (round(float(p[0]), 1), round(float(p[1]), 1))


def is_car(t): return t['highway'] not in ('footway', 'path', 'cycleway', 'steps', 'pedestrian')


def collect(world):
    """Tunnel als Ketten [{ids, p, w, car, before, after}]; before/after = Stueck des anschliessenden Weges."""
    W = [(np.asarray(P, float)[:, :2], t) for P, t in world.ways if len(P) > 1 and t.get('highway') in world.R['highway'] and t.get('area') != 'yes']
    T = [(P, t) for P, t in W if t.get('tunnel', 'no') not in ('no', 'building_passage') and t['highway'] != 'steps']; ends = {}; open_ = {}
    mouths = {(key(P[e]), is_car(t)) for P, t in T for e in (0, -1)}; have = {t['_id'] for _, t in T}  # kurze offene Stuecke zwischen zwei Tunneln gehoeren dazu
    T += [(P, t) for P, t in W if t['_id'] not in have and t.get('bridge', 'no') == 'no' and t['highway'] != 'steps' and LineString(P).length < 20 and all((key(P[e]), is_car(t)) in mouths for e in (0, -1)) and key(P[0]) != key(P[-1])]
    for i, (P, t) in enumerate(T):
        for e in (0, -1): ends.setdefault(key(P[e]), []).append(i)
    ids = {t['_id'] for _, t in T}
    for P, t in W:
        if t['_id'] in ids: continue
        for k, p in enumerate(P): open_.setdefault(key(p), []).append((P, k, t))
    out, used = [], set()
    for i, (P, t) in enumerate(T):
        if i in used: continue
        used.add(i); L = [P]; I = [t]; car = is_car(t)
        for side in (1, 0):
            while True:
                p = L[-1][-1] if side else L[0][0]; more = [j for j in ends[key(p)] if j not in used and is_car(T[j][1]) == car]
                if len(ends[key(p)]) != 2 or not more or key(p) in open_: break
                j = more[0]; used.add(j); q = T[j][0]; near = key(q[0]) == key(p); I.append(T[j][1])
                if side: L.append(q if near else q[::-1])
                else: L.insert(0, q[::-1] if near else q)
        C = np.concatenate([L[0], *[q[1:] for q in L[1:]]]); l = LineString(C)
        if l.length < 5 or not any(q['_id'] in have for q in I) or not world.region.contains(l): continue
        def beyond(p, u):  # Weg, der die Richtung am besten fortsetzt
            best = None
            for Q, k, s in open_.get(key(p), []):
                for d in (1, -1):
                    if not 0 <= k + d < len(Q): continue
                    line = Q[k::d][:6]; v = line[1] - line[0]; c = v @ u / (np.linalg.norm(v) or 1)
                    if c > .2 and (best is None or c > best[0]): best = (c, LineString(line))
            return best and best[1]
        unit = lambda v: v / (np.linalg.norm(v) or 1)
        a, b = beyond(C[0], unit(C[0] - C[1])), beyond(C[-1], unit(C[-1] - C[-2]))
        if a is None or b is None: continue
        w = max(world.width(q) for q in I); out.append(dict(ids=[q['_id'] for q in I], p=C, w=w, car=car, half=w / 2 + .75 if car else max(1.4, w / 2 + .3), before=a, after=b, hw=I[0]['highway'], line=l))
    out.sort(key=lambda t: (-t['car'], -t['w'], -t['line'].length)); keep = []
    for t in out:  # Fusswege dicht neben einer Fahrbahn liegen in deren Roehre
        z = [q for q in keep if t['line'].intersection(q['line'].buffer(q['half'] + t['half'] + .4)).length > .35 * t['line'].length]
        if z: t['into'] = z[0]
        else: keep.append(t)
    for t in out:
        for i in t['ids']: world.tunnels[i] = 'neben' if 'into' in t else t
    return keep


def shape(T, prof, fine, world):
    """Legt fest, wo die Roehre gedeckt ist. Liefert die baubaren Tunnel; flache werden zu normalen Strassen."""
    out = []
    for t in T:
        l = t['line']; n = max(2, math.ceil(l.length / STEP)); s = np.linspace(0, l.length, n + 1); xy = shapely.get_coordinates(shapely.line_interpolate_point(l, s)); z = prof.along(t['ids'], xy)
        ext = lambda q: [np.array(q.interpolate(d).coords[0]) for d in np.arange(1, OUT + .1) if d < q.length]
        A, B = ext(t['before'])[::-1], ext(t['after']); E = [*A, *xy, *B]; Z = np.r_[[fine(*q) for q in A], z, [fine(*q) for q in B]]; P = np.array(E); d = np.gradient(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; m = np.c_[-d[:, 1], d[:, 0]]
        S = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; over = np.min([[fine(*(p + v * o)) for p, v in zip(P, m)] for o in (-t['half'], 0, t['half'])], 0) - Z; steep = np.abs(np.gradient(Z, S))[len(A) + 1:len(Z) - len(B) - 1].max(); most = np.percentile(over, 85); room = min(ROOM[t['car']], most - .45)
        note = None
        if steep > (.17 if t['car'] else .3): note = 'zu steil'
        elif room < LEAST[t['car']]: note = 'flach'
        else:
            ok = over >= room + .4; ok[[0, -1]] = False; runs = []
            for i in np.nonzero(ok)[0]:  # gedeckte Abschnitte; Luecken unter 3 m zaehlen nicht, wenn oben noch Platz ist
                i = int(i)
                if runs and i - runs[-1][1] <= 3 and over[runs[-1][1]:i + 1].min() > LEAST[t['car']] + .3: runs[-1][1] = i
                else: runs.append([i, i])
            runs = [r for r in runs if r[1] - r[0] >= 3]
            if not runs: note = 'ohne Decke'
            else: room = min(room, min(over[a:b + 1].min() for a, b in runs) - .25)
        for i in t['ids']: world.tunnels[i] = t if note is None else 'offen' if note in ('flach', 'ohne Decke') else 'zu'
        t['note'] = note
        if note: continue
        g = t['half'] + .24; gaps = [(a, b) for a, b in zip([0] + [r[1] for r in runs], [r[0] for r in runs] + [len(P) - 1])]; cap = lambda a, b: LineString(P[a:b + 1]).buffer(g, cap_style='flat', join_style='mitre')
        t.update(pts=np.c_[P, Z], s=S, lead=float(S[len(A)]), room=float(room), runs=runs, hole=shapely.union_all([cap(a, b) for a, b in gaps]), zone=LineString(P).buffer(g + .3, cap_style='flat')); out.append(t)
    for a in list(world.tunnels):
        if world.tunnels[a] == 'neben': world.tunnels[a] = 'zu'
    return out


def passages(world, houses):
    """Durchfahrten unter Haeusern: [{p, half, room, zone}] mit dem Stueck unter dem Haus."""
    tree = shapely.STRtree(houses); out = []
    for P, t in world.ways:
        if t.get('tunnel') != 'building_passage' or len(P) < 2 or t.get('highway') not in world.R['highway'] or t.get('area') == 'yes' or t['highway'] == 'steps': continue
        l = LineString([p[:2] for p in P]); car = is_car(t); half = min(2.9, world.width(t) / 2) if car else 1.25; hit = tree.query(l.buffer(half), 'intersects')
        if not len(hit) or not world.region.contains(l): continue
        a, b = l.coords[0], l.coords[-1]; far = 2.5; u = np.array(l.coords); d0, d1 = u[0] - u[1], u[-1] - u[-2]; long = LineString([u[0] + d0 / (np.linalg.norm(d0) or 1) * far, *u, u[-1] + d1 / (np.linalg.norm(d1) or 1) * far])
        inner = shapely.union_all([houses[i] for i in hit]).intersection(long); inner = max((g for g in shapely.get_parts(shapely.line_merge(inner)) if g.geom_type == 'LineString'), key=lambda g: g.length, default=None)
        if inner is None or inner.length < 1.5 or inner.length > 70: continue
        out.append(dict(id=t['_id'], p=np.array(inner.coords)[:, :2], half=half, room=3.3 if car else 2.4, car=car, cut=long.buffer(half, cap_style='flat'), zone=inner.buffer(half, cap_style='flat')))
    return out


def game(t, own):
    """Ausgabe fuer tile.json."""
    if 'pts' in t: return dict(p=[[round(float(x), 2), round(float(z), 2), round(-float(y), 2)] for x, y, z in t['pts']], h=round(t['half'], 2), w=round(t['w'], 2), room=round(t['room'], 2), runs=t['runs'], car=int(t['car']), own=int(own))
    return dict(p=[[round(float(x), 2), 0, round(-float(y), 2)] for x, y in shapely.get_coordinates(LineString(t['p']).segmentize(3))], h=round(t['half'], 2), room=t['room'], car=int(t['car']), house=1, own=int(own))
