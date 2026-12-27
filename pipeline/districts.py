# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Stadtteile: amtliche Grenzen aus OSM; die Kernstadt wird anhand der Ortsteil-Punkte und der Autobahn weiter geteilt."""
import json
import numpy as np
import shapely
import shapely.affinity
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import polygonize
from pyproj import Transformer
from fetch import RAW

T = Transformer.from_crs(4326, 25832, always_xy=True)
CITY, HALTINGEN, MAERKT, OETLINGEN, KERN, EIMELDINGEN, HUNINGUE, KLEINH, KREIS = 2787969, 17092522, 17092523, 17092533, 2161856, 1130291, 85247, 7849692, 62587


def load():
    E = json.loads((RAW / 'osm' / 'grenzen.json').read_bytes())['elements']; R, N = {}, {}
    for e in E:
        if e['type'] == 'node': N[e['tags'].get('name')] = Point(T.transform(e['lon'], e['lat'])); continue
        L = [LineString([T.transform(p['lon'], p['lat']) for p in m['geometry'] if p]) for m in e['members'] if m['type'] == 'way' and m.get('geometry') and m['role'] in ('outer', '')]
        R[e['id']] = shapely.union_all(list(polygonize(shapely.union_all(L)))) if L else Polygon()
    return R, N


def region():
    R, _ = load(); return R[CITY].union(R[EIMELDINGEN])


SEEDS = {'Friedlingen': 'Friedlingen', 'Otterbach': 'Otterbach', 'Leopoldshöhe': 'Leopoldshöhe', 'Weil-Ost': 'Alt-Weil'}


def core():
    """Kernstadt ohne amtliche Unterteilung: an der A 5 geteilt, dahinter zaehlt der naechste Ortsteil-Punkt."""
    R, N = load(); L = []
    for f in sorted((RAW / 'osm').glob('39*_52*.json')):
        for e in json.loads(f.read_bytes())['elements']:
            if e['type'] == 'way' and e.get('tags', {}).get('ref') in ('A 5', 'A5') and e['tags'].get('highway') == 'motorway': L.append(LineString([T.transform(p['lon'], p['lat']) for p in e['geometry']]))
    road = shapely.union_all(L).buffer(9); parts = [q for q in shapely.get_parts(R[KERN].difference(road)) if q.area > 100]; P = {v: N[k] for k, v in SEEDS.items()}; out = {k: [] for k in P}
    for q in parts:
        own = [k for k in P if q.buffer(1).contains(P[k])] or [min(P, key=lambda k: q.distance(P[k]))]
        if len(own) == 1: out[own[0]].append(q); continue
        for c in shapely.get_parts(shapely.voronoi_polygons(shapely.MultiPoint([P[k] for k in own]), extend_to=R[KERN])): k = min(own, key=lambda k: c.distance(P[k])); out[k].append(c.intersection(q))
    return {k: shapely.union_all(v).buffer(9.5, join_style='mitre').intersection(R[KERN]) for k, v in out.items()}


def game(ox, oy, region):
    """-> [{name, land, label:[x,z], rings:[[x,z,...]]}] in Spielkoordinaten."""
    R, N = load(); A = [(k, 'DE', g) for k, g in core().items()] + [('Haltingen', 'DE', R[HALTINGEN]), ('Ötlingen', 'DE', R[OETLINGEN]), ('Märkt', 'DE', R[MAERKT]), ('Eimeldingen', 'DE', R[EIMELDINGEN]), ('Huningue', 'FR', R[HUNINGUE]), ('Kleinhüningen', 'CH', R[KLEINH])]; out, used = [], None
    for name, land, g in A:
        g = shapely.affinity.translate(g, -ox, -oy).intersection(region).buffer(0); g = g if used is None else g.difference(used); used = g if used is None else used.union(g); P = [q for q in shapely.get_parts(g.simplify(2)) if q.geom_type == 'Polygon' and q.area > 2000]
        if not P: continue
        big = max(P, key=lambda q: q.area); c = shapely.get_point(shapely.maximum_inscribed_circle(big, 5), 0)
        out.append(dict(name=name, land=land, label=[round(c.x), round(-c.y)], rings=[[round(float(v), 1) for p in q.exterior.coords for v in (p[0], -p[1])] for q in P]))
    return out


if __name__ == '__main__':
    R, N = load()
    for k in (CITY, KERN, HALTINGEN, MAERKT, OETLINGEN, EIMELDINGEN, HUNINGUE, KLEINH, KREIS): print(k, R[k].is_valid, round(R[k].area / 1e6, 2), [round(v / 1000, 2) for v in R[k].bounds])
    g = region(); a, b, c, d = [int(v // 1000) for v in g.bounds]; have = set(json.loads((RAW.parent.parent / 'pipeline/config.json').read_text())['tiles'])
    for n in range(d, b - 1, -1): print(n, ' '.join(f'{e}:{"#" if f"{e}_{n}" in have else ""}{box(e * 1000, n * 1000, e * 1000 + 1000, n * 1000 + 1000).intersection(g).area / 1e4:3.0f}' for e in range(a, c + 1)))
