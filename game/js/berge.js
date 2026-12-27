// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Berge am Horizont: Schwarzwald im Osten, Jura im Sueden, Vogesen im Westen und bei klarer Sicht die Alpen dahinter. Stilisiert, aber in den richtigen Himmelsrichtungen.
import * as THREE from 'three';
import { col } from './geo.js';
const { sin, cos, PI, floor, max, min, abs, exp } = Math, mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const h3 = (i, j, k) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1103515245); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
function noise(x, y, z) { const i = floor(x), j = floor(y), k = floor(z), s = (t) => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), L = (a, b) => mix(h3(i, j + a, k + b), h3(i + 1, j + a, k + b), u); return mix(mix(L(0, 0), L(1, 0), v), mix(L(0, 1), L(1, 1), v), w); }
const fbm = (x, y, z, n) => { let a = .5, s = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y, z); x = x * 2.03 + 7; y = y * 2.03 + 3; z = z * 2.03 + 11; a *= .5; } return s; };
const bump = (a, at, w) => { let d = abs(a - at * PI / 180) % (2 * PI); d = min(d, 2 * PI - d) / (w * PI / 180); return exp(-d * d); };

/** Hoehe des Kamms je Himmelsrichtung (0 = Norden, 90 = Osten). */
const RANGES = [
  { r0: 5400, r1: 5800, rows: 18, top: (a) => 30 + 560 * bump(a, 165, 40) + 270 * bump(a, 215, 24), rough: .8, sharp: .92, haze: .34, foot: 110, low: '#7f93a6', high: '#f7f9fb', alps: true },
  { r0: 4850, r1: 5400, rows: 14, top: (a) => 170 + 250 * bump(a, 28, 28) + 170 * bump(a, 75, 36) + 90 * bump(a, 125, 28) + 90 * bump(a, 190, 40) + 150 * bump(a, 290, 38), rough: .55, sharp: .4, haze: .34, foot: 60, low: '#4f8068', high: '#386355' },
  { r0: 4200, r1: 4850, rows: 16, top: (a) => 105 + 170 * bump(a, 48, 40) + 190 * bump(a, 100, 36) + 130 * bump(a, 160, 34) + 110 * bump(a, 218, 34) + 70 * bump(a, 290, 40), rough: .62, sharp: .25, haze: .13, foot: 30, low: '#6f9f4a', high: '#447a38' },
];
export function hills() {
  const N = 760, P = [], C = [], I = [], haze = col('#b4cfdf'), c = new THREE.Color(), t0 = new THREE.Color(), meadow = col('#93b45a'), rock = col('#8d97a3'), sun = new THREE.Vector3(-.55, .62, .42).normalize();
  RANGES.forEach((R, q) => {
    const lo = col(R.low), hi = col(R.high), M = R.rows, base = P.length / 3, H = new Float32Array((N + 1) * (M + 1)), rad = (j) => mix(R.r0, R.r1, j / M);
    for (let i = 0; i <= N; i++) { const a = (i % N) / N * 2 * PI, sx = sin(a), cz = cos(a), top = R.top(a); for (let j = 0; j <= M; j++) { const t = j / M, d = (R.alps ? 6.5 : 9) + t * 1.6, big = fbm(sx * d + q * 31, t * 1.3 + 5, cz * d + q * 17, 5), rid = 1 - abs(2 * fbm(sx * d * 2.1 + q * 9, t * 2 + 1, cz * d * 2.1, R.alps ? 5 : 4) - 1) * (R.alps ? 1.25 : 1.6), v = mix(big * 1.25, rid * rid, R.sharp), rise = step(0, .92, t); H[i * (M + 1) + j] = -40 + (40 + top * (1 - R.rough * .5 + R.rough * v)) * rise + (j === M ? (h3(i, q, 7) - .4) * (R.alps ? 4 : 7) : 0); } }
    for (let i = 0; i <= N; i++) { const a = i / N * 2 * PI, sx = sin(a), cz = cos(a); for (let j = 0; j <= M; j++) {
      const k = i * (M + 1) + j, y = H[k], r = rad(j); P.push(sx * r, y, -cz * r);
      const w = 2 * PI * r / N * 2, da = (H[((i + 1) % N) * (M + 1) + j] - H[((i - 1 + N) % N) * (M + 1) + j]) / w, dr = (H[i * (M + 1) + min(M, j + 1)] - H[i * (M + 1) + max(0, j - 1)]) / ((R.r1 - R.r0) / M * 2), nx = -(da * cz + dr * sx), nz = -(da * sx - dr * cz), l = Math.hypot(nx, 1, nz), lit = max(0, (nx * sun.x + sun.y + nz * sun.z) / l), t = max(0, y) / max(60, R.top(a));
      const f = fbm(sx * 60 + q, j * .7, cz * 60, 3); c.copy(lo).lerp(hi, step(.2, .9, t)); if (R.alps) c.copy(rock).lerp(hi, step(.24, .46, t + (f - .45) * .5)); else c.lerp(meadow, (q === 2 ? .85 : .4) * step(.47, .6, f) * (1 - step(.55, .95, t))).multiplyScalar(.86 + .3 * h3(i, j, q));
      c.multiplyScalar(R.alps ? .16 + 1.12 * lit : .5 + .78 * lit); t0.copy(haze); c.lerp(t0, min(1, R.haze + (1 - step(10, R.foot * 3, y)) * .45)); C.push(c.r, c.g, c.b); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = base + i * (M + 1) + j, b = a + M + 1; I.push(a, b, b + 1, a, b + 1, a + 1); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); const mist = { value: new THREE.Color('#eef3f6') }, mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });  // der Fuss steckt im selben Nebelmeer wie der Kartenrand (border.js)
  mat.onBeforeCompile = (s) => { s.uniforms.uMist = mist; s.vertexShader = 'varying vec3 vAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=position;'); s.fragmentShader = 'varying vec3 vAt;uniform vec3 uMist;\n' + s.fragmentShader.replace('#include <fog_fragment>', 'float a=atan(vAt.x,vAt.z),w=sin(a*23.)*9.+sin(a*61.+1.)*6.+sin(a*139.)*3.;gl_FragColor.rgb=mix(uMist,gl_FragColor.rgb,smoothstep(16.,118.,vAt.y+w));'); };
  const m = new THREE.Mesh(g, mat); m.mist = mist.value; m.frustumCulled = false; return m;
}
