// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Verkehr: ein einziges Automodell, viele Instanzen. Jeder Wagen folgt seiner Spur, haelt Abstand, wartet an Kreuzungen und bremst fuer Menschen.
import * as THREE from 'three';
import { model, KINDS, pickKind, PLATE } from './fleet.js';
import { plateMesh, pickPlate, nation } from './plates.js';
const { hypot, atan2, sin, cos, min, max, abs, sqrt, random, PI, exp } = Math, MASS = 1350, HALF = [.9, 2.32];
export const wrap = (a) => atan2(sin(a), cos(a));
export const TRAFFIC = { cars: 42, near: 60, far: 300, brake: 3.6, accel: 2.1 };

export class Traffic {
  constructor(scene, world, nav) {
    this.world = world; this.nav = nav; this.cars = []; this.lock = new Map(); this.on = true; this.id = 0; const n = this.room = Math.ceil(TRAFFIC.cars * 1.3) + 12, inst = (g, mat, k, shade = true) => { const q = new THREE.InstancedMesh(g.geometry(), mat, n * k); q.instanceMatrix.setUsage(THREE.DynamicDrawUsage); q.frustumCulled = false; q.castShadow = shade; q.receiveShadow = true; q.count = 0; scene.add(q); return q; };
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .26, metalness: .2, side: THREE.DoubleSide }), trim = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .3, metalness: .1, side: THREE.DoubleSide }), stop = new THREE.MeshBasicMaterial({ color: '#ff3326', toneMapped: false }); this.lampMat = new THREE.MeshStandardMaterial({ color: '#e9efef', emissive: '#fff1cf', emissiveIntensity: .25, roughness: .2, side: THREE.DoubleSide });
    const g = new THREE.BufferGeometry(), F = [-.75, -2.3, .75, -2.3, 2.6, -15, -2.6, -15]; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => [F[i * 2], .12, F[i * 2 + 1]]), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3].flatMap((i) => i < 2 ? [1, .9, .7] : [0, 0, 0]), 3)); const beam = { geometry: () => g }; this.beamMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    this.kit = Object.fromEntries(Object.keys(KINDS).map((k) => { const m = model(k), o = { paint: inst(m.P, paint, 1), trim: inst(m.D, trim, 1), wheels: inst(m.W, trim, 4), stop: inst(m.L, stop, 1, false), front: inst(m.F, this.lampMat, 1, false), beam: inst(beam, this.beamMat, 1, false), n: 0 }; o.beam.renderOrder = 2; for (let i = 0; i < n; i++) o.paint.setColorAt(i, KINDS[k].paint[0]); return [k, o]; })); this.plates = plateMesh(n * 8); this.plates.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.plates.frustumCulled = false; this.plates.count = 0; scene.add(this.plates);
  }
  // Spur ---------------------------------------------------------------
  extend(c) {
    const N = this.nav, last = c.next ?? c.edge, node = last[1] > 0 ? last[0].b : last[0].a, all = N.car.get(node) ?? [], P = c.path, a = P[P.length - 2], b = P[P.length - 1]; let L = all.filter(([e]) => e !== last[0]); if (!L.length) L = all; if (!L.length) { c.end = true; return; }
    const h = atan2(b.x - a.x, b.z - a.z), score = ([e, d]) => { const p = e.p, n = p.length, q = d > 0 ? [p[0], p[2], p[3], p[5]] : [p[n - 3], p[n - 1], p[n - 6], p[n - 4]], t = abs(wrap(atan2(q[2] - q[0], q[3] - q[1]) - h)); return (t > 2.5 ? .02 : t > 1.9 ? .25 : t < .5 ? 2.2 : 1) * [1.6, 2.2, 1][e.k] * (e.len < 25 && (N.degree.get(d > 0 ? e.b : e.a) ?? 0) < 2 ? .1 : 1); };
    const w = L.map(score); let r = random() * w.reduce((s, v) => s + v, 0), i = 0; while (i < L.length - 1 && (r -= w[i]) > 0) i++; this.append(c, L[i], node);
  }
  append(c, seg, node) {
    const [e, d] = seg, N = this.nav, cross = (N.degree.get(node) ?? 0) > 2, off = N.lane(e, d, c.pick ??= Math.random() ** 1.6), step = cross ? 0 : abs(off - (c.off ?? off)), wide = min(e.len * .4, cross ? max(3.5, min(8, e.w * .8 + 1.5)) : .6 + step * 5), L = N.trim(N.line(e, d, off), wide), P = c.path, v = e.v / 3.6 * c.mood;
    if (P.length) { const u = N.bend(P[P.length - 2], P[P.length - 1], L[0], L[1] ?? L[0]), slow = max(2.6, min(v, 13 - u.turn * 7.2)), J = cross ? { node, pts: [P[P.length - 1], ...u.out, L[0]], car: c, small: e.k } : null; if (J) P[P.length - 1].gate = J; for (const q of u.out) P.push({ ...q, v: u.turn > .25 ? slow : v }); L[0].free = J; }
    const from = Math.max(0, (c.ends ?? 1) - 1); for (const q of L) { q.v = v; P.push(q); } if (this.signals) for (let k = from; k + 1 < P.length; k++) P[k].light ??= this.signals.on(P[k], P[k + 1]); c.off = off; c.next = seg; c.ends = P.length;
  }
  spawn(x, z, player, first) {
    const N = this.nav, L = N.near(x, z, TRAFFIC.far * .85).filter((e) => e.k < 3 && e.len > 18); if (!L.length) return; const e = L[Math.floor(random() * L.length)]; if (e.k === 2 && random() < .35) return; const d = e.o || random() < .5 ? 1 : -1, c = { id: ++this.id, path: [], edge: [e, d], mood: .85 + random() * .25, v: 4, s: 0, i: 0, swerve: 0, want: 0, wait: 0, spin: 0, pitch: 0, stuck: 0 }; this.dress(c);
    this.append(c, [e, d], -1); const k = Math.floor(random() * (c.path.length - 1)); c.i = k; const p = c.path[k], q = c.path[k + 1]; if (!q) return; const dist = hypot(p.x - x, p.z - z), ahead = (p.x - x) * sin(player.cam) - (p.z - z) * cos(player.cam) > 0; if (dist > TRAFFIC.far || dist < (first || (c.born = this.world.misty(p.x, p.z)) ? 25 : ahead ? 170 : 70)) return; if (!this.world.tileAt(p.x, p.z)) return;
    if (this.cars.some((o) => hypot(o.x - p.x, o.z - p.z) < 14)) return; c.x = p.x; c.z = p.z; c.yaw = atan2(q.x - p.x, -(q.z - p.z)); c.y = this.world.at(p.x, p.z, p.y + 1).y; this.sign(c); this.cars.push(c);
  }
  /** Kennzeichen passend zur Gegend; wer am Steuer sitzt, spricht meistens dazu passend. */
  sign(c, plate) { c.plate = plate ?? pickPlate(this.world.land(c.x, c.z)); const n = nation(c.plate); if (n !== 'D') c.lang = n === 'F' ? 'fr' : 'gsw'; return c; }
  dress(c, kind = pickKind(random()), color) { const K = KINDS[kind]; c.kind = kind; c.half = K.half; c.color = color ?? K.paint[Math.floor(random() * K.paint.length)]; if (kind === 'sport') c.mood = (c.mood ?? 1) * 1.15; if (kind === 'schrott') c.mood = (c.mood ?? 1) * .85; return c; }
  /** Abgestellter Wagen: steht da, bis ihn jemand rammt oder nimmt. */
  park(o) { const c = this.dress({ id: ++this.id, path: [], v: 0, s: 0, i: 0, swerve: 0, want: 0, wait: 0, spin: 0, stuck: 0, turn: 0, parked: true, x: o.x, y: o.y, z: o.z, yaw: o.yaw, pitch: o.pitch ?? 0 }, o.kind, o.color); this.sign(c, o.plate); this.cars.push(c); return c; }
  trim() { while (this.cars.length > TRAFFIC.cars) { const c = this.cars.reduce((a, b) => !b.parked && hypot(b.x - this.px, b.z - this.pz) > hypot(a.x - this.px, a.z - this.pz) ? b : a); if (c.parked) break; this.take(c); } }
  take(c) { this.drop(c); this.cars = this.cars.filter((q) => q !== c); }
  clear() { this.cars = []; this.lock.clear(); }
  drop(c) { for (const [n, L] of this.lock) { const k = L.filter((j) => j.car !== c); if (k.length) this.lock.set(n, k); else this.lock.delete(n); } }
  /** Kreuzung belegen: erlaubt, wenn sich die Wege mit keinem anderen ueberschneiden. */
  reserve(J) {
    const L = this.lock.get(J.node) ?? []; if (L.includes(J)) return true;
    for (const o of L) if (o.car !== J.car) for (const a of J.pts) for (const b of o.pts) if (hypot(a.x - b.x, a.z - b.z) < 2.3) return false;
    L.push(J); this.lock.set(J.node, L); return true;
  }
  free(J) { const L = (this.lock.get(J.node) ?? []).filter((o) => o !== J); if (L.length) this.lock.set(J.node, L); else this.lock.delete(J.node); }
  update(dt, player, people) {
    if (!this.on) return; const px = this.px = player.x, pz = this.pz = player.z; this.cars = this.cars.filter((c) => { const d = hypot(c.x - px, c.z - pz), gone = d > TRAFFIC.far + 40 || (c.end && d > 60) || (c.wreck && d > 90) || (c.jam && d > 40) || !this.world.tileAt(c.x, c.z) || (d > 24 && !c.parked && this.world.misty(c.x, c.z) && (c.fog = (c.fog ?? 0) + dt) > (c.born ? 9 : .6)); if (gone) this.drop(c); return !gone; }); if (this.cars.length < TRAFFIC.cars) this.spawn(px, pz, player);
    // Hindernisse einmal pro Bild einsammeln
    const H = [...this.cars.map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, v: c.v, r: 1.05, long: 1.35, c })), ...player.solid.map((o) => ({ ...o, me: true })), ...people.map((p) => ({ x: p.x, z: p.z, v: 0, r: p.danger ? .75 : .3, long: 0, yaw: 0, man: true }))]; this.honk = false;
    for (const c of this.cars) { if (c.loose) this.slide(c, dt); else if (!c.parked) this.drive(c, dt, H); }
  }
  drive(c, dt, H) {
    const P = c.path; let ahead = 0; for (let k = c.i; k + 1 < P.length && ahead < 75; k++) ahead += hypot(P[k + 1].x - P[k].x, P[k + 1].z - P[k].z); for (let g = 0; ahead - c.s < 60 && !c.end && g < 6; g++) { const n = P.length; this.extend(c); for (let k = n; k < P.length; k++) ahead += hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z); }
    const A = P[c.i], B = P[c.i + 1]; if (!B) { c.end = true; c.v = 0; return; }
    // Vorausschau: Kurven, Kreuzungen, Hindernisse
    c.blind = max(0, (c.blind ?? 0) - dt); let top = B.v ?? 8, s = -c.s, block = null, gate = null, red = false; const near = H.filter((o) => o.c !== c && !(o.c && c.blind > 0) && abs(o.x - c.x) < 40 && abs(o.z - c.z) < 40), look = max(11, c.v * c.v / 5 + 11), fx = sin(c.yaw), fz = -cos(c.yaw);
    for (let k = c.i; k + 1 < P.length && s < look && !block; k++) { const a = P[k], b = P[k + 1], l = hypot(b.x - a.x, b.z - a.z) || 1e-6; const lim = b.v ?? 8, room = max(0, s + (k === c.i ? 0 : 0)); if (lim < top) top = min(top, sqrt(lim * lim + 2 * 2.4 * room));
      if (a.light && !red) { const d = s + a.light[1] - 2.7, q = this.signals.state(a.light[0]); if (d > -1.2 && (q < 2 || (q === 3 && d > c.v * c.v / 5.4))) { red = true; top = min(top, d < .35 ? 0 : sqrt(2 * 2.6 * d)); } }
      if (a.gate && !red && k >= c.i && !a.gate.held && s > -1) { const J = a.gate; if (s < max(7, c.v * c.v / 6 + 4)) { if (c.wait > 11 || this.reserve(J)) { J.held = true; } else { gate = s; top = min(top, sqrt(2 * 2.8 * max(0, s - 1.6))); } } }
      const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l; for (let t = max(0, -s); t < l && !block; t += 1.5) { const d = s + t; if (d < .5 || d > look) continue; const x = a.x + (b.x - a.x) * t / l + nx * c.swerve, z = a.z + (b.z - a.z) * t / l + nz * c.swerve; for (const o of near) { const u = o.long ? [-o.long, 0, o.long] : [0]; for (const q of u) { const ox = o.x + sin(o.yaw) * q, oz = o.z - cos(o.yaw) * q; if (hypot(ox - x, oz - z) < o.r + .82) { if ((o.c || o.tram) && (ox - c.x) * fx + (oz - c.z) * fz < 1.2) continue; block = { o, d }; break; } } if (block) break; } } s += l; }
    if (block) { const o = block.o, along = max(0, o.v * cos(wrap(o.yaw - c.yaw))), gap = block.d - 2.4 - (o.man ? 1.6 : 1.1); top = min(top, gap <= 0 ? 0 : sqrt(along * along + 2 * 3.4 * gap)); }
    c.red = red || !!block?.o.c?.red; const still = c.v < .4; if (c.red) c.wait = 0; else c.wait = still && (block || gate !== null) ? c.wait + dt : max(0, c.wait - dt * 3);
    c.stuckOnMe = !!(block?.o.me && still); c.hold = max(0, (c.hold ?? 0) - dt); if (c.hold > 0 && hypot(c.x - this.px, c.z - this.pz) < 14) top = 0; if (c.saying > 0) c.want = 0;
    if (block && still && !c.red) { const o = block.o; if ((o.me || o.man) && c.wait > 1.6 && c.wait - dt <= 1.6) this.honk = c; if ((o.me || o.c?.wreck || o.c?.parked) && c.wait > 4.5 && o.v < .5) { c.want = c.want ? c.want : -2.7; c.pass = 26; } if (o.c && !o.c.wreck && !o.c.parked && c.wait > 10) { if (hypot(c.x - this.px, c.z - this.pz) > 40 && (o.c.wait > 6 || c.wait > 40)) c.jam = true; else if (c.wait > 14 && o.c.wait > 6) c.blind = 3; } if (o.c && !o.c.loose && !o.c.parked && c.wait > 2 && c.id < o.c.id && hypot(o.c.x - c.x, o.c.z - c.z) < 4.4) c.blind = 4; }
    if (c.pass > 0) { c.pass -= c.v * dt; if (c.pass <= 0) c.want = 0; } c.swerve += (c.want - c.swerve) * (1 - exp(-1.6 * dt * (.3 + min(1, c.v / 3)))); if (c.want && still && c.wait > 4.5) { c.swerve += (c.want - c.swerve) * dt * .8; }
    const dv = top - c.v; c.acc = max(-8, min(TRAFFIC.accel, dv * 3)); c.v = max(0, c.v + c.acc * dt); c.brake = c.acc < -.7 || (c.v < .2 && top < .5);
    c.s += c.v * dt; for (;;) { const a = P[c.i], b = P[c.i + 1]; if (!b) break; const l = hypot(b.x - a.x, b.z - a.z); if (c.s < l) break; c.s -= l; c.i++; const q = P[c.i]; if (q.free) { const J = q.free; c.release = [J, 4.5]; } } if (c.release) { c.release[1] -= c.v * dt; if (c.release[1] <= 0) { this.free(c.release[0]); c.release = null; } }
    if (c.i > 40) { P.splice(0, 30); c.i -= 30; c.ends -= 30; }
    // Lage auf der Strasse aus Vorder- und Hinterachse
    const pt = (off) => { let k = c.i, r = c.s + off; while (r < 0 && k > 0) { k--; r += hypot(P[k + 1].x - P[k].x, P[k + 1].z - P[k].z); } for (;;) { const a = P[k], b = P[k + 1]; if (!b) return [P[k].x, P[k].z]; const l = hypot(b.x - a.x, b.z - a.z) || 1e-6; if (r <= l || !P[k + 2]) { const t = r / l; return [a.x + (b.x - a.x) * t - (b.z - a.z) / l * c.swerve, a.z + (b.z - a.z) * t + (b.x - a.x) / l * c.swerve]; } r -= l; k++; } }, f = pt(1.4), h = pt(-1.4), yaw = atan2(f[0] - h[0], -(f[1] - h[1])), old = c.yaw; let x = (f[0] + h[0]) / 2, z = (f[1] + h[1]) / 2;
    if (c.blend > 0) { c.blend = max(0, c.blend - dt / 1.6); const k = c.blend * c.blend; x += c.from[0] * k; z += c.from[1] * k; c.yaw = yaw + c.from[2] * k; } else c.yaw = yaw; c.x = x; c.z = z; c.turn = wrap(c.yaw - old) / max(dt, 1e-3) / max(c.v, 2) * 2.8; this.settle(c, dt, c.v);
  }
  settle(c, dt, v) {
    const W = this.world, s = sin(c.yaw), k = cos(c.yaw), a = W.at(c.x + s * 1.4, c.z - k * 1.4, c.y + .6).y, b = W.at(c.x - s * 1.4, c.z + k * 1.4, c.y + .6).y, y = (a + b) / 2, m = 1 - exp(-14 * dt); c.y += abs(y - c.y) > 1.5 ? y - c.y : (y - c.y) * m; c.pitch += (atan2(a - b, 2.8) - c.pitch) * m; c.spin -= v * dt / KINDS[c.kind].rad;
  }
  /** Angestossener Wagen rutscht aus, haelt an und findet danach zurueck auf seine Spur. */
  slide(c, dt) {
    const l = hypot(c.vx, c.vz), f = min(l, 7.5 * dt); if (l) { c.vx -= c.vx / l * f; c.vz -= c.vz / l * f; } c.w *= exp(-2.6 * dt); c.x += c.vx * dt; c.z += c.vz * dt; c.yaw += c.w * dt; c.v = 0; c.brake = true;
    for (const o of [-1.45, 0, 1.45]) { const x = c.x + sin(c.yaw) * o, z = c.z - cos(c.yaw) * o; this.world.touch(x, z, .85, c.y + .3, c.y + 1.2, (nx, nz, d) => { c.x += nx * d; c.z += nz * d; const vn = c.vx * nx + c.vz * nz; if (vn < 0) { c.vx -= 1.2 * vn * nx; c.vz -= 1.2 * vn * nz; c.w += (nx * cos(c.yaw) + nz * sin(c.yaw)) * o * vn * -.08; } }); }
    for (const o of this.cars) if (o !== c && hypot(o.x - c.x, o.z - c.z) < 5.5) this.bump(c, o); this.settle(c, dt, hypot(c.vx, c.vz)); c.loose = l < .3 && abs(c.w) < .1 ? c.loose - dt : max(c.loose, 1.8);
    if (c.loose <= 0) { c.loose = 0; if (c.parked) { c.v = 0; return; } const P = c.path; let best = 1e9, bi = c.i; for (let k = max(0, c.i - 3); k + 1 < min(P.length, c.i + 14); k++) { const d = hypot(P[k].x - c.x, P[k].z - c.z); if (d < best) { best = d; bi = k; } } const a = P[bi], b = P[bi + 1]; if (!b || best > 9) { c.wreck = true; c.loose = 1e9; return; } const yaw = atan2(b.x - a.x, -(b.z - a.z)), turn = wrap(c.yaw - yaw); if (abs(turn) > 1.2) { c.wreck = true; c.loose = 1e9; return; } c.i = bi; c.s = 0; c.swerve = c.want = 0; const L = hypot(b.x - a.x, b.z - a.z) || 1; c.s = max(0, min(L * .9, ((c.x - a.x) * (b.x - a.x) + (c.z - a.z) * (b.z - a.z)) / L)); c.from = [c.x - a.x - (b.x - a.x) * c.s / L, c.z - a.z - (b.z - a.z) * c.s / L, turn]; c.blend = 1; c.v = 0; }
  }
  knock(c, vx, vz, w) { if (!c.loose) { c.vx = sin(c.yaw) * c.v; c.vz = -cos(c.yaw) * c.v; c.w = 0; this.drop(c); c.release = null; } if (c.wreck) c.wreck = false; c.loose = 1.8; c.vx += vx; c.vz += vz; c.w = max(-4, min(4, c.w + w)); }
  /** Naechster Punkt des Wagens c zum Kreis (x, z, r): Normale und Tiefe oder null. */
  hit(c, x, z, r) { const s = sin(c.yaw), k = cos(c.yaw), dx = x - c.x, dz = z - c.z, f = dx * s - dz * k, q = dx * k + dz * s, H = c.half ?? HALF, cf = max(-H[1], min(H[1], f)), cq = max(-H[0], min(H[0], q)); let nf = f - cf, nq = q - cq, d = hypot(nf, nq), deep; if (d > r) return null; if (d < 1e-5) { const a = H[1] - abs(f), b = H[0] - abs(q); if (a < b) { nf = Math.sign(f) || 1; nq = 0; deep = r + a; } else { nq = Math.sign(q) || 1; nf = 0; deep = r + b; } } else { nf /= d; nq /= d; deep = r - d; } return { nx: nf * s + nq * k, nz: -nf * k + nq * s, deep, arm: cf, side: cq }; }
  bump(a, b) { for (const o of [-1.45, 0, 1.45]) { const h = this.hit(b, a.x + sin(a.yaw) * o, a.z - cos(a.yaw) * o, .85); if (!h) continue; const bx = b.loose ? b.vx : sin(b.yaw) * b.v, bz = b.loose ? b.vz : -cos(b.yaw) * b.v, vn = (a.vx - bx) * h.nx + (a.vz - bz) * h.nz; a.x += h.nx * h.deep; a.z += h.nz * h.deep; if (vn < -.4) { const j = -vn * .6; a.vx += h.nx * j; a.vz += h.nz * j; this.knock(b, -h.nx * j, -h.nz * j, (h.nx * cos(b.yaw) + h.nz * sin(b.yaw)) * h.arm * -j * .12); } } }
  /** Spielerauto gegen Verkehr: beide bekommen den Stoss nach ihrer Masse. */
  collide(car, bumpers, T) {
    if (!this.on) return; for (const c of this.cars) { if (hypot(c.x - car.x, c.z - car.z) > 5.6 || abs(c.y - car.y) > 1.6) continue;
      for (const [r, z, R] of bumpers) { const s = sin(car.yaw), k = cos(car.yaw), px = car.x - s * z + k * r, pz = car.z + k * z + s * r, h = this.hit(c, px, pz, R); if (!h) continue; const bx = c.loose ? c.vx : sin(c.yaw) * c.v, bz = c.loose ? c.vz : -cos(c.yaw) * c.v, rx = px - h.nx * R - car.x, rz = pz - h.nz * R - car.z, vn = (car.vx - car.w * rz - bx) * h.nx + (car.vz + car.w * rx - bz) * h.nz; const share = MASS / (MASS + T.mass); car.x += h.nx * h.deep * share; car.z += h.nz * h.deep * share; c.x -= h.nx * h.deep * (1 - share); c.z -= h.nz * h.deep * (1 - share); if (vn >= 0) continue;
        const arm = rx * h.nz - rz * h.nx, j = -1.22 * vn / (1 / T.mass + 1 / MASS + arm * arm / T.inertia); car.vx += h.nx * j / T.mass; car.vz += h.nz * j / T.mass; car.w = max(-5, min(5, car.w + arm * j / T.inertia)); if (vn < -.5) { this.knock(c, -h.nx * j / MASS, -h.nz * j / MASS, (h.nx * cos(c.yaw) + h.nz * sin(c.yaw)) * h.arm * -j / MASS * .35); if (vn < -1.5) { c.rammed ||= .9; car.crash = max(car.crash, min(1, -vn / 14)); car.onCrash?.(-vn); } } } }
  }
  /** Licht am Wagen, dark 0..1. */
  light(dark) { this.lampMat.emissiveIntensity = .25 + dark * 3.5; this.beamMat.opacity = dark * .3; this.beamMat.visible = dark > .03; }
  draw(clock) {
    const m = this.m1 ??= new THREE.Matrix4(), r = this.m2 ??= new THREE.Matrix4(), q = this.m3 ??= new THREE.Matrix4(), zero = this.m0 ??= new THREE.Matrix4().makeScale(0, 0, 0), e = this.e ??= new THREE.Euler(); for (const k in this.kit) this.kit[k].n = 0; const T = this.plates, cell = T.geometry.attributes.cell; let np = 0;
    if (this.on) for (const c of this.cars) { const K = this.kit[c.kind], i = K.n; if (i >= this.room) continue; K.n++; m.makeRotationFromEuler(e.set(c.pitch, -c.yaw, 0, 'YXZ')); m.setPosition(c.x, c.y, c.z); K.paint.setMatrixAt(i, m); K.paint.setColorAt(i, c.color); K.trim.setMatrixAt(i, m); K.front.setMatrixAt(i, m); K.beam.setMatrixAt(i, c.parked ? zero : m); K.stop.setMatrixAt(i, !c.parked && (c.brake || (c.wreck && clock % 1 < .5)) ? m : zero); PLATE[c.kind].forEach(([z, y], k) => { if (np >= T.instanceMatrix.count) return; q.makeRotationY(k ? PI : 0); q.setPosition(0, y - .005, z); T.setMatrixAt(np, r.multiplyMatrices(m, q)); cell.array[np++] = c.plate ?? 1; }); const S = KINDS[c.kind]; S.wheels.forEach(([x, z], k) => { q.makeRotationFromEuler(e.set(c.spin, k < 2 ? -max(-.6, min(.6, c.turn ?? 0)) : 0, 0, 'YXZ')); q.setPosition(x, S.rad, z); K.wheels.setMatrixAt(i * 4 + k, r.multiplyMatrices(m, q)); }); }
    T.count = np; T.instanceMatrix.needsUpdate = cell.needsUpdate = true;
    for (const k in this.kit) { const K = this.kit[k]; for (const [o, f] of [[K.paint, 1], [K.trim, 1], [K.stop, 1], [K.front, 1], [K.beam, 1], [K.wheels, 4]]) { o.count = K.n * f; o.instanceMatrix.needsUpdate = true; } K.paint.instanceColor.needsUpdate = true; }
  }
}
