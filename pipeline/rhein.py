# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Fahrrinne des Rheins fuer die Schiffe: alle 25 m [x, Wasserhoehe, z, Platz links, Platz rechts] in Spielmetern, Reihenfolge flussab."""
import json, glob, math, sys
from pathlib import Path
import numpy as np
import trades
ROOT = Path(__file__).resolve().parent.parent; T = ROOT / 'game' / 'tiles'; T = T if T.exists() else ROOT / 'data' / 'tiles'; IDS = (1549167550, 91320954, 25340337)

def tiles():
    out = {}
    for n in json.loads((T / 'index.json').read_text())['tiles']:
        m = json.loads((T / n / 'tile.json').read_text()); raw = np.memmap(T / n / 'tile.bin', mode='r', dtype='u1'); o, l, _ = m['parts']['height']; s, k, _ = m['parts']['surface']; side = int(round(math.sqrt(k)))
        out[(m['x0'], m['z1'])] = (np.frombuffer(raw[o:o + l * 4].tobytes(), 'f4').reshape(m['n'], -1), raw[s:s + k].reshape(side, side), m['cell'], side / 1000)
    return out

def main():
    ways = {}
    for f in glob.glob(str(ROOT / 'data/raw/osm/*_*.json')):
        for e in json.load(open(f)).get('elements', []):
            if e['type'] == 'way' and e['id'] in IDS: ways[e['id']] = e['geometry']
    P = []
    for i in IDS:
        for g in ways[i]:
            x, y = trades.T.transform(g['lon'], g['lat']); p = (x - 394500, -(y - 5271500))
            if not P or math.dist(P[-1], p) > .5: P.append(p)
    W = tiles()
    def look(x, z):
        k = (math.floor(x / 1000 + .5) * 1000 - 500, math.ceil(z / 1000 - .5) * 1000 + 500); t = W.get(k)
        if t is None: return None
        H, S, c, r = t; i, j = x - k[0], k[1] - z; return float(H[min(H.shape[0] - 1, int(j / c)), min(H.shape[1] - 1, int(i / c))]), int(S[min(S.shape[0] - 1, int(j * r)), min(S.shape[1] - 1, int(i * r))])
    A = np.array(P); d = np.r_[0, np.cumsum(np.hypot(*np.diff(A, axis=0).T))]; s = np.arange(0, d[-1], 25); L = np.c_[np.interp(s, d, A[:, 0]), np.interp(s, d, A[:, 1])]; k = np.ones(9) / 9; Q = np.pad(L, ((4, 4), (0, 0)), 'edge'); L = np.c_[np.convolve(Q[:, 0], k, 'valid'), np.convolve(Q[:, 1], k, 'valid')]; out = []
    for i, (x, z) in enumerate(L):
        q = look(x, z)
        if q is None or q[1] != 5:
            if out and len(out) > 60: break
            out = []; continue
        a, b = L[max(0, i - 1)], L[min(len(L) - 1, i + 1)]; u = (b - a) / (np.hypot(*(b - a)) or 1); room = []
        for sg in (1, -1):  # links ist (uz, -ux), rechts (-uz, ux)
            w = 0
            while w < 160 and (r := look(x + u[1] * sg * (w + 3), z - u[0] * sg * (w + 3))) and r[1] == 5: w += 3
            room.append(w)
        if out and abs(out[-1][1] - q[0]) > 1: out = out[:-6]; break  # Schleuse bei Kembs
        out.append([round(float(x), 1), round(q[0], 2), round(float(z), 1), *room])
    (T / 'rhein.json').write_text(json.dumps(out, separators=(',', ':'))); print(len(out) * 25, 'm', out[0], out[len(out) // 2], out[-1], 'engste Stelle', min(o[3] + o[4] for o in out))
main()
