// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Weltgrenze: dichter weisser Bodennebel. Was hineinfaehrt, verschwindet darin; dahinter liegt ein Nebelmeer bis zu den Bergen.
// Der Nebel haengt am Abstand zum Kartenrand, nicht zur Kamera: Er steckt als Karte (Abstand, Bodenhoehe) in allen Materialien mit Nebel.
import * as THREE from 'three';
import { clock } from './materials.js';
const CELL = 20, ROOM = 400, OUT = 6000, { floor, hypot, max, min, sin, cos } = Math, rnd = (a, b = 0) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5; return s - floor(s); }, step = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Ab hier ist der Nebel undurchsichtig und Verkehr darf kommen und gehen (Meter bis zum Kartenrand). */
export const HIDE = 26;

const vec = (v) => `vec${v.length}(${v.map((q) => q.toFixed(4)).join(',')})`;
function install(tex, box) {
  const S = THREE.ShaderChunk; if (S.fog_vertex.includes('vMist')) return;
  S.fog_pars_vertex += '\n#ifdef USE_FOG\nvarying vec3 vMist;\n#endif\n'; S.fog_vertex += '\n#ifdef USE_FOG\nvMist=(inverse(viewMatrix)*mvPosition).xyz;\n#endif\n';
  S.fog_pars_fragment += `\n#ifdef USE_FOG\nvarying vec3 vMist;uniform sampler2D uEdge;\nvec3 mistColor(vec3 p,float up){float m=max(fogColor.r,max(fogColor.g,fogColor.b));vec3 c=mix(fogColor,vec3(m),.86)*1.09+.035;float w=sin(p.x*.031+p.z*.017)*sin(p.z*.027-p.x*.011+p.y*.05);c=max(c,vec3(.31,.34,.39));return min(c*(.955+.045*clamp(up/34.,0.,1.)+.012*w),vec3(.985));}\n#endif\n`;
  S.fog_fragment += `\n#ifdef USE_FOG\n{vec2 e=texture2D(uEdge,(vMist.xz-${vec(box.slice(0, 2))})/${vec(box.slice(2))}).rg;float up=vMist.y-e.g,d=e.r+3.*sin(vMist.x*.045+vMist.y*.13)*sin(vMist.z*.05),f=smoothstep(-105.,-${HIDE}.,d);f=mix(f*f,f,.35)*(1.-smoothstep(12.,30.,up)*(1.-step(-1.,e.r)));f*=mix(smoothstep(4.,20.,vFogDepth),1.,smoothstep(-5.,-1.,e.r));gl_FragColor.rgb=mix(gl_FragColor.rgb,mistColor(vMist,up),f);}\n#endif\n`;
  for (const k of ['basic', 'lambert', 'standard', 'physical', 'phong', 'points', 'sprite']) if (THREE.ShaderLib[k]) THREE.ShaderLib[k].uniforms.uEdge = { value: tex };
}

export class Border {
  constructor(scene, far) {
    const T = [...far.values()], B = T.reduce((a, t) => [min(a[0], t.x0), max(a[1], t.x0 + 1000), min(a[2], t.z1 - 1000), max(a[3], t.z1)], [1e9, -1e9, 1e9, -1e9]), x0 = this.x0 = B[0] - ROOM, z0 = this.z0 = B[2] - ROOM, nx = this.nx = (B[1] - B[0] + ROOM * 2) / CELL + 1, nz = this.nz = (B[3] - B[2] + ROOM * 2) / CELL + 1, D = this.D = new Float32Array(nx * nz), H = this.H = new Float32Array(nx * nz);
    const has = new Set(T.map((t) => `${t.x0}_${t.z1}`)), gaps = []; for (let x = B[0] - 1000; x <= B[1]; x += 1000) for (let z = B[2]; z <= B[3] + 1000; z += 1000) if (!has.has(`${x}_${z}`)) gaps.push({ x0: x, z1: z }); const gap = (t, x, z) => hypot(max(t.x0 - x, 0, x - t.x0 - 1000), max(t.z1 - 1000 - z, 0, z - t.z1));
    this.near = (x, z) => { let d = 1e9, t = null; for (const q of T) { const e = gap(q, x, z); if (e < d) { d = e; t = q; } } return [d, t.at(max(t.x0 + 1, min(t.x0 + 999, x)), max(t.z1 - 999, min(t.z1 - 1, z)))]; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * CELL, z = z0 + j * CELL, k = j * nx + i, [d, h] = this.near(x, z); if (!d) { let e = 1e9; for (const q of gaps) e = min(e, gap(q, x, z)); D[k] = -e; } else D[k] = d; H[k] = h; }
    const half = new Uint16Array(nx * nz * 2); for (let k = 0; k < nx * nz; k++) { half[k * 2] = THREE.DataUtils.toHalfFloat(max(-2000, min(2000, D[k]))); half[k * 2 + 1] = THREE.DataUtils.toHalfFloat(H[k]); }
    const tex = new THREE.DataTexture(half, nx, nz, THREE.RGFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; install(tex, [x0 - CELL / 2, z0 - CELL / 2, nx * CELL, nz * CELL]);
    this.bank(scene, B); this.puffs(scene);
  }
  /** Abstand zum Kartenrand: negativ innerhalb, positiv ausserhalb. */
  depth(x, z) { const u = max(0, min(this.nx - 1.001, (x - this.x0) / CELL)), v = max(0, min(this.nz - 1.001, (z - this.z0) / CELL)), i = floor(u), j = floor(v), a = u - i, b = v - j, D = this.D, k = j * this.nx + i; return (D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + this.nx] * (1 - a) + D[k + this.nx + 1] * a) * b; }
  hidden(x, z) { return this.depth(x, z) > -HIDE; }
  /** Nebelbank: steigt am Rand auf und laeuft als welliges Nebelmeer aus. */
  bank(scene, B) {
    const axis = (a, b) => { const L = []; for (let v = a - OUT; v < a - ROOM; v += 280) L.push(v); for (let v = a - ROOM; v <= b + ROOM; v += 25) L.push(v); for (let v = b + ROOM + 280; v <= b + OUT; v += 280) L.push(v); return L; }, X = axis(B[0], B[1]), Z = axis(B[2], B[3]), n = X.length, pos = [], keep = [], idx = [];
    for (const z of Z) for (const x of X) { const inside = x > this.x0 && z > this.z0 && x < this.x0 + (this.nx - 1) * CELL && z < this.z0 + (this.nz - 1) * CELL, d = inside ? this.depth(x, z) : 1e3, away = hypot(max(B[0] - x, 0, x - B[1]), max(B[2] - z, 0, z - B[3])), h0 = inside && d < 300 ? this.H[Math.round((z - this.z0) / CELL) * this.nx + Math.round((x - this.x0) / CELL)] : this.near(x, z)[1], h = h0 + (14 - h0) * step(250, 2200, away), wave = 3.5 * sin(x * .021 + z * .013) + 3 * sin(z * .034 - x * .011) + 4 * rnd(x, z); pos.push(x, h - 5 + 36 * step(-14, 85, d) + wave * step(5, 90, d), z); keep.push(d > -30); }
    for (let j = 0; j + 1 < Z.length; j++) for (let i = 0; i + 1 < n; i++) { const a = j * n + i, q = [a, a + n, a + n + 1, a + 1]; if (q.some((k) => keep[k])) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const m = this.sea = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, toneMapped: false })); m.matrixAutoUpdate = false; scene.add(m);
  }
  /** Weiche Schwaden, die der Bank ihre harte Kante nehmen und langsam ziehen. */
  puffs(scene) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 4, 64, 64, 63); r.addColorStop(0, '#ffffffd8'); r.addColorStop(.45, '#ffffff90'); r.addColorStop(.75, '#ffffff30'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false }); mat.onBeforeCompile = (s) => { s.uniforms.uT = clock; s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <project_vertex>', 'vec3 at=instanceMatrix[3].xyz;float big=instanceMatrix[0][0];at.xz+=vec2(sin(uT*.05+at.z*.03),cos(uT*.043+at.x*.02))*7.;at.y+=sin(uT*.11+at.x)*1.2;vec4 mvPosition=viewMatrix*vec4(at,1.);mvPosition.xy+=position.xy*vec2(big,big*.55);gl_Position=projectionMatrix*mvPosition;'); };
    const cell = new Map(), D = new THREE.Object3D(); for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const d = this.D[j * this.nx + i]; if (d < -34 || d > 58 || rnd(i, j) > .42) continue; const x = this.x0 + i * CELL + rnd(i, j + .5) * 16, z = this.z0 + j * CELL + rnd(j, i + .5) * 16, k = `${floor(x / 500)}_${floor(z / 500)}`; (cell.get(k) ?? cell.set(k, []).get(k)).push([x, this.H[j * this.nx + i] + 2 + 30 * step(-24, 75, d), z, 26 + rnd(i + 3, j) * 30]); }
    this.groups = []; const plane = new THREE.PlaneGeometry(1, 1); for (const L of cell.values()) { const m = new THREE.InstancedMesh(plane, mat, L.length); let sx = 0, sz = 0; L.forEach(([x, y, z, s], i) => { D.position.set(x, y, z); D.scale.setScalar(s); D.updateMatrix(); m.setMatrixAt(i, D.matrix); sx += x; sz += z; }); m.frustumCulled = false; m.visible = false; m.renderOrder = 5; scene.add(m); this.groups.push({ x: sx / L.length, z: sz / L.length, m }); }
  }
  update(x, z) { for (const g of this.groups) g.m.visible = hypot(g.x - x, g.z - z) < 1300; }
}
