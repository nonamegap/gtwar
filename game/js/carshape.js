// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Karosseriebau: aus wenigen Massen entsteht eine runde Huelle mit offenen Radkaesten, Kabine, Fugen und Leuchten. Vorne ist -z, Boden bei y = 0.
import * as THREE from 'three';
import { Build, col } from './geo.js';
const { abs, max, min, sqrt, cos, sin, PI, sign, ceil } = Math, lerp = (a, b, t) => a + (b - a) * t, M4 = THREE.Matrix4;
export const move = (x, y, z) => new M4().makeTranslation(x, y, z);

/** Netz mit weichen Normalen; Kanten ueber 40 Grad bleiben scharf. */
export class Shell extends Build {
  geometry() {
    const g = super.geometry(), p = this.p, n = p.length / 9, F = [], at = new Map(), key = (i) => `${Math.round(p[i] * 2000)},${Math.round(p[i + 1] * 2000)},${Math.round(p[i + 2] * 2000)}`, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let f = 0; f < n; f++) { const i = f * 9; a.fromArray(p, i); b.fromArray(p, i + 3).sub(a); c.fromArray(p, i + 6).sub(a); const v = b.cross(c), s = v.length(); F.push([v.clone().divideScalar(s || 1), s]); for (let k = 0; k < 3; k++) { const q = key(i + k * 3); (at.get(q) ?? at.set(q, []).get(q)).push(f); } }
    const N = g.attributes.normal; for (let f = 0; f < n; f++) for (let k = 0; k < 3; k++) { a.set(0, 0, 0); for (const o of at.get(key(f * 9 + k * 3))) if (F[o][0].dot(F[f][0]) > .76) a.addScaledVector(F[o][0], F[o][1]); a.normalize(); N.setXYZ(f * 3 + k, a.x, a.y, a.z); } return g;
  }
  /** Flaeche zwischen zwei gleich langen Linienzuegen, auf Wunsch mit Farbverlauf. */
  strip(A, B, c, c2 = c) { for (let i = 0; i + 1 < A.length; i++) { this.p.push(...A[i], ...B[i], ...B[i + 1], ...A[i], ...B[i + 1], ...A[i + 1]); for (const k of [c, c2, c2, c, c2, c]) this.c.push(k.r, k.g, k.b); } }
  /** Runder Stab zwischen zwei Punkten. */
  rod(a, b, r, c, n = 6) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A); this.add(new THREE.CylinderGeometry(r, r, d.length(), n), c, new M4().compose(A.add(B).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); }
}

/** S: { line: [[z, Unterkante, Guertellinie, halbe Breite, Woelbung]], wheels, ry, ra, cabin: { z0, z1, t0, t1, y0, y1, w, pillars } } */
export class Shape {
  constructor(S) { this.S = S; this.zf = S.line[0][0]; this.zr = S.line.at(-1)[0]; this.P = new Shell(); this.D = new Shell(); this.G = new Shell(); this.axles = [...new Set(S.wheels.map((w) => w[1]))]; }
  row(z) { const L = this.S.line; let i = 0; while (i < L.length - 2 && z > L[i + 1][0]) i++; const a = L[i], b = L[i + 1], t = min(1, max(0, (z - a[0]) / (b[0] - a[0]))); return a.map((v, k) => lerp(v, b[k], t)); }
  arch(z) { const { ry, ra } = this.S; for (const w of this.axles) { const d = z - w; if (abs(d) < ra) return ry + sqrt(ra * ra - d * d); } return -1; }
  /** Rechte Wagenseite an der Stelle z, von der Schwelle bis zur Haubenkante: [x, y]. */
  side(z) {
    const [, u, g, w] = this.row(z), h = this.arch(z), S = this.S; let fl = 0; for (const a of this.axles) fl = max(fl, 1 - ((z - a) / (S.ra + .13)) ** 2); fl = max(0, fl) * .026; const top = g - .07;
    const y = [max(u, h), min(top - .03, max(min(S.low ?? .4, g - .24), h + .02)), min(top - .01, max(S.crease ?? .64, h + .045)), top, g].map((v, i, A) => i > 2 ? v : min(v, top - (3 - i) * .008)); return [[h > 0 ? w + fl : w * .955, y[0]], [w + fl, y[1]], [w + (S.edge ?? .01) + fl, y[2]], [w * .978, y[3]], [w * .925, y[4]]];
  }
  sideX(z, y) { const R = this.side(z); if (y <= R[0][1]) return R[0][0]; for (let i = 0; i < 4; i++) if (y <= R[i + 1][1]) return lerp(R[i][0], R[i + 1][0], (y - R[i][1]) / (R[i + 1][1] - R[i][1] || 1)); return R[4][0]; }
  topY(z, x) { const [, , g, w, k] = this.row(z); return g + k * max(0, 1 - (x / (w * .925)) ** 2); }
  hull(paint = () => null, base = col('#ffffff'), well = col('#0d0e0f')) {
    const { S, P, D } = this, C = S.cabin, Z = S.line.map((l) => l[0]).concat([C.z0, C.z1]); for (const w of this.axles) { for (let i = 0; i <= 10; i++) Z.push(w - (S.ra - .001) * cos(i * PI / 10)); Z.push(w - S.ra - .001, w + S.ra + .001); }
    Z.sort((a, b) => a - b); const z = Z.filter((v, i) => v >= this.zf && v <= this.zr && (!i || v - Z[i - 1] > .0009));
    const ring = (q) => { const s = this.side(q).map(([x, y]) => [x, y, q]), w = s[4][0], top = [.5, 0].map((f) => [w * f, this.topY(q, w * f), q]), r = [...s, top[0]], l = r.map(([x, y, e]) => [-x, y, e]); return [...l, top[1], ...r.reverse()]; }, R = z.map(ring), n = R[0].length;
    for (let i = 0; i + 1 < R.length; i++) { const mid = (z[i] + z[i + 1]) / 2, open = mid > C.z0 && mid < C.z1; for (let k = 0; k + 1 < n; k++) { if (open && k > 3 && k < n - 5) continue; P.quad(R[i][k], R[i + 1][k], R[i + 1][k + 1], R[i][k + 1], paint(mid, k < 6 ? k : n - 2 - k, k < 6 ? -1 : 1) ?? base); } }
    for (const [r, f] of [[R[0], 1], [R.at(-1), 0]]) { const c = [0, (r[0][1] + r[6][1]) / 2, r[0][2]]; for (let k = 0; k < n; k++) { const a = r[k], b = r[(k + 1) % n]; f ? P.tri(c, a, b, paint(c[2], -1, 0) ?? base) : P.tri(c, b, a, paint(c[2], -1, 0) ?? base); } }
    // Radkaesten und Unterboden
    const xi = S.well ?? .5; for (const w of this.axles) for (const s of [-1, 1]) { const x = s * (this.row(w)[3] - .004), a = [], b = [], N = 10; for (let i = 0; i <= N; i++) { const q = i * PI / N, y = S.ry + S.ra * sin(q), e = w - S.ra * cos(q); a.push([x, y, e]); b.push([s * xi, y, e]); } a.unshift([x, .2, w - S.ra]); b.unshift([s * xi, .2, w - S.ra]); a.push([x, .2, w + S.ra]); b.push([s * xi, .2, w + S.ra]); D.strip(a, b, well); for (let i = 0; i + 1 < b.length; i++) D.tri([s * xi, S.ry - .1, w], b[i], b[i + 1], well); }
    const cut = [this.zf + .06, ...this.axles.flatMap((w) => [w - S.ra, w + S.ra]), this.zr - .06]; for (let i = 0; i + 1 < cut.length; i++) { const full = i % 2 === 0, m = (cut[i] + cut[i + 1]) / 2; D.box(0, .2, m, full ? this.row(m)[3] * 1.8 : xi * 2, .05, cut[i + 1] - cut[i], well); } return this;
  }
  /** Aufkleber, Fuge, Leiste: folgt der Wagenseite. */
  decal(B, s, z0, z1, y0, y1, c, o = .004, lip = 0) { const n = max(1, ceil((z1 - z0) / .1)), m = max(1, ceil((y1 - y0) / .09)); let last; for (let j = 0; j <= m; j++) { const y = lerp(y0, y1, j / m), L = []; for (let i = 0; i <= n; i++) { const z = lerp(z0, z1, i / n); L.push([s * (this.sideX(z, y) + o), y, z]); } if (last) s > 0 ? B.strip(L, last, c) : B.strip(last, L, c); if (lip && (j === 0 || j === m)) B.strip(L, L.map(([x, q, z]) => [x - s * (o + .01), q, z]), c); last = L; } }
  /** Leuchte, Stossfaenger, Leiste: ueber Eck an Front (end -1) oder Heck (end 1). */
  wrap(B, end, x0, back, y0, y1, c, o = .008) { const z = end < 0 ? this.zf : this.zr, w = this.row(z)[3]; for (const s of [-1, 1]) { this.decal(B, s, end < 0 ? z : z - back, end < 0 ? z + back : z, y0, y1, c, o, 1); const f = z + end * o, X = this.sideX(z, (y0 + y1) / 2) + o; B.quad([s * x0, y0, f], [s * X, y0, f], [s * X, y1, f], [s * x0, y1, f], c); B.quad([s * x0, y1, f], [s * X, y1, f], [s * (X - o), y1, z], [s * x0, y1, z], c); } return w; }
  roofY(z, x) { const C = this.S.cabin, t = (z - C.t0) / (C.t1 - C.t0), b = .55 + .45 * sin(PI * min(1, max(0, t))); return lerp(C.y0, C.y1, t) + .012 * sin(PI * min(1, max(0, t))) + .062 * b * (1 - (x / C.w) ** 2); }
  cabin(paint, { glass = this.G, g0 = col('#0f181e'), g1 = col('#3a5262'), trim = col('#15171a') } = {}) {
    const { P, D } = this, C = this.S.cabin, N = 6;
    const rows = []; for (let i = 0; i <= 8; i++) { const z = lerp(C.t0 - .03, C.t1 + .03, i / 8), L = []; for (const f of [-1, -.94, -.62, -.3, 0, .3, .62, .94, 1]) L.push([f * C.w, abs(f) === 1 ? this.roofY(z, C.w) - .035 : this.roofY(z, f * C.w), z]); rows.push(L); } for (let i = 0; i < 8; i++) P.strip(rows[i], rows[i + 1], paint);
    const pt = (s, f, t, o = 0) => { const zb = lerp(C.z0, C.z1, f), zt = lerp(C.t0, C.t1, f), xb = this.row(zb)[3] * .925 - .012, yb = this.row(zb)[2] - .012, bow = .03 * sin(PI * t), z = lerp(zb, zt, t); return [s * (lerp(xb, C.w, t) + bow - o), lerp(yb, this.roofY(zt, C.w) - .02, t), z]; }, T = [0, .25, .5, .75, 1];
    const face = (B, s, b0, b1, t0, t1, c, o = 0, c2 = c, lo = 0, hi = 1) => { for (let i = 0; i < 4; i++) { const a = lerp(lo, hi, T[i]), b = lerp(lo, hi, T[i + 1]), A = [pt(s, lerp(b0, t0, a), a, o), pt(s, lerp(b1, t1, a), a, o)], E = [pt(s, lerp(b0, t0, b), b, o), pt(s, lerp(b1, t1, b), b, o)], k = c.clone().lerp(c2, a), q = c.clone().lerp(c2, b); s > 0 ? B.strip(E, A, q, k) : B.strip(A, E, k, q); } };
    for (const s of [-1, 1]) { face(glass, s, .015, .985, .015, .985, g0, .014, g1); for (const [b0, b1, t0, t1, dark] of C.pillars) face(dark ? D : P, s, b0, b1, t0, t1, dark ? trim : paint); face(P, s, 0, 1, 0, 1, paint, -.002, paint, .92, 1); face(D, s, 0, 1, 0, 1, trim, -.004, trim, 0, .06); }
    // Front- und Heckscheibe, leicht gewoelbt
    for (const [zb, zt, e] of [[C.z0, C.t0, -1], [C.z1, C.t1, 1]]) { const xb = this.row(zb)[3] * .925 - .012, L = (t, x0, x1, o) => { const A = []; for (let i = 0; i <= N; i++) { const f = lerp(x0, x1, i / N), z0 = zb + e * .05 * (1 - f * f), z1 = zt + e * .03 * (1 - f * f); A.push([f * lerp(xb, C.w, t), lerp(this.topY(zb, f * xb) - .012, this.roofY(zt, f * C.w) - .008, t), lerp(z0, z1, t) - e * o]); } return A; };
      const put = (B, t0, t1, x0, x1, c, o, c2 = c) => e < 0 ? B.strip(L(t1, x0, x1, o), L(t0, x0, x1, o), c2, c) : B.strip(L(t0, x0, x1, o), L(t1, x0, x1, o), c, c2); put(glass, 0, 1, -.95, .95, g0, .012, g1); for (const s of [-1, 1]) put(P, 0, 1, s < 0 ? -1 : C.post ?? .9, s < 0 ? -(C.post ?? .9) : 1, paint, 0); put(P, .93, 1, -1, 1, paint, 0); put(D, 0, .05, -1, 1, trim, -.002); this[e < 0 ? 'front' : 'back'] = L; } return this;
  }
}

/** Rad mit rundem Reifen, tiefem Bett, Speichen und Bremsscheibe. Beide Seiten gleich, damit es links und rechts passt. */
export function wheel(R, width, { rim = col('#b9bfc3'), spokes = 5, tyre = col('#191a1c'), inner = col('#2a2d30'), steel = false, thin = .2, seg = 18, r = .66 } = {}) {
  const W = new Shell(), h = width / 2, q = R * r, turn = (pts, c, n = seg) => W.add(new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), n).rotateZ(PI / 2), c);
  turn([[q, h * .86], [R * .84, h], [R * .95, h * .86], [R, h * .55], [R, -h * .55], [R * .95, -h * .86], [R * .84, -h], [q, -h * .86]], tyre);
  for (const s of [-1, 1]) {
    turn([[q, s * h * .88], [q * .94, s * h * .8], [q * .88, s * h * .35]], rim); turn([[q * .9, s * h * .35], [.001, s * h * .35]], inner, 12); turn([[q * .62, s * h * .42], [q * .2, s * h * .42]], col('#7b8185'), 12);
    if (steel) { turn([[q * .92, s * h * .5], [q * .55, s * h * .62], [q * .3, s * h * .5], [.001, s * h * .55]], rim, 14); for (let i = 0; i < 8; i++) W.box(s * h * .6, sin(i * PI / 4) * q * .72 - .013, cos(i * PI / 4) * q * .72, .012, .026, .026, col('#0c0d0e')); }
    else { for (let i = 0; i < spokes; i++) W.add(new THREE.BoxGeometry(h * .22, q * .84, q * thin), rim, new M4().makeRotationX(i * 2 * PI / spokes).multiply(move(s * h * .66, q * .5, 0))); turn([[q * .24, s * h * .5], [q * .2, s * h * .84], [.001, s * h * .86]], rim, 10); }
  } return W;
}
