// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Rebzeilen: jedes Stueck ist eine Kopie desselben Netzes, in der Naehe mit Pfaehlen, Draehten und Laub, in der Ferne als schlichtes Laubband.
import * as THREE from 'three';
import { Build, col } from './geo.js';
const CELL = 90, { sin, cos, floor, abs, PI } = Math, r = (i) => { const s = sin(i * 91.7) * 43758.5; return s - floor(s); };

/** Laubwand ueber x 0..1 mit unruhiger Oberflaeche. */
function foliage(b, nx, ny, thick, lo, hi, pal) {
  const P = (i, j, s) => { const e = i === 0 || i === nx, t = j / ny, w = thick * sin(PI * (.16 + t * .72)) * (.72 + .56 * r(i * 7 + j * 13 + s * 5)); return [i / nx, lo + (hi - lo) * t + (e ? 0 : (r(i * 3 + j * 11 + s) - .5) * .2) + (j === ny ? .16 * r(i * 5 + 1) : 0), s * w]; };
  for (const s of [-1, 1]) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = [P(i, j, s), P(i + 1, j, s), P(i + 1, j + 1, s), P(i, j + 1, s)], c = pal[floor(r(i * 17 + j * 31 + s * 3) * pal.length)]; s > 0 ? b.quad(...q, c) : b.quad(q[1], q[0], q[3], q[2], c); }
  for (let i = 0; i < nx; i++) { b.quad(P(i, ny, 1), P(i + 1, ny, 1), P(i + 1, ny, -1), P(i, ny, -1), pal[i % pal.length]); b.quad(P(i, 0, -1), P(i + 1, 0, -1), P(i + 1, 0, 1), P(i, 0, 1), pal[0]); }
}
let shapes = null;
function models() {
  if (shapes) return shapes; const wood = col('#8a7458'), stem = col('#5a4531'), wire = col('#8f979b'), leaf = ['#5f9a34', '#6fab3c', '#4f8a30', '#83b645', '#5b9238'].map(col), dark = ['#5c9335', '#67a03a'].map(col);
  const a = new Build(), k = 1 / 6; a.box(.004, -.3, 0, .07 * k, 2.35, .07, wood); for (const y of [.72, 1.2, 1.68]) a.box(.5, y, 0, 1, .018, .018, wire);
  for (let i = 0; i < 5; i++) { const x = .1 + i * .2; a.hexa([[x - .035 * k, -.1, .035], [x + .035 * k, -.1, .035], [x + .035 * k, -.1, -.035], [x - .035 * k, -.1, -.035], [x + .02 * k, .82, .03 + .05 * sin(i * 3)], [x + .08 * k, .82, .03 + .05 * sin(i * 3)], [x + .08 * k, .82, -.03], [x + .02 * k, .82, -.03]], stem); }
  foliage(a, 9, 3, .34, .66, 1.86, leaf);
  for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, x = .08 + i * .115, c = col(i % 3 ? '#4b2a5e' : '#b9b94a'); a.hexa([[x - .05 * k, .62, s * .2 + .04], [x + .05 * k, .62, s * .2 + .04], [x + .05 * k, .62, s * .2 - .04], [x - .05 * k, .62, s * .2 - .04], [x - .09 * k, .84, s * .2 + .08], [x + .09 * k, .84, s * .2 + .08], [x + .09 * k, .84, s * .2 - .08], [x - .09 * k, .84, s * .2 - .08]], c); }
  const m = new Build(); m.box(.004, -.3, 0, .07 * k, 2.35, .07, wood); foliage(m, 3, 1, .36, .5, 1.85, leaf);
  const f = new Build(), W = .26; f.quad([0, .35, W], [1, .35, W], [1, 1.85, .1], [0, 1.85, .1], dark[0]); f.quad([1, .35, -W], [0, .35, -W], [0, 1.85, -.1], [1, 1.85, -.1], dark[0]); f.quad([0, 1.85, .1], [1, 1.85, .1], [1, 1.85, -.1], [0, 1.85, -.1], dark[1]);
  return shapes = [a, m, f].map((b) => b.geometry());
}
export function vines(V, group, mat) {
  const cells = new Map(), n = V.length / 7; if (!n) return; const [near, mid, far] = models(), tint = [col('#ffffff'), col('#f2e9a8'), col('#d3e6c4')], c = new THREE.Color(), M = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { const k = `${floor(V[i * 7] / CELL)}|${floor(V[i * 7 + 2] / CELL)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(i); }
  for (const L of cells.values()) {
    const o = L[0] * 7, X = V[o], Y = V[o + 1], Z = V[o + 2], lod = new THREE.LOD(); let sx = 0, sy = 0, sz = 0; for (const i of L) { sx += V[i * 7]; sy += V[i * 7 + 1]; sz += V[i * 7 + 2]; } const cx = sx / L.length || X, cy = sy / L.length || Y, cz = sz / L.length || Z; lod.position.set(cx, cy, cz);
    const mesh = [near, mid, far].map((g, q) => { const m = new THREE.InstancedMesh(g, mat, L.length); m.castShadow = q < 2; m.receiveShadow = true; return m; }), A = new Float32Array(L.length * 16), K = new Float32Array(L.length * 3);
    L.forEach((i, j) => { const [ax, ay, az, bx, by, bz, kind] = V.subarray(i * 7, i * 7 + 7), dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dz) || 1, h = .9 + .2 * r(i); M.set(dx, 0, -dz / l, ax - cx, dy, h, 0, ay - cy, dz, 0, dx / l, az - cz, 0, 0, 0, 1).toArray(A, j * 16); c.copy(tint[kind % 3]).multiplyScalar(.86 + .2 * r(i + 5)); K.set([c.r, c.g, c.b], j * 3); });
    const im = new THREE.InstancedBufferAttribute(A, 16), ic = new THREE.InstancedBufferAttribute(K, 3); for (const m of mesh) { m.instanceMatrix = im; m.instanceColor = ic; m.computeBoundingSphere(); }
    lod.addLevel(mesh[0], 0); lod.addLevel(mesh[1], 95); lod.addLevel(mesh[2], 190); lod.updateMatrixWorld(true); lod.visible = false; group.add(lod);
  }
}
