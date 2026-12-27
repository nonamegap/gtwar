# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Alle Gewerbe im Kartengebiet: Art, Lage und Satirename.  .venv/bin/python pipeline/trades.py  zeigt Betriebe ohne eigenen Namen."""
import json, re
from pathlib import Path
from pyproj import Transformer
from download import TILES
from pois import load
T = Transformer.from_crs(4326, 25832, always_xy=True); FILE = Path(__file__).with_name('gewerbe.tsv')
AMENITY = {'restaurant', 'fast_food', 'cafe', 'bar', 'pub', 'biergarten', 'ice_cream', 'nightclub', 'stripclub', 'brothel', 'casino', 'gambling', 'fuel', 'bank', 'bureau_de_change', 'pharmacy', 'doctors', 'dentist', 'clinic', 'veterinary', 'cinema', 'theatre', 'car_wash', 'car_rental', 'driving_school', 'post_office', 'events_venue', 'vehicle_inspection', 'food_court', 'internet_cafe', 'studio', 'coworking_space', 'language_school', 'music_school', 'dancing_school', 'animal_boarding', 'marketplace', 'canteen', 'money_transfer', 'boat_rental', 'spa', 'love_hotel', 'arts_centre', 'conference_centre'}
TOURISM = {'hotel', 'guest_house', 'hostel', 'motel', 'apartment', 'museum', 'gallery', 'camp_site', 'caravan_site', 'chalet'}
SKIP = {'vacant', 'no', 'government', 'diplomatic', 'political_party', 'religion', 'association', 'ngo', 'foundation'}


def kind(g):
    for k in ('shop', 'craft'):
        if g.get(k) and g[k] not in SKIP: return k, g[k]
    if g.get('amenity') in AMENITY: return 'amenity', g['amenity']
    if g.get('tourism') in TOURISM: return 'tourism', g['tourism']
    if g.get('healthcare') and g['healthcare'] not in ('hospital', 'blood_donation'): return 'healthcare', g['healthcare']
    if g.get('leisure') in ('fitness_centre', 'dance', 'bowling_alley', 'amusement_arcade', 'adult_gaming_centre', 'tanning_salon', 'sauna', 'escape_game'): return 'leisure', g['leisure']
    if g.get('leisure') == 'sports_centre' and g.get('name') and g.get('building'): return 'leisure', 'fitness_centre'
    if g.get('office') and g['office'] not in SKIP: return 'office', g['office']
    if g.get('name') and (g.get('industrial') or g.get('man_made') == 'works'): return 'office', 'factory'
    return None


def trades():
    out, S = [], set(TILES)
    for e in load():
        c = e.get('center', e); g = e.get('tags', {})
        if 'lon' not in c or not (k := kind(g)): continue
        x, y = T.transform(c['lon'], c['lat'])
        if (int(x // 1000), int(y // 1000)) not in S: continue
        out.append(dict(id=f"{e['type'][0]}{e['id']}", group=k[0], kind=k[1], x=x, y=y, name=g.get('brand') or g.get('name') or '', cuisine=g.get('cuisine', '')))
    out.sort(key=lambda t: (t['group'], t['kind'], t['name'], t['id'])); keep = []
    for t in out:  # derselbe Laden als Punkt und als Gebaeude zaehlt einmal
        if t['name'] and any(o['name'] == t['name'] and o['kind'] == t['kind'] and abs(o['x'] - t['x']) + abs(o['y'] - t['y']) < 60 for o in keep): continue
        keep.append(t)
    return keep


if __name__ == '__main__':
    L = trades(); last = None; print(len(L))
    for i, t in enumerate(L):
        if (t['group'], t['kind']) != last: last = (t['group'], t['kind']); print(f"\n## {last[0]}={last[1]}: ", end='')
        print(f"{i}:{t['name'] or '-'}" + (f"({t['cuisine'].split(';')[0]})" if t['cuisine'] else ''), end=' | ')
