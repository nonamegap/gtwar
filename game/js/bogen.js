// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Der weisse Doppelbogen der Dreilaenderbruecke. Die Fahrbahn liegt schon als Bruecke in den Kacheln; hier kommen Boegen und Seile dazu.
import * as THREE from 'three';
import { Build, col } from './geo.js';
const { sin, cos, PI, hypot } = Math;
/** Mittellinie der Bruecke (x, Hoehe, z), Weil nach Huningue. */
const LINE = [[-315.39, 7.29, -331.13], [-332.44, 8.63, -334.48], [-349.5, 9.74, -337.83], [-383.62, 10.66, -344.53], [-418.71, 11.55, -349.69], [-454, 12.11, -356.31], [-489.28, 12.19, -362.94], [-524.17, 11.78, -369.8], [-558.66, 10.91, -376.91], [-593.14, 9.56, -384.01], [-633.38, 7.4, -392.3]];
const FROM = 36, TO = 292, RISE = 27;  // Bogenfuesse in Metern entlang der Bruecke, Scheitelhoehe

const S = [0]; for (let i = 1; i < LINE.length; i++) S.push(S[i - 1] + hypot(LINE[i][0] - LINE[i - 1][0], LINE[i][2] - LINE[i - 1][2]));
/** Punkt p und Richtung u nach s Metern auf der Bruecke. */
export const along = (s) => { let i = 0; while (i < S.length - 2 && s > S[i + 1]) i++; const t = (s - S[i]) / (S[i + 1] - S[i]), a = LINE[i], b = LINE[i + 1], l = S[i + 1] - S[i]; return { p: a.map((v, k) => v + (b[k] - v) * t), u: [(b[0] - a[0]) / l, (b[2] - a[2]) / l] }; };
export const LENGTH = S.at(-1), FEET = [FROM, TO];

export function footbridge(scene, mat) {
  const at = along;
  const B = new Build(), white = col('#f3f2ec'), rope = col('#c9cfd2'), stone = col('#b9b3a6'), up = new THREE.Vector3(0, 1, 0);
  const rod = (a, b, r, c, n = 6) => { const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), l = D.length(); B.add(new THREE.CylinderGeometry(r, r, l, n, 1, true), c, new THREE.Matrix4().compose(A.addScaledVector(D, .5), new THREE.Quaternion().setFromUnitVectors(up, D.normalize()), new THREE.Vector3(1, 1, 1))); };
  /** Punkt auf einem Bogen: side = Seite, lean = Neigung nach aussen, off = seitlicher Versatz der Doppelrohre. */
  const arch = (t, side, lean, off = 0) => { const { p, u } = at(FROM + (TO - FROM) * t), y0 = 6, h = 4 * t * (1 - t) * RISE, o = side * (3.3 + h * lean) + off; return [p[0] - u[1] * o, y0 + h, p[2] + u[0] * o]; };
  const n = 64, thick = (t) => .3 + .16 * (1 - sin(PI * t)); for (const [side, lean, R] of [[-1, 0, [-.42, .42]], [1, .28, [0]]]) for (const off of R) for (let i = 0; i < n; i++) rod(arch(i / n, side, lean, off), arch((i + 1) / n, side, lean, off), (R.length > 1 ? .92 : 1.12) * thick(i / n), white, 10);
  for (let i = 0; i <= n; i += 2) { rod(arch(i / n, -1, 0, -.42), arch(i / n, -1, 0, .42), .12, white); if (i < n) rod(arch(i / n, -1, 0, i % 4 ? -.42 : .42), arch((i + 2) / n, -1, 0, i % 4 ? .42 : -.42), .07, white, 5); }
  for (let i = 6; i < n - 5; i++) for (const [side, lean] of [[-1, 0], [1, .28]]) { const a = arch(i / n, side, lean), { p, u } = at(FROM + (TO - FROM) * i / n), o = side * 2.9; if (a[1] > p[1] + 1.5) { const e = [p[0] - u[1] * o, p[1] - .2, p[2] + u[0] * o]; rod(a, e, .035, rope, 5); const m = (t) => e.map((v, k) => v + (a[k] - v) * t); rod(m(.02), m(.08), .07, white, 6); rod(m(.94), m(1), .07, white, 6); const c = m(.45); B.box(c[0], c[1], c[2], .16, .22, .16, col('#33506b')); } }
  for (const s of [FROM, TO]) { const { p, u } = at(s), q = (a, o, y) => [p[0] + u[0] * a - u[1] * o, y, p[2] + u[1] * a + u[0] * o], d = s === FROM ? 1 : -1; B.hexa([q(-7, -5.2, -4), q(5, -5.2, -4), q(5, 5.2, -4), q(-7, 5.2, -4), q(-4, -4.6, 5.4), q(2.5, -4.6, 5.4), q(2.5, 4.6, 5.4), q(-4, 4.6, 5.4)], stone); for (const o of [-3.3, 3.3]) { B.hexa([q(-2.2, o - 1, 5.3), q(2.2, o - 1, 5.3), q(2.2, o + 1, 5.3), q(-2.2, o + 1, 5.3), q(-1.2 + d * .5, o - .7, 6.7), q(1.2 + d * .5, o - .7, 6.7), q(1.2 + d * .5, o + .7, 6.7), q(-1.2 + d * .5, o + .7, 6.7)], col('#dcd8cc')); for (const a of [-1.6, 1.6]) rod(q(a, o - .8, 5.45), q(a, o + .8, 5.45), .09, col('#6b757b')); } rod(q(-1, -3.3, 6), q(-1, 3.3, 6), .3, white, 10); }
  for (let s = 4; s < LENGTH - 4; s += 4) { const { p, u } = at(s); rod([p[0] + u[1] * 3, p[1] - .75, p[2] - u[0] * 3], [p[0] - u[1] * 3, p[1] - .75, p[2] + u[0] * 3], .1, white, 6); }  // Quertraeger unter der Platte
  const m = new THREE.Mesh(B.geometry(), mat); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); return m;
}
