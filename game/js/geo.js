// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Kleine Bausteine: Netze aus Kaesten, Prismen und Kugeln, mit Farbe pro Ecke.
import * as THREE from 'three';

export class Build {
  constructor() { this.p = []; this.c = []; }
  tri(a, b, c, col) { this.p.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) this.c.push(col.r, col.g, col.b); }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /** Sechsflaechner aus 8 Ecken: unten 0-3 (gegen den Uhrzeiger von oben), oben 4-7. */
  hexa(v, col) { const q = (a, b, c, d) => this.quad(v[a], v[b], v[c], v[d], col); q(4, 5, 6, 7); q(3, 2, 1, 0); q(0, 1, 5, 4); q(1, 2, 6, 5); q(2, 3, 7, 6); q(3, 0, 4, 7); }
  box(x, y, z, w, h, d, col) { const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, t = y + h; this.hexa([[a, y, f], [b, y, f], [b, y, e], [a, y, e], [a, t, f], [b, t, f], [b, t, e], [a, t, e]], col); }
  /** Balken zwischen zwei Punkten. */
  beam(a, b, w, h, col) { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2; const e = (p, s, y) => [p[0] + nx * s, p[1] + y, p[2] + nz * s]; this.hexa([e(a, -1, 0), e(a, 1, 0), e(b, 1, 0), e(b, -1, 0), e(a, -1, h), e(a, 1, h), e(b, 1, h), e(b, -1, h)].map((q) => q), col); }
  add(geo, col, m) { const g = geo.index ? geo.toNonIndexed() : geo; if (m) g.applyMatrix4(m); const a = g.attributes.position.array; for (let i = 0; i < a.length; i++) this.p.push(a[i]); for (let i = 0; i < a.length / 3; i++) this.c.push(col.r, col.g, col.b); }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); return g; }
}
export const col = (h) => new THREE.Color(h);
