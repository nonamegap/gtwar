// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Passanten: alle nutzen dieselbe Figur. Sie laufen auf Gehwegen und Fusswegen, weichen aus und stehen nach einem Sturz wieder auf.
import { pace } from './figure.js';
const { hypot, atan2, sin, cos, min, max, abs, random, exp, floor } = Math, wrap = (a) => atan2(sin(a), cos(a));
export const PEOPLE = { count: 60, far: 170 };

export class People {
  constructor(world, nav) { this.world = world; this.nav = nav; this.list = []; this.on = true; }
  offset(e, dir, side) { if (e.k === 3) return min(e.w * .25, .7) * side; if (!e.g) return side * (e.w / 2 + .35); const right = dir > 0 ? 2 : 1, left = dir > 0 ? 1 : 2; if (!(e.g & (side > 0 ? right : left))) side = -side; return side * (e.w / 2 + e.s * .52); }
  append(p, seg, side) {
    const [e, d] = seg, N = this.nav, off = this.offset(e, d, side), L = N.trim(N.line(e, d, off), min(e.len * .3, e.k === 3 ? .8 : 3.2)), P = p.path; if (P.length > 1) P.push(...N.bend(P[P.length - 2], P[P.length - 1], L[0], L[1] ?? L[0]).out.map((q) => ({ ...q, road: true }))); for (const q of L) P.push(q); p.next = seg; p.side = Math.sign(off) || side;
  }
  extend(p) {
    const N = this.nav, [e0, d0] = p.next, node = d0 > 0 ? e0.b : e0.a, all = N.foot.get(node) ?? [], L = all.filter(([e]) => e !== e0); if (!L.length) { this.append(p, [e0, -d0], -p.side); return; }
    const P = p.path, a = P[P.length - 2], b = P[P.length - 1], h = atan2(b.x - a.x, b.z - a.z), turn = ([e, d]) => { const q = e.p, n = q.length, k = d > 0 ? [q[0], q[2], q[3], q[5]] : [q[n - 3], q[n - 1], q[n - 6], q[n - 4]]; return -wrap(atan2(k[2] - k[0], k[3] - k[1]) - h) * p.side; }; // groesster Wert = um dieselbe Hausecke
    L.sort((x, y) => turn(y) - turn(x)); this.append(p, random() < .6 ? L[0] : L[floor(random() * L.length)], p.side);
  }
  spawn(who, first) {
    const L = this.nav.near(who.x, who.z, PEOPLE.far).filter((e) => e.walk && e.len > 10); if (!L.length) return; const e = L[floor(random() * L.length)], d = random() < .5 ? 1 : -1, p = { path: [], i: 0, s: 0, pace: 1.15 + random() * .55, phase: random() * 6, t: random() * 9, speed: 0, lie: 0, down: 0, side: 1, dodge: 0, off: 0, pause: 0, fem: random() < .5, look0: floor(random() * 1e6) }; this.append(p, [e, d], random() < .5 ? 1 : -1); p.i = floor(random() * (p.path.length - 1)); const a = p.path[p.i], b = p.path[p.i + 1]; if (!b) return;
    const dist = hypot(a.x - who.x, a.z - who.z), ahead = (a.x - who.x) * sin(who.cam) - (a.z - who.z) * cos(who.cam) > 0; if (dist > PEOPLE.far || dist < (first ? 6 : (p.born = this.world.misty(a.x, a.z)) ? 22 : ahead ? 95 : 35) || !this.world.tileAt(a.x, a.z)) return; const g = this.world.at(a.x, a.z, a.y + 1); if (g.water) return; Object.assign(p, { x: a.x, z: a.z, y: g.y, yaw: atan2(b.x - a.x, -(b.z - a.z)) }); let wall = false; this.world.touch(p.x, p.z, .15, p.y + .5, p.y + 1.5, () => { wall = true; }); if (!wall) this.list.push(p);
  }
  trim() { if (this.list.length > PEOPLE.count) this.list.length = PEOPLE.count; }
  /** Jemand wird aus dem Auto gesetzt: landet neben der Tuer und sucht sich danach einen Gehweg. */
  eject(x, z, y, yaw) { const L = this.nav.near(x, z, 60).filter((e) => e.walk && e.len > 10); if (!L.length) return null; const p = { path: [], i: 0, s: 0, pace: 1.4, phase: 0, t: random() * 9, speed: 0, lie: .3, down: 1.1, side: 1, dodge: 0, off: 0, pause: 0, x, y, z, yaw, vx: -sin(yaw) * 2.2, vz: cos(yaw) * 2.2, vy: 1.5, greeted: true, look0: floor(random() * 1e6), fem: random() < .5 }; this.append(p, [L[0], 1], 1); this.list.push(p); return p; }
  /** threats: [{x, z, vx, vz, r}] fahrende Autos, vor denen man zur Seite springt. */
  update(dt, who, threats, cars = []) {
    if (!this.on) return; this.list = this.list.filter((p) => hypot(p.x - who.x, p.z - who.z) < PEOPLE.far + 25 && this.world.tileAt(p.x, p.z) && !(hypot(p.x - who.x, p.z - who.z) > 18 && this.world.misty(p.x, p.z) && (p.fog = (p.fog ?? 0) + dt) > (p.born ? 40 : 1))); if (this.list.length < PEOPLE.count) this.spawn(who);
    for (const p of this.list) {
      p.t += dt; if (p.down > 0) { p.down -= dt; p.vy -= 13 * dt; p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; const g = this.world.at(p.x, p.z, p.y + .5); if (p.y < g.y) { p.y = g.y; p.vy = 0; const f = exp(-5 * dt); p.vx *= f; p.vz *= f; } this.world.touch(p.x, p.z, .3, p.y + .3, p.y + 1.2, (nx, nz, d) => { p.x += nx * d; p.z += nz * d; const v = p.vx * nx + p.vz * nz; if (v < 0) { p.vx -= v * nx; p.vz -= v * nz; } }); p.lie += ((p.down > .7 ? 1 : 0) - p.lie) * (1 - exp(-8 * dt)); p.speed = 0; p.danger = true; if (p.down <= 0) this.back(p); continue; }
      p.lie *= exp(-6 * dt); if (p.fight) { p.danger = true; continue; } const P = p.path; while (P.length - p.i < 12) { const n = P.length; this.extend(p); if (P.length === n) break; } const a = P[p.i], b = P[p.i + 1]; if (!b) continue; const l = hypot(b.x - a.x, b.z - a.z) || 1e-6, ux = (b.x - a.x) / l, uz = (b.z - a.z) / l;
      // Gefahr: kommt ein Auto in den naechsten Augenblicken sehr nah vorbei?
      let flee = 0; for (const c of threats) { const dx = p.x - c.x, dz = p.z - c.z, v = hypot(c.vx, c.vz); if (v < 3 || abs(dx) > 28 || abs(dz) > 28) continue; const along = (dx * c.vx + dz * c.vz) / v, side = (dx * -c.vz + dz * c.vx) / v; if (along > -1 && along < v * 1.25 + 3 && abs(side) < c.r + 1.1) { const q = side >= 0 ? 1 : -1, ex = -c.vz / v * q, ez = c.vx / v * q; flee = 1; p.fx = ex; p.fz = ez; if (hypot(dx, dz) < 9) { if (c.mine && !p.scared) p.grudge ??= 'erschreckt'; p.scared = 2.5; } } }
      if (flee) { p.x += p.fx * 4.6 * dt; p.z += p.fz * 4.6 * dt; p.yaw += wrap(atan2(p.fx, -p.fz) - p.yaw) * (1 - exp(-12 * dt)); p.speed = 4.6; p.phase += 4.6 * dt * pace(4.6); p.out = true; this.world.touch(p.x, p.z, .3, p.y + .4, p.y + 1.5, (nx, nz, d) => { p.x += nx * d; p.z += nz * d; }); p.y += (this.world.at(p.x, p.z, p.y + .6).y - p.y) * min(1, 15 * dt); p.danger = true; continue; }
      if (p.out) { p.out = false; p.pause = .8 + random(); p.off2 = [p.x - a.x - ux * p.s, p.z - a.z - uz * p.s]; }
      p.scared = max(0, (p.scared ?? 0) - dt); let go = p.pace * (p.scared ? 1.7 : 1); const wx = p.x - who.x, wz = p.z - who.z, wd = hypot(wx, wz); p.mode = '';
      p.hold = max(0, (p.hold ?? 0) - dt); if (p.saying > 0) p.mode = 'talk'; if ((who.foot && wd < 1.5) || (p.hold > 0 && wd < 16 && !a.road && !b.road)) { go = 0; p.yaw += wrap(atan2(-wx, wz) - p.yaw) * (1 - exp(-6 * dt)); p.look = 0; } if (p.pause > 0) { p.pause -= dt; go = 0; } else if (b.road && !a.road && p.s > l - 1.2 && !p.off2) { // am Strassenrand warten, bis frei ist oder die Ampel den Autos Rot zeigt
        if (this.signals?.busy(p.x, p.z, ux, uz)) { go = 0; p.pause = .5 + random() * .4; }
        for (const c of cars) { const dx = p.x + ux * 3 - c.x, dz = p.z + uz * 3 - c.z, d = hypot(dx, dz), f = dx * sin(c.yaw) - dz * cos(c.yaw); if (d < 6 + c.v * 2.6 && f > -4 && c.v > .6 && abs(p.y - c.y) < 2) { go = 0; p.pause = .4 + random() * .4; break; } } }
      p.speed += (go - p.speed) * (1 - exp(-7 * dt)); p.s += p.speed * dt; p.phase += p.speed * dt * pace(p.speed); if (p.s > l) { p.s -= l; p.i++; if (p.i > 24) { P.splice(0, 16); p.i -= 16; } } if (p.off2) { const f = exp(-dt * (p.speed > .3 ? 1.1 : 0)); p.off2[0] *= f; p.off2[1] *= f; if (abs(p.off2[0]) + abs(p.off2[1]) < .03) p.off2 = null; }
      const q0 = P[p.i], q1 = P[p.i + 1] ?? q0, ll = hypot(q1.x - q0.x, q1.z - q0.z) || 1e-6, tx = q0.x + (q1.x - q0.x) * p.s / ll + (p.off2?.[0] ?? 0), tz = q0.z + (q1.z - q0.z) * p.s / ll + (p.off2?.[1] ?? 0), mx = tx - p.x, mz = tz - p.z; p.x = tx; p.z = tz; if (go > 0 && hypot(mx, mz) > 1e-4) p.yaw += wrap(atan2(mx, -mz) - p.yaw) * (1 - exp(-9 * dt)); p.danger = !!(q0.road || q1.road || p.off2); const y = this.world.at(p.x, p.z, p.y + .7).y; p.y += abs(y - p.y) > 1.5 ? y - p.y : (y - p.y) * min(1, 14 * dt);
    }
  }
  back(p) { const P = p.path; let best = 1e9; for (let k = 0; k + 1 < P.length; k++) { const d = hypot(P[k].x - p.x, P[k].z - p.z); if (d < best) { best = d; p.i = k; } } p.s = 0; const a = P[p.i]; p.off2 = [p.x - a.x, p.z - a.z]; p.pause = 1.2; p.scared = 4; p.down = 0; }
  /** Autos gegen Passanten. bodies: [{x, z, yaw, vx, vz, half:[b, l]}] */
  strike(bodies, onHit) { for (const p of this.list) if (!(p.down > 0)) for (const c of bodies) { const dx = p.x - c.x, dz = p.z - c.z; if (abs(dx) > 3 || abs(dz) > 3 || abs(p.y - c.y) > 1.5) continue; const s = sin(c.yaw), k = cos(c.yaw), f = dx * s - dz * k, q = dx * k + dz * s; if (abs(f) > c.half[1] + .25 || abs(q) > c.half[0] + .25) continue; const v = hypot(c.vx, c.vz); if (v < 2.2) { const e = Math.sign(q) || 1, d = c.half[0] + .26 - abs(q); p.x += k * e * d; p.z += s * e * d; p.off2 = [(p.off2?.[0] ?? 0) + k * e * d, (p.off2?.[1] ?? 0) + s * e * d]; continue; } p.down = 3.4 + random(); const u = min(v * .75, 11); p.vx = c.vx / v * u + k * Math.sign(q) * 1.5; p.vz = c.vz / v * u + s * Math.sign(q) * 1.5; p.vy = min(4.5, 1.5 + v * .16); p.yaw = atan2(-c.vx, c.vz); if (c.mine) p.grudge = 'umgefahren'; onHit?.(p, v); } }
}
