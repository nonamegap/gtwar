// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Verkehrszeichen nach StVO, selbst gezeichnet. Dazu Schriftbilder fuer Laeden, Strassen und Ortstafeln.
import * as THREE from 'three';
const RED = '#c1121c', BLUE = '#0b4ea2', YEL = '#f7c300', INK = '#111', C = 256, N = 8, TAU = Math.PI * 2, FONT = '"DIN Condensed","DIN Alternate","Bahnschrift","Arial Narrow",Arial,sans-serif';
export const CODES = ['grau', '205', '206', '215', '220', '267', '274-10', '274-20', '274-30', '274-40', '274-50', '274-60', '274-70', '274-80', '274-100', '274-120', '274.1-30', '274.1-20', '274.2-30', '274.2-20', '282', '301', '306', '325.1', '330.1', '350', '357', '240', '241', '237', '239', '201', '222', '224', '625', '283', '314', '600', '250', '267b', 'hydrant', 'info', 'rolli'];
/** Breite und Hoehe in Metern. */
export const SIZE = { 205: [.9, .9], 206: [.78, .78], 215: [.55, .55], 220: [.9, .3], 267: [.65, .65], 301: [.9, .9], '325.1': [1, .65], '330.1': [.7, .7], 201: [1, 1], 625: [1.5, .5], 310: [1.1, .72], 311: [1.1, .72], 437: [1.25, .24], 600: [1.6, .3], hydrant: [.25, .2], info: [.8, .8], rolli: [.62, .34] };
export const size = (c) => SIZE[c] ?? [.62, .62];

function draw(g, code) {
  const circ = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(128, 128, r, 0, TAU); g.fill(); }, poly = (P, c) => { g.fillStyle = c; g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); }, rect = (x, y, w, h, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }, text = (s, x, y, px, c = INK, f = 'bold') => { g.fillStyle = c; g.font = `${f} ${px}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y); };
  const line = (P, w, c, cap = 'butt') => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = cap; g.lineJoin = 'round'; g.beginPath(); P.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }, disc = (c) => { circ(126, '#fff'); circ(121, c); }, ban = () => { circ(126, '#fff'); circ(122, RED); circ(94, '#fff'); };
  const man = (x, y, s, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, 11 * s, 0, TAU); g.fill(); line([[x, y + 14 * s], [x - 2 * s, y + 52 * s]], 20 * s, c, 'round'); line([[x - 2 * s, y + 52 * s], [x - 16 * s, y + 96 * s]], 10 * s, c, 'round'); line([[x, y + 52 * s], [x + 16 * s, y + 96 * s]], 10 * s, c, 'round'); line([[x - 4 * s, y + 20 * s], [x - 24 * s, y + 48 * s]], 8 * s, c, 'round'); line([[x + 4 * s, y + 20 * s], [x + 24 * s, y + 46 * s]], 8 * s, c, 'round'); };
  const bike = (x, y, s, c) => { g.strokeStyle = c; g.lineWidth = 6 * s; for (const d of [-32, 32]) { g.beginPath(); g.arc(x + d * s, y, 21 * s, 0, TAU); g.stroke(); } line([[x - 32 * s, y], [x - 14 * s, y - 34 * s], [x + 20 * s, y - 34 * s], [x, y], [x - 32 * s, y]], 6 * s, c); line([[x, y], [x - 18 * s, y - 46 * s]], 6 * s, c); line([[x + 32 * s, y], [x + 16 * s, y - 50 * s], [x + 30 * s, y - 52 * s]], 6 * s, c); }, arrow = (x, y, a, l, c, w = 22) => { g.save(); g.translate(x, y); g.rotate(a); rect(-w / 2, -l / 2 + w, w, l - w, c); poly([[0, -l / 2 - w * .6], [w * 1.5, -l / 2 + w * 1.5], [-w * 1.5, -l / 2 + w * 1.5]], c); g.restore(); }; const [k, v] = code.split('-');
  switch (k) {
    case 'grau': rect(0, 0, C, C, '#8c9296'); break;
    case '205': poly([[4, 18], [252, 18], [128, 236]], '#fff'); poly([[12, 23], [244, 23], [128, 227]], RED); poly([[56, 48], [200, 48], [128, 175]], '#fff'); break;
    case '206': { const P = (r) => [...Array(8)].map((_, i) => [128 + r * Math.cos((i + .5) * TAU / 8), 128 + r * Math.sin((i + .5) * TAU / 8)]); poly(P(136), '#fff'); poly(P(128), RED); text('STOP', 128, 134, 112, '#fff'); break; }
    case '215': disc(BLUE); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 - 1.2; g.strokeStyle = '#fff'; g.lineWidth = 21; g.beginPath(); g.arc(128, 128, 62, a + 1.35, a, true); g.stroke(); const x = 128 + 62 * Math.cos(a), y = 128 + 62 * Math.sin(a); g.save(); g.translate(x, y); g.rotate(a); poly([[-28, 4], [28, 4], [0, -36]], '#fff'); g.restore(); } break;
    case '220': rect(0, 0, C, C, '#fff'); g.save(); g.scale(1, 3); rect(4, 2, 248, 81, BLUE, 4); poly([[14, 28], [180, 28], [180, 8], [246, 43], [180, 78], [180, 58], [14, 58]], '#fff'); g.fillStyle = BLUE; g.font = `bold 24px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Einbahnstraße', 100, 44); g.restore(); break;
    case '267': circ(126, '#fff'); circ(121, RED); rect(36, 100, 184, 56, '#fff'); break;
    case '274': ban(); text(v, 128, 140, v.length > 2 ? 120 : 150); break;
    case '274.1': case '274.2': rect(0, 0, C, C, '#fff', 8); g.save(); g.translate(128, 104); g.scale(.72, .72); g.translate(-128, -128); if (k === '274.1') ban(); else { circ(122, '#aaa'); circ(94, '#fff'); } text(v, 128, 140, 150, k === '274.1' ? INK : '#999'); g.restore(); text('ZONE', 128, 225, 58, k === '274.1' ? INK : '#999'); if (k === '274.2') for (let i = -2; i < 3; i++) line([[20 + i * 12, 236 + i * 12], [236 + i * 12, 20 + i * 12]], 5, INK); break;
    case '282': circ(126, '#fff'); g.strokeStyle = '#777'; g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 122, 0, TAU); g.stroke(); for (let i = -2; i < 3; i++) line([[50 + i * 13, 206 + i * 13], [206 + i * 13, 50 + i * 13]], 6, INK); break;
    case '301': poly([[128, 18], [252, 236], [4, 236]], '#fff'); poly([[128, 28], [244, 231], [12, 231]], RED); poly([[128, 80], [201, 206], [55, 206]], '#fff'); rect(117, 118, 22, 82, INK); poly([[128, 98], [148, 128], [108, 128]], INK); rect(84, 156, 88, 13, INK); break;
    case '306': poly([[128, 2], [254, 128], [128, 254], [2, 128]], '#fff'); poly([[128, 9], [247, 128], [128, 247], [9, 128]], INK); poly([[128, 14], [242, 128], [128, 242], [14, 128]], '#fff'); poly([[128, 54], [202, 128], [128, 202], [54, 128]], YEL); break;
    case '325.1': rect(0, 0, C, C, '#fff'); g.save(); g.scale(1, 1.54); rect(5, 4, 246, 158, BLUE, 6); poly([[150, 70], [195, 34], [240, 70]], '#fff'); rect(160, 68, 72, 56, '#fff'); rect(188, 92, 16, 32, BLUE); man(60, 34, .9, '#fff'); man(112, 68, .55, '#fff'); g.beginPath(); g.fillStyle = '#fff'; g.arc(140, 116, 8, 0, TAU); g.fill(); rect(20, 134, 60, 18, '#fff', 8); g.restore(); break;
    case '330.1': rect(0, 0, C, C, '#fff', 8); rect(5, 5, 246, 246, BLUE, 8); poly([[84, 236], [112, 30], [122, 30], [120, 236]], '#fff'); poly([[172, 236], [144, 30], [134, 30], [136, 236]], '#fff'); rect(44, 92, 168, 18, '#fff'); rect(56, 92, 14, 40, '#fff'); rect(186, 92, 14, 40, '#fff'); break;
    case '350': rect(0, 0, C, C, '#fff', 8); rect(5, 5, 246, 246, BLUE, 8); poly([[128, 28], [232, 218], [24, 218]], '#fff'); for (let i = 0; i < 5; i++) rect(58 + i * 31, 184, 16, 30, INK); man(128, 84, .92, INK); break;
    case '357': rect(0, 0, C, C, '#fff', 8); rect(5, 5, 246, 246, BLUE, 8); rect(108, 84, 40, 156, '#fff'); rect(62, 42, 132, 42, RED); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(62, 42, 132, 42); break;
    case '237': disc(BLUE); bike(128, 150, 1.45, '#fff'); break;
    case '239': disc(BLUE); man(112, 52, 1.2, '#fff'); man(168, 104, .7, '#fff'); break;
    case '240': disc(BLUE); man(112, 34, .72, '#fff'); man(150, 54, .5, '#fff'); rect(24, 126, 208, 8, '#fff'); bike(128, 192, .92, '#fff'); break;
    case '241': disc(BLUE); rect(124, 14, 8, 228, '#fff'); bike(74, 140, .74, '#fff'); man(182, 78, .92, '#fff'); break;
    case '201': g.save(); g.translate(128, 128); for (const s of [1, -1]) { g.save(); g.rotate(s * .62); rect(-126, -19, 252, 38, '#fff'); rect(-126, -19, 46, 38, RED); rect(80, -19, 46, 38, RED); g.restore(); } g.restore(); break;
    case '222': disc(BLUE); arrow(128, 128, Math.PI * .75, 150, '#fff', 30); break;
    case '224': circ(126, YEL); circ(116, '#0a7a3c'); circ(94, YEL); text('H', 128, 137, 170, '#0a7a3c'); break;
    case '625': rect(0, 0, C, C, '#fff'); for (let i = 0; i < 3; i++) { const x = 14 + i * 82; poly([[x, 0], [x + 38, 0], [x + 76, 128], [x + 38, 256], [x, 256], [x + 38, 128]], RED); } break;
    case '283': circ(126, '#fff'); circ(122, RED); circ(96, BLUE); line([[56, 56], [200, 200]], 24, RED); line([[200, 56], [56, 200]], 24, RED); break;
    case 'rolli': rect(0, 0, C, C, '#fff', 6); g.save(); g.scale(1, 1.82); g.strokeStyle = g.fillStyle = INK; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.arc(112, 22, 10, 0, 7); g.fill(); g.beginPath(); g.moveTo(112, 40); g.lineTo(116, 78); g.lineTo(152, 78); g.lineTo(166, 112); g.lineTo(182, 108); g.moveTo(114, 56); g.lineTo(146, 56); g.stroke(); g.beginPath(); g.arc(122, 92, 30, .5, 4.1); g.stroke(); g.restore(); break;
    case '314': rect(0, 0, C, C, '#fff', 8); rect(5, 5, 246, 246, BLUE, 8); text('P', 128, 142, 220, '#fff'); break;
    case '600': rect(0, 0, C, C, '#fff'); for (let i = 0; i < 3; i++) rect(i * 102, 0, 51, C, RED); break;
    case '250': ban(); break;
    case 'hydrant': rect(0, 0, C, C, RED); rect(16, 20, 224, 216, '#fff'); text('H 100', 128, 80, 80); rect(118, 120, 20, 100, INK); rect(40, 160, 176, 20, INK); break;
    case 'info': rect(0, 0, C, C, '#2e6b3c', 10); text('i', 128, 140, 210, '#fff', 'italic bold'); break;
  }
}
let atlas; const back = (m, lit = 0) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\nif(!gl_FrontFacing)diffuseColor.rgb=vec3(.42,.44,.45);`); }; return m; };
export const texture = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
export function signMaterial() { if (atlas) return atlas; const cv = document.createElement('canvas'); cv.width = cv.height = C * N; const g = cv.getContext('2d'); CODES.forEach((c, i) => { g.save(); g.translate(i % N * C, Math.floor(i / N) * C); g.beginPath(); g.rect(0, 0, C, C); g.clip(); draw(g, c); g.restore(); }); return atlas = back(new THREE.MeshStandardMaterial({ map: texture(cv), alphaTest: .5, side: THREE.DoubleSide, roughness: .55 })); }
export const cell = (code) => { const i = Math.max(0, CODES.indexOf(code)), e = .003; return [i % N / N + e, 1 - (Math.floor(i / N) + 1) / N + e, (i % N + 1) / N - e, 1 - Math.floor(i / N) / N - e]; };

/** Sammelt bemalte Rechtecke; mark() merkt sich Abschnitte, die spaeter umkippen koennen. */
export class Panels {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  get count() { return this.p.length / 3; }
  /** Rechteck: Mitte c, Richtung r nach rechts (Betrachter), Breite, Hoehe, Ausschnitt [u0, v0, u1, v1]. */
  face(c, r, w, h, [u0, v0, u1, v1], nor) { const o = this.count, [x, y, z] = c, [rx, rz] = r, a = w / 2, b = h / 2; for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.p.push(x + rx * a * s, y + b * t, z + rz * a * s); this.n.push(...(nor ?? [-rz, 0, rx])); } this.u.push(u0, v0, u1, v0, u1, v1, u0, v1); this.i.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  pole(x, y, z, h, r = .035) { const g = cell('grau'); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) this.face([x - b * r, y + h / 2, z + a * r], [a, b], r * 2, h, g); }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); return g; }
}

/** Sammelbild fuer Schriften einer Kachel. add() gibt den Bildausschnitt zurueck, sobald pack() lief. */
export class Letters {
  constructor() { this.L = []; } add(w, h, paint) { const o = { w, h, paint, uv: null }; this.L.push(o); return o; }
  pack(W = 2048) { let x = 0, y = 0, row = 0; const S = this.L.slice().sort((a, b) => b.h - a.h); for (const o of S) { if (x + o.w > W) { x = 0; y += row; row = 0; } o.x = x; o.y = y; x += o.w; row = Math.max(row, o.h); } const H = THREE.MathUtils.ceilPowerOfTwo(Math.max(64, y + row)); this.W = W; this.H = H; for (const o of S) o.uv = [(o.x + 1) / W, 1 - (o.y + o.h - 1) / H, (o.x + o.w - 1) / W, 1 - (o.y + 1) / H]; }
  material() { const cv = document.createElement('canvas'); cv.width = this.W; cv.height = this.H; const g = cv.getContext('2d'); for (const o of this.L) { g.save(); g.translate(o.x, o.y); g.beginPath(); g.rect(0, 0, o.w, o.h); g.clip(); o.paint(g, o.w, o.h); g.restore(); } return back(new THREE.MeshStandardMaterial({ map: texture(cv), side: THREE.DoubleSide, roughness: .6 })); }
}
export const fit = (g, s, w, px, font) => { g.font = font.replace('$', px); const m = g.measureText(s).width; if (m > w) g.font = font.replace('$', Math.floor(px * w / m)); };
/** Strassenname (Zeichen 437) und Ortstafel (310, 311). */
export const street = (name) => (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.fillStyle = BLUE; g.fillRect(3, 3, w - 6, h - 6); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, name, w - 24, h * .66, `bold $px ${FONT}`); g.fillText(name, w / 2, h * .54); };
/** Ortstafeln wie im jeweiligen Land: Schweiz blau mit weisser Schrift, Frankreich weiss mit rotem Rand, Deutschland gelb. */
const ABROAD = { Basel: 'CH', Riehen: 'CH', 'Kleinhüningen': 'CH', Huningue: 'FR', 'Saint-Louis': 'FR', 'Village-Neuf': 'FR' };
export const land = (name) => ABROAD[name] ?? 'DE';
/** Tafelgroesse in Metern je Land. */
export const plate = (name) => ({ CH: [1.5, .62], FR: [1.7, .56], DE: size('310') })[land(name)];
export const town = (name, end) => ({ CH: swiss, FR: french, DE: german })[land(name)](name, end);
const round = (g, x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
/** Durchgestrichen: das Ortsende. */
const strike = (g, w, h, d, lw, c, edge) => { g.lineCap = 'butt'; for (const [k, a] of [[edge, lw * 1.5], [c, lw]]) { if (!k) continue; g.strokeStyle = k; g.lineWidth = a; g.beginPath(); g.moveTo(d, h - d); g.lineTo(w - d, d); g.stroke(); } };
const line = (g, s, w, y, px, bold, max) => { g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, s, max, px, `${bold ? 'bold ' : ''}$px ${FONT}`); g.fillText(s, w / 2, y); };
const swiss = (name, end) => (g, w, h) => { g.fillStyle = '#e9ebec'; g.fillRect(0, 0, w, h); round(g, 0, 0, w, h, 10, '#fff'); round(g, 7, 7, w - 14, h - 14, 6, '#1c4f9c'); g.fillStyle = '#fff'; line(g, name, w, h * .53, h * .5, true, w - 60); if (end) strike(g, w, h, 12, h * .085, RED, '#fff'); };
const french = (name, end) => (g, w, h) => { g.fillStyle = '#e9ebec'; g.fillRect(0, 0, w, h); round(g, 0, 0, w, h, 12, '#fff'); round(g, 4, 4, w - 8, h - 8, 10, RED); round(g, 17, 17, w - 34, h - 34, 4, '#fff'); g.fillStyle = INK; line(g, name, w, h * .53, h * .44, true, w - 80); if (end) strike(g, w, h, 16, h * .1, RED); };
const PART = new Set(['Haltingen', 'Ötlingen', 'Märkt', 'Friedlingen', 'Palmrain', 'Leopoldshöhe', 'Otterbach']);
const german = (raw, end) => (g, w, h) => {
  const [a, b] = raw.split('-'), name = raw === 'Binzen Haltingen' ? 'Binzen' : a, sub = b ? `Stadtteil ${b}` : PART.has(name) ? 'Stadt Weil am Rhein' : ''; g.fillStyle = '#d9b400'; g.fillRect(0, 0, w, h); round(g, 0, 0, w, h, 14, YEL); round(g, 5, 5, w - 10, h - 10, 11, INK); round(g, 11, 11, w - 22, h - 22, 8, YEL); g.fillStyle = INK;
  if (end) { line(g, name, w, h * .5, h * .3, true, w - 56); strike(g, w, h, 18, h * .065, RED); return; }
  line(g, name, w, h * (sub ? .29 : .35), h * .27, true, w - 50); if (sub) line(g, sub, w, h * .53, h * .135, false, w - 50); line(g, 'Landkreis Lörrach', w, h * (sub ? .72 : .64), h * .135, false, w - 50);
};
