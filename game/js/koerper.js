// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Koerperformen fuer Frau und Mann: glatte Netze in Ruhehaltung, jede Ecke haengt an bis zu zwei Knochen. Vorne ist -z, Fuesse bei y = 0, Groesse 1,80 m.
import * as THREE from 'three';
const { sin, cos, PI, min, max, abs, sign, exp, hypot, asin } = Math, clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ease = (t) => (t = clamp(t), t * t * (3 - 2 * t)), bell = (d, s) => exp(-d * d / (2 * s * s));
/** Knochen: Becken, Brust, Hals, Kopf, dann je Seite (links, rechts) acht weitere. */
export const HIP = 0, CHEST = 1, NECK = 2, HEAD = 3, SIDE = (s) => (s > 0 ? 12 : 4), ARM = 0, FORE = 1, HAND = 2, FING = 3, THIGH = 4, SHIN = 5, FOOT = 6, TOE = 7, BONES = 20;
/** Farbfelder: fest, Haut, Oberteil, Untershirt, Aermel, Hose, Wade, Schuh, Haar, Rock, Gesicht. */
export const OWN = 0, SKIN = 1, TOP = 2, INNER = 3, SLEEVE = 4, LEG = 5, CALF = 6, SHOE = 7, HAIR = 8, SKIRT = 9, FACE = 10, SLOTS = 11;
export const D = { hip: .95, leg: .92, knee: .5, ankle: .085, chest: 1.08, neck: 1.49, head: 1.575, shoulder: 1.425, elbow: 1.135, wrist: .885, knuckle: .785, ball: -.12, side: .09 };
export const armX = (f) => (f ? .176 : .203);
export function rest(f) { const L = [[0, D.hip, 0], [0, D.chest, 0], [0, D.neck, .008], [0, D.head, .008]]; for (const s of [-1, 1]) { const x = armX(f) * s; L.push([x, D.shoulder, 0], [x, D.elbow, 0], [x, D.wrist, 0], [x, D.knuckle, 0], [s * D.side, D.leg, 0], [s * D.side, D.knee, 0], [s * D.side, D.ankle, 0], [s * D.side, .02, D.ball]); } return L; }

const WHITE = [1, 1, 1], tint = (h) => new THREE.Color(h).toArray();
class Shape {
  constructor() { this.v = []; this.f = []; }
  vert(p, w) { this.v.push([...p, ...w]); return this.v.length - 1; }
  face(a, b, c, s, k = WHITE) { this.f.push([a, b, c, s, k]); }
  /** Haut ueber Ringe aus Punkten; slot(i, j) liefert [Farbfeld, Farbe]. */
  skin(R, weight, slot, lid = true) {
    const n = R[0].length, I = R.map((r) => r.map((p) => this.vert(p, weight(p)))); for (let j = 0; j + 1 < R.length; j++) for (let i = 0; i < n; i++) { const a = (i + 1) % n, [s, k] = slot(i, j); this.face(I[j][i], I[j][a], I[j + 1][a], s, k); this.face(I[j][i], I[j + 1][a], I[j + 1][i], s, k); }
    if (lid) for (const j of [0, R.length - 1]) { const m = R[j].reduce((q, p) => q.map((v, k) => v + p[k] / n), [0, 0, 0]), c = this.vert(m, weight(m)), [s, k] = slot(0, min(j, R.length - 2)); for (let i = 0; i < n; i++) { const a = (i + 1) % n; j ? this.face(I[j][i], I[j][a], c, s, k) : this.face(I[j][a], I[j][i], c, s, k); } }
  }
  geometry() {
    const N = this.v.map(() => [0, 0, 0]); for (const [a, b, c] of this.f) { const A = this.v[a], B = this.v[b], C = this.v[c], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[i][k] += n[k]; }
    const P = [], M = [], W = [], S = [], K = [], X = [], seen = new Map(); for (const [a, b, c, s, k] of this.f) for (const i of [a, b, c]) { const key = `${i}/${s}/${k}`; let q = seen.get(key); if (q === undefined) { seen.set(key, q = S.length); const v = this.v[i], l = hypot(...N[i]) || 1; P.push(v[0], v[1], v[2]); M.push(N[i][0] / l, N[i][1] / l, N[i][2] / l); W.push(v[3], v[4], v[5]); S.push(s); K.push(...k); } X.push(q); }
    const g = new THREE.InstancedBufferGeometry(); for (const [n, A, z] of [['position', P, 3], ['normal', M, 3], ['bones', W, 3], ['slot', S, 1], ['color', K, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(A, z)); g.setIndex(X); return g;
  }
}
/** Tabelle glatt auf m Zeilen verfeinern. */
function fine(T, m) { const o = []; for (let i = 0; i < m; i++) { const t = i / (m - 1) * (T.length - 1), j = min(T.length - 2, Math.floor(t)), u = t - j, a = T[max(0, j - 1)], b = T[j], c = T[j + 1], d = T[min(T.length - 1, j + 2)]; o.push(b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3))); } return o; }
/** Ring um die Hochachse: y, halbe Breite, vorne, hinten, Mitte x, Mitte z. Winkel 0 = vorne, PI/2 = rechts. */
const ring = ([y, w, f, b, x = 0, z = 0], n, e = .92, bump) => [...Array(n)].map((_, i) => { const a = (i + .5) / n * 2 * PI, s = sin(a), c = cos(a), q = (v) => sign(v) * abs(v) ** e, p = [x + q(s) * w, y, z - q(c) * (c > 0 ? f : b)]; if (bump) bump(p, a); return p; });
const at = (b) => () => [b, b, 0], mix = (a, b, y0, y1) => (p) => [a, b, ease((p[1] - y0) / (y1 - y0))];

// --- Kopf -------------------------------------------------------------------------------------------------------------------------------------------
const SKULL = [[1.560, .022, .046, .03], [1.568, .042, .072, .044], [1.584, .0575, .0835, .058], [1.606, .069, .0885, .076], [1.63, .0755, .0905, .09], [1.655, .079, .0915, .099], [1.68, .0805, .093, .104], [1.708, .0805, .094, .105], [1.735, .0775, .0905, .1], [1.76, .069, .0795, .088], [1.78, .0545, .0625, .07], [1.794, .034, .039, .045], [1.8, .008, .009, .012]];
const bulk = (y) => { let j = 0; while (j < SKULL.length - 2 && y > SKULL[j + 1][0]) j++; const a = SKULL[j], b = SKULL[j + 1], t = clamp((y - a[0]) / (b[0] - a[0])); return a.map((v, k) => v + (b[k] - v) * t); };
function face(a, y, f, detail = true) {
  let [, w, F, B] = bulk(y); if (f) { w *= .965 - .045 * bell(y - 1.585, .025); F *= .985; } const s = sin(a), c = cos(a), q = (v, e) => sign(v) * abs(v) ** e, x = q(s, .94) * w; let z = -q(c, .9) * (c > 0 ? F : B);
  if (detail && c > 0) { const X = abs(x), k = f ? .82 : 1; let d = 0;
    d += .0155 * k * bell(x, .0095) * (y > 1.642 ? bell(y - 1.642, .013) + .22 * clamp(1 - (y - 1.642) / .045) : bell(y - 1.642, .0075)); d += .004 * k * bell(X - .0105, .0055) * bell(y - 1.639, .006);  // Stupsnase
    d -= .0045 * bell(X - .033, .017) * bell(y - 1.672, .015); d += .0055 * bell(X - .043, .017) * bell(y - 1.637, .015);  // weiche Augenhoehlen, runde Backen
    d += .0025 * bell(X, .017) * (bell(y - 1.613, .005) + bell(y - 1.6, .005)); d += (f ? .003 : .0045) * bell(y - 1.578, .010) * bell(X, .02); z -= d; }
  return [x, y, z + .004];
}
const front = (x, y, f, d) => { const w = bulk(y)[1] * (f ? .955 : 1), s = clamp(x / w, -.98, .98), p = face(asin(sign(s) * abs(s) ** (1 / .94)), y, f); return [x, y, p[2] - d]; };
function patch(S, X, Y, nx, ny, f, d, slot, k) { const I = []; for (let j = 0; j <= ny; j++) { I.push([]); for (let i = 0; i <= nx; i++) { const u = i / nx, x = X[0] + (X[1] - X[0]) * u, [lo, hi] = Y(u); I[j].push(S.vert(front(x, lo + (hi - lo) * j / ny, f, d), [HEAD, HEAD, 0])); } } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { S.face(I[j][i], I[j][i + 1], I[j + 1][i + 1], slot, k); S.face(I[j][i], I[j + 1][i + 1], I[j + 1][i], slot, k); } }
function ball(S, [x, y, z], [a, b, c], n, m, slot, k, bone = HEAD, from = 0, to = PI, tilt = 0) { const R = []; for (let j = 0; j <= m; j++) { const t = from + (to - from) * j / m; R.push([...Array(n)].map((_, i) => { const u = i / n * 2 * PI, X = sin(t) * cos(u) * a, Y = cos(t) * b, Z = sin(t) * sin(u) * c; return [x + X, y + Y * cos(tilt) - Z * sin(tilt), z + Y * sin(tilt) + Z * cos(tilt)]; })); } S.skin(R, at(bone), () => [slot, k], false); }
const angles = (n) => [...Array(n)].map((_, i) => { const u = (i + .5) / n * 2 - 1; return u * PI * (.52 + .48 * u * u); });  // vorne dichter
const heights = (m) => [...Array(m)].map((_, j) => { const t = j / (m - 1); return 1.56 + .24 * (t * .55 + .45 * ease(t)); });
function head(S, f, q) {
  const A = angles(q ? 44 : 14), Y = q ? heights(38) : heights(11), warm = (i, j) => { if (!q) return [FACE, WHITE]; const p = face(A[i], Y[j], f, false), b = Math.round(20 * bell(abs(p[0]) - .047, .016) * bell(p[1] - 1.634, .014) * (abs(A[i]) < 1.5 ? 1 : 0)) / 20; return [FACE, [1, 1 - .15 * b, 1 - .12 * b]]; };
  S.skin(Y.map((y) => A.map((a) => face(a, y, f, q))), (p) => [NECK, HEAD, ease((p[1] - 1.54) / .03)], warm);
  const iris = tint(f ? '#5d8a6a' : '#7a5230'), dark = tint('#17100d'), glint = [1, 1, 1], lip = f ? [.86, .45, .46] : [.88, .62, .58];
  for (const s of [-1, 1]) {
    ball(S, [s * .0815 * (f ? .965 : 1), 1.66, .008], [.0065, .024, .016], q ? 10 : 6, q ? 7 : 4, FACE, [1, .93, .92], HEAD, 0, PI, -.12);
    if (!q) { patch(S, [s * .033 - .0095, s * .033 + .0095], () => [1.661, 1.683], 1, 1, f, .001, OWN, dark); patch(S, [s * .033 - .015, s * .033 + .015], () => [1.7, 1.705], 1, 1, f, .001, HAIR); patch(S, [s * .004, s * .022], (u) => [1.603 + .004 * u * u, 1.606 + .004 * u * u], 1, 1, f, .001, FACE, [.6, .35, .33]); continue; }
    const e = front(s * .033, 1.672, f, 0), c = [e[0], e[1], e[2] + .0085], rad = [.0162, .0168, .0142]; ball(S, c, rad, 18, 12, OWN, [.97, .965, .95]);
    const disc = (r, k, d, ox = 0, oy = 0) => { const zz = (x, y) => c[2] - rad[2] * Math.sqrt(max(.05, 1 - (x / rad[0]) ** 2 - (y / rad[1]) ** 2)) - d, X = -s * .0018 + ox, m = S.vert([c[0] + X, c[1] + oy, zz(X, oy)], [HEAD, HEAD, 0]), I = [...Array(16)].map((_, i) => { const x = X + cos(i / 8 * PI) * r, y = oy + sin(i / 8 * PI) * r; return S.vert([c[0] + x, c[1] + y, zz(x, y)], [HEAD, HEAD, 0]); }); I.forEach((a, i) => S.face(m, a, I[(i + 1) % 16], OWN, k)); };
    disc(.0112, dark, .0003); disc(.0102, iris, .0005); disc(.0062, dark, .0008); disc(.0024, glint, .0012, .0036, .0042); disc(.0012, glint, .0012, -.0034, -.0036);
    ball(S, c, [.0176, .0183, .0157], 18, 5, FACE, [.96, .9, .88], HEAD, 0, PI * .405, .42); ball(S, c, [.0172, .018, .0153], 18, 4, FACE, [1, .93, .91], HEAD, PI * .70, PI, 0);  // Lider
    ball(S, c, [.0181, .0188, .0162], 18, 1, OWN, dark, HEAD, PI * (f ? .37 : .385), PI * .415, .42);  // Wimpern
    patch(S, s > 0 ? [.017, .051] : [-.017, -.051], (u) => { const m = 1.7055 + .0065 * sin(u * PI * .8 + .25), h = (f ? .0018 : .0029) * (1 - u * .55); return [m - h, m + h]; }, 10, 2, f, .0018, HAIR);
  }
  if (q) { const L = f ? .023 : .026, c = (u) => 1.6035 + .0075 * (2 * u - 1) ** 2, v = (u) => max(0, 1 - (2 * u - 1) ** 2);  // Laecheln: Mundwinkel oben
    patch(S, [-L * .86, L * .86], (u) => [c(u) - (f ? .0072 : .005) * v(u) ** .8, c(u)], 16, 2, f, .0011, FACE, lip); if (f) patch(S, [-L * .86, L * .86], (u) => [c(u), c(u) + .0042 * v(u) ** .8], 16, 2, f, .0011, FACE, lip); patch(S, [-L, L], (u) => [c(u) - .0011 * (.35 + v(u)), c(u) + .0009 * (.35 + v(u))], 18, 1, f, .0021, FACE, [.5, .24, .22]); }
}
/** Schale um den Kopf: thick(a, y) in Metern, negativ = unter der Haut. */
function shell(S, f, q, thick, slot, k) { const A = angles(q ? 40 : 14), Y = q ? heights(30) : heights(11); S.skin(Y.map((y) => A.map((a) => { const p = face(a, y, f, false), t = thick(a, y), v = [p[0], p[1] - 1.69, p[2]], l = hypot(...v); return p.map((c, i) => c + v[i] / l * t); })), (p) => [NECK, HEAD, ease((p[1] - 1.5) / .05)], () => [slot, k], false); }
const LINE = (P) => (a) => { a = abs(a); let j = 0; while (j < P.length - 2 && a > P[j + 1][0]) j++; const [x0, y0] = P[j], [x1, y1] = P[j + 1]; return y0 + (y1 - y0) * ease((a - x0) / (x1 - x0)); };
const hairline = { m: LINE([[0, 1.752], [.55, 1.754], [.95, 1.728], [1.2, 1.684], [1.36, 1.664], [1.5, 1.694], [1.85, 1.694], [2.05, 1.636], [PI, 1.592]]), f: LINE([[0, 1.756], [.5, 1.75], [.95, 1.716], [1.25, 1.668], [1.5, 1.66], [2, 1.61], [PI, 1.59]]) };
function hair(f, q) {
  const O = {}, N = (n) => (O[n] = new Shape()), base = (S, top, side, wave = 0) => { const L = hairline[f ? 'f' : 'm']; shell(S, f, q, (a, y) => { const e = clamp((y - L(a)) / .014, -.5, 1), h = side + (top - side) * ease((y - 1.70) / .07); return e <= 0 ? e * .008 : e ** .6 * (h + wave * sin(a * 9 + y * 60) + wave * .7 * sin(a * 17 - y * 45)); }, HAIR); }, w = (p) => (p[1] > 1.52 ? [NECK, HEAD, ease((p[1] - 1.52) / .08)] : [CHEST, NECK, ease((p[1] - 1.36) / .16)]);
  const hang = (S, T, m) => S.skin(fine(T, q ? m : T.length).map((r, j) => ring(r, q ? 28 : 10, .95, (p, a) => { if (q) { const k = 1 + .03 * sin(a * 11 + j * .25); p[0] *= k; p[2] *= k; } })), w, () => [HAIR], true);
  if (f) {
    const L = N('hairLong'); base(L, .022, .017, .0016); hang(L, [[1.375, .052, -.098, .124], [1.42, .078, -.075, .13], [1.48, .092, -.025, .122], [1.54, .098, .012, .114], [1.61, .097, .028, .116], [1.68, .093, .03, .116], [1.73, .084, .02, .108]], 18);
    const B = N('hairBob'); base(B, .022, .018, .0014); hang(B, [[1.548, .086, .012, .082], [1.562, .098, .024, .098], [1.61, .102, .03, .114], [1.67, .097, .03, .118], [1.73, .084, .02, .108]], 14);
    const T = N('hairTail'); base(T, .012, .009, .0008); const R = fine([[1.735, .014, .10], [1.735, .022, .125], [1.70, .031, .15], [1.63, .031, .162], [1.55, .024, .16], [1.48, .007, .15]], q ? 14 : 6); T.skin(R.map(([y, r, z]) => [...Array(q ? 12 : 6)].map((_, i, A) => { const a = i / A.length * 2 * PI; return [sin(a) * r, y + cos(a) * r * .35, z - cos(a) * r * .8]; })), w, () => [HAIR]); if (q) ball(T, [0, 1.735, .108], [.019, .019, .009], 10, 6, OWN, tint('#b8433a'));
  } else {
    base(N('hairShort'), .026, .0095, .0012); base(N('hairBuzz'), .0055, .004);
    const K = N('hairCap'); base(K, .009, .007); shell(K, f, q, (a, y) => { const e = (y - 1.728) / .006; return e < 0 ? max(-.012, e * .01) : .0145 + .008 * ease((y - 1.75) / .04); }, TOP); const I = []; for (const [r, d] of [[0, 0], [1, 0], [1, .004], [0, .004]]) I.push([...Array(13)].map((_, i) => { const a = -1.1 + i / 12 * 2.2; return K.vert([sin(a) * .083, 1.733 + d - r * .016 * cos(a), -.014 - cos(a) * (.082 + r * .07)], [HEAD, HEAD, 0]); })); for (let j = 0; j < 4; j++) for (let i = 0; i < 12; i++) { const a = I[j], b = I[(j + 1) % 4]; K.face(a[i], a[i + 1], b[i + 1], TOP); K.face(a[i], b[i + 1], b[i], TOP); }
    const Q = N('beard'), up = LINE([[0, 1.6235], [.3, 1.6225], [.55, 1.61], [1.1, 1.642], [1.3, 1.68], [PI, 1.68]]); shell(Q, f, q, (a, y) => { const x = face(a, y, f, false)[0], hole = hypot(x / .027, (y - 1.606) / .0095) - 1, e = min((up(a) - y) / .008, (1.36 - abs(a)) / .08, hole * 3); return e <= 0 ? max(-1, e) * .006 : .0035 + min(1, e) * .0045; }, HAIR);
  } return O;
}

// --- Rumpf, Arme, Beine ---------------------------------------------------------------------------------------------------------------------------------
const TORSO = {
  m: [[.868, .168, .112, .124], [.872, .18, .127, .136], [.93, .176, .121, .132], [1.01, .163, .112, .104], [1.09, .16, .112, .094], [1.18, .17, .117, .1], [1.27, .183, .124, .112], [1.345, .191, .121, .118], [1.4, .192, .105, .114], [1.44, .172, .084, .102], [1.468, .128, .066, .084], [1.489, .083, .055, .066], [1.5, .067, .05, .058]],
  f: [[.885, .17, .106, .122], [.889, .181, .12, .134], [.945, .176, .110, .128], [1.01, .152, .096, .1], [1.08, .131, .089, .084], [1.16, .134, .093, .087], [1.24, .147, .1, .095], [1.32, .157, .101, .101], [1.385, .163, .09, .099], [1.43, .15, .073, .09], [1.46, .112, .058, .076], [1.482, .073, .05, .06], [1.492, .06, .046, .053]],
};
function body(f, q) {
  const S = new Shape(), n = q ? 26 : 12, k = f ? .82 : 1, X = armX(f), grey = tint('#d9d6cd'), sole = tint('#d6d2c8');
  // Oberteil
  const T = fine(TORSO[f ? 'f' : 'm'], q ? 30 : 12), chest = (p, a) => { if (cos(a) > 0) { if (f) p[2] -= .026 * bell(abs(p[0]) - .064, .034) * bell(p[1] - 1.292, .042); else p[2] -= .006 * bell(abs(p[0]) - .075, .04) * bell(p[1] - 1.34, .05); } else { p[2] -= .008 * bell(p[0], .02) * bell(p[1] - 1.2, .16); p[2] += .006 * bell(abs(p[0]) - .08, .035) * bell(p[1] - 1.36, .05); } if (q) { const h = bell(p[1] - 1.03, .06), m = 1 + .012 * h * sin(p[1] * 95 + a * 3); p[0] *= m; p[2] *= m; } };
  S.skin(T.map((r) => ring(r, n, .9, chest)), mix(HIP, CHEST, .96, 1.16), (i, j) => { const a = min(i + 1, n - i - 1) / n * 2 * PI, y = T[j][0]; return [f ? (y > 1.415 && a < .32 ? SKIN : TOP) : a < .2 ? INNER : TOP]; });
  // Hals
  const H = f ? [[1.44, .062, .05, .05, 0, .012], [1.475, .05, .046, .05, 0, .01], [1.52, .046, .045, .05, 0, .008], [1.57, .047, .05, .055, 0, .006], [1.62, .05, .05, .06, 0, .004]] : [[1.45, .075, .058, .06, 0, .012], [1.485, .058, .052, .058, 0, .01], [1.53, .053, .05, .058, 0, .008], [1.575, .054, .053, .062, 0, .006], [1.62, .054, .05, .066, 0, .004]];
  S.skin(H.map((r) => ring(r, q ? 18 : 10, 1, (p, a) => { if (!f && q) p[2] -= .006 * bell(p[0], .01) * bell(p[1] - 1.525, .012); })), (p) => (p[1] < 1.53 ? [CHEST, NECK, ease((p[1] - 1.455) / .05)] : [NECK, HEAD, ease((p[1] - 1.545) / .05)]), () => [SKIN]);
  // Becken
  S.skin([[.8, .07, .05, .06], [.83, .125, .08, .098], [.88, .158, .094, .115], [.95, .16, .096, .114], [1.02, .14, .088, .09]].map((r) => ring(f ? [r[0], r[1] * 1.03, r[2], r[3] * 1.02] : r, q ? 22 : 10, .9)), at(HIP), () => [LEG]);
  for (const s of [-1, 1]) {
    const o = SIDE(s), x = s * X, g = f ? .93 : 1, lx = s * D.side;
    // Arm mit Schulterkappe, Ellbogen und Unterarm
    const A = fine([[1.459, .012 * k, .014 * k, .016 * k, x - s * .036], [1.452, .032 * k, .032 * k, .036 * k, x - s * .028], [1.43, .046 * k, .046 * k, .05 * k, x - s * .013], [1.395, .051 * k, .053 * k, .055 * k, x - s * .003], [1.35, .052 * k, .054 * k, .056 * k, x], [1.28, .047 * k, .051 * k, .052 * k, x], [1.2, .043 * k, .045 * k, .048 * k, x], [1.135, .042 * k, .042 * k, .047 * k, x], [1.08, .043 * k, .046 * k, .043 * k, x], [1.0, .037 * k, .04 * k, .038 * k, x], [.92, .029 * k, .032 * k, .031 * k, x], [.875, .026 * k, .031 * k, .031 * k, x]], q ? 28 : 9);
    S.skin(A.map((r) => ring(r, q ? 14 : 7, 1, q && ((p, a) => { const m = 1 + .022 * bell(p[1] - 1.135, .045) * sin(p[1] * 260); p[0] = r[4] + (p[0] - r[4]) * m; }))), (p) => (p[1] > 1.3 ? [CHEST, o + ARM, 1 - .7 * ease((p[1] - 1.395) / .06)] : p[1] > 1.0 ? [o + ARM, o + FORE, ease((1.175 - p[1]) / .08)] : [o + FORE, o + HAND, .6 * ease((.91 - p[1]) / .04)]), (i, j) => [A[j][0] > 1.262 ? TOP : SLEEVE]);
    // Hand
    const hw = (p) => [o + FORE, o + HAND, ease((.9 - p[1]) / .03)]; S.skin(fine([[.905, .017 * k, .024 * k, .024 * k, x], [.88, .0175 * k, .027 * k, .026 * k, x], [.85, .0165 * k, .037 * k, .033 * k, x], [.81, .015 * k, .04 * k, .037 * k, x], [.782, .012 * k, .036 * k, .035 * k, x]], q ? 9 : 4).map((r) => ring(r, q ? 14 : 7, .95)), hw, () => [SKIN]);
    const finger = (z, y, l, r, dz, b, m = q ? 6 : 3) => { const R = []; for (let j = 0; j <= m; j++) { const t = j / m, e = j === m ? .35 : 1 - .18 * t, c = q ? 7 : 4; R.push([...Array(c)].map((_, i) => { const a = i / c * 2 * PI; return [x - s * .012 * t * t * k + sin(a) * r * e, y - l * t, z + dz * t + cos(a) * r * e]; })); } S.skin(R, b === FING ? (p) => [o + HAND, o + FING, ease((D.knuckle + .008 - p[1]) / .016)] : at(o + b), () => [SKIN]); };
    if (q) for (const [z, l, r] of [[-.029, .07, .0088], [-.0095, .079, .0092], [.0105, .073, .0088], [.0285, .057, .0078]]) finger(z * k, .789, l * (f ? .95 : 1), r * k, z * .12, FING); else { S.skin([[.79, .013 * k, .036 * k, .035 * k, x], [.72, .009 * k, .026 * k, .026 * k, x - s * .01]].map((r) => ring(r, 6, .95)), at(o + FING), () => [SKIN]); }
    finger(-.03 * k, .853, .068, .0105 * k, -.026, HAND);
    // Bein
    const L = fine(f ? [[.955, .03, .035, .045], [.925, .062, .066, .085], [.875, .082, .088, .108], [.8, .084, .089, .1], [.68, .07, .076, .08], [.57, .056, .063, .062], [.5, .051, .06, .054], [.43, .049, .054, .064], [.35, .052, .05, .073], [.24, .043, .042, .057], [.14, .034, .035, .042], [.075, .035, .036, .043]] : [[.955, .03, .035, .045], [.925, .062, .068, .085], [.875, .082, .09, .107], [.8, .086, .095, .1], [.68, .077, .086, .085], [.57, .067, .075, .071], [.5, .063, .072, .063], [.43, .061, .066, .071], [.35, .061, .062, .075], [.24, .056, .058, .066], [.14, .054, .058, .062], [.062, .056, .064, .065]], q ? 32 : 12);
    S.skin(L.map((r, j) => ring([...r, lx], q ? 18 : 8, .98, q && ((p, a) => { const m = 1 + (f ? .006 : .02) * (bell(p[1] - .5, .05) + bell(p[1] - .12, .05)) * sin(p[1] * 190 + a * 2); p[0] = lx + (p[0] - lx) * m; p[2] *= m; }))), (p) => (p[1] > .7 ? [HIP, o + THIGH, ease((1.0 - p[1]) / .13)] : p[1] > .3 ? [o + THIGH, o + SHIN, ease((.545 - p[1]) / .09)] : [o + SHIN, o + FOOT, .35 * ease((.13 - p[1]) / .06)]), (i, j) => [L[j][0] > .47 ? LEG : CALF]);
    // Schuh: Oberteil und Sohle entlang der Fusslaenge
    const fw = (p) => (p[1] > .1 ? [o + SHIN, o + FOOT, .75] : [o + FOOT, o + TOE, ease((-.095 - p[2]) / .05)]), Z = fine([[.074, .012, .04], [.068, .03, .07], [.04, .038, .092], [0, .04, .108], [-.045, .041, .092], [-.09, .046, .068], [-.135, .048, .056], [-.172, .04, .046], [-.196, .02, .034], [-.2, .006, .026]], q ? 20 : 8), c = q ? 16 : 8;
    const shoe = (lo, hi, grow) => Z.map(([z, w, h]) => [...Array(c)].map((_, i) => { const a = (i + .5) / c * 2 * PI, u = cos(a); return [lx + s * .006 * ease(-z / .1) + sin(a) * (w * k ** .5 + grow), u > 0 ? lo + (min(h, hi) - lo) * u ** .75 : lo, z - grow * sign(-z)]; })); S.skin(shoe(.018, 1, 0), fw, () => [SHOE]); S.skin(shoe(0, .024, .0035), fw, () => [OWN, sole]);
  }
  head(S, f, q); return S;
}
/** Alle Teile einer Figur; q = 1 nah, 0 fern. */
export function parts(f, q) {
  const O = { body: body(f, q), ...hair(f, q) };
  if (f) { const S = O.skirt = new Shape(); S.skin(fine([[.56, .222, .175, .185], [.68, .208, .158, .17], [.8, .192, .134, .152], [.9, .178, .112, .132], [.98, .158, .1, .108], [1.02, .146, .096, .096]], q ? 16 : 6).map((r) => ring(r, q ? 36 : 12, .95, q && ((p, a) => { const m = 1 + .035 * ease((.86 - p[1]) / .25) * sin(a * 12); p[0] *= m; p[2] *= m; }))), (p) => [HIP, SIDE(p[0]) + THIGH, ease((.95 - p[1]) / .22) * (.25 + .6 * ease(abs(p[0]) / .12))], () => [SKIRT], false); }
  if (q) { const S = O.phone = new Shape(), x = armX(f), I = []; for (const y of [.71, .85]) for (const [a, z] of [[-.026, -.036], [-.017, -.036], [-.017, .036], [-.026, .036]]) I.push(S.vert([x + a, y, z], [SIDE(1) + HAND, SIDE(1) + HAND, 0])); for (const [a, b, c, d, k] of [[0, 1, 5, 4, .1], [1, 2, 6, 5, .1], [2, 3, 7, 6, .1], [3, 0, 4, 7, .55], [0, 3, 2, 1, .1], [4, 5, 6, 7, .1]]) { S.face(I[a], I[b], I[c], OWN, [k * .8, k * .95, k]); S.face(I[a], I[c], I[d], OWN, [k * .8, k * .95, k]); } }
  return Object.fromEntries(Object.entries(O).map(([n, S]) => [n, S.geometry()]));
}
