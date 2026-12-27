# GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
"""Laengsprofil der Strassen und Tramgleise. Das Gelaendemodell hat auf Fahrbahnen Buckel und Dellen (Autos, Bruecken, Rampen, Messfehler).
Hier wird das ganze Netz auf einmal geglaettet: kurze Woelbungen verschwinden, Steigungen bleiben, Kreuzungen und Kachelraender passen zusammen."""
import math
import numpy as np
import shapely
import nav

H, LAM, KEEP = 4.0, 12.0, .10  # Punktabstand, Glaettung (ab etwa 45 m Wellenlaenge bleibt alles), ab dieser Abweichung gilt ein Punkt als Ausreisser
MOST = 7.5  # groessere Korrekturen sind Fehler (Tunnel, Tiefgaragen) und bleiben weg


class Profil:
    def __init__(self, world, height):
        """height(X, Y) = Gelaende als Feld. Bruecken laufen mit: Auffahrt, Widerlager und Fahrbahnplatte bilden eine Kurve ohne Knick."""
        ids, xy, tri, seg, ends = {}, [], [], [], {}; deck = {}; over = {}; stubs = []; self.tun = {}; mouth = []; stairs = []
        for d in world.decks: deck.setdefault(d['wid'], []).append(d)
        def node(p, own=None):
            k = (round(float(p[0]), 1), round(float(p[1]), 1), *([own] if own else []))
            if k not in ids: ids[k] = len(xy); xy.append((float(p[0]), float(p[1])))
            return ids[k]
        for P, t in world.ways:
            tram = t.get('railway') == 'tram'
            if len(P) < 2 or not (tram or t.get('highway') in world.R['highway'] and not (t['highway'] == 'steps' and (t.get('bridge', 'no') != 'no' or t.get('tunnel', 'no') != 'no'))) or t.get('area') == 'yes' or t.get('access') == 'no' and t.get('layer'): continue
            hole = isinstance(world.tunnels.get(t['_id']), dict); foot = not tram and world.R['highway'][t['highway']]['class'] not in ('asphalt', 'service')
            if t.get('tunnel', 'no') not in ('no', 'building_passage') and not hole and world.tunnels.get(t['_id']) != 'offen': continue
            span = t.get('bridge', 'no') != 'no'
            if span and t['_id'] not in deck: continue
            half = 1.4 if tram else world.width(t) / 2; I = []; half += 0 if tram or foot or not nav.sides(t, world.R['highway'][t['highway']]) else world.R['highway'][t['highway']]['sidewalk']
            for j, (a, b) in enumerate(zip(P, P[1:])):
                n = max(1, round(math.dist(a[:2], b[:2]) / H)); I += [node((a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n), t['_id'] if (span or hole) and (i or j) else None) for i in range(n)]
            I.append(node(P[-1])); I = [i for i, j in zip(I, [None] + I) if i != j]
            if len(I) < 2: continue
            if hole: mouth += [I[0], I[-1]]; self.tun[t['_id']] = I
            if span:
                stubs += [I[0], I[-1]]
                for i in I:
                    q = xy[i]; d = min(deck[t['_id']], key=lambda d: shapely.LineString([p[:2] for p in d['p']]).distance(shapely.Point(q))); l = shapely.LineString([p[:2] for p in d['p']]); c = np.array(d['p'], float); over[i] = max(over.get(i, -99), float(np.interp(l.project(shapely.Point(q)), np.r_[0, np.cumsum(np.hypot(*np.diff(c[:, :2], axis=0).T))], c[:, 2])))
            if t.get('highway') == 'steps': stairs += I[1:-1]
            tri += zip(I, I[1:], I[2:]); seg += [] if span or hole else [(a, b, half, foot) for a, b in zip(I, I[1:])]; ends.setdefault(I[0], []).append(I[1]); ends.setdefault(I[-1], []).append(I[-2])
        X = np.array(xy)
        for n, L in ends.items():  # Wege, die an einem Punkt geradeaus weitergehen
            for i, a in enumerate(L):
                for b in L[i + 1:]:
                    u, v = X[a] - X[n], X[b] - X[n]
                    if a != b and u @ v < -.8 * np.linalg.norm(u) * np.linalg.norm(v): tri.append((a, n, b))
        T = np.array(tri); a, b, c = T.T; la, lc = np.hypot(*(X[a] - X[b]).T), np.hypot(*(X[c] - X[b]).T); wa, wc = lc / (la + lc), la / (la + lc); s = LAM * np.minimum(1, (H / np.maximum(la, lc)) ** 2); N = len(X)
        z0 = height(X[:, 0], X[:, 1]); soft = np.ones(N); soft[stairs] = .01  # Treppen laufen gerade von unten nach oben
        if stubs:  # am Widerlager faellt das Gelaendemodell schon ab: dort zaehlt es kaum
            st = shapely.STRtree(shapely.points(X)); j = st.query(shapely.points(X[np.array(stubs)]), 'dwithin', 11)[1]; soft[j] = .02
            for i, h in over.items(): z0[i] = h; soft[i] = .08
        if self.tun:  # unter der Erde gilt das Gelaende nicht, vor dem Portal nur wenig: die Fahrbahn laeuft glatt durch
            nb = {}
            for p, q, r in tri: nb.setdefault(p, set()).add(q); nb.setdefault(q, set()).update((p, r)); nb.setdefault(r, set()).add(q)
            deep = {i for I in self.tun.values() for i in I[1:-1]}; ring = set(mouth) - deep; soft[list(ring)] = .004; inner = {i for i in mouth if sum(i in (I[0], I[-1]) for I in self.tun.values()) > 1}
            for value in (.05, .3): ring = {k for i in ring for k in nb.get(i, ()) if k not in deep and soft[k] > value}; soft[list(ring)] = value
            soft[list(deep | inner)] = 1e-5
        z = z0.copy(); w = soft.copy(); add = lambda i, v: np.bincount(i, v, N)
        def A(v): r = s * (v[b] - wa * v[a] - wc * v[c]); return w * v + add(b, r) - add(a, wa * r) - add(c, wc * r)
        for _ in range(9):  # Ausreisser verlieren Runde fuer Runde an Gewicht
            r = w * z0 - A(z); p = r.copy(); rr = r @ r
            for _ in range(160):
                q = A(p); k = rr / max(p @ q, 1e-30); z += k * p; r -= k * q; n = r @ r
                if n < 1e-7: break
                p = r + n / rr * p; rr = n
            w = soft * np.maximum(1 / (1 + ((z - z0) / KEEP) ** 2), .004); w[list(over)] = .08
        self.X, self.z, self.z0 = X, z, z0; self.S = np.array([(i, j) for i, j, *_ in seg]); self.half = np.array([q[2] for q in seg]); self.foot = np.array([q[3] for q in seg]); end = np.zeros(N, bool); end[mouth] = True; self.end = end[self.S]; self.tree = shapely.STRtree(shapely.linestrings(np.stack([X[self.S[:, 0]], X[self.S[:, 1]]], 1)))

        self.over = over; spans = {}
        for (k, i) in ids.items():
            if i in over: spans.setdefault(k[2] if len(k) > 2 else None, []).append(i)
        self.spans = spans

    def decks(self, world):
        """Uebertraegt die geglaettete Kurve auf die Bruecken (hoechstens 60 cm Aenderung)."""
        most = 0; ends = np.array(self.spans.get(None, []), int); far = {k: np.r_[np.array(v, int), ends] for k, v in self.spans.items() if k}
        for d in world.decks:
            I = far.get(d['wid'])
            if I is None: continue
            P = np.array(d['p'], float); l = shapely.LineString(P[:, :2]); s = shapely.line_locate_point(l, shapely.points(self.X[I])); on = shapely.distance(l, shapely.points(self.X[I])) < .2; I, s = I[on], s[on]
            if len(I) < 2: continue
            o = np.argsort(s); S = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]; dz = np.clip(np.interp(S, s[o], self.z[I][o] - self.z0[I][o]), -.6, .6); most = max(most, abs(dz).max()); d['p'] = [(*p[:2], float(p[2] + v)) for p, v in zip(P, dz)]
        return most

    def near(self, box): i = self.tree.query(box); return self.X[self.S[i, 0]], self.X[self.S[i, 1]], self.z[self.S[i, 0]], self.z[self.S[i, 1]], self.half[i], self.end[i], self.foot[i]

    def along(self, ids, xy):
        """Hoehe der Tunnelfahrbahn an Punkten."""
        I = np.concatenate([self.tun[i] for i in ids]); A = self.X[I]; out = []
        for q in xy: d = np.hypot(*(A - q).T); k = np.argsort(d)[:2]; w = 1 / (d[k] + 1e-6); out.append(float(w @ self.z[I[k]] / w.sum()))
        return np.array(out)


DEEP = [(1976, -359, 14)]  # hier steckt im Gelaendemodell der Brueckendamm in der Strasse darunter (Mattrain): (x, y, Umkreis)
REACH, CAP = {False: 4.3, True: 3.0}, {False: MOST, True: 5.0}  # so weit laeuft es neben Strasse und Fussweg aus; groesste Korrektur


def _mix(X, Y, a, b, za, zb, h, end, foot):
    """Gewicht, Hoehe und Deckung eines Wegstuecks an Punkten. Am Tunnelmund endet der Einfluss gerade, damit die Boeschung darueber stehen bleibt."""
    R = REACH[bool(foot)]; e = b - a; l = max(float(e @ e), 1e-9); t = ((X - a[0]) * e[0] + (Y - a[1]) * e[1]) / l; m = np.ones(np.shape(t))
    if end[0]: m = np.where(t < 0, 0, m)
    if end[1]: m = np.where(t > 1, 0, m)
    t = np.clip(t, 0, 1); d = np.hypot(X - a[0] - e[0] * t, Y - a[1] - e[1] * t); m = m * np.clip((h + R - d) / (R - 1.6), 0, 1); m = m * m * (3 - 2 * m); return m / (d + .5) ** 3, za + (zb - za) * t, m


def _soft(D, foot, x, y):
    """Sehr grosse Korrekturen klingen weich aus, statt schlagartig zu enden."""
    cap = np.full(np.shape(D), CAP[foot], float)
    for u, v, r in DEEP: cap = np.where(np.hypot(x - u, y - v) < r, 16., cap)
    t = np.clip((cap - abs(D)) / (.3 * cap), 0, 1); return t * t * (3 - 2 * t)


def grade(Hm, part, x0, y0, cell, free=None):
    """Zieht Wege auf ihr Profil, erst Fusswege, dann Fahrbahnen; daneben laeuft es weich aus. free: Flaeche, die unberuehrt bleibt."""
    for foot in (True, False):
        n = Hm.shape[0]; U = np.zeros(Hm.shape); V = np.zeros(Hm.shape); M = np.zeros(Hm.shape)
        for a, b, za, zb, h, end, f in zip(*part):
            if f != foot: continue
            far = h + REACH[foot]; i0, i1 = [int(np.clip(v, 0, n)) for v in ((min(a[0], b[0]) - far - x0) // cell, (max(a[0], b[0]) + far - x0) // cell + 2)]; j0, j1 = [int(np.clip(v, 0, n)) for v in ((min(a[1], b[1]) - far - y0) // cell, (max(a[1], b[1]) + far - y0) // cell + 2)]
            if i0 >= i1 or j0 >= j1 or not (b - a).any(): continue
            X, Y = np.meshgrid(x0 + np.arange(i0, i1) * cell, y0 + np.arange(j0, j1) * cell); u, z, m = _mix(X, Y, a, b, za, zb, h, end, foot); U[j0:j1, i0:i1] += u; V[j0:j1, i0:i1] += u * z; M[j0:j1, i0:i1] = np.maximum(M[j0:j1, i0:i1], m)
        k = U > 0; D = np.zeros(Hm.shape); D[k] = V[k] / U[k] - Hm[k]; M = M * _soft(D, foot, *np.meshgrid(x0 + np.arange(n) * cell, y0 + np.arange(n) * cell))
        if free is not None and not free.is_empty: j, i = np.nonzero(k); M[j, i] = np.where(shapely.contains_xy(free, x0 + i * cell, y0 + j * cell), 0, M[j, i])
        Hm = Hm + D * M
    return Hm


def relax(Hm, part, x0, y0, cell, free=None):
    """Letzter Schliff fuer Gehwege: nimmt Buckeln in Laufrichtung die Spitze. Fahrbahnen und Kachelrand bleiben, wie sie sind."""
    n = Hm.shape[0]; best = np.full(Hm.shape, 1e9); U = np.zeros(Hm.shape); V = np.zeros(Hm.shape); road = np.zeros(Hm.shape); walk = np.zeros(Hm.shape)
    for a, b, za, zb, h, end, f in zip(*part):
        far = h + REACH[f]; e = b - a; l = float(np.hypot(*e)); i0, i1 = [int(np.clip(v, 3, n - 3)) for v in ((min(a[0], b[0]) - far - x0) // cell, (max(a[0], b[0]) + far - x0) // cell + 2)]; j0, j1 = [int(np.clip(v, 3, n - 3)) for v in ((min(a[1], b[1]) - far - y0) // cell, (max(a[1], b[1]) + far - y0) // cell + 2)]
        if i0 >= i1 or j0 >= j1 or l < 1e-6 or any(end): continue
        X, Y = np.meshgrid(x0 + np.arange(i0, i1) * cell, y0 + np.arange(j0, j1) * cell); m = _mix(X, Y, a, b, za, zb, h, end, f)[2]; q = np.s_[j0:j1, i0:i1]
        if not f: road[q] = np.maximum(road[q], m); continue
        t = np.clip(((X - a[0]) * e[0] + (Y - a[1]) * e[1]) / l ** 2, 0, 1); d = np.hypot(X - a[0] - e[0] * t, Y - a[1] - e[1] * t); k = d < best[q]; best[q] = np.where(k, d, best[q]); U[q] = np.where(k, e[0] / l, U[q]); V[q] = np.where(k, e[1] / l, V[q]); walk[q] = np.maximum(walk[q], m)
    M = walk * (1 - road); J, I = np.nonzero(M > .02); w = M[J, I] * .5
    if free is not None and not free.is_empty: w = np.where(shapely.contains_xy(free, x0 + I * cell, y0 + J * cell), 0, w)
    du, dv = U[J, I] * 2 / cell, V[J, I] * 2 / cell; H = Hm.copy()
    def at(u, v): i, j = np.clip(u.astype(int), 0, n - 2), np.clip(v.astype(int), 0, n - 2); a, b = u - i, v - j; return (H[j, i] * (1 - a) + H[j, i + 1] * a) * (1 - b) + (H[j + 1, i] * (1 - a) + H[j + 1, i + 1] * a) * b
    for _ in range(24): D = (at(I + du, J + dv) + at(I - du, J - dv)) / 2 - H[J, I]; H[J, I] += w * np.sign(D) * np.maximum(abs(D) - .03, 0)
    return H


def sampler(prof, height):
    """Gelaendehoehe an einem Punkt samt geglaetteter Wege."""
    def f(x, y):
        z = float(height(np.array([x]), np.array([y]))[0]); part = list(zip(*prof.near(shapely.Point(x, y).buffer(14))))
        for foot in (True, False):
            L = [_mix(x, y, *q) for q in part if q[-1] == foot]; u = sum(q[0] for q in L)
            if u > 0:
                D = sum(q[0] * q[1] for q in L) / u - z
                z += D * max(q[2] for q in L) * _soft(D, foot, x, y)
        return z
    return f
