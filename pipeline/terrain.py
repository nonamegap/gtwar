# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Gelaende: 2-m-Raster aus DGM1, danach exakt an den Flaechen (Strasse, Gehweg, Wasser ...) zerschnitten."""
from concurrent.futures import ProcessPoolExecutor
import numpy as np
import shapely
from shapely.geometry import box
from fetch import dgm_tile as _load, _dgm
from osm import CLASS

CELL, N, KERB = 2, 501, 0.1


def dgm_reset(): _dgm.clear()
def dgm_tile(e, n):
    H = _load(e, n)
    while len(_dgm) > 60: _dgm.pop(next(iter(_dgm)))  # Speicher begrenzen
    return H


def raw_height(E, Nn):
    """DGM-Hoehe an UTM-Punkten; fehlende Nachbarkacheln werden am Rand fortgesetzt."""
    E, Nn = np.asarray(E, float), np.asarray(Nn, float); out = np.full(E.shape, np.nan)
    ke, kn = np.floor(E / 1000).astype(int), np.floor(Nn / 1000).astype(int)
    for e, n in set(zip(ke.ravel(), kn.ravel())):
        H = dgm_tile(e, n)
        if H is None: continue
        m = (ke == e) & (kn == n); out[m] = H[np.clip((Nn[m] - n * 1000).astype(int), 0, 999), np.clip((E[m] - e * 1000).astype(int), 0, 999)]
    return out


def blur(a, s):
    r = int(s * 3); k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    for ax in (0, 1): a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, 'edge'), k, 'valid'), ax, a)
    return a


def grid(e, n, base):
    x = e * 1000 + np.arange(N) * CELL; y = n * 1000 + np.arange(N) * CELL; X, Y = np.meshgrid(x, y); H = np.zeros((4, N, N))
    for i, (a, b) in enumerate(((-.5, -.5), (.5, -.5), (-.5, .5), (.5, .5))):
        h = raw_height(X + a, Y + b)
        if np.isnan(h).any(): h2 = raw_height(np.clip(X + a, e * 1000, e * 1000 + 999.9), np.clip(Y + b, n * 1000, n * 1000 + 999.9)); h = np.where(np.isnan(h), h2, h)
        H[i] = h
    return H.mean(0) - base


def smooth(H, road, x0, y0):
    """Fahrbahnen glaetten, Kanten (Ufer, Rampen) in Ruhe lassen."""
    xs = x0 + np.arange(N) * CELL; X, Y = np.meshgrid(xs, y0 + np.arange(N) * CELL); m = shapely.contains_xy(road.buffer(2), X.ravel(), Y.ravel()).reshape(N, N).astype(float)
    k = np.minimum(np.arange(N), np.arange(N)[::-1]) * CELL; rim = np.clip(np.minimum.outer(k, k) / 10, 0, 1)  # am Kachelrand unveraendert: keine Naht
    S = blur(H, 1.6); d = np.clip(S - H, -.35, .35); return (H + d * np.clip(blur(m, .8) * 1.4, 0, 1) * rim).astype(np.float32)


PAVED = [CLASS[c] for c in ('asphalt', 'sidewalk', 'paving', 'gravel', 'ballast', 'path', 'service') if c in CLASS]
def pave(H, ras, rounds=40, most=.6):
    """Nimmt Gehwegen, Plaetzen und Wegen die Buckel: glaettet nur die Woelbung, Gefaelle und Kanten (ueber 28 %) bleiben."""
    P = np.pad(np.isin(ras, PAVED), 4)[:2009, :2009].astype(np.int32); I = np.pad(P.cumsum(0).cumsum(1), ((1, 0), (1, 0))); k = np.arange(N) * 4; a, b = np.minimum(k, 2000), np.minimum(k + 8, 2008)
    m = (I[np.ix_(b, b)] - I[np.ix_(a, b)] - I[np.ix_(b, a)] + I[np.ix_(a, a)]) > 0
    rim = np.minimum(np.arange(N), np.arange(N)[::-1]); rim = np.clip(np.minimum.outer(rim, rim) / 3, 0, 1); H0 = H.astype(float); Z = H0.copy(); D = []
    for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
        lim = .56 * np.hypot(dx, dy); q = lambda A, s: np.roll(A, (s * dy, s * dx), (0, 1)); ok = m & q(m, 1) & q(m, -1) & (abs(q(H0, 1) - H0) < lim) & (abs(q(H0, -1) - H0) < lim); ok[[0, -1]] = ok[:, [0, -1]] = False; D.append((dy, dx, ok))
    n = np.maximum(sum(ok for *_, ok in D), 1)
    for _ in range(rounds):
        d = sum(np.where(ok, (np.roll(Z, (dy, dx), (0, 1)) + np.roll(Z, (-dy, -dx), (0, 1))) / 2 - Z, 0) for dy, dx, ok in D) / n; Z = np.clip(Z + d * .7 * rim, H0 - most, H0 + most)
    return Z


def carve(H, decks, x0, y0):
    """Drueckt den Boden unter aufliegenden Brueckendecks weg, damit keine Boeschung durch die Fahrbahn stoesst."""
    H = H.copy(); best = np.full(H.shape, np.inf); goal = np.zeros(H.shape)
    for d in decks:
        p = np.array(d['p']); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p[:, :2], axis=0), axis=1))]; reach = d['w'] / 2 + 1.6
        for a, b, sa, sb in zip(p, p[1:], s, s[1:]):
            i0, i1 = [int(np.clip(v, 0, N)) for v in ((min(a[0], b[0]) - reach - x0) // CELL, (max(a[0], b[0]) + reach - x0) // CELL + 2)]; j0, j1 = [int(np.clip(v, 0, N)) for v in ((min(a[1], b[1]) - reach - y0) // CELL, (max(a[1], b[1]) + reach - y0) // CELL + 2)]
            if i0 >= i1 or j0 >= j1: continue
            X, Y = np.meshgrid(x0 + np.arange(i0, i1) * CELL, y0 + np.arange(j0, j1) * CELL); e = b[:2] - a[:2]; l = e @ e or 1; t = np.clip(((X - a[0]) * e[0] + (Y - a[1]) * e[1]) / l, 0, 1); D = np.hypot(X - a[0] - e[0] * t, Y - a[1] - e[1] * t) - d['w'] / 2
            w = sa + (sb - sa) * t; tap = np.clip(np.minimum(w + (0 if d.get('open0') else 9), s[-1] - w + (0 if d.get('open1') else 9)) / 5, 0, 1); z = a[2] + (b[2] - a[2]) * t - .04 - .3 * tap; B = best[j0:j1, i0:i1]; G = goal[j0:j1, i0:i1]; m = (D < 1.6) & (D < B); B[m] = D[m]; G[m] = z[m]
    m = np.isfinite(best) & (H > goal) & (H < goal + 3); H[m] = goal[m]; return H


def ramps(world, ground):
    """Freie Brueckenenden: das Gelaendemodell faellt dort oft schon zum Ufer ab. Liefert Rampen [(x,y,z)...] entlang der anschliessenden Wege."""
    key = lambda p: (round(float(p[0]), 1), round(float(p[1]), 1)); at = {}; W = []
    for P, t in world.ways:
        if not ('highway' in t or t.get('railway') in ('rail', 'tram')) or t.get('bridge', 'no') != 'no' or t.get('tunnel', 'no') != 'no' or t.get('area') == 'yes': continue
        w = world.width(t) if 'highway' in t and t['highway'] in world.R['highway'] else 4.2; W.append((np.asarray(P, float), t, w))
        for k, p in enumerate(P): at.setdefault(key(p), []).append((len(W) - 1, k))
    tree = shapely.STRtree([shapely.LineString(P) for P, *_ in W]); out = []
    for d in world.decks:
        p = [np.asarray(q, float) for q in d['p']]
        for a, b, free in ((p[0], p[1], d.get('open0')), (p[-1], p[-2], d.get('open1'))):
            if not free: continue
            u = (a - b)[:2]; u /= np.linalg.norm(u) or 1; runs = []; touch = set(); z0 = a[2]
            def go(node, line, s, came):
                step = 0
                for i, k in at.get(key(node), []):
                    touch.add(i); P = W[i][0]
                    for dk in (1, -1):
                        if not 0 <= k + dk < len(P) or (i, k + dk) in came: continue
                        v = P[k + dk] - P[k]; l = np.linalg.norm(v)
                        if l < .05 or v / l @ u < .25: continue
                        q = P[k + dk]; step = 1
                        if s + l >= 40: runs.append((line + [P[k] + v / l * (40 - s)], W[i][2]))
                        else: go(q, line + [q], s + l, came | {(i, k), (i, k + dk)})
                if not step and len(line) > 1: runs.append((line, 3))
            go(a[:2], [a[:2]], 0, frozenset())
            if not runs: runs = [([a[:2], a[:2] + u * 12], d['w'])]
            for line, w in runs[:6]:
                l = shapely.LineString(line); S = np.arange(0, l.length + 1.99, 2).clip(0, l.length); Q = np.array([l.interpolate(s).coords[0] for s in S]); G = np.array([ground(*q) for q in Q]); Z = z0 - .01 * S - .0035 * S ** 2
                if (z0 - G[:3]).max() < .12 or z0 - G[0] > 7: continue
                hit = np.nonzero((G >= Z - .02) & (S > 3))[0]; n = hit[0] if len(hit) else len(S) - 1
                if len(hit): Z = z0 + (G[n] - z0) * S / S[n]
                if n < 1: continue
                near = [i for i in tree.query(l.buffer(18)) if i not in touch]; low = [shapely.LineString(W[i][0]).buffer(W[i][2] / 2 + .4, cap_style='flat') for i in near]
                out.append(dict(p=np.c_[Q, Z][:n + 1], w=max(w, d['w'] if len(runs) == 1 else 0), back=-u, keep=shapely.union_all(low) if low else None))
    return out


def fill(H, list_, water, x0, y0):
    """Schuettet die Rampen an, seitlich als Boeschung 1:1,5. Andere Wege darunter und Wasser bleiben frei."""
    H = H.copy(); goal = np.full(H.shape, -np.inf)
    for r in list_:
        p = r['p']; half = r['w'] / 2 + 1.2; far = half + 9
        if p[:, 0].max() < x0 - far or p[:, 0].min() > x0 + 1000 + far or p[:, 1].max() < y0 - far or p[:, 1].min() > y0 + 1000 + far: continue
        i0, i1 = [int(np.clip(v, 0, N)) for v in ((p[:, 0].min() - far - x0) // CELL, (p[:, 0].max() + far - x0) // CELL + 2)]; j0, j1 = [int(np.clip(v, 0, N)) for v in ((p[:, 1].min() - far - y0) // CELL, (p[:, 1].max() + far - y0) // CELL + 2)]
        if i0 >= i1 or j0 >= j1: continue
        X, Y = np.meshgrid(x0 + np.arange(i0, i1) * CELL, y0 + np.arange(j0, j1) * CELL); best = np.full(X.shape, np.inf); Zb = np.zeros(X.shape)
        for a, b in zip(p, p[1:]):
            e = (b - a)[:2]; l = e @ e
            if l < 1e-6: continue
            t = np.clip(((X - a[0]) * e[0] + (Y - a[1]) * e[1]) / l, 0, 1); D = np.hypot(X - a[0] - e[0] * t, Y - a[1] - e[1] * t); m = D < best; best[m] = D[m]; Zb[m] = (a[2] + (b[2] - a[2]) * t)[m]
        G = Zb - .03 - np.maximum(0, best - half) / 1.5; G[best > far] = -np.inf; G[(X - p[0, 0]) * r['back'][0] + (Y - p[0, 1]) * r['back'][1] > 2.9] = -np.inf  # nicht unter die Bruecke
        if r['keep'] is not None: G[shapely.contains_xy(r['keep'], X.ravel(), Y.ravel()).reshape(X.shape)] = -np.inf
        goal[j0:j1, i0:i1] = np.maximum(goal[j0:j1, i0:i1], G)
    m = goal > H
    if m.any() and not water.is_empty: j, i = np.nonzero(m); m[j, i] = ~shapely.contains_xy(water, x0 + i * CELL, y0 + j * CELL)
    H[m] = goal[m]; return H


def sampler(H, x0, y0):
    """Hoehe auf genau den Dreiecken, die auch gezeichnet werden (Diagonale SW-NO)."""
    def f(x, y):
        u, v = np.clip((np.asarray(x, float) - x0) / CELL, 0, N - 1.0001), np.clip((np.asarray(y, float) - y0) / CELL, 0, N - 1.0001); i, j = u.astype(int), v.astype(int); a, b = u - i, v - j
        h00, h10, h01, h11 = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]
        return np.where(a >= b, h00 + a * (h10 - h00) + b * (h11 - h10), h00 + b * (h01 - h00) + a * (h11 - h01))
    return f


def _block(job):
    bx, by, S, pieces = job; tris, cls = [], []; M = S // CELL
    gx, gy = np.meshgrid(bx + np.arange(M) * CELL, by + np.arange(M) * CELL); gx, gy = gx.ravel().astype(float), gy.ravel().astype(float)
    lo = np.stack([np.c_[gx, gy], np.c_[gx + CELL, gy], np.c_[gx + CELL, gy + CELL]], 1); up = np.stack([np.c_[gx, gy], np.c_[gx + CELL, gy + CELL], np.c_[gx, gy + CELL]], 1)
    T = np.concatenate([lo, up]); boxes = shapely.box(gx, gy, gx + CELL, gy + CELL); Tp = shapely.polygons(T)
    q = (np.arange(M * 2) + .5) * .5 * CELL / 2 if False else (np.arange(S * 2) + .5) / 2
    rx, ry = np.meshgrid(bx + q, by + q); ras = np.zeros(rx.shape, np.uint8)
    for c, g in pieces:
        shapely.prepare(g); inn = shapely.contains(g, boxes); hit = shapely.intersects(g, boxes) & ~inn
        full = np.r_[inn, inn]; tris.append(T[full]); cls.append(np.full(full.sum(), c, np.uint8))
        part = np.r_[hit, hit]
        if part.any():
            cut = shapely.intersection(Tp[part], g); cut = shapely.get_parts(cut); cut = cut[(shapely.get_type_id(cut) == 3) & (shapely.area(cut) > 1e-4)]
            if len(cut):
                d = shapely.get_parts(shapely.constrained_delaunay_triangles(cut)); d = d[shapely.area(d) > 1e-5]
                if len(d): p = shapely.get_coordinates(d).reshape(-1, 4, 2)[:, :3]; tris.append(p); cls.append(np.full(len(p), c, np.uint8))
        ras[shapely.contains_xy(g, rx.ravel(), ry.ravel()).reshape(rx.shape)] = c
    P = np.concatenate(tris); a = (P[:, 1, 0] - P[:, 0, 0]) * (P[:, 2, 1] - P[:, 0, 1]) - (P[:, 2, 0] - P[:, 0, 0]) * (P[:, 1, 1] - P[:, 0, 1]); P[a < 0] = P[a < 0][:, ::-1]
    return bx, by, P, np.concatenate(cls), ras


def cut(flat, x0, y0, S=50):
    jobs = []; K = 1000 // S; bs = [box(x0 + i * S, y0 + j * S, x0 + i * S + S, y0 + j * S + S) for j in range(K) for i in range(K)]; per = [[] for _ in bs]
    for c, g in flat.items():
        parts = shapely.get_parts(g); parts = parts[shapely.get_type_id(parts) == 3]
        if not len(parts): continue
        tr = shapely.STRtree(parts); bi, pi = tr.query(bs, 'intersects')
        for b in np.unique(bi):
            u = shapely.union_all(shapely.intersection(parts[pi[bi == b]], bs[b]))
            if u.area > 1e-4: per[b].append((CLASS[c], u))
    jobs = [(int(b.bounds[0]), int(b.bounds[1]), S, p) for b, p in zip(bs, per)]
    ras = np.zeros((2000, 2000), np.uint8); out = []
    with ProcessPoolExecutor(3) as ex:
        for bx, by, P, c, r in ex.map(_block, jobs, chunksize=8):
            i, j = int((bx - x0) * 2), int((by - y0) * 2); ras[j:j + S * 2, i:i + S * 2] = r; out.append((bx, by, P, c))
    return out, ras
