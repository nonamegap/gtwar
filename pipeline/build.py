# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Baut Kacheln:  .venv/bin/python pipeline/build.py [394_5271 ...]   (ohne Angabe: alle aus config.json)"""
import json, sys, time
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import shapely
from shapely.geometry import box
import shapely.affinity
import abroad, buildings, districts, nav, parken, pois, profil, reben, terrain, tram, tunnel, umbau, verkehr
from fetch import ROOT, RAW, fetch, lod2_xml
from osm import Osm, CLASS
from pack import Pack

CFG = json.loads((ROOT / 'pipeline/config.json').read_text()); RULES = json.loads((ROOT / 'pipeline/rules.json').read_text())
OUT = ROOT / 'data' / 'tiles'; OX, OY = CFG['origin']; BASE = CFG['baseHeight']
FAR = np.array([(116, 164, 72), (92, 94, 100), (190, 180, 164), (186, 160, 130), (176, 156, 116), (44, 138, 160), (142, 122, 104), (104, 172, 76), (66, 118, 48), (118, 176, 64), (182, 176, 162), (150, 140, 130), (104, 106, 112)], np.uint8)


ABROAD = set(CFG['abroad'])


def home():
    """Landkreis Loerrach: nur hier entstehen in den Randkacheln Strassen und Haeuser."""
    return shapely.affinity.translate(districts.load()[0][districts.KREIS], -OX, -OY)


def game(P):  # Karte (Ost, Nord, Hoehe) -> Spiel (x, y oben, z Sueden)
    P = np.asarray(P, np.float32); return np.stack([P[..., 0], P[..., 2], -P[..., 1]], -1)


def square(name):
    e, n = map(int, name.split('_')); return e, n, e * 1000 - OX, n * 1000 - OY


def make_ground(region):
    """Hoehe an beliebiger Stelle; ausserhalb der Daten zaehlt der naechste Punkt im Gebiet."""
    a, b, c, d = region.bounds
    def g(x, y):
        h = terrain.raw_height([x + OX], [y + OY])[0]
        if np.isnan(h):
            q = shapely.get_coordinates(shapely.shortest_line(region, shapely.Point(x, y)))[0] * .9999; h = terrain.raw_height([q[0] + OX], [q[1] + OY])[0]
        return float(h - BASE) if not np.isnan(h) else 5.0
    return g


def far_tile(name, H, ras, far, x0, y0):
    """Vereinfachte Kachel fuer die Ferne: 10-m-Gelaende und Haeuser als Prismen."""
    n = 101; h = H[::5, ::5]; X, Y = np.meshgrid(x0 + np.arange(n) * 10, y0 + np.arange(n) * 10); ii = np.clip(np.arange(n) * 20 + 2, 0, 1999); c = FAR[ras[np.ix_(ii, ii)]]
    gy, gx = np.gradient(h, 10); nor = np.dstack([-gx, np.ones_like(h), gy]); nor /= np.linalg.norm(nor, axis=2)[..., None]; k = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)).ravel()
    pos, no, col, idx = [game(np.dstack([X, Y, h]).reshape(-1, 3))], [nor.reshape(-1, 3)], [c.reshape(-1, 3)], [np.c_[k, k + 1, k + n + 1, k, k + n + 1, k + n].ravel()]; m = buildings.Mesh()
    for fp, base, top, wall, roof in far:
        fp = fp.simplify(.8)
        if fp.is_empty: continue
        buildings.box_wall(m, fp, base - 1, top, wall, 6, 0)
        for t in shapely.get_parts(fp):
            t = shapely.geometry.polygon.orient(t); q = np.array(t.exterior.coords)[:-1]; m.poly([np.c_[q, np.full(len(q), top)]], roof, 1, base, top, 0)
    if m.pos: P, N, C, *_ = m.arrays(); pos.append(game(P)); no.append(game(N)); col.append(C); idx.append(np.arange(len(P)) + n * n)
    pk = Pack(); pk.meta = dict(name=name, x0=x0, z1=-y0, n=n, cell=10); pk.add('pos', np.concatenate(pos)); pk.add('nor', (np.concatenate(no) * 127).astype(np.int8)); pk.add('col', np.concatenate(col).astype(np.uint8)); pk.add('idx', np.concatenate(idx).astype(np.uint32)); pk.add('height', h.astype(np.float32)); pk.write(OUT / name, 'far')


def deck_out(d):
    return dict(p=[[round(float(x), 2), round(float(z), 2), round(-float(y), 2)] for x, y, z in d['p']], w=round(d['w'], 2), t=d['rule']['thickness'], rail=d['rule']['railing'], type=d['rule']['railingType'], pier=d['rule']['pierEvery'], kind=d['kind'], lines=[[round(v, 2) for v in l] for l in d.get('lines', [])])


def write_map(m):
    """Kleine Kartendatei je Kachel, die das Spiel fuer die ganze Karte sofort laedt."""
    (OUT / m['name'] / 'map.json').write_text(json.dumps({k: m[k] for k in ('name', 'x0', 'z1', 'streets', 'map', 'mapWater', 'mapHouses')}, ensure_ascii=False, separators=(',', ':')))


def split_decks(decks, tile):
    """Eigene Abschnitte (Mitte liegt in der Kachel) und Nachbarn in Reichweite, die nur fuer Gelaender-Luecken zaehlen."""
    own, ghost = [], []; near = tile.buffer(3); x0, y0, x1, y1 = tile.bounds
    for d in decks:
        P = d['p']; run, other = [], []
        def flush():
            for src, dst in ((run, own), (other, ghost)):
                if len(src) > 1 and (dst is own or shapely.LineString([p[:2] for p in src]).distance(near) < 12): dst.append({**d, 'p': list(src)})
                src.clear()
        last = None
        for a, b in zip(P, P[1:]):
            mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; inn = x0 <= mx < x1 and y0 <= my < y1
            if last is not None and inn != last: flush()
            (run if inn else other).extend([a, b] if not (run if inn else other) else [b]); last = inn
        flush()
    return own, ghost


def safe_build(job):
    """Ein Fehler in einer Kachel haelt die anderen nicht auf."""
    try: return build(job)
    except Exception as e: import traceback; return f'FEHLER {job[0]}: {e!r}\n' + ''.join(traceback.format_exc().splitlines(True)[-8:])


def build(job):
    name, parts, everything, decks, region, french, marks, ramps, pit, garages, extra, line, tubes, doors, state = job; t0 = time.time(); e, n, x0, y0 = square(name); tile = box(x0, y0, x0 + 1000, y0 + 1000); keepout = shapely.union_all([g['zone'] for g in garages]) if garages else None; H = profil.grade(terrain.grid(e, n, BASE) + pit, line, x0, y0, terrain.CELL, keepout); g0 = make_ground(region)
    o = Osm([RAW / 'osm' / f'{name}.json'], RULES, (OX, OY), tile, None if name in ABROAD else home()); o.traffic = marks; o.tunnels = state; near = [p for p in everything if p['fp'].distance(tile) < 30]
    ft = shapely.STRtree([q for q, _ in french]); fp = [q for q, _ in french]
    osm = [(q, t) for q, t in o.buildings if not (len(k := ft.query(q, 'intersects')) and shapely.union_all([fp[i] for i in k]).intersection(q).area > .2 * q.area)]
    f0 = terrain.sampler(H, x0, y0); inn = lambda x, y: (x >= x0) & (x <= x0 + 1000) & (y >= y0) & (y <= y0 + 1000); boden = lambda x, y: np.where(inn(x, y), f0(x, y), 0) if inn(x, y).all() else np.array([float(f0(a, b)) if inn(a, b) else g0(a, b) for a, b in zip(x, y)])
    parts, moved = buildings.settle(parts, near, boden)
    for q in doors: q['top'] = float(boden(*[np.array([v]) for v in q['p'].mean(0)])[0]) + q['room']
    under = []  # Roehren, die unter einem Haus herausfuehren, oeffnen dessen Sockel
    for t in tubes:
        z = shapely.union_all([p['fp'].boundary for p in near if p['fp'].intersects(t['zone'])]).intersection(t['zone']) if any(p['fp'].intersects(t['zone']) for p in near) else None
        if z is not None and not z.is_empty: q = t['pts'][np.argmin(np.hypot(t['pts'][:, 0] - z.centroid.x, t['pts'][:, 1] - z.centroid.y))]; under.append(dict(cut=t['zone'], top=float(q[2]) + t['room'] + .3))
    mesh, edges, prints, count, far = buildings.build(parts, near, [(q, t) for q, t in french if tile.covers(q.centroid)] + osm, o.shops, g0, doors + under); taken = shapely.union_all([prints, *[p['fp'] for p in near]])
    close = [d for d in decks if shapely.LineString([p[:2] for p in d['p']]).distance(tile) < 20]
    pit_ = [g['ramp'] for g in garages] + [t['hole'] for t in tubes]; holes = shapely.union_all(pit_) if pit_ else shapely.Polygon(); o.areas += [(pg.difference(taken), c) for pg, c in extra] + [(g['way'], 'service') for g in garages]; o.gates = shapely.union_all([pg for pg, _ in extra] + [g['way'] for g in garages] + [holes.buffer(.4)])
    flat = o.process(shapely.union(taken, holes.buffer(.8)), g0, close); flat = {c: shapely.set_precision(shapely.difference(q, holes), .001) for c, q in flat.items()} if pit_ else flat; blocks, ras = terrain.cut(flat, x0, y0)
    H = terrain.smooth(H, shapely.union(o.road, flat['ballast']), x0, y0); H = terrain.pave(H, ras); H = terrain.fill(H, ramps, flat['water'], x0, y0); H = profil.grade(H, line, x0, y0, terrain.CELL, keepout); H = profil.relax(H, line, x0, y0, terrain.CELL, keepout); H = terrain.carve(H, close, x0, y0).astype(np.float32); f = terrain.sampler(H, x0, y0)
    own, ghost = split_decks(decks, tile)

    pk = Pack(); pk.meta = dict(name=name, x0=x0, z1=-y0, size=1000, cell=terrain.CELL, n=terrain.N, kerb=terrain.KERB, classes=CLASS, chunks=[])
    pk.add('height', H); pk.add('surface', ras); gy, gx = np.gradient(H, terrain.CELL)
    P = np.concatenate([b[2] for b in blocks]); C = np.concatenate([b[3] for b in blocks]); mid = P.mean(1); key = (np.clip((mid[:, 1] - y0) // 250, 0, 3) * 4 + np.clip((mid[:, 0] - x0) // 250, 0, 3)).astype(int)
    gv, gn, gc, gi = [], [], [], []; vo = io = 0
    for k in range(16):
        m = key == k; p = P[m].reshape(-1, 2).round(3); c = np.repeat(C[m], 3)
        u, inv = np.unique(np.c_[p, c], axis=0, return_inverse=True); inv = inv.ravel(); z = f(u[:, 0], u[:, 1]) + (u[:, 2] == CLASS['sidewalk']) * terrain.KERB
        i, j = np.clip(((u[:, 0] - x0) / 2).round().astype(int), 0, 500), np.clip(((u[:, 1] - y0) / 2).round().astype(int), 0, 500)
        nn = np.c_[-gx[j, i], np.ones(len(u)), gy[j, i]]; nn /= np.linalg.norm(nn, axis=1)[:, None]
        gv.append(game(np.c_[u[:, :2], z])); gn.append((nn * 127).astype(np.int8)); gc.append(u[:, 2].astype(np.uint8)); gi.append(inv.astype(np.uint32)); pk.meta['chunks'].append([vo, len(u), io, len(inv)]); vo += len(u); io += len(inv)
    for nm, a in (('gPos', gv), ('gNor', gn), ('gCls', gc), ('gIdx', gi)): pk.add(nm, np.concatenate(a))

    rest = shapely.union_all([g for c, g in flat.items() if c != 'sidewalk']); kerb = flat['sidewalk'].boundary.intersection(rest.buffer(.02)); K = []  # Bordsteinkanten
    for l in shapely.get_parts(kerb.segmentize(2)):
        if l.geom_type == 'LineString': c = np.array(l.coords); K += list(zip(c, c[1:]))
    K = np.array(K).reshape(-1, 2, 2); z = f(K[..., 0], K[..., 1]); pk.add('kerbs', np.c_[K[:, 0, 0], z[:, 0], -K[:, 0, 1], K[:, 1, 0], z[:, 1], -K[:, 1, 1]].astype(np.float32))

    q = np.array(o.quads).reshape(-1, 6); d = q[:, 2:4] - q[:, :2]; L = np.linalg.norm(d, axis=1); q = q[L > .01]; d = d[L > .01] / L[L > .01, None]; s = np.c_[-d[:, 1], d[:, 0]] * q[:, 4:5] / 2
    V = np.stack([q[:, :2] - s, q[:, 2:4] - s, q[:, 2:4] + s, q[:, :2] + s], 1); lift = np.array([.02, .06, .035, .018, .032])[q[:, 5].astype(int)][:, None]; Q1 = game(np.dstack([V, f(V[..., 0], V[..., 1]) + lift])); C1 = q[:, 5].astype(np.uint8)
    if not o.high: pk.add('quadPos', Q1); pk.add('quadCol', C1)

    if o.high:  # Schienen auf Bruecken
        q = np.array(o.high); d = q[:, 3:5] - q[:, :2]; L = np.linalg.norm(d, axis=1); q = q[L > .01]; d = d[L > .01] / L[L > .01, None]; s = np.c_[-d[:, 1], d[:, 0]] * q[:, 6:7] / 2; z = lambda k: q[:, k:k + 1]
        V2 = np.stack([np.c_[q[:, :2] - s, z(2)], np.c_[q[:, 3:5] - s, z(5)], np.c_[q[:, 3:5] + s, z(5)], np.c_[q[:, :2] + s, z(2)]], 1); pk.add('quadPos', np.concatenate([Q1, game(V2)])); pk.add('quadCol', np.r_[C1, q[:, 7].astype(np.uint8)])
    a = mesh.arrays() if mesh.pos else [np.zeros((0, k)) for k in (3, 3, 3, 2, 4)]; cx = a[0].reshape(-1, 3, 3).mean(1); ck = (np.clip((cx[:, 1] - y0) // 250, 0, 3) * 4 + np.clip((cx[:, 0] - x0) // 250, 0, 3)).astype(int); order = np.argsort(ck, kind='stable'); vi = (order[:, None] * 3 + np.arange(3)).ravel()
    cnt = np.bincount(ck, minlength=16) * 3; pk.meta['houses'] = [[int(s), int(c)] for s, c in zip(np.r_[0, np.cumsum(cnt)[:-1]], cnt)]
    pk.add('bPos', game(a[0][vi])); pk.add('bNor', (game(a[1][vi]) * 127).astype(np.int8)); pk.add('bCol', a[2][vi].astype(np.uint8)); pk.add('bUv', a[3][vi].astype(np.float32)); pk.add('bWall', a[4][vi].astype(np.float32))
    E = np.array(edges).reshape(-1, 6); pk.add('edges', np.c_[E[:, 0], -E[:, 1], E[:, 2], -E[:, 3], E[:, 4:]].astype(np.float32))
    pk.meta['decks'] = [deck_out(d) for d in own]; pk.meta['ghosts'] = [deck_out(d) for d in ghost]
    pk.meta['garages'] = [dict(x=round(g['x'], 2), z=round(-g['y'], 2), u=[round(g['u'][0], 4), round(-g['u'][1], 4)], r=[round(g['t'][0], 4), round(-g['t'][1], 4)], **{k: round(g[k], 2) for k in ('w', 'L', 'W', 'D', 'off', 'floor', 'base')}) for g in garages if g['tile'] == name]
    pk.meta['tunnels'] = [tunnel.game(t, tile.contains(shapely.Point(t['p'].mean(0)))) for t in tubes + doors if t['zone'].intersects(tile)]
    if o.vines:
        hard = shapely.union_all([flat[c] for c in flat if c not in ('grass', 'urban', 'gravel')]).buffer(1.6); V = reben.rows(tile, o.vines, shapely.union_all([hard, taken.buffer(2.5), holes.buffer(2)]), g0, f)[0]; pk.add('vines', V)
    B = np.array(o.barriers).reshape(-1, 9); pk.add('barriers', np.c_[B[:, 0], f(B[:, 0], B[:, 1]), -B[:, 1], B[:, 2], f(B[:, 2], B[:, 3]), -B[:, 3], B[:, 4:]].astype(np.float32))
    for nm, a, k in (('trees', o.trees, 3), ('lamps', o.lamp, 4)): a = np.array(a).reshape(-1, k); pk.add(nm, np.c_[a[:, 0], f(a[:, 0], a[:, 1]), -a[:, 1], a[:, 2], *([-a[:, 3]] if k > 3 else [])].astype(np.float32))
    line = lambda P: [round(float(v), 1) for p in P for v in (p[0], -p[1])]
    pk.meta['streets'] = [[nm, line(P)] for P, nm in o.names]; pk.meta['map'] = [[round(w, 1), line(P)] for P, w, _ in o.map]
    pk.meta['mapWater'] = [line(p.simplify(1).exterior.coords) for p in shapely.get_parts(flat['water']) if p.geom_type == 'Polygon']; pk.meta['mapHouses'] = [line(p.simplify(.6).exterior.coords) for p in shapely.get_parts(prints) if p.geom_type == 'Polygon' and p.area > 40]
    size = pk.write(OUT / name); write_map(pk.meta); far_tile(name, H, ras, far, x0, y0)
    return f'{name}: {time.time() - t0:.0f}s, {size / 1e6:.0f} MB, {count}, {len(P)} Bodendreiecke, {len(vi) // 3} Hausdreiecke, {len(own)} Brueckenteile, {len(o.trees)} Baeume'


def parsed(name):
    e, n = map(int, name.split('_')); off = np.array([OX, OY, BASE]); g = lambda x, y: float(np.nan_to_num(terrain.raw_height([x + OX], [y + OY])[0] - BASE, nan=5.0))
    return name, buildings.parse(lod2_xml(e, n), off), *((abroad.swiss_buildings(e, n, off, g), abroad.french_buildings(e, n, off)) if name in ABROAD else ([], []))


def whole():
    """Alle Strassen des Gebiets in einem Stueck."""
    every = CFG['tiles']; region = shapely.union_all([box(x, y, x + 1000, y + 1000) for _, _, x, y in map(square, every)]); files = lambda L: [RAW / 'osm' / f'{t}.json' for t in L]
    world = Osm(files([t for t in every if t in ABROAD]), RULES, (OX, OY), region); more = Osm(files([t for t in every if t not in ABROAD]), RULES, (OX, OY), region, home())
    known = {t['_id'] for _, t in world.ways}; world.ways += [(P, t) for P, t in more.ways if t['_id'] not in known]; seen = {t['_id'] for _, t in world.nodes}; world.nodes += [(p, t) for p, t in more.nodes if t['_id'] not in seen]
    old = {p.wkb for p in world.parks}; world.parks += [p for p in more.parks if p.wkb not in old]; world.region = region; return world


def traffic(world):
    """Schilder, Ampeln und Markierungen fuer das ganze Gebiet."""
    P = [(world.xy([e])[0], e['tags']) for e in pois.load() if e['type'] == 'node' and 'city_limit' in e.get('tags', {}).get('traffic_sign', '')]; tree = shapely.STRtree([p.centroid for p, _ in world.buildings])
    R, _ = districts.load(); area = lambda k: shapely.affinity.translate(R[k], -OX, -OY); city, eimel = area(districts.CITY), area(districts.EIMELDINGEN); kreis = area(districts.KREIS)
    def side(name):
        """Wo der Ort liegt: bei Weil, Eimeldingen und Basel sagt es die amtliche Grenze, sonst die Bebauung."""
        dense = lambda x, y: len(tree.query(shapely.Point(x, y).buffer(90)))
        if name == 'Basel': return lambda x, y: (not kreis.contains(shapely.Point(x, y))) * 1000 + dense(x, y) * .01
        if name == 'Eimeldingen': return lambda x, y: eimel.contains(shapely.Point(x, y)) * 1000 + dense(x, y) * .01
        if name.startswith('Weil am Rhein'): return lambda x, y: city.contains(shapely.Point(x, y)) * 1000 + dense(x, y) * .01
        return dense
    return verkehr.Verkehr(world, [(p, t, side(t.get('name') or '')) for p, t in P])


def share(V, b):
    """Nur was in der Naehe einer Kachel liegt."""
    x0, y0, x1, y1 = b.bounds; f = lambda L, i=0: [m for m in L if x0 < m[i] < x1 and y0 < m[i + 1] < y1]; return dict(marks=f(V.marks, 1), zebra=f(V.zebra), arrows=f(V.arrows), furt=f(V.furt), park=f(V.park))


def unique(german, swiss):
    """Grenzhaeuser stehen in beiden Datensaetzen: das deutsche bleibt."""
    fps = [p['fp'] for v in german.values() for p in v]; tree = shapely.STRtree(fps); out = {}
    for t, L in swiss.items(): out[t] = german[t] + [p for p in L if not (len(k := tree.query(p['fp'], 'intersects')) and shapely.union_all([fps[i] for i in k]).intersection(p['fp']).area > .2 * p['fp'].area)]
    return out


if __name__ == '__main__':
    t0 = time.time(); every = CFG['tiles']; only_nav = sys.argv[1:] == ['nav']; todo = sys.argv[1:] or every;  # Argument nav: nur das Wegenetz
    clock = lambda: f'{time.time() - t0:.0f}s'
    for t in every: fetch(*map(int, t.split('_')))
    for t in ABROAD: [abroad.swiss_parse(p) for p in abroad.swiss(*map(int, t.split('_')))[1]]
    region = shapely.union_all([box(x, y, x + 1000, y + 1000) for _, _, x, y in map(square, every)])
    with ProcessPoolExecutor(5) as ex:
        list(ex.map(terrain.dgm_tile, *zip(*[map(int, t.split('_')) for t in every]), chunksize=4)); terrain.dgm_reset(); print(clock(), 'Gelaende bereit', flush=True)  # Zwischenspeicher vor den Unterprozessen fuellen
        R = list(ex.map(parsed, every)); parts = unique({r[0]: r[1] for r in R}, {r[0]: r[2] for r in R}); french = [q for r in R for q in r[3]]; everything = [p for v in parts.values() for p in v]; print(clock(), len(everything), 'Baukoerper gelesen', flush=True)
        ground = make_ground(region); world = whole()
        world.bridge_graph(world.bridges(), ground); print(clock(), len(world.decks), 'Bruecken berechnet', flush=True)
        stay = umbau.avoid(world); st = shapely.STRtree(stay); near = lambda t, m: box(square(t)[2] - m, square(t)[3] - m, square(t)[2] + 1000 + m, square(t)[3] + 1000 + m)
        P = {n: (f, l) for n, f, l in ex.map(umbau.pits, [(t, *square(t), BASE, [stay[i] for i in st.query(near(t, 40))]) for t in every], chunksize=4)}; umbau.agree(P); print(clock(), sum(len(l) for _, l in P.values()), 'Gruben geschlossen', flush=True)
        lift = np.vectorize(ground, otypes=[float])
        def height(X, Y):
            z = terrain.raw_height(X + OX, Y + OY) - BASE; k = np.isnan(z); z[k] = lift(X[k], Y[k]) if k.any() else 0; e, n = np.floor((X + OX) / 1000).astype(int), np.floor((Y + OY) / 1000).astype(int)
            for u, v in set(zip(e.tolist(), n.tolist())):  # aufgefuellte Gruben zaehlen mit
                if (F := P.get(f'{u}_{v}')) is not None: m = (e == u) & (n == v); z[m] += terrain.sampler(F[0], u * 1000 - OX, v * 1000 - OY)(X[m], Y[m])
            return z
        world.passages = {}; tun = tunnel.collect(world); prof = profil.Profil(world, height); print('Bruecken geglaettet, hoechstens', round(prof.decks(world), 2), 'm'); fine = profil.sampler(prof, height); d = abs(prof.z - prof.z0); print(clock(), f'{len(prof.z)} Punkte im Laengsprofil, ueber 25 cm korrigiert: {(d > .25).sum()}, groesste Korrektur {d.max():.1f} m', flush=True)
        tubes = tunnel.shape(tun, prof, fine, world); doors = tunnel.passages(world, [p['fp'] for p in everything]); world.passages = {q['id']: q for q in doors}; state = {k: v if isinstance(v, str) else 'zu' for k, v in world.tunnels.items()}; print(clock(), len(tubes), 'Tunnel, davon', sum(t['car'] for t in tubes), 'fuer Autos,', len(doors), 'Hausdurchfahrten', [(t['hw'], t['note'], round(t['p'][0][0]), round(-t['p'][0][1])) for t in tun if t['note']], flush=True)
        net = nav.make(world, fine, region.buffer(-3)); size = nav.write(OUT / 'nav.json', net); print(clock(), f"Wegenetz: {len(net['edges'])} Kanten, {net['nodes']} Knoten, {size / 1e6:.1f} MB", flush=True)
        T8 = tram.make(world, fine); tram.write(OUT / 'tram.json', T8); print(clock(), f"Tramlinie 8: {T8['length'] / 1000:.1f} km, Halte {[n for _, n in T8['stops']]}", flush=True)
        if only_nav: sys.exit()
        V = traffic(world); print(clock(), len(V.signs), 'Schilder,', len(V.stops), 'Ampel-Haltlinien', flush=True)
        tree = shapely.STRtree([p['fp'] for p in everything]); lines = [shapely.LineString([p[:2] for p in d['p']]) for d in world.decks]; bad = 0; jobs = []; R = terrain.ramps(world, fine); print(clock(), len(R), 'Rampen an Brueckenenden', flush=True)
        U = umbau.Umbau(world, everything, region); G = U.garages([q for _, l in P.values() for q in l], ground, [(t, square(t)[2], square(t)[3]) for t in every]); ways = U.paths(G); park, lots = parken.make(world, everything, G, ways); parken.write(park); V.park = park; ways += lots; print(clock(), len(park), 'Parkbuchten, davon', sum(b[4] for b in park), 'fuer Behinderte,', len(lots), 'neue Parkflaechen', flush=True); wt = shapely.STRtree([w[0] for w in ways]); print(clock(), len(G), 'Tiefgaragen,', len(ways), 'neue Wege', [(round(g['x']), round(-g['y'])) for g in G][:60], flush=True)
        for t in todo:  # jede Kachel bekommt nur, was in ihrer Naehe liegt
            _, _, x, y = square(t); b = box(x - 40, y - 40, x + 1040, y + 1040); jobs.append((t, parts[t], [everything[i] for i in tree.query(b)], [d for d, l in zip(world.decks, lines) if l.intersects(b)], region, [q for q in french if q[0].intersects(b)], share(V, b), [r for r in R if shapely.LineString(r['p'][:, :2]).distance(b) < 20], P[t][0], [g for g in G if g['zone'].distance(b) < 5 or g['way'].distance(b) < 5], [ways[i] for i in wt.query(b)], prof.near(b), [q for q in tubes if q['zone'].intersects(b)], [q for q in doors if q['zone'].intersects(b)], state))
        for msg in ex.map(safe_build, jobs): print(clock(), msg, flush=True); bad += msg.startswith('FEHLER')
    done = [t for t in every if (OUT / t / 'far.json').exists()]; sx, sy = CFG['start']['near']
    (OUT / 'index.json').write_text(json.dumps({'tiles': done, 'origin': CFG['origin'], 'districts': districts.game(OX, OY, region), 'baseHeight': BASE, 'start': {'street': CFG['start']['street'], 'x': sx - OX, 'z': -(sy - OY), 'yaw': CFG['start'].get('yaw')}}, ensure_ascii=False)); print(clock(), 'fertig')
    if bad: sys.exit(f'{bad} Kacheln mit Fehler')
