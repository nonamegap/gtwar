// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Arcade mit Gewicht: ebenes Zweispurmodell mit Schlupf, dazu vier Federn fuer Hoehe, Nicken und Wanken. Feste Schritte von 1/120 s.
import { KINDS } from './fleet.js';

const { sin, cos, abs, min, max, hypot, atan, atan2, sign, sqrt, PI } = Math, clamp = (v, a, b) => min(b, max(a, v));
export const STEP = 1 / 120;
// Hier laesst sich das Fahrgefuehl einstellen.
export const TUNE = { mass: 1080, inertia: 1500, front: 1.2, rear: 1.22, power: 88000, pull: 5600, reverse: 3600, grip: 1.12, bite: 9, drag: 0.55, roll: 190, brake: 0.95, steer: 0.62, spring: 1.75, damp: 0.38, handGrip: 0.5, bounce: 0.22 };
const GRIP = [.72, 1, 1, .92, .74, .6, .7, .75, .6, .68, .97, .95, 1], ROUGH = [.012, 0, 0, .005, .018, 0, .035, .006, .03, .014, .003, .001, .002];
export const BUMPERS = [[0, -1.35, .62], [0, -.45, .8], [0, .45, .8], [0, 1.25, .62], [-.58, -1.72, .24], [.58, -1.72, .24], [-.56, 1.65, .24], [.56, 1.65, .24]];

export class Car {
  constructor(world, kind = 'kompakt') { this.world = world; this.use(kind); this.listeners = {}; this.reset({ x: 0, z: 0, yaw: 0 }); }
  /** Fahrwerk, Motor und Radstand des Wagentyps uebernehmen. */
  use(kind) {
    this.kind = kind; const S = this.spec = KINDS[kind], T = this.tune = { ...TUNE, ...S.tune }, n = S.gears, vmax = Math.cbrt(T.power / T.drag) * .98; this.bumpers = BUMPERS.map(([r, z, R]) => [r * S.half[0] / .84, z * S.half[1] / 2.02, R]);
    this.tops = [...Array(n)].map((_, i) => vmax * ((i + 1) / n) ** (n > 5 ? 1.12 : 1.02)); this.gear = 1; this.shift = 0; this.rpm = 0; this.sincegear = 9;
  }
  /** Automatik: gear -1 rueckwaerts, sonst 1..n; rpm 0..1 zwischen Leerlauf und Begrenzer. Beim Schalten faellt kurz der Zug weg. */
  gearbox(v, go, on) {
    const n = this.tops.length, dt = STEP; this.shift = max(0, this.shift - dt); this.sincegear += dt; if (v < -.5 || (go < 0 && v < .6)) this.gear = -1; else if (this.gear < 0) this.gear = 1; const top = this.gear < 0 ? 10 : this.tops[this.gear - 1], real = abs(v) / top; let want = real;
    if (this.gear > 0 && !this.shift && this.sincegear > .5 && on > .3) { const up = go > 0 ? .95 : .5, down = this.gear > 1 ? v / this.tops[this.gear - 2] : 9; let g = this.gear; if (real > up && g < n) g++; else if (g > 1 && down < (go > 0 ? .78 : .34)) g--; if (g !== this.gear) { this.gear = g; this.shift = this.spec.shift; this.sincegear = 0; this.onShift?.(); } }
    if (on < .3 && go > 0) want = 1; else if (go > 0 && this.gear === 1) want = max(real, .3); if (this.shift && go > 0) want *= .75; this.rpm += (min(1.02, want) - this.rpm) * (1 - Math.exp(-(this.shift ? 22 : 13) * dt)); return this.shift ? .15 : 1;
  }
  reset({ x, z, yaw, y }) { Object.assign(this, { x, z, yaw, vx: 0, vz: 0, vy: 0, w: 0, pitch: 0, roll: 0, vp: 0, vr: 0, steer: 0, comp: [0, 0, 0, 0], load: [0, 0, 0, 0], h: [0, 0, 0, 0], wet: 0, slip: 0, speed: 0, side: 0, air: 0, cls: 1, crash: 0, throttle: 0, braking: false, t: 0 }); this.y = this.world.at(x, z, y === undefined ? undefined : y + .6).y + .05; }
  step(input) {
    const dt = STEP, T = this.tune, WHEELS = this.spec.wheels, m = T.mass, G = 9.81, W = this.world, s = sin(this.yaw), c = cos(this.yaw); this.t += dt;
    // Federn
    const k = m / 4 * (2 * PI * T.spring) ** 2, sag = m * G / 4 / k, d = 2 * T.damp * sqrt(k * m / 4); let sum = 0, tp = 0, tr = 0, wet = 0, rough = 0, grip = 0;
    for (let i = 0; i < 4; i++) { const [r, z] = WHEELS[i], f = -z, g = W.at(this.x + s * f + c * r, this.z - c * f + s * r, this.y + .4); let h = g.y; if (g.water) { wet++; h -= 3; } const q = g.deck ? 1 : g.cls; rough = max(rough, ROUGH[q]); grip += GRIP[q] / 4; if (i === 0) this.cls = q;
      h += ROUGH[q] * sin((this.x + this.z * .7) * 5 + i * 2); this.h[i] = h; let comp = h - (this.y + this.pitch * f + this.roll * r) + sag; const rate = clamp((comp - this.comp[i]) / dt, -2, 2); this.comp[i] = comp; let F = 0; if (comp > 0) { F = max(0, k * comp + d * rate); if (comp > .24) F += k * 5 * (comp - .24); F = min(F, m * G * 2.5); } this.load[i] = F; sum += F; tp += F * f; tr += F * r; }
    if (wet >= 3 && this.y < min(...this.h) + 2.6) { this.wet += dt; this.vy += (2.2 - this.vy * 2.5) * dt; this.vx *= 1 - 2.2 * dt; this.vz *= 1 - 2.2 * dt; } else this.wet = max(0, this.wet - dt);
    this.vy += (sum / m - G) * dt; this.y += this.vy * dt; const floor = max(...this.h) - .32; if (this.y < floor - .1 && !wet) { this.y += (floor - this.y) * .3; this.vy = max(this.vy, 0); }
    const on = min(1, sum / (m * G * .5)); this.air = on < .05 ? this.air + dt : 0;

    // Geschwindigkeit im Wagen: v nach vorn, u nach rechts
    let v = this.vx * s - this.vz * c, u = this.vx * c + this.vz * s; const Nf = min(this.load[0] + this.load[1], m * G), Nr = min(this.load[2] + this.load[3], m * G), mu = T.grip * grip * (W.slick ?? 1);
    let go = input.up - input.down, brake = 0, drive = 0; if (go > 0 && v < -.6 || go < 0 && v > .6) brake = 1; else drive = go;
    const slope = [(this.h[0] + this.h[1] - this.h[2] - this.h[3]) / 2 / (T.front + T.rear), (this.h[1] + this.h[3] - this.h[0] - this.h[2]) / 2 / 1.44], steep = clamp((.95 - slope[0]) * 3, 0, 1);
    this.throttle = abs(drive); this.braking = brake > 0 || input.hand > 0;
    const speed = hypot(v, u), drift = speed > 6 && v > 3 ? clamp(atan2(u, v), -.5, .5) : 0, lock = T.steer / (1 + (abs(v) / 15) ** 1.35), aim = clamp((input.right - input.left) * lock + drift * .55, -T.steer, T.steer);
    this.steer += clamp(aim - this.steer, -4.2 * dt, 4.2 * dt) * (1 + (sign(aim - this.steer) !== sign(this.steer) ? .6 : 0));
    const pull = this.gearbox(v, go, on); let Fx = drive > 0 ? min(T.power / max(v, 3), T.pull) * drive * steep * pull : drive * (v > -9 ? T.reverse : 0); Fx = clamp(Fx, -mu * Nf, mu * Nf); const side = (N, used, g) => sqrt(max(0, (N * g) ** 2 - used ** 2 * .6));
    const uf = (u + this.w * T.front) * cos(this.steer) - v * sin(this.steer), ur = u - this.w * T.rear, V = max(abs(v), 2.5), tyre = (lat, N, lim) => { const F = lim * sin(1.5 * atan(T.bite * atan(lat / V))); return -sign(F) * min(abs(F), abs(lat) * 260 / dt * .5); };
    const hand = input.hand ? T.handGrip : 1, Ff = tyre(uf, Nf, side(Nf, Fx, mu)), Fr = tyre(ur, Nr, side(Nr, 0, mu * hand * 1.04));
    let stop = brake * T.brake * mu * (Nf + Nr) + input.hand * mu * Nr * .7 + T.roll * on + rough * 18000 * on; if (!go && !input.hand && abs(v) < 1.2) stop += 2500 * on; stop += abs(v) * 14 * on;
    let ax = (Fx - Ff * sin(this.steer)) / m - T.drag * v * abs(v) / m - G * slope[0] * on, ay = (Ff * cos(this.steer) + Fr) / m - G * slope[1] * on * (speed < 1 ? .1 : 1);
    const v1 = v + ax * dt; const dv = stop / m * dt; const v2 = abs(v1) <= dv ? 0 : v1 - sign(v1) * dv; ax = (v2 - v) / dt;
    this.w += (T.front * Ff * cos(this.steer) - T.rear * Fr) / T.inertia * dt; this.w *= 1 - (.6 * on + .1) * dt;
    if (speed < .4 && !go) { u *= .9; this.w *= .9; }
    v = v2; u += ay * dt; this.vx = s * v + c * u; this.vz = -c * v + s * u; this.speed = v; this.side = u; this.slip = on * clamp((abs(ur) - 1.6) / 5 + (input.hand && speed > 4 ? .35 : 0) + (brake && speed > 9 ? .25 : 0), 0, 1);

    // Nicken und Wanken
    this.vp += (tp + m * ax * .42) / (m * 1.15) * dt; this.vr += (tr + m * ay * .34) / (m * .34) * dt; this.vp *= 1 - 1.5 * dt; this.vr *= 1 - 2.5 * dt; this.pitch = clamp(this.pitch + this.vp * dt, -.9, .9); this.roll = clamp(this.roll + this.vr * dt, -.7, .7);
    this.x += this.vx * dt; this.z += this.vz * dt; this.yaw += this.w * dt; this.crash *= 1 - 5 * dt; this.solid();
  }
  /** Kreise entlang des Wagens gegen Waende und Steilhaenge. */
  solid() {
    const W = this.world;
    for (const [r, z, R] of this.bumpers) { const s = sin(this.yaw), c = cos(this.yaw), f = -z, px = this.x + s * f + c * r, pz = this.z - c * f + s * r, y = this.y + this.pitch * f;
      W.touch(px, pz, R, y + .25, y + 1.3, (nx, nz, deep) => this.push(px, pz, nx, nz, deep, R));
      const lim = y + .75, g = W.at(px, pz, y + .4); if (g.y > lim && !g.deck) { const h = g.y, gx = W.at(px + .5, pz, y + .4).y - W.at(px - .5, pz, y + .4).y, gz = W.at(px, pz + .5, y + .4).y - W.at(px, pz - .5, y + .4).y, l = hypot(gx, gz); if (l > .3) this.push(px, pz, -gx / l, -gz / l, min(.15, (h - lim) * .5), 0); } }
  }
  push(px, pz, nx, nz, deep, R) {
    const T = this.tune; this.x += nx * deep; this.z += nz * deep; const rx = px - nx * R - this.x, rz = pz - nz * R - this.z, vx = this.vx - this.w * rz, vz = this.vz + this.w * rx, vn = vx * nx + vz * nz; if (vn >= 0) return;
    const arm = rx * nz - rz * nx, j = -(1 + (vn < -2 ? T.bounce : 0)) * vn / (1 / T.mass + arm * arm / T.inertia), tx = -nz, tz = nx, vt = vx * tx + vz * tz, armT = rx * tz - rz * tx, jt = clamp(-vt / (1 / T.mass + armT * armT / T.inertia), -.3 * j, .3 * j);
    this.vx += (nx * j + tx * jt) / T.mass; this.vz += (nz * j + tz * jt) / T.mass; this.w = clamp(this.w + (arm * j + armT * jt) / T.inertia, -5, 5); if (-vn > 1.5) { this.crash = max(this.crash, min(1, -vn / 14)); this.onCrash?.(-vn); }
  }
}
