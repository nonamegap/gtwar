// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Unterfuehrungen und Hausdurchfahrten. Verlauf, Oeffnung und lichte Hoehe kommen fertig aus tile.json (tunnels, siehe pipeline/tunnel.py).
import { col } from './geo.js';
const { max, min, hypot, abs } = Math;
const TAR = col('#74716c'), WALK = col('#b9b2a3'), CON = col('#bdb8ab'), DARK = col('#8f8b81'), CEIL = col('#a5a196'), WHITE = col('#f0eee6'), RAIL = col('#3f8fa3'), LAMP = col('#fff3d6');

export class Tunnel {
  constructor(d, heightAt) {
    Object.assign(this, d); const P = this.p, n = P.length; this.S = [0]; for (let i = 1; i < n; i++) this.S.push(this.S[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2]));
    this.N = P.map((_, i) => { const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[2] - a[2]) || 1; return [-(b[2] - a[2]) / l, (b[0] - a[0]) / l]; });  // nach rechts
    if (this.house) for (const q of P) q[1] = heightAt(q[0], q[2]); else { this.edge = [0, n - 1].map((i) => [-1, 1].map((s) => heightAt(P[i][0] + this.N[i][0] * s * this.h, P[i][2] + this.N[i][1] * s * this.h))); }
    const X = P.map((q) => q[0]), Z = P.map((q) => q[2]), m = this.h + 1; this.x0 = min(...X) - m; this.x1 = max(...X) + m; this.z0 = min(...Z) - m; this.z1 = max(...Z) + m;
  }
  /** Lage im Tunnel: [Abschnitt, Anteil, seitlicher Abstand] oder null. */
  local(x, z) {
    if (x < this.x0 || x > this.x1 || z < this.z0 || z > this.z1) return null; let best = null, bd = 1e9; const P = this.p;
    for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = dx * dx + dz * dz || 1e-9, t = ((x - a[0]) * dx + (z - a[2]) * dz) / l; if ((i === 0 && t < -.02) || (i === P.length - 2 && t > 1.02)) continue; const u = min(1, max(0, t)), ex = x - a[0] - dx * u, ez = z - a[2] - dz * u, d = hypot(ex, ez); if (d < bd) { bd = d; best = [i, u, (ex * this.N[i][0] + ez * this.N[i][1] < 0 ? -1 : 1) * d]; } }
    return best && bd <= this.h + .02 ? best : null;
  }
  /** Fahrbahnhoehe; an den beiden Enden schliesst sie an das Gelaende an. */
  floor(i, t, o) { const P = this.p, y = P[i][1] + (P[i + 1][1] - P[i][1]) * t, s = i + t, n = P.length - 1, k = max(0, 1 - s / 3), q = max(0, 1 - (n - s) / 3), v = o / this.h * .5 + .5, w = (e, j) => e[0] + (e[1] - e[0]) * v - P[j][1]; return y + (k ? w(this.edge[0], 0) * k : 0) + (q ? w(this.edge[1], n) * q : 0); }
  covered(i, t) { return this.runs.some(([a, b]) => i + t > a && i + t < b); }
  /** Boden an (x, z) oder null. y = Hoehe des Fragenden: wer oben auf dem Damm steht, bleibt oben. */
  at(x, z, y) { if (this.house) return null; const l = this.local(x, z); if (!l) return null; const f = this.floor(...l); return this.covered(l[0], l[1]) && y > f + this.room + .1 ? null : f; }
  roof(x, z, y) { const l = this.local(x, z); if (!l) return null; if (this.house) { const q = this.p[l[0]][1] + this.room; return y < q ? q : null; } if (!this.covered(l[0], l[1])) return null; const f = this.floor(...l); return y < f + this.room + .1 ? f + this.room : null; }

  build(B, L, wall, heightAt) {
    const P = this.p, N = this.N, h = this.h, n = P.length, at = (i, o, y) => [P[i][0] + N[i][0] * o, y, P[i][2] + N[i][1] * o], R = this.room;
    if (this.house) {
      for (let i = 0; i + 1 < n; i++) for (const s of [-1, 1]) { const o = s * (h + .01), a = at(i, o, P[i][1] - .4), b = at(i + 1, o, P[i + 1][1] - .4), c = at(i + 1, o, P[i + 1][1] + R), d = at(i, o, P[i][1] + R); B.quad(a, b, c, d, CON); B.quad(d, c, b, a, CON); wall(a[0], a[2], b[0], b[2], a[1], c[1], .08); }
      for (let i = 0; i + 1 < n; i++) B.quad(at(i, -h, P[i][1] + R), at(i + 1, -h, P[i + 1][1] + R), at(i + 1, h, P[i + 1][1] + R), at(i, h, P[i][1] + R), CEIL); for (let i = 1; i + 1 < n; i += 3) L.box(P[i][0], P[i][1] + R - .1, P[i][2], .9, .07, .3, LAMP); return;
    }
    const f = (i, o) => i === n - 1 ? this.floor(n - 2, 1, o) : this.floor(i, 0, o), curb = this.car ? h - .72 : h, quad = (o0, o1, y0, y1, i, c) => B.quad(at(i, o0, f(i, o0) + y0), at(i, o1, f(i, o1) + y1), at(i + 1, o1, f(i + 1, o1) + y1), at(i + 1, o0, f(i + 1, o0) + y0), c);
    for (let i = 0; i + 1 < n; i++) {
      const inn = this.covered(i, .5); quad(-curb, curb, 0, 0, i, this.car ? TAR : WALK);
      if (this.car) for (const s of [-1, 1]) { const o = [s * curb, s * (h + .02)], k = min(1, i / 3, (n - 1 - i) / 3) * .12, q = min(1, (i + 1) / 3, (n - 2 - i) / 3) * .12, a = at(i, o[0], f(i, o[0]) + k), b = at(i, o[1], f(i, o[1]) + k), c = at(i + 1, o[1], f(i + 1, o[1]) + q), d = at(i + 1, o[0], f(i + 1, o[0]) + q); B.quad(a, b, c, d, WALK); B.quad(at(i, o[0], f(i, o[0]) - .02), a, d, at(i + 1, o[0], f(i + 1, o[0]) - .02), CON); }
      for (const s of [-1, 1]) {  // Seitenwaende: gedeckt bis zur Decke, davor bis ueber das Gelaende
        const o = s * h, e = s * (h + .28), ground = (j) => { const q = at(j, s * (h + .7), 0); return heightAt(q[0], q[2]); }, end = (j) => min(1, j / 2.5, (n - 1 - j) / 2.5), top = (j) => inn ? f(j, o) + R : max(ground(j) + .85 * end(j) + .04, f(j, o) + .12), ta = top(i), tb = top(i + 1), a = at(i, o, f(i, o) - .3), b = at(i + 1, o, f(i + 1, o) - .3), lo = min(a[1], b[1]);
        B.quad(a, b, at(i + 1, o, tb), at(i, o, ta), CON); wall(a[0], a[2], b[0], b[2], lo, max(ta, tb), .1); if (!inn) { B.quad(at(i, o, ta), at(i + 1, o, tb), at(i + 1, e, tb), at(i, e, ta), WHITE); B.quad(at(i, e, ta), at(i + 1, e, tb), at(i + 1, e, b[1]), at(i, e, a[1]), CON); }
        if (inn && this.car) B.quad(at(i, s * (h - .01), f(i, o) + .5), at(i + 1, s * (h - .01), f(i + 1, o) + .5), at(i + 1, s * (h - .01), f(i + 1, o) + .62), at(i, s * (h - .01), f(i, o) + .62), RAIL);
      }
      if (inn) { quad(-h, h, R, R, i, CEIL); if (i % 5 === 2) { const m = at(i, 0, f(i, 0) + R - .1), q = at(i + 1, 0, f(i + 1, 0) + R - .1); L.beam(m, q, .28, .08, LAMP); } }
      if (this.car && this.w > 5 && i % 4 < 2) quad(-.06, .06, .025, .025, i, WHITE);
    }
    for (const [i, s] of this.runs.flatMap(([a, b]) => [[a, -1], [b, 1]])) {  // Portale: Stirnwand vom Sturz bis ueber die Boeschung, Gelaender obenauf
      const y0 = f(i, 0) + R, G = [-1, 0, 1].map((k) => { const q = at(i, k * h, 0), j = min(n - 1, max(0, i - s)), r = at(j, k * h, 0); return max(heightAt(q[0], q[2]), heightAt(r[0], r[2])); }), y1 = max(y0 + .55, ...G.map((g) => g + .12)), H = h + .28, a = at(i, -H, y0), b = at(i, H, y0), t = .3 * s, A = [a[0] - N[i][1] * -t, y0, a[2] + N[i][0] * -t], C = [b[0] - N[i][1] * -t, y0, b[2] + N[i][0] * -t];
      const up = (p, y) => [p[0], y, p[2]]; for (const [p, q] of [[a, b], [A, C]]) { B.quad(p, q, up(q, y1), up(p, y1), CON); B.quad(up(p, y1), up(q, y1), q, p, CON); } B.quad(up(a, y1), up(b, y1), up(C, y1), up(A, y1), WHITE); B.quad(a, b, C, A, DARK); B.quad(A, a, up(a, y1), up(A, y1), CON); B.quad(b, C, up(C, y1), up(b, y1), CON); wall(a[0], a[2], b[0], b[2], y0, y1 + 1, .15);
      for (const y of [.45, .95]) B.beam(up(a, y1 + y), up(b, y1 + y), .06, .06, RAIL); for (let k = 0; k <= 5; k++) { const u = k / 5; B.box(a[0] + (b[0] - a[0]) * u, y1, a[2] + (b[2] - a[2]) * u, .06, 1, .06, RAIL); }
      if (this.car) for (let k = 0; k < 10; k++) { const u = k / 10, v = (k + 1) / 10, m = (q, y) => { const p = at(i, -h + 2 * h * q, y); return [p[0] + N[i][1] * (-t * .0) , p[1], p[2]]; }; const o = [N[i][1] * .02 * s, -N[i][0] * .02 * s], w = (q, y) => { const p = m(q, y); return [p[0] + o[0], y, p[2] + o[1]]; }; if (k % 2) continue; for (const d of [1, -1]) { const q = [w(u, y0 + .05), w(v, y0 + .05), w(v, y0 + .3), w(u, y0 + .3)].map((p) => [p[0] + o[0] * 14 * (d > 0 ? 1 : 0), p[1], p[2] + o[1] * 14 * (d > 0 ? 1 : 0)]); B.quad(...(d > 0 ? q : q.reverse()), col('#e0b52b')); } }
    }
  }
}
