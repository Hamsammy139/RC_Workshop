// ---- bodymount-core.js ----
// Body mount block + adjustable body post (pure: no DOM). Built on the shared CSG kernel (self.__ACC csg.js / shapes.js).
// Units mm. Spec: Body_Mount_Spec.md.
self.__BM = (function () {
'use strict';
const { Solid } = self.__ACC['csg.js'];
const { lathe } = self.__ACC['shapes.js'];

// ---------- body post (measured from a 60 mm body post, §3 of the spec) ----------
// Frame: post axis = +Z, the post's bottom end at z = 0. Cross holes run along X (the block's set screw axis).
const POST_DEFAULTS = {
  postD: 5.59,        // shaft Ø (goes through the block's bore)
  postLen: 50.85,     // shaft length, bottom end → collar underside
  holeD: 2.8,         // height-index cross holes (the M3 set screw's point sits in one)
  holePitch: 3.875,   // centre to centre
  holeTopGap: 2.0,    // collar underside → first hole centre
  holeEndMin: 2.35,   // last hole centre → bottom end, at least
  holeAxis: 'x',      // 'x' (as the original) or 'xy' (a second row at 90°, staggered half a pitch)
  collarD: 11.8,      // the body rests on this
  collarT: 3.0,
  collarRound: 0.5,   // edge round, top and bottom
  pinD: 5.8,          // through the body shell
  pinLen: 5.0,        // collar top → start of the dome
  domeH: 3.0,         // dome height (2.9 radius, 3.0 tall on the original)
  clipD: 1.5,         // body clip hole, along X
  clipZ: 4.0,         // above the collar top
  seg: 48,
};
// Length presets: the nominal size + 1.85, as the original Medium 60 (61.85 overall). Any other overall length can be typed.
const POST_PRESETS = {};
[40, 50, 60, 70, 80, 90, 100, 110, 120].forEach((n) => { POST_PRESETS['p' + n] = { label: `${n}${n === 60 ? ' (Medium, the original)' : ''} · ${(n + 1.85).toFixed(2)} overall`, overall: +(n + 1.85).toFixed(2) }; });
const POST_OVERALL_RANGE = [25, 200];
const headLen = (P) => P.collarT + P.pinLen + P.domeH;            // everything above the shaft
const postOverall = (P) => P.postLen + headLen(P);
// Re-length: keep the head, change the shaft
function withOverall(P, overall) { return { ...P, postLen: +(overall - headLen(P)).toFixed(4) }; }

// Hole centres (z from the bottom end), anchored at the collar so the body height steps are the same on every length.
function postHoles(P) {
  const top = P.postLen - P.holeTopGap, out = [];
  for (let z = top; z >= P.holeEndMin - 1e-9; z -= P.holePitch) out.push(+z.toFixed(4));
  return out.reverse();
}

function buildPost(P0 = {}) {
  const P = { ...POST_DEFAULTS, ...P0 };
  const rp = P.postD / 2, rc = P.collarD / 2, rr = Math.min(P.collarRound, P.collarT / 2 - 0.01, rc - rp - 0.01), rpin = P.pinD / 2;
  const z0 = P.postLen, z1 = z0 + P.collarT, z2 = z1 + P.pinLen, z3 = z2 + P.domeH;
  const prof = [[rp, 0], [rp, z0], [rc - rr, z0]];
  const arc = (cx, cz, a0, a1, n = 6) => { for (let k = 1; k <= n; k++) { const a = (a0 + (a1 - a0) * k / n) * Math.PI / 180; prof.push([cx + rr * Math.cos(a), cz + rr * Math.sin(a)]); } };
  if (rr > 0.01) { arc(rc - rr, z0 + rr, -90, 0); prof.push([rc, z1 - rr]); arc(rc - rr, z1 - rr, 0, 90); } else { prof.push([rc, z0], [rc, z1]); }
  prof.push([rpin, z1], [rpin, z2]);
  const nd = 10; for (let k = 1; k <= nd; k++) { const a = (Math.PI / 2) * k / nd; prof.push([rpin * Math.cos(a), z2 + P.domeH * Math.sin(a)]); }
  prof[prof.length - 1][0] = 0;
  let s = lathe(prof, P.seg);
  const holes = postHoles(P), cut = [];
  const L = P.collarD + 2;
  holes.forEach((z, i) => {
    cut.push(Solid.cylinder('x', [0, 0, z], P.holeD / 2, L, 24));
    if (P.holeAxis === 'xy' && z + P.holePitch / 2 < P.postLen - P.holeD / 2 - 0.4) cut.push(Solid.cylinder('y', [0, 0, z + P.holePitch / 2], P.holeD / 2, L, 24));
  });
  if (P.clipD > 0) cut.push(Solid.cylinder('x', [0, 0, z1 + P.clipZ], P.clipD / 2, L, 20));
  s = Solid.subtractAll(s, cut);
  return { solid: s, P, holes, overall: z3, info: postInfo(P, holes, z3) };
}
function postInfo(P, holes, overall) {
  const c = [];
  if (P.postD - P.holeD < 2.0) c.push({ lvl: 'warn', t: `Shaft wall beside a cross hole is ${((P.postD - P.holeD) / 2).toFixed(2)} mm: weak` });
  if (P.holePitch - P.holeD < 0.8) c.push({ lvl: 'bad', t: `Cross holes only ${(P.holePitch - P.holeD).toFixed(2)} mm apart` });
  if (P.clipZ - P.clipD / 2 < 0.8) c.push({ lvl: 'warn', t: 'Clip hole too close to the collar' });
  if (P.clipZ + P.clipD / 2 > P.pinLen + P.domeH * 0.4) c.push({ lvl: 'warn', t: 'Clip hole runs into the dome' });
  if (!holes.length) c.push({ lvl: 'bad', t: 'Shaft too short for any cross hole' });
  if (overall > 15 * P.postD) c.push({ lvl: 'info', t: `${overall.toFixed(0)} mm tall on a Ø${P.postD} shaft: print it upright with a brim (or lying on its side with supports under the collar)` });
  return { overall: +overall.toFixed(3), holes: holes.length, travel: holes.length > 1 ? +(holes[holes.length - 1] - holes[0]).toFixed(3) : 0, checks: c };
}

// ---------- mount block (measured from the photos, §2 of the spec; caliper and correct) ----------
// Frame: tombstone face on the bed (z = 0 … T); x across the width; y from the flat bottom face (y = 0) to the round end.
const THREAD = { tap: { d: 2.5, label: 'M3 threads into the plastic (Ø2.5)' }, clear: { d: 3.3, label: 'M3 clearance (Ø3.3)' }, insert: { d: 4.0, label: 'M3 heat-set insert (Ø4.0)' } };
const STOCK = [3, 4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 25, 30];
const stockBelow = (L) => { let s = null; for (const x of STOCK) if (x <= L + 1e-9) s = x; return s; };
// the deepest base hole that leaves `wall` mm before the bore (exact: the hole's inner edge against the bore's circle)
function deepestBase(M, wall = 0.8) {
  const yc = M.L - M.W / 2, rb = M.boreD / 2, r = THREAD[M.baseMode].d / 2, xs = M.baseN === 2 ? [M.baseS / 2] : M.baseN === 1 ? [0] : [];
  let lim = Infinity;
  for (const x of xs) { const xi = Math.abs(x) - r; const yb = xi <= 0 ? yc - rb : xi < rb ? yc - Math.sqrt(rb * rb - xi * xi) : Infinity; lim = Math.min(lim, yb - wall); }
  return lim;
}
// screws: the side screw's longest stock that stops inside the post (its far wall less 0.3), the base screws through the chassis tab
function screws(M, P, tabT) {
  const rb = M.boreD / 2, rp = P.postD / 2, sideMax = M.W / 2 + rp - 0.3, sideMin = M.W / 2 - rb + (rb - rp) + 1.2;
  const baseL = tabT + M.baseDepth - 0.5;
  return { side: { max: +sideMax.toFixed(2), min: +sideMin.toFixed(2), stock: stockBelow(sideMax), into: M.sideMode === 'clear' ? 'a nut on the outside' : M.sideMode === 'insert' ? 'a heat-set insert' : 'the block (it cuts its own thread)' },
    base: { L: +baseL.toFixed(2), stock: stockBelow(baseL), n: M.baseN } };
}
// the post in the block with the side screw in hole k (0 = the hole nearest the collar): where the collar and the bottom end are
function fitInfo(P, M, k) {
  const holes = postHoles(P), n = holes.length, sz = M.sideZ ?? M.T / 2;
  const at = (i) => { const zHole = P.postLen - P.holeTopGap - i * P.holePitch; return { collar: +(P.holeTopGap + i * P.holePitch - (M.T - sz)).toFixed(3), below: +(zHole - sz).toFixed(3) }; };
  const usable = []; for (let i = 0; i < n; i++) if (at(i).collar >= 0) usable.push(i);
  const kk = Math.max(usable[0] ?? 0, Math.min(n - 1, k | 0));
  return { k: kk, n, usable, ...at(kk), range: usable.length ? [at(usable[0]).collar, at(usable[usable.length - 1]).collar] : null, step: P.holePitch, zOffset: sz - (P.postLen - P.holeTopGap - kk * P.holePitch) };
}
const MOUNT_DEFAULTS = {
  W: 12.0,            // width (= the round end's Ø)
  L: 16.0,            // bottom face → top of the round end
  T: 6.5,             // thickness (bore length)
  boreD: 6.0,         // the post's bore (post Ø 5.59 → 0.41 clearance)
  boreCh: 0.4,        // 45° chamfer at both ends of the bore
  side: 'right',      // side-screw side: 'right' (+x), 'left' (−x), 'both'. An ordinary M3 screw (or a set screw) through the side
  sideMode: 'tap',    // wall into the bore; its tip goes into one of the post's cross holes
  sideZ: null,        // null = middle of T
  baseN: 2,           // M3 holes in the flat bottom face (0, 1 or 2)
  baseS: 6.0,         // their spacing across W
  baseDepth: 6.5,     // the reference block: 8 asked, but 8 breaks into the bore on a 12 × 16 block with holes 6 apart (deepestBase: 6.76)
  baseMode: 'tap',
  baseZ: null,        // null = middle of T
  edgeCh: 0.3,        // 45° chamfer round the tombstone outline, top and bottom (0 = sharp)
  seg: 48,
};
function outline(M, inset = 0) { // tombstone, CCW: flat bottom at y = 0, round end centred at (0, L − W/2)
  const r = M.W / 2 - inset, yc = M.L - M.W / 2, n = Math.max(8, Math.round(M.seg / 2)), out = [[-r, inset], [r, inset]];
  for (let k = 0; k <= n; k++) { const a = Math.PI * k / n; out.push([r * Math.cos(a), yc + r * Math.sin(a)]); }
  return out;
}
function buildMount(M0 = {}) {
  const M = { ...MOUNT_DEFAULTS, ...M0 };
  const yc = M.L - M.W / 2, ch = Math.max(0, Math.min(M.edgeCh, M.T / 4, 1));
  let s;
  s = ch > 1e-3 ? chamferedPrism(outline(M, ch), outline(M, 0), M.T, ch) : Solid.prism(outline(M), [], 0, M.T, 'z');
  const cut = [], rb = M.boreD / 2;
  cut.push(Solid.cylinder('z', [0, yc, M.T / 2], rb, M.T + 2, M.seg));
  if (M.boreCh > 0) { // 45° countersinks: frustums from r_b + ch at the face (+0.5 overshoot) to r_b at ch inside
    const h = M.boreCh + 0.5, R = rb + M.boreCh + 0.5;
    cut.push(Solid.cylinder('z', [0, yc, (M.boreCh - 0.5) / 2], R, h, M.seg, rb));
    cut.push(Solid.cylinder('z', [0, yc, M.T - (M.boreCh - 0.5) / 2], rb, h, M.seg, R));
  }
  // set screw(s): from the side face to the bore centre
  const sz = M.sideZ ?? M.T / 2, sd = THREAD[M.sideMode].d;
  const sides = M.side === 'both' ? [1, -1] : M.side === 'left' ? [-1] : [1];
  for (const sx of sides) cut.push(Solid.cylinder('x', [sx * (M.W / 4 + 0.5), yc, sz], sd / 2, M.W / 2 + 1, 24));
  // base holes: from y = 0 into the block
  const bz = M.baseZ ?? M.T / 2, bd = THREAD[M.baseMode].d, xs = M.baseN === 2 ? [-M.baseS / 2, M.baseS / 2] : M.baseN === 1 ? [0] : [];
  for (const x of xs) cut.push(Solid.cylinder('y', [x, (M.baseDepth - 1) / 2, bz], bd / 2, M.baseDepth + 1, 24));
  s = Solid.subtractAll(s, cut);
  return { solid: s, M, info: mountInfo(M, xs, bd, sd) };
}
// Convex outline extruded 0 → T with a 45° chamfer of size ch on both face edges. A = outline inset by ch, B = full outline
// (same vertex count, CCW seen from +z).
function chamferedPrism(A, B, T, ch) {
  const n = A.length, faces = [], at = (L, i, z) => [L[i][0], L[i][1], z];
  const band = (P, Q, z0, z1) => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([at(P, i, z0), at(P, j, z0), at(Q, j, z1), at(Q, i, z1)]); } };
  band(A, B, 0, ch); band(B, B, ch, T - ch); band(B, A, T - ch, T);
  faces.push(A.map((p) => [p[0], p[1], 0]).reverse(), A.map((p) => [p[0], p[1], T]));
  return Solid.fromFaces(faces);
}
function mountInfo(M, xs, bd, sd) {
  const c = [], yc = M.L - M.W / 2, rb = M.boreD / 2;
  const fit = M.boreD - POST_DEFAULTS.postD;
  if (fit < 0.15) c.push({ lvl: 'warn', t: `Bore ${M.boreD} on a Ø${POST_DEFAULTS.postD} post: ${fit.toFixed(2)} mm clearance, tight once printed` });
  if (fit > 0.7) c.push({ lvl: 'warn', t: `Bore ${M.boreD} on a Ø${POST_DEFAULTS.postD} post: ${fit.toFixed(2)} mm clearance, loose` });
  const wallSide = M.W / 2 - rb; if (wallSide < 1.6) c.push({ lvl: 'warn', t: `Wall beside the bore ${wallSide.toFixed(2)} mm (set-screw thread length)` });
  const wallRound = M.W / 2 - rb; if (wallRound < 1.2) c.push({ lvl: 'bad', t: 'Round end thinner than 1.2 mm round the bore' });
  if (xs.length) {
    const deep = deepestBase(M, 0), below = deep - M.baseDepth; // the wall left before the bore, at the holes' inner edge
    const xEdge = M.W / 2 - Math.max(...xs.map(Math.abs)) - bd / 2;
    const between = xs.length === 2 ? M.baseS - bd : Infinity;
    const zEdge = Math.min(M.baseZ ?? M.T / 2, M.T - (M.baseZ ?? M.T / 2)) - bd / 2;
    if (below < 0) c.push({ lvl: 'bad', t: `Base holes ${M.baseDepth} deep break into the post bore by ${(-below).toFixed(2)} mm: deepest that fits is ${(deep - 0.8).toFixed(1)}`, fix: 'deepest' });
    else if (below < 0.8) c.push({ lvl: 'warn', t: `Base holes ${M.baseDepth} deep leave ${below.toFixed(2)} mm before the post bore: deepest with 0.8 left is ${(deep - 0.8).toFixed(1)}`, fix: 'deepest' });
    if (xEdge < 1.0) c.push({ lvl: xEdge < 0.6 ? 'bad' : 'warn', t: `Base hole ${xEdge.toFixed(2)} mm from the side face` });
    if (between < 1.2) c.push({ lvl: 'warn', t: `Base holes ${between.toFixed(2)} mm apart` });
    if (zEdge < 1.0) c.push({ lvl: 'warn', t: `Base hole ${zEdge.toFixed(2)} mm from the face (thickness ${M.T})` });
  }
  if (sd / 2 + 0.8 > Math.min(M.sideZ ?? M.T / 2, M.T - (M.sideZ ?? M.T / 2))) c.push({ lvl: 'warn', t: 'Set-screw hole close to a face' });
  return { size: [M.W, M.L, M.T], boreCentreFromBase: +yc.toFixed(3), checks: c };
}

// ---------- names (the app's size-identifier style) ----------
const f = (v) => +(+v).toFixed(3);
function postName(P) {
  const holes = postHoles(P).length;
  return `bodypost_${f(postOverall(P))}_d${f(P.postD)}_${holes}x${f(P.holeD)}p${f(P.holePitch)}${P.holeAxis === 'xy' ? 'xy' : ''}_c${f(P.collarD)}`;
}
function mountName(M) {
  return `bodymount_${f(M.W)}x${f(M.L)}x${f(M.T)}_b${f(M.boreD)}_ss${M.side[0]}${M.sideMode}_${M.baseN}x${M.baseMode}s${f(M.baseS)}`;
}

// triangle soup (Float32Array, 9 per triangle) for the viewport and the STL writer, through the kernel's watertight mesher
function soupOf(solid, fn) {
  const m = self.__ACC['csg.js'].polysToMesh(solid.polys), I = m.idx, Pp = m.pos, o = new Float32Array(I.length * 3);
  for (let t = 0; t < I.length; t++) { let q = [Pp[3 * I[t]], Pp[3 * I[t] + 1], Pp[3 * I[t] + 2]]; if (fn) q = fn(q); o[3 * t] = q[0]; o[3 * t + 1] = q[1]; o[3 * t + 2] = q[2]; }
  return { pos: o, watertight: m.watertight, openEdges: m.openEdges };
}
return { POST_DEFAULTS, POST_PRESETS, POST_OVERALL_RANGE, MOUNT_DEFAULTS, THREAD, STOCK, buildPost, buildMount, postHoles, postOverall, withOverall, headLen, postName, mountName, deepestBase, screws, fitInfo, soupOf };
})();
