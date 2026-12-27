// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Einstellungen: ein Blick auf Weil, an dessen Himmel man die Sonne dorthin zieht, wo man sie haben will. Die Welt daneben zeigt jede Aenderung sofort.
import { WEATHER, RISE, SET, height, phase } from './env.js';
import { PICTURE } from './bild.js';
const $ = (q, r = document) => r.querySelector(q), KEY = 'gtwar.einstellungen', SVG = 'http://www.w3.org/2000/svg', { sin, cos, PI, min, max, round, floor } = Math;
const clockText = (h) => `${String(floor(h) % 24).padStart(2, '0')}:${String(floor(h % 1 * 60 + .01)).padStart(2, '0')}`;
const CLOUD = '<path d="M8 24a5.5 5.5 0 0 1 .8-10.9A8 8 0 0 1 24 11.6 6.3 6.3 0 0 1 24.6 24Z" fill="#fff" stroke="#14130f" stroke-width="1.8" stroke-linejoin="round"/>', SUNNY = '<circle cx="16" cy="16" r="6" fill="#ffcc00" stroke="#14130f" stroke-width="1.8"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M25.2 6.8l-2.8 2.8M9.6 22.4l-2.8 2.8" stroke="#14130f" stroke-width="2" stroke-linecap="round"/>', up = (s) => `<g transform="translate(0 -4)">${s}</g>`;
const ICON = { klar: SUNNY, heiter: `<g transform="translate(9 -3) scale(.72)">${SUNNY}</g>${CLOUD}`, bedeckt: `<g transform="translate(7 -5) scale(.8)" opacity=".55">${CLOUD}</g>${CLOUD}`, regen: up(CLOUD) + '<path d="M10 24l-2 5M16 24l-2 5M22 24l-2 5" stroke="#0f4c9c" stroke-width="2.4" stroke-linecap="round"/>', gewitter: up(CLOUD) + '<path d="M17 17l-5 7h4l-2 6 7-8h-4l3-5z" fill="#ffcc00" stroke="#14130f" stroke-width="1.4" stroke-linejoin="round"/>', nebel: '<path d="M4 10h18M9 15h19M4 20h15M22 20h6M8 25h17" stroke="#14130f" stroke-width="2.4" stroke-linecap="round"/>', schnee: up(CLOUD) + '<g fill="#0f4c9c"><circle cx="9" cy="25" r="1.9"/><circle cx="16" cy="28" r="1.9"/><circle cx="23" cy="25" r="1.9"/></g>' };
const TIMES = [['Morgen', 7], ['Mittag', 13], ['Abend', 19.5], ['Nacht', 23.5]], DEFAULT = { time: 16, weather: 'heiter', flow: 0, musik: 60, ton: 80, cars: 1, folk: 1, fine: 1 };
/** Farbe zwischen Stuetzpunkten mischen. */
const blend = (L, v) => { let i = 0; while (i < L.length - 2 && v > L[i + 1][0]) i++; const [a, p] = L[i], [b, q] = L[i + 1], t = min(1, max(0, (v - a) / (b - a))); return `rgb(${p.map((n, k) => round(n + (q[k] - n) * t))})`; };
const TOP = [[-.3, [8, 13, 34]], [-.05, [42, 48, 98]], [.12, [78, 112, 176]], [.45, [44, 122, 200]]], LOW = [[-.3, [22, 32, 64]], [-.05, [214, 110, 74]], [.1, [250, 180, 112]], [.45, [178, 219, 236]]];
const GREY = { klar: 0, heiter: .1, bedeckt: .7, regen: .8, gewitter: .92, nebel: .75, schnee: .6 };

export class Menu {
  constructor(o) {
    Object.assign(this, o); this.open = false; this.v = { ...DEFAULT }; try { Object.assign(this.v, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* Speicher gesperrt */ } if (!WEATHER[this.v.weather]) this.v.weather = 'heiter'; this.baseCars = this.TRAFFIC.cars; this.basePeds = this.PEOPLE.count;
    this.root = $('#menu'); this.build(); this.use(true); $('#gear').onclick = () => { this.toggle(); $('#gear').blur(); };
  }
  build() {
    const seg = (id, label, L) => `<fieldset class="seg" data-k="${id}"><legend>${label}</legend><div>${L.map(([t, v]) => `<label><input type="radio" name="${id}" value="${v}"><span>${t}</span></label>`).join('')}</div></fieldset>`, slide = (id, label) => `<label class="slide"><span>${label}</span><input type="range" data-k="${id}" min="0" max="100" step="5"><output></output></label>`;
    this.root.innerHTML = `<header><p>Einstellungen</p><h2>Weil am Rhein</h2></header><div class="body">
      <div class="view">${PICTURE}
        <div class="now"><b></b><span></span></div></div>
      <label class="time"><span class="sr">Uhrzeit</span><input type="range" min="0" max="23.75" step=".25"></label><div class="quick">${TIMES.map(([t, h]) => `<button type="button" data-h="${h}">${t}</button>`).join('')}</div>
      <fieldset class="wx"><legend>Wetter</legend><div>${Object.entries(WEATHER).map(([k, w]) => `<label><input type="radio" name="weather" value="${k}"><span><svg viewBox="0 0 32 32" aria-hidden="true">${ICON[k]}</svg>${w.name}</span></label>`).join('')}</div></fieldset>
      ${seg('flow', 'Uhr läuft', [['Steht', 0], ['Normal', 2], ['Schnell', 15]])}
      <div class="pair">${slide('musik', 'Musik')}${slide('ton', 'Geräusche')}</div>
      ${seg('cars', 'Verkehr', [['Aus', 0], ['Wenig', .4], ['Normal', 1], ['Viel', 1.3]])}${seg('folk', 'Passanten', [['Wenig', .35], ['Normal', 1], ['Viel', 1.5]])}${seg('fine', 'Grafik', [['Schnell', 0], ['Schön', 1], ['Maximal', 2]])}
      <details class="sources"><summary>Datenquellen</summary><p>${$('#credit').innerHTML}</p></details>
      </div><footer><button type="button" class="reset">Zurücksetzen</button><button type="button" class="done">Weiterfahren</button></footer>`;
    const R = this.root, svg = $('.view svg', R), pull = (e) => { const b = svg.getBoundingClientRect(), t = min(1, max(0, ((e.clientX - b.left) / b.width * 400 - 24) / 352)), night = this.v.time < RISE || this.v.time > SET; let h = night ? SET + t * (24 - SET + RISE) : RISE + t * (SET - RISE); if (t >= 1 && e.movementX > 0) h = night ? RISE + .1 : SET + .1; if (t <= 0 && e.movementX < 0) h = night ? SET - .1 : RISE - .1; this.put('time', round((h % 24) * 12) / 12); };
    svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); this.drag = true; pull(e); }); svg.addEventListener('pointermove', (e) => { if (this.drag) pull(e); }); for (const k of ['pointerup', 'pointercancel']) svg.addEventListener(k, () => { this.drag = false; });
    $('.time input', R).addEventListener('input', (e) => this.put('time', +e.target.value)); for (const b of R.querySelectorAll('.quick button')) b.onclick = () => this.put('time', +b.dataset.h);
    R.addEventListener('change', (e) => { const t = e.target; if (t.type === 'radio') this.put(t.name, t.name === 'weather' ? t.value : +t.value); }); for (const i of R.querySelectorAll('.slide input')) i.addEventListener('input', () => this.put(i.dataset.k, +i.value)); $('.reset', R).onclick = () => { this.v = { ...DEFAULT }; this.use(); }; $('.done', R).onclick = () => this.toggle(false);
  }
  put(k, v) { this.v[k] = v; this.use(false, k); }
  /** Werte ins Spiel uebernehmen und Anzeige nachziehen. */
  use(first, k) {
    const v = this.v, E = this.env, all = !k; if (all || k === 'time') E.set('time', v.time); if (all || k === 'weather') E.set('weather', v.weather); if (all || k === 'flow') E.set('flow', v.flow); if (first) E.jump();
    if (all || k === 'musik') this.music.volume(v.musik / 100); if (all || k === 'ton') this.sound.volume(v.ton / 100); if (all || k === 'cars') { this.TRAFFIC.cars = round(this.baseCars * v.cars); if (this.trams) this.trams.on = v.cars > 0; } if (all || k === 'folk') { this.PEOPLE.count = round(this.basePeds * v.folk); this.people.trim(); } if (all || k === 'cars') this.traffic.trim();
    if (all || k === 'fine') { this.size([1, 1.75, 2][v.fine]); const m = [1024, 2048, 4096][v.fine], s = this.sun.shadow; if (s.mapSize.x !== m) { s.mapSize.set(m, m); s.map?.dispose(); s.map = null; } }
    try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* nicht schlimm */ } this.paint();
  }
  paint() {
    const v = this.v, R = this.root, h = height(v.time), night = v.time < RISE || v.time > SET, t = night ? ((v.time < RISE ? v.time + 24 : v.time) - SET) / (24 - SET + RISE) : (v.time - RISE) / (SET - RISE), g = GREY[v.weather], dark = min(1, max(0, .5 - h * 2.6)), stop = R.querySelectorAll('#sky stop'), grey = (c, base) => `color-mix(in srgb, ${c}, ${base} ${round(g * 85)}%)`;
    stop[0].style.stopColor = grey(blend(TOP, h), dark > .5 ? '#10141c' : '#6d7a84'); stop[1].style.stopColor = grey(blend(LOW, h), dark > .5 ? '#1c222c' : '#b6bfc4'); const u = 1 - t, x = u * u * 24 + 2 * u * t * 200 + t * t * 376, y = u * u * 128 + 2 * u * t * -78 + t * t * 128; $('.orb', R).setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); $('.spark', R).setAttribute('transform', `translate(${x.toFixed(1)} 0)`); $('.spark', R).style.opacity = max(0, 1 - g * 1.15); R.classList.toggle('night', night); $('.stars', R).style.opacity = dark * (1 - g); $('.orb', R).style.opacity = max(.4, 1 - g * .6);
    $('.clouds', R).style.opacity = v.weather === 'klar' ? 0 : v.weather === 'nebel' ? .3 : .95; $('.clouds', R).style.fill = dark > .5 ? '#3a4354' : g > .5 ? '#8e989f' : '#fff'; for (const l of R.querySelectorAll('.land')) l.style.filter = `brightness(${(1 - dark * .68).toFixed(2)}) saturate(${(1 - g * .4).toFixed(2)})${v.weather === 'schnee' ? ' brightness(1.25) saturate(.35)' : ''}`; $('.water', R).style.fill = dark > .5 ? '#16314a' : g > .5 ? '#5f7f8a' : '#2f93ac'; $('.bridge', R).style.stroke = dark > .5 ? '#aeb8c4' : '#f6f4ee'; for (const w of R.querySelectorAll('.win')) w.style.fill = dark > .35 ? '#ffd36b' : '#53656e'; $('.mist', R).style.opacity = v.weather === 'nebel' ? .72 : v.weather === 'regen' || v.weather === 'gewitter' ? .16 : 0;
    const fall = $('.fall', R); if (this.falls !== v.weather) { this.falls = v.weather; const wet = v.weather === 'regen' || v.weather === 'gewitter', snow = v.weather === 'schnee'; fall.innerHTML = wet || snow ? [...Array(snow ? 46 : 40)].map((_, i) => { const x = (i * 67.3) % 400, y = (i * 41.9) % 180; return snow ? `<circle cx="${x}" cy="${y}" r="${1.4 + i % 3 * .5}" fill="#fff"/>` : `<path d="M${x} ${y}l-3 12" stroke="#dcebf5" stroke-width="1.4"/>`; }).join('') + (v.weather === 'gewitter' ? '<path d="M284 48l-16 26h12l-8 24 24-32h-13l9-18z" fill="#ffe25a"/>' : '') : ''; }
    $('.now b', R).textContent = clockText(v.time); $('.now span', R).textContent = phase(v.time); const r = $('.time input', R); r.value = v.time; r.setAttribute('aria-valuetext', `${clockText(v.time)} Uhr`); for (const b of R.querySelectorAll('.quick button')) b.setAttribute('aria-pressed', Math.abs(+b.dataset.h - v.time) < .13);
    for (const i of R.querySelectorAll('input[type=radio]')) i.checked = String(v[i.name]) === i.value; for (const i of R.querySelectorAll('.slide input')) { i.value = v[i.dataset.k]; i.style.setProperty('--p', `${i.value}%`); i.nextElementSibling.textContent = +i.value ? `${i.value} %` : 'aus'; }
  }
  toggle(on = !this.open) { if (on === this.open) return; this.open = on; if (on) { this.v.time = round(this.env.time * 12) / 12 % 24; this.v.musik = this.music.on ? this.v.musik : 0; this.paint(); } this.root.hidden = !on; $('#gear').setAttribute('aria-expanded', on); this.onToggle(on); if (on) $('.done', this.root).focus({ preventScroll: true }); else document.activeElement?.blur(); }
}
