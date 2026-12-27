# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Holt Gewerbe, Strassenmobiliar und Verkehrszeichen aus OSM fuer das ganze Gebiet -> data/raw/osm/pois.json"""
import json, urllib.parse
from fetch import OVERPASS, RAW, _get
from download import TILES, bbox
P = RAW / 'osm' / 'pois.json'


def load():
    if not P.exists():
        b = bbox(min(t[0] for t in TILES), min(t[1] for t in TILES), max(t[0] for t in TILES) + 1, max(t[1] for t in TILES) + 1, 20)
        q = f'[out:json][timeout:120][bbox:{",".join(f"{v:.5f}" for v in b)}];(' + ''.join(f'nwr[{k}];' for k in ('shop', 'craft', 'office', 'tourism', 'healthcare', 'amenity', 'club', 'advertising')) + 'nwr[leisure~"fitness|sports_centre|dance|bowling|amusement|adult|tanning|sauna|escape"];nwr[industrial];nwr[landuse~"industrial|commercial|retail"][name];nwr[building][name];node[highway];node[traffic_sign];node[barrier];node[emergency];node[railway];node[power];node[man_made];node[natural=tree];);out tags center qt;'
        _get(OVERPASS, P, urllib.parse.urlencode({'data': q}).encode())
    return json.loads(P.read_bytes())['elements']


if __name__ == '__main__': print(len(load()), 'Objekte')
