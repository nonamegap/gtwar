// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Kennzeichen: alle Schilder liegen auf einem Bild (5 x 24 Felder). Ein Wagen kennt nur seine Feldnummer.
import * as THREE from 'three';
const COLS = 5, ROWS = 24, W = 384, H = 84, { floor, random, PI } = Math;
let seed = 79; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, int = (a, b) => a + floor(rnd() * (b - a + 1)), of = (L) => L[floor(rnd() * L.length)], many = (n, f) => [...Array(n)].map(f);
const ABC = 'ABCDEFGHKLMNPRSTUVWXYZ', BAD = new Set(['HJ', 'KZ', 'NS', 'SA', 'SS', 'SD', 'AH', 'HH']), pair = () => { let s; do s = of(ABC) + of(ABC); while (BAD.has(s)); return s; };
/** Deutsches Schild; das Loerracher LÖ kommt mit kurzen und langen Nummern, als E-, H- und Saisonkennzeichen vor. */
const de = (k, i) => { const v = i % 8, r = v === 1 ? `${pair()} ${int(10, 99)}E` : v === 3 ? `${of(ABC)} ${int(10, 99)}H` : v === 5 ? `${of(ABC)} ${int(1000, 9999)}` : v === 6 ? `${pair()} ${int(1, 9)}` : `${pair()} ${int(100, v % 2 ? 9999 : 999)}`; return { n: 'D', k, r, term: v === 2 || v === 7 ? of([['04', '10'], ['03', '11'], ['05', '09']]) : null, tuv: int(0, 2) }; };
const fr = () => { const l = () => of('ABCDEFGHJKLMNPQRSTVWXYZ'), p = () => { let s; do s = l() + l(); while (BAD.has(s)); return s; }; return { n: 'F', r: `${p()}-${int(100, 999)}-${p()}`, k: rnd() < .86 ? '68' : of(['67', '90', '25']) }; };
const ch = (k) => ({ n: 'CH', k, r: k === 'BS' ? `${int(12, 199)} ${int(100, 999)}` : `${int(14, 389)} ${int(100, 999)}` });
/** Feld 0 gehoert dir. */
export const PLATES = [{ n: 'D', k: 'LÖ', r: 'GT 79', tuv: 1 }, ...many(41, (_, i) => de('LÖ', i)), ...['FR', 'FR', 'FR', 'FR', 'WT', 'WT', 'WT', 'EM', 'EM', 'OG', 'S', 'KA', 'VS', 'TUT'].map((k) => de(k, 4)), ...['BS', 'BL', 'AG', 'SO', 'ZH', 'BE'].flatMap((k, i) => many([15, 12, 8, 2, 2, 1][i], () => ch(k))), ...many(24, fr)];
const SPAN = { D: [1, 55], CH: [56, 95], F: [96, 119] }, MIX = { FR: { F: 74, D: 14, CH: 12 }, CH: { CH: 72, D: 19, F: 9 }, DE: { D: 63, CH: 22, F: 15 } };
/** Feldnummer passend zur Gegend; r und s sind Zufallszahlen 0..1. */
export function pickPlate(land, r = random(), s = random()) { const M = MIX[land] ?? MIX.DE; let v = r * 100; for (const [n, w] of Object.entries(M)) if ((v -= w) < 0) { const [a, b] = SPAN[n]; return a + floor(s * (b - a + 1)); } return 1; }
export const nation = (i) => PLATES[i]?.n ?? 'D';

const shield = (x, X, Y, w, h) => { x.beginPath(); x.moveTo(X, Y); x.lineTo(X + w, Y); x.lineTo(X + w, Y + h * .55); x.quadraticCurveTo(X + w, Y + h * .85, X + w / 2, Y + h); x.quadraticCurveTo(X, Y + h * .85, X, Y + h * .55); x.closePath(); };
const staff = (x, X, Y, c) => { x.strokeStyle = x.fillStyle = c; x.lineWidth = 5; x.beginPath(); x.moveTo(X + 24, Y + 62); x.lineTo(X + 24, Y + 26); x.arc(X + 29, Y + 18, 8, PI * .9, PI * 2.4); x.stroke(); for (const d of [-9, 0, 9]) { x.beginPath(); x.moveTo(X + 24 + d - 4, Y + 46); x.lineTo(X + 24 + d + 4, Y + 46); x.lineTo(X + 24 + d, Y + 60); x.fill(); } };
const ARMS = {
  CH(x, X, Y, w, h) { x.fillStyle = '#d5121e'; x.fillRect(X, Y, w, h); x.fillStyle = '#fff'; x.fillRect(X + w / 2 - 5, Y + 14, 10, 38); x.fillRect(X + w / 2 - 19, Y + 28, 38, 10); },
  BS(x, X, Y) { staff(x, X, Y, '#111'); }, BL(x, X, Y) { staff(x, X, Y, '#c8141e'); for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(X + (i % 2 ? 41 : 7), Y + 12 + floor(i / 2) * 12, 3, 0, 7); x.fill(); } },
  AG(x, X, Y, w, h) { x.fillStyle = '#111'; x.fillRect(X, Y, w / 2, h); x.fillStyle = '#1464b4'; x.fillRect(X + w / 2, Y, w / 2, h); x.strokeStyle = '#fff'; x.lineWidth = 4; for (const y of [18, 30, 42]) { x.beginPath(); x.moveTo(X, Y + y); x.quadraticCurveTo(X + 6, Y + y - 6, X + 12, Y + y); x.quadraticCurveTo(X + 18, Y + y + 6, X + 24, Y + y); x.stroke(); } x.fillStyle = '#fff'; for (const [a, b] of [[31, 16], [41, 28], [31, 40]]) { x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 2.4 : 6, t = i * PI / 5 - PI / 2; x.lineTo(X + a + Math.cos(t) * r, Y + b + Math.sin(t) * r); } x.fill(); } },
  SO(x, X, Y, w, h) { x.fillStyle = '#d5121e'; x.fillRect(X, Y, w, h / 2); }, ZH(x, X, Y, w, h) { x.fillStyle = '#1b6fc0'; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + w, Y + h); x.lineTo(X, Y + h); x.fill(); },
  BE(x, X, Y, w, h) { x.fillStyle = '#d5121e'; x.fillRect(X, Y, w, h); x.strokeStyle = '#f5c518'; x.lineWidth = 17; x.beginPath(); x.moveTo(X - 4, Y + 58); x.lineTo(X + w + 4, Y + 8); x.stroke(); x.fillStyle = '#111'; x.beginPath(); x.ellipse(X + 24, Y + 33, 13, 6, -.75, 0, 7); x.fill(); },
};
const arms = (x, k, X, Y) => { x.save(); shield(x, X, Y, 48, 68); x.fillStyle = '#fff'; x.fill(); x.clip(); ARMS[k]?.(x, X, Y, 48, 68); x.restore(); shield(x, X, Y, 48, 68); x.strokeStyle = '#111'; x.lineWidth = 2.5; x.stroke(); };
/** Zeichnet ein Schild auf 512 x 112 Einheiten. */
export function drawPlate(x, p) {
  const FONT = '"DIN Alternate","Arial Narrow",Arial'; x.fillStyle = '#fbfaf5'; x.fillRect(0, 0, 512, 112); x.strokeStyle = '#111'; x.lineWidth = 5; x.strokeRect(3, 3, 506, 106); x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  const euro = (X, t) => { x.fillStyle = '#0b3f94'; x.fillRect(X, 6, 46, 100); x.fillStyle = '#ffd21e'; for (let i = 0; i < 12; i++) x.fillRect(X + 21 + Math.cos(i * PI / 6) * 13, 31 + Math.sin(i * PI / 6) * 13, 4, 4); x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = 'bold 34px Arial'; x.fillText(t, X + 23, 94); x.textAlign = 'left'; };
  if (p.n === 'CH') { arms(x, 'CH', 14, 22); arms(x, p.k, 450, 22); x.fillStyle = '#111'; x.font = `bold 86px ${FONT}`; x.textAlign = 'center'; x.fillText(`${p.k}·${p.r}`, 256, 87, 364); return; }
  if (p.n === 'F') { euro(6, 'F'); x.fillStyle = '#0b3f94'; x.fillRect(460, 6, 46, 100); x.fillStyle = '#e8b923'; x.fillRect(472, 18, 22, 28); x.fillStyle = '#c8141e'; x.fillRect(476, 22, 14, 20); x.fillStyle = '#fff'; x.font = 'bold 32px Arial'; x.textAlign = 'center'; x.fillText(p.k, 483, 94); x.fillStyle = '#111'; x.font = `bold 86px ${FONT}`; x.fillText(p.r, 256, 87, 386); return; }
  euro(6, 'D'); x.fillStyle = '#111'; x.font = `bold 92px ${FONT}`; const a = x.measureText(p.k).width, b = x.measureText(p.r).width, room = p.term ? 392 : 440, all = a + 50 + b, s = Math.min(1, room / all), x0 = 58 + (room - all * s) / 2;
  x.save(); x.translate(x0, 0); x.scale(s, 1); x.fillText(p.k, 0, 89); x.fillText(p.r, a + 50, 89); x.fillStyle = ['#3f9c46', '#e07a1c', '#2f7ec4'][p.tuv ?? 0]; x.beginPath(); x.arc(a + 25, 36, 13, 0, 7); x.fill(); x.fillStyle = '#b9bec2'; x.beginPath(); x.arc(a + 25, 74, 15, 0, 7); x.fill(); x.fillStyle = '#7c868c'; x.beginPath(); x.arc(a + 25, 74, 6, 0, 7); x.fill(); x.restore();
  if (p.term) { x.fillStyle = '#111'; x.font = `bold 40px ${FONT}`; x.textAlign = 'center'; x.fillText(p.term[0], 480, 50); x.fillRect(461, 56, 38, 4); x.fillText(p.term[1], 480, 94); }
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, asTexture = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
let mat = null;
/** Gemeinsames Material; das Feld kommt je Instanz aus dem Attribut cell. */
function material() {
  if (mat) return mat; const c = canvas(COLS * W, ROWS * H), x = c.getContext('2d'); PLATES.forEach((p, i) => { x.save(); x.beginPath(); x.rect(i % COLS * W, floor(i / COLS) * H, W, H); x.clip(); x.translate(i % COLS * W, floor(i / COLS) * H); x.scale(W / 512, H / 112); drawPlate(x, p); x.restore(); });
  mat = new THREE.MeshStandardMaterial({ map: asTexture(c), roughness: .5 }); mat.onBeforeCompile = (s) => { s.vertexShader = 'attribute float cell;\n' + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n vMapUv = vec2((mod(cell, ${COLS}.) + uv.x) / ${COLS}., 1. - (floor(cell / ${COLS}. + .001) + 1. - uv.y) / ${ROWS}.);`); }; return mat;
}
export function plateMesh(n) { const g = new THREE.PlaneGeometry(.51, .108); g.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); const m = new THREE.InstancedMesh(g, material(), n); m.receiveShadow = true; return m; }
/** Scharfes Schild fuer deinen Wagen. */
export function bigPlate() { const c = canvas(1024, 224), x = c.getContext('2d'), t = asTexture(c), m = new THREE.MeshStandardMaterial({ map: t, roughness: .5 }); return { m, set(i) { x.setTransform(2, 0, 0, 2, 0, 0); drawPlate(x, PLATES[i] ?? PLATES[0]); t.needsUpdate = true; } }; }
