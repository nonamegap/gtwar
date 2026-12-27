# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""OSM-Tags -> Flaechen, Fahrbahnmarkierungen, Bruecken, Mauern, Baeume, Laternen. Alle Regeln stehen in rules.json."""
import json, math, random, re
from collections import defaultdict
import numpy as np
import shapely
from shapely.geometry import LineString, Polygon, Point, box
from shapely.ops import polygonize, linemerge
from pyproj import Transformer
import verkehr

CLASS = dict(urban=0, asphalt=1, sidewalk=2, paving=3, gravel=4, water=5, ballast=6, pitch=7, forest=8, grass=9, concrete=10, path=11, service=12)
ORDER = ['asphalt', 'sidewalk', 'service', 'paving', 'path', 'water', 'gravel', 'ballast', 'pitch', 'forest', 'grass', 'concrete']
AREA = {('landuse', 'railway'): 'ballast', ('landuse', 'industrial'): 'concrete', ('landuse', 'commercial'): 'concrete', ('landuse', 'retail'): 'concrete', ('landuse', 'construction'): 'gravel',
        ('landuse', 'grass'): 'grass', ('landuse', 'village_green'): 'grass', ('landuse', 'farmland'): 'grass', ('landuse', 'meadow'): 'grass', ('landuse', 'orchard'): 'grass', ('landuse', 'vineyard'): 'grass', ('landuse', 'forest'): 'forest',
        ('natural', 'wood'): 'forest', ('natural', 'scrub'): 'forest', ('natural', 'beach'): 'gravel', ('natural', 'water'): 'water', ('leisure', 'park'): 'grass', ('leisure', 'garden'): 'grass',
        ('leisure', 'pitch'): 'pitch', ('leisure', 'playground'): 'gravel', ('amenity', 'parking'): 'service', ('amenity', 'fuel'): 'service'}


def number(s, d=None):
    m = re.match(r'\s*(\d+(?:[.,]\d+)?)', s or ''); return float(m[1].replace(',', '.')) if m else d


def robust(op, *args):
    """Verschneidung auf festem Raster; scheitert sie an Rundung, wird bereinigt und etwas groeber gerechnet."""
    fix = lambda g: g if g.is_valid else g.buffer(0)
    args = [[fix(g) for g in a] if isinstance(a, (list, tuple)) else fix(a) for a in args]
    for grid in (.001, .002, .005, .01, None):
        try: return fix(op(*args, grid_size=grid))
        except shapely.errors.GEOSException: pass
    raise RuntimeError('Flaechen lassen sich nicht verschneiden')


def faces(g):
    """Nur die Flaechen einer Geometrie, ohne Linien- und Punktreste."""
    p = shapely.get_parts(g); p = p[(shapely.get_type_id(p) == 3)] if len(p) else p
    return shapely.multipolygons(list(p)) if len(p) else Polygon()


LONGER = [(45426255, 45426256)]  # Tunnel, anschliessender Weg
STRETCH = [(156852664, 23093788, 156852642, 5.5)]  # zu kurz gezeichnete Bruecken: Bruecke, Weg davor, Weg danach, Meter je Seite

class Osm:
    def __init__(self, paths, rules, origin, tile, limit=None):
        self.R = rules; self.t = Transformer.from_crs(4326, 25832, always_xy=True); self.o = origin; self.tile = tile
        self.zone = tile.buffer(12); E = list({(e['type'], e['id']): e for p in paths for e in json.loads(p.read_bytes())['elements']}.values())
        self.ways, self.nodes, self.areas, self.buildings, self.parks = [], [], [], [], []; self.vines = []; self.traffic = self.lanes_ = self.solid = None; self.tunnels = {}  # OSM-Nummer -> Tunnel, 'offen' (normale Strasse) oder 'zu'
        G = {e['id']: e for e in E if e['type'] == 'way' and e['id'] in {i for q in [*LONGER, *[q[:3] for q in STRETCH]] for i in q}}
        for a, b in LONGER:  # Tunnel, die in OSM zu frueh enden: das erste Stueck des naechsten Weges gehoert noch dazu
            if a in G and b in G and G[a]['geometry'][-1] == G[b]['geometry'][0]: G[a]['geometry'] = G[a]['geometry'] + [G[b]['geometry'][1]]; G[b]['geometry'] = G[b]['geometry'][1:]
        for br, a, b, more in STRETCH:
            if not all(i in G for i in (br, a, b)) or G[a]['geometry'][-1] != G[br]['geometry'][0] or G[b]['geometry'][0] != G[br]['geometry'][-1]: continue
            def cut(p, q): f = more / math.dist(*self.xy([p, q])[:, :2]); return {k: p[k] + (q[k] - p[k]) * f for k in ('lat', 'lon')}
            u, v = cut(G[a]['geometry'][-1], G[a]['geometry'][-2]), cut(G[b]['geometry'][0], G[b]['geometry'][1]); G[a]['geometry'] = G[a]['geometry'][:-1] + [u]; G[b]['geometry'] = [v] + G[b]['geometry'][1:]; G[br]['geometry'] = [u, *G[br]['geometry'], v]
        for e in E:
            tags = {**e.get('tags', {}), '_id': e['id']}
            if e['type'] == 'node': self.nodes.append((self.xy([e])[0], tags))
            elif e['type'] == 'way':
                g = e.get('geometry') or []
                if len(g) < 2: continue
                P = self.xy(g); closed = len(P) > 3 and np.allclose(P[0], P[-1])
                if closed and ('building' in tags): self.buildings.append((Polygon(P).buffer(0), tags)); continue
                self.ways.append((P, tags))
                if closed: self.area(Polygon(P).buffer(0), tags)
            elif e['type'] == 'relation' and ('building' in tags or any(k in tags for k, _ in AREA)):
                L = {'outer': [], 'inner': []}
                for m in e['members']:
                    if m['type'] == 'way' and m.get('geometry') and m['role'] in L:
                        q = [p for p in m['geometry'] if p]
                        if len(q) > 1: L[m['role']].append(LineString(self.xy(q)))
                pg = shapely.union_all(list(polygonize(shapely.union_all(L['outer'])))) if L['outer'] else Polygon()
                if L['inner']: pg = pg.difference(shapely.union_all(list(polygonize(shapely.union_all(L['inner'])))))
                if not pg.is_empty:
                    if 'building' in tags: self.buildings += [(p, tags) for p in shapely.get_parts(pg)]
                    else: self.area(pg, tags)
        self.buildings = [(p, t) for p, t in self.buildings if p.geom_type == 'Polygon' and tile.contains(p.centroid)]
        if limit is not None:  # jenseits der Grenze nur Gelaende und Wasser
            shapely.prepare(limit); self.ways = [(P, t) for P, t in self.ways if t.get('bridge', 'no') != 'no' or limit.contains(Point(P[len(P) // 2]))]; self.buildings = [(p, t) for p, t in self.buildings if limit.contains(p.centroid)]
        self.shops = [Point(p) for p, t in self.nodes if 'shop' in t or t.get('amenity') in ('restaurant', 'cafe', 'bar', 'fast_food', 'pharmacy', 'bank', 'pub')]

    def xy(self, g):
        x, y = self.t.transform([p['lon'] for p in g], [p['lat'] for p in g]); return np.c_[np.array(x) - self.o[0], np.array(y) - self.o[1]]

    def area(self, pg, tags):
        if tags.get('landuse') == 'vineyard': self.vines.append(pg)
        for (k, v), c in AREA.items():
            if tags.get(k) == v: self.areas.append((pg, c))
        if tags.get('amenity') == 'parking' and tags.get('parking') not in ('multi-storey', 'underground', 'street_side', 'lane', 'on_kerb'): self.parks += [p for p in shapely.get_parts(pg) if p.geom_type == 'Polygon']
        if tags.get('highway') in ('pedestrian', 'footway') and (tags.get('area') == 'yes' or tags.get('highway') == 'pedestrian'): self.areas.append((pg, 'paving'))

    def hidden(self, t):
        """Liegt der Weg nicht an der Oberflaeche? Tunnel zeichnet tunnel.py; Einschnitte mit layer=-1 sind normale Wege."""
        k = t.get('tunnel', 'no')
        if 'highway' not in t: return k in ('yes', 'building_passage') or (t.get('layer') or '').startswith('-')
        if k == 'no': return self.tunnels.get(t['_id']) == 'zu' or (t.get('layer') or '').startswith('-') and t.get('access') == 'no'
        return k != 'building_passage' and self.tunnels.get(t['_id']) != 'offen'

    def width(self, t):
        r = self.R['highway'][t['highway']]
        w = number(t.get('width')) or (number(t['lanes']) * r.get('laneWidth', 3) if number(t.get('lanes')) else None) or r.get('width') or r['lanes'] * r['laneWidth']
        if t.get('oneway') == 'yes' and 'width' not in t and 'lanes' not in t and r.get('lanes') == 2 and t['highway'] in ('residential', 'unclassified', 'living_street'): w = 4.2
        return min(w, 18)

    def process(self, taken, ground, decks):
        """taken = Grundrisse. Liefert disjunkte Flaechen je Klasse und die Linienobjekte."""
        R = self.R; by = defaultdict(list); roads, walks, bridges = [], [], []
        self.names, self.map, self.decks = [], [], decks
        self.span = shapely.union_all([LineString([p[:2] for p in d['p']]).buffer(d['w'] / 2 + 1.2) for d in decks]) if decks else Polygon()
        for pg, c in self.areas: by[c].append(pg)
        for P, t in self.ways:
            hw, rw = t.get('highway'), t.get('railway')
            if self.hidden(t): continue
            line = LineString(P)
            if not line.intersects(self.zone): continue
            if hw in R['highway']:
                if t.get('area') == 'yes': continue
                r = R['highway'][hw]; w = self.width(t); car = 'lanes' in r
                if car: self.map.append((P, w, hw)); 
                if t.get('name') and (car or hw == 'pedestrian'): self.names.append((P, t['name']))
                if t.get('bridge', 'no') != 'no': bridges.append((P, t, w, hw)); continue
                c = r['class']; s = R['surfaceTag'].get(t.get('surface'))
                if s and not (c == 'asphalt' and s in ('gravel', 'grass')): c = s if c != 'asphalt' or s == 'paving' else c
                by[c].append(line.buffer(w / 2, quad_segs=4))
                if car: roads.append((P, t, w, r))
                sw = r.get('sidewalk', 0); tag = t.get('sidewalk') or t.get('sidewalk:both') or 'both'
                if sw and tag not in ('no', 'none', 'separate'):
                    for side, key in ((1, 'left'), (-1, 'right')):
                        if tag == {'left': 'right', 'right': 'left'}.get(key) or t.get('sidewalk:' + key) in ('no', 'separate'): continue
                        walks.append(line.buffer(side * (w / 2 + sw), single_sided=True, join_style='mitre', mitre_limit=2))
            elif rw in R['railway']:
                if t.get('bridge', 'no') != 'no':
                    if rw == 'rail': bridges.append((P, t, R['railway']['rail']['bed'], 'rail'))
                    continue
                if R['railway'][rw]['bed']: by['ballast'].append(line.buffer(R['railway'][rw]['bed'] / 2, cap_style='flat'))
        by['sidewalk'] = walks
        asphalt = shapely.union_all(by['asphalt'])
        # Rundungen an Einmuendungen
        by['asphalt'] = [asphalt.buffer(3).buffer(-3)]
        self.road = by['asphalt'][0]
        flat, used = {}, Polygon()
        for c in ORDER:
            u = shapely.union_all(by[c]).intersection(self.tile) if by[c] else Polygon()
            if c in ('sidewalk',): u = u.buffer(-0.05).buffer(0.05)
            u = shapely.set_precision(u.difference(used), 0.001); flat[c] = u; used = shapely.union(used, u)
        flat['urban'] = shapely.set_precision(self.tile.difference(used), 0.001)
        rail = [LineString(P).buffer(1.25, cap_style='flat') for P, t in self.ways if t.get('railway') == 'tram' and t.get('bridge', 'no') == 'no' and LineString(P).intersects(self.tile)]
        if rail: rail = shapely.union_all(rail); hit = shapely.set_precision(robust(shapely.intersection, flat['sidewalk'], rail), .001); flat['sidewalk'] = shapely.set_precision(robust(shapely.difference, flat['sidewalk'], rail), .001); flat['paving'] = shapely.set_precision(shapely.union(flat['paving'], hit), .001)  # Gleise queren den Gehweg ohne Bordstein
        self.tidy(flat, taken); self.flat, self.roads = flat, roads; self.solid = shapely.STRtree(shapely.get_parts(taken))
        self.markings(roads); self.high = []; self.rails(); self.high_rails(decks); self.walls(ground)
        self.plants(taken); self.lamps(roads, taken)
        return flat

    def tidy(self, flat, taken):
        """Keine gruenen Fetzen im Strassenraum: schmale Reste zwischen Fahrbahn, Gehweg und Haus werden befestigt."""
        union, minus, cross = (lambda L: robust(shapely.union_all, L)), (lambda a, b: robust(shapely.difference, a, b)), (lambda a, b: robust(shapely.intersection, a, b))
        green = ('urban', 'grass', 'forest', 'gravel', 'concrete', 'pitch'); hard = union([flat[c] for c in ('asphalt', 'sidewalk', 'service', 'paving', 'path')])
        solid = union([hard, cross(taken, self.tile)]); gaps = [minus(solid.buffer(2.4, quad_segs=3).buffer(-2.4, quad_segs=3), solid)]
        gaps += [g for c in ('urban', 'grass') for g in shapely.get_parts(flat[c]) if g.area < 45 and g.distance(hard) < .05]
        # Boden unter und zwischen Bruecken ist Beton statt Wiese
        under = cross(self.span.buffer(1.5).buffer(-1.2), self.tile); fill = faces(cross(union(gaps), self.tile))
        walk = flat['sidewalk']; near = [g for g in shapely.get_parts(fill) if g.area > .02]; raised = union([g for g in near if g.distance(walk) < .05]) if near else Polygon(); plain = minus(fill, raised)
        free = union([flat[c] for c in green]); add = {'sidewalk': cross(raised, free), 'paving': cross(plain, free)}; add['concrete'] = minus(cross(under, free), fill); every = union(list(add.values()))
        for c in green: flat[c] = faces(minus(flat[c], every))
        for c, g in add.items(): flat[c] = faces(union([flat[c], g]))
        # Zweiter Durchgang: Kruemel, die erst durch das Aufraeumen entstanden sind
        firm = robust(shapely.union_all, [flat[c] for c in ('asphalt', 'sidewalk', 'service', 'paving', 'path')]); shapely.prepare(firm)
        for c in ('urban', 'grass', 'forest'):
            keep, crumbs = [], []
            for g in shapely.get_parts(flat[c]):
                if g.area < 45 and firm.dwithin(g, .1): crumbs.append(g); continue
                core = g.buffer(-.35, quad_segs=2); cut = [k for k in shapely.get_parts(robust(shapely.difference, g, core.buffer(.45, quad_segs=2))) if k.area > .02 and firm.dwithin(k, .05)]
                if core.geom_type != 'Polygon': cut += [robust(shapely.intersection, k.buffer(.45, quad_segs=2), g) for k in shapely.get_parts(core) if k.area < 6 and firm.dwithin(k, .6)]
                if cut: cut = robust(shapely.union_all, cut); crumbs.append(cut); g = robust(shapely.difference, g, cut)
                keep.append(g)
            if crumbs: flat[c] = faces(robust(shapely.union_all, keep)); others = robust(shapely.union_all, [flat[k] for k in flat if k != 'paving']); flat['paving'] = faces(robust(shapely.difference, robust(shapely.union_all, [flat['paving'], *crumbs]), others))

    def bridges(self):
        out = []; R = self.R
        for P, t in self.ways:
            if t.get('bridge', 'no') == 'no' or t.get('tunnel') == 'yes' or not LineString(P).intersects(self.zone): continue
            hw, rw = t.get('highway'), t.get('railway')
            if hw in R['highway'] and t.get('area') != 'yes': out.append((P, t, self.width(t), hw))
            elif rw == 'rail': out.append((P, t, R['railway']['rail']['bed'], 'rail'))
        return out

    def markings(self, roads):
        """Quads [x0,y0,x1,y1,Breite,Farbe]: 0 weiss, 1 Schiene, 2 Schwelle, 3 Radfurt rot. Masse nach RMS."""
        q = self.quads = []; ends = defaultdict(list); V = self.traffic or dict(marks=[], zebra=[], arrows=[], furt=[]); inn = self.tile.buffer(-.5)
        for P, t, w, r in roads:
            if t['highway'] in ('service', 'track'): continue
            for i, p in enumerate(P): ends[tuple(np.round(p, 1))].append((w, i in (0, len(P) - 1)))
        cut = [Point(k).buffer(max(x[0] for x in v) / 2 + 2.5) for k, v in ends.items() if sum(1 if x[1] else 2 for x in v) >= 3] + [Point(z[:2]).buffer(3.4) for z in V['zebra']]
        halt = [Point(m[1:3]).buffer(1.2 + abs(m[6])) for m in V['marks']]; nodes = [np.array(k) for k, v in ends.items() if sum(1 if x[1] else 2 for x in v) >= 3]; edge = self.road.boundary.buffer(1.)
        for kind, x, y, ux, uy, a, b in V['marks']:  # hinter der Haltelinie hoeren die Spurlinien auf
            c, u = np.array([x, y]), np.array([ux, uy]); m = np.array([uy, -ux]); D = [d for k in nodes for d in [(k - c) @ u] if 0 < d < 24 and abs((k - c) @ m) < b + 4]; l = min(D) if D else 7; h = b + 1
            cut.append(Polygon([c - m * h, c + m * h, c + m * h + u * l, c - m * h + u * l]))
        keep = shapely.union_all(cut) if cut else Polygon(); solid = shapely.union_all([g.buffer(16) for g in halt]) if halt else Polygon()
        def dash(line, on, off, width, col=0):
            for l in shapely.get_parts(line.intersection(inn)):
                if l.geom_type != 'LineString': continue
                s = 0
                while s < l.length:
                    e = min(s + on, l.length); k = max(1, int((e - s) / 1.5)); pts = [l.interpolate(s + (e - s) * i / k) for i in range(k + 1)]
                    q.extend((a.x, a.y, b.x, b.y, width, col) for a, b in zip(pts, pts[1:])); s = e + off
                    if not off and s >= l.length: break
        def rule(line, on, off, width):  # vor Halt- und Wartelinien durchgezogen
            line = line.difference(keep); dash(line.difference(solid), on, off, width); dash(line.intersection(solid), 6, 0, width)
        for P, t, w, r in roads:
            if t['highway'] in ('service', 'track', 'living_street') or w < 2: continue
            line = LineString(P); fast = t['highway'] in ('motorway', 'motorway_link'); shift = lambda o: line if abs(o) < .01 else line.offset_curve(-o)  # o: nach rechts
            for o, on, off, wd, art in verkehr.lines(t, w, r):
                if art == 'rand': dash(shift(o).intersection(edge).difference(keep), on, off, wd)  # nur wo wirklich der Fahrbahnrand ist
                else: rule(shift(o), on, off, wd)
            if w >= 6 and not fast:  # Schutzstreifen und Radfahrstreifen
                for side, ks in ((1, ('cycleway', 'cycleway:both', 'cycleway:right')), (-1, ('cycleway', 'cycleway:both', 'cycleway:left'))):
                    if any(t.get(k) == 'lane' for k in ks): soft = 'advisory' in (t.get('cycleway:lane'), t.get('cycleway:both:lane'), t.get('cycleway:right:lane')) or w < 9; dash(shift(side * (w / 2 - 1.5)).difference(keep), *((1, 1, .12) if soft else (6, 0, .25)))
        put = lambda c, u, a, b, x, y, col=0: q.append((*(c + u * a + n_(u) * x), *(c + u * b + n_(u) * x), y, col)); n_ = lambda u: np.array([u[1], -u[0]])  # laengs a..b, quer x, Breite y
        ok = lambda m: inn.contains(Point(m))
        for kind, x, y, ux, uy, a, b in V['marks']:
            c, u = np.array([x, y]), np.array([ux, uy])
            if not ok(c): continue
            m = n_(u); mid = c + m * (a + b) / 2 - u * .3  # bis zum wirklichen Fahrbahnrand messen
            def reach(d, lim, more):
                g = LineString([mid, mid + d * (lim + more)]).intersection(self.road); L = [q_.length for q_ in shapely.get_parts(g) if q_.geom_type == 'LineString' and q_.distance(Point(mid)) < .05]; return L[0] if L and L[0] < lim + more - .02 else lim
            h = (b - a) / 2; right = reach(m, h, 3.2); left = reach(-m, h, 3.2 if a < -.45 * (b - a) else 0); a, b = (a + b) / 2 - left + .15, (a + b) / 2 + right - .15
            if kind == 'ring':  # Wartelinie folgt dem Kreisrand
                R = [LineString(P).buffer(w / 2 + .35) for P, t, w, _ in roads if verkehr.ring(t) and LineString(P).distance(Point(c)) < 14]
                if R:
                    zone = Polygon([c + m * a - u * 7, c + m * b - u * 7, c + m * (b + 1.5) + u * 4, c + m * a + u * 4]).intersection(self.road.buffer(-.12)); arc = shapely.union_all(R).boundary.intersection(zone); arc = shapely.line_merge(arc) if arc.geom_type == 'MultiLineString' else arc
                    L = [g for g in shapely.get_parts(arc) if g.geom_type == 'LineString' and g.length > 1.5]
                    if L:
                        g = min(L, key=lambda g: g.distance(Point(c))); k = max(1, round((g.length + .25) / .75)); s = (g.length + .25) / k
                        for i in range(k):
                            p0, p1 = (np.array(g.interpolate(v).coords[0]) for v in (s * i, s * i + s - .25)); q.append((*p0, *p1, .5, 0))
                        continue
            if kind == 'stop': put(c, u, -.5, 0, (a + b) / 2, b - a)
            else:
                k = max(1, round((b - a + .25) / .75)); s = (b - a + .25) / k
                for i in range(k): put(c, u, -.5, 0, a + s * i + (s - .25) / 2, s - .25)
        for x, y, ux, uy, w in V['zebra']:
            c, u = np.array([x, y]), np.array([ux, uy])
            if not ok(c): continue
            for o in np.arange(-w / 2 + .5, w / 2 - .2, 1.): put(c, u, -2, 0, o, .5); put(c, u, 0, 2, o, .5)
        for x, y, ux, uy, w in V['furt']:
            c, u = np.array([x, y]), np.array([ux, uy])
            if not ok(c): continue
            for o in np.arange(-w / 2 + .3, w / 2 - .3, .7): put(c, u, -1.62, -1.5, o + .25, .5); put(c, u, 1.5, 1.62, o + .25, .5)
        for x, y, ux, uy, k in V['arrows']:
            c, u = np.array([x, y]), np.array([ux, uy])
            if not ok(c) or keep.contains(Point(c)): continue
            head = lambda p, d: [q.append((*(p + d * i * .2), *(p + d * (i + 1) * .2), .9 - i * .2, 0)) for i in range(5)]; R = n_(u)
            through = 'through' in k; put(c, u, -2.5, 1.5 if through else .6, 0, .15)
            if through: head(c + u * 1.5, u)
            for word, s in (('left', -1), ('right', 1)):
                if word in k: q.append((*(c + u * .53), *(c + u * .53 + R * s * .55), .15, 0)); head(c + u * .53 + R * s * .55, R * s)
        for x, y, ux, uy, dis in V['park']:  # Parkbuchten, u zeigt von der Gasse in die Bucht
            c, u = np.array([x, y]), np.array([ux, uy]); h = 1.75 if dis else 1.25
            if not ok(c): continue
            put(c, u, -2.5, 2.5, -h, .1); put(c, u, -2.5, 2.5, h, .1)
            if dis:  # blaues Feld mit Rollstuhl
                if math.sin(round(x / 60) * 12.9 + round(y / 60) * 78.2) > .55: put(c, u, -1.75, 1.35, 0, 2.7); q[-1] = (*q[-1][:5], 3)  # meist genuegt das weisse Zeichen, nur auf manchen Parkplaetzen ist das Feld blau
                R = n_(u); g = lambda *P, w=.17: [q.append((*(c + R * a[0] + u * a[1]), *(c + R * b[0] + u * b[1]), w, 4)) for a, b in zip(P, P[1:])]
                g((-.28, .72), (-.28, .98), w=.27); g((-.28, .6), (-.2, -.18), (.34, -.18), (.62, -.86), (.86, -.8)); g((-.25, .3), (.28, .3), w=.13); g(*[(-.02 + .56 * math.cos(a), -.55 + .56 * math.sin(a)) for a in np.linspace(2.2, 5.75, 10)], w=.14)

    def blocked(self, pg):
        """Was in einem Parkplatz keine Bucht sein darf: Haeuser und Fahrgassen."""
        if self.lanes_ is None: L = [LineString(P).buffer(2.7 if t['highway'] == 'service' else self.width(t) / 2 + .5) for P, t in self.ways if t.get('highway') in self.R['highway'] and t['highway'] not in ('footway', 'path', 'steps', 'cycleway')]; self.lanes_ = shapely.STRtree(L)
        near = [self.lanes_.geometries[i] for i in self.lanes_.query(pg)]; h = [self.solid.geometries[i] for i in self.solid.query(pg)] if self.solid is not None else []; return shapely.union_all([*near, *h])

    def rails(self):
        for P, t in self.ways:
            rw = t.get('railway')
            if rw not in self.R['railway'] or t.get('bridge', 'no') != 'no' or t.get('tunnel') == 'yes': continue
            g = self.R['railway'][rw]['gauge'] / 2
            for l in shapely.get_parts(LineString(P).intersection(self.tile)):
                if l.geom_type != 'LineString' or l.length < .2: continue
                k = max(1, int(l.length / 2)); c = np.array([l.interpolate(i / k, True).coords[0] for i in range(k + 1)])
                d = np.gradient(c, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]; n = np.c_[-d[:, 1], d[:, 0]]
                for s in (g, -g):
                    e = c + n * s; self.quads += [(*a, *b, 0.1, 1) for a, b in zip(e, e[1:])]
                if rw == 'rail':
                    for s in np.arange(0.3, l.length, 0.75):
                        p = np.array(l.interpolate(s).coords[0]); i = min(int(s / l.length * k), k); self.quads.append((*(p - n[i] * 1.25), *(p + n[i] * 1.25), 0.26, 2))

    def high_rails(self, decks):
        """Schienen laufen ueber Bruecken weiter, Hoehe vom Deck darunter."""
        L = [(np.array(d['p']), d['w'] / 2 + .6) for d in decks if len(d['p']) > 1]
        def top(x, y):
            best = None
            for p, h in L:
                a, b = p[:-1], p[1:]; e = b[:, :2] - a[:, :2]; l = np.maximum((e ** 2).sum(1), 1e-9); t = np.clip(((x - a[:, 0]) * e[:, 0] + (y - a[:, 1]) * e[:, 1]) / l, 0, 1); D = np.hypot(x - a[:, 0] - e[:, 0] * t, y - a[:, 1] - e[:, 1] * t); k = int(D.argmin())
                if D[k] < h: z = a[k, 2] + (b[k, 2] - a[k, 2]) * t[k]; best = z if best is None else max(best, z)
            return best
        for P, t in self.ways:
            rw = t.get('railway')
            if rw not in self.R['railway'] or t.get('bridge', 'no') == 'no': continue
            g = self.R['railway'][rw]['gauge'] / 2
            for l in shapely.get_parts(LineString(P).intersection(self.tile)):
                if l.geom_type != 'LineString' or l.length < .5: continue
                k = max(1, int(l.length / 2)); c = np.array([l.interpolate(i / k, True).coords[0] for i in range(k + 1)]); d = np.gradient(c, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1), 1e-9)[:, None]; n = np.c_[-d[:, 1], d[:, 0]]; Z = [top(*q) for q in c]
                for i in range(k):
                    if Z[i] is None or Z[i + 1] is None: continue
                    for s in (g, -g): self.high.append((*(c[i] + n[i] * s), Z[i] + .1, *(c[i + 1] + n[i + 1] * s), Z[i + 1] + .1, .1, 1))
                    if rw == 'rail':
                        for f in (.2, .55, .9): q = c[i] + (c[i + 1] - c[i]) * f; z = Z[i] + (Z[i + 1] - Z[i]) * f + .08; self.high.append((*(q - n[i] * 1.25), z, *(q + n[i] * 1.25), z, .26, 2))

    def bridge_graph(self, bridges, ground):
        """Deckhoehen: Anschluesse liegen auf dem Gelaende, alles dazwischen loest ein Laplace-System ueber die Laengen."""
        self.decks = []; key = lambda p: tuple(np.round(p, 1)); cnt = defaultdict(int); out = defaultdict(list)
        for P, *_ in bridges:
            cnt[key(P[0])] += 1; cnt[key(P[-1])] += 1
        bset = {id(P) for P, *_ in bridges}
        for P, t in self.ways:
            if id(P) in bset or not ('highway' in t or 'railway' in t): continue
            for i in range(len(P)):
                if key(P[i]) in cnt: out[key(P[i])] += [P[j] for j in (i - 1, i + 1) if 0 <= j < len(P)]
        fixed = {}
        for P, *_ in bridges:
            for p, q in ((P[0], P[1]), (P[-1], P[-2])):
                k = key(p)
                if out[k] or cnt[k] == 1:
                    d = (p - q) / (np.linalg.norm(p - q) or 1); fixed[k] = max(fixed.get(k, -99), *(ground(*(p + d * s)) for s in (0, 2, 4, 6, 9)))
        # Alle 3 m ein Punkt; gemeinsame Endpunkte teilen sich eine Nummer
        ids, pts, runs = {}, [], []
        def node(p, k=None):
            if k is not None and k in ids: return ids[k]
            pts.append(p); 
            if k is not None: ids[k] = len(pts) - 1
            return len(pts) - 1
        for P, *_ in bridges:
            l = LineString(P); n = max(1, int(np.ceil(l.length / 3))); c = [np.array(l.interpolate(i / n, True).coords[0]) for i in range(n + 1)]
            runs.append([node(c[0], key(P[0])), *[node(q) for q in c[1:-1]], node(c[-1], key(P[-1]))])
        # Gespanntes Seil: gerade zwischen den Anschluessen, aber nie unter dem Gelaende (projizierte Relaxation)
        N = len(pts); low = np.array([ground(*p) + 0.05 for p in pts]) if N else np.zeros(0)
        for (P, t, w, kind), r in zip(bridges, runs):  # auch an den Deckkanten nicht in die Boeschung tauchen
            C = np.array([pts[i] for i in r]); d = np.gradient(C, axis=0) if len(C) > 1 else np.ones((1, 2)); d /= np.maximum(np.linalg.norm(d, axis=1), 1e-6)[:, None]
            for i, c, v in zip(r[1:-1], C[1:-1], d[1:-1]): low[i] = max(low[i], *(ground(c[0] - v[1] * o, c[1] + v[0] * o) + .05 for o in (w / 2, -w / 2)))
        near = [[] for _ in range(N)]
        for r in runs:
            for i, j in zip(r, r[1:]):
                w = 1 / max(np.linalg.norm(pts[i] - pts[j]), .3); near[i].append((j, w)); near[j].append((i, w))
        hold = {ids[k]: h for k, h in fixed.items()}; A = np.zeros((N, N)); b = np.zeros(N)
        for i in range(N):
            if i in hold or not near[i]: A[i, i] = 1; b[i] = hold.get(i, low[i])
            else:
                for j, w in near[i]: A[i, i] += w; A[i, j] -= w
        H = np.maximum(np.linalg.solve(A, b), low).tolist() if N else []; low = low.tolist()
        for i, h in hold.items(): H[i] = h
        free = [(i, near[i], sum(w for _, w in near[i])) for i in range(N) if i not in hold and near[i]]
        for turn in range(1200):
            move = 0.0
            for i, nb, tot in (free if turn % 2 else reversed(free)):
                h = H[i] + 1.8 * (sum(H[j] * w for j, w in nb) / tot - H[i]); h = h if h > low[i] else low[i]; move = max(move, abs(h - H[i])); H[i] = h
            if move < 5e-4: break
        lift = [0.0] * N; wide = {}
        for a in self.R.get('arch', []):
            own = [n for n, (P, t, *_) in enumerate(bridges) if t['_id'] in a['ways']]
            if not own: continue
            Q = np.concatenate([bridges[n][0] for n in own]); far = Q[np.argmax(np.linalg.norm(Q - Q[0], axis=1))]; o = Q[np.argmax(np.linalg.norm(Q - far, axis=1))]; ax = (far - o) / np.dot(far - o, far - o)
            for n in own:
                wide[n] = a.get('width')
                for i in runs[n]: s = min(1, max(0, float(np.dot(pts[i] - o, ax)))); lift[i] = a['rise'] * 4 * s * (1 - s)
        for n, (P, t, w, kind) in enumerate(bridges):
            r = self.R['bridge'].get(kind) or self.R['bridge']['motorway' if kind.startswith('motorway') else 'default']; R = runs[n]; m = len(R); w = wide.get(n) or w
            if LineString(P).length < 1: continue
            e0, e1 = (lift[R[0]], lift[R[-1]]) if n not in wide else (0, 0)  # Treppen folgen dem Bogen
            y = [H[i] + (lift[i] if n in wide else e0 * (1 - k / (m - 1)) + e1 * k / (m - 1)) for k, i in enumerate(R)]; run = []
            for k, i in enumerate(R):
                inside = self.tile.contains(Point(pts[i]))
                if inside: run.append((*pts[i], y[k]))
                if (not inside or k == m - 1) and run:
                    if len(run) > 1: self.decks.append(dict(wid=t['_id'], p=run, w=w + 2 * r['margin'], kind=kind, rule=r, name=t.get('name'), lines=[l[:4] for l in verkehr.lines(t, w, self.R['highway'].get(kind, {}))] if kind in self.R['highway'] and 'lanes' in self.R['highway'][kind] else [], open0=np.allclose(run[0][:2], pts[R[0]]) and R[0] in hold, open1=np.allclose(run[-1][:2], pts[R[-1]]) and R[-1] in hold))
                    run = []

    def walls(self, ground):
        self.barriers = []
        for P, t in self.ways:
            r = self.R['barrier'].get(t.get('barrier'))
            if not r: continue
            free = LineString(P).intersection(self.tile).difference(self.road.buffer(0.3)).difference(getattr(self, 'gates', Polygon()))
            for l in shapely.get_parts(free):
                if l.geom_type != 'LineString' or l.length < .5: continue
                l = l.segmentize(4); c = np.array(l.coords); h = number(t.get('height')) or r['height']
                self.barriers += [(*a, *b, min(h, 4), r['thickness'], *r['color']) for a, b in zip(c, c[1:])]

    def plants(self, taken):
        rnd = random.Random(7); T = self.tile.buffer(-3)
        trees = [(*p, 0.8 + rnd.random() * .5) for p, t in self.nodes if t.get('natural') == 'tree' and T.contains(Point(p))]
        hard = shapely.union_all([self.flat[c] for c in ('asphalt', 'service', 'sidewalk', 'water', 'ballast', 'path')]).buffer(1.5)
        def scatter(zone, density):
            zone = zone.intersection(T).difference(hard).difference(taken.buffer(2.8))
            if zone.is_empty: return
            a, b, c, d = zone.bounds; shapely.prepare(zone); n = int((c - a) * (d - b) * density); xs = np.array([(a + rnd.random() * (c - a), b + rnd.random() * (d - b)) for _ in range(n)]).reshape(-1, 2)
            trees.extend((x, y, 0.55 + rnd.random() * .7) for x, y in xs[shapely.contains_xy(zone, xs[:, 0], xs[:, 1])])
        scatter(self.flat['forest'], 1 / 40); scatter(self.flat['grass'].difference(shapely.union_all(self.vines)) if self.vines else self.flat['grass'], 1 / 500); scatter(self.flat['urban'], 1 / 420)
        self.trees = [t for t in trees if not self.span.contains(Point(t[:2]))]

    def lamps(self, roads, taken):
        self.lamp = []; step = self.R['lampEvery']; zone = self.tile.buffer(-4).difference(self.road).difference(taken.buffer(.4)).difference(self.span); shapely.prepare(zone)
        for P, t, w, r in roads:
            if t.get('lit') == 'no' or t['highway'] in ('motorway', 'service', 'track', 'motorway_link'): continue
            l = LineString(P); side = 1
            for s in np.arange(step / 2, l.length, step):
                a, b = l.interpolate(s), l.interpolate(min(s + .5, l.length)); d = np.array([b.x - a.x, b.y - a.y]); k = np.linalg.norm(d)
                if k < 1e-3: continue
                d /= k; n = np.array([-d[1], d[0]]) * side; p = np.array([a.x, a.y]) + n * (w / 2 + 0.55); side = -side
                if zone.contains(Point(p)) and all(np.hypot(p[0] - q[0], p[1] - q[1]) > 14 for q in self.lamp): self.lamp.append((*p, *(-n)))
