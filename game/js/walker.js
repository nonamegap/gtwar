// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Zu Fuss: laufen, rennen, springen. Bietet dieselben Felder wie der Wagen, damit Kamera und Anzeigen beides koennen.
import * as THREE from 'three';
import { pace } from './figure.js';
const { sin, cos, hypot, atan2, max, min, abs, exp } = Math, R = .3;
export const WALK = { walk: 2.4, run: 8.6, jump: 4.7, step: .5, swim: 1.7, crawl: 17, deep: 1.3 };  // deep: so weit haengen die Fuesse beim Schwimmen unter dem Wasserspiegel

export class Walker {
  constructor(world) { this.world = world; this.color = new THREE.Color('#f0641e'); this.place(0, 0, 0); }
  place(x, z, yaw, y) { Object.assign(this, { x, z, yaw, vx: 0, vz: 0, vy: 0, tumble: 0, speed: 0, side: 0, swim: 0, wade: false, phase: 0, t: 0, lie: 0, down: 0, wet: 0, crash: 0, mode: '', air: 0, cls: 0 }); this.y = this.world.at(x, z, y ?? 1e9).y; }
  /** Umgefahren werden: hinfallen, liegen, aufstehen. */
  fall(vx, vz) { if (this.down > 0) return; this.down = 2.6; this.vx = vx; this.vz = vz; this.vy = 2.4; }
  /** Aus dem fahrenden Auto springen: sich mit dem Schwung ueberschlagen, bis er aufgebraucht ist. */
  roll(vx, vz, vy = 2) { this.down = 1.5; this.tumble = .01; this.vx = vx; this.vz = vz; this.vy = vy; this.air = 1; this.yaw = atan2(vx, -vz); }
  /** Purzelbaum weiterdrehen; endet auf dem Ruecken, danach steht die Figur auf. */
  spin(dt) {
    const v = hypot(this.vx, this.vz), end = this.tumble + ((4.8 - this.tumble % 6.283) + 6.283) % 6.283; this.down = max(this.down, 1.3);
    if (v > 2.4 || this.air > .3) { this.tumble += min(13, 3 + v * .75) * dt; if (v > 1) this.yaw = atan2(this.vx, -this.vz); return; }
    this.tumble = min(end, this.tumble + max(3.5, (end - this.tumble) * 5) * dt); if (end - this.tumble < .06) { this.tumble = 0; this.lie = 1; }
  }
  step(dt, input, cam) {
    const W = this.world; this.t += dt; const f = input.up - input.down, r = input.right - input.left, l = hypot(f, r), S = this.wade, top = S ? (input.run ? WALK.crawl : WALK.swim) : input.run ? WALK.run : WALK.walk, free = this.down <= 0;
    let wx = 0, wz = 0; if (l && free) { wx = (sin(cam) * f + cos(cam) * r) / l * top; wz = (-cos(cam) * f + sin(cam) * r) / l * top; }
    const roll = this.tumble > 0, grip = S ? 2.6 : this.air > .08 ? (l && free ? 1.6 : .06) : roll ? .55 + 3 / max(2, hypot(this.vx, this.vz)) : free ? 10 : 2.2, k = 1 - exp(-grip * dt); this.vx += (wx - this.vx) * k; this.vz += (wz - this.vz) * k; this.down = max(0, this.down - dt); if (roll) { if (S) this.tumble = 0; else this.spin(dt); } this.lie += ((this.down > .55 && !this.tumble ? 1 : 0) - this.lie) * (1 - exp(-7 * dt));
    if (input.hand && this.air < .08 && free && !S) { this.vy = WALK.jump; this.air = 1; } this.vy -= 13 * dt;
    // Steile Boeschungen bremsen, statt durch sie hindurchzulaufen
    const F = S ? this.flow?.(this.x, this.z) : null, nx = this.x + (this.vx + (F?.[0] ?? 0)) * dt, nz = this.z + (this.vz + (F?.[1] ?? 0)) * dt, g1 = W.at(nx, nz, this.y); if (g1.y > this.y + (S ? WALK.deep + 1.9 : WALK.step) && !g1.deck) { this.vx *= .2; this.vz *= .2; } else { this.x = nx; this.z = nz; }
    for (let i = 0; i < 2; i++) W.touch(this.x, this.z, R, this.y + (S ? WALK.deep + .3 : .35), this.y + (S ? WALK.deep + 1 : 1.6), (ax, az, d) => { this.x += ax * d; this.z += az * d; const vn = this.vx * ax + this.vz * az; if (vn < 0) { this.vx -= ax * vn; this.vz -= az * vn; } });
    this.y += this.vy * dt; const g = W.at(this.x, this.z, this.y), water = g.water, floor = water ? g.y - WALK.deep : g.y; this.wade = water && this.y < g.y - .4; this.level = g.y; this.swim += ((this.wade ? 1 : 0) - this.swim) * (1 - exp(-6 * dt)); if (this.wade) this.down = 0; this.cls = g.cls; this.wet = water && this.y < g.y - .5 ? this.wet + dt : 0;
    if (this.y <= floor || (this.vy <= 0 && this.air < .08 && this.y - floor < .35)) { if (this.vy < -9 && !water && !roll) { if (hypot(this.vx, this.vz) > 5) this.roll(this.vx * .8, this.vz * .8, 0); else this.fall(this.vx * .5, this.vz * .5); } this.y += (floor - this.y) * (floor > this.y ? min(1, 18 * dt) : 1); if (floor - this.y > .6) this.y = floor; this.vy = 0; this.air = 0; } else this.air += dt;
    this.speed = hypot(this.vx, this.vz); if (S && !l && F && (F[0] || F[1])) { const d = atan2(F[0], -F[1]) - this.yaw; this.yaw += atan2(sin(d), cos(d)) * (1 - exp(-.7 * dt)); } else if (this.speed > .25 && free) { let d = atan2(this.vx, -this.vz) - this.yaw; d = atan2(sin(d), cos(d)); this.yaw += d * (1 - exp(-11 * dt)); } this.phase += this.speed * dt * pace(this.speed); this.mode = this.air > .12 ? 'air' : '';
  }
}
