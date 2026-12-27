# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Hubbel auf Strassen: faehrt die Mitte und beide Spuren aller Strassen ab und sucht Woelbungen, die kein normaler Kuppen- oder Wannenradius erklaert.
  .venv/bin/python pipeline/check_roads.py [fuss]   (fuss: Geh- und Radwege; ohne: Fahrbahnen samt Gehsteig am Rand)"""
import json, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
WALK = 'fuss' in sys.argv
D = Path(__file__).resolve().parent.parent / 'data' / 'tiles'


def tile(t):
    m = json.loads((D / t / 'tile.json').read_text()); o, l, _ = m['parts']['height']; H = np.frombuffer((D / t / 'tile.bin').read_bytes(), np.float32, l, o).reshape(501, 501); return H, m


def job(t):
    H, m = tile(t); o, l, _ = m['parts']['surface']; K = np.frombuffer((D / t / 'tile.bin').read_bytes(), np.uint8, l, o).reshape(2000, 2000); e, n = map(int, t.split('_')); O = json.loads((D / 'index.json').read_text())['origin']; x0, y0 = e * 1000 - O[0], n * 1000 - O[1]; hit = []; total = 0
    def at(x, y):
        u, v = np.clip((x - x0) / 2, 0, 499.999), np.clip((y - y0) / 2, 0, 499.999); i, j = u.astype(int), v.astype(int); a, b = u - i, v - j; return (H[j, i] * (1 - a) + H[j, i + 1] * a) * (1 - b) + (H[j + 1, i] * (1 - a) + H[j + 1, i + 1] * a) * b
    c0, h0 = (2, .1) if WALK else (5, .14)  # Gehwege: 10 cm auf 4 m, Fahrbahnen: 14 cm auf 10 m
    for E in json.loads((D / 'nav.json').read_text())['edges']:
        foot = E['k'] > 2
        if foot != WALK: continue
        P = np.array(E['p']).reshape(-1, 3); x, y = P[:, 0], -P[:, 2]
        if x.max() < x0 or x.min() > x0 + 1000 or y.max() < y0 or y.min() > y0 + 1000: continue
        s = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(y)))]; S = np.arange(0, s[-1], 1.0)
        if len(S) < 14: continue
        X, Y, Z = np.interp(S, s, x), np.interp(S, s, y), np.interp(S, s, P[:, 1]); dx, dy = np.gradient(X), np.gradient(Y); q = np.hypot(dx, dy) + 1e-9
        for off in ((0, .7, -.7) if foot else (0, E['w'] * .27, -E['w'] * .27, E['w'] / 2 + 1.1, -E['w'] / 2 - 1.1)):
            a, b = X + dy / q * off, Y - dx / q * off; z = at(a, b); ok = (a > x0 + 1) & (a < x0 + 999) & (b > y0 + 1) & (b < y0 + 999) & (abs(z - Z) < 1.2)
            if not foot and abs(off) > E['w'] / 2: ok &= K[np.clip((b - y0) * 2, 0, 1999).astype(int), np.clip((a - x0) * 2, 0, 1999).astype(int)] == 2  # neben der Fahrbahn zaehlt nur ein echter Gehsteig
            c = np.abs(z[c0:-c0] - (z[:-2 * c0] + z[2 * c0:]) / 2); g = ok[c0:-c0] & ok[:-2 * c0] & ok[2 * c0:]; total += g.sum(); k = np.nonzero(g & (c > h0))[0]
            for i in k: hit.append((float(c[i]), round(float(a[i + c0])), round(-float(b[i + c0])), E['k'], t))
    return total, hit


if __name__ == '__main__':
    T = [t for t in json.loads((D / 'index.json').read_text())['tiles'] if not any('_' in a and a[:3].isdigit() for a in sys.argv) or t in sys.argv]; n = 0; L = []
    with ProcessPoolExecutor(5) as ex:
        for a, h in ex.map(job, T): n += a; L += h
    L.sort(reverse=True); out = []
    for h in L:
        if all(abs(h[1] - o[1]) + abs(h[2] - o[2]) > 25 for o in out): out.append(h)
    c = np.array([h[0] for h in L]); print(f'{n} m Spur, Hubbel ueber der Grenze: {len(L)} m ({len(L) / max(n, 1):.2%}), ueber 25 cm: {(c > .25).sum()} m, ueber 40 cm: {(c > .4).sum()} m, Stellen: {len(out)}')
    if "liste" in sys.argv: json.dump(out, open(sys.argv[-1], "w"))
    for h in out[:14]: print(f'  {h[0]:.2f} m bei x {h[1]} z {h[2]} Klasse {h[3]} Kachel {h[4]}')
