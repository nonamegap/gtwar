# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Hoehenstufen zwischen Nachbarkacheln:  .venv/bin/python pipeline/check_seams.py"""
import json
from pathlib import Path
import numpy as np
D = Path(__file__).resolve().parent.parent / 'data' / 'tiles'; H = {}
for t in json.loads((D / 'index.json').read_text())['tiles']:
    m = json.loads((D / t / 'tile.json').read_text()); o, l, _ = m['parts']['height']; H[t] = np.frombuffer((D / t / 'tile.bin').read_bytes(), np.float32, l, o).reshape(501, 501)
for t in H:
    e, n = map(int, t.split('_'))
    for u, a, b in ((f'{e + 1}_{n}', lambda h: h[:, -1], lambda h: h[:, 0]), (f'{e}_{n + 1}', lambda h: h[-1], lambda h: h[0])):
        if u in H: d = np.abs(a(H[t]) - b(H[u])); print(t, u, f'groesste Stufe {d.max():.2f} m, ueber 10 cm: {(d > .1).sum()} von 501, Stelle {d.argmax() * 2} m')
