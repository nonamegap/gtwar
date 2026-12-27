# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Holt Rohdaten (LGL LoD2 + DGM1, OpenStreetMap). Was schon in data/raw liegt, wird nicht neu geladen."""
import json, pathlib, urllib.request, urllib.parse, zipfile
import numpy as np
from pyproj import Transformer

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW = ROOT / 'data' / 'raw'
LGL = 'https://opengeodata.lgl-bw.de/data/'
OVERPASS = 'https://overpass-api.de/api/interpreter'
UA = {'User-Agent': 'geodata-tile-builder/1.0'}


def lgl_names(e, n):
    """1-km-Kachel -> Namen der 2x2-km-Pakete (Ost ungerade, Nord gerade)."""
    ze, zn = e if e % 2 else e - 1, n if n % 2 == 0 else n - 1
    return f'LoD2_32_{ze}_{zn}_2_bw.zip', f'dgm1_32_{ze}_{zn}_2_bw.zip'


def _get(url, path, data=None):
    path.parent.mkdir(parents=True, exist_ok=True)
    print('  lade', url if data is None else 'OSM-Auszug')
    with urllib.request.urlopen(urllib.request.Request(url, data, UA), timeout=110) as r:
        body = r.read()
    tmp = path.with_suffix('.part'); tmp.write_bytes(body); tmp.rename(path)


def fetch(e, n):
    lod, dgm = lgl_names(e, n)
    for sub, name in (('lod2/', lod), ('dgm/', dgm)):
        p = RAW / 'lgl' / name
        if not p.exists():
            _get(LGL + sub + name, p)
    p = RAW / 'osm' / f'{e}_{n}.json'
    if not p.exists():
        t = Transformer.from_crs(25832, 4326, always_xy=True)
        m = 150
        c = [t.transform(e * 1000 + x, n * 1000 + y) for x in (-m, 1000 + m) for y in (-m, 1000 + m)]
        box = f'{min(q[1] for q in c):.5f},{min(q[0] for q in c):.5f},{max(q[1] for q in c):.5f},{max(q[0] for q in c):.5f}'
        keys = ['highway', 'railway', 'barrier', 'waterway', 'natural', 'landuse', 'leisure', 'man_made', 'building', 'amenity']
        q = f'[out:json][timeout:90][bbox:{box}];(' + ''.join(f'way[{k}];' for k in keys) + \
            'relation[natural=water];relation[waterway];relation[landuse];relation[leisure];relation[building];' \
            'node[natural=tree];node[highway];node[shop];node[amenity];);out body geom;'
        _get(OVERPASS, p, urllib.parse.urlencode({'data': q}).encode())
        json.loads(p.read_bytes())


ABROAD = [list(map(int, t.split('_'))) for t in json.loads((ROOT / 'pipeline' / 'config.json').read_text())['tiles']]
_dgm = {}
def dgm_tile(e, n):
    """1000x1000 Hoehen, Zeile 0 = Sueden. None, wenn die Kachel nicht vorliegt."""
    if (e, n) not in _dgm:
        _dgm[e, n] = None
        cache = RAW / 'cache' / f'dgm_{e}_{n}.npy'
        zp = RAW / 'lgl' / lgl_names(e, n)[1]
        if cache.exists():
            _dgm[e, n] = np.load(cache)
        elif zp.exists():
            with zipfile.ZipFile(zp) as z:
                hit = [m for m in z.namelist() if f'_{e}_{n}_' in m.split('/')[-1] and m.endswith('.xyz')]
                if hit:
                    a = np.array(z.read(hit[0]).split(), dtype=np.float64).reshape(-1, 3)
                    H = np.full((1000, 1000), np.nan, np.float32)
                    H[(a[:, 1] - n * 1000).astype(int), (a[:, 0] - e * 1000).astype(int)] = a[:, 2]
                    if np.isnan(H).any():
                        H[np.isnan(H)] = np.nanmin(H)
                    cache.parent.mkdir(parents=True, exist_ok=True); np.save(cache, H)
                    _dgm[e, n] = H
        if _dgm[e, n] is None and [e, n] in ABROAD:  # Schweiz oder Frankreich
            from abroad import mosaic
            H = mosaic(e, n)
            if H is not None: cache.parent.mkdir(parents=True, exist_ok=True); np.save(cache, H); _dgm[e, n] = H
    return _dgm[e, n]


def lod2_xml(e, n):
    zp = RAW / 'lgl' / lgl_names(e, n)[0]
    with zipfile.ZipFile(zp) as z:
        hit = [m for m in z.namelist() if f'_{e}_{n}_' in m.split('/')[-1] and m.endswith('.gml')]
        return z.read(hit[0]) if hit else None
