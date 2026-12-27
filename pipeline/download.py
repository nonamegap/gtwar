# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Laedt alle fehlenden Rohdaten fuer die Kacheln aus config.json. OSM wird in 2x2-km-Bloecken geholt und auf Kacheln verteilt."""
import json, time, urllib.parse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pyproj import Transformer
from fetch import LGL, OVERPASS, RAW, ROOT, _get, lgl_names

TILES = [tuple(map(int, t.split('_'))) for t in json.loads((ROOT / 'pipeline/config.json').read_text())['tiles']]; T = Transformer.from_crs(25832, 4326, always_xy=True)
KEYS = ['highway', 'railway', 'barrier', 'waterway', 'natural', 'landuse', 'leisure', 'man_made', 'building', 'amenity']


def bbox(e0, n0, e1, n1, m=150):
    c = [T.transform(x, y) for x in (e0 * 1000 - m, e1 * 1000 + m) for y in (n0 * 1000 - m, n1 * 1000 + m)]; return min(q[1] for q in c), min(q[0] for q in c), max(q[1] for q in c), max(q[0] for q in c)


def lgl(name):
    p = RAW / 'lgl' / name
    if not p.exists(): _get(LGL + ('lod2/' if name.startswith('LoD2') else 'dgm/') + name, p)


def osm():
    blocks = defaultdict(list)
    for e, n in TILES:
        if not (RAW / 'osm' / f'{e}_{n}.json').exists(): blocks[(e - (e + 1) % 2, n - n % 2)].append((e, n))
    for (e, n), L in blocks.items():
        p = RAW / 'osm' / f'block_{e}_{n}.json'; b = bbox(min(t[0] for t in L), min(t[1] for t in L), max(t[0] for t in L) + 1, max(t[1] for t in L) + 1)
        q = f'[out:json][timeout:100][bbox:{",".join(f"{v:.5f}" for v in b)}];(' + ''.join(f'way[{k}];' for k in KEYS) + 'relation[natural=water];relation[waterway];relation[landuse];relation[leisure];relation[building];node[natural=tree];node[highway];node[shop];node[amenity];);out body geom;'
        for turn in range(5):
            if p.exists(): break
            try: _get(OVERPASS, p, urllib.parse.urlencode({'data': q}).encode()); json.loads(p.read_bytes())
            except Exception as x: print('  OSM-Server beschaeftigt, neuer Versuch:', x, flush=True); p.unlink(missing_ok=True); time.sleep(15 * (turn + 1))
        E = json.loads(p.read_bytes())['elements']; B = []
        for x in E:
            if x['type'] == 'node': B.append((x['lat'], x['lon'], x['lat'], x['lon'])); continue
            k = x['bounds']; B.append((k['minlat'], k['minlon'], k['maxlat'], k['maxlon']))
        for t in L:
            s, w, nn, o = bbox(*t, t[0] + 1, t[1] + 1); (RAW / 'osm' / f'{t[0]}_{t[1]}.json').write_text(json.dumps({'elements': [x for x, k in zip(E, B) if k[0] <= nn and k[2] >= s and k[1] <= o and k[3] >= w]}))
        p.unlink(); print(f'OSM-Block {e}_{n}: {len(E)} Objekte fuer {L}', flush=True); time.sleep(3)


if __name__ == '__main__':
    names = sorted({x for t in TILES for x in lgl_names(*t)})
    with ThreadPoolExecutor(3) as ex:
        a = ex.submit(osm)
        for name, f in [(x, ex.submit(lgl, x)) for x in names]:
            try: f.result()
            except Exception as x: print('FEHLT', name, x, flush=True)
        a.result()
    print('alles da')
