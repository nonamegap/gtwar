// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Ampeln: Phasen nach RiLSA (Gruen, Gelb 3 s, Alles-Rot, Rot-Gelb 1 s). Verkehr und Passanten fragen hier nach.
import * as THREE from 'three';
import { Build, col } from './geo.js';
const CYCLE = 46, { sin, cos, hypot, floor, max } = Math, HASH = 60;
export class Signals {
  constructor(scene, list) {
    this.list = list; this.t = 0; this.grid = new Map(); const dark = col('#1c2022'), pole = col('#7a8286'), mast = new Build(), head = new Build(), arm = new Build();
    mast.add(new THREE.CylinderGeometry(.06, .08, 3.5, 8), pole, new THREE.Matrix4().makeTranslation(0, 1.75, 0)); arm.add(new THREE.CylinderGeometry(.08, .13, 5.9, 8), pole, new THREE.Matrix4().makeTranslation(0, 2.95, 0)); arm.box(-2, 5.78, 0, 4.1, .1, .1, pole);
    head.box(0, 0, 0, .32, .96, .2, dark); head.box(0, -.06, -.02, .44, 1.08, .02, col('#f2f2ee')); head.box(0, -.04, -.03, .4, 1.04, .02, dark); for (let i = 0; i < 3; i++) { head.box(0, .28 + i * .3, .17, .28, .03, .16, dark); for (const s of [-1, 1]) head.box(s * .13, .13 + i * .3, .16, .02, .16, .12, dark); } // Kopf schaut nach +z
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6 }), many = (b, n) => { const m = new THREE.InstancedMesh(b.geometry ? b.geometry() : b, mat, Math.max(1, n)); m.count = n; m.castShadow = true; m.frustumCulled = false; scene.add(m); return m; }, D = new THREE.Object3D(), heads = [];
    const A = list.filter((s) => !s.arm), B = list.filter((s) => s.arm), im = many(mast, list.length), ia = many(arm, B.length); const put = (m, i, x, y, z, yaw) => { D.position.set(x, y, z); D.rotation.set(0, -yaw, 0); D.scale.set(1, 1, 1); D.updateMatrix(); m.setMatrixAt(i, D.matrix); };
    list.forEach((s, i) => { s.fx = sin(s.yaw); s.fz = -cos(s.yaw); put(im, i, s.mx, s.y - .1, s.mz, s.yaw); heads.push([s, s.mx - s.fx * .16, s.y + 2.35, s.mz - s.fz * .16]); const k = `${floor(s.x / HASH)}_${floor(s.z / HASH)}`; (this.grid.get(k) ?? this.grid.set(k, []).get(k)).push(s); });
    B.forEach((s, i) => { put(ia, i, s.mx, s.y - .1, s.mz, s.yaw); heads.push([s, s.mx - cos(s.yaw) * 3.7 - s.fx * .16, s.y + 4.75, s.mz - sin(s.yaw) * 3.7 - s.fz * .16]); });
    list.forEach((s, i) => { s.post = { x: s.mx, y: s.y, z: s.mz, fall: 0, v: 0, axis: 0, soft: false, refs: [[im, i]], pose: () => this.lean(s) }; }); B.forEach((s, i) => s.post.refs.push([ia, i]));
    const ih = many(head, heads.length); this.lens = new THREE.InstancedMesh(new THREE.CircleGeometry(.105, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), heads.length * 3); this.lens.frustumCulled = false; scene.add(this.lens); this.heads = heads;
    heads.forEach(([s, x, y, z], i) => { s.post.refs.push([ih, i]); for (let k = 0; k < 3; k++) s.post.refs.push([this.lens, i * 3 + k]); put(ih, i, x, y, z, s.yaw); for (let k = 0; k < 3; k++) put(this.lens, i * 3 + k, x - s.fx * .115, y + .78 - k * .3 , z - s.fz * .115, s.yaw); }); this.last = -1; this.update(0);
  }
  /** Umgefahrene Ampel: alles, was am Mast haengt, kippt um den Fuss. */
  lean(s) { const p = s.post, M = new THREE.Matrix4(), O = new THREE.Matrix4(), R = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(cos(p.axis), 0, sin(p.axis)), p.fall)).multiply(M.makeTranslation(-p.x, -p.y, -p.z)); p.org ??= p.refs.map(([m, i]) => { const q = new THREE.Matrix4(); m.getMatrixAt(i, q); return q; }); p.refs.forEach(([m, i], k) => { m.setMatrixAt(i, O.multiplyMatrices(R, p.org[k])); m.instanceMatrix.needsUpdate = true; }); this.last = -1; }
  /** Masten in Reichweite des Wagens und alle, die gerade fallen. Weit entfernte stehen nach einer Weile wieder. */
  close(x, z) { const L = this.near(x, z); this.down ??= new Set(); for (const s of L) if (s.post.v) this.down.add(s); for (const s of this.down) { if (s.post.v) { if (!L.includes(s)) L.push(s); } else if (hypot(s.mx - x, s.mz - z) > 420) { s.post.fall = 0; this.lean(s); this.down.delete(s); } } return L; }
  /** 0 Rot, 1 Rot-Gelb, 2 Gruen, 3 Gelb */
  state(s) { const t = (this.t + s.g * 7.3 + (s.ph ? CYCLE / 2 + 1 : 0)) % CYCLE, g = s.ph ? 15 : 18; return t < g ? 2 : t < g + 3 ? 3 : t > CYCLE - 1 ? 1 : 0; }
  update(dt) {
    this.t += dt; const k = floor(this.t * 5); if (k === this.last) return; this.last = k; const on = [['#ff2a1a', '#ffb400', '#18e070'], ['#3d0d0a', '#3b2a08', '#0a3018']].map((L) => L.map((c) => new THREE.Color(c))); this.heads.forEach(([s], i) => { const q = this.state(s); [q < 2, q === 1 || q === 3, q === 2].forEach((v, j) => this.lens.setColorAt(i * 3 + j, on[v && !s.post.fall ? 0 : 1][j])); }); this.lens.instanceColor.needsUpdate = true;
  }
  near(x, z) { const i = floor(x / HASH), j = floor(z / HASH), L = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) L.push(...(this.grid.get(`${i + a}_${j + b}`) ?? [])); return L; }
  /** Haltlinien auf der Strecke a->b: [Ampel, Abstand von a] oder null. */
  on(a, b) { const dx = b.x - a.x, dz = b.z - a.z, l = hypot(dx, dz); if (l < .05) return null; for (const s of this.near(a.x, a.z)) { if ((s.fx * dx + s.fz * dz) / l < .72) continue; const u = ((s.x - a.x) * dx + (s.z - a.z) * dz) / l; if (u < 0 || u >= l) continue; if (Math.abs((s.x - a.x) * dz - (s.z - a.z) * dx) / l < s.half + .8) return [s, u]; } return null; }
  /** Hat der Autoverkehr quer zur Gehrichtung gerade frei? */
  busy(x, z, ux, uz) { for (const s of this.near(x, z)) if (hypot(s.x - x, s.z - z) < 13 && Math.abs(s.fx * ux + s.fz * uz) < .5) return this.state(s) !== 0; return false; }
}
