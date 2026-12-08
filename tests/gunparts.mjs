// Build 3g: every gun must be one connected piece (the same check as planeparts.mjs and vehicleparts.mjs: parts that
// share vertices, joined when they touch or pass through each other). Anything not joined to the gun is reported as
// a loose part. It also checks every face's stored normal points outward the way its winding says (bad lighting).
const { gunMesh } = await import(process.env.GUNS || '../js/game/guns.js');
// a face's normal points inward when a short ray from the face along its normal hits the same piece an odd number of
// times (the renderer draws both sides of every face, so lighting depends only on the normals)
function inwardFaces(mb) {
  const P = mb.p, N = mb.n, T = P.length / 9, key = (i) => P.slice(i, i + 3).map(v => Math.round(v * 2000)).join(',');
  const par = Array.from({ length: T }, (_, i) => i), find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
  const seen = new Map();
  for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const kk = key(t * 9 + k * 3); if (seen.has(kk)) par[find(t)] = find(seen.get(kk)); else seen.set(kk, t); }
  const groups = new Map(); for (let t = 0; t < T; t++) { const r = find(t); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(t); }
  const hit = (o, d, t) => {
    const i = t * 9, a = [P[i], P[i + 1], P[i + 2]], e1 = [P[i + 3] - a[0], P[i + 4] - a[1], P[i + 5] - a[2]], e2 = [P[i + 6] - a[0], P[i + 7] - a[1], P[i + 8] - a[2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(det) < 1e-12) return false;
    const f = 1 / det, s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]); if (u < 0 || u > 1) return false;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]); if (v < 0 || u + v > 1) return false;
    return f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) > 1e-6;
  };
  let bad = 0;
  for (const tris of groups.values()) {
    if (tris.length < 8) continue;   // tiny bits (a sight dot) can't be judged this way
    let inw = 0;
    for (const t of tris) {
      const i = t * 9, c = [0, 1, 2].map(k => (P[i + k] + P[i + 3 + k] + P[i + 6 + k]) / 3);
      const n = [0, 1, 2].map(k => (N[i + k] + N[i + 3 + k] + N[i + 6 + k]) / 3), l = Math.hypot(...n); if (l < 1e-6) continue;
      const d = n.map(x => x / l), o = c.map((x, k) => x + d[k] * 1e-4);
      let cnt = 0; for (const u of tris) if (u !== t && hit(o, d, u)) cnt++;
      if (cnt % 2) inw++;
    }
    if (inw > tris.length * 0.03) bad += inw;   // a few grazing rays at seams are noise
  }
  return bad;
}

const TOL = 0.03;
const COL = [];
function collect(list) {   // [{ mb, m }] -> flat triangles in one frame
  const P = []; COL.length = 0;
  for (const { mb, m } of list) for (let i = 0; i < mb.p.length; i += 3) { const x = mb.p[i], y = mb.p[i + 1], z = mb.p[i + 2]; COL.push(mb.c.slice(i, i + 3)); P.push(m ? [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]] : [x, y, z]); }
  return P;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function closest(p, a, b, c) {   // closest point on triangle (Ericson)
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap); if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3); return [a[0] + ab[0] * v, a[1] + ab[1] * v, a[2] + ab[2] * v]; }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6); return [a[0] + ac[0] * w, a[1] + ac[1] * w, a[2] + ac[2] * w]; }
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [b[0] + (c[0] - b[0]) * w, b[1] + (c[1] - b[1]) * w, b[2] + (c[2] - b[2]) * w]; }
  const den = 1 / (va + vb + vc), v = vb * den, w = vc * den; return [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w];
}
function segHits(p, q, a, b, c) {   // segment p-q through triangle a-b-c (Moller-Trumbore)
  const d = sub(q, p), e1 = sub(b, a), e2 = sub(c, a), h = cross(d, e2), det = dot(e1, h); if (Math.abs(det) < 1e-12) return false;
  const f = 1 / det, s = sub(p, a), u = f * dot(s, h); if (u < 0 || u > 1) return false;
  const qq = cross(s, e1), v = f * dot(d, qq); if (v < 0 || u + v > 1) return false;
  const t = f * dot(e2, qq); return t >= 0 && t <= 1;
}
function looseParts(P) {
  const nT = P.length / 3, key = (p) => p.map(v => Math.round(v * 1e4)).join(',');
  const par = Array.from({ length: nT }, (_, i) => i), find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
  const seen = new Map();
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) { const kk = key(P[t * 3 + k]); if (seen.has(kk)) uni(t, seen.get(kk)); else seen.set(kk, t); }
  const comps = new Map();
  for (let t = 0; t < nT; t++) { const r = find(t); if (!comps.has(r)) comps.set(r, { tris: [], bb: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] }); const C = comps.get(r); C.tris.push(t); for (let k = 0; k < 3; k++) { const p = P[t * 3 + k]; for (let a = 0; a < 3; a++) { C.bb[a] = Math.min(C.bb[a], p[a]); C.bb[a + 3] = Math.max(C.bb[a + 3], p[a]); } } }
  const L = [...comps.values()]; L.forEach((c, i) => c.i = i);
  const gp = L.map((_, i) => i), gf = (i) => { while (gp[i] !== i) { gp[i] = gp[gp[i]]; i = gp[i]; } return i; }, gu = (a, b) => { a = gf(a); b = gf(b); if (a !== b) gp[a] = b; };
  const inBB = (p, bb, tol) => p[0] >= bb[0] - tol && p[0] <= bb[3] + tol && p[1] >= bb[1] - tol && p[1] <= bb[4] + tol && p[2] >= bb[2] - tol && p[2] <= bb[5] + tol;
  const triBB = (t) => { const a = P[t * 3], b = P[t * 3 + 1], c = P[t * 3 + 2]; return [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2]), Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])]; };
  const bbHit = (a, b, tol) => a[0] <= b[3] + tol && b[0] <= a[3] + tol && a[1] <= b[4] + tol && b[1] <= a[4] + tol && a[2] <= b[5] + tol && b[2] <= a[5] + tol;
  const touch = (A, B) => {
    const tb = B.tris.filter(t => bbHit(triBB(t), A.bb, TOL)), ta = A.tris.filter(t => bbHit(triBB(t), B.bb, TOL));
    if (!tb.length || !ta.length) return false;
    for (const [X, tx, ty] of [[A, ta, tb], [B, tb, ta]]) {
      const pts = []; for (const t of tx) for (let k = 0; k < 3; k++) pts.push(P[t * 3 + k]);
      for (const p of pts) for (const t of ty) { const c = closest(p, P[t * 3], P[t * 3 + 1], P[t * 3 + 2]); if (Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) <= TOL) return true; }
      for (const t of tx) for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) { const p = P[t * 3 + i], q = P[t * 3 + j]; for (const u of ty) if (segHits(p, q, P[u * 3], P[u * 3 + 1], P[u * 3 + 2])) return true; }
    }
    return false;
  };
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { if (gf(i) === gf(j) || !bbHit(L[i].bb, L[j].bb, TOL)) continue; if (touch(L[i], L[j])) gu(i, j); }
  const groups = new Map(); L.forEach((c, i) => { const g = gf(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(c); });
  const G = [...groups.values()].sort((a, b) => b.reduce((s, c) => s + c.tris.length, 0) - a.reduce((s, c) => s + c.tris.length, 0));
  return { parts: L.length, loose: G.slice(1).map(g => { const bb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; let n = 0; for (const c of g) { n += c.tris.length; for (let a = 0; a < 3; a++) { bb[a] = Math.min(bb[a], c.bb[a]); bb[a + 3] = Math.max(bb[a + 3], c.bb[a + 3]); } } const t0 = g[0].tris[0], c = COL[t0 * 3].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join(''); return { tris: n, col: '#' + c, at: [0, 1, 2].map(a => +((bb[a] + bb[a + 3]) / 2).toFixed(2)), size: [0, 1, 2].map(a => +(bb[a + 3] - bb[a]).toFixed(2)) }; }) };
}
// ---- the guns, with the old block guns' bounds [x0, y0, z0, x1, y1, z1]; the new ones must stay within 0.25 of them
const SLACK = 0.25, OLD = { pistol: [-0.14, -0.98, -0.31, 0.14, 0.53, 0.89], smg: [-0.19, -0.88, -0.97, 0.17, 0.58, 1.75], shotgun: [-0.17, -0.67, -1.41, 0.2, 0.4, 2.95],
  rifle: [-0.15, -0.9, -1.25, 0.23, 0.7, 2.5], dmr: [-0.17, -0.76, -1.42, 0.25, 0.92, 3.53], lmg: [-0.21, -0.66, -1.26, 0.54, 0.56, 3.05] };
for (const k in OLD) OLD[k] = OLD[k].map((v, i) => v + (i < 3 ? -SLACK : SLACK));
let failed = 0;
for (const name of Object.keys(OLD)) {
  const mb = gunMesh(name), P = collect([{ mb }]);
  const t0 = Date.now(), r = looseParts(P), b = OLD[name];
  let out = 0; for (const p of P) if (p[0] < b[0] || p[1] < b[1] || p[2] < b[2] || p[0] > b[3] || p[1] > b[4] || p[2] > b[5]) out++;
  const flip = inwardFaces(mb);
  const ok = !r.loose.length && !out && !flip;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${P.length / 3} tris, ${r.parts} parts, ${r.loose.length} loose, ${out} vertices outside the old size, ${flip} faces with normals pointing inward (${Date.now() - t0} ms)`);
  for (const l of r.loose.slice(0, 12)) console.log('   loose:', JSON.stringify(l));
  failed += ok ? 0 : 1;
}
console.log(failed ? `FAILED: ${failed} guns` : 'ALL PASSED');
process.exitCode = failed ? 1 : 0;
