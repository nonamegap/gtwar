# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Wegenetz fuer Verkehr und Passanten: Kanten zwischen Kreuzungen, mit Hoehe, Breite, Tempo und Gehwegseiten."""
import json
from collections import Counter, defaultdict
import numpy as np
import shapely
import verkehr
from shapely.geometry import LineString, Point

SPEED = {'motorway': 100, 'motorway_link': 60, 'primary': 50, 'secondary': 50, 'primary_link': 40, 'secondary_link': 40, 'tertiary_link': 40, 'tertiary': 50, 'unclassified': 45, 'residential': 30, 'living_street': 12, 'service': 15, 'track': 10}
RANK = {'motorway': 0, 'motorway_link': 0, 'primary': 1, 'secondary': 1, 'primary_link': 1, 'secondary_link': 1, 'tertiary_link': 1, 'tertiary': 1, 'unclassified': 2, 'residential': 2, 'living_street': 2, 'service': 4, 'track': 4}  # 4: nur fuer die Route, dort faehrt kein Verkehr
FOOT = ('footway', 'path', 'pedestrian', 'cycleway', 'steps')


def sides(t, r):
    """Gehweg links (1) und rechts (2), gleiche Regel wie in osm.py."""
    tag = t.get('sidewalk') or t.get('sidewalk:both') or 'both'; out = 0
    if not r.get('sidewalk') or tag in ('no', 'none', 'separate'): return 0
    for bit, key in ((1, 'left'), (2, 'right')):
        if not (tag == {'left': 'right', 'right': 'left'}[key] or t.get('sidewalk:' + key) in ('no', 'separate')): out |= bit
    return out


def make(world, ground, region):
    ways = []; bridge = defaultdict(list)
    for d in world.decks: bridge[d['wid']].append((LineString([p[:2] for p in d['p']]), np.array(d['p'])[:, 2]))
    for P, t in world.ways:
        hw = t.get('highway'); car = hw in SPEED
        if not (car or hw in FOOT) or t.get('area') == 'yes' or (t.get('tunnel', 'no') not in ('no', 'building_passage') and world.tunnels.get(t['_id'], 'zu') == 'zu') or (t.get('tunnel') == 'building_passage' and t['_id'] not in world.passages) or (t.get('access') in ('private', 'no') and (car or t.get('foot') not in ('yes', 'designated', 'permissive'))): continue
        if car and hw != 'track' and t.get('motor_vehicle') in ('no', 'private'): continue
        if not car and t.get('foot') in ('no', 'private'): continue
        one = t.get('oneway') in ('yes', '1', '-1') or hw == 'motorway' or t.get('junction') in ('roundabout', 'circular')
        ways.append((P[::-1] if t.get('oneway') == '-1' else P, t, car, one))
    key = lambda p: (round(float(p[0]) * 10), round(float(p[1]) * 10)); use = Counter(); ends = Counter()
    for P, *_ in ways:
        for k in {key(p) for p in P}: use[k] += 1
        ends[key(P[0])] += 1; ends[key(P[-1])] += 1
    inside = lambda p: region.contains(Point(p)); shapely.prepare(region); nodes, edges = {}, []; whole = region.buffer(-15); shapely.prepare(whole)
    def height(p, t):
        if isinstance(q := world.tunnels.get(t['_id']), dict): return float(np.interp(q['line'].project(Point(p)) + q['lead'], q['s'], q['pts'][:, 2]))
        for l, z in bridge.get(t['_id'], []):
            if l.distance(Point(p)) < .3: s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.array(l.coords), axis=0), axis=1))]; return float(np.interp(l.project(Point(p)), s, z))
        return ground(*p)
    for P, t, car, one in ways:
        if not whole.contains(LineString(P)): P = np.array(LineString(P).segmentize(8).coords)  # am Kartenrand kappen statt weglassen
        hw = t['highway']; r = world.R['highway'][hw]; w = world.width(t); run = [P[0]]
        for i in range(1, len(P)):
            if not inside(run[0]): run = [P[i]]; continue
            run.append(P[i]); last = i == len(P) - 1; out = not inside(P[i])
            if out: run.pop()
            if not (last or out) and use[key(P[i])] < 2: continue
            L = LineString(run) if len(run) > 1 else None
            if L is not None and L.length > .5 and inside(run[0]) and inside(run[-1]):
                q = np.array(L.segmentize(12).coords); a, b = (nodes.setdefault(key(p), len(nodes)) for p in (run[0], run[-1])); m = str(t.get('maxspeed', '')); lanes = str(t.get('lanes', ''))
                e = dict(a=a, b=b, k=RANK[hw] if car else 3, w=round(w, 1), p=[v for p in q for v in (round(float(p[0]), 1), round(height(p, t), 1), round(-float(p[1]), 1))])
                if car: e['v'] = min(int(m), 120) if m.isdigit() else SPEED[hw]
                if car:
                    f, b, *_ = verkehr.lanes(t, w)  # dieselbe Aufteilung wie die gemalten Linien
                    if one: e['o'] = 1; e['l'] = f
                    elif (f, b) != (1, 1): e['lf'], e['lb'] = f, b  # nicht f/b: b ist schon der Endknoten
                if t.get('junction') in ('roundabout', 'circular'): e['r'] = 1
                g = sides(t, r) if car and t.get('bridge', 'no') == 'no' else 0
                if car and RANK[hw] == 4: e['v'] = min(e['v'], SPEED[hw])
                if g: e['g'] = (g if t.get('oneway') != '-1' else (g & 1) << 1 | g >> 1); e['s'] = r['sidewalk']
                edges.append(e)
            run = [P[i]]
    return dict(nodes=len(nodes), edges=edges)


def write(path, nav): path.write_text(json.dumps(nav, separators=(',', ':'))); return path.stat().st_size
