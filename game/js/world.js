// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Laedt Kacheln, stellt sie dar und beantwortet die Fragen der Physik: Wie hoch ist der Boden, wo steht eine Wand?
import * as THREE from 'three';
import { groundMaterial, houseMaterial, snowy } from './materials.js';
import { Build, col } from './geo.js';
import { furnish } from './detail.js';
import { Border } from './border.js';
import { Garage } from './garage.js';
import { Tunnel } from './tunnel.js';
import { vines } from './reben.js';
/** Kartendatei lesen. Auf GitHub Pages liegt sie gzip-gepackt (.github/workflows/pages.yml), lokal ungepackt. */
const unpack = async (r) => { const b = await r.arrayBuffer(), h = new Uint8Array(b, 0, Math.min(2, b.byteLength)); return h[0] === 31 && h[1] === 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; };

const HASH = 8, WATER = 5, TYPES = { f4: Float32Array, u4: Uint32Array, u2: Uint16Array, u1: Uint8Array, i1: Int8Array };
const key = (i, j) => i * 100003 + j;

/** Baeume unter dieser Groesse knicken um, groessere bleiben ein Hindernis. */
const SAPLING = .82, tilt = new THREE.Matrix4(), axis = new THREE.Vector3(), back = new THREE.Matrix4();
function sapling(m, k, x, y, z) {
  let org = null; const l = { x, y, z, fall: 0, v: 0, axis: 0, soft: false, tree: true, pose() { if (!org) m.getMatrixAt(k, org = new THREE.Matrix4()); tilt.makeRotationAxis(axis.set(Math.cos(l.axis), 0, Math.sin(l.axis)), l.fall).premultiply(back.makeTranslation(x, y, z)).multiply(back.makeTranslation(-x, -y, -z)).multiply(org); m.setMatrixAt(k, tilt); m.instanceMatrix.needsUpdate = true; } }; return l;
}
/** Lichtfleck einer Laterne: laenglich vor dem Mast auf der Strasse, hinter dem Mast bleibt es dunkel. */
function pool() {
  const p = [], c = [], I = [], n = 28, R = [0, .3, .55, .78, 1], K = [1, .8, .42, .13, 0], fz = 2.6; R.forEach((r, j) => { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, f = Math.cos(a), x = Math.sin(a) * 6.4 * (1 + .12 * f) * r, z = fz + f * (f > 0 ? 8.4 : 2.5) * r; p.push(x, .16, z); c.push(K[j], K[j] * .68, K[j] * .34); if (j) { const q = (i + 1) % n, A = (j - 1) * n; I.push(A + i, A + n + i, A + q, A + q, A + n + i, A + n + q); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(I); return g;
}

export class World {
  constructor(scene, index) { this.scene = scene; this.index = index; this.tiles = new Map(); this.hit = { y: 0, cls: 0, deck: false, water: false }; this.ground = groundMaterial(); this.house = houseMaterial(); this.far = new Map(); this.atlas = new Map(); this.queue = []; this.plain = snowy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })); this.lampMat = new THREE.MeshBasicMaterial({ toneMapped: false }); this.poolMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, fog: false }); this.slick = 1; this.neon = new THREE.MeshBasicMaterial({ vertexColors: true }); this.glass = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.3, roughness: 0.05, envMapIntensity: 2.2, depthWrite: false }); }
  nameAt(x, z) { return `${Math.floor((x + this.index.origin[0]) / 1000)}_${Math.floor((this.index.origin[1] - z) / 1000)}`; }
  tileAt(x, z) { const t = this.last; if (t && x >= t.x0 && x < t.x0 + 1000 && z <= t.z1 && z > t.z1 - 1000) return t; const n = this.tiles.get(this.nameAt(x, z)); return n?.ready ? (this.last = n) : null; }
  /** Ferne Welt: vereinfachte Fassung aller Kacheln, dazu der Nebel am Rand. Bleibt immer geladen. */
  async horizon() {
    const mat = this.farMat = snowy(new THREE.MeshLambertMaterial({ vertexColors: true }));
    await Promise.all(this.index.tiles.map(async (name) => {
      const [atlas, m, buf] = await Promise.all([fetch(`tiles/${name}/map.json`).then((r) => r.json()), fetch(`tiles/${name}/far.json`).then((r) => r.json()), fetch(`tiles/${name}/far.bin`).then(unpack)]), A = (n) => { const [o, l, t] = m.parts[n]; return new TYPES[t](buf, o, l); }, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(A('pos'), 3)); g.setAttribute('normal', new THREE.BufferAttribute(A('nor'), 3, true)); g.setAttribute('color', new THREE.BufferAttribute(linear(A('col')), 3)); g.setIndex(new THREE.BufferAttribute(A('idx'), 1));
      const mesh = new THREE.Mesh(g, mat), H = A('height'), n = m.n; mesh.matrixAutoUpdate = false; this.scene.add(mesh); const at = (x, z) => { const i = Math.min(n - 1, Math.max(0, Math.round((x - m.x0) / 10))), j = Math.min(n - 1, Math.max(0, Math.round((m.z1 - z) / 10))); return H[j * n + i]; }; const raw = A('col'), wet = (x, z) => { const i = Math.min(n - 1, Math.max(0, Math.round((x - m.x0) / 10))), j = Math.min(n - 1, Math.max(0, Math.round((m.z1 - z) / 10))), k = (j * n + i) * 3; return raw[k] === 44 && raw[k + 1] === 138; }; this.atlas.set(name, atlas); this.far.set(name, { mesh, at, wet, x0: m.x0, z1: m.z1 });
    }));
    this.border = new Border(this.scene, this.far);
  }
  /** Haelt die Kacheln im Umkreis geladen und raeumt ferne weg. hurry: ohne Pausen (nur beim Start). */
  async stream(x, z, hurry = false, REACH = 420) {
    this.border?.update(x, z);
    const jobs = []; if (this.busy && !hurry) return;
    for (const name of this.index.tiles) {
      const f = this.far.get(name), d = Math.hypot(Math.max(f.x0 - x, 0, x - f.x0 - 1000), Math.max(f.z1 - 1000 - z, 0, z - f.z1)), t = this.tiles.get(name);
      if (d < REACH && !t) jobs.push([d, name]); else if (d > REACH + 350 && t?.ready && !this.pins?.some((p) => Math.hypot(Math.max(f.x0 - p.x, 0, p.x - f.x0 - 1000), Math.max(f.z1 - 1000 - p.z, 0, p.z - f.z1)) < 140)) { this.tiles.delete(name); this.queue = this.queue.filter((q) => q.tile !== t); if (this.last === t) this.last = null; f.mesh.visible = true; t.dispose(); }
    }
    this.busy = true; try { for (const [, name] of jobs.sort((a, b) => a[0] - b[0])) { this.tiles.set(name, { ready: false }); try { const t = await loadTile(this, name, hurry ? async () => {} : breathe); this.tiles.set(name, t); for (const mesh of t.group.children) this.queue.push({ tile: t, mesh }); this.queue.push({ tile: t, done: () => { this.far.get(name).mesh.visible = false; } }); } catch (e) { this.tiles.delete(name); throw e; } } } finally { this.busy = false; }
  }
  /** Zeigt fertige Kacheln Stueck fuer Stueck, damit kein Bild lange dauert. */
  reveal(all = false) { let n = 0; while (this.queue.length && (all || n < 1)) { const q = this.queue.shift(); if (q.done) q.done(); else { q.mesh.visible = true; n++; } } }
  /** Hoechste Flaeche unter (x, z), die nicht mehr als einen Schritt ueber y liegt. */
  at(x, z, y = 1e9) {
    const h = this.hit, t = this.tileAt(x, z); h.deck = h.water = false; if (!t) { h.y = this.far.get(this.nameAt(x, z))?.at(x, z) ?? -50; h.cls = 0; return h; }
    h.cls = t.surfaceAt(x, z); h.y = t.heightAt(x, z) + (h.cls === 2 ? t.kerb : 0); if (h.cls === WATER) h.water = true;
    for (const t2 of this.tiles.values()) if (t2.ready && x > t2.x0 - 12 && x < t2.x0 + 1012 && z < t2.z1 + 12 && z > t2.z1 - 1012) for (const d of t2.decks) { if (x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue; const v = d.at(x, z); if (v !== null && v < y + 0.9 && v > h.y - 0.3) { h.y = v; h.cls = 1; h.deck = true; h.water = false; } }
    for (const g of t.garages) { const v = g.at(x, z, y + .9); if (v !== null) { h.y = v; h.cls = 1; h.deck = true; h.water = false; } }
    return h;
  }
  /** Steckt der Punkt im dichten Randnebel? Dort kommen und gehen Verkehr und Passanten. */
  misty(x, z) { return this.border?.hidden(x, z) ?? false; }
  /** Land an einem Punkt: 'FR', 'CH' oder sonst Deutschland. */
  land(x, z) { for (const d of this.index.districts ?? []) if (d.land && d.rings.some((L) => { let on = false; for (let i = 0, j = L.length - 2; i < L.length; j = i, i += 2) if ((L[i + 1] > z) !== (L[j + 1] > z) && x < (L[j] - L[i]) * (z - L[i + 1]) / (L[j + 1] - L[i + 1]) + L[i]) on = !on; return on; })) return d.land; return 'DE'; }
  /** Deckenhoehe, wenn der Punkt in einer Tiefgarage liegt, sonst null. */
  roof(x, z, y) { for (const g of this.tileAt(x, z)?.garages ?? []) { const v = g.roof(x, z, y); if (v !== null) return v; } return null; }
  /** Ruft fn(nx, nz, tiefe) fuer jede Wand, in der ein Kreis steckt. */
  touch(x, z, r, lo, hi, fn) {
    const i0 = Math.floor((x - r - 1) / HASH), i1 = Math.floor((x + r + 1) / HASH), j0 = Math.floor((z - r - 1) / HASH), j1 = Math.floor((z + r + 1) / HASH);
    for (const t of this.tiles.values()) { if (!t.ready) continue; const W = t.walls; t.stamp++;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const L = t.hash.get(key(i, j)); if (!L) continue;
        for (const k of L) { if (t.seen[k] === t.stamp) continue; t.seen[k] = t.stamp; const o = k * 7; if (hi < W[o + 4] || lo > W[o + 5]) continue; const ax = W[o], az = W[o + 1], bx = W[o + 2] - ax, bz = W[o + 3] - az, l2 = bx * bx + bz * bz, s = l2 ? Math.min(1, Math.max(0, ((x - ax) * bx + (z - az) * bz) / l2)) : 0, dx = x - ax - bx * s, dz = z - az - bz * s, d = Math.hypot(dx, dz), R = r + W[o + 6]; if (d < R && d > 1e-5) fn(dx / d, dz / d, R - d); } } }
  }
  /** Freie Sicht von a nach b: Anteil der Strecke bis zur ersten Wand (1 = frei). */
  sight(ax, ay, az, bx, by, bz) {
    let best = 1; const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5);
    for (let i = 1; i <= n && best === 1; i++) { const s = i / n, y = ay + (by - ay) * s; this.touch(ax + (bx - ax) * s, az + (bz - az) * s, 0.3, y, y, () => { best = Math.min(best, (i - 1) / n); }); }
    return best;
  }
  streetAt(x, z) { let best = 18, name = ''; for (const t of this.tiles.values()) if (t.ready) for (const [n, L] of t.meta.streets) for (let i = 0; i + 3 < L.length; i += 2) { const d = segDist(x, z, L[i], L[i + 1], L[i + 2], L[i + 3]); if (d < best) { best = d; name = n; } } return name; }
  /** Naechste Strasse auf der ganzen Karte, auch in nicht geladenen Kacheln. */
  nearestStreet(x, z, best = 120) { let name = ''; for (const t of this.atlas.values()) if (x > t.x0 - best && x < t.x0 + 1000 + best && z < t.z1 + best && z > t.z1 - 1000 - best) for (const [n, L] of t.streets) for (let i = 0; i + 3 < L.length; i += 2) { const d = segDist(x, z, L[i], L[i + 1], L[i + 2], L[i + 3]); if (d < best) { best = d; name = n; } } return name; }
  startPose() {
    const s = this.index.start; if (s.yaw != null) return { x: s.x, z: s.z, yaw: s.yaw }; let best = null;
    for (const t of this.tiles.values()) if (t.ready) for (const [n, L] of t.meta.streets) if (n === s.street) for (let i = 0; i + 3 < L.length; i += 2) { const dx = L[i + 2] - L[i], dz = L[i + 3] - L[i + 1], l = Math.hypot(dx, dz); if (l < 8) continue; const x = (L[i] + L[i + 2]) / 2 - dz / l * 0.9, z = (L[i + 1] + L[i + 3]) / 2 + dx / l * 0.9, d = Math.hypot(x - s.x, z - s.z); if (!best || d < best.d) best = { d, x, z, yaw: Math.atan2(dx, -dz) }; }
    return best ?? { x: s.x, z: s.z, yaw: 0 };
  }
}
export function segDist(x, z, ax, az, bx, bz) { bx -= ax; bz -= az; const l = bx * bx + bz * bz, s = l ? Math.min(1, Math.max(0, ((x - ax) * bx + (z - az) * bz) / l)) : 0; return Math.hypot(x - ax - bx * s, z - az - bz * s); }

class Deck {
  constructor(d, i) {
    Object.assign(this, d); this.lift = 0.03 + (i % 7) * 0.006; const P = this.p, n = P.length; this.half = this.w / 2; this.nor = P.map((_, k) => { const a = P[Math.max(k - 1, 0)], b = P[Math.min(k + 1, n - 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [-(b[2] - a[2]) / l, (b[0] - a[0]) / l]; });
    const m = this.half + 0.5; this.x0 = Math.min(...P.map((p) => p[0])) - m; this.x1 = Math.max(...P.map((p) => p[0])) + m; this.z0 = Math.min(...P.map((p) => p[2])) - m; this.z1 = Math.max(...P.map((p) => p[2])) + m;
  }
  at(x, z) { let best = this.half + 0.02, y = null; const P = this.p; for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], ex = b[0] - a[0], ez = b[2] - a[2], l = ex * ex + ez * ez; if (!l) continue; let s = ((x - a[0]) * ex + (z - a[2]) * ez) / l; const slack = 0.6 / Math.sqrt(l); if (s < -slack || s > 1 + slack) continue; s = Math.min(1, Math.max(0, s)); const d = Math.hypot(x - a[0] - ex * s, z - a[2] - ez * s); if (d < best) { best = d; y = a[1] + (b[1] - a[1]) * s + this.lift; } } return y; }
}

const breathe = () => new Promise((r) => setTimeout(r, 0));

async function loadTile(world, name, pause) {
  const get = async (f) => { const r = await fetch(`tiles/${name}/${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; };
  const [meta, buf, more] = await Promise.all([get('tile.json').then((r) => r.json()), get('tile.bin').then(unpack), get('detail.json').then((r) => r.json())]);
  const A = (n) => { const [o, l, t] = meta.parts[n]; return new TYPES[t](buf, o, l); };
  const { x0, z1, cell, n: N, kerb } = meta, H = A('height'), S = A('surface'), y0 = -z1, group = new THREE.Group(), walls = [], dead = [];
  const heightAt = (x, z) => { const u = Math.min(Math.max((x - x0) / cell, 0), N - 1.001), v = Math.min(Math.max((-z - y0) / cell, 0), N - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * N + i, h0 = H[o], h2 = H[o + N + 1]; return a >= b ? h0 + a * (H[o + 1] - h0) + b * (h2 - H[o + 1]) : h0 + b * (H[o + N] - h0) + a * (h2 - H[o + N]); };
  const surfaceAt = (x, z) => S[Math.min(1999, Math.max(0, ((-z - y0) * 2) | 0)) * 2000 + Math.min(1999, Math.max(0, ((x - x0) * 2) | 0))];
  const put = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; group.add(m); dead.push(geo); return m; };
  const wall = (ax, az, bx, bz, lo, hi, r = 0) => walls.push(ax, az, bx, bz, lo, hi, r);

  // Boden
  const gP = A('gPos'), gN = A('gNor'), gC = A('gCls'), gI = A('gIdx');
  for (const [v, nv, i, ni] of meta.chunks) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(gP.subarray(v * 3, (v + nv) * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(gN.subarray(v * 3, (v + nv) * 3), 3, true)); g.setAttribute('aCls', new THREE.BufferAttribute(gC.subarray(v, v + nv), 1)); g.setIndex(new THREE.BufferAttribute(gI.subarray(i, i + ni), 1)); put(g, world.ground, false); }
  await pause();
  // Haeuser
  const at = [['position', 'bPos', 3, false], ['normal', 'bNor', 3, true], ['color', 'bCol', 3, true], ['uv', 'bUv', 2, false], ['aWall', 'bWall', 4, false]].map((a) => [...a, A(a[1])]);
  for (const [s, c] of meta.houses) { if (!c) continue; await pause(); const g = new THREE.BufferGeometry(); for (const [nm, , k, norm, arr] of at) g.setAttribute(nm, new THREE.BufferAttribute(nm === 'color' ? linear(arr.subarray(s * k, (s + c) * k)) : arr.subarray(s * k, (s + c) * k), k, !!norm && nm !== 'color')); put(g, world.house); }
  const E = A('edges'); for (let i = 0; i < E.length; i += 6) wall(E[i], E[i + 1], E[i + 2], E[i + 3], E[i + 4], E[i + 5]);

  await pause();
  // Markierungen, Schienen, Schwellen, Bordsteine
  const Q = A('quadPos'), QC = A('quadCol'), nq = QC.length, qi = new Uint32Array(nq * 6), qc = new Float32Array(nq * 12), pal = [col('#fbf9f0'), col('#a9b2ba'), col('#6b4e38'), col('#1f63b4'), col('#fbf9f0')];
  for (let i = 0; i < nq; i++) { qi.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6); const c = pal[QC[i]]; for (let k = 0; k < 4; k++) qc.set([c.r, c.g, c.b], (i * 4 + k) * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Q, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(Q.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('color', new THREE.BufferAttribute(qc, 3)); g.setIndex(new THREE.BufferAttribute(qi, 1));
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); put(g, paint, false);
  const B = new Build(), K = A('kerbs'), kc = col('#ddd4c0'); for (let i = 0; i < K.length; i += 6) { const [a, b, c, d, e, f] = K.subarray(i, i + 6); B.quad([a, b - 0.05, c], [d, e - 0.05, f], [d, e + kerb, f], [a, b + kerb, c], kc); }

  await pause();
  // Mauern, Zaeune, Hecken
  const W = A('barriers'); for (let i = 0; i < W.length; i += 11) { const [ax, ay, az, bx, by, bz, h, th, r, gg, b] = W.subarray(i, i + 11), c = new THREE.Color().setRGB(r / 255, gg / 255, b / 255, THREE.SRGBColorSpace); if (th < 0.1) { const s = (y) => [[ax, ay + y, az], [bx, by + y, bz]]; for (const y of [0.15, h * 0.5, h - 0.06]) B.beam(...s(y), 0.05, 0.06, c); B.box(ax, ay - 0.2, az, 0.08, h + 0.25, 0.08, c); } else B.beam([ax, ay - 0.4, az], [bx, by - 0.4, bz], th, h + 0.4, c); if (!(gg > r && gg > b && th > .5)) wall(ax, az, bx, bz, Math.min(ay, by) - 0.5, Math.max(ay, by) + h, th / 2); }  // Hecken geben nach

  await pause();
  // Bruecken
  const decks = meta.decks.map((d, i) => new Deck(d, i)), ghosts = [...decks, ...meta.ghosts.map((d, i) => new Deck(d, i))], grey = col('#b5b0a4'), tar = col('#7d7a77'), steel = col('#3f8fa3'), gravel = col('#927a63');
  for (const d of decks) { const P = d.p, h = d.half, side = (k, s, o = 0) => [P[k][0] + d.nor[k][0] * s * (h - o), P[k][2] + d.nor[k][1] * s * (h - o)], up = d.lift;
    const free = (x, z, y) => !ghosts.some((q) => { if (q === d || x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) return false; const v = q.at(x, z); return v !== null && Math.abs(v - y) < 1.2; });
    await pause(); let walked = 0; for (let k = 0; k + 1 < P.length; k++) { const y0 = P[k][1] + up, y1 = P[k + 1][1] + up, [ax, az] = side(k, 1), [bx, bz] = side(k, -1), [cx, cz] = side(k + 1, -1), [ex, ez] = side(k + 1, 1), T = d.t, c = d.kind === 'rail' ? gravel : tar;
      B.quad([bx, y0, bz], [ax, y0, az], [ex, y1, ez], [cx, y1, cz], c); B.quad([ax, y0 - T, az], [bx, y0 - T, bz], [cx, y1 - T, cz], [ex, y1 - T, ez], grey); B.quad([ax, y0, az], [ax, y0 - T, az], [ex, y1 - T, ez], [ex, y1, ez], grey); B.quad([bx, y0 - T, bz], [bx, y0, bz], [cx, y1, cz], [cx, y1 - T, cz], grey);
      const len = Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][2] - P[k][2]);
      { const dx = (P[k + 1][0] - P[k][0]) / (len || 1), dz = (P[k + 1][2] - P[k][2]) / (len || 1); for (const [o, on, off, w] of d.lines ?? []) for (let n = Math.floor(walked / (on + off)); n * (on + off) < walked + len; n++) { const a = Math.max(walked, n * (on + off)) - walked, b = Math.min(walked + len, n * (on + off) + on) - walked; if (b - a < .02) continue; const q = (s, t) => [P[k][0] + dx * s - dz * t, y0 + (y1 - y0) * s / (len || 1) + .03, P[k][2] + dz * s + dx * t]; B.quad(q(a, o - w / 2), q(a, o + w / 2), q(b, o + w / 2), q(b, o - w / 2), pal[0]); } }
      for (const s of [1, -1]) { const [px, pz] = side(k, s, 0.12), [qx, qz] = side(k + 1, s, 0.12), mx = (px + qx) / 2, mz = (pz + qz) / 2, my = (y0 + y1) / 2; const [ox, oz] = side(k, s, -0.3); if (!free(mx, mz, my) || !free(ox, oz, my) || my - heightAt(mx, mz) < 0.5) continue; const R = d.rail || 1; if (d.type === 'solid') B.beam([px, y0, pz], [qx, y1, qz], 0.22, R, grey); else { B.beam([px, y0 + R - 0.06, pz], [qx, y1 + R - 0.06, qz], 0.09, 0.07, steel); B.beam([px, y0 + 0.1, pz], [qx, y1 + 0.1, qz], 0.05, 0.05, steel); const m = Math.max(1, Math.round(len / 0.5)); for (let i = 0; i < m; i++) { const f = i / m; B.box(px + (qx - px) * f, y0 + (y1 - y0) * f, pz + (qz - pz) * f, i ? 0.025 : 0.08, R, i ? 0.025 : 0.08, steel); } } wall(px, pz, qx, qz, Math.min(y0, y1) - T, Math.max(y0, y1) + R, 0.1); }
      const was = walked; walked += len; if (d.pier && Math.floor(was / d.pier) !== Math.floor(walked / d.pier)) { const gx = P[k + 1][0], gz = P[k + 1][2], gy = heightAt(gx, gz), c0 = surfaceAt(gx, gz); if (y1 - T - gy > 2.5 && c0 !== 1 && c0 !== 6 && c0 !== 12) { B.box(gx, gy - 1, gz, Math.min(d.w * 0.5, 2), y1 - T - gy + 1, Math.min(d.w * 0.5, 2), grey); const r = Math.min(d.w * 0.25, 1); wall(gx, gz, gx, gz, gy - 1, y1 - T, r); } } } }

  await pause();
  // Weltgrenze: unsichtbare Wand im Nebel aus border.js
  const has = (dx, dy) => { const [e, n] = name.split('_').map(Number); return world.index.tiles.includes(`${e + dx}_${n + dy}`); };
  for (const [dx, dy, at2] of [[0, -1, (s) => [x0 + s, z1 - 1.5]], [0, 1, (s) => [x0 + s, z1 - 998.5]], [-1, 0, (s) => [x0 + 1.5, z1 - s]], [1, 0, (s) => [x0 + 998.5, z1 - s]]]) if (!has(dx, dy)) { const a = at2(0), b = at2(1000); wall(a[0], a[1], b[0], b[1], -100, 900, 0.4); }
  const extra = await furnish(more, { x0, z1, B, wall, heightAt, surfaceAt, group, dead, plain: world.plain, glass: world.glass, pause, kerb, land: (x, z) => world.land(x, z) });
  await pause();
  const garages = (meta.garages ?? []).map((d) => new Garage(d, heightAt)), neon = new Build(); for (const g of garages) g.build(B, neon, wall, heightAt); for (const d of meta.tunnels ?? []) { const q = new Tunnel(d, heightAt); garages.push(q); q.build(d.own ? B : new Build(), d.own ? neon : new Build(), wall, heightAt); } if (neon.p.length) put(neon.geometry(), world.neon, false);
  put(B.geometry(), world.plain);

  await pause();
  // Baeume
  const small = []; const T = A('trees'), Tn = T.length / 4, dummy = new THREE.Object3D(), tint = new THREE.Color(), rnd = (i) => { const s = Math.sin(i * 127.1) * 43758.5; return s - Math.floor(s); };
  const tg = treeShapes(); dead.push(...tg); tg.forEach((geo, v) => { const mine = []; for (let i = 0; i < Tn; i++) if (i % tg.length === v) mine.push(i); const m = new THREE.InstancedMesh(geo, world.plain, mine.length); m.castShadow = m.receiveShadow = true; m.visible = false; mine.forEach((i, k) => { const s = T[i * 4 + 3]; dummy.position.set(T[i * 4], T[i * 4 + 1] - 0.1, T[i * 4 + 2]); dummy.rotation.set(0, rnd(i) * 6.28, 0); dummy.scale.set(s, s * (0.85 + rnd(i + 9) * 0.35), s); dummy.updateMatrix(); m.setMatrixAt(k, dummy.matrix); if (s < SAPLING) small.push(sapling(m, k, T[i * 4], T[i * 4 + 1] - .1, T[i * 4 + 2])); m.setColorAt(k, tint.setHSL(0.12 + rnd(i + 3) * 0.12, 0.35 * rnd(i + 7), 0.8 + rnd(i + 5) * 0.2)); }); group.add(m); });
  for (let i = 0; i < Tn; i++) if (T[i * 4 + 3] >= SAPLING) wall(T[i * 4], T[i * 4 + 2], T[i * 4], T[i * 4 + 2], T[i * 4 + 1] - 1, T[i * 4 + 1] + 4, 0.18 * T[i * 4 + 3]);

  await pause();
  if (meta.parts.vines) { vines(A('vines'), group, world.plain); await pause(); }
  // Laternen: kippen um, wenn man sie rammt
  const L = A('lamps'), lamps = [], lb = new Build(), pole = col('#6b7376'); lb.box(0, 0, 0, 0.12, 6.4, 0.12, pole); lb.box(0, 6.3, 0.75, 0.1, 0.09, 1.6, pole); lb.box(0, 6.2, 1.5, 0.3, 0.12, 0.7, col('#e9e4cf')); const lg = lb.geometry(), lm = new THREE.InstancedMesh(lg, world.plain, L.length / 5); lm.castShadow = true; const hg = new THREE.BoxGeometry(.26, .05, .62).translate(0, 6.18, 1.5), pg = pool(), glow = [hg, pg].map((g, i) => { const m = new THREE.InstancedMesh(g, i ? world.poolMat : world.lampMat, L.length / 5); m.visible = false; m.frustumCulled = false; if (i) m.renderOrder = 2; return m; }); dead.push(lg, hg, pg);
  for (let i = 0; i < L.length / 5; i++) { const [x, y, z, nx, nz] = L.subarray(i * 5, i * 5 + 5); lamps.push({ x, y, z, yaw: Math.atan2(nx, nz), fall: 0, v: 0, axis: 0 }); }
  const poseLamp = (i) => { const l = lamps[i]; dummy.position.set(l.x, l.y - 0.1, l.z); dummy.scale.set(1, 1, 1); dummy.quaternion.setFromAxisAngle(new THREE.Vector3(Math.cos(l.axis), 0, Math.sin(l.axis)), l.fall).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), l.yaw)); dummy.updateMatrix(); lm.setMatrixAt(i, dummy.matrix); lm.instanceMatrix.needsUpdate = true; glow[0].setMatrixAt(i, dummy.matrix); if (l.fall > .3) { dummy.scale.set(0, 0, 0); dummy.updateMatrix(); } glow[1].setMatrixAt(i, dummy.matrix); for (const g of glow) g.instanceMatrix.needsUpdate = true; };
  lamps.forEach((_, i) => poseLamp(i)); lm.visible = false; lm.frustumCulled = false; group.add(lm, ...glow);

  await pause(); const hash = new Map(), F = new Float32Array(walls); for (let k = 0; k < F.length / 7; k++) { if (k % 1500 === 1499) await pause(); const o = k * 7, r = F[o + 6], len = Math.hypot(F[o + 2] - F[o], F[o + 3] - F[o + 1]), n = Math.max(1, Math.ceil(len / 3)), had = new Set(); for (let s = 0; s <= n; s++) { const x = F[o] + (F[o + 2] - F[o]) * s / n, z = F[o + 1] + (F[o + 3] - F[o + 1]) * s / n; for (const a of [-r - 1.6, r + 1.6]) for (const b of [-r - 1.6, r + 1.6]) { const kk = key(Math.floor((x + a) / HASH), Math.floor((z + b) / HASH)); if (!had.has(kk)) { had.add(kk); (hash.get(kk) ?? hash.set(kk, []).get(kk)).push(k); } } } }
  world.scene.add(group);
  return { ready: true, name, meta, garages, x0, z1, kerb, group, decks, walls: F, hash, seen: new Uint32Array(F.length / 7), stamp: 0, heightAt, surfaceAt, lamps, poseLamp, shops: extra.shops, loose: [...extra.loose, ...small], parks: extra.parks, dispose() { world.scene.remove(group); dead.forEach((q) => q.dispose()); paint.dispose(); group.traverse((q) => q.isInstancedMesh && q.dispose()); } };
}

function linear(u8) { const o = new Float32Array(u8.length), c = new THREE.Color(); for (let i = 0; i < u8.length; i += 3) { c.setRGB(u8[i] / 255, u8[i + 1] / 255, u8[i + 2] / 255, THREE.SRGBColorSpace); o[i] = c.r; o[i + 1] = c.g; o[i + 2] = c.b; } return o; }

function treeShapes() {
  const bark = col('#5d4a38'), M = (x, y, z, a, b, c) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(a, b, c)); const kinds = [['#5fa032', [[0, 5, 0, 2.3, 2.1, 2.3], [1.2, 4.1, .5, 1.5, 1.3, 1.5], [-1, 4.3, -.8, 1.6, 1.4, 1.6], [.1, 6.5, -.2, 1.4, 1.3, 1.4]]], ['#8fb736', [[0, 5.2, 0, 1.5, 2.9, 1.5], [.4, 3.8, .4, 1.4, 1.5, 1.4]]], ['#3f8a45', [[0, 4.4, 0, 2.6, 1.7, 2.6], [.8, 5.6, -.5, 1.7, 1.4, 1.7], [-1.2, 3.8, .9, 1.4, 1.1, 1.4]]]];
  return kinds.map(([c, blobs]) => { const b = new Build(); b.add(new THREE.CylinderGeometry(0.13, 0.22, 4, 6), bark, M(0, 2, 0, 1, 1, 1)); blobs.forEach((q, i) => { const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), s = 1 + 0.16 * Math.sin(x * 5 + i * 3 + y * 4) * Math.cos(z * 5 + i); p.setXYZ(k, x * s, y * s, z * s); } b.add(g, col(c).multiplyScalar(0.85 + 0.12 * i), M(...q)); }); return b.geometry(); });
}
