// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Schiffe auf dem Rhein: Frachter und Motorboote folgen der Fahrrinne, rechts aneinander vorbei.
import * as THREE from 'three';
import { Build, col } from './geo.js';
import { ENV, clock } from './materials.js';
const { PI, hypot, atan2, sin, cos, min, max, random, sign } = Math, C = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, col(v)])), c = C({ white: '#f1efe6', dark: '#23282c', glass: '#39515c', red: '#a3302a', grey: '#8b9398', wood: '#8a5c37', deck: '#6f5540', yellow: '#e2b520', rope: '#d8cfb8', orange: '#e4702a', coal: '#2b2b2d', gravel: '#b8a98c', skin: '#e3ac86' });
/** Rumpf aus Querschnitten [z, halbe Breite am Deck, am Kiel, Deckhoehe]. */
function hull(b, L, low, paint, under, deck, wl = .35) { const P = (s, [z, w, k, h]) => [[s * w, h, z], [s * (w * .72 + k * .28), wl, z], [s * k, low, z]]; for (let i = 0; i + 1 < L.length; i++) { for (const s of [-1, 1]) { const A = P(s, L[i]), B = P(s, L[i + 1]); for (let j = 0; j < 2; j++) { const q = [A[j], B[j], B[j + 1], A[j + 1]]; if (s < 0) q.reverse(); b.quad(...q, j ? under : paint); } } const [z, w, , h] = L[i], [y, v, , g] = L[i + 1]; b.quad([-w, h, z], [-v, g, y], [v, g, y], [w, h, z], deck); } for (const [e, f] of [[L[0], 1], [L[L.length - 1], -1]]) { const [z, w, k, h] = e, q = [[-w, h, z], [w, h, z], [k, low, z], [-k, low, z]]; if (f < 0) q.reverse(); b.quad(...q, paint); } }
function freight(v) {
  const b = new Build(), paint = col(['#1f3b4d', '#22252a', '#7b2a26'][v]), cargo = [c.coal, c.gravel, null][v]; hull(b, [[-42.5, .7, .3, 3.1], [-41, 2.6, 1.6, 2.7], [-38, 4.5, 3.8, 2.3], [-34, 4.75, 4.5, 1.9], [30, 4.75, 4.6, 1.75], [38, 4.7, 4.2, 1.9], [42.5, 3.9, 2.8, 2.1]], -1.2, paint, c.red, c.grey, .55);
  for (const s of [-1, 1]) { b.box(s * 3.85, 1.75, -2.5, .22, 1.25, 61, c.dark); b.box(s * 4.72, 1.9, -2, .1, .18, 66, c.white); } for (const z of [-33, 28]) b.box(0, 1.75, z, 7.9, 1.25, .25, c.dark);
  if (cargo) for (let i = 0; i < 8; i++) b.add(new THREE.ConeGeometry(4.4, 1.7, 9).scale(.84, 1, 1), cargo, new THREE.Matrix4().makeTranslation(0, 2.7, -28 + i * 7.3)); else { const K = ['#b5402f', '#2c6a8f', '#4f7d3c', '#d0a02c', '#c9ccce'].map(col); for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 1 + (i * 5 + j) % 2; k++) b.box(-2.5 + j * 2.5, 1.9 + k * 2.5, -29 + i * 6.3, 2.4, 2.45, 6, K[(i * 3 + j + k * 2) % 5]); }
  b.box(0, 1.8, 34.5, 8, 2.3, 8.5, c.white); b.box(0, 2.6, 34.5, 8.06, .75, 7.4, c.glass); b.box(0, 4.1, 34.5, 8.6, .16, 9.2, c.grey); b.box(0, 4.2, 32.6, 4.6, 1.75, 3.2, c.white); b.box(0, 4.75, 32.6, 4.7, .85, 3.3, c.glass); b.box(0, 5.95, 32.6, 5.2, .14, 3.8, c.white); b.box(-2.8, 4.2, 37.4, .7, 1.3, .7, c.red); b.box(1.2, 6, 32.6, .08, 1.1, .08, c.dark); b.box(1.2, 6.9, 32.6, 1.5, .1, .16, c.white); b.box(0, 2.1, 41.8, .07, 2.4, .07, c.dark); b.box(0, 3.7, 42.4, .03, .75, 1.1, v % 2 ? c.red : c.yellow); b.box(2.3, 4.2, 37.4, 1.7, 1.1, 3, [c.red, c.dark, c.yellow][v]); b.box(2.3, 4.75, 37.1, 1.72, .4, 1.6, c.glass);
  for (const s of [-1, 1]) for (let i = 0; i < 15; i++) b.box(s * 4.6, 1.8, -36 + i * 4.6, .05, 1, .05, c.white); b.box(0, 3, -39, 1.6, .7, 1.2, c.dark); return b;
}
function motor(v) {
  const b = new Build(), p = col(['#f4f3ec', '#1f4d78', '#b8322a', '#efe6cf'][v]); hull(b, [[-3.1, .08, .02, 1.05], [-2.4, .62, .22, .98], [-1.3, 1.02, .6, .88], [.4, 1.14, .85, .8], [2.7, 1.08, .86, .78]], -.25, p, c.dark, v === 3 ? c.wood : c.white, .3); b.box(0, .55, 1.05, 1.62, .3, 2.6, c.deck); for (const x of [-.45, .45]) { b.box(x, .8, .5, .5, .2, .5, c.white); b.box(x, .95, .76, .5, .5, .1, c.white); } b.box(0, .8, 2.05, 1.6, .25, .5, c.white); b.box(0, .85, -.45, 1.5, .28, .35, c.white);
  b.hexa([[-.82, 1.05, -.6], [.82, 1.05, -.6], [.82, 1.05, -.64], [-.82, 1.05, -.64], [-.68, 1.5, -.25], [.68, 1.5, -.25], [.68, 1.5, -.29], [-.68, 1.5, -.29]], c.glass); b.box(0, .4, 2.9, .42, .95, .4, c.dark); b.box(0, 1.25, 2.85, .5, .32, .62, c.dark); b.box(.45, 1.0, .5, .36, .55, .24, [c.orange, c.yellow, c.white, c.red][v]); b.add(new THREE.SphereGeometry(.13, 8, 6), c.skin, new THREE.Matrix4().makeTranslation(.45, 1.7, .48)); b.box(-.9, .85, 2.5, .03, .9, .03, c.white); b.box(-.9, 1.5, 2.75, .02, .28, .5, c.red); return b;
}
/** Kielwasser: verwirbelter Schaum in V-Form und ein ruhiger Streifen hinter der Schraube. b halbe Rumpfbreite, z0 Beginn, l Laenge, stern Heck. */
function wake(b, z0, l, stern, amt) {
  const w = b + l * .2, g = new THREE.PlaneGeometry(w * 2, l).rotateX(-PI / 2).translate(0, .1, z0 + l / 2), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: clock, uDark: ENV.uDark, uB: { value: new THREE.Vector4(b, z0, l, stern) }, uA: { value: amt }, uV: { value: 0 } },
    vertexShader: 'varying vec2 q;void main(){q=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 q;uniform float uT,uDark,uA,uV;uniform vec4 uB;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){float t=(q.y-uB.y)/uB.z,x=abs(q.x),e=uB.x*mix(.55,1.,min(1.,t*9.))+uB.z*t*.15,wd=uB.x*.13+uB.z*t*.035,arm=exp(-pow((x-e)/wd,2.))*smoothstep(0.,.03,t);float s=max(0.,q.y-uB.w),mid=step(uB.w,q.y)*exp(-pow(x/(uB.x*(.62+s*.012)),4.))*exp(-s/(uB.z*.42));
    vec2 p=vec2(q.x,q.y-uV);float f=n(p*2.1)*.55+n(p*5.3+uT*.3)*.45;float a=(arm*.75+mid)*smoothstep(.34,.72,f+.22*(arm+mid)*(1.-t))*pow(1.-t,1.3)*uA;gl_FragColor=vec4(mix(vec3(.86,.94,.95),vec3(.12,.16,.22),uDark),a);}` });
  const o = new THREE.Mesh(g, m); o.renderOrder = 3; return o;
}

export class Boats {
  /** line: [x, y, z, links, rechts] alle 25 m flussab; links/rechts = Platz bis zum Ufer. */
  constructor(scene, line) {
    this.line = line; this.step = 25; this.len = (line.length - 1) * 25; this.list = []; this.on = true; this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, side: THREE.DoubleSide }); const add = (kind, v, s, dir, speed) => { const big = kind === 'fracht', g = new THREE.Group(), m = new THREE.Mesh((big ? freight(v) : motor(v)).geometry(), this.mat); m.castShadow = m.receiveShadow = true; const w = big ? wake(4.8, -41, 150, 40, .75) : wake(1.05, -1.8, 24, 2.6, 1); g.add(m, w); scene.add(g); this.list.push({ g, m, w, big, s, dir, speed, v: speed, side: big ? .34 : .62 + random() * .2, roll: random() * 6, yaw: null }); };
    for (let i = 0; i < 5; i++) add('fracht', i % 3, (i + .5) / 5 * this.len, i % 2 ? -1 : 1, i % 2 ? 2.8 : 4.4); for (let i = 0; i < 9; i++) add('motor', i % 4, (i + .2) / 9 * this.len, i % 2 ? 1 : -1, 6.5 + random() * 5);
  }
  /** Stroemung in m/s an einer Stelle im Rhein, am Ufer schwaecher. */
  flow(x, z) { const L = this.line; let b = 1e9, k = 0; for (let i = 0; i < L.length - 1; i++) { const d = (L[i][0] - x) ** 2 + (L[i][2] - z) ** 2; if (d < b) { b = d; k = i; } } if (b > 160 * 160) return [0, 0]; const dx = L[k + 1][0] - L[k][0], dz = L[k + 1][2] - L[k][2], l = hypot(dx, dz) || 1, v = 1.25 * max(.15, 1 - Math.sqrt(b) / 110); return [dx / l * v, dz / l * v]; }
  at(s) { const L = this.line, t = max(0, min(L.length - 1.001, s / this.step)), i = Math.floor(t), f = t - i; return L[i].map((v, k) => v + (L[i + 1][k] - v) * f); }
  update(dt, now, eye) {
    for (const b of this.list) {
      b.s += b.v * b.dir * dt; if (b.s > this.len - 60) { b.s = this.len - 60; b.dir = -1; if (b.big) b.yaw = null; } if (b.s < 60) { b.s = 60; b.dir = 1; if (b.big) b.yaw = null; } let want = b.speed; for (const o of this.list) if (o !== b && o.dir === b.dir && (o.s - b.s) * b.dir > 0 && Math.abs(o.s - b.s) < (b.big ? 170 : o.big ? 0 : 22) && Math.abs(o.side - b.side) < .16) want = min(want, o.v * .92); b.v += (want - b.v) * min(1, dt * .4);
      const p = this.at(b.s), a = this.at(b.s - 24), q = this.at(b.s + 24), dx = q[0] - a[0], dz = q[2] - a[2], l = hypot(dx, dz) || 1, room = max(0, (b.dir > 0 ? p[4] : p[3]) - (b.big ? 9 : 5)), off = min(b.big ? 34 : 70, room * b.side) * b.dir, x = p[0] - dz / l * off, z = p[2] + dx / l * off, yaw = atan2(dx * b.dir, -dz * b.dir), d = hypot(x - eye.x, z - eye.z); b.x = x; b.z = z; b.g.visible = this.on && d < 1900; b.yaw = b.yaw === null ? yaw : b.yaw + atan2(sin(yaw - b.yaw), cos(yaw - b.yaw)) * min(1, dt * .8); b.roll += dt; b.w.material.uniforms.uV.value = (b.w.material.uniforms.uV.value + b.v * dt) % 4000;
      b.g.position.set(x, p[1], z); b.g.rotation.set(0, -b.yaw, 0); if (b.big) b.m.rotation.set(0, 0, sin(b.roll * .4) * .004); else { b.m.position.y = sin(b.roll * 2.1) * .05; b.m.rotation.set(.045 + sin(b.roll * 1.7) * .02, 0, sin(b.roll * 1.3) * .035, 'YXZ'); }
    }
  }
}
