// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Pöbeleien: wer wann was sagt, in welcher Sprache, und was man darauf antworten kann. Die Texte stehen in game/dialog/*.txt.
import * as THREE from 'three';
const { hypot, sin, cos, min, max, abs, random, floor } = Math, FILES = { de: 'hochdeutsch', als: 'alemannisch', gsw: 'schweizerdeutsch', fr: 'franzoesisch' };
/** Wie oft welche Sprache vorkommt, je nach Gegend. */
const MIX = { FR: { fr: 75, als: 15, de: 10 }, CH: { gsw: 80, de: 10, fr: 10 }, stadt: { de: 50, als: 30, gsw: 10, fr: 10 }, dorf: { als: 60, de: 30, gsw: 5, fr: 5 } }, DORF = ['Ötlingen', 'Märkt', 'Eimeldingen', 'Haltingen', 'Alt-Weil'];
export const TALK = { pause: 25, near: 2.2, wait: 1.2, call: 4.5, far: 7, rage: 3, rounds: 6, reply: 12 }, TONES = [['freundlich', 'freundlich'], ['normal', 'normal'], ['frech', 'frech'], ['grob', 'beleidigen']];

/** Rufnamen je Sprache: [Frauen, Maenner]. */
const NAMES = { de: ['Sabine Heike Petra Anja Julia Claudia Elif Monika Lena', 'Jürgen Thomas Stefan Uwe Andreas Markus Cem Daniel Tobias'], als: ['Roswitha Hedwig Erika Gertrud Uschi Bärbel', 'Fritz Karli Ernst Hansjörg Willi Seppli'], gsw: ['Vreni Regula Ursi Heidi Silvia Nicole', 'Urs Reto Beat Ruedi Köbi Marcel'], fr: ['Nathalie Sylvie Chantal Martine Aurélie Céline', 'Jean-Luc Pascal Thierry Didier Yannick Gérard'] };
export function nameOf(talk, n) { if (n.name) return n.name; n.fem ??= random() < .5; const L = (NAMES[talk.tongue(n)] ?? NAMES.de)[n.fem ? 0 : 1].split(' '); return n.name = L[floor(random() * L.length)]; }

export function parse(text) {
  const S = {}; let cur = null; for (let z of text.split(/\r?\n/)) { z = z.trim(); if (!z || z[0] === '#') continue; const m = z.match(/^\[(.+)\]$/); if (m) { cur = S[m[1].trim()] ??= []; continue; } if (!cur) continue; const P = z.split('=>').map((s) => s.trim()); cur.push(P.length > 1 ? P : z); } return S;
}

export class Talk {
  constructor(world, hud) { this.world = world; this.hud = hud; this.texts = {}; this.used = new Map(); this.bubbles = []; this.later = []; this.quiet = 4; this.partner = null; this.t = 0; this.on = true; this.root = document.querySelector('#talk'); this.panel = document.querySelector('#reply'); this.v = new THREE.Vector3(); this.tag = document.querySelector('#speaker'); }
  async load() { await Promise.all(Object.entries(FILES).map(async ([k, f]) => { try { const r = await fetch(`dialog/${f}.txt`); if (!r.ok) throw new Error(r.status); this.texts[k] = parse(await r.text()); } catch (e) { console.warn(`Dialogdatei ${f}.txt fehlt:`, e.message); } })); }
  tongue(n) {
    if (n.lang) return n.lang; const a = this.hud.areaAt(n.x, n.z), M = MIX[a?.land] ?? (DORF.includes(a?.name) ? MIX.dorf : MIX.stadt), L = Object.entries(M).filter(([k]) => this.texts[k]); let r = random() * L.reduce((s, [, w]) => s + w, 0); for (const [k, w] of L) if ((r -= w) <= 0) return n.lang = k; return n.lang = L[0]?.[0] ?? 'de';
  }
  /** Zufaelliger Eintrag, der moeglichst lange nicht dran war. */
  pick(lang, key) { let L = this.texts[lang]?.[key] ?? this.texts.de?.[key]; if (!L?.length) return null; if (L.some((s) => String(s).includes('{strasse}')) && !this.street()) L = L.filter((s) => !String(s).includes('{strasse}')); if (!L.length) return null; const age = (s) => this.used.get(s) ?? -1, F = [...L].sort((a, b) => age(a) - age(b)).slice(0, max(1, floor(L.length / 2))), s = F[floor(random() * F.length)]; this.used.set(s, this.n = (this.n ?? 0) + 1); return s; }
  /** Strassenname nur, wenn er zu «die …» passt, sonst null. */
  street() { const n = this.world.streetAt(this.me.x, this.me.z); return /(stra(ß|ss)e|gasse|allee)$/i.test(n) ? n : /^(rue|route) /i.test(n) ? n[0].toLowerCase() + n.slice(1) : null; }
  fill(s) { return s.replaceAll('{ort}', this.hud.areaAt(this.me.x, this.me.z)?.name ?? 'Weil').replaceAll('{strasse}', this.street() ?? ''); }
  /** Untertitel fuer eine Person (kind: 'ped', 'car', 'me'). */
  say(who, kind, text) {
    if (!text) return false; this.bubbles = this.bubbles.filter((b) => b.who !== who || (b.el.remove(), false)); while (this.bubbles.length >= 2) this.bubbles.shift().el.remove();
    const el = document.createElement('div'), s = this.fill(text); el.className = kind; const by = document.createElement('b'), said = document.createElement('span'); by.textContent = kind === 'me' ? 'Du' : nameOf(this, who) + (kind === 'car' ? ' (am Steuer)' : who.clerk ? ' (Personal)' : ''); said.textContent = s; el.append(by, said); if (kind !== 'me') el.lang = { de: 'de', als: 'de', gsw: 'gsw', fr: 'fr' }[who.lang] ?? 'de'; this.root.append(el); const life = 1.7 + s.length * .058; this.bubbles.push({ el, who, kind, end: this.t + life }); who.saying = life * .8; return life;
  }
  /** Jemand spricht dich an; danach kannst du antworten. */
  start(n, kind, key) { const life = this.say(n, kind, this.pick(this.tongue(n), key)); if (!life) return false; this.quiet = TALK.pause + random() * 5; n.greeted = true; n.spoke = this.urgent = this.t; this.offer(n, kind, 0); return true; }
  offer(n, kind, round) { const L = TONES.map(([k, name]) => ({ name, k, pair: this.pick(this.tongue(n), 'antwort.' + k) })); if (L.some((o) => !Array.isArray(o.pair))) return; this.partner = { n, kind, round, options: L, end: this.t + TALK.reply }; n.hold = TALK.reply; this.show(); }
  answer(i) {
    const p = this.partner, o = p?.options?.[i]; if (!o) return false; this.bubbles = this.bubbles.filter((b) => b.who !== p.n || (b.el.remove(), false)); const life = this.say(this.speaker, 'me', o.pair[0]); p.options = null; p.end = this.t + life + 6; p.n.hold = life + 6; this.show(); this.quiet = 12;
    const n = p.n, kind = p.kind, bad = o.k === 'frech' || o.k === 'grob', here = () => this.partner === p && !(n.down > 0), line = (key) => { const l = this.say(n, kind, this.pick(this.tongue(n), key)); p.end = this.t + l + 8; n.hold = l + 8; return l; };
    // Dein Ton entscheidet: Wer oft genug beleidigt wird, will sich pruegeln; Freundlichkeit beruhigt wieder.
    this.after(min(2.4, life * .62), () => { if (!here()) return; n.anger = max(0, (n.anger ?? 0) + (bad ? 1 : o.k === 'freundlich' ? -1 : 0)); const l = this.say(n, kind, o.pair[1]), rage = n.anger >= TALK.rage; p.end = this.t + l + 8; n.hold = l + 8; n.spoke = this.t;
      this.after(l * .8, () => { if (!here()) return; const m = bad ? line(`wut.${min(3, n.anger)}`) : o.k === 'freundlich' ? line(n.anger ? 'schluss' : 'kompliment') : 0;
        if (rage) { this.close(); this.after(m * .6, () => this.onRage?.(n, kind)); return; }
        const last = o.k === 'freundlich' || p.round + 1 >= (n.anger ? TALK.rounds : 3);
        this.after(m * .8 + .1, () => { if (!here()) return; if (!last) { this.offer(n, kind, p.round + 1); return; } if (o.k !== 'freundlich') line(n.anger ? 'schluss' : 'abschied'); this.close(); }); }); }); return true;
  }
  after(s, f) { this.later.push([this.t + s, f]); }
  close() { if (!this.partner) return; this.partner.n.hold = min(this.partner.n.hold ?? 0, 1.2); this.partner = null; this.show(); }
  show() { const L = this.partner?.options; this.panel.hidden = !L; this.panel.replaceChildren(...(L ?? []).map((o, i) => { const b = document.createElement('button'), k = document.createElement('kbd'), t = document.createElement('span'), m = document.createElement('small'); k.textContent = i + 1; m.textContent = o.name; t.textContent = this.fill(o.pair[0]); b.className = o.k; b.append(k, t, m); b.onclick = () => { this.answer(i); b.blur(); }; return b; }), ...(L ? [Object.assign(document.createElement('p'), { textContent: this.partner.kind === 'ped' ? 'E: Gespräch beenden · Q: Boxen' : 'E: Gespräch beenden' })] : [])); }
  clear() { for (const b of this.bubbles) b.el.remove(); this.bubbles = []; this.later = []; this.partner = null; this.show(); }

  /** me: {x, y, z, foot, yaw, speed}; peds, cars: aktuelle Listen. */
  update(dt, me, speaker, peds, cars) {
    this.t += dt; this.me = me; this.speaker = speaker; this.quiet -= dt; for (const l of this.later.filter((l) => l[0] <= this.t)) l[1](); this.later = this.later.filter((l) => l[0] > this.t); for (const b of this.bubbles) if (b.who.saying > 0) b.who.saying -= dt;
    const P = this.partner; if (P && (this.t > P.end || hypot(P.n.x - me.x, P.n.z - me.z) > TALK.far + (me.foot ? 0 : 3) || P.n.down > 0 || !(P.kind === 'ped' ? peds : cars).includes(P.n))) this.close(); this.peds = peds; this.cars = cars; if (this.partner || !this.on) return;
    const d = (n) => hypot(n.x - me.x, n.z - me.z);
    // Nach einem Unfall faellt nur ein kurzer Ausruf, kein Gespraech.
    const shout = (n, kind, key) => { if (d(n) < 14 && this.t - (this.urgent ?? -9) > 5) { this.urgent = n.spoke = this.t; this.say(n, kind, this.pick(this.tongue(n), key)); } };
    for (const p of peds) if (p.grudge && !(p.down > 0)) { const g = p.grudge; if (p.lie > .15 && g !== 'erschreckt') continue; p.grudge = null; if (g === 'umgefahren' || g === 'ko') shout(p, 'ped', `passant.${g}`); }
    for (const c of cars) if (c.rammed) { c.rammed -= dt; if (c.rammed <= 0) { c.rammed = 0; if (!c.parked) shout(c, 'car', 'fahrer.unfall'); } }
    // Von selbst redet nur, neben wem man zu Fuss stehen bleibt, und jede Person nur einmal.
    let n = null; if (me.foot && hypot(me.vx, me.vz) < .6 && this.quiet <= 0) { let best = TALK.near; for (const p of peds) { const r = d(p); if (r < best && !p.greeted && !(p.down > 0) && !p.out && abs(p.y - me.y) < 1.2) { best = r; n = p; } } }
    if (n && n === this.beside) { this.waited += dt; if (this.waited > TALK.wait) { this.beside = null; this.start(n, 'ped', 'passant.im_weg'); } } else { this.beside = n; this.waited = 0; }
  }
  /** Naechste ansprechbare Person: [wer, Art, Anlass]. */
  near(me) { let best = me.foot ? TALK.call : me.slow ? 6 : 0, N = null; const s = sin(me.yaw), c = cos(me.yaw), take = (n, kind, key) => { const dx = n.x - me.x, dz = n.z - me.z, r = hypot(dx, dz), ahead = dx * s - dz * c > -.3; if (r * (ahead ? 1 : 1.6) < best && abs(n.y - me.y) < 1.6) { best = r * (ahead ? 1 : 1.6); N = [n, kind, key]; } }; if (this.on) { for (const p of this.peds ?? []) if (!(p.down > 0) && !p.out) take(p, 'ped', p.anger >= 2 ? 'wut.2' : 'passant.hallo'); for (const q of this.cars ?? []) if (!q.parked && !q.loose && q.v < 1) take(q, 'car', 'fahrer.blockiert'); } return N; }
  address(me) { const N = this.near(me); if (!N) return false; this.me ??= me; return this.start(...N); }
  /** Untertitel: unten in der Mitte, ohne Kasten. Wer zu weit weg ist, wird nicht mehr gezeigt. */
  draw(camera) {
    // Zeiger ueber dem Kopf der Person, die gerade redet
    const B = this.bubbles.findLast((b) => b.kind !== 'me' && this.t < b.end), T = this.tag; let on = false; if (B) { const v = this.v.set(B.who.x, (B.who.y ?? 0) + (B.kind === 'car' ? 1.75 : B.who.lie > .4 ? .9 : 2.02), B.who.z), far = v.distanceTo(camera.position); v.project(camera); on = v.z < 1 && far < 26 && abs(v.x) < .96 && abs(v.y) < .94; if (on) { T.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px)`; const n = nameOf(this, B.who); if (T.firstChild.textContent !== n) T.firstChild.textContent = n; } } T.hidden = !on;
    this.bubbles = this.bubbles.filter((b) => this.t < b.end || (b.el.remove(), false)); this.root.classList.toggle('up', !this.panel.hidden); if (!this.panel.hidden) this.root.style.setProperty('--reply', `${this.panel.offsetHeight}px`);
    for (const b of this.bubbles) { const far = hypot(b.who.x - camera.position.x, b.who.z - camera.position.z), a = far > 26 && b.kind !== 'me' ? 0 : min(1, (b.end - this.t) * 4); b.el.hidden = a <= 0; b.el.style.opacity = a.toFixed(2); }
  }
}
