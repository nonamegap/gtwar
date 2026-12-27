// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Wegenetz: Kanten zwischen Kreuzungen. Daraus entsteht fuer jeden Teilnehmer eine glatte Spur, die laufend verlaengert wird.
const CELL = 100, { hypot, atan2, sin, cos, min, max, abs, PI, floor } = Math;

export class Nav {
  constructor(d) {
    this.edges = d.edges; this.car = new Map(); this.drive = new Map(); this.foot = new Map(); this.grid = new Map(); const put = (m, k, v) => { const L = m.get(k); if (L) L.push(v); else m.set(k, [v]); };
    this.edges.forEach((e, i) => { e.id = i; const P = e.p; e.len = 0; for (let k = 3; k < P.length; k += 3) e.len += hypot(P[k] - P[k - 3], P[k + 2] - P[k - 1]); const c = e.k < 3; e.walk = e.k === 3 || (c && (e.g || e.v <= 15)) || (e.k === 4 && e.v <= 15); if (e.k !== 3) { put(this.drive, e.a, [e, 1]); if (!e.o) put(this.drive, e.b, [e, -1]); } if (c) { put(this.car, e.a, [e, 1]); if (!e.o) put(this.car, e.b, [e, -1]); } if (e.walk) { put(this.foot, e.a, [e, 1]); put(this.foot, e.b, [e, -1]); }
      const seen = new Set(); for (let k = 0; k < P.length; k += 3) { const q = `${floor(P[k] / CELL)}_${floor(P[k + 2] / CELL)}`; if (!seen.has(q)) { seen.add(q); put(this.grid, q, e); } } });
    this.degree = new Map(); for (const e of this.edges) if (e.k < 3) for (const n of [e.a, e.b]) this.degree.set(n, (this.degree.get(n) ?? 0) + 1); this.connect();
  }
  /** Merkt sich das zusammenhaengende Netz: Kanten, von denen man ueberall hin und wieder zurueck kommt. */
  connect() {
    const back = new Map(), put = (k, v) => { const L = back.get(k); if (L) L.push(v); else back.set(k, [v]); }; for (const [n, L] of this.drive) for (const [e, d] of L) put(d > 0 ? e.b : e.a, n); const next = (n) => (this.drive.get(n) ?? []).map(([e, d]) => d > 0 ? e.b : e.a), prev = (n) => back.get(n) ?? [];
    const flood = (n, f) => { const S = new Set([n]), Q = [n]; while (Q.length) for (const m of f(Q.pop())) if (!S.has(m)) { S.add(m); Q.push(m); } return S; }; let best = new Set(); for (const e of this.edges.filter((e) => e.k === 1).slice(0, 400).filter((_, i) => i % 50 === 0)) { if (best.has(e.a)) continue; const A = flood(e.a, next), B = flood(e.a, prev), C = new Set([...A].filter((n) => B.has(n))); if (C.size > best.size) best = C; }
    for (const e of this.edges) e.main = e.k !== 3 && best.has(e.a) && best.has(e.b);
  }
  near(x, z, r) { const S = new Set(); for (let i = floor((x - r) / CELL); i <= floor((x + r) / CELL); i++) for (let j = floor((z - r) / CELL); j <= floor((z + r) / CELL); j++) for (const e of this.grid.get(`${i}_${j}`) ?? []) S.add(e); return [...S]; }
  /** Abstand von der Mitte nach rechts in Fahrtrichtung. */
  /** Mitte des Fahrstreifens, wie er gemalt ist. pick (0..1): 0 = ganz rechts, 1 = ganz links. */
  lane(e, dir, pick = 0) { const own = e.o ? e.l || 1 : (dir > 0 ? e.lf : e.lb) ?? 1, other = e.o ? 0 : (dir > 0 ? e.lb : e.lf) ?? 1, w = e.w / (own + other); return -e.w / 2 + w * (other + own - 1 - min(own - 1, floor(pick * own)) + .5); }
  /** Kante als versetzter Linienzug: [{x, y, z}] in Fahrtrichtung. */
  line(e, dir, off) {
    const P = e.p, n = P.length / 3, Q = []; for (let q = 0; q < n; q++) { const i = (dir > 0 ? q : n - 1 - q) * 3; Q.push([P[i], P[i + 1], P[i + 2]]); }
    return Q.map((p, i) => { const a = Q[max(0, i - 1)], b = Q[min(n - 1, i + 1)]; let nx = 0, nz = 0; for (const [u, v] of [[a, p], [p, b]]) { const l = hypot(v[0] - u[0], v[2] - u[2]); if (l > 1e-6) { nx += -(v[2] - u[2]) / l; nz += (v[0] - u[0]) / l; } } const l = hypot(nx, nz) || 1; nx /= l; nz /= l; const k = i && i < n - 1 ? min(1.6, 2 / l) : 1; return { x: p[0] + nx * off * k, y: p[1], z: p[2] + nz * off * k }; });
  }
  /** Linienzug an beiden Enden um c kuerzen. */
  trim(L, c) { const cut = (A) => { let r = c; while (A.length > 1) { const [a, b] = A, l = hypot(b.x - a.x, b.z - a.z); if (l > r) { const t = r / l; A[0] = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t }; return A; } r -= l; A.shift(); } return A; }; return cut(cut(L.slice()).reverse()).reverse(); }
  bend(a, b, c, d) { // weicher Bogen von a->b nach c->d
    let ux = b.x - a.x, uz = b.z - a.z, vx = d.x - c.x, vz = d.z - c.z; const lu = hypot(ux, uz) || 1, lv = hypot(vx, vz) || 1, s = hypot(c.x - b.x, c.z - b.z), k = s * .42; ux /= lu; uz /= lu; vx /= lv; vz /= lv; const p1 = [b.x + ux * k, b.z + uz * k], p2 = [c.x - vx * k, c.z - vz * k], out = [], turn = abs(atan2(ux * vz - uz * vx, ux * vx + uz * vz)); const n = max(2, min(9, Math.ceil(s / 1.4)));
    for (let i = 1; i < n; i++) { const t = i / n, m = 1 - t, A = m * m * m, B = 3 * m * m * t, C = 3 * m * t * t, D = t * t * t; out.push({ x: A * b.x + B * p1[0] + C * p2[0] + D * c.x, z: A * b.z + B * p1[1] + C * p2[1] + D * c.z, y: b.y + (c.y - b.y) * t }); } return { out, turn, size: s };
  }
}
