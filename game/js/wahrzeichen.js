// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Selbst modellierte Wahrzeichen: Rathaus, Design-Haus, Stauwehr, Einkaufszentrum und Outlet-Bauten. Lage und Masse aus den amtlichen Gebaeudedaten, Gestaltung nach Fotos.
// Die groben Bloecke an diesen Stellen laesst pipeline/buildings.py weg (siehe OWN dort), Anstossen geht weiter ueber deren Kanten.
import * as THREE from 'three';
import { Build, col } from './geo.js';
import { places } from './orte.js';
const { PI, hypot, atan2, max, min, abs } = Math; export const FONT = getComputedStyle(document.documentElement).getPropertyValue('--font') || 'sans-serif';
const WHITE = col('#e9e8e3'), PALE = col('#d2d4d3'), STEEL = col('#8f979b'), DARK = col('#2b2e32');

/** Kasten von (x0, y0, z0) bis (x1, y1, z1). */
export const slab = (B, x0, x1, y0, y1, z0, z1, c) => B.box((x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c);
export class Site {
  constructor(scene, mats, x, y, z, yaw) { this.g = new THREE.Group(); this.g.position.set(x, y, z); this.g.rotation.y = -yaw; this.mats = mats; this.B = { plain: new Build(), glass: new Build(), clear: new Build(), warm: new Build() }; scene.add(this.g); }
  done() { for (const [n, B] of Object.entries(this.B)) if (B.p.length) { const m = new THREE.Mesh(B.geometry(), this.mats[n]); m.castShadow = n !== 'clear'; m.receiveShadow = true; this.g.add(m); } this.g.updateMatrixWorld(true); this.g.traverse((o) => { o.matrixAutoUpdate = false; }); }
  sheet(w, h, W, H, paint, x, y, z, ry = 0) { const c = document.createElement('canvas'); c.width = W; c.height = H; paint(c.getContext('2d'), W, H); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .7, side: THREE.DoubleSide, transparent: true, alphaTest: .4 })); m.position.set(x, y, z); m.rotation.y = ry; this.g.add(m); return m; }
}

function townhall(scene, mats) {
  const L = 68.3, D = 15.1, N = 16, b = L / N, F = 3.75, S = new Site(scene, mats, 1091, 33, -555.8, atan2(-3.4, 68.3)), B = S.B.plain, G = S.B.glass, panel = col('#8d9ea8'), frame = col('#c9ccca'), bronze = col('#8c7252');
  slab(B, .4, L - .4, -2, 11.3, -D + .5, -.55, col('#3a4046')); for (const x of [0, L - .45]) slab(B, x, x + .45, -2, 11.45, -D, 0, WHITE);
  for (const [z, s] of [[0, 1], [-D, -1]]) {  // Vorder- und Rueckseite: weisses Raster, unten Bruestung, oben zwei Fluegel
    const q = (x0, x1, y0, y1, a, c, d, T = B) => slab(T, x0, x1, y0, y1, min(z - s * a, z - s * c), max(z - s * a, z - s * c), d);
    for (let i = 0; i <= N; i++) q(max(0, i * b - .2), min(L, i * b + .2), -2, 11.45, 0, .5, WHITE); for (const [y, h] of [[-2, 2.35], [F - .3, .55], [2 * F - .3, .55], [3 * F - .3, .5]]) q(0, L, y, y + h, .02, .5, WHITE);
    for (let i = 0; i < N; i++) for (let f = 0; f < 3; f++) { const x = i * b + .2, w = b - .4, y = f ? f * F + .25 : .35, t = (f + 1) * F - .3, door = s > 0 && f === 0 && i > 5 && i < 10, y1 = door ? y : y + .85; if (door && i > 6 && i < 9) continue; if (!door) q(x, x + w, y, y1, .2, .5, panel); q(x, x + w, y1, t, .3, .5, door ? col('#3fa6b4') : col(['#54646d', '#5d6d74', '#4b5a63', '#8b9597'][(i * 7 + f * 5) % 4]), G); for (const e of [0, w / 2 - .04, w - .08]) q(x + e, x + e + .08, y1, t, .2, .34, frame); for (const h of [y1, t - .08]) q(x, x + w, h, h + .08, .2, .34, frame); if (!door) q(x + w / 2 - .02, x + w / 2 + .02, y, y1, .17, .2, frame); if ((i * 5 + f * 3) % 7 === 0) q(x + .08, x + w - .08, t - 1.1, t, .24, .3, PALE); }
  }
  slab(B, -.25, L + .25, 11.45, 11.75, -D - .25, .25, col('#aeb2b3')); slab(B, .5, L - .5, 11.7, 11.82, -D + .5, -.5, col('#8b8e8d'));
  // Aufbau mit Bronzerahmen
  const x0 = 47.2, x1 = 58.4, z0 = -13.6, z1 = -3.2, y0 = 11.8, y1 = 16.9; slab(B, x0, x0 + .7, y0, y1, z0, z1, bronze); slab(B, x1 - .7, x1, y0, y1, z0, z1, bronze); slab(B, x0, x1, y1 - .8, y1, z0, z1, bronze); slab(B, x0, x1, y0, y0 + .25, z0, z1, bronze); slab(G, x0 + .7, x1 - .7, y0 + .2, y1 - .8, z0 + .7, z1 - .7, col('#4d626c')); for (let i = 1; i < 4; i++) { const x = x0 + .7 + (x1 - x0 - 1.4) * i / 4; slab(B, x - .05, x + .05, y0, y1 - .8, z1 - .7, z1 - .6, DARK); } for (const h of [1.5, 2.8]) slab(B, x0 + .7, x1 - .7, y0 + h, y0 + h + .1, z1 - .7, z1 - .6, DARK);
  // Eingang mit Vordach und Schrift
  slab(B, 26.2, 43.6, 3.2, 4.1, -.4, 5.6, WHITE); slab(G, 32.4, 37.4, 0, 3.2, -.5, 3.4, col('#23282c')); slab(B, 33.9, 35.9, 0, 2.5, 3.4, 3.46, col('#5b666c')); for (const x of [27, 31.4, 38.4, 42.8]) slab(B, x - .1, x + .1, -1, 3.2, 5.1, 5.3, STEEL); S.sheet(6.4, .8, 768, 96, (g, w, h) => { g.fillStyle = '#e9e8e3'; g.fillRect(0, 0, w, h); g.fillStyle = '#2b2e32'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold 80px Georgia,serif`; g.fillText('RATHAUS', w / 2, h * .54); }, 34.9, 3.66, 5.62);
  // Uhrenturm: zwei schlanke Pfeiler mit dunkler Uhr
  const tx = 11.6, tz = 15; for (const s of [-1, 1]) slab(B, tx + s * 1.05 - .33, tx + s * 1.05 + .33, -1.5, 16.6 - (s > 0 ? .9 : 0), tz - .5, tz + .5, WHITE); for (const y of [2.8, 6, 9.2, 14.6]) slab(B, tx - .8, tx + .8, y, y + .35, tz - .25, tz + .25, PALE);
  const clock = new THREE.CylinderGeometry(1.45, 1.45, 1.3, 32); clock.rotateX(PI / 2); B.add(clock, col('#33363a'), new THREE.Matrix4().makeTranslation(tx, 12.1, tz)); for (const s of [1, -1]) S.dial = [...(S.dial ?? []), S.sheet(2.7, 2.7, 256, 256, (g) => { g.translate(128, 128); g.fillStyle = '#3a3e43'; g.beginPath(); g.arc(0, 0, 126, 0, 7); g.fill(); g.fillStyle = '#d9dcdc'; for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * PI / 6); g.fillRect(-4, -116, 8, i % 3 ? 20 : 32); g.restore(); } g.save(); g.rotate(.95); g.fillRect(-6, -66, 12, 78); g.restore(); g.save(); g.rotate(3.75); g.fillRect(-4, -98, 8, 112); g.restore(); }, tx, 12.1, tz + s * .67, s > 0 ? 0 : PI)];
  // Fahnen und Beete
  for (const [x, C] of [[64, ['#1d1d1b', '#f4c82b']], [68.5, ['#1d1d1b', '#c8102e', '#f4c82b']]]) { const m = new THREE.CylinderGeometry(.05, .07, 9.5, 8); B.add(m, PALE, new THREE.Matrix4().makeTranslation(x, 4.2, 20)); S.sheet(1.3, 4.6, 65, 230, (g, w, h) => { C.forEach((c, i) => { g.fillStyle = c; g.fillRect(i * w / C.length, 0, w / C.length + 1, h); }); }, x + .75, 6.4, 20); }
  for (let i = 0; i < 22; i++) { const x = i < 9 ? 1.5 + i * 2.7 : 45 + (i - 9) * 1.75, r = .45 + (i * 37 % 10) * .035, g = new THREE.IcosahedronGeometry(r, 1); g.scale(1.25, 1, 1); B.add(g, col(['#5d8a3c', '#6f9a45', '#4c7a3a', '#a9a04a'][i * 3 % 4]), new THREE.Matrix4().makeTranslation(x, r * .5, 1.5)); }
  S.done(); return S;
}

/** Gestapelte Giebelhaeuser: Anfang, Ende, Breite, Unterkante, Traufe, First. */
const STACK = [
  [1597.5, -1589.9, 1622.4, -1614.9, 8.9, 46.6, 50.6, 52.9], [1576, -1610.4, 1621, -1600, 8.9, 43.2, 47.2, 49.6], [1595, -1576.6, 1615.2, -1613, 8.4, 39.4, 43.4, 45.8], [1573, -1600, 1610.8, -1613.3, 8.4, 39.35, 43.35, 45.7], [1625.4, -1582.2, 1597, -1624.5, 8.9, 35.5, 39.5, 42.05],
  [1600, -1573.2, 1573, -1613.3, 8.9, 35.45, 39.45, 42], [1618.8, -1585, 1580, -1598, 8.9, 35.4, 39.4, 41.9], [1640.1, -1593, 1612, -1594.6, 8.6, 31, 35, 37.6], [1617.6, -1618, 1626, -1603.6, 9.9, 30.95, 35.6, 38.1], [1603, -1627.3, 1613.3, -1616.5, 8, 30.9, 35.55, 38.3], [1588, -1575.1, 1599, -1586, 9, 31, 34.6, 37.4],
];
function designhouse(scene, mats) {
  const S = new Site(scene, mats, 1600, 0, -1600, 0), wall = col('#5a5d62'), roof = col('#4a4d53'), trim = col('#303236'), inside = col('#dcdad2'), wood = col('#b08d62'), seats = ['#c8402f', '#e0a92e', '#3b7f86', '#e8e4da', '#7c9a4a'].map(col);
  STACK.forEach(([ax, az, bx, bz, w, y0, ye, yr], n) => {
    const l = hypot(bx - ax, bz - az), u = [(bx - ax) / l, (bz - az) / l], P = (s, o, y) => [ax - 1600 + u[0] * s - u[1] * o, y, az + 1600 + u[1] * s + u[0] * o], R = (d) => [[-w / 2 + d, y0 + d], [w / 2 - d, y0 + d], [w / 2 - d, ye - d * .4], [0, yr - d * 1.25], [-w / 2 + d, ye - d * .4]], O = R(0), I = R(.32), B = S.B.plain, W = S.B.warm, C = S.B.clear;
    for (let i = 0; i < 5; i++) { const a = O[i], b = O[(i + 1) % 5]; B.quad(P(0, ...a), P(l, ...a), P(l, ...b), P(0, ...b), i === 2 || i === 3 ? roof : wall); }
    for (const s of [-1, 1]) B.beam(P(0, s * (w / 2 + .03), ye - .22), P(l, s * (w / 2 + .03), ye - .22), .08, .16, trim);  // feine Schattenfuge an der Traufe
    const deep = min(5.5, l * .4); for (const [s, d] of [[0, 1], [l, -1]]) {  // verglaste Stirnseiten mit Rahmen, dahinter ein heller Raum
      for (let i = 0; i < 5; i++) { const k = (i + 1) % 5; B.quad(P(s, ...O[i]), P(s, ...O[k]), P(s, ...I[k]), P(s, ...I[i]), trim); W.quad(P(s, ...I[i]), P(s, ...I[k]), P(s + d * deep, ...I[k]), P(s + d * deep, ...I[i]), i === 0 ? wood : inside); }
      const poly = (T, q, c) => { for (let i = 1; i < 4; i++) T.tri(P(q, ...I[0]), P(q, ...I[i]), P(q, ...I[i + 1]), c); }; poly(W, s + d * deep, inside); poly(C, s + d * .28, col('#a9c6c6'));
      const top = (o) => ye - .15 + (yr - ye - .3) * (1 - Math.abs(o) / (w / 2 - .32)); for (let k = -2; k <= 2; k++) { const o = k * w / 5.4, a = P(s + d * .26, o, y0 + .3); B.box(a[0], a[1], a[2], .07, top(o) - y0 - .3, .07, trim); } B.beam(P(s + d * .26, -w / 2 + .3, ye - 1.2), P(s + d * .26, w / 2 - .3, ye - 1.2), .06, .07, trim);
      for (let k = 0; k < 3; k++) { const a = P(s + d * (1.6 + k * .9), (k - 1) * 1.9, y0 + .34), c = seats[(n * 2 + k + (d > 0 ? 0 : 2)) % 5]; W.box(a[0], a[1] + .35, a[2], .62, .12, .62, c); W.box(a[0] - u[0] * d * .3, a[1] + .4, a[2] - u[1] * d * .3, .5, .6, .5 * .3, c); W.box(a[0], a[1], a[2], .1, .38, .1, trim); }
    }
  });
  const base = col('#6d3c2d'); for (const [x, z, w, d, r] of [[1592, -1600, 20, 14, -.32], [1609, -1603, 14, 16, -.6]]) { const g = new THREE.BoxGeometry(w, 5.4, d); S.B.plain.add(g, base, new THREE.Matrix4().makeRotationY(r).setPosition(x - 1600, 32.9, z + 1600)); }  // Sockel aus dunkelrotem Holz
  S.done(); return S;
}

function weir(scene, mats) {
  const L = 174, S = new Site(scene, mats, -1862.1, 0, -3450.2, atan2(-45.75, 168.1)), B = S.B.plain, con = col('#a9a497'), old = col('#8d897d'), iron = col('#9aa3a4'), black = col('#24272a'), blue = col('#3f6fa8'), yel = col('#e2b32c'), roof = col('#c4cacb'), n = 5, gap = (L + 11) / n;
  const block = (x, w0, w1, z0, z1, i0, y0, y1, c) => { const v = (w, y, a, b) => [[x - w / 2, y, b], [x + w / 2, y, b], [x + w / 2, y, a], [x - w / 2, y, a]]; B.hexa([...v(w0, y0, z0, z1), ...v(w1, y1, z0 + i0, z1 - i0)], c); };
  const truss = (x0, x1, z, y0, y1, step, c, t = .16) => { B.beam([x0, y0, z], [x1, y0, z], t * 1.5, t * 1.6, c); B.beam([x0, y1, z], [x1, y1, z], t * 1.5, t * 1.6, c); const k = Math.round((x1 - x0) / step); for (let i = 0; i <= k; i++) { const x = x0 + (x1 - x0) * i / k; B.box(x, y0, z, t, y1 - y0, t, c); if (i < k) { const xn = x0 + (x1 - x0) * (i + 1) / k; B.beam([x, i % 2 ? y1 : y0, z], [xn, i % 2 ? y0 : y1, z], t, t, c); } } };
  for (let i = 0; i <= n; i++) { const x = i * gap - 4; block(x, 6.2, 5.6, -5.5, 19, .3, -12, 5.6, con); block(x, 5.4, 4.2, 7.6, 18, .7, 5.6, 16.4, con); block(x, 5.9, 5.9, 7.2, 18.4, 0, 5.6, 6.3, old); block(x, 5, 5, 7.9, 17.7, 0, 16.4, 17.1, old); S.B.glass.box(x, 8.4, 7.75, 1, 1.5, .3, col('#33424a')); }
  for (let i = 0; i < n; i++) {  // Schuetze mit Rippen, darueber die Windwerke
    const a = i * gap - 1, b = (i + 1) * gap - 7; slab(B, a, b, -9, 5.2, 11.4, 12.2, black); for (let y = -7; y < 5; y += 1.7) slab(B, a, b, y, y + .22, 10.9, 11.4, col('#383c40')); for (let x = a + 2; x < b; x += 4) slab(B, x, x + .2, -9, 5.2, 11, 11.4, col('#383c40')); for (const x of [a + 2, b - 2]) { slab(B, x - 1.2, x + 1.2, 17.8, 19.4, 11, 14.4, col('#7d8a90')); for (const z of [11.6, 12.4]) slab(B, x - .06, x + .06, 5.2, 17.8, z - .06, z + .06, black); }
  }
  const e0 = -7, e1 = L + 9; for (const z of [9.4, 16.2]) { truss(e0, e1, z, 17.1, 20.7, 3.4, iron); slab(B, e0, e1, 21.6, 21.68, z - .04, z + .04, roof); for (let x = e0; x <= e1; x += 3.4) slab(B, x - .04, x + .04, 20.7, 21.7, z - .04, z + .04, roof); } slab(B, e0, e1, 17.1, 17.3, 9.4, 16.2, col('#6f777a')); slab(B, e0, e1, 20.75, 20.95, 9, 16.6, roof);
  for (const z of [-2.5, 2.5]) for (let i = 0; i < n; i++) truss(i * gap - 1.2, (i + 1) * gap - 6.8, z, 5.6, 8.5, 2.9, col('#5f686b'), .14);
  const crane = (x, c, h) => { for (const z of [8.6, 17]) for (const k of [-2.2, 2.2]) slab(B, x + k - .16, x + k + .16, 20.9, 20.9 + h, z - .16, z + .16, c); for (const k of [-2.2, 2.2]) B.beam([x + k, 20.9 + h, 4.5], [x + k, 20.9 + h, 19.5], .4, .55, c); for (const z of [8.6, 17]) B.beam([x - 2.4, 20.9 + h, z], [x + 2.4, 20.9 + h, z], .3, .4, c); slab(B, x - 1.2, x + 1.2, 21.5 + h, 23 + h, 10, 13, c); slab(B, x - .05, x + .05, 15, 21 + h, 5.4, 5.5, black); slab(B, x - .4, x + .4, 14.4, 15, 5, 5.9, yel); };
  crane(L + 1, blue, 4.4); crane(18, yel, 2.6); slab(B, L - 6, L + 10, 20.9, 22, 9, 9.3, blue); slab(B, L - 6, L + 10, 20.9, 22, 16.3, 16.6, blue);
  S.done(); return S;
}

/** Fassadenteile in Wandkoordinaten: Ursprung links unten von aussen gesehen, x nach rechts, z nach aussen. */
export const face = (scene, mats, a, b, y) => new Site(scene, mats, a[0], y, a[1], atan2(b[1] - a[1], b[0] - a[0]));
export const SIGNS = [];
/** Schriftzug, nachts leuchtend; bg = null laesst die Wand durchscheinen. */
export function sign(S, text, w, h, x, y, z, { color = '#fff', bg = null, ry = 0, font = 800, glow = 1, mark } = {}) {
  const H = 96, W = Math.round(H * w / h), q = S.sheet(w, h, W, H, (g) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); } g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = H * .82; do g.font = `${font} ${s--}px ${FONT}`; while (g.measureText(text).width > W * .94 && s > 12); if (!bg) { g.strokeStyle = color; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeText(text, W / 2, H * .53); } g.fillText(text, W / 2, H * .53); mark?.(g, W, H); }, x, y, z, ry);
  q.material.emissive.set('#ffffff'); q.material.emissiveMap = q.material.map; q.material.userData.glow = glow; q.material.alphaTest = .06; SIGNS.push(q.material); return q;
}
export const flag = (S, x, z, h, text, bg, color) => { const m = new THREE.CylinderGeometry(.05, .08, h, 8); S.B.plain.add(m, PALE, new THREE.Matrix4().makeTranslation(x, h / 2, z)); S.sheet(1.1, h * .62, 64, 340, (g, w, H) => { g.fillStyle = bg; g.fillRect(0, 0, w, H); g.translate(w / 2, H / 2); g.rotate(-PI / 2); g.fillStyle = color; g.font = `800 40px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 2); }, x + .62, h * .66, z); };

function mall(scene, mats) {
  const Y = 6.8, blue = col('#1d3f94'), red = col('#8a1f1c'), ochre = col('#e2ad50'), glassy = col('#33506b'), black = col('#17181a'), white = col('#e6e4dc'), L = [];
  {  // Mittelbau mit gestreiftem Torbogen, Glasspitze und Schriften
    const S = face(scene, mats, [-262.7, -272.3], [-292.4, -282.8], Y), B = S.B.plain, w = 31.5, c = w / 2, R = 7, n = 22;
    for (let i = 0; i < n; i++) { const a0 = PI * i / n, a1 = PI * (i + 1) / n, P = (a, r, z) => [c - Math.cos(a) * r, Math.sin(a) * r * .86, z], k = i % 2 ? white : black; B.quad(P(a0, R + 1.5, .7), P(a1, R + 1.5, .7), P(a1, R, .7), P(a0, R, .7), k); B.quad(P(a0, R + 1.5, 0), P(a1, R + 1.5, 0), P(a1, R + 1.5, .7), P(a0, R + 1.5, .7), k); B.quad(P(a0, R, .7), P(a1, R, .7), P(a1, R, 0), P(a0, R, 0), black); B.tri([c, 0, .3], P(a1, R, .3), P(a0, R, .3), col('#101215')); }
    for (let i = -3; i <= 3; i++) slab(S.B.warm, c + i * 1.7 - .55, c + i * 1.7 + .55, 0, Math.sqrt(max(0, 1 - (i * 1.7 / R) ** 2)) * 4.6, .32, .36, col('#39434a'));
    slab(B, c - 9.6, c + 9.6, 7.35, 7.75, 0, .5, white); const g0 = 23.3; S.B.glass.tri([c - 4.4, g0, .3], [c + 4.4, g0, .3], [c, g0 + 4, .3], glassy); for (const s of [-1, 1]) B.beam([c + s * 4.6, g0, .35], [c, g0 + 4.2, .35], .3, .3, red); B.beam([c - 4.6, g0, .35], [c + 4.6, g0, .35], .3, .3, red); for (const k of [-2.2, 0, 2.2]) B.beam([c + k, g0, .36], [c + k, g0 + 4 - abs(k) * .9, .36], .12, .1, red); B.tri([c + 4.4, g0, -.3], [c - 4.4, g0, -.3], [c, g0 + 4, -.3], ochre);
    slab(S.B.glass, c - 1.5, c + 1.5, 8, 13.4, 0, 1.4, glassy); B.hexa([[c - 1.6, 13.4, 1.5], [c + 1.6, 13.4, 1.5], [c + 1.6, 13.4, 0], [c - 1.6, 13.4, 0], [c - .05, 15.6, .1], [c + .05, 15.6, .1], [c + .05, 15.6, 0], [c - .05, 15.6, 0]], red);
    sign(S, '· REIN CENTER ·', 15, 1.25, c, 21.4, .95, { color: '#e02a24' }); sign(S, 'HOTEL', 6, 1.05, c, 18.7, .95, { color: '#fff4d8' }); sign(S, 'MARKTLAUF', 11, 1.3, c, 16.6, .95, { color: '#1fa05a' }); S.done(); L.push(S);
  }
  // Giebeltuerme: blauer Glaserker in der Mitte, Schriften im Giebel
  for (const [a, b, big] of [[[-223.6, -276.7], [-242.9, -283.4], 1], [[-301, -303.8], [-320.3, -310.6], 0]]) {
    const S = face(scene, mats, a, b, Y), B = S.B.plain, w = hypot(a[0] - b[0], a[1] - b[1]), c = w / 2, z = 2.5; slab(B, c - 2.6, c + 2.6, 0, 17.4, .4, z, blue); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) slab(S.B.glass, c + s * 1.25 - 1.02, c + s * 1.25 + 1.02, .6 + k * 2.8, 2.9 + k * 2.8, z - .2, z + .05, glassy); B.hexa([[c - 2.7, 17.4, z + .1], [c + 2.7, 17.4, z + .1], [c + 2.7, 17.4, .3], [c - 2.7, 17.4, .3], [c - .1, 21, 1.5], [c + .1, 21, 1.5], [c + .1, 21, .3], [c - .1, 21, .3]], blue);
    sign(S, 'REIN CENTER', 8.6, 1.15, c, 23.2, 1.75, { color: '#e02a24' }); S.sheet(2.9, 2.9, 192, 192, (g) => { g.translate(96, 96); g.fillStyle = '#f4f1e8'; g.beginPath(); g.arc(0, 0, 92, 0, 7); g.fill(); g.fillStyle = '#d3231f'; g.beginPath(); g.moveTo(-60, 44); g.lineTo(0, -62); g.lineTo(60, 44); g.fill(); g.fillStyle = '#23479b'; g.fillRect(-60, 50, 120, 16); }, c, 26, 1.75);
    if (big) sign(S, 'MARKTLAUF', 5.2, 3, c - 6.6, 19.2, .75, { bg: '#128a4c' }); S.done(); L.push(S);
  }
  // Eingangsportale auf den Schraegen: rotweisses Schild, Glasvordach
  for (const [a, b] of [[[-244.7, -278.6], [-257.2, -272.5]], [[-296.7, -286.4], [-302.7, -299]]]) { const S = face(scene, mats, a, b, Y), B = S.B.plain, c = hypot(a[0] - b[0], a[1] - b[1]) / 2; for (const x of [c - 3.4, c + 3.4]) for (let k = 0; k < 7; k++) slab(B, x - .4, x + .4, k * .6, k * .6 + .6, 2.6, 3.4, k % 2 ? white : black); slab(B, c - 4, c + 4, 4.2, 5.6, 0, 3.5, col('#9c1f1d')); sign(S, 'REIN CENTER', 7.4, 1.1, c, 4.9, 3.56); S.B.clear.quad([c - 4.4, 5.7, 3.8], [c + 4.4, 5.7, 3.8], [c + 4.4, 7, 0], [c - 4.4, 7, 0], col('#9fc4c8')); S.done(); L.push(S); }
  return L;
}
function outlet(scene, mats) {
  const L = [], Y = 7.2, [cx, cz, R] = [-162.31, -339.84, 19.26], S = new Site(scene, mats, cx, Y, cz, 0), B = S.B.plain, yellow = col('#e3a01c'), steel = col('#59636a'), n = 26, a0 = PI - 1, a1 = PI + 1.15, P = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
  for (let i = 0; i < n; i++) {  // geschwungenes Vordach: gelbe Untersicht, Stahlrippen, leuchtende Kante
    const a = a0 + (a1 - a0) * i / n, b = a0 + (a1 - a0) * (i + 1) / n, o = 6 * max(0, Math.sin(PI * i / n)) ** .5 + .6, p = 6 * max(0, Math.sin(PI * (i + 1) / n)) ** .5 + .6; B.quad(P(a, R, 4.5), P(b, R, 4.5), P(b, R + p, 5.4), P(a, R + o, 5.4), yellow); B.quad(P(b, R, 4.75), P(a, R, 4.75), P(a, R + o, 5.65), P(b, R + p, 5.65), steel); B.quad(P(a, R + o, 5.4), P(b, R + p, 5.4), P(b, R + p, 5.65), P(a, R + o, 5.65), steel); B.beam(P(a, R, 4.3), P(a, R + o + .5, 5.25), .12, .16, steel); S.B.warm.quad(P(a, R + .3, 4.42), P(b, R + .3, 4.42), P(b, R + .55, 4.46), P(a, R + .55, 4.46), col('#ffe09a'));
  }
  const am = (a0 + a1) / 2; for (const d of [-.42, .42]) { const p = P(am + d, R + 5, 0); B.box(p[0], -.6, p[2], .22, 5.8, .22, steel); }
  for (let i = 0; i < 90; i++) { const a = PI / 2 + .3 + i / 89 * (PI - .6), b = a + (PI - .6) / 89; if (i < 89) B.beam(P(a, R + .25, 21.3), P(b, R + .25, 21.3), .08, 1, col('#8fb3a8')); }  // Glaskranz an der Traufe
  { const ry = -am + PI / 2, p = P(am, R + 6.9, 6.35); sign(S, 'AUSLASS CITY', 8.6, 1.15, p[0], p[1], p[2], { bg: '#26241f', color: '#ffe3a0', ry }); }
  [['the auslass', '#f0c419', '#1d1d1b'], ['LATZHOSEN', '#d96b1d', '#1d1d1b'], ['auslass city', '#f3f1ea', '#26241f'], ['the auslass', '#f0c419', '#1d1d1b'], ['MUSKELKATER', '#5a4a8c', '#f3f1ea']].forEach(([t, bg, c], i) => { const p = P(am + [-.85, -.6, -.35, .38, .62][i], R + 11, 0); flag(S, p[0], p[2], 8.2, t, bg, c); }); S.done(); L.push(S);
  {  // Sheddachhalle: dunkles Schaufensterband unter den Zacken
    const S = face(scene, mats, [-48, -356.9], [-38.1, -391.4], 8.5), B = S.B.plain, w = 35.9; slab(B, 5, w - 5, -.2, 3.7, 0, .35, col('#15171a')); for (let i = 0; i < 9; i++) { const x = 5.4 + i * (w - 10.8) / 9; slab(S.B.warm, x + .08, x + (w - 10.8) / 9 - .08, .15, 3.3, .36, .38, col(['#8a7b52', '#6d7478', '#a08a4a'][i % 3])); if (i % 3 === 1) slab(B, x + .9, x + 1.7, .5, 1.9, .4, .44, col(['#d8b21d', '#c83c2e', '#e8e4da'][i / 3 | 0])); } slab(S.B.clear, 5.4, w - 5.4, .1, 3.35, .46, .48, col('#b9d2d6')); sign(S, 'SPORT MUSKELKATER', 9, .95, w / 2, 4.35, .3, { color: '#1a1c1f', glow: .1 });
    S.sheet(3, 2.2, 192, 141, (g) => { g.fillStyle = '#1a1c1f'; for (let i = 0; i < 4; i++) { g.save(); g.translate(30 + i * 42, 132); g.rotate(-.5); g.fillRect(0, -46 - i * 20, 20, 46 + i * 20); g.restore(); } }, w - 2.6, 1.9, .3); S.done(); L.push(S);
  }
  {  // Outlet-Halle: dunkle Front mit Vordach und Leuchtschrift, zur Strasse und zum Parkplatz
    for (const [a, b, m] of [[[-21.6, -448.4], [-8.3, -494.7], 18], [[-54.9, -458], [-21.6, -448.4], 17]]) { const S = face(scene, mats, a, b, 8.8), B = S.B.plain, x0 = m - 7, x1 = m + 7, dark = col('#1b1d20'), gold = col('#d9942a'); slab(B, x0, x1, -.3, 6.6, 0, .3, dark); slab(S.B.warm, m - 2.6, m + 2.6, 0, 3, .3, .34, col('#8f7a4c')); for (const x of [m - 2.6, m - 1.3, m, m + 1.3, m + 2.6]) slab(B, x - .05, x + .05, 0, 3, .3, .42, dark); slab(B, m - 3.6, m + 3.6, 3.3, 3.5, 0, 3, gold); slab(B, m - 3.7, m + 3.7, 3.5, 3.72, 0, 3.1, steel); for (const x of [m - 3.4, m + 3.4]) slab(B, x - .07, x + .07, -.3, 3.3, 2.7, 2.84, steel); slab(S.B.warm, m - 3.4, m + 3.4, 3.26, 3.3, 2.5, 2.8, col('#ffe09a')); sign(S, 'latzhosen', 9.4, 1.75, m, 5.1, .36, { color: '#f0efe9' }); sign(S, 'WORK IN PROZESS · OUTLET', 6.6, .42, m, 4.02, .36, { color: '#f0a63a' }); for (let i = 0; i < 2; i++) { const x = m + (i ? 5.4 : -5.4); B.box(x, -.3, 1.3, 1.5, .95, 1.1, col('#6d5a43')); const g = new THREE.IcosahedronGeometry(.62, 1); B.add(g, col('#4f7f3a'), new THREE.Matrix4().makeTranslation(x, 1.05, 1.3)); } S.done(); L.push(S); }
  }
  return L;
}

/** Rueckgabe: light(n) schaltet nachts die Fenster an. */
export function landmarks(scene, plain) {
  const glass = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .16, metalness: .25, emissive: '#ffd79a', emissiveIntensity: 0 }), clear = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: .34, roughness: .06, metalness: .3, side: THREE.DoubleSide, depthWrite: false }), warm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide, emissive: '#ffcf8f', emissiveIntensity: 0 }), dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, side: THREE.DoubleSide }), mats = { plain, glass, clear, warm };
  const L = [townhall(scene, mats), designhouse(scene, { ...mats, plain: dark }), weir(scene, mats), ...mall(scene, mats), ...outlet(scene, mats), ...places(scene, { ...mats, plain: dark })]; return { list: L, light(n) { glass.emissiveIntensity = n * .3; warm.emissiveIntensity = .12 + n * .75; for (const m of SIGNS) m.emissiveIntensity = (.12 + n * .95) * m.userData.glow; } };
}
/** Waende zum Anstossen, die es in den Gebaeudedaten nicht gibt: [x, z, halbe Breite, Hoehe]. */
export const POSTS = [[-271.9, -76.9, 2.6, 14, 2.6], [-53.02, -760.22, 0.13, 11], [-51.94, -766.42, 0.13, 11], [-59.05, -760.56, 0.2, 10], [-57.48, -760.29, 0.2, 10], [-62.8, -761.22, 0.2, 10], [-61.22, -760.94, 0.2, 10], [-64.86, -762.18, 0.2, 9], [-41.45, -754.39, 0.2, 20], [-41.26, -755.47, 0.2, 20], [-74.12, -776.9, 0.12, 8.4], [-73.45, -780.74, 0.12, 8.4], [-304, -341, 0.15, 17], [-302.1, -340.4, 0.15, 17], [-300.2, -339.8, 0.15, 17], [2185.6, -3740, 0.9, 120.2], [2183.7, -3739.4, 0.4, 121.3], [-276.3, -72.5, .1, 12], [1103.3, -541.4, 1.4, 49], [1156, -539, .15, 42], [1160.5, -539.2, .15, 42], [-185.1, -331.6, 0.18, 13], [-183.7, -351.4, 0.18, 13], [-183.9, -318.7, 0.12, 15], [-188.5, -324.7, 0.12, 15], [-191.4, -331.6, 0.12, 15], [-189.5, -353.1, 0.12, 15], [-185.6, -359.2, 0.12, 15], [-249.2, -279.7, 0.45, 12], [-255.3, -276.8, 0.45, 12], [-295.5, -290.9, 0.45, 12], [-298.5, -297.1, 0.45, 12], [-14.9, -461.7, 0.12, 13], [-13.0, -468.2, 0.12, 13], [-16.9, -460.2, 0.7, 11], [-13.9, -470.5, 0.7, 11], [-42.6, -451.6, 0.12, 13], [-36.1, -449.7, 0.12, 13], [-44.1, -453.5, 0.7, 11], [-33.7, -450.5, 0.7, 11], [-231.2, -280.9, 1, 25], [-234.3, -282.0, 1, 25], [-308.6, -308.1, 1, 25], [-311.7, -309.1, 1, 25]];
