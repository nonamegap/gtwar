// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Der Wickelfisch: wasserdichter Schwimmsack mit rundem Kopf, hellem Keder und gewickeltem Ende. Man laesst ihn neben sich schwimmen und treibt im Rhein.
import * as THREE from 'three';
const { sin, cos, PI, min, max, exp, sqrt, hypot, atan2, random, floor } = Math, SKIN = [['Blau', '#1f6fb8', '#eef1f4'], ['Türkis', '#17b3b4', '#ff8a1f'], ['Orange', '#f47a1c', '#f7f3ea'], ['Pink', '#e8458c', '#f7f3ea'], ['Gelb', '#f7c318', '#2466b0'], ['Grün', '#57ad3f', '#f4f1e2'], ['Violett', '#7a4bc0', '#ffd23f'], ['Rot', '#d8342c', '#f7f3ea']];
/** Halbe Breite des flachen Sacks entlang seiner Laenge: Kopfkreis, Taille, breites Ende. */
const half = (z) => { const c = (z + .12) / .205, head = Math.abs(c) < 1 ? .205 * sqrt(1 - c * c) : 0; if (z < -.02) return head; const t = min(1, (z + .02) / .19), s = t * t * (3 - 2 * t), u = max(0, (z - .15) / .19); return .179 * (1 - s) + .118 * s + .05 * u * u; }, thick = (z) => .105 * sqrt(max(0, 1 - ((z + .13) / .215) ** 2)) * (z < -.13 ? 1 : 0) + (z >= -.13 ? .105 - .085 * min(1, (z + .13) / .46) : 0);

const GEO = (() => {
  const Z = [...Array.from({ length: 15 }, (_, i) => -.12 - .205 * cos(i / 14 * PI / 2)), ...Array.from({ length: 15 }, (_, i) => -.12 + (i + 1) / 15 * .455)], n = 24, P = [], U = [], X = [], rim = [];
  for (const z of Z) { const w = half(z), h = thick(z); rim.push([w, z]); for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI, q = sin(a), k = cos(a), x = w * Math.sign(q) * Math.abs(q) ** .75, y = h * Math.sign(k) * Math.abs(k) ** 1.25; P.push(x, y, z); U.push(.5 + x / .84, 1 - (z + .42) / .84); } }
  for (let j = 0; j + 1 < Z.length; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; X.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); } const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); body.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); body.setIndex(X); body.computeVertexNormals();
  const V = (x, y, z) => new THREE.Vector3(x, y, z), path = new THREE.CatmullRomCurve3([...rim.slice(1).reverse().map(([w, z]) => V(w, 0, z)), V(0, 0, -.325), ...rim.slice(1).map(([w, z]) => V(-w, 0, z))]), tube = (c, r, k = 40, m = 6) => new THREE.TubeGeometry(c, k, r, m), curve = (L) => new THREE.CatmullRomCurve3(L.map((p) => V(...p)));
  return { body, hem: tube(path, .0085, 90), roll: new THREE.CylinderGeometry(.024, .024, .325, 12).rotateZ(PI / 2).translate(0, 0, .345), strap: tube(curve([[.14, .01, .34], [.17, .05, .25], [.08, .11, .12], [-.06, .1, .14], [-.15, .04, .27], [-.15, .01, .34]]), .009, 40, 5), clip: new THREE.BoxGeometry(.05, .022, .07) };
})();
/** Bemalte Huelle: Gewebe, Auge und das typische Laecheln. */
function skin(c, main, trim) {
  const g = c.getContext('2d'), S = 256, px = (x) => (.5 + x / .84) * S, py = (z) => (z + .42) / .84 * S; g.fillStyle = main; g.fillRect(0, 0, S, S); for (let i = 0; i < S; i += 4) { g.fillStyle = i % 8 ? '#ffffff0b' : '#0000000b'; g.fillRect(i, 0, 2, S); g.fillRect(0, i, S, 2); } g.fillStyle = '#00000030'; g.fillRect(0, py(.285), S, 2);
  g.strokeStyle = g.fillStyle = trim; g.lineCap = 'round'; g.lineWidth = 2.4; const E = [px(.092), py(-.182)]; g.beginPath(); g.arc(...E, 8.5, 0, 7); g.stroke(); g.beginPath(); g.arc(...E, 5, 0, 7); g.fill(); g.lineWidth = 6.5; for (const [a, b, x, z] of [[-.098, -.262, -.05, -.292], [-.105, -.25, -.158, -.2]]) { g.beginPath(); g.moveTo(px(-.062), py(-.192)); g.quadraticCurveTo(px(a), py(b), px(x), py(z)); g.stroke(); }
}
export class Bag {
  constructor(scene) {
    this.g = new THREE.Group(); this.g.visible = false; const c = this.c = document.createElement('canvas'); c.width = c.height = 256; this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4; this.trim = new THREE.MeshStandardMaterial({ roughness: .55 });
    const add = (geo, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; this.g.add(q); }; add(GEO.body, new THREE.MeshStandardMaterial({ map: this.map, roughness: .34, side: THREE.DoubleSide })); this.wrap = new THREE.MeshStandardMaterial({ roughness: .4 }); add(GEO.roll, this.wrap); add(GEO.hem, this.trim); add(GEO.strap, this.trim); add(GEO.clip, this.trim, .165, 0, .345); add(GEO.clip, this.trim, -.165, 0, .345); scene.add(this.g);
  }
  dye(i) { const [n, a, b] = SKIN[i]; skin(this.c, a, b); this.map.needsUpdate = true; this.trim.color.set(b); this.wrap.color.set(a).multiplyScalar(.8); return n; }
  /** Neben die Person legen: treibend auf Schulterhoehe, beim Schwimmen vorne rechts. */
  beside(w, m, t, size = 1) { const s = sin(w.yaw), c = cos(w.yaw), r = .55 - .06 * m, f = -.2 + .72 * m; this.g.position.set(w.x + c * r + s * f, w.level + .035 + sin(t * 1.7) * .02, w.z + s * r - c * f); this.g.rotation.set(sin(t * 1.3) * .05 + .1, -w.yaw + .25 * (1 - m) + sin(t * .7) * .08, -.16 + sin(t * 1.1) * .06, 'YXZ'); this.g.scale.setScalar(size * 1.12); this.g.visible = true; }
}
export class Fish {
  constructor(scene) { this.i = -1; this.out = false; this.t = 0; this.size = 0; this.m = 0; this.bag = new Bag(scene); this.g = this.bag.g; }
  /** Neuer Fisch, nie zweimal dieselbe Farbe; Ergebnis ist der Farbname. */
  take() { let i; do i = floor(random() * SKIN.length); while (i === this.i); this.i = i; this.out = true; return this.color = this.bag.dye(i); }
  update(dt, w) { const on = !!w && w.wade && this.out; if (!on && this.out && (!w || w.swim < .1)) this.out = false; this.t += dt; this.size += ((on ? 1 : 0) - this.size) * (1 - exp(-8 * dt)); this.g.visible = false; if (!w || this.size < .03) return; this.m += (min(1, w.speed / 1.4) - this.m) * (1 - exp(-5 * dt)); this.bag.beside(w, this.m, this.t, this.size); }
}
/** Rheinschwimmer: treiben mit ihrem Wickelfisch den Fluss hinab. */
export class Swimmers {
  constructor(scene, boats, n = 9) { this.boats = boats; this.on = true; const L = boats.len; this.list = Array.from({ length: n }, (_, i) => { const bag = new Bag(scene); bag.dye(i % SKIN.length); const p = { s: ((i < 5 ? .3 + i * .012 : i / n) * L) % L, side: (i % 2 ? -1 : 1) * (.72 + random() * .2), bag, swim: 1, speed: 0, phase: 0, lie: 0, t: random() * 50, look0: floor(random() * 1e6), fem: random() < .5, wade: true, x: 0, y: 0, z: 0, yaw: 0, level: 0 }; return p; }); }
  update(dt, eye) {
    const B = this.boats; for (const p of this.list) { p.t += dt; p.s += (1.15 + .2 * sin(p.t * .13)) * dt; if (p.s > B.len - 80) p.s = 80; const a = B.at(p.s), b = B.at(p.s + 12), dx = b[0] - a[0], dz = b[2] - a[2], l = hypot(dx, dz) || 1, off = max(0, (p.side > 0 ? a[4] : a[3]) - 6) * p.side; p.x = a[0] - dz / l * off; p.z = a[2] + dx / l * off; p.level = a[1]; p.y = a[1] - 1.3; p.yaw = atan2(dx, -dz) + sin(p.t * .19) * .5; p.near = this.on && hypot(p.x - eye.x, p.z - eye.z) < 190; p.bag.g.visible = false; if (p.near) p.bag.beside(p, 0, p.t); }
  }
}
