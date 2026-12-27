// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Reifenspuren: ein Ringspeicher aus kurzen Streifen, die nach einer Weile verblassen.
import * as THREE from 'three';
const N = 1600, LIFE = 26, { hypot, min, max } = Math;

export class Tracks {
  constructor(scene) {
    const g = this.geo = new THREE.BufferGeometry(), I = new Uint32Array(N * 6); this.pos = new Float32Array(N * 12); this.mark = new Float32Array(N * 8);  // mark: Entstehung, Staerke
    for (let i = 0; i < N; i++) I.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6);
    g.setIndex(new THREE.BufferAttribute(I, 1)); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('mark', new THREE.BufferAttribute(this.mark.fill(-1e4), 2));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -8, uniforms: { t: { value: 0 } },
      vertexShader: 'attribute vec2 mark;uniform float t;varying float a;void main(){a=mark.y*(1.-smoothstep(.55,1.,(t-mark.x)/' + LIFE.toFixed(1) + '));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float a;void main(){if(a<.01)discard;gl_FragColor=vec4(.03,.028,.026,a);}' });
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.renderOrder = 1; scene.add(m); this.i = 0; this.count = 0; this.t = 0; this.last = [null, null, null, null];
  }
  /** Nach jedem Bild: haengt an jedes rutschende Rad ein Stueck an. */
  update(dt, car, input, on) {
    this.t += dt; this.mat.uniforms.t.value = this.t; const s = Math.sin(car.yaw), c = Math.cos(car.yaw), v = hypot(car.vx, car.vz), stop = on && car.braking && v > 6, drift = on && v > 3 && (car.slip > .3 || (input.hand && v > 4) || Math.abs(car.side) > 2.4), burn = on && input.up && v < 5 && v > .4 && car.kind === 'sport'; let dirty = false;
    car.spec.wheels.forEach(([r, z], i) => {
      const live = (stop || (drift && (i > 1 || car.slip > .75)) || (burn && i > 1)) && car.load[i] > 0 && !car.wet, L = this.last[i]; if (!live) { this.last[i] = null; return; }
      const x = car.x - s * z + c * r, Z = car.z + c * z + s * r, y = car.h[i] + .025; if (!L) { this.last[i] = { x, y, z: Z, l: null }; return; }
      const dx = x - L.x, dz = Z - L.z, d = hypot(dx, dz); if (d < .3) return; if (d > 4) { this.last[i] = { x, y, z: Z, l: null }; return; }
      const w = .1, nx = -dz / d * w, nz = dx / d * w, a = L.l ?? [L.x - nx, L.y, L.z - nz, L.x + nx, L.y, L.z + nz], b = [x - nx, y, Z - nz, x + nx, y, Z + nz], k = min(.62, max(.22, stop ? .2 + v * .018 : .25 + car.slip * .4)) * (car.cls === 1 || car.cls === 12 || car.cls === 10 ? 1 : .6);
      this.pos.set([...a, ...b], this.i * 12); for (let q = 0; q < 4; q++) { this.mark[this.i * 8 + q * 2] = this.t; this.mark[this.i * 8 + q * 2 + 1] = k; } this.i = (this.i + 1) % N; this.count++; this.last[i] = { x, y, z: Z, l: b }; dirty = true;
    });
    if (dirty) { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.mark.needsUpdate = true; }
  }
}
