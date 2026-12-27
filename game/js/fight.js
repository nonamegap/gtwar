// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Boxen: Q schlaegt, R deckt. Manche schlagen zurueck, andere laufen davon. Wer k. o. geht, steht wieder auf.
import { pace } from './figure.js';
import { nameOf } from './talk.js';
const { hypot, sin, cos, atan2, exp, max, min, random, PI, abs } = Math, wrap = (a) => atan2(sin(a), cos(a)), JAB = .28;
export const BOX = { reach: 1.5, brave: .72, regen: 14 };

export class Fight {
  constructor(o) { Object.assign(this, o); this.hp = 100; this.calm = 99; this.cool = 0; this.t = 0; this.due = []; this.bar = document.querySelector('#fight'); this.last = null; }
  get foes() { return this.people.list.filter((p) => p.fight === 'box'); }
  reach(r, front) { const w = this.walker, s = sin(w.yaw), c = cos(w.yaw); let best = r, F = null; for (const p of this.people.list) { if (p.down > 0 || abs(p.y - w.y) > 1.2) continue; const dx = p.x - w.x, dz = p.z - w.z, d = hypot(dx, dz) || 1e-6; if (d < best && (dx * s - dz * c) / d > front) { best = d; F = p; } } return F; }
  punch() {
    const w = this.walker; if (w.down > 0 || this.cool > 0 || w.block) return; this.cool = .36; this.calm = 0; w.fist = -(w.fist || 1); w.jab = JAB; const T = this.reach(2.2, -.3); if (T) { w.yaw = atan2(T.x - w.x, -(T.z - w.z)); if (hypot(T.x - w.x, T.z - w.z) > 1) { w.vx += sin(w.yaw) * 2; w.vz -= cos(w.yaw) * 2; } }
    this.due.push([this.t + .1, () => { const p = this.reach(BOX.reach, .35); if (p) this.hit(p); }]);
  }
  push(p, ux, uz, d) { p.x += ux * d; p.z += uz * d; this.world.touch(p.x, p.z, .3, p.y + .4, p.y + 1.5, (nx, nz, q) => { p.x += nx * q; p.z += nz * q; }); }
  hit(p) {
    const w = this.walker, dx = p.x - w.x, dz = p.z - w.z, d = hypot(dx, dz) || 1, ux = dx / d, uz = dz / d; this.sound.bang(.05); this.last = p; if (this.talk.partner?.n === p) this.talk.close();
    const guard = p.fight === 'box' && random() < .18; p.hp = (p.hp ?? 100) - (guard ? 5 : 13 + random() * 10); p.reel = guard ? .3 : 1; p.stun = guard ? .1 : .34; this.push(p, ux, uz, .16);
    if (p.hp <= 0) { this.free(p, true); p.hp = 100; p.anger = 0; p.down = 5.5; p.vx = ux * 2.6; p.vz = uz * 2.6; p.vy = 2.2; p.yaw = atan2(-ux, uz); p.grudge = 'ko'; this.sound.bang(.12); this.hud.note(`K. o.! ${nameOf(this.talk, p)} geht zu Boden.`, 1800); return; }
    const angry = p.anger > 0; if (angry) p.anger--; if (!p.fight) { p.fight = angry || random() < BOX.brave && this.foes.length < 3 ? 'box' : 'flee'; p.left = 5; p.swing = .7; p.fist = 1; this.talk.say(p, 'ped', this.talk.pick(this.talk.tongue(p), 'passant.schlag')); for (const q of this.people.list) if (q !== p && !q.fight && hypot(q.x - p.x, q.z - p.z) < 9) q.scared = 5; }
  }
  /** Nach zu vielen Beleidigungen: die Person faengt selbst an. */
  provoke(p) { if (p.fight || p.down > 0) return; p.fight = 'box'; p.hp = 100; p.swing = .8; p.fist = 1; p.hold = 0; p.saying = 0; this.last = p; this.calm = 0; for (const q of this.people.list) if (q !== p && !q.fight && hypot(q.x - p.x, q.z - p.z) < 9) q.scared = 4; }
  /** Zurueck in den normalen Alltag. */
  free(p, down) { p.fight = null; p.guard = p.punch = p.jab = 0; if (!down) this.people.back(p); }
  stop() { for (const p of this.people.list) if (p.fight) this.free(p); this.due = []; const w = this.walker; w.guard = w.punch = w.jab = w.reel = 0; w.block = false; this.hp = 100; this.calm = 99; this.bar.hidden = true; }
  hurt(p) {
    const w = this.walker, dx = w.x - p.x, dz = w.z - p.z, d = hypot(dx, dz) || 1; if (d > BOX.reach + .1 || p.stun > 0 || p.fight !== 'box' || w.down > 0) return; const ux = dx / d, uz = dz / d, safe = w.block && -(ux * sin(w.yaw) - uz * cos(w.yaw)) > .2; this.calm = 0; this.last = p;
    this.hp -= safe ? 2 : 8 + random() * 7; w.vx += ux * (safe ? .6 : 1.8); w.vz += uz * (safe ? .6 : 1.8); w.reel = safe ? .2 : 1; this.sound.bang(safe ? .02 : .06);
    if (this.hp <= 0) { this.hp = 0; w.block = false; w.fall(ux * 3, uz * 3); this.hud.note(`K. o.! ${nameOf(this.talk, p)} gewinnt.`, 2200); for (const q of this.foes) { q.anger = 0; this.free(q); } this.talk.say(p, 'ped', this.talk.pick(this.talk.tongue(p), 'passant.sieg')); }
  }
  update(dt, foot, block) {
    const w = this.walker, W = this.world, ease = (o, k, v, r) => { o[k] = (o[k] ?? 0) + (v - (o[k] ?? 0)) * (1 - exp(-r * dt)); }, jab = (o) => { o.jab = max(0, (o.jab ?? 0) - dt); o.punch = o.jab > 0 ? sin(PI * (1 - o.jab / JAB)) : 0; };
    for (const p of this.people.list) if (p.anger || p.heat > .01) ease(p, 'heat', [0, .18, .45, 1][min(3, p.anger ?? 0)], 3);  // je wuetender, desto roeter
    this.t += dt; this.cool = max(0, this.cool - dt); this.calm += dt; if (!foot) { if (this.calm < 90 || this.foes.length) this.stop(); return; }
    for (const q of this.due.filter((q) => q[0] <= this.t)) q[1](); this.due = this.due.filter((q) => q[0] > this.t);
    let near = null, nd = 3.2; for (const p of this.people.list) {
      if (p.reel) p.reel *= exp(-9 * dt); if (!p.fight && p.anger >= 3 && !(p.down > 0) && w.down <= 0 && this.talk.partner?.n !== p && this.t > (p.wild ?? 0) && hypot(p.x - w.x, p.z - w.z) < 5) this.provoke(p); if (!p.fight) continue; if (p.down > 0) { this.free(p, true); continue; } p.stun = max(0, (p.stun ?? 0) - dt); jab(p); const dx = w.x - p.x, dz = w.z - p.z, d = hypot(dx, dz) || 1e-6, away = p.fight === 'flee'; if (away ? (p.left -= dt) <= 0 : d > 16 || w.down > 0) { this.free(p); continue; }
      ease(p, 'guard', away ? 0 : 1, 10); const go = p.stun > 0 ? 0 : away ? 4.4 : d > 1.12 ? min(3.4, 1 + d) : d < .85 ? -1.3 : 0, k = away ? -1 : 1, ux = dx / d * k, uz = dz / d * k; p.yaw += wrap(atan2(ux, -uz) - p.yaw) * (1 - exp(-12 * dt)); const ox = p.x, oz = p.z; this.push(p, ux, uz, go * dt);
      const g = W.at(p.x, p.z, p.y + .6); if (g.water || abs(g.y - p.y) > .9) { p.x = ox; p.z = oz; } else p.y += (g.y - p.y) * min(1, 15 * dt); p.speed = abs(go); p.phase += go * dt * pace(go); p.mode = '';
      if (away) continue; if (d < nd) { nd = d; near = p; } p.swing -= dt; if (d < 1.4 && p.swing <= 0 && !p.stun) { p.swing = .75 + random() * .95; p.jab = JAB; p.fist = -(p.fist || 1); this.due.push([this.t + .13, () => this.hurt(p)]); }
    }
    jab(w); if (w.reel) w.reel *= exp(-9 * dt); w.block = !!block && w.down <= 0; const on = !!near || this.calm < 2.5 || w.block; ease(w, 'guard', on && w.down <= 0 ? 1 : 0, 12); if (near && w.down <= 0) { w.yaw += wrap(atan2(near.x - w.x, -(near.z - w.z)) - w.yaw) * (1 - exp(-16 * dt)); } if (w.block) { w.vx *= exp(-4 * dt); w.vz *= exp(-4 * dt); }
    if (this.hp <= 0 && w.down <= 0) this.hp = 60; if (this.calm > 5) this.hp = min(100, this.hp + BOX.regen * dt);
    const F = near ?? (this.last?.fight === 'box' ? this.last : null), show = !!F || (this.hp < 100 && this.calm < 12); this.bar.hidden = !show; if (show) { const [a, b] = this.bar.children; a.querySelector('b').style.width = `${max(0, this.hp)}%`; b.style.visibility = F ? '' : 'hidden'; if (F) { b.querySelector('span').textContent = nameOf(this.talk, F); b.querySelector('b').style.width = `${max(0, F.hp ?? 100)}%`; } }
  }
}
