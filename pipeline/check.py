# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Prueft eine gebaute Kachel: Liegen Brueckendecks unter dem Gelaende?   .venv/bin/python pipeline/check.py [394_5271]"""
import json, sys
import numpy as np
from fetch import ROOT
import terrain
bad = 0
for name in sys.argv[1:] or json.loads((ROOT / 'data/tiles/index.json').read_text())['tiles']:
    d = ROOT / 'data/tiles' / name; m = json.loads((d / 'tile.json').read_text()); o, l, _ = m['parts']['height']
    H = np.frombuffer((d / 'tile.bin').read_bytes(), np.float32, l, o).reshape(m['n'], m['n']); f = terrain.sampler(H, m['x0'], -m['z1'])
    for k in m['decks']:
        p = np.array(k['p']); gap = p[:, 1] - f(p[:, 0], -p[:, 2]); under = gap.min() < -0.3; bad += under; L = np.linalg.norm(np.diff(p, axis=0), axis=1); steep = np.abs(np.diff(p[:, 1]) / np.maximum(np.linalg.norm(np.diff(p[:, [0, 2]], axis=0), axis=1), .1)).max()
        print(f"{'!!' if under else 'ok'} {k['kind']:15s} {L.sum():6.0f} m  Abstand zum Boden {gap.min():6.1f} .. {gap.max():5.1f}  Steigung {steep * 100:4.0f}%  bei {p[len(p) // 2].round().tolist()}")
print('Decks unter dem Gelaende:', int(bad))
