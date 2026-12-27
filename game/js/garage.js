// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Tiefgaragen: Rampe im Ausschnitt des Bodens, Halle unter dem Haus. Masse kommen fertig aus tile.json (garages).
import * as THREE from 'three';
import { col } from './geo.js';
const { max, min, abs, round } = Math;

export class Garage {
  constructor(d, heightAt) {
    Object.assign(this, d); const p = this.point(this.L, 0), q = this.w / 2; this.top = [-1, 1].map((s) => { const e = this.point(this.L + .1, s * q); return heightAt(e[0], e[1]); }); this.mid = p; this.R = max(this.L, this.D + 2, this.W) + 4;
  }
  point(a, b) { return [this.x + this.u[0] * a + this.r[0] * b, this.z + this.u[1] * a + this.r[1] * b]; }
  /** Hoehe der Rampe a Meter vor dem Tor, b Meter seitlich: unten und oben ausgerundet. */
  slope(a, b) { const t = min(1, max(0, (a - .6) / (this.L - .6))), e = t < .12 ? t * t / .24 : t > .88 ? .88 - (1 - t) ** 2 / .24 : t - .06, k = e / .88, s = (b / this.w + .5); return this.floor + (this.top[0] + (this.top[1] - this.top[0]) * s - this.floor) * min(1, max(0, k)); }
  local(x, z) { const dx = x - this.x, dz = z - this.z; return abs(dx) > this.R || abs(dz) > this.R ? null : [dx * this.u[0] + dz * this.u[1], dx * this.r[0] + dz * this.r[1]]; }
  /** Boden der Garage an (x, z) oder null; y = Hoehe des Fragenden, damit das Haus darueber unberuehrt bleibt. */
  at(x, z, y) { const l = this.local(x, z); if (!l) return null; const [a, b] = l; if (a >= 0 && a <= this.L && abs(b) <= this.w / 2) return this.slope(a, b); return a < .05 && a > -this.D && abs(b - this.off) < this.W / 2 && y < this.base - .3 ? this.floor : null; }
  /** Decke ueber einem Punkt in der Halle. */
  roof(x, z, y) { const l = this.local(x, z); return l && l[0] < 0 && l[0] > -this.D && abs(l[1] - this.off) < this.W / 2 && y < this.base ? this.base - .3 : null; }

  build(B, N, wall, heightAt) {
    const g = this, f = g.floor, roof = g.base - .28, tar = col('#77736d'), floor = col('#8f8d88'), wallC = col('#c9c5b8'), band = col('#e0b52b'), ceil = col('#b4b1a8'), white = col('#f2f0e8'), h = g.w / 2, P = (a, b, y) => { const q = g.point(a, b); return [q[0], y, q[1]]; };
    const bar = (a0, b0, a1, b1, y0, y1, c, w = .24, solid = true) => { const p = P(a0, b0, y0), q = P(a1, b1, y0); B.beam(p, q, w, y1 - y0, c); if (solid) wall(p[0], p[2], q[0], q[2], y0 - .2, y1, w / 2); };
    // Rampe mit Stuetzwaenden und Bruestung
    const n = 13; for (let i = 0; i < n; i++) { const a = i / n * g.L, b = (i + 1) / n * g.L; B.quad(P(a, -h, g.slope(a, -h)), P(a, h, g.slope(a, h)), P(b, h, g.slope(b, h)), P(b, -h, g.slope(b, -h)), tar);
    }
    const lip = (a, s) => { const e = P(a, s * (h + .7), 0); return heightAt(e[0], e[2]) + .85 - .7 * min(1, max(0, (a - g.L + 3) / 3)); };  // Bruestung folgt dem Gelaende
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = i / n * g.L, b = (i + 1) / n * g.L, ta = max(lip(a, s), g.slope(a, s * h) + .15), tb = max(lip(b, s), g.slope(b, s * h) + .15), ba = g.slope(a, s * h) - .3, bb = g.slope(b, s * h) - .3, m = s * (h - .02), o = s * (h + .24); B.quad(P(a, m, ba), P(b, m, bb), P(b, m, tb), P(a, m, ta), wallC); B.quad(P(a, o, ba), P(b, o, bb), P(b, o, tb), P(a, o, ta), wallC); B.quad(P(a, m, ta), P(b, m, tb), P(b, o, tb), P(a, o, ta), white); const u = P(a, s * (h + .1), 0), v = P(b, s * (h + .1), 0); wall(u[0], u[2], v[0], v[2], min(ba, bb), max(ta, tb), .12); if (i === n - 1) B.quad(P(b, m, bb), P(b, o, bb), P(b, o, tb), P(b, m, tb), wallC); }
    for (let a = 2; a < g.L - 2; a += 2.4) for (const s of [-.9, .9]) B.quad(P(a, s - .5, g.slope(a, s) + .02), P(a, s + .5, g.slope(a, s) + .02), P(a + .1, s + .5, g.slope(a + .1, s) + .02), P(a + .1, s - .5, g.slope(a + .1, s) + .02), floor);
    // Halle
    const L = g.off - g.W / 2, R = g.off + g.W / 2, D = -g.D; B.quad(P(0, L, f), P(0, R, f), P(D, R, f), P(D, L, f), floor); B.quad(P(0, L, roof), P(D, L, roof), P(D, R, roof), P(0, R, roof), ceil);
    bar(D, L, D, R, f, roof, wallC); bar(D, L, -.2, L, f, roof, wallC); bar(D, R, -.2, R, f, roof, wallC); if (-h - .2 > L) bar(-.2, L, -.2, -h - .1, f, roof, wallC); if (h + .2 < R) bar(-.2, h + .1, -.2, R, f, roof, wallC);
    const gate = min(roof, f + 2.75); bar(-.1, -h - .1, -.1, h + .1, gate - .1, roof + .5, wallC, .4, false); for (let i = 0; i < 8; i++) { const b = -h + (i + .5) * g.w / 8; B.beam(P(.12, b - g.w / 16, gate - .1), P(.12, b + g.w / 16, gate - .1), .04, .22, i % 2 ? col('#22252a') : band); }
    for (const b of [L + .15, R - .15]) B.beam(P(D, b, f + .9), P(-.3, b, f + .9), .04, .25, band);
    for (const b of [L + 5.6, R - 5.6]) for (let a = -8.2; a > D + 2; a -= 7.8) { const p = P(a, b, f); if (abs(b) < h + .3) continue; B.box(p[0], f, p[2], .45, roof - f, .45, wallC); B.box(p[0], f + .2, p[2], .47, .9, .47, band); wall(p[0], p[2], p[0], p[2], f - .2, roof, .25); }
    for (const [b, s] of [[L, 1], [R, -1]]) for (let a = -3; a > D + .5; a -= 2.6) B.quad(P(a - .05, b + s * .2, f + .02), P(a + .05, b + s * .2, f + .02), P(a + .05, b + s * 5.2, f + .02), P(a - .05, b + s * 5.2, f + .02), white);
    for (let b = L + 3; b < R - 2; b += max(4, (R - L - 6) / 3)) for (let a = -4; a > D + 2; a -= 5) N.beam(P(a, b, roof - .1), P(a - 1.8, b, roof - .1), .22, .07, white);
    const S = P(g.L - .5, h + .75, 0), y = heightAt(S[0], S[2]); B.box(S[0], y, S[2], .07, 2.5, .07, col('#8a9298'));
  }
}
