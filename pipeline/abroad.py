# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Daten jenseits der Grenze: swisstopo (Gelaende, Gebaeude) und IGN (Gelaende, Gebaeude). Bereits Geladenes bleibt liegen."""
import json, urllib.parse, urllib.request, zipfile
import numpy as np
import shapely.affinity
from pyproj import Transformer
from fetch import RAW, UA, _get

STAC = 'https://data.geo.admin.ch/api/stac/v0.9/collections/'
IGN = 'https://data.geopf.fr/'
ALTI = 'ch.swisstopo.swissalti3d'; SWISS = 'ch.swisstopo.swissbuildings3d_3_0'


def lonlat(e, n, m=60):
    t = Transformer.from_crs(25832, 4326, always_xy=True); c = [t.transform(e * 1000 + x, n * 1000 + y) for x in (-m, 1000 + m) for y in (-m, 1000 + m)]
    return min(q[0] for q in c), min(q[1] for q in c), max(q[0] for q in c), max(q[1] for q in c)


def stac(collection, e, n):
    """Asset-Liste je Kachel, einmal abgefragt und dann gemerkt."""
    p = RAW / 'swisstopo' / f'{collection.split(".")[-1]}_{e}_{n}.json'
    if not p.exists():
        items, url = [], f'{STAC}{collection}/items?bbox={",".join(f"{v:.5f}" for v in lonlat(e, n))}&limit=100'
        while url:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: d = json.load(r)
            items += [[f['id'], a, v['href']] for f in d['features'] for a, v in f['assets'].items()]; url = next((l['href'] for l in d.get('links', []) if l['rel'] == 'next'), None)
        p.parent.mkdir(parents=True, exist_ok=True); p.write_text(json.dumps(items))
    return json.loads(p.read_text())


def newest(items, suffix, key):
    best = {}
    for ident, name, href in items:
        if name.endswith(suffix): k = key(ident); best[k] = max(best.get(k, ('', '', '')), (ident, name, href))
    return list(best.values())


def swiss(e, n, only=None):
    """-> (Hoehendateien, Gebaeudedateien)"""
    out = []
    for coll, suffix in ((ALTI, '_2_2056_5728.xyz.zip'), (SWISS, '.citygml.zip')):
        L = []
        if only is not None and only != coll: out.append(L); continue
        for _, name, href in newest(stac(coll, e, n), suffix, lambda i: i.split('_')[-1]):
            assert href.startswith('https://data.geo.admin.ch/'), href
            p = RAW / 'swisstopo' / name
            if not p.exists(): _get(href, p)
            L.append(p)
        out.append(L)
    return out


def french(e, n):
    """-> (Hoehen .npz in Lambert-93, Gebaeude .json)"""
    t = Transformer.from_crs(25832, 2154, always_xy=True); c = np.array([t.transform(e * 1000 + x, n * 1000 + y) for x in (-20, 1020) for y in (-20, 1020)]); x0, y0 = np.floor(c.min(0)); x1, y1 = np.ceil(c.max(0)); w, h = int(x1 - x0), int(y1 - y0)
    p = RAW / 'ign' / f'mnt_{e}_{n}_{int(x0)}_{int(y0)}_{w}_{h}.bil'
    if not p.exists():
        q = dict(SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', LAYERS='ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES', STYLES='', CRS='EPSG:2154', BBOX=f'{x0},{y0},{x1},{y1}', WIDTH=w, HEIGHT=h, FORMAT='image/x-bil;bits=32')
        _get(IGN + 'wms-r/wms?' + urllib.parse.urlencode(q), p); assert p.stat().st_size == w * h * 4, p.read_bytes()[:300]
    b = RAW / 'ign' / f'batiment_{e}_{n}.json'
    if not b.exists():
        q = dict(SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', TYPENAMES='BDTOPO_V3:batiment', OUTPUTFORMAT='application/json', SRSNAME='EPSG:25832', COUNT=5000, BBOX='{1:.5f},{0:.5f},{3:.5f},{2:.5f},urn:ogc:def:crs:EPSG::4326'.format(*lonlat(e, n)))
        _get(IGN + 'wfs/ows?' + urllib.parse.urlencode(q), b); json.loads(b.read_bytes())
    return p, b


def swiss_points(paths):
    """2-m-Gelaende -> (x0, y0, Raster) in LV95; ausserhalb der Schweiz NaN."""
    A = []
    for p in paths:
        with zipfile.ZipFile(p) as z: a = np.array(z.read(next(m for m in z.namelist() if m.endswith('.xyz'))).split()[3:], dtype=np.float64).reshape(-1, 3)
        A.append(a[a[:, 2] > 100])
    a = np.concatenate(A); x0, y0 = a[:, 0].min(), a[:, 1].min(); i, j = ((a[:, 0] - x0) / 2).round().astype(int), ((a[:, 1] - y0) / 2).round().astype(int); H = np.full((j.max() + 1, i.max() + 1), np.nan); H[j, i] = a[:, 2]
    return x0, y0, H


def bilinear(H, u, v):
    h, w = H.shape; ok = (u >= 0) & (v >= 0) & (u < w - 1) & (v < h - 1); u0, v0 = np.where(ok, u, 0), np.where(ok, v, 0); i, j = u0.astype(int), v0.astype(int); a, b = u0 - i, v0 - j
    r = (H[j, i] * (1 - a) + H[j, i + 1] * a) * (1 - b) + (H[j + 1, i] * (1 - a) + H[j + 1, i + 1] * a) * b; return np.where(ok, r, np.nan)


def cells(e, n):
    X, Y = np.meshgrid(e * 1000 + np.arange(1000) + .5, n * 1000 + np.arange(1000) + .5); return X, Y


def swiss_height(e, n):
    L = swiss(e, n, ALTI)[0]
    if not L: return np.full((1000, 1000), np.nan)
    x0, y0, H = swiss_points(L); x, y = Transformer.from_crs(25832, 2056, always_xy=True).transform(*cells(e, n)); return bilinear(H, (x - x0) / 2, (y - y0) / 2)


def french_height(e, n):
    p = french(e, n)[0]; x0, y0, w, h = map(int, p.stem.split('_')[3:]); H = np.fromfile(p, '<f4').reshape(h, w)[::-1].astype(float); H[H < 100] = np.nan
    x, y = Transformer.from_crs(25832, 2154, always_xy=True).transform(*cells(e, n)); return bilinear(H, x - x0 - .5, y - y0 - .5)


def swiss_parse(path):
    """Liest ein CityGML-Blatt stueckweise. Koordinaten danach in UTM32, Ergebnis wird zwischengespeichert."""
    import pickle, xml.etree.ElementTree as ET
    out = RAW / 'cache' / (path.name.split('.')[0] + '_' + path.name.split('_')[4] + '.pickle')
    if out.exists(): return pickle.loads(out.read_bytes())
    G, B, N = '{http://www.opengis.net/gml}', '{http://www.opengis.net/citygml/building/2.0}', '{http://www.opengis.net/citygml/generics/2.0}'; T = Transformer.from_crs(2056, 25832, always_xy=True); res = []
    with zipfile.ZipFile(path) as z, z.open(next(m for m in z.namelist() if m.endswith('.gml'))) as f:
        it = ET.iterparse(f, ('start', 'end')); _, root = next(it)
        for ev, el in it:
            if ev != 'end' or not el.tag.endswith('}cityObjectMember'): continue
            for b in el.iter(B + 'Building'):
                S = {'GroundSurface': [], 'WallSurface': [], 'RoofSurface': []}; art = ''
                for s in b.iter():
                    k = s.tag.replace(B, '')
                    if not art and s.tag == N + 'stringAttribute' and s.get('name') == 'OBJEKTART': art = s.findtext(N + 'value') or ''
                    if k not in S: continue
                    for pg in s.iter(G + 'Polygon'):
                        rings = []
                        for r in pg.iter(G + 'posList'):
                            a = np.array(r.text.split(), float).reshape(-1, 3)
                            if len(a) > 3: x, y = T.transform(a[:, 0], a[:, 1]); rings.append(np.c_[x, y, a[:, 2]][:-1])
                        if rings: S[k].append(rings)
                if S['RoofSurface']: res.append((b.get(G + 'id', ''), art, S))
            root.clear()
    out.write_bytes(pickle.dumps(res)); return res


DATUM = {'CH': -0.23, 'FR': -0.34}  # Hoehenbezug LN02 bzw. IGN69 -> DHHN2016, gemessen im Ueberlappungsbereich mit dem deutschen DGM1


def mosaic(e, n):
    """Gelaende einer Kachel ohne deutsches DGM: swisstopo, wo vorhanden, sonst IGN; weicher Uebergang ueber 12 m."""
    A, F = swiss_height(e, n) + DATUM['CH'], french_height(e, n) + DATUM['FR'] if e <= 393 else np.full((1000, 1000), np.nan); has = np.isfinite(A).astype(float)
    k = np.ones(25) / 25; w = has
    for ax in (0, 1): w = np.apply_along_axis(lambda v: np.convolve(np.pad(v, 12, 'edge'), k, 'valid'), ax, w)
    w = np.where(np.isfinite(F), np.clip(2 * w - 1, 0, 1), 1) * has; H = np.where(w >= 1, A, np.where(w <= 0, F, w * np.nan_to_num(A) + (1 - w) * np.nan_to_num(F)))
    if np.isnan(H).all(): return None
    if np.isnan(H).any(): print(f'  {e}_{n}: {np.isnan(H).mean():.1%} ohne Hoehendaten'); H[np.isnan(H)] = np.nanmedian(H)
    return H.astype(np.float32)


def merge(faces):
    """Fuegt ebene Dreiecke eines Hauses zu ganzen Flaechen zusammen."""
    import shapely
    from shapely.geometry import Polygon
    groups = []
    for rings in faces:
        P = rings[0]; Q = np.roll(P, -1, 0); n = np.cross(P - P[0], Q - P[0]).sum(0); l = np.linalg.norm(n)
        if l < 2e-3: continue
        n = n / l; d = n @ P.mean(0)
        for g in groups:
            if g[0] @ n > .9995 and np.abs((P - g[1]) @ g[0]).max() < .06: g[2].append(rings); break
        else: groups.append([n, P[0], [rings]])
    out = []
    for n, o, L in groups:
        if len(L) == 1: out.append(L[0]); continue
        u = np.array([-n[1], n[0], 0.]); u = u / np.linalg.norm(u) if np.linalg.norm(u) > 1e-3 else np.array([1., 0, 0]); v = np.cross(n, u); M = np.c_[u, v]
        pg = shapely.union_all([Polygon((r[0] - o) @ M, [(h - o) @ M for h in r[1:]]).buffer(0) for r in L], grid_size=.005)
        for q in shapely.get_parts(pg):
            if q.geom_type != 'Polygon' or q.area < .02: continue
            q = shapely.geometry.polygon.orient(q.simplify(.01)); out.append([o + np.array(r.coords)[:-1] @ M.T for r in [q.exterior, *q.interiors]])
    return out


BLANK = ('Lagertank', 'Hochkamin', 'Mauer gross', 'Treibhaus', 'Im Bau', 'Sakraler Turm')


def swiss_buildings(e, n, off, ground):
    """Schweizer Haeuser im selben Aufbau wie buildings.parse, jede Wand mit eigener Traufhoehe."""
    import shapely
    from shapely.geometry import Polygon
    from buildings import seed_of
    out = []; off = np.array([off[0], off[1], off[2] - DATUM['CH']]); x0, y0 = e * 1000 - off[0], n * 1000 - off[1]
    for p in swiss(e, n)[1]:
        for ident, art, S in swiss_parse(p):
            c = np.concatenate([r[0] for r in S['RoofSurface']]).mean(0) - off
            if not (x0 <= c[0] < x0 + 1000 and y0 <= c[1] < y0 + 1000): continue
            W, R = [merge([[r - off for r in rings] for rings in S[k]]) for k in ('WallSurface', 'RoofSurface')]; R = [r for r in R if len(r[0]) > 2]
            if not R: continue
            flat = [Polygon(r[0][:, :2]).buffer(0) for r in R]; fp = shapely.union_all(flat, grid_size=.01).buffer(.05).buffer(-.05); area = np.array([f.area for f in flat]); low = np.array([r[0][:, 2].min() for r in R]); k = np.argsort(low); eave = float(low[k][np.searchsorted(np.cumsum(area[k]), area.sum() / 2)]); top = max(float(r[0][:, 2].max()) for r in R)
            pts = shapely.get_coordinates(fp)
            if not len(pts) or fp.area < 2: continue
            base = min(ground(*q) for q in pts[::max(1, len(pts) // 12)])
            if top - base < .8: continue
            tops = []
            for w in W:  # Traufe je Wand: die niedrigere der beiden oberen Ecken
                P = w[0]; d = P[:, :2] - P[0, :2]; t = d[np.argmax(np.linalg.norm(d, axis=1))]; s = d @ (t / max(np.linalg.norm(t), 1e-6)); a, b = P[s < s.min() + .15, 2].max(), P[s > s.max() - .15, 2].max(); tops.append(float(min(a, b)))
            out.append(dict(nr=ident, code='1610' if art in ('Flugdach', 'Offenes Gebaeude') else '2723' if art in BLANK else '', seed=seed_of(ident), wall=W, roof=R, eave=eave, top=top, base=base, fp=fp, tops=tops))
    return out


def french_buildings(e, n, off):
    """BD TOPO: Grundriss mit gemessener Trauf- und Firsthoehe."""
    import shapely
    from shapely.geometry import shape
    if e > 393: return []
    out = []; x0, y0 = e * 1000, n * 1000
    for f in json.loads(french(e, n)[1].read_bytes())['features']:
        q = f['properties']; g = shapely.force_2d(shape(f['geometry'])).buffer(0)
        if g.is_empty or not (x0 <= g.centroid.x < x0 + 1000 and y0 <= g.centroid.y < y0 + 1000) or q['etat_de_l_objet'] != 'En service': continue
        a, b = q['altitude_minimale_toit'], q['altitude_maximale_toit']; work = q['usage_1'] in ('Industriel', 'Agricole') or q['nature'] in ('Industriel, agricole ou commercial', 'Silo'); t = {'_id': q['cleabs'], 'building': 'industrial' if work else 'shed' if q['construction_legere'] else 'yes'}
        if q['hauteur']: t['height'] = str(max(2.2, q['hauteur']))
        if a and b: t['ridge'] = max(0., b - a)
        for k in shapely.get_parts(shapely.affinity.translate(g, -off[0], -off[1])):
            if k.area > 6: out.append((k.simplify(.1), t))
    return out


if __name__ == '__main__':
    for e in (393, 394, 395):
        for n in (5270, 5271, 5272): print(e, n, [[p.name for p in L] for L in swiss(e, n)], [p.name for p in french(e, n)] if e == 393 else '')
