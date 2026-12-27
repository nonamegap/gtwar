# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Laeden, Schilder, Ampeln und Strassenmobiliar -> data/tiles/<Kachel>/detail.json und data/tiles/signals.json
   .venv/bin/python pipeline/details.py     (nach build.py; braucht rund 20 Sekunden und keinen Neubau der Kacheln)"""
import csv, json, math, random, re, time
from collections import Counter, defaultdict
import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box
import build, parken, pois, trades, verkehr
from verkehr import unit, off
OUT = build.OUT; OX, OY = build.OX, build.OY
# Art des Gewerbes -> Einrichtung
ROOM = {r: k for k, L in dict(
    haare='hairdresser beauty cosmetics tattoo massage tanning_salon', imbiss='fast_food food_court', lokal='restaurant canteen', cafe='cafe ice_cream coffee tea', bar='bar pub biergarten nightclub', theke='bakery butcher confectionery cheese deli spices wine',
    markt='supermarket convenience beverages chemist farm health_food kiosk newsagent tobacco variety_store department_store doityourself hardware garden_centre fuel nutrition_supplements trade paint pet e-cigarette rental storage_rental', mode='clothes shoes bag sports baby_goods second_hand fabric tailor dressmaker curtain dry_cleaning laundry boutique erotic',
    bank='bank bureau_de_change post_office insurance financial', apotheke='pharmacy medical_supply hearing_aids perfumery', praxis='doctors dentist clinic veterinary physiotherapist yes_health animal_boarding', auto='car car_rental', werkstatt='car_repair car_parts motorcycle bicycle car_wash caterer electrician electronics_repair gardener joiner key_cutter metal_construction painter plasterer roofer tinsmith toolmaker turner window_construction locksmith factory photovoltaic',
    hotel='hotel guest_house hostel motel apartment caravan_site camp_site chalet', sport='fitness_centre sauna bowling_alley dance', saal='cinema theatre events_venue arts_centre', spiel='casino gambling bookmaker', museum='museum gallery art', moebel='furniture bed kitchen bathroom_furnishing interior_decoration houseware lighting', vitrine='electronics mobile_phone optician jewelry watches hifi computer photo books toys florist copyshop printing',
    buero='office company').items() for r in L.split()}
PYLON = {'fuel', 'supermarket', 'doityourself', 'car', 'furniture', 'cinema', 'garden_centre', 'mall', 'car_wash', 'car_repair', 'motel'}


def names():
    out = {}
    for r in csv.reader(open(trades.FILE, encoding='utf8'), delimiter='\t'):
        if not r[0].startswith('#'): out[r[0]] = r[3]
    return out


def edges(name):
    m = json.loads((OUT / name / 'tile.json').read_text()); b = (OUT / name / 'tile.bin').read_bytes(); get = lambda k, t: np.frombuffer(b, t, m['parts'][k][1], m['parts'][k][0])
    return m, get('edges', '<f4').reshape(-1, 6), get('height', '<f4').reshape(501, 501), get('surface', 'u1').reshape(2000, 2000)


ROOMS = {'n247882032': 'krone', 'n255325872': 'burger', 'n12800004385': 'burger', 'n6952034351': 'burger'}  # Orte mit eigenem Innenraum


class Details:
    def __init__(self):
        self.w = build.whole(); self.v = build.traffic(self.w); self.T = {n: edges(n) for n in build.CFG['tiles']}; self.out = {n: dict(shops=[], signs=[], props=[], isles=[], wires=[]) for n in self.T}; self.rnd = random.Random(11)
        H = [Polygon(np.array(h).reshape(-1, 2) * [1, -1]).buffer(0) for m, *_ in self.T.values() for h in m['mapHouses']]; self.H = shapely.STRtree(H)
        E = np.concatenate([e for _, e, _, _ in self.T.values()]); self.E = np.c_[E[:, 0], -E[:, 1], E[:, 2], -E[:, 3], E[:, 4:]]; self.ET = shapely.STRtree(shapely.linestrings(self.E[:, :4].reshape(-1, 2, 2)))
        self.D = shapely.STRtree([LineString([p[:2] for p in d['p']]).buffer(d['w'] / 2 + .5) for m, *_ in self.T.values() for d in m['decks'] for d in [dict(p=[(q[0], -q[2]) for q in d['p']], w=d['w'])]])
        self.G = [g for m, *_ in self.T.values() for g in m.get('garages', [])]; self.rail = shapely.STRtree([LineString(P) for P, t in self.w.ways if t.get('railway') in ('tram', 'rail') and len(P) > 1])
        S = [(LineString(P), t, self.w.width(t)) for P, t in self.w.ways if t.get('highway') in self.w.R['highway'] and 'lanes' in self.w.R['highway'][t['highway']]]; self.S = S; self.ST = shapely.STRtree([s[0] for s in S]); self.used = defaultdict(list); self.taken = []
    def tile(self, x, y): n = f'{math.floor((x + OX) / 1000)}_{math.floor((y + OY) / 1000)}'; return n if n in self.T else None
    def ground(self, x, y): n = self.tile(x, y); m, _, H, _ = self.T[n]; i, j = int((x - m['x0']) / 2), int((y + m['z1']) / 2); return float(H[min(j, 500), min(i, 500)])
    def pit(self, x, y, r=0):
        """Liegt der Punkt auf einer Garagenrampe?"""
        for g in self.G:
            dx, dz = x - g['x'], -y - g['z']; a, b = dx * g['u'][0] + dz * g['u'][1], dx * g['r'][0] + dz * g['r'][1]
            if -.5 - r < a < g['L'] + 1 + r and abs(b) < g['w'] / 2 + .3 + r: return True
        return False
    def surface(self, x, y): n = self.tile(x, y); m, _, _, S = self.T[n]; return int(S[min(1999, int((y + m['z1']) * 2)), min(1999, int((x - m['x0']) * 2))])
    def house(self, x, y, r=0): return len(self.H.query(Point(x, y) if not r else Point(x, y).buffer(r), 'intersects')) > 0
    def deck(self, x, y): return len(self.D.query(Point(x, y), 'intersects')) > 0
    def road(self, x, y, ranked=False):
        """Naechste Strasse: (Abstand, Punkt, Breite, Richtung)."""
        best = None
        for r in (30, 90, 220):
            for i in self.ST.query(Point(x, y).buffer(r)):
                l, t, w = self.S[i]
                if ranked and verkehr.RANK.get(t['highway'], 9) > 4.4: continue
                d = l.distance(Point(x, y))
                if d < r and (best is None or d < best[0]): best = (d, i)
            if best: break
        if not best: return None
        l, t, w = self.S[best[1]]; s = l.project(Point(x, y)); a, b, c = l.interpolate(s), l.interpolate(max(0, s - 1)), l.interpolate(s + 1); return best[0], (a.x, a.y), w, unit((c.x - b.x, c.y - b.y)), t
    def on_road(self, x, y, slack): return any(self.S[i][0].distance(Point(x, y)) < self.S[i][2] / 2 + slack for i in self.ST.query(Point(x, y).buffer(12)))
    def prop(self, kind, x, y, u=(0, 1), *more, apart=1.0):
        """Gegenstand; u = Richtung, in die er schaut."""
        if kind in ('hydrant', 'cabinet', 'tub', 'flag', 'automat', 'postbox', 'billboard', 'info', 'tap', 'bikes', 'charger', 'table') and self.surface(x, y) == 1:  # von der Fahrbahn an den Rand ruecken
            r = self.road(x, y); s = 0
            if not r: return False
            k = 1 if (x - r[1][0]) * r[3][1] - (y - r[1][1]) * r[3][0] >= 0 else -1; d = (r[3][1] * k, -r[3][0] * k)
            while s < 5 and (not self.tile(x, y) or self.surface(x, y) == 1 or self.on_road(x, y, .2)): x += d[0] * .4; y += d[1] * .4; s += .4
            if s >= 5: return False
        n = self.tile(x, y)
        if not n or self.pit(x, y, .3) or self.house(x, y) or self.deck(x, y) or self.surface(x, y) == 5 or any(math.hypot(x - a, y - b) < apart for a, b in self.used[(int(x // 8), int(y // 8))]): return False
        for i in (-1, 0, 1):
            for j in (-1, 0, 1): self.used[(int(x // 8) + i, int(y // 8) + j)].append((x, y))
        self.out[n]['props'].append([kind, round(x, 2), round(-y, 2), round(math.atan2(u[0], u[1]), 2), *more]); return True

    # Laeden --------------------------------------------------------------
    def shops(self):
        N = names(); self.count = Counter(); self.missing = []; slots = defaultdict(list)
        for t in trades.trades():
            x, y = t['x'] - OX, t['y'] - OY; nm = N.get(t['id'])
            if not nm: self.missing.append(t['name'] or t['kind']); continue
            room = ('praxis' if t['group'] == 'healthcare' else ROOM.get(t['kind']) or ('buero' if t['group'] == 'office' else 'vitrine')); best = None; p = Point(x, y); room = ROOMS.get(t['id'], room); want = {'markt': 7, 'auto': 8, 'moebel': 8, 'saal': 8, 'werkstatt': 6.5}.get(room, 5.2)
            for reach in (42, 80):
                for i in self.ET.query(p.buffer(reach)):
                    ax, ay, bx, by, lo, hi = map(float, self.E[i]); L = math.hypot(bx - ax, by - ay)
                    if L < 3.4 or hi - lo < 2.3: continue
                    ux, uy = (bx - ax) / L, (by - ay) / L; W = min(want, L - .3); n = max(1, int((L - .1) // (W + .25)))
                    for k in range(n):
                        s = L * (k + .5) / n; mx, my = ax + ux * s, ay + uy * s
                        if any(abs(s - q[0]) < (W + q[1]) / 2 for q in slots[int(i)]): continue
                        nx, ny = uy, -ux
                        if self.house(mx + nx * .6, my + ny * .6): nx, ny = -nx, -ny
                        o = (mx + nx * 1.3, my + ny * 1.3)
                        if not self.tile(*o) or self.house(*o) or self.house(mx + nx * 2.6, my + ny * 2.6) or self.house(mx + nx * 4.6, my + ny * 4.6) or self.deck(*o) or not self.house(mx - nx * .7, my - ny * .7) or self.surface(*o) == 5: continue
                        q = (mx + ux * W / 2 + nx, my + uy * W / 2 + ny)
                        if not self.tile(*q) or not self.tile(mx - ux * W / 2 + nx, my - uy * W / 2 + ny): continue
                        g = self.ground(*o)
                        if any(int(j) != int(i) and self.E[j][4] < g + 2 and self.E[j][5] > g + .8 for j in self.ET.query(LineString([(mx + nx * .4, my + ny * .4), (mx + nx * 3, my + ny * 3)]), 'intersects')): continue
                        if abs(g - self.ground(mx + ux * W / 2 + nx, my + uy * W / 2 + ny)) > .6 or hi - g < 2.7 or lo - g > 1.0: continue
                        r = self.road(*o); face = 0
                        if r: face = (r[1][0] - mx) * nx + (r[1][1] - my) * ny
                        score = p.distance(Point(mx, my)) * .8 + (min(r[0], 60) if r else 60) * .5 + (0 if face > 0 else 9) + (want - W) * 1.5 + (14 if self.surface(*o) in (0, 9) else 0) + (16 if self.house(mx + nx * 9, my + ny * 9) else 0)
                        if best is None or score < best[0]: best = (score, int(i), s, W, mx, my, nx, ny)
                if best: break
            if best: _, i, s, W, mx, my, nx, ny = best; slots[i].append((s, W)); free = 0
            else:  # kein Haus in der Naehe: eigener Pavillon
                r = self.road(x, y); nx, ny = unit((r[1][0] - x, r[1][1] - y)) if r else (0, 1); W = 5.2; free = 1; ok = None
                for d in range(0, 40, 2):
                    for a in range(8):
                        cx, cy = x + d * math.cos(a * .785), y + d * math.sin(a * .785)
                        if self.tile(cx, cy) and not self.house(cx, cy, 4.2) and not self.on_road(cx, cy, 4) and self.surface(cx, cy) != 5 and all(math.hypot(cx - q[0], cy - q[1]) > 8 for q in self.taken): ok = (cx, cy); break
                    if ok: break
                if not ok: self.missing.append(nm); continue
                self.taken.append(ok); mx, my = ok[0] + nx * 2, ok[1] + ny * 2
            n = self.tile(mx, my)
            if not n: self.missing.append(nm); continue
            self.out[n]['shops'].append(dict(n=nm, k=t['kind'], r=room, x=round(mx, 2), z=round(-my, 2), nx=round(nx, 4), nz=round(-ny, 4), w=round(W, 2), free=free)); self.count[room] += 1
            for q in (0, 1.6): self.used[(int((mx + nx * q) // 8), int((my + ny * q) // 8))].append((mx + nx * q, my + ny * q))
            if t['kind'] in PYLON and (r := self.road(mx + nx * 3, my + ny * 3, True)) and r[0] < 90:
                d = unit((mx - r[1][0], my - r[1][1]))
                for a in (3.4, 5, 7):
                    q = (r[1][0] + d[0] * (r[2] / 2 + a), r[1][1] + d[1] * (r[2] / 2 + a))
                    if self.tile(*q) and not self.house(*q, 1.2) and not self.on_road(*q, 1) and self.prop('pylon', *q, r[3], nm, t['kind'], apart=9): break

    # Schilder und Ampeln -------------------------------------------------
    def traffic(self):
        idx = json.loads((OUT / 'index.json').read_text()); land = shapely.union_all([box(x, y, x + 1000, y + 1000) for x, y in ((m['x0'], -m['z1']) for m, *_ in self.T.values())])
        for d in idx['districts']:  # Frankreich hat in OSM keine Tafeln: an der Gemeindegrenze aufstellen
            if d['land'] == 'FR': print('Ortstafeln', d['name'], self.v.border(d['name'], shapely.union_all([Polygon([(r[i], -r[i + 1]) for i in range(0, len(r), 2)]) for r in d['rings']]), land.boundary))
        for code, x, y, ux, uy, L in self.v.signs:
            n = self.tile(x, y)
            if n and not self.house(x, y) and not self.deck(x, y): self.out[n]['signs'].append([round(x, 2), round(-y, 2), round(math.atan2(ux, uy), 3), L])
        S = []
        for s in self.v.stops:
            (x, y), u, a = s['p'], s['u'], s['a']
            if not self.tile(x, y): continue
            lo, hi = a.side(); mid = off((x, y), u, (lo + hi) / 2); m = off((x, y), u, a.w / 2 + .75); S.append(dict(x=round(mid[0], 2), z=round(-mid[1], 2), yaw=round(math.atan2(*u), 3), half=round((hi - lo) / 2, 2), g=s['g'], ph=s['ph'], ped=int(s['ped']), mx=round(m[0], 2), mz=round(-m[1], 2), y=round(self.ground(*m) if self.tile(*m) else self.ground(x, y), 2), w=round(a.w, 1), arm=int(a.w >= 9 or a.rank <= 2.5)))
        (OUT / 'signals.json').write_text(json.dumps(S, separators=(',', ':'))); self.signals = S
        # Strassennamen an Kreuzungen
        seen = defaultdict(list)
        for k, L in self.v.joint.items():
            p = self.v.pos[k]; nm = {}
            for a in L:
                if a.t.get('name'): nm.setdefault(a.t['name'], a)
            if len(nm) < 2 or any(math.hypot(p[0] - q[0], p[1] - q[1]) < 30 for q in seen['x']): continue
            seen['x'].append(p); a, b = list(nm.values())[:2]; q = None
            for sa in (1, -1):
                for sb in (1, -1):
                    c = (p[0] + (a.u[0] * sa + b.u[0] * sb) * 5.2, p[1] + (a.u[1] * sa + b.u[1] * sb) * 5.2)
                    if q is None and self.v.free(c, .4) and self.tile(*c) and not self.house(*c): q = c
            if q: self.out[self.tile(*q)]['signs'].append([round(q[0], 2), round(-q[1], 2), 0, [['437', a.t['name'], round(math.atan2(*a.u), 3)], ['437', b.t['name'], round(math.atan2(*b.u), 3)]]])

    # Mobiliar ------------------------------------------------------------
    def clear(self, x, y, u, X, Z):
        """Stehen alle Punkte (quer X, tief Z) neben Fahrbahn, Gleis, Wasser und Haus?"""
        for b in Z:
            for a in X:
                q = (x + u[1] * a - u[0] * b, y - u[0] * a - u[1] * b)
                if not self.tile(*q) or self.surface(*q) in (1, 5, 6, 12) or self.on_road(*q, .25) or self.house(*q, .2) or self.deck(*q) or self.pit(*q, .5) or len(self.rail.query(Point(q).buffer(1.7), 'intersects')): return False
        return True

    def shelter(self, x, y, r):
        side = 1 if (x - r[1][0]) * r[3][1] - (y - r[1][1]) * r[3][0] >= 0 else -1; big = lambda p, u: self.clear(*p, u, (-2.2, -1, 0, 1, 2.1, 2.7), (-.6, 0, .9)); small = lambda p, u: self.clear(*p, u, (0,), (0, .3))
        for kind, ok in (('busstop', big), ('busflag', small)):
            C = []
            for s in range(-24, 25, 2):
                c = (r[1][0] + r[3][0] * s, r[1][1] + r[3][1] * s); near = self.road(*c)
                if not near or near[0] > 3: continue
                (cx, cy), w, v = near[1], near[2], near[3]; k = 1 if v[0] * r[3][0] + v[1] * r[3][1] > 0 else -1; o = (v[1] * k * side, -v[0] * k * side)
                for m in (1.1, 1.8, 2.5, 3.2, 4): C.append((abs(s) + m * 1.5, (cx + o[0] * (w / 2 + m), cy + o[1] * (w / 2 + m)), (-o[0], -o[1])))
            for _, p, u in sorted(C):
                if ok(p, u): return kind, p, u
        return None

    def rest(self):
        """Baenke und Muelleimer entlang der Wege im Gruenen, volle Tiefgaragen."""
        for l, t, w in [(LineString(P), t, self.w.width(t)) for P, t in self.w.ways if t.get('highway') in ('footway', 'path', 'pedestrian', 'cycleway') and len(P) > 1 and t.get('area') != 'yes' and t.get('bridge', 'no') == 'no' and t.get('tunnel', 'no') == 'no']:
            for s in np.arange(22, l.length - 6, 55):
                a, b = l.interpolate(s), l.interpolate(s + .5); u = unit((b.x - a.x, b.y - a.y)); k = 1 if int(s) % 2 else -1; o = (u[1] * k, -u[0] * k); p = (a.x + o[0] * (w / 2 + .75), a.y + o[1] * (w / 2 + .75)); f = (-o[0], -o[1])
                if not self.tile(*p) or self.surface(*p) not in (0, 8, 9) or not self.clear(*p, f, (-1, 0, 1, 1.9), (0, .4)) or any(math.hypot(p[0] - q[0], p[1] - q[1]) < 38 for q in self.seats[(int(p[0] // 40), int(p[1] // 40))]): continue
                if self.prop('bench', *p, f): self.prop('bin', p[0] + u[0] * 1.6, p[1] + u[1] * 1.6, f)
                for i in (-1, 0, 1):
                    for j in (-1, 0, 1): self.seats[(int(p[0] // 40) + i, int(p[1] // 40) + j)].append(p)
        for n, (m, *_) in self.T.items():
            for g in m.get('garages', []):
                P = lambda a, b: (round(g['x'] + g['u'][0] * a + g['r'][0] * b, 2), round(g['z'] + g['u'][1] * a + g['r'][1] * b, 2)); D = []
                for s in (-1, 1):
                    for a in np.arange(-6.9, -g['D'] + 1.6, -2.6):
                        if self.rnd.random() < .55: b = g['off'] + s * (g['W'] / 2 - 2.75); D.append(['car', *P(a, b), round(math.atan2(g['r'][0] * s, -g['r'][1] * s), 3), self.rnd.randrange(8), g['floor']])
                self.out[n]['props'] += D; q = P(g['L'] - .5, g['w'] / 2 + .75); self.out[n]['signs'].append([*q, round(math.atan2(-g['u'][0], g['u'][1]), 3), [['314', '', 0]]])

    def furniture(self):
        K = {('amenity', 'bench'): 'bench', ('amenity', 'waste_basket'): 'bin', ('amenity', 'bicycle_parking'): 'bikes', ('amenity', 'post_box'): 'postbox', ('amenity', 'recycling'): 'recycling', ('amenity', 'charging_station'): 'charger', ('man_made', 'charge_point'): 'charger', ('amenity', 'vending_machine'): 'automat', ('amenity', 'parcel_locker'): 'locker', ('amenity', 'atm'): 'automat', ('amenity', 'fountain'): 'fountain', ('amenity', 'drinking_water'): 'tap', ('man_made', 'drinking_fountain'): 'tap', ('amenity', 'clock'): 'clock', ('man_made', 'flagpole'): 'flag', ('highway', 'bus_stop'): 'busstop', ('barrier', 'bollard'): 'bollard', ('barrier', 'lift_gate'): 'liftgate', ('advertising', 'column'): 'column', ('advertising', 'billboard'): 'billboard', ('emergency', 'fire_hydrant'): 'hydrant', ('tourism', 'artwork'): 'art', ('tourism', 'picnic_site'): 'table', ('leisure', 'picnic_table'): 'table', ('highway', 'speed_camera'): 'blitzer', ('tourism', 'information'): 'info', ('emergency', 'phone'): 'sos', ('barrier', 'block'): 'block'}
        T = trades.T
        for e in pois.load():
            g = e.get('tags', {}); c = e.get('center', e); kind = next((v for (a, b), v in K.items() if g.get(a) == b), None)
            if not kind or 'lon' not in c: continue
            x, y = T.transform(c['lon'], c['lat']); x -= OX; y -= OY
            if not self.tile(x, y) or g.get('location') == 'underground' and kind != 'hydrant': continue
            r = self.road(x, y); u = (0, 1)
            if kind == 'busstop':  # Unterstand neben die Fahrbahn, sonst nur das Schild
                best = self.shelter(x, y, r) if r else None
                if best: self.prop(best[0], *best[1], best[2], apart=2.2)
                continue
            if r:
                d = unit((r[1][0] - x, r[1][1] - y)) if r[0] > .3 else (r[3][1], -r[3][0]); u = d; m = r[2] / 2 + {'busstop': 2.4, 'liftgate': 0, 'block': 0, 'bollard': 0}.get(kind, .8)
                if r[0] < m and kind not in ('liftgate', 'bollard', 'block'):
                    x, y = r[1][0] - d[0] * m, r[1][1] - d[1] * m
                if kind == 'liftgate': u = r[3] if r[0] < 3 else u
            if kind in ('bollard', 'block') and self.on_road(x, y, -.6): continue
            if kind == 'busstop' and self.house(x, y, 1.6): kind = 'busflag'
            self.prop(kind, x, y, u, apart=2.2 if kind in ('busstop', 'recycling', 'table', 'fountain') else .9)
        # Kreisverkehre
        for x, y, r, into in self.v.islands:
            n = self.tile(x, y)
            if n and not self.deck(x, y): self.out[n]['isles'].append([round(x, 2), round(-y, 2), r, [[round(a, 3), round(-b, 3)] for a, b in into]])
        # Parkplaetze: rund ein Drittel belegt
        for x, y, ux, uy, dis in parken.read():
                if dis and self.tile(x, y): self.prop('rolli', x + ux * 2.9, y + uy * 2.9, (ux, uy), 0, apart=.3)
                if self.rnd.random() < (.12 if dis else .36) and self.tile(x, y) and all(math.hypot(x - s[0], y - s[1]) > 5 for s in self.doors[(int(x // 40), int(y // 40))]): s = self.rnd.choice((1, -1)); self.prop('car', x + ux * .1, y + uy * .1, (ux * s, uy * s), self.rnd.randrange(8), apart=2.2)
        # Hauptstrassen: Werbetafeln, Baeume in Kuebeln, Muelleimer, Verteilerkaesten, Leitpfosten
        side = 1; k = 0
        for l, t, w in self.S:
            rank = verkehr.RANK.get(t['highway'], 9)
            if rank > 4 or t.get('bridge', 'no') != 'no' or t.get('tunnel') or verkehr.ring(t): continue
            land = (verkehr.limit(t) or 50) >= 70
            for s in np.arange(9, l.length - 8, 25 if land else 17):
                a, b = l.interpolate(s), l.interpolate(s + .5); u = unit((b.x - a.x, b.y - a.y)); k += 1
                for sd in (1, -1):
                    at = lambda d: off((a.x, a.y), u, sd * (w / 2 + d)); face = (-u[1] * -sd, u[0] * -sd); face = (-u[1] * sd, u[0] * sd)
                    if land:
                        q = at(.9)
                        if self.tile(*q) and self.v.free(q, .5): self.prop('post', *q, (u[0] * sd, u[1] * sd))
                        continue
                    pick = (k * 7 + (sd > 0) * 3) % 13; q = at({0: 4.2, 5: 2.0, 8: .55, 3: 2.2, 10: .5}.get(pick, 9))
                    if pick not in (0, 5, 8, 3, 10) or not self.tile(*q) or not self.v.free(q, .3): continue
                    if pick == 0:
                        if k % 3 == 0 and not self.house(*q, 2.6): self.prop('billboard', *q, (-u[0] * sd, -u[1] * sd) if k % 2 else face, self.rnd.randrange(12), apart=7)
                    elif not self.house(*q, .6) and not self.on_road(*q, .8): self.prop({5: 'tub', 8: 'bin', 3: 'cabinet', 10: 'aufsteller'}[pick], *q, face, self.rnd.randrange(12), apart=4)
        # Oberleitung fuer Tram und Bahn
        for P, t in self.w.ways:
            rw = t.get('railway')
            if rw not in ('tram', 'rail') or t.get('tunnel') or t.get('bridge', 'no') != 'no' or rw == 'rail' and (t.get('electrified') != 'contact_line' or t.get('service') and t.get('service') != 'siding'): continue
            l = LineString(P); step = 28 if rw == 'tram' else 55; n = max(1, round(l.length / step)); c = [l.interpolate(i / n, True) for i in range(n + 1)]
            for i, p in enumerate(c):
                d = l.interpolate(min(l.length, p.distance(c[0]) if False else l.project(p) + .5)); u = unit((d.x - p.x, d.y - p.y)) if i < n else u; 
                if i < n and (m := self.tile(p.x, p.y)) and self.tile(c[i + 1].x, c[i + 1].y): self.out[m]['wires'].append([round(p.x, 1), round(-p.y, 1), round(c[i + 1].x, 1), round(-c[i + 1].y, 1), 5.6 if rw == 'tram' else 6.2])
                for sd in (1, -1):
                    q = off((p.x, p.y), u, sd * 2.7)
                    if i < n and self.tile(*q) and not self.on_road(*q, .3) and self.surface(*q) != 1 and self.prop('mast', *q, (-u[1] * sd, u[0] * sd), 0 if rw == 'tram' else 1, apart=2.4): break

    def border(self):
        """Zoelle: Haeuschen, Leitkegel, Streifen- und Zollwagen am Strassenrand."""
        P = [(e, *trades.T.transform(e['lon'], e['lat'])) for e in pois.load() if e['type'] == 'node' and e.get('tags', {}).get('barrier') == 'border_control']; done = []; self.posts = []
        for e, x, y in sorted(P, key=lambda p: 'Friedlingen' not in p[0]['tags'].get('name', '')):
            x -= OX; y -= OY; main = 'Friedlingen' in e['tags'].get('name', '')
            if not self.tile(x, y) or any(math.hypot(x - a, y - b) < 130 for a, b in done): continue
            r = self.road(x, y, True)
            if not r or r[0] > 25: continue
            done.append((x, y)); want = ['zoll', 'police'] * (3 if main else 1); booth = 1; (cx, cy), w, u = r[1], r[2], r[3]; got = []
            for s in sorted(range(-60, 61, 3), key=abs):
                near = self.road(cx + u[0] * s, cy + u[1] * s, True); (px, py), w, v = near[1], near[2], near[3]
                for sd in (1, -1):
                    if verkehr.RANK[near[4]['highway']] == 0: continue
                    h = (v[0] * sd, v[1] * sd)
                    for d in (1.25, 2.6, 4.5, 7):
                        q = off((px, py), h, w / 2 + d); ok = all(self.tile(*(k := (q[0] + h[0] * a, q[1] + h[1] * a))) and not self.house(*k, 1.1) and not self.on_road(*k, .95) and not self.deck(*k) and self.surface(*k) not in (5, 6) and abs(self.ground(*k) - self.ground(px, py)) < .7 for a in (-2.2, 0, 2.2))
                        if not ok: continue
                        if booth and self.prop('booth', *q, (-h[1], h[0]), apart=6): booth = 0; break
                        if want and self.prop(want[0], *q, h, apart=5.5): got.append(want.pop(0)); break
            for s in range(-9, 10, 3):
                for sd in (1, -1): q = off((cx + u[0] * s, cy + u[1] * s), u, sd * (w / 2 + .35)); self.v.free(q, .1) and self.prop('cone', *q, u, apart=.6)
            self.posts.append((round(x), round(-y), got, 'Haeuschen' if not booth else '-'))
        print('Zoelle:', self.posts)

    def shopmap(self):
        """Haeuser mit betretbarem Laden, fuer die Karte dunkelgrau (Nummern in mapHouses)."""
        M = {n: json.loads((OUT / n / 'map.json').read_text()) for n in self.out}; own = [(n, i) for n, m in M.items() for i in range(len(m['mapHouses']))]
        T = shapely.STRtree([Polygon(np.array(h).reshape(-1, 2) * [1, -1]).buffer(0) for m in M.values() for h in m['mapHouses']]); mark = defaultdict(set)
        for o in self.out.values():
            for s in o['shops']:
                for i in T.query(Point(s['x'], -s['z']).buffer(1.2), predicate='intersects'): n, k = own[i]; mark[n].add(k)
        for n, m in M.items(): m['mapShops'] = sorted(mark[n]); (OUT / n / 'map.json').write_text(json.dumps(m, ensure_ascii=False, separators=(',', ':')))
        print('Karte:', sum(map(len, mark.values())), 'Haeuser mit Laden')

    def write(self):
        t0 = time.time(); self.shops(); self.doors = defaultdict(list)
        for o in self.out.values():
            for s in o['shops']:
                for i in (-1, 0, 1):
                    for j in (-1, 0, 1): self.doors[(int(s['x'] // 40) + i, int(-s['z'] // 40) + j)].append((s['x'], -s['z']))
        self.traffic(); self.border(); self.furniture(); self.seats = defaultdict(list); self.rest()
        self.shopmap()
        for n, o in self.out.items(): (OUT / n / 'detail.json').write_text(json.dumps(o, ensure_ascii=False, separators=(',', ':')))
        P = Counter(p[0] for o in self.out.values() for p in o['props']); print(sum(self.count.values()), 'Laeden', dict(self.count), '| ohne Platz:', self.missing); print(sum(len(o['signs']) for o in self.out.values()), 'Schildermasten,', len(self.signals), 'Ampeln,', sum(len(o['isles']) for o in self.out.values()), 'Inseln |', dict(P), f'| {time.time() - t0:.0f}s')


if __name__ == '__main__': Details().write()
