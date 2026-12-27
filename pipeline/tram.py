# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Strecke der Tramlinie 8: sucht in den OSM-Gleisen den Weg vom Suedrand ueber Kleinhueningen zur Schleife am Bahnhof Weil und zurueck. Schreibt data/tiles/tram.json."""
import heapq, json, math
from pathlib import Path
import numpy as np
from shapely.geometry import LineString, Point

RAW = Path(__file__).resolve().parent.parent / 'data' / 'raw' / 'osm'
# Haltestellen, die eindeutig auf der Strecke liegen (OSM: railway=tram_stop); Schleife am Zentrum als Wendepunkt
TURN, LINE = 'Weil am Rhein Bahnhof/Zentrum', '8'
SKIP = ('Inselstrasse', 'St-Louis Grenze')


def make(world, ground):
    key = lambda p: (round(float(p[0]), 1), round(float(p[1]), 1)); G = {}; bridge = {}
    for d in world.decks: bridge.setdefault(d['wid'], []).append((LineString([p[:2] for p in d['p']]), np.array(d['p'])))
    for P, t in world.ways:
        if t.get('railway') != 'tram' or t.get('service') in ('yard', 'siding', 'crossover') or len(P) < 2: continue
        l = LineString(P); G.setdefault(key(P[0]), []).append((key(P[-1]), l.length, P, t))
    seen = {e['id']: e for f in RAW.glob('*.json') for e in json.loads(f.read_bytes())['elements'] if e['type'] == 'node' and e.get('tags', {}).get('railway') == 'tram_stop' and e['tags'].get('name')}
    stops = [(world.xy([e])[0], e['tags']['name']) for e in seen.values() if e['tags']['name'] not in SKIP]
    turn = [p for p, n in stops if n == TURN]; ends = {k for L in G.values() for k, *_ in L}
    def walk(a, goal):
        D = {a: 0}; via = {}; q = [(0, a)]
        while q:
            d, u = heapq.heappop(q)
            if d > D[u]: continue
            if u in goal:
                r = []; w = u
                while w != a: w, e = via[w]; r.append(e)
                return u, r[::-1]
            for v, l, P, t in G.get(u, []):
                if d + l < D.get(v, 1e18): D[v] = d + l; via[v] = (u, (P, t)); heapq.heappush(q, (d + l, v))
        return None, []
    # Anfang: Gleis ohne Vorgaenger am weitesten im Sueden, von dem aus die Schleife erreichbar ist
    south = sorted((k for k in G if k not in ends), key=lambda k: k[1]); mid = min((k for k in set(G) | ends), key=lambda k: min(math.dist(k, p) for p in turn))
    for a in south:
        m, up = walk(a, {mid})
        if m: break
    leaves = sorted((k for k in ends if k not in G), key=lambda k: k[1]); down = []
    for b in leaves:
        _, down = walk(mid, {b})
        if down: break
    path = []
    for P, t in up + down:
        Q = LineString(P).segmentize(6); L = bridge.get(t['_id'], [])
        for x, y in Q.coords:
            z = None
            for l, H in L:
                if l.distance(Point(x, y)) < .4: s = np.r_[0, np.cumsum(np.hypot(*np.diff(H[:, :2], axis=0).T))]; z = float(np.interp(l.project(Point(x, y)), s, H[:, 2]))
            z = float(ground(x, y)) if z is None else z
            if not path or math.hypot(x - path[-1][0], y - path[-1][1]) > .3: path.append([x, y, z, bool(L)])
    A = np.array([p[:3] for p in path]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(A[:, :2], axis=0).T))]
    # Hoehen gleichmaessig abtasten und leicht glaetten: ein Tramwagen huepft nicht
    S = np.arange(0, s[-1], 4.0); Z = np.interp(S, s, A[:, 2]); Z = np.convolve(np.pad(Z, 2, 'edge'), [.1, .2, .4, .2, .1], 'valid'); z = np.interp(s, S, Z)
    line = LineString(A[:, :2]); halts = []; half = LineString(A[:max(2, sum(len(LineString(P).segmentize(6).coords) for P, _ in up)), :2]).length
    for p, n in stops:
        for lo, hi in ((0, half), (half, s[-1])):
            c = [(math.hypot(x - p[0], y - p[1]), q) for q, (x, y) in zip(s, A[:, :2]) if lo <= q <= hi]
            if c and (b := min(c))[0] < 14: halts.append((b[1], n, b[0]))
    halts.sort(); H = []
    for h in halts:  # je Richtung nur ein Halt pro Name; das naechste Schild gewinnt
        if H and h[1] == H[-1][1] and h[0] - H[-1][0] < 160 and h[1] != TURN: H[-1] = min(H[-1], h, key=lambda v: v[2])
        elif not H or h[0] - H[-1][0] > 45: H.append(h)
    return dict(line=LINE, length=round(float(s[-1]), 1), half=round(float(half), 1), p=[round(float(v), 2) for (x, y, _), h in zip(A, z) for v in (x, h, -y)], stops=[[round(float(q), 1), n] for q, n, _ in H])


def write(path, d): path.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
