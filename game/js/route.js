// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Schnellste Fahrroute auf dem Wegenetz: Einbahnstrassen, Tempolimits und ein kleiner Zuschlag pro Kreuzung.
const { hypot, atan2, sin, cos, min, max, abs } = Math, WALK = 1.4, CROSS = 2.5, TURN = 14;

/** Naechster Punkt auf einer Kante: Abstand d, Strecke s ab Anfang, Lage und Richtung. */
export function project(e, x, z) {
  const P = e.p; let best = null, run = 0; for (let i = 0; i + 5 < P.length; i += 3) { const dx = P[i + 3] - P[i], dz = P[i + 5] - P[i + 2], l = hypot(dx, dz); if (!l) continue; const t = min(1, max(0, ((x - P[i]) * dx + (z - P[i + 2]) * dz) / (l * l))), px = P[i] + dx * t, pz = P[i + 2] + dz * t, d = hypot(x - px, z - pz); if (!best || d < best.d) best = { e, d, s: run + l * t, x: px, y: P[i + 1] + (P[i + 4] - P[i + 1]) * t, z: pz, yaw: atan2(dx, -dz) }; run += l; } return best;
}
/** Alle fahrbaren Kanten in der Umgebung, naechste zuerst. */
export function roads(nav, x, z, slack = 25) {
  for (let r = 60; r < 4000; r *= 2) { const L = nav.near(x, z, r).filter((e) => e.main).map((e) => project(e, x, z)).filter((q) => q && q.d <= r).sort((a, b) => a.d - b.d); if (L.length) return L.filter((q) => q.d < L[0].d + slack).slice(0, 12); } return [];
}
const slice = (e, a, b) => { // Teilstueck zwischen den Strecken a und b, auch rueckwaerts
  const lo = min(a, b), hi = max(a, b), P = e.p, out = []; let run = 0; const at = (i, t) => [P[i] + (P[i + 3] - P[i]) * t, P[i + 2] + (P[i + 5] - P[i + 2]) * t];
  for (let i = 0; i + 5 < P.length; i += 3) { const l = hypot(P[i + 3] - P[i], P[i + 5] - P[i + 2]); if (!l) continue; if (lo >= run && lo <= run + l && !out.length) out.push(at(i, (lo - run) / l)); if (out.length && run + l < hi) out.push([P[i + 3], P[i + 5]]); if (out.length && hi <= run + l + 1e-6) { out.push(at(i, min(1, (hi - run) / l))); break; } run += l; }
  return a <= b ? out : out.reverse();
};
class Heap { constructor() { this.a = []; } push(k, v) { const a = this.a; let i = a.length; a.push([k, v]); while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } } pop() { const a = this.a, r = a[0], l = a.pop(); if (a.length) { a[0] = l; for (let i = 0; ;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[i][0] <= a[c][0]) break; [a[c], a[i]] = [a[i], a[c]]; i = c; } } return r; } }

/** from: {x, y, z, yaw}, to: {x, z}. Ergebnis {line: [x, z, ...], length, time} oder null. */
export function findRoute(nav, from, to) {
  const S = roads(nav, from.x, from.z, 12), T = roads(nav, to.x, to.z), v = (e) => e.v / 3.6; if (!S.length || !T.length) return null;
  const cost = new Map(), back = new Map(), H = new Heap(); let best = { t: Infinity };
  const relax = (n, t, b) => { if (t < (cost.get(n) ?? Infinity)) { cost.set(n, t); back.set(n, b); H.push(t, n); } };
  for (const q of S) { const gap = q.d / WALK + (abs(q.y - (from.y ?? q.y)) > 3 ? 90 : 0), against = cos(q.yaw - (from.yaw ?? q.yaw)) < 0; for (const dir of q.e.o ? [1] : [1, -1]) { const t0 = gap + ((dir > 0) === against ? TURN : 0);
    for (const g of T) if (g.e === q.e && (g.s - q.s) * dir >= 0) { const t = t0 + abs(g.s - q.s) / v(q.e) + g.d / WALK; if (t < best.t) best = { t, direct: [q, g] }; }
    relax(dir > 0 ? q.e.b : q.e.a, t0 + (dir > 0 ? q.e.len - q.s : q.s) / v(q.e), { start: q, dir }); } }
  while (H.a.length) { const [t, n] = H.pop(); if (t > cost.get(n) || t >= best.t) continue;
    for (const g of T) for (const dir of g.e.o ? [1] : [1, -1]) if (n === (dir > 0 ? g.e.a : g.e.b)) { const w = t + (dir > 0 ? g.s : g.e.len - g.s) / v(g.e) + g.d / WALK; if (w < best.t) best = { t: w, node: n, goal: g, dir }; }
    const wait = (nav.degree.get(n) ?? 0) > 2 ? CROSS : 0; for (const [e, dir] of nav.drive.get(n) ?? []) relax(dir > 0 ? e.b : e.a, t + wait + e.len / v(e), { e, dir, from: n }); }
  if (best.t === Infinity) return null; const L = [];
  if (best.direct) L.push(slice(best.direct[0].e, best.direct[0].s, best.direct[1].s));
  else { const g = best.goal; L.push(slice(g.e, best.dir > 0 ? 0 : g.e.len, g.s)); for (let n = best.node; ;) { const b = back.get(n); if (b.start) { L.push(slice(b.start.e, b.start.s, b.dir > 0 ? b.start.e.len : 0)); break; } L.push(slice(b.e, b.dir > 0 ? 0 : b.e.len, b.dir > 0 ? b.e.len : 0)); n = b.from; } }
  const line = []; let length = 0; for (const [x, z] of L.reverse().flat()) { const n = line.length, d = n ? hypot(x - line[n - 2], z - line[n - 1]) : 1; if (d < .05) continue; if (n) length += d; line.push(x, z); } if (line.length === 2) line.push(line[0], line[1]);
  return { line, length, time: best.t };
}

/** Punkt auf der Strasse beim Ziel, rechte Spur, freie Bahn. */
export function landing(nav, world, x, z) {
  for (const q of roads(nav, x, z, 60).filter((q) => q.e.k > 0).concat(roads(nav, x, z, 60))) for (const s of [0, 6, -6, 12, -12]) { const at = slice(q.e, max(0, min(q.e.len, q.s + s)), max(0, min(q.e.len, q.s + s)))[0]; if (!at) continue; const p = project(q.e, at[0], at[1]), off = q.e.o ? 0 : min(q.e.w / 4, 1.9), c = { x: p.x + cos(p.yaw) * off, z: p.z + sin(p.yaw) * off, yaw: p.yaw, y: p.y }, g = world.at(c.x, c.z, p.y + 1); if (g.water || abs(g.y - p.y) > 1.5) continue; let free = true; for (const o of [-1.4, 0, 1.4]) world.touch(c.x + sin(c.yaw) * o, c.z - cos(c.yaw) * o, 1, c.y + .4, c.y + 1.3, () => { free = false; }); if (free) return c; } return null;
}
