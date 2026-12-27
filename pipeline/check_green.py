# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Zaehlt kleine gruene Inseln (< 12 m2), die an Fahrbahn oder Gehweg grenzen:  .venv/bin/python pipeline/check_green.py"""
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
D = Path(__file__).resolve().parent.parent / 'data' / 'tiles'


def one(t):
    m = json.loads((D / t / 'tile.json').read_text()); o, l, _ = m['parts']['surface']; S = np.frombuffer((D / t / 'tile.bin').read_bytes(), np.uint8, l, o); n = int(l ** .5); size = 1000 / n
    P = np.full((n + 2, n + 2), 255, np.uint8); P[1:-1, 1:-1] = S.reshape(n, n); w = n + 2; P = P.ravel(); green = np.isin(P, (0, 8, 9)); todo = bytearray(green.astype(np.uint8)); hard = np.isin(P, (1, 2, 12)); limit = int(12 / size ** 2); bad = []
    for s in np.flatnonzero(green).tolist():
        if not todo[s]: continue
        todo[s] = 0; st = [s]; cells = []; edge = False
        while st:
            c = st.pop(); cells.append(c)
            for q in (c - 1, c + 1, c - w, c + w):
                if todo[q]: todo[q] = 0; st.append(q)
                elif P[q] == 255: edge = True
        if len(cells) < limit and not edge:
            c = np.array(cells)
            if hard[np.r_[c - 1, c + 1, c - w, c + w]].any(): bad.append((round(len(c) * size ** 2, 1), round(m['x0'] + (c[0] % w - 1) * size), round(m['z1'] - (c[0] // w - 1) * size)))
    return t, sorted(bad, reverse=True)


if __name__ == '__main__':
    with ProcessPoolExecutor(5) as ex:
        for t, b in ex.map(one, json.loads((D / 'index.json').read_text())['tiles']): print(t, len(b), 'Inseln', b[:6])
