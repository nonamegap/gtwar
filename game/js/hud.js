// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
// Anzeigen: Kompass oben, Strassenschild, Minikarte, grosse Karte mit Wegpunkten.
import { findRoute } from './route.js';
const TAU = Math.PI * 2, INK = '#fff', PINS = ['#ff4fa3', '#ffcc00', '#35d0c0', '#8f7bff', '#ff7a33', '#7ddb4a', '#4fb0ff', '#ff5a5a', '#e5b3ff'], FONT = getComputedStyle(document.documentElement).getPropertyValue('--font') || 'sans-serif';
const AREA = ['#e4572e', '#8d5fd3', '#2a9d5c', '#d99a00', '#2f7fd6', '#c2347f', '#1aa3a3', '#7a8b1f', '#5b6ee1', '#d1495b'];
const inside = (L, x, z) => { let c = false; for (let i = 0, j = L.length - 2; i < L.length; j = i, i += 2) if (L[i + 1] > z !== L[j + 1] > z && x < (L[j] - L[i]) * (z - L[i + 1]) / (L[j + 1] - L[i + 1]) + L[i]) c = !c; return c; };
export const MAX_PINS = PINS.length;
export const distance = (d) => d < 995 ? `${Math.round(d / 5) * 5} m` : `${(d / 1000).toFixed(d < 9950 ? 1 : 0).replace('.', ',')} km`;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), path = (x, L) => { x.beginPath(); for (let i = 0; i < L.length; i += 2) x.lineTo(L[i], L[i + 1]); };

/** Tropfenfoermige Wegmarke, Spitze bei (px, py). */
function marker(x, px, py, r, color, label) {
  x.save(); x.translate(px, py); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-r * .35, -r * .8, -r, -r * 1.1, -r, -r * 1.75); x.arc(0, -r * 1.75, r, Math.PI, 0); x.bezierCurveTo(r, -r * 1.1, r * .35, -r * .8, 0, 0); x.closePath();
  x.fillStyle = color; x.strokeStyle = '#14130f'; x.lineWidth = Math.max(1.5, r * .16); x.fill(); x.stroke(); x.fillStyle = '#14130f'; x.font = `bold ${r * 1.25}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(label, 0, -r * 1.7); x.restore();
}
function arrow(x, s) { x.fillStyle = '#1769e0'; x.strokeStyle = '#fff'; x.lineWidth = s * .28; x.lineJoin = 'round'; x.beginPath(); x.moveTo(0, -s); x.lineTo(s * .68, s * .78); x.lineTo(0, s * .4); x.lineTo(-s * .68, s * .78); x.closePath(); x.stroke(); x.fill(); }

export class Hud {
  constructor(world, nav) {
    this.world = world; this.nav = nav; this.route = null; this.aim = 0; this.replan = 0; this.$ = (q) => document.querySelector(q); this.ctx = this.$('#mini').getContext('2d'); this.next = 0; this.pins = []; this.open = false; this.maps = new Map();
    this.rough = new Map(); this.areas = (world.index.districts ?? []).map((d, i) => ({ ...d, color: AREA[i % AREA.length] })); this.todo = [...world.atlas.values()];
    try { this.pins = JSON.parse(localStorage.getItem('gtwar.pins') || '[]').filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.z)).slice(0, MAX_PINS); } catch { /* Speicher gesperrt: ohne gemerkte Punkte starten */ }
    this.bar = this.$('#compass'); this.big = this.$('#bigmap'); this.view = { x: 0, z: 0, s: .5 }; this.bindMap(); this.list();
  }
  note(text, ms = 2200) { const n = this.$('#note'); n.textContent = text; n.classList.add('on'); clearTimeout(this.timer); this.timer = setTimeout(() => n.classList.remove('on'), ms); }
  paint(t, S = 1) {
    const c = document.createElement('canvas'); c.width = c.height = 1000 * S; const x = c.getContext('2d'); x.scale(S, S); x.translate(-t.x0, 1000 - t.z1); x.fillStyle = '#eceeec'; x.fillRect(t.x0, t.z1 - 1000, 1000, 1000); const shop = new Set(t.mapShops ?? []);
    x.fillStyle = '#9fcfe4'; for (const L of t.mapWater) { path(x, L); x.fill(); }
    x.lineJoin = x.lineCap = 'round'; for (const [col, add] of [['#c3c8cb', 1.6], ['#ffffff', 0]]) { x.strokeStyle = col; for (const [w, L] of t.map) { x.lineWidth = Math.max(w, 4) + add; path(x, L); x.stroke(); } } t.mapHouses.forEach((L, i) => { x.fillStyle = shop.has(i) ? '#4b5258' : '#cdd1d4'; path(x, L); x.fill(); }); return c;  // hell: Haus, dunkel: Laden zum Eintreten
  }
  /** Feine Kacheln nur in der Naehe, der Rest liegt klein im Speicher. box: sichtbarer Ausschnitt [x0, z0, x1, z1]. */
  tiles(x, box, fine = true) {
    for (const t of this.world.atlas.values()) { if (t.x0 > box[2] || t.x0 + 1000 < box[0] || t.z1 - 1000 > box[3] || t.z1 < box[1]) continue; let c; if (fine) { c = this.maps.get(t.name) ?? this.paint(t); this.maps.delete(t.name); this.maps.set(t.name, c); } else { c = this.rough.get(t.name); if (!c) this.rough.set(t.name, c = this.paint(t, .4)); } x.drawImage(c, t.x0 - .5, t.z1 - 1000.5, 1001, 1001); }
    while (this.maps.size > 12) this.maps.delete(this.maps.keys().next().value);
  }
  areaAt(x, z) { return this.areas.find((d) => d.rings.some((L) => inside(L, x, z))); }
  save() { try { localStorage.setItem('gtwar.pins', JSON.stringify(this.pins)); } catch { /* nicht schlimm */ } this.list(); }
  color(i) { return PINS[this.pins[i].c ?? i % PINS.length]; }
  add(x, z) {
    if (this.pins.length >= MAX_PINS) { this.status(`Mehr als ${MAX_PINS} Wegpunkte gehen nicht. Lösche zuerst einen.`); return false; }
    if (!this.world.far.has(this.world.nameAt(x, z))) { this.status('Dort endet die Karte.'); return false; }
    const used = new Set(this.pins.map((p) => p.c)); let c = 0; while (used.has(c)) c++; this.pins.push({ x, z, c, name: this.world.nearestStreet(x, z) || this.areaAt(x, z)?.name || 'Wegpunkt' }); this.steer(this.pins.length - 1); this.save(); this.status(''); return true;
  }
  remove(i) { this.pins.splice(i, 1); if (i === this.aim) { let k = 0; this.pins.forEach((p, j) => { if (this.gap(p) < this.gap(this.pins[k])) k = j; }); this.aim = k; } else if (i < this.aim) this.aim--; this.steer(this.aim); this.save(); }
  gap(p) { return this.car ? Math.hypot(p.x - this.car.x, p.z - this.car.z) : 0; }
  /** Route zum Wegpunkt i berechnen. */
  steer(i) { this.aim = i; const p = this.pins[i]; this.route = p && this.car ? findRoute(this.nav, this.car, p) : null; this.replan = performance.now() + 1500; this.lost = !!p && !!this.car && !this.route; }
  /** Schon gefahrenes Stueck abschneiden; neu rechnen, sobald man von der Route abkommt. */
  track(now) {
    if (!this.pins.length) { this.route = null; return; } const R = this.route, c = this.car; if (!R) { if (now > this.replan) { this.steer(Math.min(this.aim, this.pins.length - 1)); this.replan = now + (this.route ? 1500 : 5000); } return; }
    const L = R.line; let best = Infinity, bi = 0, bx = 0, bz = 0; for (let i = 0, run = 0; i + 3 < L.length && run < 160; i += 2) { const dx = L[i + 2] - L[i], dz = L[i + 3] - L[i + 1], l = Math.hypot(dx, dz), t = l ? Math.min(1, Math.max(0, ((c.x - L[i]) * dx + (c.z - L[i + 1]) * dz) / (l * l))) : 0, x = L[i] + dx * t, z = L[i + 1] + dz * t, d = Math.hypot(c.x - x, c.z - z); if (d < best) { best = d; bi = i; bx = x; bz = z; } run += l; }
    if (best > 22) { if (now > this.replan) { this.steer(this.aim); } return; } const old = R.length; L.splice(0, bi + 2, bx, bz); let n = 0; for (let i = 0; i + 3 < L.length; i += 2) n += Math.hypot(L[i + 2] - L[i], L[i + 3] - L[i + 1]); R.length = n; if (old > 0) R.time *= n / old;
  }
  /** Routenlinie zeichnen; das Koordinatensystem ist bereits auf Spielmeter gestellt. */
  trail(x, width) { const R = this.route; if (!R || !this.pins[this.aim]) return; const p = this.pins[this.aim], L = R.line, n = L.length; x.lineJoin = x.lineCap = 'round'; for (const [col, w] of [['#14130f', width * 1.55], [this.color(this.aim), width]]) { x.strokeStyle = col; x.lineWidth = w; path(x, L); x.stroke(); x.setLineDash([.01, w * 1.7]); x.beginPath(); x.moveTo(L[n - 2], L[n - 1]); x.lineTo(p.x, p.z); x.stroke(); x.setLineDash([]); } }
  status(t) { this.$('#mapnote').textContent = t; }

  // Kompass ---------------------------------------------------------------
  /** heading: Blickrichtung in Bogenmass, 0 = Norden, im Uhrzeigersinn. */
  compass(car, heading) {
    const c = this.bar, r = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return; if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
    // Bewusst schlicht: kleine Marke, Himmelsrichtungen und zarte Punkte alle 15 Grad, keine Linie. Ziele schweben als Symbole auf derselben Hoehe.
    const x = c.getContext('2d'), span = Math.PI * .9, px = (a) => w / 2 + wrap(a - heading) / span * w, y = 26, fade = (p) => Math.min(1, Math.max(0, Math.min(p, w - p) / 80)), seen = (a) => Math.abs(wrap(a - heading)) < span / 2; x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); x.shadowColor = '#000a'; x.shadowBlur = 4; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = INK; x.beginPath(); x.moveTo(w / 2, 4); x.lineTo(w / 2 + 5, 12); x.lineTo(w / 2 - 5, 12); x.fill();
    const L = this.pins.map((p, i) => ({ i, d: this.gap(p), a: Math.atan2(p.x - car.x, -(p.z - car.z)) })).sort((a, b) => (b.i === this.aim) - (a.i === this.aim) || a.d - b.d).map((q) => ({ ...q, p: Math.max(20, Math.min(w - 20, seen(q.a) ? px(q.a) : wrap(q.a - heading) < 0 ? 20 : w - 20)) })), free = (p, m) => L.every((q) => Math.abs(q.p - p) > m);
    for (let d = 0; d < 360; d += 15) { const a = d / 360 * TAU; if (!seen(a)) continue; const p = px(a), t = { 0: 'N', 90: 'O', 180: 'S', 270: 'W' }[d]; if (!free(p, t ? 16 : 13)) continue; if (t) { x.globalAlpha = fade(p); x.font = `bold 16px ${FONT}`; x.fillText(t, p, y); } else { x.globalAlpha = fade(p) * (d % 45 ? .45 : .8); x.beginPath(); x.arc(p, y, d % 45 ? 1.2 : 1.9, 0, 7); x.fill(); } } x.globalAlpha = 1;
    for (const q of [...L].reverse()) { const main = q.i === this.aim, k = main ? 9 : 7; x.fillStyle = this.color(q.i); x.beginPath(); x.arc(q.p, y, k, 0, 7); x.fill(); x.shadowBlur = 0; x.fillStyle = '#14130f'; x.font = `bold ${main ? 13 : 11}px ${FONT}`; x.fillText(q.i + 1, q.p, y + .5); x.shadowBlur = 4; if (main) { x.fillStyle = INK; x.font = `13px ${FONT}`; x.fillText(distance(q.d), Math.max(30, Math.min(w - 30, q.p)), y + 20); } } x.shadowBlur = 0;
  }

  // Grosse Karte ----------------------------------------------------------
  bindMap() {
    const c = this.big; let grab = null; const at = (e) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left - b.width / 2, e.clientY - b.top - b.height / 2]; }, ground = ([mx, my]) => [this.view.x + mx / this.view.s, this.view.z + my / this.view.s];
    const hit = ([mx, my]) => this.pins.findIndex((p) => Math.abs((p.x - this.view.x) * this.view.s - mx) < 16 && Math.abs((p.z - this.view.z) * this.view.s - 24 - my) < 28);
    const zoom = (f, m = [0, 0]) => { const [gx, gz] = ground(m), v = this.view; v.s = Math.min(4, Math.max(Math.min(innerWidth / 6400, innerHeight / 8400), v.s * f)); v.x = gx - m[0] / v.s; v.z = gz - m[1] / v.s; this.clampView(); this.draw(); };
    c.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .006), at(e)); }, { passive: false });
    c.addEventListener('pointerdown', (e) => { if (e.button) return; const m = at(e), i = hit(m); grab = { m, i, moved: false, x: this.view.x, z: this.view.z }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { const m = at(e); if (!grab) { c.style.cursor = hit(m) >= 0 ? 'pointer' : 'crosshair'; return; } const dx = m[0] - grab.m[0], dy = m[1] - grab.m[1]; if (Math.hypot(dx, dy) > 5) grab.moved = true; if (!grab.moved) return; c.style.cursor = 'grabbing'; this.view.x = grab.x - dx / this.view.s; this.view.z = grab.z - dy / this.view.s; this.clampView(); this.draw(); });
    c.addEventListener('pointerup', (e) => { if (!grab) return; const g = grab; grab = null; c.style.cursor = 'crosshair'; if (g.moved) return; if (g.i >= 0) this.remove(g.i); else this.add(...ground(at(e))); this.draw(); }); c.addEventListener('pointercancel', () => { grab = null; });
    c.addEventListener('contextmenu', (e) => { e.preventDefault(); const i = hit(at(e)); if (i >= 0) { this.remove(i); this.draw(); } });
    this.$('#zoomin').onclick = () => zoom(1.4); this.$('#zoomout').onclick = () => zoom(1 / 1.4); this.$('#here').onclick = () => { this.center(); this.draw(); }; this.$('#clear').onclick = () => { this.pins = []; this.steer(0); this.save(); this.draw(); }; this.$('#closemap').onclick = () => this.toggle(false); addEventListener('resize', () => { if (this.open) this.draw(); });
  }
  clampView() { const v = this.view, A = [...this.world.atlas.values()]; v.x = Math.min(Math.max(v.x, Math.min(...A.map((t) => t.x0))), Math.max(...A.map((t) => t.x0 + 1000))); v.z = Math.min(Math.max(v.z, Math.min(...A.map((t) => t.z1 - 1000))), Math.max(...A.map((t) => t.z1))); }
  center() { this.view.x = this.car.x; this.view.z = this.car.z; }
  toggle(on = !this.open) { this.open = on; this.$('#map').hidden = !on; this.onToggle?.(on); if (on) { this.status(''); this.view.s = Math.max(.35, Math.min(innerWidth, innerHeight) / 1500); this.center(); this.steer(Math.min(this.aim, Math.max(0, this.pins.length - 1))); this.list(); this.draw(); this.$('#closemap').focus({ preventScroll: true }); } else document.activeElement?.blur(); }
  list() {
    const box = this.$('#pins'), button = (t, label, f) => { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-label', label); b.onclick = f; return b; };
    box.replaceChildren(...this.pins.map((p, i) => { const li = document.createElement('li'), dot = document.createElement('b'), t = document.createElement('span'), d = document.createElement('em'), info = document.createElement('small'), row = document.createElement('div'), main = i === this.aim; dot.textContent = i + 1; dot.style.background = this.color(i); t.textContent = p.name; d.textContent = this.car ? distance(this.gap(p)) : ''; if (main) info.textContent = this.route ? `Route: ${distance(this.route.length)}, etwa ${Math.max(1, Math.round(this.route.time / 60))} min` : this.lost ? 'Keine Strasse führt dorthin.' : ''; const go = button('Teleportieren', `Zu Wegpunkt ${i + 1} teleportieren`, () => this.onTeleport?.(p)); go.className = 'jump'; row.append(go); if (!main) row.append(button('Route', `Route zu Wegpunkt ${i + 1} zeigen`, () => { this.steer(i); this.list(); this.draw(); })); row.append(button('Löschen', `Wegpunkt ${i + 1} löschen`, () => { this.remove(i); this.draw(); })); li.append(dot, t, d, info, row); return li; }));
    this.$('#nopins').hidden = this.pins.length > 0; this.$('#clear').hidden = this.pins.length < 2;
  }
  draw() {
    const c = this.big, r = Math.min(devicePixelRatio, 2), w = c.clientWidth, h = c.clientHeight, v = this.view; if (!w) return; c.width = Math.round(w * r); c.height = Math.round(h * r); const x = c.getContext('2d'), X = (q) => (q - v.x) * v.s + w / 2, Z = (q) => (q - v.z) * v.s + h / 2;
    x.setTransform(r, 0, 0, r, 0, 0); x.fillStyle = '#dfe2e2'; x.fillRect(0, 0, w, h); x.save(); x.translate(w / 2, h / 2); x.scale(v.s, v.s); x.translate(-v.x, -v.z); const box = [v.x - w / 2 / v.s, v.z - h / 2 / v.s, v.x + w / 2 / v.s, v.z + h / 2 / v.s]; this.tiles(x, box, v.s > .5); x.lineJoin = 'round'; for (const d of this.areas) { x.beginPath(); for (const L of d.rings) { for (let i = 0; i < L.length; i += 2) i ? x.lineTo(L[i], L[i + 1]) : x.moveTo(L[i], L[i + 1]); x.closePath(); } x.fillStyle = d.color; x.globalAlpha = Math.max(.1, Math.min(.34, .4 - v.s * .28)); x.fill(); x.globalAlpha = .95; x.strokeStyle = d.color; x.lineWidth = 3 / v.s; x.setLineDash([12 / v.s, 6 / v.s]); x.stroke(); x.setLineDash([]); } x.globalAlpha = 1; this.trail(x, 6 / v.s); x.restore();
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; const boxes = [], label = (t, px, py, a, font, ink, halo) => { x.font = font; const tw = x.measureText(t).width / 2 + 4, bw = Math.abs(Math.cos(a)) * tw + 9, bh = Math.abs(Math.sin(a)) * tw + 9; if (px < 0 || py < 0 || px > w || py > h || boxes.some((b) => Math.abs(b[0] - px) < b[2] + bw && Math.abs(b[1] - py) < b[3] + bh)) return false; boxes.push([px, py, bw, bh]); x.save(); x.translate(px, py); x.rotate(a); x.strokeStyle = halo; x.lineWidth = 4; x.strokeText(t, 0, 0); x.fillStyle = ink; x.fillText(t, 0, 0); x.restore(); return true; };
    for (const d of this.areas) for (const dy of [0, -26, 26, -52, 52]) if (label(d.name, X(d.label[0]), Z(d.label[1]) + dy, 0, `bold ${v.s < .2 ? 19 : 24}px ${FONT}`, '#14130f', '#fffd')) break;
    if (v.s > .55) { const done = new Map(); for (const t of this.world.atlas.values()) for (const [n, L] of t.streets) for (let i = 0; i + 3 < L.length; i += 2) { const l = Math.hypot(L[i + 2] - L[i], L[i + 3] - L[i + 1]) * v.s; if (l < 34) continue; const px = X((L[i] + L[i + 2]) / 2), py = Z((L[i + 1] + L[i + 3]) / 2), O = done.get(n) ?? []; if (O.some((o) => Math.hypot(o[0] - px, o[1] - py) < 420)) continue; let a = Math.atan2(L[i + 3] - L[i + 1], L[i + 2] - L[i]); if (Math.abs(a) > Math.PI / 2) a += Math.PI; if (label(n, px, py, a, `13px ${FONT}`, '#2b2a24', '#fff')) done.set(n, [...O, [px, py]]); } }
    this.pins.forEach((p, i) => marker(x, X(p.x), Z(p.z), 14, this.color(i), String(i + 1))); x.save(); x.translate(X(this.car.x), Z(this.car.z)); x.rotate(this.car.yaw); arrow(x, 15); x.restore();
    const m = [50, 100, 200, 500, 1000].find((q) => q * v.s > 70) ?? 1000; x.fillStyle = '#14130f'; x.fillRect(24, h - 30, m * v.s, 4); x.font = `15px ${FONT}`; x.textAlign = 'left'; x.fillText(distance(m), 24, h - 42);
  }

  update(car, now, heading, foot = false, hint = '') {
    if (this.foot !== foot) { this.foot = foot; this.$('#speed').hidden = foot; } const hi = this.$('#hint'); if (hi.textContent !== hint) hi.textContent = hint; if (this.todo.length && now > (this.idle ?? 0)) { this.idle = now + 400; const t = this.todo.pop(); if (!this.rough.has(t.name)) this.rough.set(t.name, this.paint(t, .4)); }
    this.car = car; this.$('#speed b').textContent = Math.round(Math.hypot(car.speed, car.side) * 3.6); if (now > this.next) { this.next = now + 300; this.track(now); const s = this.world.streetAt(car.x, car.z), e = this.$('#street'); if (e.textContent !== s) e.textContent = s; const D = this.areaAt(car.x, car.z), a = D?.name ?? ''; if (a !== this.area) { this.area = a; this.$('#area').textContent = a; this.$('#area').dataset.land = D?.land ?? 'DE'; if (a && playing(this)) this.note(a, 2400); } const k = this.pins.findIndex((p) => Math.hypot(p.x - car.x, p.z - car.z) < 14); if (k >= 0) { this.note(`Ziel erreicht: ${this.pins[k].name}`); this.remove(k); } }
    this.compass(car, heading);
    const x = this.ctx, Z = 1.55, cos = Math.cos(car.yaw), sin = Math.sin(car.yaw); x.save(); x.beginPath(); x.rect(0, 0, 600, 380); x.clip(); x.fillStyle = '#dfe2e2'; x.fillRect(0, 0, 600, 380); x.translate(300, 235); x.rotate(-car.yaw); x.scale(Z, Z); x.translate(-car.x, -car.z); this.tiles(x, [car.x - 250, car.z - 250, car.x + 250, car.z + 250]); this.trail(x, 7); x.restore();
    this.pins.forEach((p, i) => { const dx = (p.x - car.x) * Z, dz = (p.z - car.z) * Z; let mx = dx * cos + dz * sin, my = -dx * sin + dz * cos; const k = Math.min(1, 276 / Math.abs(mx || 1), my < 0 ? 211 / -my : 121 / (my || 1)), far = k < 1; mx *= k; my *= k; if (far) { x.fillStyle = this.color(i); x.strokeStyle = '#14130f'; x.lineWidth = 4; x.beginPath(); x.arc(300 + mx, 235 + my, 13, 0, 7); x.stroke(); x.fill(); } else marker(x, 300 + mx, 235 + my, 17, this.color(i), String(i + 1)); });
    x.save(); x.translate(300, 235); arrow(x, 17); x.restore();
  }
}
const playing = (h) => (h.first ? true : ((h.first = true), false)); // Ortsname erst beim Wechsel einblenden, nicht beim Start
