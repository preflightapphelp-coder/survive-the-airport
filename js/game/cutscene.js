// The opening cutscene (non-interactive, first person, letterbox, no HUD), about 84 s:
//   1 cruise over the city at dusk · 2 approach to Meadowfield · 3 landing (touchdown, reverse thrust, runway lights)
//   4 taxi on the blue-lit taxiway, roll into the east apron gate · 5 the marshal is jumped by zombies (camera whips away)
//   6 zombies burst in the front door and come down the aisle · 7 run to the back, the flight attendant opens the door,
//   the slide inflates · 8 down the slide · 9 hand-off: the camera pulls out into the normal game camera.
// Everything lines up with the real map: the airliner flies the real approach to the runway and stops at its parked
// position (M.myPlane), so the game starts exactly where the slide ends.
import { trs, mul, lookAt, perspective, invert } from '../engine/math.js';
import { MB, hex } from '../engine/mesh.js';
import { cityTower, house, tree } from '../render/models.js';
import { randomAv, cleanAv, SKIN, SHIRT } from '../render/avatar.js';
import { AIR } from './airliner.js';
import { toolMesh } from './survmodels.js';

// build 3b: a beat longer, for grabbing the fire axe off the rear galley wall before the slide
export const T_HANDOFF = 82.5, T_END = 84.3;
const PI = Math.PI;

// ---------------------------------------------------------------- the flight path (world), Catmull-Rom through keys
// [t, x, y, z, yaw, pitch(+ = nose down), roll]
const PATH_A = [
  [0, 2400, 232, 171, -PI / 2, 0, 0], [12, 1560, 186, 171, -PI / 2, 0.02, -0.02], [20, 1000, 122, 171, -PI / 2, 0.03, 0.01],
  [27, 560, 56, 171, -PI / 2, 0.02, 0], [30.6, 300, 6, 171, -PI / 2, -0.05, 0], [31.6, 250, 0, 171, -PI / 2, -0.06, 0],
  [33, 185, 0, 171, -PI / 2, 0, 0], [36, 105, 0, 171, -PI / 2, 0, 0], [40, 42, 0, 171, -PI / 2, 0, 0],
  [42.6, 8, 0, 160, -PI * 0.78, 0, 0], [44.6, 0, 0, 146, -PI, 0, 0], [46.6, 0, 0, 132, -PI, 0, 0],
  [48.8, 12, 0, 122, -PI * 1.25, 0, 0], [50.6, 32, 0, 120, -PI * 1.5, 0, 0], [56.2, 106, 0, 120, -PI * 1.5, 0, 0],
];
// after the fade: already through the apron fence line, rolling slowly into the gate (wings clear of the fence and the fuel truck)
const PATH_B = [[56.2, 45, 0, -10, -PI, 0, 0], [59, 45, 0, -16.5, -PI, 0, 0], [62.6, 45, 0, -22, -PI, 0.004, 0], [90, 45, 0, -22, -PI, 0, 0]];
function catmull(keys, t, n) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  if (t >= keys[keys.length - 1][0]) return keys[keys.length - 1].slice(1);
  let i = 0; while (keys[i + 1][0] < t) i++;
  const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(keys.length - 1, i + 2)];
  const dt = k2[0] - k1[0], u = (t - k1[0]) / dt, u2 = u * u, u3 = u2 * u;
  const out = [];
  for (let c = 1; c <= n; c++) {
    const m1 = i === 0 ? 0 : (k2[c] - k0[c]) / (k2[0] - k0[0]) * dt, m2 = i + 2 >= keys.length ? 0 : (k3[c] - k1[c]) / (k3[0] - k1[0]) * dt;
    out.push((2 * u3 - 3 * u2 + 1) * k1[c] + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * k2[c] + (u3 - u2) * m2);
  }
  return out;
}
// ---------------------------------------------------------------- the head: [t, yaw (0 = to the nose, -π/2 = out the right window), pitch, eye x, y, z] in the plane's frame
const F0 = AIR.FLOOR, SZ = AIR.rows[AIR.mySeat.row] + 0.02, SEAT = [-4.25, F0 + 2.3, SZ], LEAN = [-3.7, F0 + 2.42, SZ], STAND = F0 + 3.42, AX = AIR.aisles[0];
const HEAD = [
  [0, -1.38, -0.34, ...SEAT], [9, -1.2, -0.28, ...SEAT], [12.2, -1.18, -0.24, ...SEAT], [12.9, -0.2, 0.3, ...LEAN], [15.0, -0.25, 0.24, ...LEAN],
  [16.4, -1.25, -0.2, ...SEAT], [25, -1.02, -0.17, ...SEAT], [29, -1.3, -0.12, ...SEAT], [33, -1.5, -0.1, ...SEAT], [42, -1.45, -0.08, ...SEAT],
  [47, -1.25, -0.06, ...SEAT], [55, -1.35, -0.06, ...SEAT], [59, -1.5, -0.16, ...SEAT], [62.2, -1.6, -0.17, ...SEAT],
  [63.4, -0.25, 0.02, ...LEAN], [65.6, -0.2, 0.05, ...LEAN], [66.5, -1.64, -0.16, ...SEAT],
  [69.25, -1.64, -0.16, ...SEAT], [69.7, 0.3, 0.06, -3.2, F0 + 3.0, SZ], [70.3, 0.12, 0.02, AX - 0.2, STAND - 0.05, SZ],
  [73.6, 0.08, -0.02, AX - 0.1, STAND, SZ], [74.6, 0.6, 0.0, AX, STAND, SZ + 0.2], [75.25, 2.2, 0.0, AX, STAND, SZ],
  [75.7, PI, -0.04, AX, STAND, SZ - 0.3], [78.0, PI, -0.1, AX + 0.15, STAND, -16.6],
  [78.5, PI + 0.12, -0.2, AX + 0.3, STAND - 0.1, -17.3], [78.9, PI, -0.12, AX + 0.15, STAND, -17.2],   // reach for the fire axe on the bulkhead
  [79.3, 3.9, -0.18, -2.9, STAND - 0.05, -17.4], [79.65, 1.5 * PI, -0.3, -4.2, STAND - 0.1, -17.5], [79.95, 1.5 * PI, -0.4, -5.5, STAND - 0.5, -17.5],
];
export const T_GRAB = 78.48, T_SLIDE = 79.95;
const SUBS = [
  [0.8, 5.6, 'Meadowfield Air flight 1407 · on approach · 7:04 pm', 'card'],
  [2.2, 7.4, 'CAPTAIN: Good evening, folks. We’ve started our descent into Meadowfield. Local time is just after seven.'],
  [13.1, 16.6, 'CAPTAIN: Flight attendants, prepare for landing.'],
  [37.2, 42.4, 'FLIGHT ATTENDANT: Ladies and gentlemen, welcome to Meadowfield. Please remain seated until the seatbelt sign is off.'],
  [66.9, 68.6, '[shouting outside]'], [69.6, 70.6, '[screaming]'], [71.0, 72.9, 'PASSENGER: What is that?! Get back, get BACK!'],
  [76.2, 78.2, 'FLIGHT ATTENDANT: This way! Jump!'], [78.3, 79.4, 'FLIGHT ATTENDANT: Take the axe — GO!'],
];
const smooth = (a, b, t) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const L2W = (lx, lz) => [45 - lx, -22 - lz];   // plane parked at the gate: local -> world

export class Cutscene {
  constructor(app, { canSkip, onHandoff }) {
    this.app = app; this.t = 0; this.canSkip = canSkip; this.onHandoff = onHandoff; this.cues = new Set(); this.done = false;
    this.cam = { vp: null, tx: 0, ty: 0, tz: 0 }; this.fov = 62 * PI / 180;
    this.buildCity();
    // passengers (seeded): who sits where, who stands when
    let seed = 1407; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    this.pax = [];
    AIR.rows.forEach((z, r) => AIR.seatX.forEach((x, c) => {
      const mine = r === AIR.mySeat.row && c === 0, nb = r === AIR.mySeat.row && c === 1;
      if ((r === 3 || r === 4) && (c === 1 || c === 4) && rnd() < 2) return;   // the blockers' own seats are empty
      if (mine || (!nb && rnd() > 0.58)) return;
      this.pax.push({ x, z, av: randomAv('A', rnd), stand: 64.8 + rnd() * 1.8, sway: rnd() * 6, nb, front: z > 3 });
    }));
    this.attendant = { av: { hair: 3, hairCol: 1, skin: 2, shirt: 8, pants: 3, hat: 0, hatCol: 0, vest: 0 } };
    this.marshal = { av: { hair: 0, hairCol: 0, skin: 3, shirt: 6, pants: 0, hat: 3, hatCol: 2, vest: 1 }, x: 74, z: -12 };
    this.mz = [[82, -34, 66.0], [84, 2, 66.3], [80, -44, 65.6]].map(([x, z, t0], i) => ({ sx: x, sz: z, t0, look: [1, 0, 4][i], scale: 1, y: 0, state: 'chase', ph: i, runner: true, dead: false, hitT: 0 }));
    // the swarm: 9 of them in through the front door, down both aisles, held up by a jammed drink cart and by
    // passengers shoving back (they never get close to you)
    const stops = [[AX, 4.4], [-AX, 3.9], [AX, 5.6], [-AX, 5.1], [AX, 6.8], [-AX, 6.3], [AX, 8.0], [-AX, 7.5], [2.8, 12.6]];
    this.cz = stops.map(([ax, stop], i) => ({ t0: 70.45 + i * 0.36, ax, stop, look: (i * 2 + 1) % 6, scale: 0.95 + (i % 3) * 0.04, y: AIR.FLOOR, state: 'chase', ph: i * 1.3, runner: i % 3 === 0, dead: false, hitT: 0 }));
    this.blockers = [[-AX + 0.1, 2.9, 0], [-AX - 0.2, 1.8, 1], [AX + 0.15, 2.05, 2]].map(([x, z, k]) => ({ x, z, av: randomAv('A', rnd), k }));
    const wm = new MB(); wm.cyl(0, -1.6, 0, 0.18, 1.1, '#FF7A1A', { emi: 1.6, seg: 6 }); this.wand = app.R.mesh(wm);
    // a drink cart wedged across the right aisle
    const cm = new MB(); cm.box(0, 0.15, 0, 0.95, 2.35, 1.5, '#A9AFB7'); cm.box(0, 2.5, 0, 1.0, 0.1, 1.55, '#8A8F96'); cm.box(0, 0.5, 0.76, 0.85, 0.08, 0.02, '#C23B2E');
    for (const dz of [-0.5, 0.5]) for (const dx of [-0.35, 0.35]) cm.cyl(dx, 0.08, dz, 0.18, 0.12, '#1A1B1E', { axis: 'x', seg: 8 });
    for (let k = 0; k < 4; k++) cm.cyl(-0.2 + k * 0.13, 2.6, 0.3, 0.12, 0.3, ['#C23B2E', '#2F5A3A', '#3E6FB8', '#E0B23A'][k], { seg: 6 });
    this.cart = app.R.mesh(cm);
    // first-person arms (your own shirt and skin) and the fire axe
    const av = cleanAv(app.profile && app.profile.av), am = new MB();
    am.box(0, -0.09, -0.5, 0.17, 0.17, 0.85, SHIRT[av.shirt]); am.box(0, -0.1, -0.93, 0.19, 0.19, 0.06, '#FFFFFF', { emi: 0.1 });
    am.box(0, -0.07, -1.04, 0.13, 0.12, 0.18, SKIN[av.skin]); am.box(0.05, -0.02, -1.0, 0.04, 0.07, 0.14, SKIN[av.skin]);
    this.arm = app.R.mesh(am); this.axe = app.R.mesh(toolMesh('axe'));
    // DOM: letterbox, subtitles, fade, skip tip
    this.el = document.getElementById('cine'); this.subEl = document.getElementById('subs'); this.cardEl = document.getElementById('cineCard'); this.fadeEl = document.getElementById('fade');
    this.el.classList.remove('hidden', 'out'); this.el.classList.add('in');
    document.getElementById('skipTip').classList.toggle('hidden', !canSkip);
    this.fadeEl.style.opacity = 1;
    const st = app.map.myPlane.state; st.front = 0; st.rear = 0; st.slide = 0;
    app.sound.unlock(); app.sound.cineStart();
  }
  buildCity() {
    const A = this.app;
    if (A._city) { this.city = A._city; this.cityLights = A._cityLights; return; }
    const m = new MB(); let seed = 77; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    m.flat([[-4000, -4000], [4000, -4000], [4000, 4000], [-4000, 4000]], -0.7, '#3F5A2C');
    m.flat([[860, -1300], [2900, -1300], [2900, 760], [860, 760]], 0.0, '#4A4E52');
    const lights = [];
    for (let gx = 900; gx < 2860; gx += 64) m.strip(gx, -1280, gx, 740, 7, 0.45, '#2C2F33');
    for (let gz = -1260; gz < 740; gz += 64) m.strip(880, gz, 2880, gz, 7, 0.5, '#2C2F33');
    m.strip(860, 300, 2900, 300, 16, 0.9, '#26282C');   // the highway toward the airport
    for (let x = 870; x < 2880; x += 26) for (const z of [292, 308]) lights.push(x, 6, z);
    for (let gx = 900; gx < 2860; gx += 64) for (let z = -1260; z < 740; z += 32) lights.push(gx + 4, 5, z);
    for (let gz = -1260; gz < 740; gz += 64) for (let x = 880; x < 2880; x += 32) lights.push(x, 5, gz + 4);
    for (let gx = 900; gx < 2830; gx += 64) for (let gz = -1260; gz < 710; gz += 64) {
      const cx = gx + 32, cz = gz + 32, d = Math.hypot(cx - 1800, (cz + 300) * 1.2), down = d < 420, mid = d < 800;
      if (Math.abs(cz - 300) < 30) continue;
      if (rnd() < 0.08) { for (let k = 0; k < 4; k++) tree(m, cx - 18 + rnd() * 36, cz - 18 + rnd() * 36, 2.4 + rnd() * 1.5, rnd() < 0.5 ? 2 : 0, k % 3); continue; }   // a park
      if (down) { const n = 1 + Math.floor(rnd() * 3); for (let k = 0; k < n; k++) cityTower(m, cx - 14 + rnd() * 28, cz - 14 + rnd() * 28, 12 + rnd() * 12, 12 + rnd() * 12, 30 + rnd() * (130 - d * 0.2), rnd); }
      else if (mid) { for (let k = 0; k < 3; k++) cityTower(m, cx - 16 + k * 16, cz - 10 + rnd() * 20, 10 + rnd() * 5, 10 + rnd() * 6, 10 + rnd() * 26, rnd); }
      else for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) house(m, cx - 13 + a * 26, cz - 13 + b * 26, Math.floor(rnd() * 4) * PI / 2, rnd);
    }
    // the countryside between the city and the airport: farm fields, a few farmhouses
    for (let i = 0; i < 40; i++) { const x = 420 + rnd() * 420, z = -900 + rnd() * 1800; m.flat([[x, z], [x + 60, z], [x + 60, z + 40], [x, z + 40]], -0.35, ['#5E7A34', '#7A6A3A', '#4F6E2E'][i % 3]); }
    for (let i = 0; i < 60; i++) tree(m, 380 + rnd() * 480, -900 + rnd() * 1800, 2 + rnd() * 1.5, rnd() < 0.4 ? 2 : 0, i % 3);
    this.city = A._city = { mesh: A.R.mesh(m), m: trs() };
    this.cityLights = A._cityLights = new Float32Array(lights);
  }
  skip() { if (this.canSkip && !this.done) { this.t = T_HANDOFF; this.skipped = true; } }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const S = this.app.sound, t = (this.t += dt);
    const cue = (k, at, fn) => { if (t >= at && !this.cues.has(k)) { this.cues.add(k); if (!this.skipped) fn(); } };
    // fades
    let fade = 1 - smooth(0, 1.6, t);
    fade = Math.max(fade, smooth(55.3, 56.1, t) * (1 - smooth(56.3, 57.1, t)));
    this.fadeEl.style.opacity = fade.toFixed(3);
    // subtitles
    const sub = SUBS.find(s => t >= s[0] && t < s[1] && !s[3]), card = SUBS.find(s => t >= s[0] && t < s[1] && s[3] === 'card');
    const st = sub ? sub[2] : '', ct = card ? card[2] : '';
    if (st !== this.lastSub) { this.subEl.textContent = st; this.subEl.classList.toggle('on', !!st); this.lastSub = st; }
    if (ct !== this.lastCard) { this.cardEl.textContent = ct; this.cardEl.classList.toggle('on', !!ct); this.lastCard = ct; }
    // sound bed: hum, engines (thrust), rolling rumble
    const ground = t > 31.6, rev = smooth(31.9, 32.6, t) * (1 - smooth(36, 38, t)), spool = 1 - smooth(62.6, 66.5, t);
    const eng = t < 12 ? 0.55 : t < 27 ? 0.45 : t < 31.6 ? 0.34 : t < 62.6 ? lerp(0.32, 1.0, rev) : 0.3 * spool;
    const pitch = t < 12 ? 0.55 : t < 31.6 ? 0.4 : lerp(0.28, 0.95, rev) * (t > 62.6 ? spool : 1) + 0.04;
    const rumble = !ground ? 0 : t < 40 ? lerp(1, 0.55, smooth(31.6, 40, t)) : t < 62.6 ? 0.32 : 0.32 * (1 - smooth(62.4, 63, t));
    S.setCine({ hum: t < T_SLIDE ? 1 : 0.2, eng: t < T_SLIDE ? eng : eng * 0.4, pitch, rumble });
    cue('pa1', 2.2, () => S.pa(4.6)); cue('ding1', 12.6, () => S.ding()); cue('pa2', 13.1, () => S.pa(3));
    cue('td', 31.6, () => S.touchdown()); cue('b1', 33.2, () => S.thud(0.25)); cue('pa3', 37.2, () => S.pa(4.8));
    cue('b2', 45.2, () => S.thud(0.2)); cue('b3', 49.9, () => S.thud(0.18)); cue('ding2', 64.6, () => S.ding(true));
    cue('g1', 66.6, () => S.scream(true)); cue('g2', 67.8, () => S.groan2d()); cue('s1', 68.9, () => S.scream(true)); cue('s1b', 69.1, () => S.scream(true));
    cue('stg', 69.6, () => S.sting()); cue('bang', 70.4, () => S.bang());
    for (const [k, at] of [['s2', 70.7], ['s3', 71.1], ['s4', 71.7], ['s5', 72.5], ['s6', 73.3], ['s7', 74.6], ['s8', 76.0]]) cue(k, at, () => S.scream());
    for (const [k, at] of [['z1', 71.3], ['z2', 72.2], ['z3', 73.6], ['z4', 75.1], ['z5', 76.7], ['z6', 77.9]]) cue(k, at, () => S.groan2d());
    cue('run', 75.7, () => S.steps(8, 0.29)); cue('pop', 76.8, () => S.doorPop()); cue('whoosh', 77.2, () => S.slideWhoosh());
    cue('grab', T_GRAB, () => { S.thud(0.12); S.reload && S.reload('shotgun'); });
    cue('ride', T_SLIDE + 0.05, () => S.slideRide()); cue('land', 82.0, () => S.thud(0.4));
    // the doors and the slide
    const ps = this.app.map.myPlane.state;
    ps.front = smooth(70.3, 70.6, t); ps.rear = smooth(76.6, 77.5, t); ps.slide = smooth(77.2, 78.5, t);
    if (t >= T_HANDOFF && !this.handed) { this.handed = true; S.cineStop(this.skipped ? 0.2 : 1.2); ps.front = 1; ps.rear = 1; ps.slide = 1; this.fadeEl.style.opacity = 0; this.onHandoff(this.lastView); }
    if (t >= T_END) this.finish();
  }
  finish() {
    if (this.done) return; this.done = true;
    this.el.classList.remove('in'); this.el.classList.add('out');
    this.subEl.textContent = ''; this.cardEl.textContent = '';
    setTimeout(() => { if (this.done) this.el.classList.add('hidden'); }, 900);
  }
  // plane pose + matrix at time t
  pose(t) {
    const p = t < 56.2 ? catmull(PATH_A, t, 6) : catmull(PATH_B, t, 6);
    p[1] = Math.max(0, p[1]);
    // touchdown bump + rolling jitter
    const td = t > 31.6 ? Math.exp(-(t - 31.6) * 6) * Math.sin((t - 31.6) * 40) * 0.12 : 0;
    const roll = t > 31.6 && t < 62.6 ? Math.sin(t * 23) * 0.002 + Math.sin(t * 7.3) * 0.002 : 0;
    return { x: p[0], y: p[1] + td, z: p[2], yaw: p[3], pitch: p[4], roll: p[5] + roll, m: trs(p[0], p[1] + td, p[2], p[3], p[4], p[5] + roll) };
  }
  // first-person view at time t: eye/target in the world
  view(t) {
    const P = this.pose(Math.min(t, 79)), M = P.m;
    let h, p, ex, ey, ez;
    if (t < T_SLIDE) { [h, p, ex, ey, ez] = catmull(HEAD, t, 5); }
    else if (t < 82.0) {   // down the slide, sitting, faster and faster
      const u = Math.pow((t - T_SLIDE) / (82.0 - T_SLIDE), 1.5), x0 = -(AIR.R - 0.1), x1 = AIR.slideEnd[0];
      ex = lerp(-5.5, x1 + 0.3, u); const surf = AIR.FLOOR * Math.max(0, (ex - x1) / (x0 - x1)); ey = surf + 2.0 + Math.sin(u * 30) * 0.03; ez = -17.5;
      h = 1.5 * PI; p = lerp(-0.4, -0.18, u);
    } else {   // stand up at the bottom
      const k = smooth(82.0, 82.5, t); ex = lerp(AIR.slideEnd[0] + 0.3, AIR.slideEnd[0] - 0.3, k); ey = lerp(2.0, 3.35, k); ez = -17.5; h = 1.5 * PI; p = lerp(-0.18, -0.02, k);
    }
    // life: head sway, touchdown jolt, running bob, flinches
    h += Math.sin(t * 0.43) * 0.02 + Math.sin(t * 1.3) * 0.006; p += Math.sin(t * 0.31) * 0.012;
    if (t > 31.6 && t < 33) { p += Math.exp(-(t - 31.6) * 5) * Math.sin((t - 31.6) * 30) * 0.05; }
    if (t > 75.7 && t < 78.0) { ey += Math.abs(Math.sin((t - 75.7) * 10.8)) * 0.18 - 0.09; h += Math.sin((t - 75.7) * 5.4) * 0.04; }
    if (t > 70.35 && t < 70.9) p += Math.sin((t - 70.35) * 30) * 0.03 * (1 - (t - 70.35) / 0.55);
    const dl = [Math.sin(h) * Math.cos(p), Math.sin(p), Math.cos(h) * Math.cos(p)];
    const tr = (v, w) => [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12] * w, M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13] * w, M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14] * w];
    const eye = tr([ex, ey, ez], 1), dir = tr(dl, 0), up = tr([0, 1, 0], 0);
    return { eye, target: [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]], up, fov: this.fov, inside: t < T_SLIDE + 0.05, plane: P };
  }
  // ---------------------------------------------------------------- draw
  draw(dt) {
    const A = this.app, t = this.t, V = this.view(t); this.lastView = V;
    const cam = this.cam, w = innerWidth, hgt = innerHeight, P = V.plane;
    // depth precision: the near plane as far out as the cabin allows (closer only while your hands are in view), the
    // far plane only as far as the fog lets you see. Distant runway markings and roads no longer shimmer.
    const g0 = smooth(30, 58, t), fogFar = lerp(3400, 380, g0), hands = t > 77.9 && t < T_HANDOFF;
    const near = hands ? 0.1 : 0.42, far = Math.min(5200, fogFar * 1.08 + 60);
    const view = lookAt(V.eye, V.target, V.up);
    cam.vp = mul(perspective(V.fov, w / hgt, near, far), view);
    cam.tx = V.eye[0]; cam.ty = Math.max(0, V.eye[1] - 4); cam.tz = V.eye[2];
    const items = [];
    if (V.eye[0] > 380 || t < 40) items.push({ mesh: this.city.mesh, m: this.city.m, shadow: false });
    this.people(items, P.m, t);
    // particles: city lights coming on, approach "rabbit", runway edge lights, blue taxi lights
    const parts = [], on = 0.2 + 0.8 * smooth(1, 14, t);
    if (t < 40) parts.push({ data: this.cityLights, color: [1, 0.8, 0.48, on], size: 3, mode: 'glow' });
    if (t > 8 && t < 34) {
      const r = []; const k = (t * 2) % 1; for (let x = 450; x >= 306; x -= 12) if (Math.abs((450 - x) / 144 - k) < 0.08) r.push(x, 1.7, 171);
      parts.push({ data: new Float32Array(r), color: [1, 1, 1, 1], size: 18, mode: 'glow' });
      parts.push({ data: new Float32Array(A.map.lights.flat()), color: [1, 0.92, 0.7, 0.9], size: 7, mode: 'glow' });
    }
    if (t > 28 && t < 45) parts.push({ data: new Float32Array(A.map.lights.flat()), color: [1, 0.92, 0.7, 0.9], size: 10, mode: 'glow' });
    if (t > 40 && t < 58) parts.push({ data: new Float32Array(A.map.blueLights.flat()), color: [0.3, 0.55, 1, 1], size: 10, mode: 'glow' });
    // light: a brighter sunset in the air, settling to the game's dusk on the ground
    const g = smooth(30, 58, t), alt = Math.max(0, P.y);
    const mixc = (a, b) => { a = hex(a); b = hex(b); return [lerp(a[0], b[0], g), lerp(a[1], b[1], g), lerp(a[2], b[2], g)]; };
    const light = {
      skyTop: mixc('#2B2456', '#16152E'), skyBot: mixc('#E8804E', '#8E4A3A'), fogCol: mixc('#7A5466', '#2E2430'),
      fogNear: lerp(520 + alt * 2, 140, g), fogFar, sunCol: [lerp(1, 0.9, g), lerp(0.66, 0.62, g), lerp(0.42, 0.42, g)],
      night: lerp(0.36, 0.5, smooth(0, 20, t)), lights: 0.45, dusk: lerp(0.32, 0.12, g), lampK: [0, 0],
    };
    // slats and flaps out for the approach, spoilers up at touchdown, all stowed again for the taxi
    const flaps = smooth(13.5, 20, t) * 0.55 + smooth(24, 29, t) * 0.45 - smooth(44, 50, t), slats = smooth(13.5, 19, t) - smooth(44, 49, t);
    const spoil = smooth(31.7, 32.3, t) * (1 - smooth(40, 42.5, t)), strobe = t < 62.6 && (t * 1.25 % 1 < 0.06 || (t * 1.25 + 0.88) % 1 < 0.06);
    this.handsItems(items, t, view, P.m);
    A.view.draw(A.menuWorld, cam, null, dt, { menu: true, shadows: A.settings.shadows, plane: { m: P.m, inside: V.inside, cabin: t < T_HANDOFF, flaps: Math.max(0, flaps), slats: Math.max(0, slats), spoil, strobe }, extra: items, parts, light });
  }
  // the fire axe on its wall mount, then in your hands: a first-person arm reaches out, grabs it and pulls it in
  handsItems(items, t, view, PM) {
    const [mx, my, mz] = AIR.axeMount, mountY = AIR.FLOOR + 2.2 + my;
    const wallAxe = mul(PM, trs(mx, mountY + 0.2, -19.62, PI / 2, -PI / 2));   // handle up, blade sideways
    if (t < T_GRAB) { items.push({ mesh: this.axe, m: wallAxe, shadow: false }); if (t < 77.9) return; }
    if (t >= T_HANDOFF) return;
    const Cw = invert(view), C = (x, y, z) => [Cw[0] * x + Cw[4] * y + Cw[8] * z + Cw[12], Cw[1] * x + Cw[5] * y + Cw[9] * z + Cw[13], Cw[2] * x + Cw[6] * y + Cw[10] * z + Cw[14]];
    const grabW = (() => { const m = mul(PM, trs(mx, mountY + 1.0, -19.5)); return [m[12], m[13], m[14]]; })();
    // the right arm: shoulder just below/right of the eye, the hand going rest -> axe handle -> hold
    const shoulder = C(0.42, -0.5, 0.15), rest = C(0.32, -0.62, -0.85), hold = C(0.3, -0.46, -0.85);
    const reach = smooth(77.95, T_GRAB, t), back = smooth(T_GRAB + 0.05, T_GRAB + 0.5, t);
    let hand = rest.map((v, i) => lerp(v, grabW[i], reach)); hand = hand.map((v, i) => lerp(v, hold[i], back));
    const arm = aimAt(shoulder, hand, [Cw[4], Cw[5], Cw[6]], 1.12);
    items.push({ mesh: this.arm, m: arm, shadow: false });
    if (t >= T_GRAB) {   // the axe rides in your fist: handle along the forearm's up axis, head forward and up
      // handle direction: straight up on the wall, then up-forward and a little across, head in view
      const camDir = (x, y, z) => { const l = Math.hypot(x, y, z); return [(Cw[0] * x + Cw[4] * y + Cw[8] * z) / l, (Cw[1] * x + Cw[5] * y + Cw[9] * z) / l, (Cw[2] * x + Cw[6] * y + Cw[10] * z) / l]; };
      const wallUp = [0, 1, 0], hd = camDir(-0.45, 0.55, -0.75), d = wallUp.map((v, i) => lerp(v, hd[i], back));
      const M = aimAt(hand, hand.map((v, i) => v - d[i]), [Cw[8], Cw[9], Cw[10]], 1);
      items.push({ mesh: this.axe, m: mul(M, trs(0, 0, 0.62, 0, 0, 0, 0.62, 0.62, 0.62)), shadow: false });
      // the left hand comes up to steady it while you run for the door
      const lh = smooth(T_GRAB + 0.2, T_GRAB + 0.6, t) * (1 - smooth(T_SLIDE - 0.1, T_SLIDE + 0.3, t));
      if (lh > 0.01) { const ls = C(-0.42, -0.5, 0.15), lt = C(-0.05 + 0.2 * (1 - lh), -0.62 + 0.12 * lh, -0.9); items.push({ mesh: this.arm, m: aimAt(ls, lt, [Cw[4], Cw[5], Cw[6]], 1.1), shadow: false }); }
    }
  }
  // passengers, the flight attendant, the marshal and the zombies
  people(items, PM, t) {
    const V = this.app.view, rig = (av) => V.playerRig(av);
    const person = (R, base, pose) => {
      items.push({ mesh: R.body, m: base, shadow: true });
      items.push({ mesh: R.leg, m: mul(base, trs(0.33, 1.3, 0, 0, pose.lL || 0)), shadow: true }); items.push({ mesh: R.leg, m: mul(base, trs(-0.33, 1.3, 0, 0, pose.lR || 0)), shadow: true });
      const aL = mul(base, trs(0.8, 2.45, 0, pose.yL || 0, pose.aL || 0, pose.zL || 0)), aR = mul(base, trs(-0.8, 2.45, 0, pose.yR || 0, pose.aR || 0, pose.zR || 0));
      items.push({ mesh: R.arm, m: aL, shadow: true }); items.push({ mesh: R.arm, m: aR, shadow: true });
      return { aL, aR };
    };
    const F = AIR.FLOOR;
    for (const q of this.pax) {
      const close = q.x < 0 && Math.abs(q.z - SEAT[2]) < 5.5;
      const R = rig(q.av), panic = t > 70.6 && !close, stand = t > q.stand && !q.nb && !close;
      if ((q.nb || close) && t > 70.6) {   // the neighbour ducks down in his seat, hands over his head
        person(R, mul(PM, trs(q.x, F - 0.5, q.z + 0.3, 0, 0.5)), { lL: -1.4, lR: -1.4, aL: -2.6, aR: -2.6, zL: 0.3, zR: -0.3 });
        continue;
      }
      if (!stand && !panic) { person(R, mul(PM, trs(q.x, F - 0.02, q.z + 0.05, Math.sin(t * 0.3 + q.sway) * 0.05)), { lL: -1.45, lR: -1.45, aL: -0.5, aR: -0.5 }); continue; }
      const k = smooth(q.stand, q.stand + 0.8, t), yaw = panic ? (q.front ? PI * 0.85 : 0.15) + Math.sin(t * 7 + q.sway) * 0.15 : Math.sin(q.sway) * 0.4;
      const base = mul(PM, trs(q.x, F - 0.02 + k * 0.02, q.z + 0.05 + 0.55 * k, yaw));
      if (panic) person(R, base, { aL: -2.7 + Math.sin(t * 9 + q.sway) * 0.3, aR: -2.5 + Math.cos(t * 8 + q.sway) * 0.3, lL: Math.sin(t * 6 + q.sway) * 0.2, lR: -Math.sin(t * 6 + q.sway) * 0.2 });
      else person(R, base, { lL: -1.45 * (1 - k), lR: -1.45 * (1 - k), aL: -0.4 + (q.sway > 3 ? -1.2 * k : 0), aR: -0.3 });   // some reach for the bins
    }
    // the flight attendant at the rear door
    {
      const R = rig(this.attendant.av), turn = smooth(76.3, 76.7, t) * (1 - smooth(77.4, 77.8, t));
      const yaw = turn > 0 ? lerp(0, -PI / 2, turn) : 0, wave = t > 75.8 ? Math.sin(t * 10) * 0.5 : 0;
      const k = smooth(77.3, 77.9, t), x = lerp(-3.3, 1.5, k), z = lerp(-18.9, -18.4, k);
      person(R, mul(PM, trs(x, F, z, yaw)), t > 75.8 ? { aL: -2.4 + wave, aR: turn > 0.5 ? -1.5 : -0.3 } : { aL: -0.2, aR: -0.2 });
    }
    // after the gate: the marshal with his wands, and the zombies that jump him (no gore: the camera looks away)
    if (t > 55) {
      const R = rig(this.marshal.av), Mx = this.marshal.x, Mz = this.marshal.z;
      let yaw = -1.75, fall = 0, aL = -2.9, aR = -2.9;
      if (t < 62.4) { const s = Math.sin(t * 5); aL = -2.4 + s * 0.6; aR = -2.4 + s * 0.6; }   // "come forward"
      else if (t < 63.6) { aL = -2.6; aR = -2.6; }                                              // stop
      else if (t < 66.2) { aL = -0.3; aR = -0.3; }
      else { yaw = lerp(-1.75, 1.2, smooth(66.2, 66.8, t)); aL = -1.2; aR = -1.6; fall = smooth(68.9, 69.5, t); }
      const base = mul(trs(Mx, 0, Mz, yaw), trs(0, 0, 0, 0, -fall * 1.4));
      const arms = person(R, base, { aL, aR, yL: t < 63.6 ? -0.35 : 0, yR: t < 63.6 ? 0.35 : 0 });
      for (const a of [arms.aL, arms.aR]) items.push({ mesh: this.wand, m: mul(a, trs(0, 0, 0.1, 0, 0, 0)), shadow: false });
      for (const z of this.mz) {
        if (t < z.t0) continue;
        const u = Math.min(1, (t - z.t0) / (68.9 - z.t0)), tx = Mx + (z.sx - Mx) * 0.12, tz = Mz + (z.sz - Mz) * 0.12;
        const x = lerp(z.sx, tx, u), zz = lerp(z.sz, tz, u);
        z.ph = (t - z.t0) * 7; z.state = u >= 1 ? 'attack' : 'chase'; z.atkT = u >= 1 ? ((t - 68.9) * 1.6) % 1.05 : 0;
        V.drawZombie(items, z, { x, z: zz, yaw: Math.atan2(Mx - z.sx, Mz - z.sz) }, t, true);
      }
    }
    // the swarm: in through the front door and down both aisles, until the jammed drink cart and the passengers
    // shoving back stop them (they claw and push there, well away from you)
    if (t > 69.5) items.push({ mesh: this.cart, m: mul(PM, trs(-AX + 0.05, F, 3.1, 0.25 + Math.sin(Math.max(0, t - 71) * 9) * 0.03 * (t > 71 ? 1 : 0))), shadow: true });
    if (t > 70.6) for (const b of this.blockers) {
      const shove = Math.sin(t * 6 + b.k * 2) * 0.12;
      person(rig(b.av), mul(PM, trs(b.x, F, b.z - shove * 0.5, PI + Math.sin(t * 3 + b.k) * 0.12)), { aL: -1.6 + shove, aR: -1.5 - shove, lL: 0.25, lR: -0.3 });
    }
    if (t > 70.3) for (const z of this.cz) {
      if (t < z.t0) continue;
      const tt = t - z.t0, spd = z.runner ? 5.4 : 4.3;
      let lx, lz, yawL;
      if (tt < 0.6) { const k = tt / 0.6; lx = lerp(4.8, 3.0, k); lz = lerp(15.4, 14.0, k); yawL = -2.2; }
      else if (tt < 1.1) { const k = (tt - 0.6) / 0.5; lx = lerp(3.0, z.ax, k); lz = lerp(14.0, 13.2, k); yawL = PI - 0.4 * Math.sign(z.ax - 3); }
      else { lx = z.ax + Math.sin(tt * 2 + z.ph) * 0.12; lz = Math.max(z.stop, 13.2 - (tt - 1.1) * spd); yawL = PI + Math.sin(tt * 3 + z.ph) * 0.15; }
      const stopped = tt >= 1.1 && lz <= z.stop + 0.01;
      z.state = stopped ? 'attack' : 'chase'; z.atkT = stopped ? (tt * 1.25 + z.ph) % 1.05 : 0; z.ph = tt * (z.runner ? 9 : 6);
      const [wx, wz] = L2W(lx, lz);
      V.drawZombie(items, z, { x: wx, z: wz, yaw: PI + yawL }, t, true);
    }
  }
}
// a matrix at `from` whose local -z points at `to` (scaled so the 1.12-long arm mesh reaches it)
function aimAt(from, to, upHint, len) {
  let fx = to[0] - from[0], fy = to[1] - from[1], fz = to[2] - from[2]; const L = Math.hypot(fx, fy, fz) || 1; fx /= L; fy /= L; fz /= L;
  const zx = -fx, zy = -fy, zz = -fz;
  let xx = upHint[1] * zz - upHint[2] * zy, xy = upHint[2] * zx - upHint[0] * zz, xz = upHint[0] * zy - upHint[1] * zx; const xl = Math.hypot(xx, xy, xz) || 1; xx /= xl; xy /= xl; xz /= xl;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx, s = L / len;
  return [xx, xy, xz, 0, yx, yy, yz, 0, zx * s, zy * s, zz * s, 0, from[0], from[1], from[2], 1];
}
