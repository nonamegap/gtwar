# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Haeuser im Boden: vergleicht in den fertigen Kacheln den Fuss jedes Gebaeudes mit dem Gelaende ringsum.
  .venv/bin/python -W ignore pipeline/check_houses.py [Kachel ...]"""
import json, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import terrain
from check_roads import D, tile


def job(t):
    H, m = tile(t); o, l, _ = m['parts']['edges']; E = np.frombuffer((D / t / 'tile.bin').read_bytes(), np.float32, l, o).reshape(-1, 6); f = terrain.sampler(H, m['x0'], -m['z1']); out = []; run = []
    def flush():
        if len(run) < 3: return
        R = np.array(run); a = np.r_[R[:, :2], (R[:, :2] + R[:, 2:4]) / 2]; z = f(a[:, 0], -a[:, 1]); out.append((float(z.min() - R[0, 4]), float(z.min()), float(R[0, 5] - z.min()), round(float(a[:, 0].mean())), round(float(a[:, 1].mean())), t))
    for e in E:
        if run and (abs(run[-1][2] - e[0]) + abs(run[-1][3] - e[1]) > .02 or abs(run[-1][4] - e[4]) > .01): flush(); run = []
        run.append(e)
    flush(); return out


if __name__ == '__main__':
    T = sys.argv[1:] or json.loads((D / 'index.json').read_text())['tiles']
    with ProcessPoolExecutor(5) as ex: L = [q for r in ex.map(job, T) for q in r]
    a = np.array([[q[0], q[2]] for q in L]); print(len(L), 'Grundrisse; Boden liegt ueberall ueber dem Fuss: ' + ', '.join(f'>{k} m: {(a[:, 0] > k).sum()}' for k in (.2, .4, .7, 1., 1.5)), '| schwebend ueber 0,9 m:', (a[:, 0] < -.9).sum(), '| hoechster Punkt weniger als 1,8 m ueber dem Boden:', (a[:, 1] < 1.8).sum())
    for q in sorted(L, key=lambda q: -q[0])[:10]: print('  Boden %.2f m ueber dem Fuss, Haus ragt %.1f m heraus, x %d z %d, %s' % (q[0], *q[2:]))
