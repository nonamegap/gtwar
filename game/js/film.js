// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Kamerafahrt vor dem Start: laeuft in der echten Spielwelt durch bekannte Orte, bis man «Losfahren» drueckt.
const { sin, cos, PI, min, max, hypot } = Math, smooth = (t) => t * t * (3 - 2 * t), DUR = 9, CUT = .45;
/** x, z = Blickziel; a = Himmelsrichtung der Kamera vom Ziel aus (Grad), r = Abstand, h = Hoehe ueber dem Ziel, je Anfang und Ende. */
export const SPOTS = [
  { n: 'Dreiländerbrücke', s: 'Friedlingen – Huningue', x: -440, z: -355, up: 12, a: [206, 246], r: [150, 128], h: [22, 34] },
  { n: 'Grenzübergang Friedlingen', s: 'Schweiz und Deutschland', x: -268, z: -77, up: 3, a: [150, 112], r: [62, 44], h: [9, 7] },
  { n: 'Rein Center', s: 'Friedlingen', x: -279, z: -274, up: 14, a: [62, 8], r: [104, 82], h: [22, 12] },
  { n: 'Schusterinsel', s: 'Friedlingen', x: -158, z: -340, up: 9, a: [318, 262], r: [84, 70], h: [16, 11] },
  { n: 'Kesselhaus', s: 'Friedlingen', x: 214, z: -366, up: 13, a: [130, 190], r: [78, 66], h: [16, 24] },
  { n: 'Rathaus', s: 'Leopoldshöhe', x: 1125, z: -562, up: 7, a: [145, 205], r: [92, 74], h: [15, 24] },
  { n: 'Design-Campus', s: 'Weil am Rhein Nord', x: 1602, z: -1600, up: 11, a: [215, 150], r: [98, 80], h: [17, 24] },
  { n: 'Stapflehus', s: 'Alt-Weil', x: 2680, z: -629, up: 7, a: [246, 214], r: [38, 30], h: [7, 11] },
  { n: 'Ötlingen', s: 'Dorf über den Reben', x: 2020, z: -3728, up: 10, a: [235, 178], r: [96, 80], h: [6, 13] },
  { n: 'Stauwehr Märkt', s: 'Am Altrhein', x: -1778, z: -3473, up: 9, a: [150, 215], r: [165, 140], h: [22, 34] },
];

export class Film {
  /** o: world, camera, begin(ort) setzt Verkehr und Passanten neu */
  constructor(o) { Object.assign(this, o); this.on = true; this.i = -1; this.t = 0; this.wait = 0; this.dark = 1; this.box = document.querySelector('#spot'); this.veil = document.querySelector('#veil'); this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.home = { x: this.start.x, z: this.start.z }; this.me = { x: 0, y: 0, z: 0, cam: 0, foot: false, solid: [] }; this.cut(0); }
  cut(i) { const S = this.now = SPOTS[this.i = i]; this.t = 0; this.world.reveal(true); this.base = this.world.at(S.x, S.z, 1e9).y; Object.assign(this.me, { x: S.x, y: this.base, z: S.z }); this.begin(this.me); this.world.pins = [this.home, S]; this.box.querySelector('b').textContent = S.n; this.box.querySelector('span').textContent = S.s; this.pose(0); }
  get next() { return SPOTS[(this.i + 1) % SPOTS.length]; }
  ready(S) { const t = this.world.tiles.get(this.world.nameAt(S.x, S.z)); return !!t?.ready && !this.world.queue.length; }
  update(dt) {
    this.t += dt; this.wait -= dt; if (this.t > 1 && this.wait <= 0 && !this.ready(this.next)) { this.wait = .5; const n = this.next; this.world.pins = [this.home, this.now, n]; this.world.stream(n.x, n.z, false, 130).catch(console.error); }
    const over = this.t > DUR - CUT && this.ready(this.next); this.dark = min(1, max(0, this.dark + (over ? 1 : -1) * dt / CUT)); this.veil.style.opacity = this.dark.toFixed(2); if (over && this.dark >= 1) { this.cut((this.i + 1) % SPOTS.length); return; } this.pose(this.still ? .5 : min(1.25, this.t / DUR));
  }
  pose(t) {
    const S = this.now, k = t < 1 ? .25 * t + .75 * smooth(t) : 1 + .25 * (t - 1), at = ([p, q]) => p + (q - p) * k, a = at(S.a) * PI / 180, r = at(S.r), x = S.x + sin(a) * r, z = S.z - cos(a) * r, W = this.world, c = this.camera; const y = max(this.base + at(S.h), W.at(x, z, 1e9).y + 3); c.position.set(x, y, z); c.lookAt(S.x, this.base + S.up, S.z); this.me.cam = a + PI; if (c.fov !== 46) { c.fov = 46; c.updateProjectionMatrix(); }
  }
  stop() { this.on = false; this.world.pins = null; this.veil.style.opacity = 0; this.box.hidden = true; }
}
