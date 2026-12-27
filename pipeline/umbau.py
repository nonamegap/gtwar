# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Umbauten an der Karte, die es in den Rohdaten nicht gibt: Gruben schliessen, Tiefgaragen mit Rampe, Wege zu den Haeusern."""
import math
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box
import terrain, verkehr
from terrain import CELL, N

PAD = 16


def _win(a, k, f):
    r = k // 2
    for ax in (0, 1): a = f(np.lib.stride_tricks.sliding_window_view(np.pad(a, [(r, r) if i == ax else (0, 0) for i in (0, 1)], 'edge'), k, axis=ax), axis=-1)
    return a


def avoid(world):
    """Wo Vertiefungen echt sind: Unterfuehrungen, Bruecken, Gewaesser, Wald, Gleise, richtige Strassen."""
    out = [LineString([p[:2] for p in d['p']]).buffer(d['w'] / 2 + 14) for d in world.decks if len(d['p']) > 1] + [pg.buffer(2) for pg, c in world.areas if c in ('water', 'forest')]
    for P, t in world.ways:
        if len(P) < 2: continue
        hw, l = t.get('highway'), LineString(P); low = t.get('tunnel', 'no') not in ('no', 'building_passage') or (t.get('layer') or '').startswith('-')
        if low and (hw or t.get('railway')): out.append(l.buffer(10))
        elif t.get('railway') in ('rail', 'tram'): out.append(l.buffer(4))
        elif hw in verkehr.RANK and hw not in ('service', 'track'): out.append(l.buffer(world.width(t) / 2))
        elif t.get('waterway'): out.append(l.buffer(4))
    return out


def pits(job):
    """Kuenstliche Gruben einer Kachel. Liefert (Name, Auffuellung als Raster, Liste [Tiefe, Flaeche, x, y])."""
    name, e, n, x0, y0, base, stay = job; M = N + 2 * PAD; X, Y = np.meshgrid(e * 1000 + (np.arange(M) - PAD) * CELL, n * 1000 + (np.arange(M) - PAD) * CELL)
    H = np.mean([terrain.raw_height(X + a, Y + b) for a, b in ((-.5, -.5), (.5, -.5), (-.5, .5), (.5, .5))], 0) - base; bad = np.isnan(H); H[bad] = np.nanmean(H) if (~bad).any() else 0
    D = _win(_win(H, 13, np.max), 13, np.min) - H; D[bad] = 0; core = D > 1.0
    no = np.zeros(core.shape, bool); j, i = np.nonzero(core); g = shapely.union_all(stay) if stay else Polygon(); shapely.prepare(g); no[j, i] = shapely.contains_xy(g, x0 + (i - PAD) * CELL, y0 + (j - PAD) * CELL)
    seen = np.zeros_like(core); fill = np.zeros_like(D); out = []
    for a, b in zip(j, i):
        if seen[a, b]: continue
        st, c = [(a, b)], []; seen[a, b] = True
        while st:
            u, v = st.pop(); c.append((u, v))
            for p, q in ((u + 1, v), (u - 1, v), (u, v + 1), (u, v - 1)):
                if 0 <= p < M and 0 <= q < M and core[p, q] and not seen[p, q]: seen[p, q] = True; st.append((p, q))
        c = np.array(c)
        if len(c) > 230 or no[c[:, 0], c[:, 1]].any() or D[c[:, 0], c[:, 1]].max() < 1.2: continue
        m = np.zeros_like(core); m[c[:, 0], c[:, 1]] = True; a0, a1, b0, b1 = max(0, c[:, 0].min() - 4), c[:, 0].max() + 5, max(0, c[:, 1].min() - 4), c[:, 1].max() + 5; s = m[a0:a1, b0:b1]
        for _ in range(3): q = np.pad(s, 1); s = (s | q[2:, 1:-1] | q[:-2, 1:-1] | q[1:-1, 2:] | q[1:-1, :-2]) & (D[a0:a1, b0:b1] > .15)
        fill[a0:a1, b0:b1][s] = D[a0:a1, b0:b1][s]; x, y = x0 + (c[:, 1].mean() - PAD) * CELL, y0 + (c[:, 0].mean() - PAD) * CELL
        if x0 <= x < x0 + 1000 and y0 <= y < y0 + 1000: out.append([float(D[c[:, 0], c[:, 1]].max()), len(c) * 4, float(x), float(y)])
    return name, fill[PAD:-PAD, PAD:-PAD].astype(np.float32), out


def agree(P):
    """Gruben an Kachelraendern: fuellt nur eine der beiden Kacheln auf, entstuende eine Stufe. Dann bleibt die Grube dort in beiden offen."""
    again = True
    while again:
        again = False
        for t, (F, _) in P.items():
            e, n = map(int, t.split('_'))
            for u, mine, other in ((f'{e + 1}_{n}', (slice(None), -1), (slice(None), 0)), (f'{e}_{n + 1}', (-1, slice(None)), (0, slice(None)))):
                if u not in P: continue
                G = P[u][0]; bad = abs(F[mine] - G[other]) > .08
                for A, edge in ((F, mine), (G, other)):
                    J, I = np.indices(A.shape); st = [(int(j), int(i)) for j, i, b, v in zip(J[edge], I[edge], bad, A[edge]) if b and v > 0]; again |= bool(st)
                    while st:
                        j, i = st.pop()
                        if not (0 <= j < A.shape[0] and 0 <= i < A.shape[1]) or A[j, i] <= 0: continue
                        A[j, i] = 0; st += [(j + 1, i), (j - 1, i), (j, i + 1), (j, i - 1)]


class Umbau:
    def __init__(self, world, parts, region):
        self.w = world; self.parts = parts; self.region = region; self.fp = [p['fp'] for p in parts]; self.houses = shapely.STRtree(self.fp)
        self.W = [(LineString(P), t, world.width(t)) for P, t in world.ways if len(P) > 1 and t.get('highway') in world.R['highway'] and t.get('area') != 'yes' and t.get('bridge', 'no') == 'no' and t.get('tunnel', 'no') == 'no']; self.wt = shapely.STRtree([w[0] for w in self.W])
        self.block = [LineString(P).buffer(2.2) for P, t in world.ways if len(P) > 1 and t.get('railway') in ('rail', 'tram')] + [pg for pg, c in world.areas if c == 'water'] + [LineString([p[:2] for p in d['p']]).buffer(d['w'] / 2 + 1) for d in world.decks if len(d['p']) > 1]; self.bt = shapely.STRtree(self.block)
        self.wall = [LineString(P) for P, t in world.ways if len(P) > 1 and t.get('barrier') in ('wall', 'retaining_wall', 'city_wall')]; self.mt = shapely.STRtree(self.wall)

    def hits(self, tree, g): return len(tree.query(g, 'intersects')) > 0

    def garages(self, pits, ground, tiles):
        """Zu Gruben neben grossen Haeusern: Rampe vom naechsten Fahrweg hinunter in eine Halle unter dem Haus."""
        out, used, rects = [], set(), []; T = {t: box(x + 3, y + 3, x + 997, y + 997) for t, x, y in tiles}
        for depth, area, px, py in sorted(pits, key=lambda p: -p[0] * min(p[1], 200)):
            isle = -330 < px < 130 and 290 < py < 720; gap = 40 if isle else 110
            if depth < 1.5 or area < 24 or any(math.hypot(px - g['x'], py - g['y']) < gap for g in out): continue
            best = None
            for i in self.houses.query(Point(px, py).buffer(34 if isle else 24), 'intersects'):
                p = self.parts[i]; fp = self.fp[i]
                if i in used or fp.area < 300 or p['top'] - p['base'] < 4 or fp.geom_type != 'Polygon' or p['code'] == '1610' or not p['wall']: continue
                C = np.array(shapely.geometry.polygon.orient(fp.simplify(.4)).exterior.coords); inner = fp.buffer(.25); level = float(np.percentile([ground(*q) for q in shapely.get_coordinates(fp.buffer(1.5).exterior.segmentize(8))], 70))
                if level + .5 < p['base'] or p['base'] < level - 5 or p['eave'] < level + 2.4: continue
                for a, b in zip(C, C[1:]):
                    l = np.linalg.norm(b - a)
                    if l < 7: continue
                    t = (b - a) / l; u = np.array([t[1], -t[0]])  # nach aussen
                    for s in np.arange(3.6, l - 3.5, 1.5):
                        g = a + t * s; d = math.hypot(*(g + u * 10 - (px, py)))
                        if d > (52 if isle else 42) or best and d + 3 > best[0]: continue
                        q = self.fit(g, u, t, fp, inner, level, ground, rects, i)
                        if q: best = (d - q['W'] * .15, q, i)
            if not best: continue
            q = best[1]; k = next((t for t, b in T.items() if b.contains(q['zone'])), None)
            if not k: continue
            self.parts[best[2]]['cut'] = q['base'] - .25  # Hauswand endet ueber dem Tor
            q['tile'] = k; used.add(best[2]); rects.append(q['zone']); out.append(q)
        return out

    def fit(self, g, u, t, fp, inner, base, ground, rects, own):
        floor = base - 3.4; R = lambda a0, a1, h, o=0: Polygon([g + u * a0 + t * (o - h), g + u * a1 + t * (o - h), g + u * a1 + t * (o + h), g + u * a0 + t * (o + h)]); hall = None
        for W, D in ((26, 32), (26, 24), (18, 32), (18, 24), (26, 17), (18, 17), (16.4, 24), (16.4, 16)):
            for o in (0, 2.5, -2.5):
                if inner.contains(R(-D - .2, -.3, W / 2 + .2, o)): hall = (W, D, o); break
            if hall: break
        if not hall: return None
        for L in (20, 23, 26):
            top = g + u * L; h = ground(*top)
            if not 2 < h - floor < L * .205: continue
            z = R(.05, L, 3.4)
            if any(i != own for i in self.houses.query(z, 'intersects')) or self.hits(self.bt, z) or self.hits(self.mt, z) or any(z.intersects(r) for r in rects): continue
            if any(self.W[i][0].distance(z) < (self.W[i][2] / 2 if self.W[i][1]['highway'] != 'service' else -1) for i in self.wt.query(z.buffer(9))): continue
            near = None
            for i in self.wt.query(Point(top).buffer(30)):
                l, w, _ = self.W[i]
                if w['highway'] not in verkehr.RANK or w['highway'] == 'track': continue
                q = np.array(shapely.get_coordinates(shapely.shortest_line(Point(top), l))[1]); d = np.linalg.norm(q - top)
                if near and d >= near[0]: continue
                v = LineString([top - u * .3, top + u * 2, q]) if (q - top) @ u > 2 else LineString([top - u * .3, top + u * 3, q])
                if d < 30 and (q - top) @ u > -3 and not self.hits(self.houses, v.buffer(1.7)) and not v.buffer(2, cap_style='flat').intersects(R(.1, L - 1.5, 2.9)): near = (d, v)
            if not near: continue
            W, D, o = hall; return dict(x=float(g[0]), y=float(g[1]), u=[float(v) for v in u], t=[float(v) for v in t], w=5.8, L=L, W=W, D=D, off=o, floor=floor, base=base, zone=shapely.union_all([z, R(-D, 0, W / 2, o)]), ramp=R(0, L, 2.9), way=near[1].buffer(2.7, cap_style='flat'))
        return None

    def paths(self, garages):
        """Jedes Haus bekommt einen Weg zur Strasse, jede Garage eine Zufahrt; lose Wegenden werden angeschlossen. Liefert [(Flaeche, Klasse)]."""
        out = []; holes = shapely.STRtree([g['ramp'].buffer(.6) for g in garages]) if garages else None
        def free(line, w, ok=()):
            z = line.buffer(w / 2, cap_style='flat'); return not any(i not in ok for i in self.houses.query(line, 'intersects')) and not self.hits(self.bt, z) and not (holes is not None and self.hits(holes, z)) and self.region.contains(line)
        def link(fp, own, reach, w, car):
            C = np.array(fp.exterior.coords); best = None; near = [i for i in self.wt.query(fp.buffer(reach), 'intersects') if not car or self.W[i][1]['highway'] in verkehr.RANK]
            for a, b in zip(C, C[1:]):
                l = np.linalg.norm(b - a)
                if l < 2.2: continue
                m = (a + b) / 2; n = np.array([b[1] - a[1], a[0] - b[0]]) / l; n = -n if fp.contains(Point(m + n * .2)) else n
                for i in near:
                    q = np.array(shapely.get_coordinates(shapely.shortest_line(Point(m), self.W[i][0]))[1]); d = np.linalg.norm(q - m)
                    if d > reach + self.W[i][2] / 2 or (q - m) @ n < .6 * d: continue
                    line = LineString([m + n * .05, q])
                    if (best is None or d < best[0]) and free(line, w, (own,)): best = (d, line)
            return best and best[1]
        for i, p in enumerate(self.parts):
            fp = p['fp']
            if fp.geom_type != 'Polygon' or p['code'] == '1610' or not p['wall']: continue
            small = p['code'] == '2463'
            if not small and not (45 < fp.area < 900 and p['top'] - p['base'] > 3.5) or small and not 12 < fp.area < 200: continue
            if any(self.W[k][0].distance(fp) < self.W[k][2] / 2 + (1.2 if small else 2.2) for k in self.wt.query(fp.buffer(9)) if not small or self.W[k][1]['highway'] in verkehr.RANK): continue
            l = link(fp, i, 16 if small else 24, 2.7 if small else 1.4, small)
            if l: out.append((l.buffer(1.35 if small else .7, cap_style='flat'), 'service' if small else 'path'))
        key = lambda c: (round(c[0], 1), round(c[1], 1)); deg = {}
        for l, t, w in self.W:
            for k, c in enumerate(l.coords): deg[key(c)] = deg.get(key(c), 0) + 1
        for n, (l, t, w) in enumerate(self.W):
            if t['highway'] not in ('footway', 'path', 'service', 'cycleway', 'pedestrian'): continue
            for c in (l.coords[0], l.coords[-1]):
                q = Point(c)
                if deg[key(c)] > 1 or not self.region.contains(q) or self.hits(self.houses, q.buffer(w / 2 + .3)): continue
                near = [(self.W[k][0].distance(q), k) for k in self.wt.query(q.buffer(12)) if k != n]
                if any(d < self.W[k][2] / 2 + .4 for d, k in near): continue
                cand = [shapely.shortest_line(q, self.W[k][0]) for d, k in sorted(near)[:3]] + [shapely.shortest_line(q, self.fp[k]) for k in self.houses.query(q.buffer(9), 'intersects')]; cand = [v for v in cand if .3 < v.length < 12 and free(LineString([v.coords[0], v.interpolate(max(.1, v.length - .1)).coords[0]]), w)]
                if cand: v = min(cand, key=lambda v: v.length); W = min(w, 3.4); out.append((v.buffer(W / 2, cap_style='square'), 'service' if t['highway'] == 'service' else 'path'))
        return out
