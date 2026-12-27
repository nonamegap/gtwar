// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Tageszeit und Wetter: stellt Sonne, Himmel, Nebel, Naesse, Schnee und Lichter. Wird vom Menue gesteuert.
import * as THREE from 'three';
import { SUN, ENV, clock } from './materials.js';
const { sin, cos, max, min, exp, floor, random, PI } = Math, mix = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const RISE = 6.25, SET = 20.25;
export const WEATHER = {
  klar: { name: 'Klar', cover: -.2, grey: 0, rain: 0, snow: 0, fog: 0, wet: 0, white: 0, grip: 1 }, heiter: { name: 'Heiter', cover: 0, grey: 0, rain: 0, snow: 0, fog: 0, wet: 0, white: 0, grip: 1 }, bedeckt: { name: 'Bedeckt', cover: .3, grey: .75, rain: 0, snow: 0, fog: .12, wet: 0, white: 0, grip: 1 }, regen: { name: 'Regen', cover: .34, grey: .9, rain: .7, snow: 0, fog: .3, wet: 1, white: 0, grip: .84 },
  gewitter: { name: 'Gewitter', cover: .38, grey: 1.12, rain: 1, snow: 0, fog: .36, wet: 1, white: 0, grip: .78, flash: true }, nebel: { name: 'Nebel', cover: .2, grey: .5, rain: 0, snow: 0, fog: 1, wet: .3, white: 0, grip: .95 }, schnee: { name: 'Schnee', cover: .32, grey: .55, rain: 0, snow: 1, fog: .42, wet: 0, white: 1, grip: .66 },
};
const NUM = ['cover', 'grey', 'rain', 'snow', 'fog', 'wet', 'white', 'grip'];
/** Hoehe der Sonne (-1..1) zur Uhrzeit. */
export const height = (h) => h >= RISE && h <= SET ? sin((h - RISE) / (SET - RISE) * PI) : -sin(((h < RISE ? h + 24 : h) - SET) / (24 - SET + RISE) * PI);
export const phase = (h) => h < 5 || h >= 22.5 ? 'Nacht' : h < 7.25 ? 'Morgengrauen' : h < 11 ? 'Vormittag' : h < 14 ? 'Mittag' : h < 18 ? 'Nachmittag' : h < 21 ? 'Abendsonne' : 'Dämmerung';

function drops(snow) {
  const n = snow ? 5200 : 4200, k = snow ? 1 : 2, P = new Float32Array(n * k * 3), E = new Float32Array(n * k); for (let i = 0; i < n; i++) { const p = [random(), random(), random()]; for (let j = 0; j < k; j++) { P.set(p, (i * k + j) * 3); E[i * k + j] = j; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(E, 1)); const u = { uT: clock, uCam: { value: new THREE.Vector3() }, uA: { value: 0 }, uL: { value: 1 } }, B = snow ? 'vec3(34.,20.,34.)' : 'vec3(30.,22.,30.)';
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: `attribute float aEnd;uniform float uT,uA;uniform vec3 uCam;varying float vA;void main(){vec3 b=${B},p=position*b;${snow ? 'p.y-=uT*(1.3+position.x);p.x+=sin(uT*.8+position.z*40.)*.7;p.z+=cos(uT*.6+position.x*40.)*.7;' : 'p.y-=uT*(19.+position.x*5.);p.x+=uT*1.5;'}p=mod(p-uCam,b)-b*.5+uCam;${snow ? '' : 'p.y+=aEnd*.85;p.x-=aEnd*.045;'}vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;vA=smoothstep(.4,2.5,-q.z)*(1.-smoothstep(9.,17.,-q.z))*step(fract(position.x*91.7+position.y*13.),uA);${snow ? 'gl_PointSize=clamp(46./-q.z,1.5,9.);' : ''}}`, fragmentShader: `varying float vA;uniform float uL;void main(){${snow ? 'float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(vec3(uL),vA*(1.-d*1.6));' : 'gl_FragColor=vec4(vec3(.8,.88,.96)*uL,vA*.6);'}}` });
  const o = snow ? new THREE.Points(g, m) : new THREE.LineSegments(g, m); o.frustumCulled = false; o.renderOrder = 8; o.visible = false; return { o, u };
}

export class Env {
  constructor(scene, { sun, hemi, range, world }) {
    Object.assign(this, { scene, sun, hemi, range, world }); this.time = 16; this.weather = 'heiter'; this.flow = 0; this.now = { ...WEATHER.heiter }; this.flash = 0; this.next = 6; this.night = 0; this.rain = drops(false); this.snow = drops(true); scene.add(this.rain.o, this.snow.o); this.c = [new THREE.Color(), new THREE.Color()];
    this.spot = new THREE.SpotLight('#fff0cf', 0, 58, .52, .6, 1.1); scene.add(this.spot, this.spot.target); this.apply();
  }
  set(k, v) { this[k] = v; if (k === 'time') this.time = ((v % 24) + 24) % 24; this.dirty = true; }
  /** Sofort umstellen statt ueberblenden. */
  jump() { for (const k of NUM) this.now[k] = WEATHER[this.weather][k]; this.apply(); }
  update(dt, camera, running) {
    if (running && this.flow) { this.time = (this.time + dt * this.flow / 60) % 24; this.dirty = true; } const W = WEATHER[this.weather], f = 1 - exp(-dt * 1.6); let move = false; for (const k of NUM) { const d = W[k] - this.now[k]; if (Math.abs(d) > .002) { this.now[k] += d * f; move = true; } else this.now[k] = W[k]; }
    if (W.flash) { this.next -= dt; if (this.next < 0) { this.next = 5 + random() * 11; this.flash = 1; const far = .4 + random() * 2.6; this.onThunder?.(far); } } if (this.flash) { this.flash *= exp(-dt * 7); if (this.flash < .02) this.flash = 0; move = true; }
    const stamp = floor(this.time * 120); if (move || this.dirty && (stamp !== this.stamp)) { this.stamp = stamp; this.dirty = false; this.apply(); }
    for (const [q, a] of [[this.rain, this.now.rain], [this.snow, this.now.snow]]) { q.o.visible = a > .02; q.u.uA.value = a; q.u.uCam.value.copy(camera.position); q.u.uL.value = mix(1, .3, this.night); }
  }
  /** Scheinwerfer des eigenen Wagens. */
  beam(car, on) { const s = sin(car.yaw), c = cos(car.yaw), L = this.spot; L.intensity = on ? 95 * step(.25, .75, max(this.night, this.now.fog * .7, this.now.grey - .4)) : 0; L.position.set(car.x + s * 1.9, car.y + .95, car.z - c * 1.9); L.target.position.set(car.x + s * 16, car.y + .1 + car.pitch * 14, car.z - c * 16); }
  apply() {
    const N = this.now, h = height(this.time), day = step(-.16, .28, h), dusk = exp(-(((h - .04) / .17) ** 2)), night = this.night = 1 - step(-.1, .16, h), g = min(1, N.grey), storm = max(0, N.grey - .85) * 3.7, a = ((this.time < RISE ? this.time + 24 : this.time) - RISE) / (SET - RISE) * PI, up = h > -.06;
    const b = up ? a : (((this.time < RISE ? this.time + 24 : this.time) - SET) / (24 - SET + RISE) * PI); SUN.set(cos(b), up ? max(.09, h * .95) : .35 + .5 * sin(b), .72).normalize();
    ENV.uNight.value = step(.15, .75, max(night, (N.grey - .7) * 1.1)); ENV.uDark.value = 1 - day; ENV.uDusk.value = dusk * (1 - g * .75); ENV.uGrey.value = g; ENV.uStorm.value = storm; ENV.uCover.value = N.cover; ENV.uWet.value = N.wet; ENV.uSnow.value = N.white; ENV.uHaze.value = N.fog; ENV.uFlash.value = this.flash; ENV.uGlow.value.set(cos(a), 0, .72).normalize();
    const S = this.sun, hot = this.c[0].set('#ffe3b0').lerp(this.c[1].set('#ff9a4a'), dusk * .75); if (!up) hot.set('#8fb0e8'); S.color.copy(hot); const edge = up ? step(-.06, .12, h) : step(.06, .3, -h) * .26; S.intensity = 3.6 * edge * (1 - g * .88); this.hemi.color.set('#e8eef4').lerp(this.c[1].set('#5f7fc0'), 1 - day); this.hemi.groundColor.set('#d6c09a').lerp(this.c[1].set('#2a3350'), 1 - day); this.hemi.intensity = mix(.95, 2, day) * (1 + g * .22) * (1 - storm * .5) + this.flash * 4; this.scene.environmentIntensity = mix(.05, .4, day) * (1 - g * .35);
    const F = this.scene.fog, fc = F.color.set('#a9cbe0').lerp(this.c[1].set('#e0a878'), dusk * .55 * (1 - g)).lerp(this.c[1].set('#a7b0b6'), max(g * .8, N.fog * .6)).multiplyScalar(1 - storm * .45).lerp(this.c[1].set('#0c1424'), 1 - day); if (N.white) fc.lerp(this.c[1].set(day > .5 ? '#d5dce2' : '#18202e'), N.white * .5); F.near = mix(450, 6, min(1, N.fog * 1.5)); F.far = N.fog > .5 ? mix(1300, 210, (N.fog - .5) * 2) : mix(3600, 1300, N.fog * 2); ENV.uFog.value.copy(fc); this.range.material.color.setScalar(mix(.12, 1, day)).lerp(fc, max(N.fog, g * .5)); this.range.visible = N.fog < .9; { const M = this.range.mist, k = max(fc.r, fc.g, fc.b), q = (v, lo) => min(.985, max(lo, (v + (k - v) * .86) * 1.09 + .035)); M.setRGB(q(fc.r, .31), q(fc.g, .34), q(fc.b, .39), THREE.LinearSRGBColorSpace); }
    const lamp = ENV.uNight.value; this.world.lampMat.color.setRGB(.25 + 2.4 * lamp, .24 + 1.75 * lamp, .22 + .95 * lamp); this.world.poolMat.opacity = lamp * .5; this.world.poolMat.visible = lamp > .03; this.world.slick = N.grip;
  }
}
