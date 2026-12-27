// GTWAR, Copyright 2026 nonamegap. Weiterentwicklung nur mit ausdruecklicher Freigabe des Erstellers nonamegap, Anfragen an erezserhan@gmail.com. Siehe LICENSE.md.
import { hills } from './berge.js';
import * as THREE from 'three';
import { World } from './world.js';
import { makeCar, KINDS } from './fleet.js';
import { Car, STEP } from './physics.js';
import { Walker } from './walker.js';
import { Figures } from './figure.js';
import { Nav } from './nav.js';
import { Traffic, TRAFFIC } from './traffic.js';
import { People, PEOPLE } from './people.js';
import { Hud } from './hud.js';
import { Sound, Music } from './sound.js';
import { landing } from './route.js';
import { Talk } from './talk.js';
import { Signals } from './signals.js';
import { makeRoom, HELLO } from './interior.js';
import { clock, makeSky, SUN, ENV } from './materials.js';
import { Env } from './env.js';
import { Fight } from './fight.js';
import { Fish, Swimmers } from './fisch.js';
import { Tracks } from './reifen.js';
import { Trams } from './tram.js';
import { landmarks } from './wahrzeichen.js';
import { footbridge } from './bogen.js';
import { Film } from './film.js';
import { Boats } from './boats.js';
import { Menu } from './menu.js';
import { Build, col } from './geo.js';

const $ = (q) => document.querySelector(q), go = $('#go');
/** Faellt die Grafik aus (Speicher knapp, Treiber neu gestartet), sagt das Spiel es und bietet einen Neustart an. */
const broken = (text) => { $('#broken')?.remove(); const box = document.createElement('div'); box.id = 'broken'; box.setAttribute('role', 'alert'); const p = document.createElement('p'), again = document.createElement('button'); p.textContent = text; again.textContent = 'Neu laden'; again.onclick = () => location.reload(); box.append(p, again); document.body.append(box); again.focus({ preventScroll: true }); };
let renderer, why = ''; $('#view').addEventListener('webglcontextcreationerror', (e) => { why += e.statusMessage; });
try { renderer = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) {
  broken(/disabled/i.test(why) ? `Dieser Browser hat seine 3D-Grafik abgeschaltet. Neu laden hilft dann nicht: Beende das ganze Programm und starte es neu, oder öffne ${location.origin} in einem anderen Browser.` : 'Dein Browser gibt gerade keine 3D-Grafik frei. Schließe andere Tabs und lade neu. Hilft das nicht, beende den ganzen Browser und starte ihn neu.'); throw e; }
$('#view').addEventListener('webglcontextlost', () => broken('Die Grafik ist ausgefallen, meist weil der Speicher knapp war. Schließe andere Tabs und lade neu.'));
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .15, 6000);
scene.fog = new THREE.Fog('#a9cbe0', 450, 3600); const sky = makeSky(); const hemi = new THREE.HemisphereLight('#e8eef4', '#d6c09a', 2.0); scene.add(sky, hemi); const sun = new THREE.DirectionalLight('#ffe3b0', 3.6);
{ const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene(); s.add(makeSky()); scene.environment = pm.fromScene(s, 0, 1, 6000).texture; scene.environmentIntensity = 0.4; pm.dispose(); }
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -85, right: 85, top: 85, bottom: -85, near: 10, far: 420 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; scene.add(sun, sun.target);
const range = hills(); scene.add(range);
let quality = 1.75; const size = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, quality)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; addEventListener('resize', size); size();

// Eingabe
const keys = new Set(), look = { yaw: 0, pitch: 0, idle: 9, drag: false }, MAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'hand', ShiftLeft: 'run', ShiftRight: 'run', KeyV: 'block' }, GUARD = 'KeyR', PARKED = { up: 0, down: 0, left: 0, right: 0, hand: 1, run: 0 }, input = { block: 0, run: 0, up: 0, down: 0, left: 0, right: 0, hand: 0 };
let trams, marks, fish, bathers, film, fight, env, boats, menu, inside = null, crew = null, busy = false, signals, talk, nav, walker, foot = false, figures, traffic, people, safe = null, world, car, model, hud, playing = false, mode = 0, good = null, sinking = false; const sound = new Sound(), music = new Music(), VIEWS = [[6.3, 2.35], [8.6, 3.1], [3.6, 1.35]];
addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey) return; if (e.code === GUARD && playing && boxing() && !hud.open && !menu.open) { keys.add(e.code); return; } if (MAP[e.code] && !hud?.open && !menu?.open) { if (playing) e.preventDefault(); keys.add(e.code); return; } if (!playing || e.repeat) return; if (e.code === 'KeyN') { tune(); return; } if (e.code === 'KeyM' || (e.code === 'Escape' && hud?.open)) { hud.toggle(); return; } if (hud.open) return; if (e.code === 'KeyO' || e.code === 'Escape') { menu.toggle(); return; } if (menu.open) return; if (/^(Digit|Numpad)[1-4]$/.test(e.code)) talk.answer(+e.code.slice(-1) - 1); if (e.code === 'KeyC') mode = (mode + 1) % VIEWS.length; if (e.code === 'KeyR') again(); if (e.code === 'KeyF') seat(); if (e.code === 'KeyE' && !honk()) speak(); if (e.code === 'KeyQ') box(); if (e.code === 'KeyT') hud.note(sound.toggle() ? 'Geräusche an' : 'Geräusche aus', 900); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
$('#view').addEventListener('pointerdown', (e) => { look.drag = true; e.target.setPointerCapture(e.pointerId); }); addEventListener('pointerup', () => { look.drag = false; }); addEventListener('pointermove', (e) => { if (!look.drag) return; look.yaw -= e.movementX * .005; look.pitch = Math.min(.9, Math.max(-.25, look.pitch + e.movementY * .004)); look.idle = 0; });
const read = () => { for (const k in input) input[k] = 0; for (const k of keys) input[MAP[k] ?? 'block'] = 1; };
/** Im Boxkampf deckt R, sonst setzt R zurueck. */
const boxing = () => foot && !inside && (fight.foes.length > 0 || fight.calm < 4);
const who = () => foot ? walker : car;
const showTune = () => { const b = $('#music'); b.setAttribute('aria-pressed', music.on); b.title = music.on ? 'Musik ausschalten (N)' : 'Musik einschalten (N)'; };
function tune() { hud.note(music.toggle() ? 'Musik an' : 'Musik aus', 900); showTune(); }
let jumping = false;
/** Springt samt Auto auf die Strasse beim Punkt. */
async function teleport(p) {
  if (jumping) return; if (inside) leave(true); jumping = true; hud.status('Wird geladen …');
  try {
    await world.stream(p.x, p.z, true); world.reveal(true); let q = landing(nav, world, p.x, p.z); if (!q) { hud.status('Dort ist keine Strasse in der Nähe.'); await world.stream(who().x, who().z, true); return; }
    if (!world.tileAt(q.x, q.z)) { await world.stream(q.x, q.z, true); world.reveal(true); q = landing(nav, world, p.x, p.z) ?? q; }
    foot = false; car.reset(q); good = q; sinking = false; traffic.clear(); people.list = []; talk.clear(); snap(); populate(); hud.toggle(false); hud.route = null;
  } catch (e) { console.error(e); hud.status('Der Sprung hat nicht geklappt.'); } finally { jumping = false; }
}
function populate(me = { x: car.x, z: car.z, cam: car.yaw }) { for (let i = 0; i < 900; i++) { if (traffic.cars.length < TRAFFIC.cars * .8) traffic.spawn(me.x, me.z, me, true); if (people.list.length < PEOPLE.count * .8) people.spawn(me, true); } }
let lastR = -1e4, coast = false, tracks; const COAST = { up: 0, down: 0, left: 0, right: 0, hand: 0, run: 0 };
/** R: wer feststeckt, kommt zurueck auf die Strasse. In Fahrt und bei jedem weiteren Druck geht es ein Stueck hoeher, der Schwung nach vorne bleibt: So laesst sich gleiten. */
function again() {
  if (inside) { rescue(); return; } const n = performance.now(), more = n - lastR < 3500, o = who(), vx = o.vx, vz = o.vz, v = Math.hypot(vx, vz), wet = foot ? walker.wade : car.wet > 0; lastR = n;
  if (!more && (v < 4 || wet)) { rescue(); return; }
  const { x, z, yaw, w } = o, low = world.at(x, z, o.y + .6).y, y = Math.max(o.y, Math.min(Math.max(o.y, low) + 1.6, low + 30)), t = o.tumble, high = o.y > low + 30, vy = o.vy;
  if (foot) { walker.vy = Math.max(0, walker.vy); walker.air = 1; } else { car.reset({ x, z, yaw, y: o.y }); car.w = w * .4; } o.x = x; o.z = z; o.y = y; o.vx = vx; o.vz = vz; o.vy = high ? Math.min(0, vy) : 0; if (foot) walker.tumble = t; hud.note(`${Math.round(y - low)} m über dem Boden`, 900);
}
function rescue() { if (inside) { walker.place(inside.entry.x, inside.entry.z, 0, 0); snap(); return; } if (foot) { const q = safe ?? { x: car.x + 2, z: car.z }; walker.place(q.x, q.z, walker.yaw, q.y); } else car.reset(good ?? world.startPose()); snap(); }
/** Ist neben dem Wagen Platz zum Aussteigen? */
function room(x, z) { let ok = true; const y = world.at(x, z, car.y + .5); if (y.water || Math.abs(y.y - car.y) > 1.1) return false; world.touch(x, z, .3, car.y + .4, car.y + 1.5, () => { ok = false; }); return ok && !traffic.cars.some((c) => traffic.hit(c, x, z, .35)); }
/** Laden in Reichweite der Figur. */
function shopNear() { let best = 1.9, S = null; const t = world.tileAt(walker.x, walker.z); if (t) for (const s of t.shops) { if (!s.door || Math.abs(s.y - walker.y) > 1.5) continue; const d = Math.hypot(s.door[0] - walker.x, s.door[2] - walker.z); if (d < best) { best = d; S = s; } } return S; }
const fade = async (fn) => { if (busy) return; busy = true; const f = $('#fade'); f.classList.add('on'); await new Promise((r) => setTimeout(r, 230)); try { fn(); } finally { setTimeout(() => { f.classList.remove('on'); busy = false; }, 60); } };
function enter(s) {
  talk.clear(); fight.stop(); inside = makeRoom(s); crew = new Figures(inside.scene, 14); walker.world = inside; walker.place(inside.entry.x, inside.entry.z, 0, 0); snap(); sound.quiet();
  const L = HELLO[s.r] ?? ['„Ja?“']; inside.lines = L; talk.clear();
}
function leave(quiet) { const s = inside.s; inside.dispose(); inside = crew = null; walker.world = world; talk.clear(); walker.place(s.door[0], s.door[2], s.yaw, s.y + .4); safe = { x: walker.x, z: walker.z, y: walker.y + .5 }; if (!quiet) { snap(); camYaw = s.yaw + 2.1; } }
const atExit = () => inside && walker.z > inside.L / 2 - 1.7 && Math.abs(walker.x) < 1.5;
/** Hinweis unten: was F gerade tut. */
function hint() { if (inside) return atExit() ? 'F: Hinausgehen' : clerk(2.6) ? 'E: Ansprechen' : ''; if (!foot) return ''; const ride = prey(); const s = shopNear(), d = Math.hypot(walker.x - car.x, walker.z - car.z); return s ? `F: Eintreten – ${s.n}` : d < 3.4 ? 'F: Einsteigen' : ride ? `F: ${ride.parked ? 'Nehmen' : 'Klauen'} – ${KINDS[ride.kind].name}` : fight.foes.length ? 'Q: Schlagen · R: Decken' : talk.partner ? 'E: Gespräch beenden · Q: Boxen' : talk.near(walkerMe())?.[1] === 'ped' ? 'E: Ansprechen · Q: Boxen' : talk.near(walkerMe()) ? 'E: Ansprechen' : ''; }
function room3(dt) { for (const p of inside.staff) { p.t += dt; const d = Math.hypot(p.x - walker.x, p.z - walker.z), want = d < 3.6 && !p.sit ? Math.atan2(walker.x - p.x, -(walker.z - p.z)) : p.home, e = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)); p.yaw += e * (1 - Math.exp(-5 * dt)); p.mode = p.clerk && d < 3.2 ? 'talk' : ''; } const c = clerk(2.2); if (c && !c.greeted) { c.greeted = true; greet(c); } crew.begin(); crew.add(walker); for (const p of inside.staff) crew.add(p); crew.end(); }
const clerk = (r) => inside?.staff.find((p) => p.clerk && Math.hypot(p.x - walker.x, p.z - walker.z) < r), walkerMe = () => ({ x: walker.x, y: walker.y, z: walker.z, foot: true, yaw: walker.yaw });
function greet(p) { const L = inside.lines; inside.said = ((inside.said ?? Math.floor(Math.random() * L.length)) + 1) % L.length; talk.say(p, 'ped', L[inside.said].replace(/^„|“$/g, '')); }
/** Q: zuschlagen. */
function box() { if (busy) return; if (inside) { hud.note('Nicht hier drin. Geht raus.', 1400); return; } if (!foot) { hud.note('Zum Boxen musst du aussteigen.', 1400); return; } fight.punch(); }
/** E: die naechste Person ansprechen, sonst nichts. */
/** E am Steuer: hupen, solange die Taste gedrueckt ist. Nur wer steht und jemanden neben sich hat, spricht stattdessen. */
function honk() { if (foot || inside || busy) return false; const slow = Math.hypot(car.vx, car.vz) < 1.5; if (slow && (talk.partner || talk.near({ x: car.x, y: car.y, z: car.z, foot: false, yaw: car.yaw, slow }))) return false; sound.honk(car.kind); const s = Math.sin(car.yaw), c = Math.cos(car.yaw); for (const p of people.list) { const dx = p.x - car.x, dz = p.z - car.z, f = dx * s - dz * c; if (f > -2 && f < 16 && Math.abs(dx * c + dz * s) < 5) p.scared = 2.5; } return true; }
addEventListener('keyup', (e) => { if (e.code === 'KeyE') sound.hush(); }); addEventListener('blur', () => sound.hush());
function speak() { if (busy) return; if (inside) { const p = clerk(3.4); if (p) greet(p); return; } if (talk.partner) { talk.close(); return; } if (!talk.address(foot ? walkerMe() : { x: car.x, y: car.y, z: car.z, foot: false, yaw: car.yaw, slow: Math.hypot(car.vx, car.vz) < 3 })) hud.note('Hier hört dir niemand zu.', 1200); }
/** Fremder Wagen in Griffweite: im Verkehr nur, wenn er langsam ist, sonst ein geparkter. */
function prey() {
  let best = 1.5, P = null; const x = walker.x, z = walker.z, gap = (c) => { const H = KINDS[c.kind].half, s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = x - c.x, dz = z - c.z; return Math.hypot(Math.max(0, Math.abs(dx * k + dz * s) - H[0]), Math.max(0, Math.abs(dx * s - dz * k) - H[1])); };
  for (const c of traffic.cars) if (c.v < 4 && Math.hypot(c.x - x, c.z - z) < 5 && Math.abs(c.y - walker.y) < 1.5) { const d = gap(c); if (d < best) { best = d; P = c; } } if (P) return P; const t = world.tileAt(x, z); if (t) for (const c of t.parks) if (!c.gone && Math.abs(c.x - x) < 5 && Math.abs(c.z - z) < 5 && Math.abs(c.y - walker.y) < 1.5) { const d = gap(c); if (d < best) { best = d; P = c; } } if (P) P.parked = true; return P;
}
const garage = new Map(), dusk = ENV.uNight;
/** Jemand hat genug: Passanten gehen auf dich los, wer am Steuer sitzt, steigt dafuer aus. */
function rage(n, kind) {
  if (kind === 'ped') { if (foot) fight.provoke(n); else hud.note('Steig aus, wenn du dich traust!', 1800); return; }
  if (!traffic.cars.includes(n)) return; const s = Math.sin(n.yaw), k = Math.cos(n.yaw), spot = [[-1.5, 0], [1.5, 0], [0, 3.1]].map(([r, b]) => [n.x + k * r - s * b, n.z + s * r + k * b]).find(([x, z]) => room(x, z)); if (!spot) return;
  const p = people.eject(spot[0], spot[1], n.y + .3, n.yaw); if (!p) return; Object.assign(p, { down: 0, lie: 0, vx: 0, vz: 0, vy: 0, name: n.name, fem: n.fem, lang: n.lang, anger: n.anger, heat: .5 }); traffic.take(n); traffic.park(n).driverless = true; sound.door(); if (foot) fight.provoke(p);
}
/** Setzt den Spieler in einen Wagen dieses Typs. */
function mount(kind, color, plate = 0) { if (model) model.car.visible = false; model = garage.get(kind); if (!model) { model = makeCar(kind, color); scene.add(model.car); garage.set(kind, model); } model.skin.color.copy(color); model.color = color; model.setPlate(plate); model.car.visible = true; for (const w of model.wheels) w.v = w.drop = 0; car.use(kind); }
function steal(c) {
  const from = c.driverless ? null : c, moving = !c.parked; traffic.park({ kind: car.kind, color: model.color, plate: model.plate, x: car.x, y: car.y, z: car.z, yaw: car.yaw, pitch: car.pitch }).driverless = true; if (c.hide) { c.hide(); c.gone = true; const t = world.tileAt(c.x, c.z); t.walls[c.wall * 7 + 4] = 1e9; } else traffic.take(c);
  mount(c.kind, c.color, c.plate); car.reset({ x: c.x, z: c.z, yaw: c.yaw, y: c.y }); good = null; foot = false; look.yaw = look.pitch = 0; sound.door(); hud.note(KINDS[c.kind].name, 2200);
  if (moving && from) { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), spot = [[-1.5, 0], [1.5, 0], [0, 3.1]].map(([r, b]) => [c.x + k * r - s * b, c.z + s * r + k * b]).find(([x, z]) => room(x, z)); if (spot) { const p = people.eject(spot[0], spot[1], car.y + .3, Math.atan2(car.x - spot[0], -(car.z - spot[1]))); if (p) { p.lang = c.lang; talk.say(p, 'ped', talk.pick(talk.tongue(p), 'fahrer.klau')); } } }
}
function seat() {
  if (busy) return; if (inside) { if (atExit()) fade(() => leave()); else hud.note('Der Ausgang ist hinten bei der Tür.', 1400); return; } if (foot && walker.down <= 0) { const s = shopNear(); if (s) { fade(() => enter(s)); return; } }
  if (foot) { if (walker.down > 0) return; if (Math.hypot(walker.x - car.x, walker.z - car.z) > 3.4 || Math.abs(walker.y - car.y) > 1.8) { const c = prey(); if (c) steal(c); else hud.note('Hier steht kein Auto.', 1400); return; } sound.door(); foot = false; look.yaw = 0; look.pitch = 0; return; }
  if (Math.hypot(car.vx, car.vz) > 3) { bail(); return; }
  const s = Math.sin(car.yaw), c = Math.cos(car.yaw), spot = [[-1.45, 0], [1.45, 0], [0, 2.6], [0, -2.6]].map(([r, b]) => [car.x + c * r - s * b, car.z + s * r + c * b]).find(([x, z]) => room(x, z)); if (!spot) { hud.note('Hier geht keine Tür auf.', 1400); return; }
  sound.door(); walker.place(spot[0], spot[1], car.yaw, car.y + .5); foot = true; safe = { x: walker.x, z: walker.z, y: walker.y + .5 }; look.yaw = 0; look.pitch = 0;
}

/** Aussteigen in voller Fahrt: Die Figur purzelt mit dem Schwung des Wagens hinaus, der Wagen rollt ohne Fahrer weiter. */
function bail() {
  const s = Math.sin(car.yaw), c = Math.cos(car.yaw), fly = car.air > .1, side = [-1, 1].find((q) => { const x = car.x + c * q * 1.6, z = car.z + s * q * 1.6; return fly || (room(x, z)); }); if (!side) { hud.note('Hier geht keine Tür auf.', 1400); return; }
  const { vx, vz, vy, y } = car; sound.door(); walker.place(car.x + c * side * 1.6, car.z + s * side * 1.6, car.yaw, y + .5); walker.y = Math.max(walker.y, y) + .35; walker.roll(vx * .94 + c * side * 2.4, vz * .94 + s * side * 2.4, Math.max(1.8, vy + 1.8)); foot = true; coast = true; safe = { x: walker.x, z: walker.z, y: walker.y + .5 }; look.yaw = look.pitch = 0; sound.bang(.15);
}

// Kamera
const eye = new THREE.Vector3(), aim = new THREE.Vector3(); let camYaw = 0;
function follow(dt, hard) {
  const o = who(), [dist, up] = foot ? [3.3, 1.75] : VIEWS[mode], fast = foot ? Math.min(1, Math.max(0, o.speed - 3) / 5) : Math.min(1, Math.abs(o.speed) / 40); if (!look.drag) look.idle += dt; if (look.idle > 1.6 && Math.abs(o.speed) > 2) { const f = Math.exp(-3 * dt); look.yaw *= f; look.pitch *= f; }
  const travel = Math.hypot(o.speed, o.side) > 4 && o.speed > 0 ? Math.max(-.6, Math.min(.6, Math.atan2(o.side, o.speed))) * .55 : 0, want = o.yaw + travel; let d = Math.atan2(Math.sin(want - camYaw), Math.cos(want - camYaw)); camYaw += hard ? d : foot ? (o.speed > .5 && !look.drag && !input.down ? d * (1 - Math.exp(-(Math.abs(d) > 2.2 ? 0 : 1.3) * dt)) : 0) : d * (1 - Math.exp(-6.5 * dt));
  const a = camYaw + look.yaw, L = dist + fast * 1.4 + (foot ? walker.swim * 1.2 : 0), px = o.x, pz = o.z, py = o.y + (foot ? walker.swim * .75 : 0) + (foot ? 1.5 : 1.15), tx = px - Math.sin(a) * L * Math.cos(look.pitch), tz = pz + Math.cos(a) * L * Math.cos(look.pitch), ty = py + (up - 1.15) + Math.sin(look.pitch) * L; const W = inside ?? world, f = Math.max(inside ? .3 : .22, W.sight(px, py + .3, pz, tx, ty, tz)); const X = px + (tx - px) * f, Z = pz + (tz - pz) * f; let Y = py + (ty - py) * f; const lid = W.roof?.(X, Z, Math.min(Y, o.y + 1.5)) ?? null; Y = lid === null ? Math.max(Y, W.at(X, Z, o.y + 3).y + .45) : Math.min(Y, lid - .25);
  const s = hard ? 1 : 1 - Math.exp(-14 * dt); eye.y += (Y - eye.y) * s; eye.x = X; eye.z = Z; const shake = o.crash * .14; camera.position.set(eye.x + (Math.random() - .5) * shake, eye.y + (Math.random() - .5) * shake, eye.z); aim.set(px + Math.sin(a) * 2, py + .1, pz - Math.cos(a) * 2); camera.lookAt(aim); const fov = 60 + fast * 14; if (Math.abs(camera.fov - fov) > .1) { camera.fov = fov; camera.updateProjectionMatrix(); }
}
const snap = () => { camYaw = who().yaw; look.yaw = look.pitch = 0; follow(0, true); };

/** Laternen, Schilder und Kleinkram kippen um, wenn man sie rammt. */
function lamps(dt) {
  const S = Math.sin(car.yaw), C = Math.cos(car.yaw), sp = Math.hypot(car.vx, car.vz);
  const tip = (l, pose) => { if (!l.v && !l.fall) { const dx = l.x - car.x, dz = l.z - car.z; if (dx * dx + dz * dz > 11 || Math.abs(l.y - car.y) > 2) return; const f = dx * S - dz * C, r = dx * C + dz * S; const T = car.spec.half, sf = l.span ? Math.abs(l.rx * S - l.rz * C) * l.span : 0, sr = l.span ? Math.abs(l.rx * C + l.rz * S) * l.span : 0; if (Math.abs(f) < T[1] + .05 + (l.wide ? .3 : 0) + sf && Math.abs(r) < T[0] + .06 + (l.wide ? .55 : 0) + sr && sp > 1) { l.axis = Math.atan2(-car.vx, car.vz); l.v = .5 + sp * .06; const k = l.soft ? Math.max(.9, 1 - .5 / sp) : Math.max(.55, 1 - 2.2 / sp); car.vx *= k; car.vz *= k; if (!l.soft) car.crash = .4; sound.bang(l.soft ? .2 : .5); } } else if (l.v) { l.v += 5 * Math.sin(l.fall + .05) * dt; l.fall += l.v * dt; if (l.fall > 1.52) { l.fall = 1.52; l.v = 0; } pose(); } };
  for (const t of world.tiles.values()) { if (!t.ready || car.x < t.x0 - 5 || car.x > t.x0 + 1005 || car.z > t.z1 + 5 || car.z < t.z1 - 1005) { if (t.ready) { t.lamps.forEach((l, i) => { if (l.v) tip(l, () => t.poseLamp(i)); }); for (const l of t.loose) if (l.v) tip(l, l.pose); } continue; } t.lamps.forEach((l, i) => tip(l, () => t.poseLamp(i))); for (const l of t.loose) { if (!l.v && (l.fall || Math.abs(l.x - car.x) > 4 || Math.abs(l.z - car.z) > 4)) continue; l.soft ??= true; tip(l, l.pose); } }
  for (const s of signals.close(car.x, car.z)) tip(s.post, s.post.pose);
}

function pose(dt) {
  const { car: g, body, wheels, stop, front } = model, RADIUS = car.spec.rad; g.position.set(car.x, car.y, car.z); g.rotation.set(0, -car.yaw, 0); body.rotation.set(car.pitch, 0, car.roll, 'XZY'); // Nase hoch = um +x, rechts hoch = um +z
  // Raeder sitzen in der Karosserie: Federweg gegen den Boden, in der Luft haengen sie aus und drehen weiter.
  wheels.forEach((w, i) => { const r = w.x, z = w.z, gap = car.h[i] - (car.y - z * car.pitch + r * car.roll), want = Math.max(-.12, Math.min(.05, gap)), free = gap < -.13; w.drop += (want - w.drop) * (1 - Math.exp(-(free ? 14 : 40) * dt)); w.hold.position.y = RADIUS + w.drop; if (i < 2) w.hold.rotation.y = -car.steer;
    if (i > 1 && input.hand) w.v = 0; else if (free) w.v += i < 2 && !foot ? ((input.up - input.down) * 38 - w.v) * Math.min(1, 1.6 * dt) * (input.up || input.down ? 1 : .15) : -w.v * .12 * dt; else w.v += (car.speed - w.v) * Math.min(1, 18 * dt); w.spin.rotation.x -= w.v / RADIUS * dt; }); stop.material.emissiveIntensity = car.braking && !foot ? 3 : .15; front.material.emissiveIntensity = .35 + dusk.value * 4;
}

let last = 0, acc = 0, check = 0; const perf = { ms: 0, worst: 0 };
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (now - last) / 1000 || 0); last = now; perf.ms += (dt * 1000 - perf.ms) * .05; perf.worst = Math.max(perf.worst, dt * 1000); if (!car) return; clock.value = now / 1000;
  if (hud?.open) return;
  if (menu?.open) { acc = 0; env.update(dt, camera, false); traffic.light(ENV.uNight.value); marks?.light(ENV.uNight.value); trams?.light(ENV.uNight.value); traffic.draw(now / 1000); if (inside) renderer.render(inside.scene, camera); else { shade(); renderer.render(scene, camera); } return; }
  if (inside) { read(); acc += dt; while (acc >= STEP) { walker.step(STEP, input, camYaw + look.yaw); acc -= STEP; } follow(dt); room3(dt); const d = inside.s; talk.t += dt; talk.me = { x: d.door[0], y: d.y, z: d.door[2] }; for (const b of talk.bubbles) if (b.who.saying > 0) b.who.saying -= dt; hud.update({ ...walker, x: d.door[0], z: d.door[2], y: d.y, speed: walker.speed, side: 0, yaw: d.yaw + Math.PI + walker.yaw }, now, d.yaw + Math.PI + camYaw + look.yaw, true, hint()); renderer.render(inside.scene, camera); talk.draw(camera); return; }
  if (film?.on) { film.update(dt); const me = film.me; signals.update(dt); traffic.update(dt, me, people.list); people.update(dt, me, [], traffic.cars); } 
  if (playing) { read(); advance(dt); } pose(dt); if (!film?.on) follow(dt); crowd(dt, now / 1000); shade(); env.update(dt, camera, playing); env.beam(car, !foot); traffic.light(ENV.uNight.value); marks?.light(ENV.uNight.value); trams?.light(ENV.uNight.value); sound.weather(env.now.rain, !foot); boats.update(dt, now / 1000, camera.position); bathers.on = boats.on && people.on; bathers.update(dt, camera.position); const me = who(); if (playing) { hud.update(me, now, camYaw + look.yaw, foot, hint()); if (foot) sound.quiet(); else sound.update(car); } world.reveal(); renderer.render(scene, camera); if (playing) talk.draw(camera);
}
/** Himmel, Berge und Schattenlicht wandern mit. */
function shade() { const me = film?.on ? film.me : who(); sky.position.copy(camera.position); range.position.set(camera.position.x, 0, camera.position.z); const q = 170 / 2048, sx = Math.round(me.x / q / 8) * q * 8, sz = Math.round(me.z / q / 8) * q * 8; sun.target.position.set(sx, me.y, sz); sun.position.copy(sun.target.position).addScaledVector(SUN, 220); }
/** Verkehr und Passanten: reagieren auf den Spieler und stossen mit ihm zusammen. */
function crowd(dt, clock) {
  const o = who(), me = { x: o.x, z: o.z, cam: camYaw + look.yaw, foot, solid: [{ x: car.x, y: car.y, z: car.z, yaw: car.yaw, v: Math.max(0, car.speed), r: 1, long: 1.2 }] }; if (foot) me.solid.push({ x: walker.x, y: walker.y, z: walker.z, yaw: walker.yaw, v: 0, r: .75, long: 0, man: true });
  signals.update(dt); trams.update(dt, me, traffic.on ? traffic.cars : [], people.on ? people.list : [], sound); me.solid.push(...trams.solid); trams.draw();
  if (playing) {
    const mine = { mine: true, x: car.x, y: car.y, z: car.z, yaw: car.yaw, vx: car.vx, vz: car.vz, half: car.spec.half }, loose = traffic.cars.filter((c) => c.loose && !c.wreck), rolling = traffic.cars.filter((c) => !c.loose).map((c) => ({ x: c.x, y: c.y, z: c.z, yaw: c.yaw, vx: Math.sin(c.yaw) * c.v, vz: -Math.cos(c.yaw) * c.v, half: c.half })), gone = loose.map((c) => ({ x: c.x, y: c.y, z: c.z, yaw: c.yaw, vx: c.vx, vz: c.vz, half: c.half }));
    traffic.update(dt, me, people.list); people.update(dt, me, [mine, ...gone, ...trams.solid].map((c) => ({ ...c, r: 1 })), traffic.cars); people.strike([mine, ...gone, ...rolling, ...trams.solid], (p, v) => { if (Math.hypot(p.x - car.x, p.z - car.z) < 4 && !foot) { sound.bang(.15); car.vx *= .94; car.vz *= .94; } });
    if (traffic.honk) sound.horn(Math.hypot(traffic.honk.x - o.x, traffic.honk.z - o.z));
    if (foot) for (const c of [mine, ...gone, ...rolling, ...trams.solid]) { if (Math.abs(c.y - walker.y) > 1.6 || Math.hypot(c.x - walker.x, c.z - walker.z) > 4) continue; const h = traffic.hit(c, walker.x, walker.z, .32); if (!h) continue; walker.x += h.nx * h.deep; walker.z += h.nz * h.deep; const v = (c.vx - walker.vx) * h.nx + (c.vz - walker.vz) * h.nz; if (v > 3.2) { walker.fall(c.vx * .7 + h.nx * 2, c.vz * .7 + h.nz * 2); sound.bang(.12); } }
  }
  if (playing) { talk.update(dt, { x: o.x, y: o.y, z: o.z, vx: o.vx, vz: o.vz, foot }, foot ? walker : car, people.on ? people.list : [], traffic.on ? traffic.cars : []); if (foot && walker.saying > 0 && !walker.mode) walker.mode = 'talk'; }
  if (playing) fight.update(dt, foot, input.block);
  figures.begin(dt, camera.position); if (foot) figures.add(walker); for (const p of people.on ? people.list : []) figures.add(p); if (bathers) for (const p of bathers.list) if (p.near) figures.add(p); figures.end(); traffic.draw(clock);
}
function advance(dt) {
  const me = who(); acc += dt; while (acc >= STEP) { car.step(foot ? (coast ? COAST : PARKED) : input); traffic.collide(car, car.bumpers, car.tune); trams.collide(car, car.bumpers, traffic.hit); if (foot) walker.step(STEP, input, camYaw + look.yaw); acc -= STEP; } if (coast && (!foot || Math.hypot(car.vx, car.vz) < 1.2)) coast = false; tracks.update(dt, car, input, !foot); lamps(dt); check += dt;
  if (check > .5) { check = 0; world.stream(me.x, me.z).catch(console.error); if (foot) { if (!walker.wet && walker.air < .05 && !walker.down && world.tileAt(walker.x, walker.z)) safe = { x: walker.x, z: walker.z, y: walker.y + .5 }; } else if ((car.cls === 1 || car.cls === 12) && !car.air && !car.wet && Math.abs(car.roll) < .3) { let ok = true; world.touch(car.x, car.z, 1.9, car.y + .3, car.y + 1.3, () => { ok = false; }); if (ok) good = { x: car.x, z: car.z, yaw: car.yaw, y: car.y }; } }
  if (car.wet > .4 && !sinking) { sinking = true; hud.note(foot ? 'Dein Auto geht baden.' : 'Abgsoffe. Der Rhein git nüt zrugg.', 2600); } if (car.wet > 2.3 || car.y < -30) { if (foot || car.y < -30) car.reset(good ?? world.startPose()); else { walker.place(car.x, car.z, car.yaw, car.y + .4); foot = true; safe = null; car.reset(good ?? world.startPose()); hud.note('Schwimm! R bringt dich zurück ans Ufer.', 3200); } } if (car.wet === 0) sinking = false; if (foot && walker.y < -30) rescue(); if (foot && walker.wade && !fish.out) hud.note(`Dein Wickelfisch: ${fish.take()}`, 2600); fish.update(dt, foot && !inside ? walker : null);
}


try {
  const index = await (await fetch('tiles/index.json')).json(); world = new World(scene, index); await world.horizon(); footbridge(scene, world.plain); marks = landmarks(scene, world.plain); await world.stream(index.start.x, index.start.z, true); world.reveal(true); figures = new Figures(scene, Math.ceil(PEOPLE.count * 1.5) + 16); nav = new Nav(await (await fetch('tiles/nav.json')).json()); trams = new Trams(scene, await (await fetch('tiles/tram.json')).json()); traffic = new Traffic(scene, world, nav); people = new People(world, nav); signals = new Signals(scene, await (await fetch('tiles/signals.json')).json()); traffic.signals = people.signals = signals; walker = new Walker(world); fight = new Fight({ world, people, walker, sound }); car = new Car(world); car.reset(world.startPose()); car.onShift = () => { if (!foot && playing) sound.gear(car); }; car.onCrash = (v) => sound.bang(Math.min(1, v / 14)); env = new Env(scene, { sun, hemi, range, world }); boats = new Boats(scene, await (await fetch('tiles/rhein.json')).json()); mount('kompakt', KINDS.kompakt.paint[0]); hud = new Hud(world, nav); hud.onTeleport = teleport; talk = new Talk(world, hud); Object.assign(fight, { talk, hud }); talk.onRage = rage; await talk.load(); hud.car = car; hud.onToggle = (on) => { $('#talk').hidden = on; $('#reply').classList.toggle('away', on); keys.clear(); acc = 0; sound.pause(on); }; menu = new Menu({ trams, env, sound, music, traffic, people, TRAFFIC, PEOPLE, renderer, sun, size: (r) => { quality = r; size(); }, onToggle: (on) => { keys.clear(); acc = 0; $('#talk').hidden = on; $('#reply').classList.toggle('away', on); sound.pause(on); showTune(); } }); env.onThunder = (far) => setTimeout(() => { if (!menu.open) sound.thunder(far); }, far * 700); snap(); for (let i = 0; i < 60; i++) car.step(input); populate(); showTune(); $('#music').onclick = () => { tune(); $('#music').blur(); };
  go.textContent = 'Losfahren'; go.disabled = false; go.focus({ preventScroll: true }); film = new Film({ world, camera, start: car, begin: (me) => { traffic.clear(); people.list = []; populate(me); } }); go.onclick = () => { film.stop(); traffic.clear(); people.list = []; populate(); snap(); playing = true; $('#intro').classList.add('off'); $('#hud').hidden = false; go.blur(); sound.start(); music.start(); hud.note('Benimm di. Mit F steigst du aus.', 3000); };
  requestAnimationFrame(frame); tracks = new Tracks(scene); fish = new Fish(scene); bathers = new Swimmers(scene, boats); walker.flow = (x, z) => boats.flow(x, z); window.gtwar = { trams, tracks, again, bail, bathers, honk, fish, film, fight, env, boats, get menu() { return menu; }, get model() { return model; }, steal, prey, mount, KINDS, enter, leave, shopNear, follow, room3, get inside() { return inside; }, signals, talk, world, car, hud, walker, traffic, people, figures, nav, seat, crowd, music, teleport, get foot() { return foot; }, input, camera, renderer, scene, perf, advance, look, rescue, get good() { return good; } };
} catch (e) { console.error(e); go.textContent = 'Laden fehlgeschlagen: ' + e.message; }
