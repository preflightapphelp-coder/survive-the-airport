// Survive the Airport: one survival game in progress (solo). Controls for looting, fighting with whatever you carry,
// building, crafting, talking to survivors and sleeping; turns survival events into effects, sounds and HUD toasts;
// autosaves to localStorage. Shares the shooting, effects and camera code with the round-based Session.
import { Session } from './session.js';
import { SurvivalWorld, skillStats, DAY_LEN, NIGHT_LEN, CYCLE } from './survival.js';
import { newPlayer, rayZombie, PLAYER_R, MUZZLE_Y, ZOMBIE_R, turnTo } from './world.js';
import { WEAPONS } from './defs.js';
import { ITEMS, MELEE, PIECES, PIECE_ORDER, RECIPES, CONTAINER_NAMES, SKILLS, NPCS } from './items.js';
import { zoneAt } from './map.js';

export const SAVE_KEY = 'sta:save';
const WALK = 9.5, SPRINT = 1.55, GRAV = 34, REACH = 3.4;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function hasSave() { try { const d = JSON.parse(localStorage.getItem(SAVE_KEY)); return d && d.v === 3 ? d : null; } catch (e) { return null; } }
export function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } }

export class SurvSession extends Session {
  constructor(app, o) {
    super(app, { mode: 'solo', name: o.name, av: o.av, id: o.id, survival: true });
    const W = this.world, P = this.me;
    this.survival = true; this.ui = null; this.build = null; this.searchT = 0; this.searchOn = null; this.craftJob = null;
    this.saveT = 20; this.hotbarT = 3; this.tipT = 0; this.tips = []; this.lastZone = null; this.missionPin = null; this.sleepFade = 0;
    W.setupPlayer(P);
    if (o.load) {
      W.load(o.load, P);
      if (P.dead) { P.dead = false; if (!W.respawn(P)) { P.x = W.M.myPlane.x - 20; P.z = W.M.myPlane.z + 12; P.hp = 60; } }
      this.cam.follow(P.x, 0, P.z, 1, true);
      this.hud.toast(`Day ${W.day} — welcome back`, 'good');
    } else {
      const s = o.intro || { x: W.M.myPlane.x - 20, z: W.M.myPlane.z + 12, yaw: Math.PI / 2, lock: 0.2 };
      P.x = s.x; P.z = s.z; P.yaw = s.yaw; this.lockT = s.lock || 0;
      this.cam.follow(P.x, 0, P.z, 1, true);
      const ps = W.M.myPlane.state; ps.front = 1; ps.rear = 1; ps.slide = 1;
      // the swarm from the plane, already after you
      const pts = [[36, -42, 0], [54, -47, 3], [33, -29, 2], [57, -33, 5], [40, -54, 4], [77, -15, 1]];
      for (const [x, z, look] of pts) { const zz = W.makeZombie(x, z, { state: 'chase', look, type: 'walker' }); zz.yaw = Math.atan2(P.x - x, P.z - z); }
      this.tips = [
        [2.5, 'Run! Get away from the plane — <b>Shift</b> sprints'],
        [9, 'Fight with <b>left click</b>. You have fists for now: find a weapon'],
        [17, 'Hold <b>E</b> at bags, lockers and shelves (they sparkle) to loot them'],
        [27, '<b>Tab</b> opens your suitcase · <b>1–6</b> pick what you hold'],
        [38, 'Watch your hunger and thirst on your boarding pass: <b>B</b>'],
        [50, 'Night comes after 20 minutes. Build a base with <b>X</b>, craft with <b>C</b>'],
        [64, 'A bed sets where you wake up if you die. Survivors hide around the airport — <b>E</b> to talk'],
      ];
      this.save();
    }
    this.aimPt = [P.x + Math.sin(P.yaw) * 10, MUZZLE_Y, P.z + Math.cos(P.yaw) * 10];
    P.stamina = 1; this.view.fx.p.length = 0;
  }
  makeWorld() { return new SurvivalWorld(this.M, this.nav); }
  resetMap() { const ps = this.M.myPlane && this.M.myPlane.state; if (ps) { ps.front = 1; ps.rear = 1; ps.slide = 1; } }
  // ------------------------------------------------------------------ saving
  save() {
    if (this.dead) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.world.serialize(this.me))); this.savedAt = performance.now(); } catch (e) { }
  }
  close() { this.ended = true; if (!this.me.dead && !this.over) this.save(); }

  // ------------------------------------------------------------------ helpers
  held() { const P = this.me, u = P.hotbar[P.sel]; return u ? P.inv.find(i => i.uid === u) || null : null; }
  heldKind() { const it = this.held(); if (!it) return { kind: 'fists', melee: MELEE.fists }; const D = ITEMS[it.id]; return { it, D, kind: D.gun ? 'gun' : D.throw ? 'throw' : D.melee ? 'melee' : D.kind === 'light' ? 'light' : D.use ? 'use' : 'other', melee: D.melee ? MELEE[D.melee] : MELEE.fists }; }
  // what the view shows in your hands
  syncHold() {
    const P = this.me, h = this.heldKind();
    if (h.kind === 'gun') { P.hold = null; P.wkey = h.D.gun; }
    else if (h.kind === 'fists' || h.kind === 'use' || h.kind === 'other') P.hold = 'fists';
    else P.hold = h.it.id === 'battery' ? 'fists' : h.it.id;
  }
  tip(html) { this.hud.stip(html); }

  // ------------------------------------------------------------------ per frame
  update(dt) {
    const W = this.world, P = this.me;
    this.clock = (this.clock || 0) + dt;
    if (!this.paused) {
      if (!P.dead) this.control(dt); else { P.vx = P.vz = 0; this.aimPt = this.aimPt || [P.x, 0, P.z]; }
      W.paused = false; W.update(dt * (this.sleepFade > 0 ? 0 : 1));
      if (this.craftJob) { this.craftJob.t += dt; if (this.craftJob.t >= this.craftJob.T) { const R = this.craftJob.R; this.craftJob = null; if (W.craft(P, R)) this.snd.buy(); else { this.snd.denied(); this.hud.toast('Missing something to craft that', 'bad'); } this.hud.refresh(this); } }
      this.saveT -= dt; if (this.saveT <= 0) { this.saveT = 30; this.save(); }
      // tutorial tips
      while (this.tips.length && this.clock > this.tips[0][0]) this.tip(this.tips.shift()[1]);
    }
    const evs = W.ev.splice(0);
    for (const e of evs) this.onEvent(e, false);
    // camera
    const ads = P.ads && !P.dead && this.heldKind().kind === 'gun';
    const lead = ads ? 0.22 : 0.1, maxL = ads ? 12 : 6;
    let lx = (this.aimPt[0] - P.x) * lead, lz = (this.aimPt[2] - P.z) * lead; const ll = Math.hypot(lx, lz); if (ll > maxL) { lx *= maxL / ll; lz *= maxL / ll; }
    this.leadX = (this.leadX || 0) + (lx - (this.leadX || 0)) * Math.min(1, dt * 4); this.leadZ = (this.leadZ || 0) + (lz - (this.leadZ || 0)) * Math.min(1, dt * 4);
    this.cam.follow(P.x + this.leadX, 0, P.z + this.leadZ, dt);
    const zt = (this.build ? 1.12 : ads ? 0.92 : 1) * (this.ui === 'map' ? 1 : 1);
    this.cam.zoom += (zt * (this.app.settings.camDist || 1) - this.cam.zoom) * Math.min(1, dt * 5);
    this.cam.shake = Math.max(0, this.cam.shake - dt * 3);
    this.snd.listener = { x: P.x, z: P.z, yaw: this.cam.yaw };
    const hunting = W.zombies.filter(z => !z.dead && (z.state === 'chase' || z.state === 'horde') && Math.hypot(z.x - P.x, z.z - P.z) < 50).length;
    this.snd.setIntensity(Math.min(1, (W.night ? 0.25 : 0) + hunting / 10));
  }
  // the light of the moment: day, golden dusk, dark night with flashlights, campfires and flood lights
  lighting() {
    const W = this.world, P = this.me, day = W.daylight(), c = W.clock;
    const night = 1 - day, dusk = c < DAY_LEN ? Math.max(0, 1 - Math.abs(c - (DAY_LEN - 60)) / 140) + Math.max(0, 1 - c / 90) * 0.7 : Math.max(0, 1 - (c - DAY_LEN) / 50) * 0.6;
    const S = skillStats(P), eyes = S.nightEyes ? 0.35 : 0;
    const sunA = Math.PI * Math.min(1, c / DAY_LEN), sunDir = norm([-Math.cos(sunA) * 0.7, 0.25 + Math.sin(sunA) * 0.7, 0.42]);
    const L = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    const nightK = Math.max(0, night - eyes * night);
    const light = {
      sunDir: night > 0.6 ? norm([0.3, 0.8, -0.4]) : sunDir,
      sunCol: L(L([1.0, 0.95, 0.86], [1.0, 0.62, 0.38], Math.min(1, dusk)), [0.16, 0.2, 0.32], nightK),
      skyAmb: L([0.5, 0.55, 0.62], [0.1, 0.12, 0.2], nightK), gndAmb: L([0.32, 0.31, 0.29], [0.06, 0.06, 0.08], nightK),
      skyTop: L(L([0.32, 0.55, 0.86], [0.2, 0.17, 0.36], Math.min(1, dusk)), [0.02, 0.025, 0.06], nightK),
      skyBot: L(L([0.72, 0.82, 0.92], [0.9, 0.5, 0.36], Math.min(1, dusk)), [0.05, 0.05, 0.1], nightK),
      fogCol: L(L([0.66, 0.72, 0.8], [0.55, 0.38, 0.36], Math.min(1, dusk)), [0.025, 0.03, 0.05], nightK),
      fogNear: 120 - nightK * 70, fogFar: 320 - nightK * 190,
      night: nightK * 0.9, lights: nightK * 0.8, dusk: Math.min(1, dusk) * (1 - nightK) * 0.9,
    };
    // lamp 0: your flashlight (or torch); lamp 1: the nearest fire / flood light / burning molotov
    const lamps = new Float32Array(8), k = [0, 0];
    if (!P.dead && (P.lightOn || P.hold === 'torch')) { const off = P.hold === 'torch' ? 1.5 : 7; lamps[0] = P.x; lamps[1] = P.z; lamps[2] = Math.sin(P.yaw) * off; lamps[3] = Math.cos(P.yaw) * off; k[0] = (P.hold === 'torch' ? 0.8 : 1.05) * Math.max(0.25, nightK); }
    let best = null, bd = 90;
    for (const s of W.structs) { const D = PIECES[s.type]; if (!((D.fire && s.fuel > 0) || (D.light && s.lit))) continue; const d = Math.hypot(s.x - this.cam.tx, s.z - this.cam.tz); if (d < bd) { bd = d; best = s; } }
    for (const f of W.fires) { const d = Math.hypot(f.x - this.cam.tx, f.z - this.cam.tz); if (d < bd) { bd = d; best = f; } }
    if (best) { const isLight = best.type === 'light', yaw = (best.rot || 0) * Math.PI / 2; lamps[4] = best.x; lamps[5] = best.z; lamps[6] = isLight ? Math.sin(yaw) * 6 : 0; lamps[7] = isLight ? Math.cos(yaw) * 6 : 0; k[1] = (isLight ? 1.3 : 0.95 + Math.sin(performance.now() / 70) * 0.08) * Math.max(0.3, nightK); }
    return { light, lamps: { data: lamps, k } };
  }
  drawOpts() {
    const { light, lamps } = this.lighting();
    return { light, lamps, surv: { me: this.me, ghost: this.build && this.build.g ? this.build.g : null }, shadows: this.app.settings.shadows && light.night < 0.7 };
  }

  // ------------------------------------------------------------------ the local player
  control(dt) {
    const P = this.me, inp = this.inp, cam = this.cam, W = this.world, S = skillStats(P);
    if (this.lockT > 0) { this.lockT -= dt; P.vx = P.vz = 0; P.moved = 0; return; }
    const ui = this.ui, frozen = ui && ui !== 'pass';
    P.shotT = Math.max(0, P.shotT - dt); P.meleeT = Math.max(0, P.meleeT - dt); P.swingT = Math.max(0, (P.swingT || 0) - dt);
    if (inp.btn[1] && inp.dragX) cam.yaw -= inp.dragX * 0.005;
    // ---- menus (B, Tab, C, K, M, X)
    this.menuKeys();
    // ---- aim
    const ray = cam.ray(inp.mx, inp.my);
    let best = null;
    for (const z of W.zombies) { if (z.dead) continue; const h = rayZombie(ray.o, ray.d, z, 2000); if (h && (!best || h.t < best.t)) best = h; }
    let aim;
    if (best) aim = [ray.o[0] + ray.d[0] * best.t, ray.o[1] + ray.d[1] * best.t, ray.o[2] + ray.d[2] * best.t];
    else { const g = cam.plane(ray, 1.4) || [P.x + Math.sin(P.yaw) * 10, 1.4, P.z + Math.cos(P.yaw) * 10]; aim = [g[0], MUZZLE_Y + P.y, g[2]]; }
    this.aimPt = aim; this.ground = cam.plane(ray, 0);
    if (!frozen) { const ax = aim[0] - P.x, az = aim[2] - P.z; if (Math.hypot(ax, az) > 0.6) P.yaw = turnTo(P.yaw, Math.atan2(ax, az), dt * 30); }
    // ---- movement
    const mvIn = frozen ? { x: 0, y: 0 } : inp.moveAxis();
    const f = cam.forward(), r = cam.right();
    const wx = r[0] * mvIn.x + f[0] * mvIn.y, wz = r[1] * mvIn.x + f[1] * mvIn.y;
    const moving = Math.hypot(wx, wz) > 0.01;
    const hk = this.heldKind();
    P.ads = !frozen && !this.build && inp.btn[2] && hk.kind === 'gun';
    const wantSprint = !frozen && (inp.down('ShiftLeft') || inp.down('ShiftRight')) && moving && !P.ads;
    if (P.stamina <= 0.01) this.stamLock = true; if (this.stamLock && P.stamina > 0.3) this.stamLock = false;
    P.sprint = wantSprint && !this.stamLock;
    const hungry = P.hunger <= 0 || P.thirst <= 0;
    if (P.sprint) { P.stamina = Math.max(0, P.stamina - dt / (6 * S.stam)); this.stamRest = 0; }
    else { this.stamRest = (this.stamRest || 0) + dt; if (this.stamRest > 0.8) P.stamina = Math.min(1, P.stamina + dt * (hungry ? 0.1 : 0.22)); }
    const wt = W.weight(P), over = wt > W.maxWeight(P);
    const speed = WALK * (P.ads ? 0.6 : 1) * (P.sprint ? SPRINT : 1) * (over ? 0.55 : 1) * (P.hp < 25 ? 0.85 : 1);
    const k = 1 - Math.exp(-dt * (moving ? 13 : 17));
    P.vx += (wx * speed - P.vx) * k; P.vz += (wz * speed - P.vz) * k;
    if (!moving && Math.hypot(P.vx, P.vz) < 0.15) { P.vx = 0; P.vz = 0; }
    const ox = P.x, oz = P.z;
    P.x += P.vx * dt; P.z += P.vz * dt;
    if (!frozen && inp.pressed('Space') && P.y <= 0.001) P.vy = 10.5;
    if (P.y > 0 || P.vy > 0) { P.vy -= GRAV * dt; P.y = Math.max(0, P.y + P.vy * dt); if (P.y === 0) P.vy = 0; }
    W.pushMovables(P, P.x - ox, P.z - oz);
    this.nav.collide(P, PLAYER_R);
    for (const z of W.zombies) {
      if (z.dead) continue;
      const qx = P.x - z.x, qz = P.z - z.z, d = Math.hypot(qx, qz), m = PLAYER_R + ZOMBIE_R * 0.9 * (z.scale || 1);
      if (d < m && d > 1e-4) { P.x += qx / d * (m - d) * 0.8; P.z += qz / d * (m - d) * 0.8; }
    }
    this.nav.collide(P, PLAYER_R);
    const sp = Math.hypot(P.vx, P.vz);
    P.moved = Math.min(1, sp / 6); P.walkPh += sp * dt * 0.42;
    if (P.sprint && Math.random() < dt * 2) W.noise(P.x, P.z, 18);
    // ---- hotbar
    if (!frozen || ui === 'inv') {
      for (let i = 0; i < 6; i++) if (inp.pressed('Digit' + (i + 1)) && ui !== 'inv' && !this.build) this.select(i);
      if (!frozen && !this.build && inp.wheel) this.select((P.sel + (inp.wheel > 0 ? 1 : -1) + 6) % 6);
    }
    this.syncHold();
    if (inp.pressed('KeyL') && !frozen) this.toggleLight();
    // ---- build mode
    if (this.build) { this.buildControl(dt); }
    else if (!frozen) this.useHeld(dt, hk, moving);
    // ---- interact
    this.inter = frozen ? null : this.findInteract();
    this.interactControl(dt);
    // ---- zone
    const Z = zoneAt(this.M, P.x, P.z);
    if (Z && Z.name !== this.zoneName) { this.zoneName = Z.name; this.hud.zone(Z.name + ['', '', ' · risky', ' · dangerous'][Z.danger || 1]); }
  }
  select(i) { const P = this.me; if (P.sel === i) return; P.sel = i; P.reloadT = 0; P.fireCd = 0.25; this.snd.click(); this.hotbarT = 2.5; const it = this.held(); this.hud.holdName(it ? ITEMS[it.id].name : 'Fists'); }
  toggleLight() {
    const P = this.me;
    if (!this.world.count(P, 'flashlight')) { this.hud.toast('No flashlight', 'bad'); this.snd.denied(); return; }
    if (P.battery <= 0) { const b = P.inv.find(i => i.id === 'battery'); if (b) { this.world.use(P, b); this.hud.toast('Fresh batteries', 'good'); } else { this.hud.toast('Flashlight batteries are dead — find batteries', 'bad'); this.snd.denied(); return; } }
    P.lightOn = !P.lightOn; this.snd.click();
  }
  // ---- attacking with whatever is in your hands
  useHeld(dt, hk, moving) {
    const P = this.me, inp = this.inp, W = this.world, S = skillStats(P);
    if (inp.btnHit[0]) this.fireBuf = 0.14; else this.fireBuf = Math.max(0, (this.fireBuf || 0) - dt);
    P.fireCd = Math.max(0, P.fireCd - dt);
    if (hk.kind === 'gun') {
      const it = hk.it, WD = WEAPONS[hk.D.gun], ammoId = hk.D.ammo, msz = WD.mag;
      if (P.reloadT > 0) { P.reloadT -= dt; if (P.reloadT <= 0) { const take = Math.min(msz - it.mag, W.count(P, ammoId)); W.removeItem(P, ammoId, take); it.mag += take; P.reloadT = 0; this.snd.reloadDone(); } }
      if (inp.pressed('KeyR')) this.reloadGun(it, WD, ammoId);
      const trigger = !P.sprint && (WD.auto ? inp.btn[0] : this.fireBuf > 0);
      if (trigger && P.fireCd <= 0 && P.reloadT <= 0) {
        if (it.mag > 0) {
          it.mag--; this.fireBuf = 0; P.fireCd = 60 / WD.rpm; P.shotT = 0.09;
          const o = [P.x, MUZZLE_Y + P.y, P.z];
          let d0 = [this.aimPt[0] - o[0], this.aimPt[1] - o[1], this.aimPt[2] - o[2]];
          if (Math.hypot(d0[0], d0[2]) < 1.5) d0 = [Math.sin(P.yaw), 0, Math.cos(P.yaw)];
          const l = Math.hypot(...d0); d0 = d0.map(v => v / l);
          const spread = (P.ads ? WD.adsSpread : WD.spread) * (moving ? 1.3 : 1);
          const dirs = []; for (let i = 0; i < (WD.pellets || 1); i++) dirs.push(jitter(d0, spread));
          this.cam.shake = Math.min(1.2, this.cam.shake + WD.shake * 0.35); this.hud.spreadKick(WD.shake);
          W.resolveShot(P, o, dirs, hk.D.gun);
          W.noise(P.x, P.z, hk.D.gun === 'pistol' ? 55 : 80);
          if (it.mag === 0 && W.count(P, ammoId)) setTimeout(() => { if (!this.ended && this.held() === it) this.reloadGun(it, WD, ammoId); }, 160);
        } else if (W.count(P, ammoId)) this.reloadGun(it, WD, ammoId);
        else if (inp.btnHit[0]) { this.snd.dry(); this.hud.toast(`No ${ITEMS[ammoId].name.toLowerCase()} — loot or craft some`, 'bad'); }
      }
      return;
    }
    if (hk.kind === 'throw') {
      if (this.fireBuf > 0 && P.fireCd <= 0) {
        const it = hk.it, kind = hk.D.throw, aim = this.aimPt;
        const tx = aim[0] - P.x, tz = aim[2] - P.z, dist = Math.min(30, Math.max(4, Math.hypot(tx, tz))), ang = Math.atan2(tx, tz);
        const T = 0.45 + dist / 30 * 0.55, o = [P.x + Math.sin(ang) * 1.2, 3.2 + P.y, P.z + Math.cos(ang) * 1.2];
        const v = [Math.sin(ang) * dist / T, (0.3 - o[1]) / T + 0.5 * 38 * T, Math.cos(ang) * dist / T];
        W.throwItem(P, kind, o, v); P.fireCd = 0.7; P.swingT = 0.35; this.fireBuf = 0;
        it.n--; if (it.n <= 0) W.dropStack(P, it);
      }
      return;
    }
    // melee: the held weapon, or your fists (V does a quick swing whatever you hold)
    const Wm = hk.melee || MELEE.fists;
    if (((this.fireBuf > 0 && hk.kind !== 'use') || inp.pressed('KeyV')) && P.meleeT <= 0) {
      if (P.stamina < Wm.stam * 0.5) { this.hud.toast('Too tired to swing', 'bad'); this.fireBuf = 0; return; }
      P.stamina = Math.max(0, P.stamina - Wm.stam); this.stamRest = 0;
      P.meleeT = Wm.cd * (P.stamina < 0.15 ? 1.5 : 1); P.swingT = 0.35; this.fireBuf = 0;
      W.meleeWith(P, Wm);
    }
    if (hk.kind === 'use' && this.fireBuf > 0) { this.fireBuf = 0; this.useItem(hk.it); }
  }
  reloadGun(it, WD, ammoId) {
    const P = this.me;
    if (P.reloadT > 0 || it.mag >= WD.mag) return;
    if (!this.world.count(P, ammoId)) { this.snd.dry(); this.hud.toast(`No ${ITEMS[ammoId].name.toLowerCase()}`, 'bad'); return; }
    P.reloadT = WD.reload * skillStats(P).reload; this.snd.reload(ITEMS[it.id].gun);
  }
  useItem(it) {
    const P = this.me, D = ITEMS[it.id];
    if (D.kind === 'light' && it.id === 'flashlight') return this.toggleLight();
    if (!D.use) { this.hud.toast(`${D.name} can’t be used like that`, 'bad'); return; }
    if (D.use.pack && P.packs >= 2) { this.hud.toast('You already wear two bags', 'bad'); return; }
    if (D.use.armor && P.armor >= D.use.armor) { this.hud.toast('Your armor is already in good shape', 'bad'); return; }
    if (this.world.use(P, it)) { this.snd.buy(); this.hud.refresh(this); }
    else this.snd.denied();
  }

  // ------------------------------------------------------------------ build mode (X)
  buildControl(dt) {
    const B = this.build, inp = this.inp, W = this.world, P = this.me;
    if (inp.wheel) { B.i = (B.i + (inp.wheel > 0 ? 1 : -1) + PIECE_ORDER.length) % PIECE_ORDER.length; this.snd.click(); this.hud.refresh(this); }
    for (let i = 0; i < 9; i++) if (inp.pressed('Digit' + (i + 1))) { B.i = i; this.hud.refresh(this); }
    if (inp.pressed('Digit0')) { B.i = 9; this.hud.refresh(this); }
    if (inp.pressed('KeyR')) { B.rot = (B.rot + 1) % 4; this.snd.click(); }
    const type = PIECE_ORDER[B.i], g = this.ground || [P.x, 0, P.z];
    let gx = g[0], gz = g[2];
    // keep it within reach
    const dx = gx - P.x, dz = gz - P.z, dl = Math.hypot(dx, dz); if (dl > 8.5) { gx = P.x + dx / dl * 8.5; gz = P.z + dz / dl * 8.5; }
    const D = PIECES[type], snap = D.w >= 4 ? 2 : 1;
    // long pieces snap with their faces on the 4-unit grid lines so walls line up into rooms
    let x = Math.round(gx / snap) * snap, z = Math.round(gz / snap) * snap;
    if (D.w >= 4 && D.d < 2) { if (B.rot % 2 === 0) { x = Math.round(gx / 4) * 4 + 2; z = Math.round(gz / 4) * 4; } else { z = Math.round(gz / 4) * 4 + 2; x = Math.round(gx / 4) * 4; } }
    const c = W.canPlace(P, type, x, z, B.rot);
    B.g = { type, x, z, rot: B.rot, ok: c.ok, why: c.why };
    if (inp.btnHit[0] && !this.overUi) {
      const r = W.place(P, type, x, z, B.rot);
      if (r.ok) { this.snd.door(); this.view.fx.burst('dust', x, 0.5, z, 12, 4, 0.8, 4, 1); this.hud.refresh(this); }
      else { this.snd.denied(); this.hud.toast(r.why, 'bad'); }
    }
    if (inp.btnHit[2] || inp.pressed('Escape')) { this.setUi(null); this.build = null; this.inp.hit.delete('Escape'); this.hud.refresh(this); }
  }

  // ------------------------------------------------------------------ menus
  menuKeys() {
    const inp = this.inp, P = this.me;
    const tog = (code, id) => { if (inp.pressed(code)) { this.setUi(this.ui === id ? null : id); return true; } return false; };
    if (this.ui === 'dead') return;
    if (this.ui === 'talk' || this.ui === 'chest') { if (inp.pressed('Escape') || inp.pressed('Tab')) { inp.hit.delete('Escape'); this.setUi(null); } return; }
    if (inp.pressed('KeyX')) { this.build = this.build ? null : { i: this.build ? this.build.i : 0, rot: 0 }; this.setUi(this.build ? 'build' : null); if (!this.build) this.ui = null; this.snd.click(); return; }
    if (tog('Tab', 'inv') || tog('KeyB', 'pass') || tog('KeyC', 'craft') || tog('KeyK', 'skills') || tog('KeyM', 'map')) { this.build = null; this.snd.click(); return; }
    if (this.ui && this.ui !== 'build' && inp.pressed('Escape')) { inp.hit.delete('Escape'); this.setUi(null); }
    if (this.ui === 'inv' && this.hud.hoverUid) {
      const it = P.inv.find(i => i.uid === this.hud.hoverUid);
      if (it) {
        if (inp.pressed('KeyE')) { inp.hit.delete('KeyE'); this.useItem(it); }
        else if (inp.pressed('KeyG')) this.dropItem(it);
        else if (inp.pressed('KeyF')) this.giveItem(it);
        else for (let i = 0; i < 6; i++) if (inp.pressed('Digit' + (i + 1))) { P.hotbar = P.hotbar.map(u => (u === it.uid ? null : u)); P.hotbar[i] = it.uid; this.snd.click(); this.hud.refresh(this); }
      }
    }
  }
  setUi(id, data) {
    if (id !== 'build') this.build = null;
    this.ui = id; this.uiData = data || null; this.hud.openUi(id, this);
  }
  dropItem(it) {
    const P = this.me; this.world.dropStack(P, it);
    const b = this.world.bags.find(q => Math.hypot(q.x - P.x, q.z - P.z) < 2 && !q.deathBag);
    if (b) b.items.push({ id: it.id, n: it.n, ...(it.mag !== undefined ? { mag: it.mag } : {}) }); else this.world.dropBag(P.x + Math.sin(P.yaw) * 1.5, P.z + Math.cos(P.yaw) * 1.5, [{ id: it.id, n: it.n, ...(it.mag !== undefined ? { mag: it.mag } : {}) }]);
    this.snd.click(); this.hud.toast(`Dropped ${ITEMS[it.id].name}${it.n > 1 ? ' ×' + it.n : ''}`); this.hud.refresh(this);
  }
  giveItem(it) {
    const P = this.me, W = this.world;
    const q = W.npcs.find(n => n.state !== 'hidden' && n.state !== 'dead' && Math.hypot(n.x - P.x, n.z - P.z) < 5);
    if (!q) { this.hud.toast('Nobody close enough to give it to', 'bad'); this.snd.denied(); return; }
    const D = ITEMS[it.id];
    if (D.kind === 'food' || D.kind === 'drink') { q.fed = 1; it.n--; if (it.n <= 0) W.dropStack(P, it); this.hud.toast(`${q.def.name}: “Thank you…”`, 'good'); this.snd.buy(); W.xp(P, 4, 'give'); }
    else if (D.kind === 'med' && q.hp < 100) { q.hp = 100; it.n--; if (it.n <= 0) W.dropStack(P, it); this.hud.toast(`${q.def.name} is patched up`, 'good'); this.snd.buy(); }
    else { this.hud.toast(`${q.def.name} doesn’t need that. Talk to them (E) to hand over mission items.`, 'bad'); return; }
    this.hud.refresh(this);
  }
  startCraft(R) {
    const st = this.world.recipeState(this.me, R);
    if (!st.ok) { this.snd.denied(); this.hud.toast(st.why, 'bad'); return; }
    if (this.craftJob) return;
    this.craftJob = { R, t: 0, T: (R.t || 2) * skillStats(this.me).craft }; this.snd.click();
  }
  learn(branch, idx) { if (this.world.learn(this.me, branch, idx)) { this.snd.perk(); this.hud.refresh(this); this.save(); } else this.snd.denied(); }
  moveChest(fromChest, idx) {
    const P = this.me, W = this.world, s = this.uiData; if (!s || !s.items) return;
    if (fromChest) { const e = s.items[idx]; if (!e) return; const left = W.addItem(P, e.id, e.n, e.mag !== undefined ? { mag: e.mag } : null); if (left === e.n) { this.hud.toast('Your suitcase is full', 'bad'); this.snd.denied(); return; } if (left) e.n = left; else s.items.splice(idx, 1); }
    else { const it = P.inv[idx]; if (!it) return; if (s.items.length >= 30) { this.hud.toast('The chest is full', 'bad'); return; } W.dropStack(P, it); const ex = ITEMS[it.id].st > 1 && s.items.find(e => e.id === it.id); if (ex) ex.n += it.n; else s.items.push({ id: it.id, n: it.n, ...(it.mag !== undefined ? { mag: it.mag } : {}) }); }
    this.snd.click(); this.hud.refresh(this);
  }
  // ------------------------------------------------------------------ interactions
  findInteract() {
    const P = this.me, W = this.world;
    let best = null, bd = 1e9;
    const consider = (d, o) => { if (d < bd) { bd = d; best = o; } };
    for (const q of W.npcs) { if (q.state === 'dead' || q.state === 'tobase') continue; const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < 4) consider(d - 1, { kind: 'npc', q }); }
    for (const s of W.structs) {
      const [x0, z0, x1, z1] = W.footprint(s.type, s.x, s.z, s.rot), nx = Math.max(x0, Math.min(P.x, x1)), nz = Math.max(z0, Math.min(P.z, z1)), d = Math.hypot(P.x - nx, P.z - nz);
      if (d > 2.6) continue;
      const D = PIECES[s.type];
      if (D.door || D.bed || D.chest || D.fire || D.bench || D.collector || D.gen) consider(d, { kind: 'struct', s });
      else if (s.hp < s.maxHp && skillStats(P).repair) consider(d + 0.5, { kind: 'repair', s });
    }
    for (const b of W.bags) { const d = Math.hypot(b.x - P.x, b.z - P.z); if (d < 2.8) consider(d - 0.5, { kind: 'search', c: b }); }
    const br = this.M.places.breaker; if (br && Math.hypot(br[0] - P.x, br[1] - P.z) < 3.5) consider(Math.hypot(br[0] - P.x, br[1] - P.z), { kind: 'breaker' });
    if (!best || bd > 1) for (const c of this.M.containers) { const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < REACH) consider(d + 0.2, { kind: 'search', c }); }
    return best;
  }
  promptFor(it) {
    const W = this.world, P = this.me;
    if (it.kind === 'npc') { const q = it.q, m = W.activeMission(q); return `<b>E</b> Talk to <b>${esc(q.def.name)}</b>${q.state === 'hidden' ? '' : ' · ' + esc(q.def.title)}${m && q.ready ? ' <span class="good">· job done!</span>' : ''}`; }
    if (it.kind === 'breaker') return W.power ? 'The breaker is on' : '<b>E</b> Flip the main breaker';
    if (it.kind === 'repair') return `Hold <b>E</b> to repair the ${PIECES[it.s.type].name.toLowerCase()} (needs a hammer, uses 1 scrap)`;
    if (it.kind === 'search') {
      const c = it.c, name = c.bag ? (c.deathBag ? 'Your dropped bag' : 'Dropped bag') : CONTAINER_NAMES[c.kind] || 'Container', can = W.canSearch(P, c);
      if (!can.ok) return `${esc(name)} · <span class="bad">${esc(can.why)}</span>`;
      return `Hold <b>E</b> to search · <b>${esc(name)}</b>${c.locked ? ' <span class="bad">(locked)</span>' : ''}`;
    }
    const s = it.s, D = PIECES[s.type];
    if (D.door) return `<b>E</b> ${s.open ? 'Close' : 'Open'} the door`;
    if (D.bed) return W.canSleep(P).ok ? '<b>E</b> Sleep until morning' : '<b>E</b> Bed · you wake up here if you die';
    if (D.chest) return `<b>E</b> Open the storage chest (${s.items.length} stacks)`;
    if (D.fire) return s.fuel > 0 ? `<b>E</b> Cook · <b>F</b> add wood (${Math.ceil(s.fuel / 60)} min of fire left)` : '<b>F</b> Add wood to light the campfire';
    if (D.bench) return '<b>E</b> Use the workbench';
    if (D.collector) return s.water > 0 ? `<b>E</b> Take water (${s.water})` : 'Water collector · collecting rain…';
    if (D.gen) return `<b>E</b> ${s.fuel > 0 ? 'Add fuel' : 'Fuel the generator'} (${Math.ceil(s.fuel / CYCLE * 24)} h left)`;
    return D.name;
  }
  interactControl(dt) {
    const it = this.inter, inp = this.inp, P = this.me, W = this.world;
    let prog = null;
    if (it && (it.kind === 'search' || it.kind === 'repair')) {
      const key = it.kind === 'search' ? it.c : it.s;
      const can = it.kind === 'search' ? W.canSearch(P, it.c) : { ok: true };
      if (inp.down('KeyE') && can.ok) {
        if (this.searchOn !== key) { this.searchOn = key; this.searchT = 0; }
        const T = it.kind === 'search' ? (it.c.bag ? 1 : W.searchTime(P, it.c)) : 2.5;
        this.searchT += dt; prog = this.searchT / T;
        if (Math.random() < dt * 3) this.snd.click();
        if (this.searchT >= T) {
          this.searchOn = null; this.searchT = 0;
          if (it.kind === 'search') { W.search(P, it.c); if (!it.c.bag) W.noise(it.c.x, it.c.z, 9); }
          else this.repair(it.s);
        }
      } else if (this.searchOn === key) { this.searchOn = null; this.searchT = 0; }
    } else { this.searchOn = null; this.searchT = 0; }
    if (it && inp.pressed('KeyE')) this.interact(it);
    if (it && it.kind === 'struct' && PIECES[it.s.type].fire && inp.pressed('KeyF')) {
      if (W.removeItem(P, 'wood', 1)) { it.s.fuel = Math.min(CYCLE * 1.5, it.s.fuel + CYCLE / 3); this.snd.door(); this.view.fx.burst('ember', it.s.x, 1, it.s.z, 10, 3, 0.8); } else { this.hud.toast('You need a wood plank', 'bad'); this.snd.denied(); }
    }
    this.hud.setPrompt(it ? this.promptFor(it) : null, prog);
  }
  repair(s) {
    const P = this.me, W = this.world;
    if (!W.count(P, 'hammer')) { this.hud.toast('You need a hammer to repair', 'bad'); return; }
    if (!W.removeItem(P, 'scrap', 1)) { this.hud.toast('You need scrap metal to repair', 'bad'); return; }
    s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.4); this.snd.door(); W.xp(P, 3, 'repair');
  }
  interact(it) {
    const W = this.world, P = this.me;
    if (it.kind === 'npc') { const R = W.talk(P, it.q); this.setUi('talk', it.q); if (R) this.hud.rewardLine(R); this.snd.click(); return; }
    if (it.kind === 'breaker') { const r = W.flipBreaker(P); if (!r.ok) { this.hud.toast(r.why, 'bad'); this.snd.denied(); } return; }
    if (it.kind !== 'struct') return;
    const s = it.s, D = PIECES[s.type];
    if (D.door) W.toggleDoor(s);
    else if (D.bed) {
      W.bed = s;
      const c = W.canSleep(P);
      if (c.ok) { this.sleepFade = 1; this.hud.sleep(true); setTimeout(() => { if (this.ended) return; const r = W.sleep(P); if (!r.ok) { this.sleepFade = 0; this.hud.sleep(false); this.hud.toast(r.why, 'bad'); } this.save(); }, 900); }
      else this.hud.toast('Bed set as your respawn point. ' + c.why, '');
    }
    else if (D.chest) this.setUi('chest', s);
    else if (D.fire) { if (s.fuel > 0) this.setUi('craft'); else this.hud.toast('Add wood with F to light it', 'bad'); }
    else if (D.bench) this.setUi('craft');
    else if (D.collector) { if (s.water > 0) { const left = W.addItem(P, 'dirtywater', 1); if (!left) { s.water--; this.snd.buy(); this.hud.toast('Rainwater (dirty — purify it or boil it)'); } } }
    else if (D.gen) { if (W.removeItem(P, 'fuel', 1)) { s.fuel += CYCLE; this.snd.door(); this.hud.toast('Generator fuelled for a day', 'good'); } else { this.hud.toast('You need a jet fuel can', 'bad'); this.snd.denied(); } }
  }
  // dialogue choices
  talkAction(a) {
    const W = this.world, P = this.me, q = this.uiData; if (!q) return;
    if (a === 'accept') { W.accept(q); this.missionPin = q.id; this.snd.click(); }
    else if (a === 'join') { if (W.join(q)) this.snd.perk(); else this.hud.toast(W.bed ? 'They aren’t ready to leave' : 'Build a bed first — your base is where your bed is', 'bad'); }
    else if (a === 'hand') { const R = W.talk(P, q); if (R) { this.hud.rewardLine(R); this.snd.buy(); } else { this.hud.toast('You don’t have what they asked for yet', 'bad'); this.snd.denied(); } }
    else if (a === 'stay') { q.state = 'base'; this.snd.click(); }
    else if (a === 'bye') { this.setUi(null); return; }
    this.hud.refresh(this);
  }
  respawnChoice(a) {
    const W = this.world, P = this.me;
    if (a === 'bed' && W.respawn(P)) { this.setUi(null); this.cam.follow(P.x, 0, P.z, 1, true); this.hud.toast('You wake up at your bed. Your stuff is in a bag where you fell.', 'bad'); this.save(); }
    else { clearSave(); this.app.newSurvival(); }
  }

  // ------------------------------------------------------------------ events -> effects (survival ones; the rest go to Session)
  onEvent(e, remote) {
    const W = this.world, snd = this.snd, fx = this.view.fx, hud = this.hud;
    switch (e.k) {
      case 'looted': {
        if (!e.items.length) { hud.toast('Nothing useful', ''); snd.click(); }
        else { hud.lootList(e.items); snd.buy(); }
        if (e.full) hud.toast('Suitcase full — the rest is in a bag on the floor', 'bad');
        hud.refresh(this); return;
      }
      case 'xp': hud.xp(e.n); return;
      case 'levelup': snd.perk(); hud.toast(`Level ${e.level}! +1 skill point — press K`, 'good'); return;
      case 'skill': return;
      case 'crafted': hud.toast(`Crafted ${ITEMS[e.id].name}${e.n > 1 ? ' ×' + e.n : ''}`, 'good'); return;
      case 'built': return;
      case 'structHit': if (Math.random() < 0.4) { snd.melee(true); fx.burst('dust', e.x, 1.5, e.z, 5, 3, 0.5, 4); } return;
      case 'structGone': snd.boom(e.x, e.z); fx.burst('dust', e.x, 1.5, e.z, 30, 6, 1.2, 4, 2); if (e.why === 'broken') hud.toast(`Your ${PIECES[e.type].name.toLowerCase()} was destroyed!`, 'bad'); return;
      case 'door2': snd.door(); return;
      case 'bagdrop': return;
      case 'used': { const D = ITEMS[e.id]; if (D.kind === 'med') fx.burst('heal', this.me.x, 2.5, this.me.z, 10, 2, 0.8, -1); return; }
      case 'battery': hud.toast('The flashlight died — use batteries (Tab, E)', 'bad'); return;
      case 'armorBroke': hud.toast('Your armor fell apart', 'bad'); return;
      case 'nightfall': snd.roundStart(); hud.banner('NIGHT ' + e.day, 'They are coming. Find shelter or hold your base.'); hud.toast('Night falls — hordes roam until dawn', 'bad'); this.save(); return;
      case 'dawn': snd.roundEnd(); hud.banner('DAY ' + e.day, 'You made it through the night.'); this.save(); return;
      case 'slept': this.sleepFade = 0; hud.sleep(false); hud.toast(`You slept until morning. Day ${e.day}.`, 'good'); return;
      case 'horde': hud.toast(e.base ? 'A horde is heading for your base!' : 'You hear a horde nearby…', 'bad'); snd.sting && snd.sting(); return;
      case 'pdeath': snd.over(); P_DEATH(this, e); return;
      case 'respawned': return;
      case 'met': hud.toast(`You found ${e.name}`, 'good'); return;
      case 'mission': hud.toast(`New job: ${e.text}`, 'good'); return;
      case 'missionReady': hud.toast(`${e.name}’s job is done — go back and talk to them`, 'good'); return;
      case 'missionDone': snd.perk(); hud.toast(`${e.name}: job complete!`, 'good'); this.save(); return;
      case 'joined': hud.toast(`${e.name} is heading to your base`, 'good'); this.save(); return;
      case 'npcDied': hud.toast(`${e.name} was killed`, 'bad'); return;
      case 'npcHungry': hud.toast(`${e.name} went hungry — put food and water in a base chest`, 'bad'); return;
      case 'scavenged': hud.toast(`${e.name} brought back ${e.n} things to your chest`, 'good'); return;
      case 'cooked': return;
      case 'needBed': hud.toast('Build a bed first: that is your base', 'bad'); return;
      case 'power': snd.perk(); hud.toast('The lights hum back on at the maintenance hangar', 'good'); return;
      case 'fire': snd.boom(e.x, e.z); fx.burst('fire', e.x, 0.5, e.z, 30, 6, 0.8, 0, 3); return;
      case 'glass': snd.melee(true); fx.burst('spark', e.x, 0.5, e.z, 10, 6, 0.3, 20); return;
      case 'hurt': if (e.id === this.myId) { snd.hurt(); hud.hurt(); this.cam.shake = Math.min(1.5, this.cam.shake + 0.6); fx.burst('blood', this.me.x, 2.4, this.me.z, 8, 5, 0.5, 26); } return;
      case 'shot': if (String(e.by).startsWith('npc:')) { for (const end of e.ends) fx.line(e.o, end, 0.06); snd.shot('pistol', e.o[0], e.o[2], false); return; } break;
    }
    super.onEvent(e, remote);
  }
}
function P_DEATH(ses, e) {
  ses.hud.toast('You died', 'bad');
  setTimeout(() => { if (!ses.ended && ses.me.dead) ses.setUi('dead', { bed: !!ses.world.bed }); }, 1600);
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
function jitter(d, s) {
  if (!s) return d.slice();
  const g = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  let ux = -d[2], uz = d[0]; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
  const a = g() * s, b = g() * s * 0.6, v = [d[0] + ux * a, d[1] + b, d[2] + uz * a], l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
}
export { DAY_LEN, NIGHT_LEN, CYCLE, SKILLS, NPCS, RECIPES };
