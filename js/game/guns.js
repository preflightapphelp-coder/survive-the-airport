// Build 3g: the six guns (pistol, smg, shotgun, rifle, dmr, lmg). The design and proportions come from the sculpted
// gun set we liked; this version builds the sculpted parts (receivers, slides, handguards, stocks, grips, magazines)
// as smooth surfaces with correct outward normals (the same toolkit as the planes and vehicles), and mounts every
// small part (sights, rails, scope rings, bipods, belts) so it touches what it hangs from (tests/gunparts.mjs checks).
// Frame: grip at the origin, barrel toward +z, y up; the same size as the old block guns, so the hands, the
// first-person view model, the muzzle point and the wall-buy boards all line up as before.
import { MB, hex, shade, mix } from '../engine/mesh.js';
import { surf, rod, revolve } from '../render/planes.js';

const TAU = Math.PI * 2, PI = Math.PI;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// angles round a section, with extra seams where the top / bottom colour bands start (sin = ±band)
function ringAngles(seg, band) {
  const a = []; for (let j = 0; j < seg; j++) a.push(j / seg * TAU);
  if (band) { const t = Math.asin(band); a.push(t, PI - t, PI + t, TAU - t); }
  const s = a.map(x => ((x % TAU) + TAU) % TAU).sort((p, q) => p - q), m = [];
  for (const x of s) if (!m.length || x - m[m.length - 1] > 0.01) m.push(x);
  m.push(m[0] + TAU); return m;
}
// a sculpted prism along z through stations [{ z, y, w, h, bevel, x }]: a rounded-rectangle (superellipse) section,
// lighter on top and darker underneath, closed at both ends
function loftZ(m, stations, col, o = {}) {
  const n = stations.length, base = hex(col);
  const topCol = o.topCol ? hex(o.topCol) : shade(base, 1.12), botCol = o.botCol ? hex(o.botCol) : shade(base, 0.72), sideCol = o.sideCol ? hex(o.sideCol) : base;
  const S = (u) => {
    u = clamp(u, 0, n - 1); const i = Math.min(n - 2, Math.floor(u)), f = u - i, A = stations[i], B = stations[i + 1];
    return { x: lerp(A.x ?? 0, B.x ?? 0, f), y: lerp(A.y, B.y, f), z: lerp(A.z, B.z, f), w: lerp(A.w, B.w, f), h: lerp(A.h, B.h, f), e: lerp(A.bevel ?? 0.25, B.bevel ?? 0.25, f) };
  };
  const F = (u, a) => { const s = S(u), c = Math.cos(a), si = Math.sin(a); return [s.x + Math.sign(c) * Math.pow(Math.abs(c), s.e) * s.w / 2, s.y + Math.sign(si) * Math.pow(Math.abs(si), s.e) * s.h / 2, s.z]; };
  const us = Array.from({ length: (n - 1) * 3 + 1 }, (_, i) => i / 3), ths = ringAngles(o.segs || 20, 0.65);
  const band = (a) => { const s = Math.sin(a); return s > 0.65 ? topCol : s < -0.65 ? botCol : sideCol; };
  const C = (u) => { const s = S(u); return [s.x, s.y, s.z]; };
  surf(m, F, us, ths, (u, a) => [band(a), o.emi || 0], { ref: (p, u) => { const c = C(u); return [p[0] - c[0], p[1] - c[1], 0]; }, probe: [(n - 1) / 2, 0.3] });
  const dir = Math.sign(stations[n - 1].z - stations[0].z) || 1;
  for (const [u, sgn, cc] of [[n - 1, 1, shade(base, 0.85)], [0, -1, shade(base, 0.7)]]) {
    const c = C(u); surf(m, (k, a) => { const p = F(u, a); return [lerp(c[0], p[0], k), lerp(c[1], p[1], k), lerp(c[2], p[2], k)]; }, [0, 1], ths, () => cc, { ref: () => [0, 0, sgn * dir], probe: [0.5, 0.4] });
  }
}
// a tube with an elliptical section (w across x, d across the curve) along a quadratic Bezier in (y, z): magazines,
// grips, trigger guards, carry handles. Both ends are capped.
function loftCurve(m, p0, p1, p2, steps, wBase, wTip, dBase, dTip, col, o = {}) {
  const c0 = hex(col), c1 = shade(c0, 0.82), tipCol = o.tipCol ? hex(o.tipCol) : c1;
  const B = (t) => { const u = 1 - t; return [lerp(p0[0], p2[0], t), u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1], u * u * p0[2] + 2 * u * t * p1[2] + t * t * p2[2]]; };
  const N = (t) => { const u = 1 - t, ty = 2 * u * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]), tz = 2 * u * (p1[2] - p0[2]) + 2 * t * (p2[2] - p1[2]), l = Math.hypot(ty, tz) || 1; return [0, -tz / l, ty / l]; };
  const e = o.round ? 1 : 0.7;   // 1 = an ellipse, smaller = squarer (magazines, grips)
  const F = (t, a) => {
    const c = B(t), n = N(t), ca = Math.cos(a), sa = Math.sin(a), w = lerp(wBase, wTip, t), d = lerp(dBase, dTip, t);
    const X = Math.sign(ca) * Math.pow(Math.abs(ca), e) * w / 2, Y = Math.sign(sa) * Math.pow(Math.abs(sa), e) * d / 2;
    return [c[0] + X, c[1] + n[1] * Y, c[2] + n[2] * Y];
  };
  const ts = Array.from({ length: steps * 2 + 1 }, (_, i) => i / (steps * 2)), ths = ringAngles(o.segs ? o.segs * 2 : 14, 0);
  surf(m, F, ts, ths, (t, a) => Math.sin(a) < 0 ? c1 : c0, { ref: (p, t) => sub(p, B(t)), probe: [0.5, 0.3] });
  for (const [t, cc] of [[1, tipCol], [0, c1]]) {
    const c = B(t), eps = t ? -0.01 : 0.01, out = sub(B(t), B(t + eps));
    surf(m, (k, a) => { const p = F(t, a); return [lerp(c[0], p[0], k), lerp(c[1], p[1], k), lerp(c[2], p[2], k)]; }, [0, 1], ths, () => cc, { ref: () => out, probe: [0.5, 0.4] });
  }
}

// the height of each gun's sight line in the gun frame: aiming down sights lines it up with the crosshair
// (the DMR looks over its scope's eyepiece, as before)
export const SIGHT_Y = { pistol: 0.35, smg: 0.42, shotgun: 0.25, rifle: 0.47, dmr: 0.3375, lmg: 0.45 };

export function gunMesh(key) {
  const m = new MB();
  const metal = '#2B2E33', dark = '#1A1C20', steel = '#5A6068', tan = '#B59A6A', wood = '#7A5534', od = '#4B5A3A', polymer = '#32363C';

  // trigger guard loop and the trigger, both ends of each sunk into the receiver
  const addTriggerGroup = (z, yBase = -0.14) => {
    loftCurve(m, [0, yBase + 0.04, z + 0.02], [0, yBase - 0.24, z + 0.16], [0, yBase + 0.04, z + 0.34], 6, 0.07, 0.07, 0.045, 0.045, dark, { segs: 6, round: true });
    loftCurve(m, [0, yBase + 0.03, z + 0.17], [0, yBase - 0.08, z + 0.14], [0, yBase - 0.15, z + 0.09], 4, 0.045, 0.035, 0.035, 0.03, steel, { segs: 5, round: true });
  };
  // a raked pistol grip from the underside of the receiver, with checkering ribs on the backstrap
  const addGrip = (z, c = polymer, yTop = -0.12, rakeZ = -0.22, lenY = 0.62) => {
    const p0 = [0, yTop + 0.06, z + 0.02], p1 = [0, yTop - lenY * 0.52, z + rakeZ * 0.45], p2 = [0, yTop - lenY, z + rakeZ];
    loftCurve(m, p0, p1, p2, 6, 0.23, 0.25, 0.31, 0.34, c, { segs: 8, tipCol: shade(c, 0.65) });
    const ang = Math.atan2(-(p2[2] - p0[2]), -(p2[1] - p0[1]));
    for (let k = 1; k <= 4; k++) {
      const t = k / 5, u = 1 - t, gy = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1], gz = u * u * p0[2] + 2 * u * t * p1[2] + t * t * p2[2];
      const d = lerp(0.31, 0.34, t) / 2;
      m.box(0, gy - 0.017, gz - d + 0.01, 0.235, 0.034, 0.04, shade(c, 1.28), { rx: ang });
    }
  };
  // Picatinny rail: a base sunk into the top at yTop, cross-slots on it
  const addRail = (z0, z1, yTop, w = 0.16) => {
    m.box(0, yTop - 0.03, (z0 + z1) / 2, w, 0.07, z1 - z0, dark);
    for (let z = z0 + 0.07; z < z1 - 0.04; z += 0.14) m.box(0, yTop + 0.03, z, w * 1.04, 0.035, 0.06, metal);
  };
  // rear sight (base and twin wings) sitting at yRear; front blade standing from yFront up to yRear + postH
  const addSights = (zr, zf, yRear, postH = 0.22, yFront = yRear, glowCol = '#E8F04A') => {
    m.box(0, yRear - 0.03, zr, 0.16, 0.12, 0.12, dark);
    for (const s of [1, -1]) m.box(s * 0.055, yRear + 0.08, zr, 0.035, 0.09, 0.07, dark);
    const top = yRear + postH;
    m.box(0, yFront - 0.03, zf, 0.08, 0.06, 0.1, dark);                    // the blade's foot, sunk into what it stands on
    m.box(0, yFront, zf, 0.055, top - yFront, 0.07, dark);
    m.sph(0, top - 0.005, zf, 0.05, 0.05, 0.05, glowCol, { emi: 1.2, tiny: true });
  };
  // barrel (and an optional muzzle brake) from z0 forward
  const addBarrel = (z0, len, yAxis = 0.08, d = 0.12, c = dark, withBrake = true) => {
    m.cyl(0, yAxis, z0 + len / 2, d, len, c, { axis: 'z', seg: 12 });
    if (withBrake) {
      const zb = z0 + len + 0.12;
      m.cyl(0, yAxis, zb, d * 1.45, 0.32, metal, { axis: 'z', seg: 12 });
      for (const k of [-0.06, 0.06]) m.cyl(0, yAxis, zb + k, d * 1.52, 0.04, dark, { axis: 'z', seg: 12 });
    }
  };
  // a scope on two rings, each ring on a post that stands on the rail
  const addScope = (zMid, yRail, tubeY, len = 1.35, tubeR = 0.12) => {
    for (const dz of [-len * 0.26, len * 0.26]) {
      const zr = zMid + dz;
      m.box(0, yRail - 0.02, zr, 0.15, tubeY - yRail + 0.02, 0.12, steel);
      m.cyl(0, tubeY, zr, tubeR * 2.3, 0.11, metal, { axis: 'z', seg: 14 });
    }
    m.cyl(0, tubeY, zMid, tubeR * 2, len, dark, { axis: 'z', seg: 14 });
    // objective bell and eyepiece as smooth flares on the tube
    revolve(m, [0, tubeY, zMid + len * 0.3], [0, 0, 1], [[0, tubeR * 0.98], [len * 0.12, tubeR * 1.42], [len * 0.25, tubeR * 1.42], [len * 0.25, tubeR * 1.1], [len * 0.25, 0]], (i) => i === 3 ? [hex('#7FB6DE'), 0.7] : dark, { seg: 16, smooth: false });
    revolve(m, [0, tubeY, zMid - len * 0.3], [0, 0, -1], [[0, tubeR * 0.98], [len * 0.08, tubeR * 1.25], [len * 0.22, tubeR * 1.25], [len * 0.22, tubeR * 0.8], [len * 0.22, 0]], (i) => i === 3 ? [hex('#24384A'), 0.3] : dark, { seg: 16 });
    m.cyl(0, tubeY + tubeR * 0.7, zMid, 0.1, tubeR * 0.85, steel, { seg: 10 });            // elevation turret
    m.cyl(tubeR * 1.05, tubeY, zMid, 0.1, tubeR * 0.7, steel, { axis: 'x', seg: 10 });      // windage turret
  };
  // a bipod: a clamp round the barrel / handguard, two splayed legs from the clamp, rubber feet on the leg ends
  const addBipod = (zMount, yUnder, legLen = 0.58, spread = 0.36) => {
    m.box(0, yUnder - 0.04, zMount, 0.22, 0.16, 0.16, dark);
    for (const sx of [-1, 1]) {
      const top = [sx * 0.07, yUnder + 0.02, zMount], bot = [sx * spread, yUnder - legLen, zMount + 0.08];
      rod(m, top, bot, 0.025, dark, { seg: 8 });
      m.sph(bot[0], bot[1], bot[2], 0.075, 0.06, 0.075, steel, { lo: true });
    }
  };

  switch (key) {
    case 'pistol': {
      // P-9: polymer frame, a rounded slide over it with serrations, sights, trigger, grip, magazine base
      loftZ(m, [{ z: -0.14, y: -0.04, w: 0.23, h: 0.18, bevel: 0.35 }, { z: 0.32, y: -0.04, w: 0.24, h: 0.19, bevel: 0.35 }, { z: 0.82, y: -0.05, w: 0.22, h: 0.17, bevel: 0.3 }], polymer, { topCol: '#3E434B', botCol: dark });
      loftZ(m, [{ z: -0.16, y: 0.13, w: 0.26, h: 0.25, bevel: 0.42 }, { z: 0.4, y: 0.13, w: 0.26, h: 0.25, bevel: 0.42 }, { z: 0.84, y: 0.125, w: 0.25, h: 0.23, bevel: 0.45 }], metal, { topCol: steel, botCol: dark });
      for (let k = 0; k < 5; k++) m.box(0, 0.035, -0.11 + k * 0.065, 0.27, 0.19, 0.022, dark);   // serrations, flush with the slide sides
      m.box(0.125, 0.12, 0.42, 0.02, 0.09, 0.22, dark);                     // ejection port
      m.cyl(0, 0.11, 0.85, 0.095, 0.06, dark, { axis: 'z', seg: 12 });     // muzzle
      m.box(0, -0.14, 0.68, 0.17, 0.06, 0.26, dark);                       // under rail
      m.box(0, 0.22, -0.14, 0.07, 0.09, 0.08, dark, { rx: -0.25 });        // hammer
      addSights(-0.08, 0.76, 0.24, 0.11, 0.235);
      addTriggerGroup(0.08, -0.11);
      addGrip(-0.02, polymer, -0.11, -0.2, 0.66);
      m.box(0, -0.81, -0.22, 0.255, 0.07, 0.35, dark, { rx: -0.2 });      // magazine base
      break;
    }
    case 'smg': {
      // MP-9: compact receiver, top cover and rail, fore grip, curved magazine, suppressor, folding wire stock
      loftZ(m, [{ z: -0.28, y: 0.02, w: 0.28, h: 0.36, bevel: 0.35 }, { z: 0.35, y: 0.02, w: 0.3, h: 0.38, bevel: 0.35 }, { z: 0.98, y: 0.03, w: 0.28, h: 0.34, bevel: 0.38 }], metal, { topCol: '#3A3F47', botCol: dark });
      loftZ(m, [{ z: -0.24, y: 0.21, w: 0.25, h: 0.08, bevel: 0.4 }, { z: 0.94, y: 0.21, w: 0.25, h: 0.08, bevel: 0.4 }], polymer);   // top cover
      addRail(-0.12, 0.88, 0.26, 0.16);
      addSights(-0.08, 0.86, 0.29, 0.14);
      m.box(0.14, 0.02, 0.35, 0.025, 0.13, 0.32, dark);                    // ejection port
      m.box(-0.165, 0.09, 0.68, 0.06, 0.06, 0.28, steel);                  // charging handle
      m.box(0.15, -0.08, 0.05, 0.03, 0.06, 0.1, '#D9443A');                // selector
      loftCurve(m, [0, -0.08, 0.88], [0, -0.28, 0.94], [0, -0.44, 1.0], 5, 0.14, 0.12, 0.16, 0.14, dark, { segs: 6 });   // fore grip
      loftCurve(m, [0, -0.08, 0.52], [0, -0.48, 0.56], [0, -0.8, 0.62], 5, 0.19, 0.2, 0.25, 0.26, dark, { segs: 6, tipCol: metal });   // magazine
      addTriggerGroup(0.1, -0.15);
      addGrip(-0.05, dark, -0.15, -0.22, 0.58);
      addBarrel(0.9, 0.42, 0.08, 0.12, dark, false);
      m.cyl(0, 0.08, 1.48, 0.22, 0.52, dark, { axis: 'z', seg: 14 });      // suppressor
      for (let k = 0; k < 4; k++) m.cyl(0, 0.08, 1.3 + k * 0.12, 0.236, 0.03, steel, { axis: 'z', seg: 14 });
      for (const dy of [0.04, -0.08]) m.box(0, dy, -0.58, 0.075, 0.075, 0.66, steel);   // stock struts, into the receiver's back
      m.box(0, -0.12, -0.9, 0.11, 0.38, 0.1, dark);                         // butt plate
      break;
    }
    case 'shotgun': {
      // Pump-12: receiver, long barrel over a magazine tube, ribbed wood pump, vent rib and bead, wood stock, saddle shells
      loftZ(m, [{ z: -0.35, y: -0.02, w: 0.29, h: 0.4, bevel: 0.36 }, { z: 0.15, y: -0.02, w: 0.3, h: 0.42, bevel: 0.36 }, { z: 0.66, y: -0.02, w: 0.29, h: 0.4, bevel: 0.36 }], metal, { topCol: steel, botCol: dark });
      m.box(0.14, 0.0, 0.22, 0.025, 0.17, 0.38, dark);                     // loading port
      addBarrel(0.6, 2.19, 0.1, 0.16, metal, false);
      m.cyl(0, 0.1, 2.77, 0.2, 0.1, dark, { axis: 'z', seg: 12 });         // muzzle ring
      m.cyl(0, -0.11, 1.55, 0.145, 1.94, dark, { axis: 'z', seg: 12 });    // magazine tube, from inside the receiver
      m.box(0, -0.13, 2.5, 0.08, 0.27, 0.1, dark);                          // barrel band joining the tube to the barrel
      loftZ(m, [{ z: 0.84, y: -0.11, w: 0.3, h: 0.28, bevel: 0.42 }, { z: 1.26, y: -0.11, w: 0.32, h: 0.3, bevel: 0.42 }, { z: 1.68, y: -0.11, w: 0.3, h: 0.28, bevel: 0.42 }], wood, { topCol: mix(wood, '#FFFFFF', 0.12), botCol: shade(wood, 0.72) });
      for (let k = 0; k < 6; k++) { const z = 0.92 + k * 0.145, w = lerp(0.305, 0.325, 1 - Math.abs(z - 1.26) / 0.42); m.box(0, -0.258, z, w, 0.296, 0.03, shade(wood, 0.68)); }   // pump grooves
      m.box(0, 0.17, 1.66, 0.055, 0.05, 2.0, dark);                         // vent rib along the barrel top
      m.sph(0, 0.23, 2.62, 0.055, 0.055, 0.055, '#F0C53A', { emi: 1.0, tiny: true });   // bead
      addTriggerGroup(0.0, -0.14);
      addGrip(-0.14, wood, -0.14, -0.26, 0.56);
      loftZ(m, [{ z: -0.3, y: -0.06, w: 0.27, h: 0.36, bevel: 0.38 }, { z: -0.82, y: -0.14, w: 0.26, h: 0.42, bevel: 0.38 }, { z: -1.32, y: -0.22, w: 0.28, h: 0.54, bevel: 0.35 }], wood, { topCol: mix(wood, '#FFFFFF', 0.12), botCol: shade(wood, 0.72) });
      m.box(0, -0.5, -1.38, 0.29, 0.56, 0.08, dark);                        // recoil pad
      for (let k = 0; k < 4; k++) m.cyl(0.15, -0.06, -0.12 + k * 0.15, 0.09, 0.06, '#C9473B', { axis: 'x', seg: 10 });   // side-saddle shells
      m.box(0, -0.21, 2.32, 0.05, 0.06, 0.05, steel);                       // sling swivels
      m.box(0, -0.5, -1.2, 0.05, 0.06, 0.05, steel);
      break;
    }
    case 'rifle': {
      // M4: tan lower and upper, rail, red-dot, quad handguard, front sight, vertical grip, brake, curved magazine, stock
      loftZ(m, [{ z: -0.24, y: -0.05, w: 0.29, h: 0.34, bevel: 0.32 }, { z: 0.32, y: -0.05, w: 0.3, h: 0.36, bevel: 0.32 }, { z: 0.85, y: -0.05, w: 0.29, h: 0.34, bevel: 0.32 }], tan, { topCol: shade(tan, 1.12), botCol: shade(tan, 0.75) });
      loftZ(m, [{ z: -0.26, y: 0.17, w: 0.27, h: 0.19, bevel: 0.35 }, { z: 0.4, y: 0.17, w: 0.28, h: 0.2, bevel: 0.35 }, { z: 1.02, y: 0.17, w: 0.27, h: 0.19, bevel: 0.35 }], tan, { topCol: shade(tan, 1.12), botCol: shade(tan, 0.75) });
      m.box(0.13, 0.08, 0.35, 0.025, 0.13, 0.38, dark);                     // ejection port
      m.cyl(0.15, 0.13, 0.1, 0.11, 0.08, dark, { axis: 'x', seg: 10 });     // forward assist
      m.box(0, 0.22, -0.32, 0.21, 0.05, 0.16, dark);                        // charging handle
      m.box(0.145, -0.04, 0.05, 0.03, 0.06, 0.1, '#D9443A');               // selector
      addRail(-0.2, 1.02, 0.28, 0.16);
      // red-dot sight: a riser on the rail, an open window (you look through it when aiming), a red reticle in it
      m.box(0, 0.3, 0.25, 0.16, 0.08, 0.28, dark);
      m.box(0, 0.37, 0.25, 0.19, 0.035, 0.3, dark);
      for (const sx of [1, -1]) m.box(sx * 0.0825, 0.37, 0.25, 0.025, 0.2, 0.3, dark);
      m.box(0, 0.54, 0.25, 0.19, 0.03, 0.3, dark);
      m.box(0, 0.4, 0.385, 0.005, 0.14, 0.004, '#E8473A', { emi: 1.6 });
      m.box(0, 0.469, 0.385, 0.14, 0.004, 0.004, '#E8473A', { emi: 1.6 });
      m.sph(0, 0.47, 0.385, 0.016, 0.016, 0.01, '#FF5A4A', { emi: 2, tiny: true });
      loftZ(m, [{ z: 0.98, y: 0.08, w: 0.3, h: 0.31, bevel: 0.36 }, { z: 1.45, y: 0.08, w: 0.29, h: 0.3, bevel: 0.36 }, { z: 1.9, y: 0.08, w: 0.28, h: 0.29, bevel: 0.36 }], '#8A7A5A', { topCol: '#9D8C6B', botCol: '#6C5E44' });
      for (let k = 0; k < 4; k++) m.box(0.138, 0.04, 1.14 + k * 0.21, 0.02, 0.09, 0.11, dark);   // handguard vents
      m.box(0, 0.2, 1.78, 0.055, 0.22, 0.065, dark);                        // front sight post, standing on the handguard
      loftCurve(m, [0, 0.0, 1.22], [0, -0.2, 1.25], [0, -0.34, 1.28], 4, 0.13, 0.11, 0.15, 0.13, dark, { segs: 6 });   // vertical grip
      addBarrel(1.84, 0.5, 0.09, 0.125, dark, true);
      loftCurve(m, [0, -0.12, 0.46], [0, -0.5, 0.54], [0, -0.78, 0.65], 5, 0.21, 0.21, 0.28, 0.29, dark, { segs: 6, tipCol: steel });   // magazine
      addTriggerGroup(0.0, -0.15);
      addGrip(-0.12, dark, -0.15, -0.22, 0.6);
      m.cyl(0, 0.05, -0.5, 0.135, 0.6, dark, { axis: 'z', seg: 12 });      // buffer tube, out of the receiver's back
      loftZ(m, [{ z: -0.68, y: -0.02, w: 0.24, h: 0.36, bevel: 0.35 }, { z: -0.96, y: -0.03, w: 0.26, h: 0.42, bevel: 0.35 }, { z: -1.2, y: -0.04, w: 0.26, h: 0.44, bevel: 0.35 }], tan, { topCol: shade(tan, 1.1), botCol: shade(tan, 0.75) });
      m.box(0, -0.265, -1.23, 0.27, 0.45, 0.06, dark);                      // butt pad
      break;
    }
    case 'dmr': {
      // Ranger: OD receiver, rail and scope, long handguard with slots, barrel and brake, bipod, magazine, cheek-rest stock
      loftZ(m, [{ z: -0.34, y: -0.05, w: 0.29, h: 0.36, bevel: 0.34 }, { z: 0.35, y: -0.05, w: 0.3, h: 0.38, bevel: 0.34 }, { z: 1.08, y: -0.05, w: 0.29, h: 0.36, bevel: 0.34 }], od, { topCol: shade(od, 1.15), botCol: shade(od, 0.72) });
      loftZ(m, [{ z: -0.36, y: 0.16, w: 0.26, h: 0.12, bevel: 0.35 }, { z: 0.4, y: 0.16, w: 0.27, h: 0.12, bevel: 0.35 }, { z: 1.12, y: 0.16, w: 0.26, h: 0.12, bevel: 0.35 }], od, { topCol: shade(od, 1.15), botCol: shade(od, 0.72) });
      m.box(0.14, 0.04, 0.35, 0.025, 0.11, 0.38, dark);                     // ejection port
      m.box(0.2, 0.08, 0.05, 0.14, 0.055, 0.055, steel);                    // bolt handle
      addRail(-0.3, 1.1, 0.23, 0.16);
      addScope(0.35, 0.26, 0.62, 1.48, 0.115);
      loftZ(m, [{ z: 1.06, y: 0.06, w: 0.28, h: 0.29, bevel: 0.38 }, { z: 1.6, y: 0.06, w: 0.27, h: 0.28, bevel: 0.38 }, { z: 2.12, y: 0.06, w: 0.26, h: 0.27, bevel: 0.38 }], od, { topCol: shade(od, 1.15), botCol: shade(od, 0.72) });
      for (let k = 0; k < 5; k++) m.box(-0.135, 0.01, 1.2 + k * 0.2, 0.02, 0.11, 0.09, dark);   // cooling slots
      addBarrel(2.08, 1.24, 0.08, 0.12, dark, true);
      addBipod(1.92, -0.06, 0.56, 0.24);
      loftCurve(m, [0, -0.1, 0.52], [0, -0.44, 0.54], [0, -0.7, 0.57], 4, 0.21, 0.21, 0.3, 0.31, dark, { segs: 6, tipCol: steel });   // magazine
      addTriggerGroup(0.0, -0.15);
      addGrip(-0.12, dark, -0.15, -0.26, 0.6);
      loftZ(m, [{ z: -0.32, y: -0.06, w: 0.27, h: 0.38, bevel: 0.36 }, { z: -0.82, y: -0.1, w: 0.28, h: 0.48, bevel: 0.36 }, { z: -1.34, y: -0.14, w: 0.29, h: 0.56, bevel: 0.36 }], od, { topCol: shade(od, 1.15), botCol: shade(od, 0.72) });
      m.box(0, 0.1, -0.78, 0.22, 0.1, 0.48, dark);                          // cheek riser, sitting into the stock's comb
      m.box(0, -0.43, -1.38, 0.3, 0.58, 0.08, dark);                        // butt pad
      break;
    }
    case 'lmg': {
      // Hangar Saw: heavy receiver, feed cover, rail, sights, perforated heat shield, carry handle, barrel and flash
      // hider, side ammo box with a belt into the receiver, bipod, stock
      loftZ(m, [{ z: -0.42, y: -0.05, w: 0.4, h: 0.48, bevel: 0.34 }, { z: 0.35, y: -0.05, w: 0.42, h: 0.5, bevel: 0.34 }, { z: 1.12, y: -0.05, w: 0.4, h: 0.48, bevel: 0.34 }], '#3A3F46', { topCol: steel, botCol: dark });
      loftZ(m, [{ z: -0.28, y: 0.22, w: 0.38, h: 0.13, bevel: 0.38 }, { z: 0.16, y: 0.22, w: 0.39, h: 0.13, bevel: 0.38 }, { z: 0.6, y: 0.22, w: 0.38, h: 0.13, bevel: 0.38 }], metal, { topCol: steel, botCol: dark });
      m.box(0, 0.25, -0.24, 0.3, 0.06, 0.14, dark);                         // cover latch
      addRail(0.65, 1.1, 0.21, 0.16);
      addSights(-0.22, 2.6, 0.27, 0.2, 0.15);
      loftZ(m, [{ z: 1.08, y: -0.05, w: 0.35, h: 0.36, bevel: 0.38 }, { z: 1.5, y: -0.05, w: 0.35, h: 0.36, bevel: 0.38 }, { z: 1.92, y: -0.05, w: 0.34, h: 0.35, bevel: 0.38 }], dark, { topCol: metal, botCol: '#121316' });
      for (let k = 0; k < 5; k++) m.cyl(0.17, -0.05, 1.16 + k * 0.17, 0.095, 0.03, steel, { axis: 'x', seg: 10 });   // heat-shield holes
      loftCurve(m, [0, 0.08, 1.08], [0, 0.42, 1.3], [0, 0.08, 1.52], 5, 0.075, 0.075, 0.08, 0.08, dark, { segs: 6, round: true });   // carry handle
      addBarrel(1.86, 0.92, 0.08, 0.16, dark, false);
      m.cyl(0, 0.08, 2.86, 0.22, 0.28, steel, { axis: 'z', seg: 12 });     // flash hider
      // ammo box hanging off the right side, its lid lip on the receiver, the belt climbing into the feed tray
      loftZ(m, [{ z: -0.04, y: -0.5, w: 0.4, h: 0.56, bevel: 0.32, x: 0.36 }, { z: 0.3, y: -0.5, w: 0.41, h: 0.57, bevel: 0.32, x: 0.36 }, { z: 0.64, y: -0.5, w: 0.4, h: 0.56, bevel: 0.32, x: 0.36 }], '#5A5030', { topCol: '#6C603A', botCol: '#3F3821' });
      m.box(0.32, -0.25, 0.3, 0.42, 0.05, 0.7, '#4A4228');
      for (let k = 0; k < 6; k++) m.box(0.24, -0.22 + k * 0.05, 0.25 + k * 0.012, 0.15, 0.04, 0.09, '#C9A54A');
      addTriggerGroup(0.0, -0.2);
      addGrip(-0.12, dark, -0.2, -0.22, 0.62);
      addBipod(2.25, 0.02, 0.72, 0.36);
      loftZ(m, [{ z: -0.4, y: -0.1, w: 0.31, h: 0.46, bevel: 0.35 }, { z: -0.82, y: -0.12, w: 0.32, h: 0.5, bevel: 0.35 }, { z: -1.2, y: -0.13, w: 0.32, h: 0.52, bevel: 0.35 }], '#3A3F46', { topCol: steel, botCol: dark });
      m.box(0, -0.42, -1.23, 0.34, 0.56, 0.08, dark);                       // butt pad
      break;
    }
  }
  return m;
}
