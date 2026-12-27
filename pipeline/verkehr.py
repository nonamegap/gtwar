# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Vorfahrt, Schilder, Ampeln und Markierungen nach StVO und RMS, abgeleitet aus OSM. Karte: x Ost, y Nord, relativ zum Ursprung."""
import math, random
from collections import defaultdict
import numpy as np
import shapely
import shapely.affinity
from shapely.geometry import LineString, Point, Polygon

RANK = {'motorway': 0, 'motorway_link': 4.5, 'primary': 1, 'primary_link': 1.5, 'secondary': 2, 'secondary_link': 2.5, 'tertiary': 3, 'tertiary_link': 3.5, 'unclassified': 4, 'residential': 5, 'living_street': 6}
TOWN = 50
key = lambda p: (round(float(p[0]) * 10), round(float(p[1]) * 10))


def unit(v): l = math.hypot(*v); return (v[0] / l, v[1] / l) if l > 1e-9 else (1., 0.)
def limit(t):
    m = str(t.get('maxspeed', '')); return int(m) if m.isdigit() else TOWN if m.endswith('urban') else 999 if m == 'none' else None
def zone(t): return next((n for n in (30, 20) if any(str(t.get(k, '')).lower().endswith(s) for k in ('source:maxspeed', 'maxspeed:type', 'zone:maxspeed') for s in (f'zone{n}', f':{n}'))), None) or (30 if limit(t) == 30 and t['highway'] in ('residential', 'unclassified') else None)
def ring(t): return t.get('junction') in ('roundabout', 'circular')
def oneway(t): return 1 if t.get('oneway') in ('yes', '1') or ring(t) or t['highway'] == 'motorway' else -1 if t.get('oneway') == '-1' else 0


def lanes(t, w):
    """Fahrstreifen (vorwaerts, rueckwaerts) und die Pfeile je Streifen."""
    n = lambda k: int(t[k]) if str(t.get(k, '')).isdigit() else None; split = lambda k: t[k].split('|') if t.get(k) else None
    if oneway(t): L = split('turn:lanes') or split('turn:lanes:forward'); return max(1, n('lanes') or (len(L) if L else 2 if t['highway'] == 'motorway' else 1)), 0, L, None
    F, B = split('turn:lanes:forward'), split('turn:lanes:backward'); a = n('lanes') or 2; f = n('lanes:forward') or (len(F) if F else None); b = n('lanes:backward') or (len(B) if B else None)
    if f is None and b is None: f = a // 2; b = a - f
    elif f is None: f = max(1, a - b)
    elif b is None: b = max(1, a - f)
    return max(1, f), max(1, b), F, B


def lines(t, w, rule):
    """Laengslinien einer Fahrbahn: (Meter rechts der Mitte, Strich, Luecke, Breite, Art). Art: spur, mitte, rand."""
    if t['highway'] in ('service', 'track', 'living_street') or w < 2: return []
    f, b, *_ = lanes(t, w); n = f + b; v = limit(t) or 50; fast = t['highway'] in ('motorway', 'motorway_link'); land = v >= 70 and not fast; on, off_, wd = (6, 12, .15) if fast else (4, 8, .12) if land else (3, 6, .12); out = []
    centre = rule.get('centerLine') or t['highway'] == 'unclassified' and not zone(t) and v > 30
    for i in range(1, n):
        mid = i == b and b
        if ring(t) or mid and n == 2 and not (centre and w >= 5.5 and t.get('lane_markings') != 'no'): continue
        out.append((-w / 2 + w / n * i, *((6, 0) if mid and n > 3 else (on, off_)), wd, 'mitte' if mid else 'spur'))
    if fast or land and rule.get('centerLine'): out += [(o * (w / 2 - (.45 if fast else .25)), 6, 0, .3 if t['highway'] == 'motorway' else .15 if fast else .12, 'rand') for o in (1, -1)]
    return out


class Arm:
    """Ein Ast, der von einer Kreuzung wegfuehrt."""
    def __init__(s, P, t, w, i, d):
        s.t, s.w, s.d = t, w, d; s.line = LineString(P[i:] if d > 0 else P[i::-1]); s.L = s.line.length; q = s.line.interpolate(min(9, s.L)); s.u = unit((q.x - P[i][0], q.y - P[i][1])); o = oneway(t); s.out = o in (0, d); s.inn = o in (0, -d); s.rank = RANK[t['highway']]
    def at(s, r):
        """Punkt r Meter vor der Kreuzung und die Fahrtrichtung zur Kreuzung hin."""
        a, b = s.line.interpolate(r), s.line.interpolate(max(0, r - 1)); u = unit((b.x - a.x, b.y - a.y)) if r > .5 else (-s.u[0], -s.u[1]); return (a.x, a.y), u
    def side(s):
        """Fahrbahnteil des Verkehrs zur Kreuzung hin, rechts ist positiv. Bei ungleichen Spuren liegt die Mittellinie nicht in der Mitte."""
        if oneway(s.t): return -s.w / 2, s.w / 2
        f, b, *_ = lanes(s.t, s.w); other = f if s.d > 0 else b; return -s.w / 2 + s.w / (f + b) * other, s.w / 2


def off(p, u, r): return p[0] + u[1] * r, p[1] - u[0] * r  # r Meter nach rechts


class Verkehr:
    def __init__(self, world, limits=()):
        self.marks, self.signs, self.stops, self.arrows, self.islands, self.furt = [], [], [], [], [], []; self.w = world
        roads = [(P, t, world.width(t)) for P, t in world.ways if t.get('highway') in RANK and t.get('area') != 'yes' and t.get('tunnel') not in ('yes', 'building_passage') and t.get('access') not in ('no', 'private')]
        self.roads = roads; self.tree = shapely.STRtree([LineString(P) for P, *_ in roads]); A = self.arms = defaultdict(list)
        for P, t, w in roads:
            if len(P) > 2 and np.allclose(P[0], P[-1]): P = P[:-1]; loop = True
            else: loop = False
            for i in range(len(P)):
                if i < len(P) - 1 or loop: A[key(P[i])].append(Arm(np.r_[P[i:], P[:i + 1]] if loop else P, t, w, 0 if loop else i, 1))
                if i > 0 or loop: A[key(P[i])].append(Arm(np.r_[P[i:], P[:i + 1]][::-1] if loop else P, t, w, 0 if loop else i, 1 if loop else -1)); 
                if loop: A[key(P[i])][-1].d = -1; A[key(P[i])][-1].out = oneway(t) in (0, -1); A[key(P[i])][-1].inn = oneway(t) in (0, 1)
        self.pos = {}
        for P, *_ in roads:
            for p in P: self.pos.setdefault(key(p), (float(p[0]), float(p[1])))
        self.joint = {k: L for k, L in A.items() if len(L) >= 3}; self.jt = shapely.STRtree([Point(self.pos[k]) for k in self.joint]); self.jk = list(self.joint)
        self.placed = defaultdict(list); self.nodes = [(tuple(map(float, p)), t) for p, t in world.nodes]
        self.towns = []; self.lights(); self.priority(); self.speed(); self.oneways(); self.crossings(); self.rounds(); self.lane_arrows(); self.town(limits); self.misc()

    # Hilfen ------------------------------------------------------------
    def free(self, p, slack=.25):
        q = Point(p); return all(self.tree.geometries[i].distance(q) > self.roads[i][2] / 2 + slack for i in self.tree.query(q.buffer(10)))
    def sign(self, code, p, u, lat, text='', gap=0, pair=0):
        """Schild am rechten Rand (lat Meter neben der Mitte), Blick gegen die Fahrtrichtung u."""
        if gap and any(math.hypot(p[0] - q[0], p[1] - q[1]) < gap and u[0] * q[2] + u[1] * q[3] > .6 for q in self.placed[code]): return False
        for more in (.6, 1.1, 1.8, 2.8):
            q = off(p, u, lat + math.copysign(more, lat))
            if self.free(q): break
        else: return False
        same = next((s for s in self.signs if abs(s[1] - q[0]) + abs(s[2] - q[1]) < 1.2 and s[3] * u[0] + s[4] * u[1] > .8), None) if pair else None
        if same: same[5].append([code, text])
        else: self.signs.append([code, *q, *u, [[code, text]]])
        self.placed[code].append((*p, *u)); return True
    def line(self, kind, p, u, a, b): self.marks.append([kind, *p, *u, a, b])
    def near_joint(self, p, r): i = self.jt.query(Point(p).buffer(r)); return sorted(((math.hypot(self.pos[self.jk[k]][0] - p[0], self.pos[self.jk[k]][1] - p[1]), self.jk[k]) for k in i))
    @staticmethod
    def reach(arm, others):
        """Abstand der Halt- oder Wartelinie von der Kreuzungsmitte."""
        r = 0.
        for o in others:
            if o is arm or (o.t is arm.t and False): continue
            c = abs(arm.u[0] * o.u[1] - arm.u[1] * o.u[0])
            if c > .35: r = max(r, (o.w / 2 + .4) / c + arm.w / 2 * abs(arm.u[0] * o.u[0] + arm.u[1] * o.u[1]) / c * .5)
        return min(max(r, 2.5), 13)

    # Ampeln ------------------------------------------------------------
    def lights(self):
        S = [(p, t) for p, t in self.nodes if t.get('highway') == 'traffic_signals' or (t.get('highway') == 'crossing' and t.get('crossing') == 'traffic_signals')]; stops = self.stops; own = []
        for p, t in S:
            L = self.arms.get(key(p), []); d = t.get('traffic_signals:direction') or t.get('direction')
            if not L: continue
            if len(L) <= 2:
                J = [k for r, k in self.near_joint(p, 40) if r > 2]; go = []
                for a in L:  # Ast fuehrt weg: Verkehr auf diesem Ast faehrt auf p zu
                    if not a.inn: continue
                    heading = 'backward' if a.d > 0 else 'forward'
                    if d in ('forward', 'backward'): ok = heading == d
                    elif J and t.get('highway') == 'traffic_signals': q = self.pos[J[0]]; ok = -a.u[0] * (q[0] - p[0]) - a.u[1] * (q[1] - p[1]) > 0
                    else: ok = True
                    if ok: go.append(a)
                for a in go:
                    ped = t.get('highway') == 'crossing' or not J; r = 3.2 if ped else 0; q, u = a.at(min(r, a.L * .5)); own.append((q, u)); stops.append(dict(p=q, u=u, a=a, w=a.w, ped=ped))
                    if ped: self.furt.append([*p, *u, a.w])
        for p, t in S:
            L = self.arms.get(key(p), [])
            if len(L) < 3 or any(ring(a.t) for a in L): continue
            for a in L:
                if not a.inn or a.L < 14 and len(self.arms.get(key(a.line.coords[-1]), [])) > 2: continue
                q, u = a.at(min(self.reach(a, L) + 3.6, a.L * .7))
                if any(math.hypot(q[0] - o[0][0], q[1] - o[0][1]) < 40 and u[0] * o[1][0] + u[1] * o[1][1] > .7 and abs((o[0][0] - q[0]) * u[1] - (o[0][1] - q[1]) * u[0]) < 5 for o in own): continue
                stops.append(dict(p=q, u=u, a=a, w=a.w, ped=False)); m = off((q[0] + u[0] * 2.4, q[1] + u[1] * 2.4), u, 0); self.furt.append([*m, *u, a.w])
        n = len(stops); g = list(range(n))
        def root(i):
            while g[i] != i: g[i] = g[g[i]]; i = g[i]
            return i
        for i in range(n):
            for j in range(i):
                if math.hypot(stops[i]['p'][0] - stops[j]['p'][0], stops[i]['p'][1] - stops[j]['p'][1]) < 48: g[root(i)] = root(j)
        groups = defaultdict(list)
        for i in range(n): groups[root(i)].append(stops[i])
        for gid, L in enumerate(groups.values()):
            m = min(L, key=lambda s: (s['a'].rank, -s['w']))
            for s in L: s['g'] = gid; c = abs(s['u'][0] * m['u'][0] + s['u'][1] * m['u'][1]); s['ph'] = 0 if c > .7 else 1; self.line('stop', s['p'], s['u'], *s['a'].side())
        self.lit = shapely.STRtree([Point(s['p']) for s in stops]) if stops else None
    def signalled(self, p, r=22): return self.lit is not None and len(self.lit.query(Point(p).buffer(r)))

    # Vorfahrt ----------------------------------------------------------
    def priority(self):
        tagged = [(p, t) for p, t in self.nodes if t.get('highway') in ('give_way', 'stop')]; done = []
        for p, t in tagged:
            L = self.arms.get(key(p), []); d = t.get('direction'); J = [k for r, k in self.near_joint(p, 40) if r > .5]; stop = t['highway'] == 'stop'
            for a in L:
                if not a.inn: continue
                if d in ('forward', 'backward'): ok = ('backward' if a.d > 0 else 'forward') == d
                elif len(L) == 2 and J: q = self.pos[J[0]]; ok = -a.u[0] * (q[0] - p[0]) - a.u[1] * (q[1] - p[1]) > 0
                else: ok = False
                if ok and len(L) == 2: q, u = a.at(0); done.append((q, u)); self.give(a, q, (-a.u[0], -a.u[1]), stop, J)
        for k, L in self.joint.items():
            p = self.pos[k]
            if any(a.rank == 0 for a in L): continue
            R = [a for a in L if ring(a.t)]
            if R:
                for a in L:
                    if ring(a.t) or not a.inn: continue
                    w = max(r.w for r in R); q, u = a.at(min(w / 2 + .6, a.L * .6)); done.append((q, u)); self.give(a, q, u, False, [k], True)
                continue
            if self.signalled(p): continue
            best = min(a.rank for a in L); main = [a for a in L if a.rank == best]
            if best > 4 or len(main) < 2 or len(main) == len(L): continue
            if all(zone(a.t) for a in L): continue  # rechts vor links
            for a in L:
                if a.rank == best or not a.inn: continue
                q, u = a.at(min(self.reach(a, main), a.L * .7))
                if any(math.hypot(q[0] - o[0][0], q[1] - o[0][1]) < 16 and u[0] * o[1][0] + u[1] * o[1][1] > .5 for o in done): continue
                done.append((q, u)); self.give(a, q, u, False, [k])
            for a in main:
                if a.inn and a.L > 14: q, u = a.at(min(a.L * .8, 14)); self.sign('306' if best <= 3 else '301', q, u, a.w / 2, gap=170 if best <= 3 else 30)
    def give(self, a, q, u, stop, J, circle=False):
        self.line('stop' if stop else 'ring' if circle else 'wait', q, u, *a.side()); b = (q[0] - u[0] * .6, q[1] - u[1] * .6); code = '206' if stop else '205'
        if self.sign(code, b, u, a.w / 2, gap=5) and circle: self.signs[-1][5].append(['215', ''])
        if circle and a.t['highway'] != 'residential' and a.w >= 6: self.sign('222', (q[0], q[1]), u, -.01, gap=5) if False else None

    # Tempo -------------------------------------------------------------
    def speed(self):
        for k, L in self.arms.items():
            if len(L) < 2: continue
            for a in L:
                if not a.out or ring(a.t) or a.L < 12: continue
                v, z = limit(a.t), zone(a.t); O = [o for o in L if o.t is not a.t and o.inn and not ring(o.t)]
                if not O or v is None: continue
                p, u = a.at(min(9, a.L * .4)); u = (-u[0], -u[1]); hw = a.t['highway']
                if hw == 'living_street':
                    if any(o.t['highway'] != 'living_street' for o in O): self.sign('325.1', p, u, a.w / 2, gap=25)
                elif z:
                    if any(zone(o.t) != z and o.t['highway'] != 'living_street' for o in O): self.sign(f'274.1-{z}', p, u, a.w / 2, gap=25)
                else:
                    if any(zone(o.t) for o in O) and all(zone(o.t) or limit(o.t) != v for o in O) and v == TOWN and hw in ('residential', 'unclassified'): self.sign(f'274.2-{zone(next(o for o in O if zone(o.t)).t)}', p, u, a.w / 2, gap=25)
                    elif v == 999:
                        if any(limit(o.t) not in (999, None) for o in O): self.sign('282', p, u, a.w / 2, gap=200)
                    elif all(limit(o.t) not in (v, None) for o in O) and (v != TOWN or any((limit(o.t) or 0) > TOWN for o in O)): self.sign(f'274-{v}', p, u, a.w / 2, gap=60)
                if hw == 'motorway_link' and any(RANK[o.t['highway']] in (1, 2, 3) for o in O) and oneway(a.t): self.sign('330.1', p, u, a.w / 2, gap=60)
        far = [a for a in self.arms.values() if len(a) == 1]  # Sackgassen: Schild an der Einfahrt
        for (a,) in far:
            if a.t['highway'] not in ('residential', 'unclassified') or not 25 < a.L < 260: continue
            e = key(a.line.coords[-1]); L = self.arms.get(e, [])
            if len(L) < 3 or any(len(self.arms[key(c)]) > 2 for c in a.line.coords[1:-1]): continue
            q = a.line.interpolate(a.L - 8); b = a.line.interpolate(a.L - 9); self.sign('357', (q.x, q.y), unit((b.x - q.x, b.y - q.y)), a.w / 2, gap=20)

    def oneways(self):
        for k, L in self.joint.items():
            for a in L:
                if not oneway(a.t) or ring(a.t) or a.t['highway'] in ('motorway', 'motorway_link') or a.L < 20 or a.t.get('dual_carriageway') == 'yes' or a.rank < 3 or any(ring(o.t) for o in L): continue
                p, u = a.at(min(self.reach(a, L) + 1.5, a.L * .4)); u = (-u[0], -u[1])
                if a.out: self.sign('220', p, u, a.w / 2, gap=12)
                else: self.sign('267', p, u, a.w / 2, gap=12); self.sign('267', p, u, -a.w / 2)

    def crossings(self):
        self.zebra = []
        for p, t in self.nodes:
            if t.get('highway') != 'crossing' and t.get('crossing') not in ('zebra', 'marked'): continue
            if not (t.get('crossing') in ('zebra', 'marked') or t.get('crossing_ref') == 'zebra' or t.get('crossing:markings') in ('zebra', 'yes')) or t.get('crossing') == 'traffic_signals': continue
            L = [a for a in self.arms.get(key(p), []) if a.rank > 0]
            if not L or self.signalled(p, 9): continue
            a = L[0]; self.zebra.append([*p, *a.u, a.w])
            for a in L:
                if a.inn and a.L > 5: q, u = a.at(2.7); self.sign('350', q, u, a.w / 2, gap=8)

    def rounds(self):
        R = [LineString(P) for P, t, w in self.roads if ring(t)]; W = {id(l): w for l, (P, t, w) in zip(R, [r for r in self.roads if ring(r[1])])}
        for g in shapely.get_parts(shapely.polygonize(R)):
            c = g.centroid; w = np.mean([W[id(l)] for l in R if l.distance(g.exterior) < .5]); r = min(c.distance(g.exterior) - w / 2, 40)
            if r < 1.2: continue
            into = []
            for x, y in g.exterior.coords[:-1]:
                into += [[-a.u[0], -a.u[1]] for a in self.arms.get(key((x, y)), []) if not ring(a.t) and a.inn]
            self.islands.append([c.x, c.y, round(r, 1), into])

    def lane_arrows(self):
        for P, t, w in self.roads:
            f, b, F, B = lanes(t, w); n = f + b; lw = w / n
            for L, d in ((F, 1), (B, -1)):
                if not L: continue
                l = LineString(P if d > 0 else P[::-1]); own = b if d > 0 else f
                for back in (13, 33):
                    if l.length < back + 6: continue
                    a, e = l.interpolate(l.length - back), l.interpolate(l.length - back + 1); u = unit((e.x - a.x, e.y - a.y))
                    for i, k in enumerate(L):
                        if k and k != 'none': self.arrows.append([*off((a.x, a.y), u, -w / 2 + lw * (own + i + .5)), *u, k])

    def tafel(self, code, p, u, lat, name, gap):
        """Je Ortseinfahrt genau eine Tafel, je Ausfahrt genau eine durchgestrichene."""
        if any(q[0] == (code, name) and math.dist(p, q[1]) < gap and u[0] * q[2][0] + u[1] * q[2][1] > -.2 for q in self.towns): return False
        ok = self.sign(code, p, u, lat, name)
        if ok: self.towns.append(((code, name), p, u))
        return ok

    def town(self, limits):
        """Ortstafeln aus OSM."""
        for p, t, inside in limits:
            i = self.tree.nearest(Point(p)); P, tag, w = self.roads[i]; l = LineString(P)
            if l.distance(Point(p)) > 14: continue
            s = l.project(Point(p)); a, b = l.interpolate(max(0, s - 1)), l.interpolate(s + 1); u = unit((b.x - a.x, b.y - a.y)); c = l.interpolate(s); c = (c.x, c.y); fwd = back = 0
            for r in (60, 120, 220, 350):
                fwd, back = (inside(c[0] + u[0] * k, c[1] + u[1] * k) for k in (r, -r))
                if abs(fwd - back) > .5: break
            if back > fwd: u = (-u[0], -u[1])
            nm = t.get('name') or ''
            o = oneway(tag) * (1 if u[0] * (b.x - a.x) + u[1] * (b.y - a.y) > 0 else -1)
            if o >= 0: self.tafel('310', c, u, w / 2, nm, 60)
            if o <= 0: self.tafel('311', c, (-u[0], -u[1]), w / 2, nm, 60)

    def border(self, name, area, edge):
        """Ortstafeln, wo eine Strasse ueber die Gemeindegrenze fuehrt (edge = Kartenrand, dort keine)."""
        n = 0
        for P, t, w in self.roads:
            if RANK.get(t['highway'], 9) > 6 or t.get('bridge', 'no') != 'no' or t.get('tunnel'): continue
            l = LineString(P); x = l.intersection(area.boundary)
            for q in getattr(x, 'geoms', [x]):
                if q.is_empty or q.geom_type != 'Point' or edge.distance(q) < 40: continue
                s = l.project(q); a, b = l.interpolate(max(0, s - 1)), l.interpolate(s + 1); u = unit((b.x - a.x, b.y - a.y))
                if not area.contains(Point(q.x + u[0] * 8, q.y + u[1] * 8)): u = (-u[0], -u[1])
                o = oneway(t) * (1 if u[0] * (b.x - a.x) + u[1] * (b.y - a.y) > 0 else -1)
                if o >= 0: n += self.tafel('310', (q.x, q.y), u, w / 2, name, 60)
                if o <= 0: self.tafel('311', (q.x, q.y), (-u[0], -u[1]), w / 2, name, 60)
        return n

    def misc(self):
        for p, t in self.nodes:
            if t.get('railway') == 'level_crossing':
                for a in self.arms.get(key(p), []):
                    if a.inn and a.L > 6: q, u = a.at(5.5); self.sign('201', q, u, a.w / 2, gap=6); self.line('stop', q, u, *a.side())
        for P, t in self.w.ways:  # Rad- und Fusswege
            hw = t.get('highway'); both = t.get('bicycle') == 'designated' and t.get('foot') == 'designated'
            code = ('241' if t.get('segregated') == 'yes' else '240') if both else '237' if hw == 'cycleway' and t.get('foot') in (None, 'no') else '239' if hw == 'pedestrian' else None
            if not code or t.get('area') == 'yes' or LineString(P).length < 25: continue
            for q, r in ((P[0], P[1]), (P[-1], P[-2])):
                if any(True for _ in self.tree.query(Point(q).buffer(9))): u = unit((r[0] - q[0], r[1] - q[1])); self.sign(code, (q[0] + u[0] * 3, q[1] + u[1] * 3), u, 1.2, gap=60)


def stalls(poly, blocked):
    """Parkbuchten in einer Parkplatzflaeche: [(x, y, ux, uy)] Mitte und Richtung der Bucht. Die ergiebigste von mehreren Anordnungen gewinnt."""
    if poly.area < 60: return []
    c = np.array(shapely.simplify(poly, 1).exterior.coords); d = np.diff(c, axis=0); far = np.argsort(-np.hypot(*d.T))[:2]; R0 = shapely.minimum_rotated_rectangle(poly); best = []
    turn = lambda v: shapely.affinity.rotate(shapely.box(*shapely.affinity.rotate(poly, -v, origin=(0, 0), use_radians=True).bounds), v, origin=(0, 0), use_radians=True)
    for R in [R0, *[turn(math.atan2(d[i][1], d[i][0])) for i in far]]:
        for side in (0, 1):
            for start in (0, 1.6):
                L = rows(poly, blocked, R, side, start); best = L if len(L) > len(best) + 1 else best
    return best


def rows(poly, blocked, R, side, start):
    if R.geom_type != 'Polygon': return []
    c = np.array(R.exterior.coords); a, b = c[1] - c[0], c[2] - c[1]; L, W = np.linalg.norm(a), np.linalg.norm(b); o = c[0]
    if (L < W) != bool(side): o, a, b, L, W = c[1], b, -a, W, L
    if W < 4.6: return []
    a, b = a / L, b / W; lines_ = [(2.6 + start, -1)] if W < 10.5 else []; y = 2.6 + start
    if not lines_:
        while y < W - 2.4: lines_.append((y, -1)); y2 = y + 11.2; lines_.append((y2, 1)); y = y2 + 5.2
        lines_ = [r for r in lines_ if r[0] < W - 2.3]
    zone = poly.buffer(-.15).difference(blocked); shapely.prepare(zone); out = []
    for y, s in lines_:
        for x in np.arange(1.6, L - 1.4, 2.5):
            m = o + a * x + b * y; q = Polygon([m + a * i * 1.2 + b * j * 2.45 for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            if zone.contains(q): out.append((float(m[0]), float(m[1]), float(b[0] * s), float(b[1] * s)))
    return out
