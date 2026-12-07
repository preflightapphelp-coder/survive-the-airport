// The story airliner ("Meadowfield Air"): one model used both in the opening cutscene and parked at the east apron gate.
// Built in its own frame at final size: origin on the ground under the wing box, nose toward +z, its right side is -x.
// Parts: shell (fuselage skin, hidden while the camera is inside), rest (wings, engines, tail, gear), cabin (the
// interior: floor, walls with real window openings, bins, seats, galleys), the two doors and the evacuation slide.
import { MB, shade } from '../engine/mesh.js';

export const AIR = {
  R: 3.6, FY: 5.3, FLOOR: 3.3, CEIL: 8.1, WALL: 3.15,
  rows: Array.from({ length: 13 }, (_, i) => 12.2 - 2.2 * i),         // seat row z (row 0 at the front)
  seatX: [-2.45, -1.35, 1.35, 2.45],                                   // right window, right aisle, left aisle, left window
  frontDoor: { side: 1, z0: 14, z1: 16.2 },                            // left side (+x), forward
  rearDoor: { side: -1, z0: -18.6, z1: -16.4 },                        // right side (-x), aft: the slide goes out here
  mySeat: { x: -2.45, row: 10 },
  slideEnd: [-15.2, 0, -17.5],                                        // where the slide meets the ramp (local)
};
export const LIVERY = { body: '#F4F3EE', blue: '#2C5F9E', gold: '#E0B23A', glass: '#2E4562' };

export function buildAirliner() {
  const { R, FY, FLOOR, CEIL, WALL } = AIR, W = LIVERY.body;
  const shell = new MB(), rest = new MB(), cabin = new MB(), doorF = new MB(), doorR = new MB(), slide = new MB();
  // ---------------- shell
  shell.cyl(0, FY, -1, R * 2, 38, W, { axis: 'z', seg: 20 });
  shell.sph(0, FY - 0.15, 18, R * 2, R * 1.92, 14, W);
  shell.cyl(0, FY + 0.35, -26, R * 1.94, 12, W, { axis: 'z', top: 0.22, ry: Math.PI, seg: 20 });
  for (const sx of [-1, 1]) {
    shell.box(sx * 1.05, FY + 1.35, 22.2, 1.3, 0.6, 1.2, LIVERY.glass, { ry: sx * 0.5, rx: -0.4, emi: 0.25 });   // cockpit windows
    const x = sx * (R - 0.02);
    for (const z of AIR.rows) shell.box(x, FY + 0.15, z, 0.1, 0.9, 0.7, LIVERY.glass, { emi: 0.45 });
    shell.box(x * 1.002, FY - 1.25, -1, 0.05, 0.42, 40, LIVERY.blue);                                         // cheatline
    shell.box(x * 1.003, FY - 0.86, -1, 0.04, 0.12, 40, LIVERY.gold);
    for (const zc of [15.1, -17.5]) {   // door outlines both sides
      shell.box(x * 1.004, FLOOR + 1.9, zc - 1.1, 0.06, 3.9, 0.1, '#B5B8BE'); shell.box(x * 1.004, FLOOR + 1.9, zc + 1.1, 0.06, 3.9, 0.1, '#B5B8BE');
      shell.box(x * 1.004, FLOOR + 5.75, zc, 0.06, 0.1, 2.3, '#B5B8BE');
    }
  }
  shell.box(0, FY - R * 0.96, -1, R * 1.1, 0.3, 36, '#C8CBD1');   // belly
  // ---------------- rest: wings, engines, tail, gear, lights
  const wingCol = '#E2E3E0';
  for (const sd of [-1, 1]) {
    rest.box(sd * 12.3, 2.75, -1.8, 23, 0.75, 7.9, wingCol, { ry: sd * 0.42, rz: sd * 0.06 });
    rest.box(sd * 12.0, 2.62, -6.0, 18, 0.32, 1.6, '#C9CBCF', { ry: sd * 0.42, rz: sd * 0.06 });   // flaps
    rest.box(sd * 22.6, 3.6, -10.3, 0.35, 2.4, 2.0, LIVERY.blue, { ry: sd * 0.42, rx: -0.3 });   // winglets
    rest.sph(sd * 22.8, 3.5, -10.0, 0.4, 0.4, 0.4, sd > 0 ? '#FF3B3B' : '#2DE36A', { emi: 1.6, lo: true });   // nav lights (left red, right green)
    const ex = sd * 10.1;
    rest.cyl(ex, 2.25, 3.4, 3.7, 7.6, '#E8E8E4', { axis: 'z', seg: 14 });
    rest.cyl(ex, 2.25, 7.25, 3.3, 0.2, '#22252A', { axis: 'z', seg: 14 });
    rest.cone(ex, 2.25, 7.1, 0.9, 0.7, '#C9CBCF', { rx: Math.PI / 2, seg: 8 });
    rest.cyl(ex, 2.25, 5.6, 3.74, 0.6, LIVERY.blue, { axis: 'z', seg: 14 });
    rest.cyl(ex, 2.25, -0.9, 2.4, 1.2, '#8E9298', { axis: 'z', seg: 12, top: 0.7, ry: Math.PI });
    rest.box(ex, 3.0, 2.2, 0.6, 1.0, 5.4, '#D9D9D4');   // pylon
    rest.cyl(sd * 2.9, 0.75, -2.6, 1.5, 0.7, '#1A1B1E', { axis: 'x', seg: 12 }); rest.cyl(sd * 2.2, 0.75, -2.6, 1.5, 0.7, '#1A1B1E', { axis: 'x', seg: 12 });   // main gear
    rest.box(sd * 2.55, 0.75, -2.6, 0.35, FY - R - 0.4, 0.35, '#9AA0A6');
    rest.box(sd * 9.6, FY + 0.5, -27.2, 11, 0.5, 4.2, W, { ry: sd * 0.5 });   // stabilisers
  }
  rest.cyl(0, 0.55, 17.2, 1.1, 0.9, '#1A1B1E', { axis: 'x', seg: 10 }); rest.box(0, 0.55, 17.2, 0.3, FY - R - 0.5, 0.3, '#9AA0A6');   // nose gear
  rest.box(0, FY + 2.6, -24.5, 0.9, 11.5, 7.2, LIVERY.blue, { rx: -0.55 });                        // fin
  rest.box(0, FY + 9.6, -30.4, 0.95, 1.6, 3.2, LIVERY.gold, { rx: -0.55 });
  rest.cyl(0.5, FY + 6.2, -27.2, 2.6, 0.06, W, { axis: 'x', seg: 12 }); rest.cyl(-0.5, FY + 6.2, -27.2, 2.6, 0.06, W, { axis: 'x', seg: 12 });   // tail roundel
  rest.cyl(0.52, FY + 6.2, -27.2, 1.5, 0.06, LIVERY.gold, { axis: 'x', seg: 10 }); rest.cyl(-0.52, FY + 6.2, -27.2, 1.5, 0.06, LIVERY.gold, { axis: 'x', seg: 10 });
  rest.sph(0, FY + R, -2, 0.45, 0.3, 0.45, '#FF4A3A', { emi: 2, lo: true }); rest.sph(0, FY - R - 0.05, -2, 0.45, 0.3, 0.45, '#FF4A3A', { emi: 2, lo: true });

  // ---------------- cabin
  const carpet = '#36405A', wallC = '#E6E2D8', binC = '#ECEAE4', seatC = '#2B3A5C', seatHi = '#E8E6DE', dark = '#30333A';
  const e = (c, k = 0.32) => ({ emi: k });
  cabin.box(0, FLOOR - 0.3, -1.2, WALL * 2 + 0.3, 0.3, 37.2, carpet);
  cabin.box(0, FLOOR, -1.2, 1.3, 0.02, 36.6, '#46526E');
  for (let z = -18.8; z < 16.5; z += 1.5) for (const x of [-0.72, 0.72]) cabin.box(x, FLOOR, z, 0.12, 0.05, 0.3, '#C8FFD8', { emi: 1.3 });   // floor path lights
  cabin.box(0, CEIL, -1.2, WALL * 2 + 0.3, 0.2, 37.2, wallC, e(0, 0.18));
  for (const sx of [-1, 1]) cabin.box(sx * 1.4, CEIL - 0.08, -1.2, 0.25, 0.08, 35, '#FFE2B0', { emi: 1.3 });   // light strips
  // side walls with window openings and door openings
  const winHalf = 0.42, wy0 = FY - 0.25, wy1 = FY + 0.75;
  for (const sx of [-1, 1]) {
    const x = sx * (WALL + 0.08), door = sx === AIR.frontDoor.side ? AIR.frontDoor : AIR.rearDoor;
    const z0 = -19.6, z1 = 17.0;
    const pieces = [[z0, door.z0], [door.z1, z1]];
    for (const [a, b] of pieces) {
      cabin.box(x, FLOOR, (a + b) / 2, 0.16, wy0 - FLOOR, b - a, wallC, e());
      cabin.box(x, wy1, (a + b) / 2, 0.16, CEIL - wy1, b - a, wallC, e());
      // pillars between window openings
      const wins = AIR.rows.filter(z => z - winHalf > a && z + winHalf < b).sort((p, q) => p - q);
      let s = a;
      for (const z of wins) {
        cabin.box(x, wy0, (s + z - winHalf) / 2, 0.16, wy1 - wy0, z - winHalf - s, wallC, e());
        cabin.box(x - sx * 0.05, wy0 - 0.06, z, 0.12, 0.08, winHalf * 2 + 0.1, '#BDB8AC');   // bezel
        cabin.box(x - sx * 0.05, wy1 - 0.02, z, 0.12, 0.08, winHalf * 2 + 0.1, '#BDB8AC');
        if ((Math.round(z * 10) % 3) === 0) cabin.box(x - sx * 0.04, wy1 - 0.42, z, 0.06, 0.4, winHalf * 2, '#D8D4CA');   // half-pulled shade
        s = z + winHalf;
      }
      cabin.box(x, wy0, (s + b) / 2, 0.16, wy1 - wy0, b - s, wallC, e());
    }
    // door frame on the inside, plus the "door" panels (drawn separately so they can open)
    cabin.box(x - sx * 0.1, FLOOR, door.z0 - 0.1, 0.2, 4.0, 0.2, '#9AA0A6'); cabin.box(x - sx * 0.1, FLOOR, door.z1 + 0.1, 0.2, 4.0, 0.2, '#9AA0A6');
    cabin.box(x - sx * 0.1, FLOOR + 4.0, (door.z0 + door.z1) / 2, 0.2, 0.2, door.z1 - door.z0 + 0.4, '#9AA0A6');
    cabin.box(x - sx * 0.1, FLOOR + 4.2, (door.z0 + door.z1) / 2, 0.2, CEIL - FLOOR - 4.2, door.z1 - door.z0, wallC, e());
    // overhead bins
    cabin.box(sx * 2.35, CEIL - 1.15, -1.2, 1.7, 1.15, 33.5, binC, e(0, 0.16));
    cabin.box(sx * 1.48, CEIL - 1.2, -1.2, 0.08, 1.1, 33.5, '#D8D5CD');
    for (let z = -17.4; z < 15.6; z += 2.2) cabin.box(sx * 1.45, CEIL - 1.2, z, 0.06, 1.1, 0.05, '#A9A69E');
    for (const z of AIR.rows) for (const dx of [0.3, 0.75]) cabin.box(sx * (1.5 + dx), CEIL - 1.24, z, 0.14, 0.06, 0.14, '#FFF2C8', { emi: 1.1 });   // reading lights
  }
  // bulkheads: front galley with the cockpit door, rear galley with carts and a lavatory
  cabin.box(0, FLOOR, 17.1, WALL * 2 + 0.3, CEIL - FLOOR, 0.25, '#D8D4CA', e());
  cabin.box(0, FLOOR, 16.95, 1.4, 4.1, 0.1, '#5A6068'); cabin.box(0.4, FLOOR + 2.0, 16.88, 0.2, 0.2, 0.06, '#C9A54A');
  cabin.box(-2.2, FLOOR, 16.6, 1.8, 2.3, 0.8, '#B9BEC4'); cabin.box(-2.2, FLOOR + 2.3, 16.6, 1.9, 0.08, 0.9, '#8A8F96');
  cabin.box(0, FLOOR, -19.75, WALL * 2 + 0.3, CEIL - FLOOR, 0.25, '#D8D4CA', e());
  for (const x of [0.2, 1.1]) { cabin.box(x, FLOOR, -19.2, 0.8, 2.4, 0.9, '#9AA0A6'); cabin.box(x, FLOOR + 1.9, -18.74, 0.6, 0.12, 0.02, '#C9A54A'); }
  cabin.box(2.4, FLOOR, -18.3, 1.5, CEIL - FLOOR, 2.6, '#D8D4CA', e()); cabin.box(1.64, FLOOR, -18.3, 0.04, 4.0, 1.2, '#B9BEC4');
  cabin.box(1.63, FLOOR + 3.3, -18.3, 0.04, 0.3, 0.6, '#3A8C4A', { emi: 0.9 });   // "vacant"
  cabin.box(-1.6, CEIL - 0.6, -19.55, 1.2, 0.4, 0.06, '#2DE36A', { emi: 1.3 });   // EXIT sign over the rear right door
  cabin.box(1.6, CEIL - 0.6, 16.95, 1.2, 0.4, 0.06, '#2DE36A', { emi: 1.3 });
  // seats
  for (const z of AIR.rows) for (const x of AIR.seatX) {
    cabin.box(x, FLOOR, z, 0.9, 0.85, 0.85, dark);
    cabin.box(x, FLOOR + 0.85, z, 1.05, 0.38, 1.05, seatC, { emi: 0.12 });
    cabin.box(x, FLOOR + 1.05, z - 0.58, 1.05, 1.42, 0.3, seatC, { rx: -0.12, emi: 0.12 });
    cabin.box(x, FLOOR + 2.15, z - 0.52, 1.0, 0.32, 0.36, seatHi, { rx: -0.12 });
    cabin.box(x, FLOOR + 1.6, z - 0.78, 0.5, 0.32, 0.05, '#1E2A40', { emi: 0.6, rx: -0.12 });   // seatback screen
    cabin.box(x, FLOOR + 1.12, z - 0.74, 0.8, 0.5, 0.03, '#26324A', { rx: -0.12 });            // tray table
    for (const ax of [-0.55, 0.55]) cabin.box(x + ax, FLOOR + 1.2, z + 0.05, 0.1, 0.12, 0.9, '#5A6068');
  }
  // ---------------- doors (local frame at the door opening, panel flush with the skin)
  for (const [mb, d] of [[doorF, AIR.frontDoor], [doorR, AIR.rearDoor]]) {
    const x = d.side * (R - 0.05), zc = (d.z0 + d.z1) / 2;
    mb.box(x, FLOOR - 0.05, zc, 0.3, 4.1, d.z1 - d.z0 + 0.05, W);
    mb.box(x + d.side * 0.16, FLOOR + 1.4, zc, 0.04, 0.6, 0.5, LIVERY.glass, { emi: 0.3 });
    mb.box(x + d.side * 0.16, FLOOR + 2.3, zc - 0.6, 0.04, 0.25, 0.25, '#9AA0A6');
    mb.box(x - d.side * 0.16, FLOOR + 2.0, zc, 0.04, 0.2, 0.8, '#B53A33');   // red arming lever stripe inside
  }
  // ---------------- evacuation slide (local: starts at the rear door sill, runs out along -x to the ramp)
  const [ex, , ez] = AIR.slideEnd, sx0 = -(R - 0.1), L = Math.hypot(ex - sx0, FLOOR), ang = Math.atan2(FLOOR, sx0 - ex);
  slide.box(0, -0.35, 0, L, 0.35, 2.5, '#F2C230');
  for (const s of [-1, 1]) slide.cyl(0, 0.2, s * 1.35, 0.85, L, '#F5B81E', { axis: 'x', seg: 10 });
  for (let k = 1; k < 5; k++) slide.box(-L / 2 + k * L / 5, 0.0, 0, 0.12, 0.05, 2.5, '#D9A21C');
  slide.cyl(-L / 2 - 0.2, 0.0, 0, 1.1, 2.8, '#F5B81E', { axis: 'z', seg: 10 });
  AIR.slide = { L, ang, x0: sx0, z: ez, cx: (sx0 + ex) / 2, cy: FLOOR / 2 };
  return { shell, rest, cabin, doorF, doorR, slide };
}

// world AABBs for the parked airliner (yaw a multiple of 90°): [x0,z0,x1,z1,h,shoot]
export const AIR_COLLIDERS = [[-3.6, -32, 3.6, 25, 9, true], [-23, -11, 23, 1.5, 4.2, false], [-12, -1, -8.2, 8.5, 4.2, true], [8.2, -1, 12, 8.5, 4.2, true]];
void shade;
