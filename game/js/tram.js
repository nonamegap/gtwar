// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Tramlinie 8: gruene Gelenkwagen auf den echten Gleisen, vom Suedrand ueber Kleinhueningen zur Schleife am Bahnhof Weil und zurueck.
import * as THREE from 'three';
import { Build, col } from './geo.js';
const { hypot, atan2, sin, cos, min, max, sqrt, abs, floor, PI } = Math, PART = 6.15, PARTS = 7, FLEET = 8, HALF = [1.15, PART / 2], STEP = 4;
const C = Object.fromEntries(Object.entries({ green: '#12944a', deep: '#0c7439', light: '#e9ece8', dark: '#1d2124', grey: '#8d9496', roof: '#c9cecb', bellow: '#2c3033', glass: '#26333a', door: '#31424a', red: '#e02a20', lamp: '#fff6dc', seat: '#b9c2bd' }).map(([k, v]) => [k, col(v)]));

/** Mittelteil und Endwagen. z zeigt nach hinten, vorne ist -z; Tueren liegen rechts (Einrichtungswagen). */
function shapes(end) {
  const B = new Build(), G = new Build(), W = 1.15, z1 = PART / 2 - .16, z0 = end ? -1.75 : -z1, box = (T, x0, x1, y0, y1, a, b, c) => T.box((x0 + x1) / 2, y0, (a + b) / 2, x1 - x0, y1 - y0, b - a, c), R = [[W, .34, C.green], [W, 1.12, C.dark], [W - .02, 2.62, C.green], [W - .06, 2.95, C.green], [W - .34, 3.3, C.roof], [-(W - .34), 3.3, C.roof]];
  for (const s of [1, -1]) for (let i = 0; i < 4; i++) { const [a, y, c] = R[i], [b, t] = R[i + 1]; const q = [[s * a, y, z1], [s * a, y, z0], [s * b, t, z0], [s * b, t, z1]]; B.quad(...(s > 0 ? q : q.reverse()), i === 3 ? C.deep : c); }
  B.quad([-.81, 3.3, z1], [.81, 3.3, z1], [.81, 3.3, z0], [-.81, 3.3, z0], C.roof); box(B, -W + .04, W - .04, .14, .34, z0, z1, C.dark);
  for (const [z, f] of [[z1, 1], ...(end ? [] : [[z0, -1]])]) B.quad([-W, .34, z], [W, .34, z], [W - .06, 2.95, z], [-W + .06, 2.95, z], C.dark, f);
  // Fensterband und Tueren
  const pane = (s, a, b, y0, y1, c = C.glass) => box(G, s * W + (s > 0 ? 0 : -.02), s * W + (s > 0 ? .02 : 0), y0, y1, a, b, c), L = z1 - z0; for (const s of [1, -1]) { const n = end ? 2 : 3; for (let i = 0; i < n; i++) { const a = z0 + .12 + i * (L - .12) / n, b = a + (L - .12) / n - .12; if (s > 0 && !end && i === 1) { for (const k of [0, 1]) { const m = (a + b) / 2, p = k ? m + .03 : a, q = k ? b : m - .03; pane(1, p, q, .42, 2.55, C.door); } B.box(W + .03, .34, (a + b) / 2, .03, .07, b - a, col('#e8c13a')); } else pane(s, a, b, 1.2, 2.55); } box(B, s * W - (s > 0 ? 0 : .012), s * W + (s > 0 ? .012 : 0), .98, 1.06, z0, z1, C.light); }
  box(B, -.62, .62, 3.3, 3.62, -.9 + (end ? .6 : 0), 1.5, C.grey); box(B, -.5, .5, 3.3, 3.5, end ? .1 : -2.3, end ? .4 : -1.4, C.roof); for (const s of [-1, 1]) for (const z of end ? [1.4] : [-1.1, 1.1]) { const g = new THREE.CylinderGeometry(.3, .3, .12, 14); g.rotateZ(PI / 2); B.add(g, C.dark, new THREE.Matrix4().makeTranslation(s * .74, .3, z)); }
  if (!end) box(B, -W + .1, W - .1, .3, 3.12, z1 - .02, z1 + .34, C.bellow);
  else {  // Kopf: schmaler Bug, grosse schraege Scheibe, Zielanzeige darueber
    const n = .84, F = [[.34, -2.86], [1.12, -3.02], [2.5, -2.62], [2.95, -2.4], [3.3, -2.05]], S = [W, W, W - .02, W - .06, W - .34]; for (let i = 0; i < 4; i++) { const [y, z] = F[i], [t, q] = F[i + 1], c = i === 1 ? C.glass : i === 2 ? C.dark : i === 3 ? C.deep : C.green, T = i === 1 ? G : B, k = i === 3 ? .7 : n; T.quad([n, y, z], [-n, y, z], [-k, t, q], [k, t, q], c); for (const s of [1, -1]) { const v = [[s * S[i], y, z0], [s * n, y, z], [s * k, t, q], [s * S[i + 1], t, z0]]; T.quad(...(s > 0 ? v : v.reverse()), c); } }
    B.quad([.7, 3.3, -2.05], [-.7, 3.3, -2.05], [-.81, 3.3, z0], [.81, 3.3, z0], C.roof); box(B, -.9, .9, .14, .34, -2.8, z0, C.dark); box(B, -.75, .75, .22, .4, -2.98, -2.8, C.dark); for (const s of [-1, 1]) box(B, s * 1.2 - .06, s * 1.2 + .06, 1.75, 2.1, -2.1, -2, C.dark);
  }
  return [B.geometry(), G.geometry()];
}
const lamps = (c, y, w) => { const b = new Build(); for (const s of [-1, 1]) b.box(s * .6, y, -2.99, w, .13, .06, c); return b.geometry(); };
/** Leuchtanzeige mit Liniennummer und Ziel. */
function board(text) { const c = document.createElement('canvas'); c.width = 512; c.height = 72; const g = c.getContext('2d'); g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, 512, 72); g.fillStyle = '#ffb52e'; g.textBaseline = 'middle'; g.font = 'bold 60px sans-serif'; g.fillText('8', 18, 39); g.font = 'bold 42px sans-serif'; g.fillText(text, 76, 39, 420); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }); }

export class Trams {
  constructor(scene, d) {
    const P = d.p, n = P.length / 3, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + hypot(P[i * 3] - P[i * 3 - 3], P[i * 3 + 2] - P[i * 3 - 1])); this.P = P; this.S = S; this.len = S[n - 1]; this.half = d.half; this.stops = d.stops; this.on = true; this.solid = [];
    // Hoechstgeschwindigkeit aus der Kurve, rueckwaerts mit sanftem Bremsen
    const N = Math.ceil(this.len / STEP) + 1; this.top = new Float32Array(N).fill(13.5); for (let i = 2; i < N - 2; i++) { const a = this.at((i - 2) * STEP), b = this.at(i * STEP), c = this.at((i + 2) * STEP), k = abs(atan2(sin(this.dir(b, c) - this.dir(a, b)), cos(this.dir(b, c) - this.dir(a, b)))) / (2 * STEP); this.top[i] = max(3.6, min(13.5, sqrt(.9 / max(k, 1e-4)))); } for (let i = N - 2; i >= 0; i--) this.top[i] = min(this.top[i], sqrt(this.top[i + 1] ** 2 + 2 * .9 * STEP));
    this.list = Array.from({ length: FLEET }, (_, i) => ({ s: (i + .35) / FLEET * this.len, v: 8, wait: 0, stuck: 0, done: -1, parts: [] }));
    this.paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, metalness: .12, side: THREE.DoubleSide }); this.glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .12, metalness: .35, side: THREE.DoubleSide, emissive: '#ffe2ae', emissiveIntensity: 0 }); this.front = new THREE.MeshBasicMaterial({ color: '#fff4d6', toneMapped: false }); const back = new THREE.MeshBasicMaterial({ color: '#e4271c', toneMapped: false });
    const add = (g, m, k, shade = true) => { const q = new THREE.InstancedMesh(g, m, k); q.frustumCulled = false; q.castShadow = shade; q.receiveShadow = shade; q.count = 0; q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(q); return q; }, [eb, eg] = shapes(true), [mb, mg] = shapes(false), sign = new THREE.PlaneGeometry(1.5, .21).rotateY(PI).rotateX(.42).translate(0, 2.73, -2.55), side = new THREE.PlaneGeometry(1.3, .18).rotateY(PI / 2).translate(1.185, 2.4, .1);
    this.kit = { end: [add(eb, this.paint, FLEET * 2), add(eg, this.glass, FLEET * 2, false)], mid: [add(mb, this.paint, FLEET * PARTS), add(mg, this.glass, FLEET * PARTS, false)], front: [add(lamps(C.lamp, .72, .34), this.front, FLEET, false)], back: [add(lamps(C.red, .72, .3), back, FLEET, false)], up: [add(sign, board('Weil am Rhein'), FLEET * 2, false)], down: [add(sign, board('Neuweilerstrasse'), FLEET * 2, false)] }; this.kit.up.push(add(side, this.kit.up[0].material, FLEET * 4, false)); this.kit.down.push(add(side, this.kit.down[0].material, FLEET * 4, false));
    const pan = new Build(); pan.beam([0, 3.6, 1.1], [0, 4.7, -.3], .5, .06, C.dark); pan.beam([0, 4.7, -.3], [0, 5.5, .7], .4, .05, C.dark); pan.box(0, 5.5, .7, 1.5, .06, .22, C.dark); this.kit.pan = [add(pan.geometry(), this.paint, FLEET)];
  }
  dir(a, b) { return atan2(b[0] - a[0], -(b[2] - a[2])); }
  /** Punkt bei Streckenmeter s; vor dem Anfang und nach dem Ende geht es geradeaus in den Nebel. */
  at(s) { const S = this.S, P = this.P, n = S.length; let a = 0, b = n - 2; while (a < b) { const m = (a + b + 1) >> 1; if (S[m] <= s) a = m; else b = m - 1; } const t = (s - S[a]) / (S[a + 1] - S[a] || 1), i = a * 3; return [P[i] + (P[i + 3] - P[i]) * t, P[i + 1] + (P[i + 4] - P[i + 1]) * max(0, min(1, t)), P[i + 2] + (P[i + 5] - P[i + 2]) * t]; }
  update(dt, me, cars, people, sound) {
    this.solid = []; if (!this.on) return; const T = this.list;
    for (const t of T) {
      const L = PART * PARTS; if (t.s - L > this.len + 40) { t.s = -20; t.done = -1; t.v = 8; }
      const p = this.at(t.s), d = hypot(p[0] - me.x, p[2] - me.z); t.near = d < 520; let top = this.top[max(0, min(this.top.length - 1, floor(t.s / STEP)))];
      if (t.wait > 0) { t.wait -= dt; t.v = 0; } else {
        const stop = this.stops.find(([s]) => s > t.done && s > t.s - 1); if (stop) { const r = stop[0] - t.s; if (r < .5) { t.wait = 9 + Math.random() * 5; t.done = stop[0]; t.v = 0; continue; } top = min(top, max(.7, sqrt(2 * .9 * max(0, r - .3)))); }
        for (const o of T) if (o !== t) { const g = o.s - L - t.s; if (g > -5 && g < 120) top = min(top, sqrt(max(0, 1.6 * (g - 14)))); }
        if (t.near) { let block = 0, who = null; const reach = 5 + t.v * t.v / 2.4; for (let s = 1; s < reach + 3 && !block; s += 2) { const q = this.at(t.s + s), hit = (o, r) => abs((o.y ?? q[1]) - q[1]) < 2.5 && hypot(o.x - q[0], o.z - q[2]) < r; if (me.solid.some((o) => hit(o, o.man ? 1.7 : 2.1))) block = 2; else if ((who = cars.find((c) => !c.parked && !c.jam && hit(c, 1.95)))) block = 1; else if (!(t.free > 0) && people.some((o) => !(o.down > 0) && hit(o, 1.3))) block = 1; if (block) top = min(top, sqrt(max(0, 2.4 * (s - 3)))); } t.close = !!block && top < t.v * .55; t.free = max(0, (t.free ?? 0) - dt); if (t.stuck > 7) { t.stuck = 0; if (!who) t.free = 9; else if (hypot(who.x - me.x, who.z - me.z) > 45) who.jam = true; else { who.want = 2.7; who.pass = 26; who.blind = 5; } } if (block && t.v < .5) t.stuck += dt * (who?.red ? .15 : 1); else if (!block) t.stuck = max(0, t.stuck - dt * 3); t.ring = max(0, (t.ring ?? 0) - dt); if (block === 2 && t.ring <= 0 && d < 90) { t.ring = 2.6; sound?.bell?.(d); } }
        t.v += max((t.close ? -7 : -2.6) * dt, min(.95 * dt, top - t.v)); t.v = max(0, t.v); t.s += t.v * dt;
      }
    }
    for (const t of T) { t.parts = []; if (!t.near) continue; let a = this.at(t.s); for (let i = 0; i < PARTS; i++) { const b = this.at(t.s - (i + 1) * PART), l = hypot(a[0] - b[0], a[2] - b[2]) || 1, o = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, yaw: atan2(a[0] - b[0], -(a[2] - b[2])), pitch: atan2(a[1] - b[1], l), v: t.v, vx: (a[0] - b[0]) / l * t.v, vz: (a[2] - b[2]) / l * t.v, r: 1.25, long: 3, half: HALF, tram: t }; t.parts.push(o); this.solid.push(o); a = b; } }
  }
  /** Auto gegen Tram: die Tram gibt nicht nach. */
  collide(car, bumpers, hit) { for (const c of this.solid) { if (hypot(c.x - car.x, c.z - car.z) > 7 || abs(c.y - car.y) > 2.2) continue; for (const [r, z, R] of bumpers) { const s = sin(car.yaw), k = cos(car.yaw), px = car.x - s * z + k * r, pz = car.z + k * z + s * r, h = hit(c, px, pz, R); if (!h) continue; car.x += h.nx * h.deep; car.z += h.nz * h.deep; const vn = (car.vx - c.vx) * h.nx + (car.vz - c.vz) * h.nz; if (vn < 0) { car.vx -= h.nx * vn * 1.25; car.vz -= h.nz * vn * 1.25; if (vn < -1.5) { car.crash = max(car.crash, min(1, -vn / 12)); car.onCrash?.(-vn); } } } } }
  light(n) { this.glass.emissiveIntensity = n * .62; }
  draw() {
    const K = this.kit, m = this.m ??= new THREE.Matrix4(), e = this.e ??= new THREE.Euler(); for (const k in K) for (const q of K[k]) q.count = 0; const put = (q) => q.setMatrixAt(q.count++, m), pose = (o, turn) => { m.makeRotationFromEuler(e.set(turn ? -o.pitch : o.pitch, -o.yaw + (turn ? PI : 0), 0, 'YXZ')); m.setPosition(o.x, o.y + .02, o.z); };
    if (this.on) for (const t of this.list) { if (!t.parts.length) continue; const D = t.s < this.half - 30 ? K.up : K.down; t.parts.forEach((o, i) => { const last = i === PARTS - 1; pose(o, last); if (i === 0 || last) { K.end.forEach(put); put(D[0]); put(K[last ? 'back' : 'front'][0]); } else { K.mid.forEach(put); if (i === 2 || i === 4) put(D[1]); if (i === 3) put(K.pan[0]); } }); }
    for (const k in K) for (const q of K[k]) q.instanceMatrix.needsUpdate = true;
  }
}
