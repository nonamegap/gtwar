// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Motor, Reifen und Blech, alles im Browser erzeugt.
/** Hintergrundmusik in Schleife; laeuft unabhaengig von den Fahrgeraeuschen. */
export class Music {
  constructor() { this.on = true; try { this.on = localStorage.getItem('gtwar.musik') !== 'aus'; } catch { /* Speicher gesperrt */ } }
  /** Erst nach einem Klick aufrufen, vorher blockiert der Browser den Ton. */
  async start() { this.started = true; if (!this.on || this.audio) { this.play(); return; } if (this.loading) return; this.loading = true; try { const r = await fetch('audio/musik.mp3'); if (!r.ok) throw new Error('Musik fehlt'); const a = new Audio(URL.createObjectURL(await r.blob())); a.loop = true; a.volume = .53 * (this.vol ?? .6); this.audio = a; this.play(); } catch (e) { console.warn(e); } this.loading = false; }
  play() { if (!this.audio) return; if (this.on) this.audio.play().catch(() => {}); else this.audio.pause(); }
  volume(v) { this.vol = v; if (this.audio) this.audio.volume = .53 * v; if (this.started && (v > 0) !== this.on) this.toggle(); }
  toggle() { this.on = !this.on; try { localStorage.setItem('gtwar.musik', this.on ? 'an' : 'aus'); } catch { /* nicht schlimm */ } if (this.started) this.start(); return this.on; }
}

/** Klangbild je Motor: Zuendungen je zwei Umdrehungen, Gewicht der Zylinder, Resonanzen in Hz, Rauheit, Leerlauf und Hoechstdrehzahl. */
const ENGINES = {
  vier: { fire: 4, bias: [1, .86, .97, .9], body: [[92, 1, 26], [185, .7, 34], [410, .32, 60], [890, .1, 90]], grit: .16, idle: 820, red: 6400, cut: 1, gain: 1 }, diesel: { fire: 4, bias: [1, .92, 1, .9], body: [[78, 1, 24], [160, .6, 32], [620, .34, 95], [1750, .24, 170]], grit: .34, idle: 790, red: 4500, cut: 1.1, gain: .95 },
  alt: { fire: 4, bias: [1, .6, .95, .74], body: [[105, 1, 20], [240, .7, 26], [540, .42, 44], [1200, .2, 70]], grit: .4, idle: 900, red: 5600, cut: 1.25, gain: 1.05 }, boxer: { fire: 6, bias: [1, .8, .92, 1, .78, .94], body: [[118, 1, 22], [260, .85, 30], [560, .5, 46], [1150, .26, 70]], grit: .2, idle: 950, red: 8300, cut: 1.7, gain: 1.15 },
};
/** Schleife aus einzelnen Zuendungen bei fester Drehzahl; jede klingt etwas anders als die vorige. */
function cycle(ac, E, rpm) {
  const rate = ac.sampleRate, per = rate * 120 / rpm / E.fire, turns = Math.max(3, Math.round(rpm / 120 * .9)), shots = turns * E.fire, n = Math.round(per * shots), b = ac.createBuffer(1, n, rate), d = b.getChannelData(0); let top = 0;
  for (let k = 0; k < shots; k++) { const at = k * per + (Math.random() - .5) * per * .035, a = E.bias[k % E.fire] * (.92 + Math.random() * .16), len = Math.min(rate * .09, per * 5); for (let i = 0; i < len; i++) { const t = i / rate; let v = 0; for (const [f, g, q] of E.body) v += g * Math.sin(2 * Math.PI * f * t) * Math.exp(-t * q * 2.6); v += (Math.random() * 2 - 1) * E.grit * Math.exp(-t * 260); d[(Math.round(at) + i + n) % n] += v * a * Math.min(1, i / 14); } }
  let mean = 0; for (const v of d) mean += v / n; for (let i = 0; i < n; i++) { d[i] -= mean; top = Math.max(top, Math.abs(d[i])); } for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] / top * 1.9) * .62; return b;
}
export class Sound {
  constructor() { this.on = true; this.vol = .8; this.engines = new Map(); }
  start() {
    if (this.ac) return; const a = this.ac = new AudioContext(), g = this.out = a.createGain(); g.gain.value = this.on ? .62 * this.vol : 0; g.connect(a.destination);
    const buf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = buf;
    const loop = (type, f, q) => { const s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; v.gain.value = 0; s.connect(b).connect(v).connect(g); s.start(); return { b, v }; };
    this.lp = a.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 700; this.lp.Q.value = .5; this.eng = a.createGain(); this.eng.gain.value = 0; this.lp.connect(this.eng).connect(g); this.wetness = loop('highpass', 1500, .3); this.whoosh = loop('bandpass', 3200, 6);
    this.tyre = loop('bandpass', 1150, 3); this.wind = loop('lowpass', 420, .4); this.rasp = loop('bandpass', 180, 1.2);
  }
  toggle() { this.on = !this.on; if (this.out) this.out.gain.value = this.on ? .62 * this.vol : 0; return this.on; }
  volume(v) { this.vol = v; if (this.out) this.out.gain.value = this.on ? .62 * v : 0; }
  /** Regenrauschen, inside daempft es. */
  weather(rain, dull) { if (this.ac) { const t = this.ac.currentTime; this.wetness.v.gain.setTargetAtTime(rain * (dull ? .02 : .07), t, .4); } }
  thunder(far) { if (!this.ac) return; const a = this.ac, t = a.currentTime, s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(), k = .9 / (1 + far * .6); s.buffer = this.noise; s.loop = true; b.type = 'lowpass'; b.frequency.setValueAtTime(900 / (1 + far), t); b.frequency.exponentialRampToValueAtTime(70, t + 3); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(k, t + .06); v.gain.linearRampToValueAtTime(k * .35, t + .5); v.gain.linearRampToValueAtTime(k * .6, t + .8); v.gain.exponentialRampToValueAtTime(.001, t + 4); s.connect(b).connect(v).connect(this.out); s.start(); s.stop(t + 4.1); }
  /** Drei Aufnahmen je Motor (unten, mitte, oben), zwischen denen ueberblendet wird. */
  engine(id) {
    if (this.id === id) return this.now; if (this.now) for (const l of this.now.L) l.g.gain.setTargetAtTime(0, this.ac.currentTime, .05); this.id = id; let K = this.engines.get(id); if (!K) { const E = ENGINES[id], a = this.ac; K = { E, L: [1.35, .42 * E.red / E.idle, .85 * E.red / E.idle].map((m) => { const rpm = E.idle * m, s = a.createBufferSource(), g = a.createGain(); s.buffer = cycle(a, E, rpm); s.loop = true; g.gain.value = 0; s.connect(g).connect(this.lp); s.start(); return { s, g, rpm }; }) }; this.engines.set(id, K); } return this.now = K;
  }
  /** Kurzes Zischen und Rucken beim Gangwechsel. */
  gear(car) { if (!this.ac) return; const t = this.ac.currentTime, sport = car.kind === 'sport' || car.kind === 'kompakt'; if (car.throttle && sport) { this.whoosh.v.gain.cancelScheduledValues(t); this.whoosh.v.gain.setValueAtTime(car.kind === 'sport' ? .16 : .1, t); this.whoosh.v.gain.setTargetAtTime(0, t + .02, .07); } if (car.kind === 'sport' && car.throttle) this.bang(.02); if (car.kind === 'schrott') this.bang(.03); }
  pause(stop) { if (this.ac) stop ? this.ac.suspend() : this.ac.resume(); }
  quiet() { if (!this.ac) return; const t = this.ac.currentTime; for (const g of [this.eng, this.whoosh.v, this.rasp.v, this.tyre.v, this.wind.v]) g.gain.setTargetAtTime(0, t, .15); }
  /** Eigene Hupe: klingt, solange die Taste gehalten wird; jeder Wagentyp hat seinen Ton. */
  honk(kind) { if (!this.ac || this.mine) return; const a = this.ac, t = a.currentTime, v = a.createGain(), b = a.createBiquadFilter(), F = { schrott: [311, 330], sport: [440, 554], kompakt: [415, 523] }[kind] ?? [392, 494]; b.type = 'lowpass'; b.frequency.value = 2600; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(.17, t + .015); const O = F.map((f) => { const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(v); o.start(t); return o; }); v.connect(b).connect(this.out); this.mine = { v, O, t }; }
  hush() { const m = this.mine; if (!m) return; this.mine = null; const t = Math.max(this.ac.currentTime, m.t + .14); m.v.gain.setValueAtTime(.17, t); m.v.gain.linearRampToValueAtTime(0, t + .04); for (const o of m.O) o.stop(t + .06); }
  /** Tramglocke: zwei helle Schlaege. */
  bell(d) { if (!this.ac) return; const a = this.ac, k = .22 / (1 + d / 18); for (const w of [0, .22, .44]) for (const [f, g] of [[1180, 1], [2790, .5], [4300, .22]]) { const t = a.currentTime + w, o = a.createOscillator(), v = a.createGain(); o.frequency.value = f; v.gain.setValueAtTime(k * g, t); v.gain.exponentialRampToValueAtTime(.0005, t + .5 / Math.sqrt(f / 1180)); o.connect(v).connect(this.out); o.start(t); o.stop(t + .55); } }
  horn(d) { if (!this.ac || this.ac.currentTime < (this.nextHorn ?? 0)) return; const a = this.ac, t = a.currentTime, v = a.createGain(), len = .25 + Math.random() * .5; this.nextHorn = t + 1.2; const k = .16 / (1 + d / 12); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(k, t + .02); v.gain.setValueAtTime(k, t + len); v.gain.linearRampToValueAtTime(0, t + len + .05); for (const f of [392, 494]) { const o = a.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(v); o.start(t); o.stop(t + len + .1); } const b = a.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 2200; v.connect(b).connect(this.out); }
  update(car) {
    if (!this.ac) return; const t = this.ac.currentTime, v = Math.abs(car.speed), K = this.engine(car.spec.engine), E = K.E, load = car.shift ? .1 : car.throttle, rpm = E.idle * (1 + Math.sin(t * 5.3) * .008) + (E.red - E.idle) * car.rpm; const x = Math.log(rpm), W = K.L.map((l) => Math.log(l.rpm));
    K.L.forEach((l, i) => { const a = i ? W[i - 1] : -9, b = W[i], c = i < 2 ? W[i + 1] : 99, q = x < b ? (i ? Math.max(0, (x - a) / (b - a)) : 1) : i < 2 ? Math.max(0, (c - x) / (c - b)) : 1; l.g.gain.setTargetAtTime(Math.sin(q * Math.PI / 2), t, .03); l.s.playbackRate.setTargetAtTime(rpm / l.rpm, t, car.shift ? .02 : .035); });
    this.lp.frequency.setTargetAtTime((420 + rpm * .22 + load * 1900) * E.cut, t, .05); this.eng.gain.setTargetAtTime((.17 + load * .26 + car.rpm * .1) * E.gain, t, .045); this.rasp.v.gain.setTargetAtTime(.012 + load * car.rpm * .09, t, .05); this.rasp.b.frequency.setTargetAtTime(rpm / 60 * E.fire, t, .05);
    this.tyre.v.gain.setTargetAtTime(car.cls === 0 || car.cls > 5 && car.cls < 10 ? 0 : car.slip * .22, t, .05); this.wind.v.gain.setTargetAtTime(Math.min(.25, v * .006), t, .1);
  }
  /** Tuer zuschlagen. */
  door() { this.bang(.06); }
  bang(p) { if (!this.ac) return; const a = this.ac, s = a.createBufferSource(), b = a.createBiquadFilter(), v = a.createGain(), t = a.currentTime; s.buffer = this.noise; b.type = 'lowpass'; b.frequency.value = 500 + p * 1500; v.gain.setValueAtTime(Math.min(.9, .2 + p * .7), t); v.gain.exponentialRampToValueAtTime(.001, t + .35); s.connect(b).connect(v).connect(this.out); s.start(t, Math.random()); s.stop(t + .4); }
}
