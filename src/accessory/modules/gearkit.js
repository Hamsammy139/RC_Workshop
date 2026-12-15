// ---- modules/gearkit.js ----
self.__ACC['modules/gearkit.js'] = (function () {
'use strict';
// modules/gearkit.js — v0.22.0 of the combined designer (Bed_Gear_Accessories_Spec.md): the helpers the six bed-gear items share
// (cooler, ammo can, drum, propane cylinder, spare tire, traction boards). Pure geometry and field helpers; no item knowledge.
//  · every horizontal round (hinge barrels, wheels, grips, plugs) is an octagon with a flat face down, so it prints at 45°
//  · lofts of stacked loops (rounded rectangles with the same point count) give the tapered bodies and chamfered lids
//  · cup() is an open-topped body with a wall (the hollow cooler, ammo can and drum), one closed shell, no booleans
//  · the details floor (spec B4): a raised detail's thickness is never under the min wall; its outer size and place follow the item
//  · paint zones: one fixed colour per zone, from one palette (spec §2; v0.24.0: no Colour rows, the zone default always)
const { Solid } = self.__ACC['csg.js'];
const { solidFromFaces, rrect2 } = self.__ACC['shapes.js'];
const TAU = Math.PI * 2;

// ---------- paint ----------
const PALETTE = {
  white: ['White', '#E9EAE6'], tan: ['Tan', '#C8B48A'], grey: ['Grey', '#8C9196'], dark: ['Dark grey', '#3A3F44'], black: ['Black', '#232527'],
  silver: ['Silver', '#B9BEC2'], olive: ['Olive drab', '#59633C'], blue: ['Blue', '#2C5BA8'], red: ['Red', '#B8342B'], orange: ['Safety orange', '#E8661F'],
  yellow: ['Yellow', '#E7B92B'], green: ['Green', '#3D7A45'], brass: ['Brass', '#C29B45'],
  straw: ['Straw yellow', '#D8BE6A'], hay: ['Hay green', '#93A055'], brown: ['Dark brown', '#4B3424'], wood: ['Wood', '#D2B07A'], // v0.23.0
};
const hex = (k, dflt) => (PALETTE[k] || PALETTE[dflt] || PALETTE.grey)[1];
// zones: [[key, label, default palette key, tip]]. v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §1): no Colour rows; each zone
// shows its default. colorDefaults() gives the old mount.c_<key> values, which only the accessory tag still counts (§9).
const colorDefaults = (zones) => Object.fromEntries(zones.map(([k, , d]) => [`c_${k}`, d]));
const paintsOf = (zones, mt) => Object.fromEntries(zones.map(([k, label, d]) => [k, { label, color: hex(mt && mt[`c_${k}`], d) }]));

// ---------- the details floor (spec B4) ----------
// t: a detail's thickness in real mm along one axis; k: that axis's size factor; s: the scale; mw: the min wall (printed mm).
// The detail is never thinner than mw once built (t × k × s ≥ mw).
const floorT = (t, k, s, mw) => Math.max(t, mw / (s * k));

// ---------- 2D loops ----------
// rounded rectangle centred on (cx, cy), always 4·(seg+1) points (a radius held just short of a full round), counter-clockwise
function rr(sx, sy, r, seg = 6, cx = 0, cy = 0) {
  sx = Math.max(sx, 0.02); sy = Math.max(sy, 0.02);
  r = Math.max(0.004, Math.min(r, sx / 2 - 0.004, sy / 2 - 0.004));
  const out = [], hx = sx / 2 - r, hy = sy / 2 - r;
  for (const [qx, qy, a] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let k = 0; k <= seg; k++) { const t = ((a + (90 * k) / seg) * Math.PI) / 180; out.push([cx + qx * hx + r * Math.cos(t), cy + qy * hy + r * Math.sin(t)]); }
  return out;
}
// a regular n-gon of radius r about (cx, cy) with one flat edge at the bottom (−v side), counter-clockwise
function ngon(r, n = 8, cx = 0, cy = 0) { const o = [], a0 = -Math.PI / 2 + Math.PI / n; for (let k = 0; k < n; k++) { const a = a0 + (TAU * k) / n; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; }
const area2 = (l) => { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const ccw = (l) => (area2(l) >= 0 ? l : l.slice().reverse());

// ---------- solids ----------
// stacked loops (same point count, convex, counter-clockwise) at heights zs → one closed solid
function loftZ(loops, zs) {
  const n = loops[0].length, F = [], P = (p, z) => [p[0], p[1], z];
  for (let j = 0; j + 1 < loops.length; j++) { const A = loops[j], B = loops[j + 1], za = zs[j], zb = zs[j + 1];
    for (let i = 0; i < n; i++) { const i1 = (i + 1) % n; F.push([P(A[i], za), P(A[i1], za), P(B[i1], zb), P(B[i], zb)]); } }
  F.push(loops[0].map((p) => P(p, zs[0])).reverse(), loops[loops.length - 1].map((p) => P(p, zs[zs.length - 1])));
  return solidFromFaces(F);
}
// an open-topped cup: outer loops (bottom → rim) at zs, inner loops (floor → rim) at izs; the rim joins the two top loops.
// Every loop has the same point count. One closed shell, no booleans.
function cup(outer, zs, inner, izs) {
  const n = outer[0].length, F = [], P = (p, z) => [p[0], p[1], z];
  for (let j = 0; j + 1 < outer.length; j++) for (let i = 0; i < n; i++) { const i1 = (i + 1) % n; F.push([P(outer[j][i], zs[j]), P(outer[j][i1], zs[j]), P(outer[j + 1][i1], zs[j + 1]), P(outer[j + 1][i], zs[j + 1])]); }
  for (let j = 0; j + 1 < inner.length; j++) for (let i = 0; i < n; i++) { const i1 = (i + 1) % n; F.push([P(inner[j][i], izs[j]), P(inner[j + 1][i], izs[j + 1]), P(inner[j + 1][i1], izs[j + 1]), P(inner[j][i1], izs[j])]); }
  const ot = outer[outer.length - 1], it = inner[inner.length - 1], zt = zs[zs.length - 1], izt = izs[izs.length - 1];
  for (let i = 0; i < n; i++) { const i1 = (i + 1) % n; F.push([P(ot[i], zt), P(ot[i1], zt), P(it[i1], izt), P(it[i], izt)]); }
  F.push(outer[0].map((p) => P(p, zs[0])).reverse(), inner[0].map((p) => P(p, izs[0])));
  return solidFromFaces(F);
}
// a 2D outline in (y, z) pushed along x from x0 to x1 · in (x, z) pushed along y · in (x, y) pushed along z
const prismYZ = (pts, x0, x1, holes = []) => Solid.prism(ccw(pts), holes, x0, x1, 'x');
const prismXZ = (pts, y0, y1, holes = []) => Solid.prism(ccw(pts.map(([x, z]) => [z, x])), holes.map((h) => h.map(([x, z]) => [z, x])), y0, y1, 'y'); // v0.23.0: + holes
const prismXY = (pts, z0, z1, holes = []) => Solid.prism(ccw(pts), holes, z0, z1, 'z');
// octagonal rod (flat face down) along an axis, centred on c, radius r, length len
function rod(axis, c, r, len, n = 8) {
  const h = len / 2;
  if (axis === 'x') return prismYZ(ngon(r, n, c[1], c[2]), c[0] - h, c[0] + h);
  if (axis === 'y') return prismXZ(ngon(r, n, c[0], c[2]), c[1] - h, c[1] + h);
  return prismXY(ngon(r, n, c[0], c[1]), c[2] - h, c[2] + h);
}
// a hex nut / bolt head standing on z0
const hexHead = (x, y, z0, acrossFlats, h) => prismXY(ngon(acrossFlats / 2 / Math.cos(Math.PI / 6), 6, x, y).map(([u, v]) => [u, v]), z0, z0 + h);
// a box frustum (square base a, top b) on z0, height h, centred on (x, y)
function frustum(x, y, z0, a, b, h) {
  const L = (w, z) => [[x - w / 2, y - w / 2, z], [x + w / 2, y - w / 2, z], [x + w / 2, y + w / 2, z], [x - w / 2, y + w / 2, z]];
  const A = L(a, z0), B = L(b, z0 + h), F = [A.slice().reverse(), B];
  for (let i = 0; i < 4; i++) { const i1 = (i + 1) % 4; F.push([A[i], A[i1], B[i1], B[i]]); }
  return solidFromFaces(F);
}
// several disjoint closed solids as one part (their faces never meet, so each stays its own closed shell)
const many = (list) => new Solid([].concat(...list.filter(Boolean).map((s) => s.polys)));
// a turned body: profile [[r, z], …] that starts and ends on the axis (r = 0), or a closed loop (opt.closed);
// disp(i, az, p) → how far profile point i stands out along its normal at angle az. One closed shell.
function turn(profile, nAz, disp, opt = {}) {
  const closed = !!opt.closed, m = profile.length, P = profile;
  const nrm = P.map((p, i) => { // outward normal in (r, z): the profile runs counter-clockwise in (r, z) for a closed loop, bottom → top otherwise
    const a = P[closed ? (i - 1 + m) % m : Math.max(0, i - 1)], b = P[closed ? (i + 1) % m : Math.min(m - 1, i + 1)];
    const tr = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tr, tz) || 1; return [tz / l, -tr / l]; });
  const rings = P.map((p, i) => { const out = [];
    for (let k = 0; k < nAz; k++) { const az = (TAU * k) / nAz, d = disp ? disp(i, az, p) : 0, r = p[0] + d * nrm[i][0], z = p[1] + d * nrm[i][1];
      out.push(r < 1e-9 && !closed ? [0, 0, z] : [r * Math.cos(az), r * Math.sin(az), z]); }
    return out; });
  const F = [], rows = closed ? m : m - 1;
  for (let i = 0; i < rows; i++) { const A = rings[i], B = rings[(i + 1) % m];
    for (let k = 0; k < nAz; k++) { const k1 = (k + 1) % nAz; F.push([A[k], A[k1], B[k1], B[k]]); } }
  return solidFromFaces(F);
}

// ---------- v0.23.0 (Cargo_and_Course_Accessories_Spec.md §2.3): the cargo and course items' helpers ----------
// gridWall: a flat panel w wide (u from −w/2 to w/2) and h tall (v from 0 to h) with cols × rows windows between bars `bar` wide,
// inside a frame `frame` wide at the sides and bottom and `top` tall at the top. opt.peak: each window's top is a 45° pointed
// arch (as far as the window's height allows; the rest is a flat top, reported as bridge). opt.extra: more hole loops (handholds).
// Returns { outer, holes, win: [w, h], bridge } in the panel's own (u, v); push it along its thickness with prismXZ / prismYZ / prismXY.
function gridWall(w, h, cols, rows, bar, frame, opt = {}) {
  const top = opt.top == null ? frame : opt.top, outer = [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]], holes = [];
  const u0 = -w / 2 + frame, u1 = w / 2 - frame, v0 = opt.bottom == null ? frame : opt.bottom, v1 = h - top;
  const [bu, bv] = Array.isArray(bar) ? bar : [bar, bar]; // the upright bars' width (along u) and the cross bars' (along v)
  const ww = (u1 - u0 - (cols - 1) * bu) / cols, wh = (v1 - v0 - (rows - 1) * bv) / rows; let bridge = 0;
  if (cols > 0 && rows > 0 && ww > 0.01 && wh > 0.01) for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
    const a = u0 + c * (ww + bu), b = a + ww, lo = v0 + r * (wh + bv), hi = lo + wh;
    if (!opt.peak) { holes.push([[a, lo], [b, lo], [b, hi], [a, hi]]); bridge = Math.max(bridge, ww); continue; }
    const rise = Math.min(ww / 2, wh * 0.75), flat = ww - 2 * rise; bridge = Math.max(bridge, flat);
    holes.push(flat > 1e-6 ? [[a, lo], [b, lo], [b, hi - rise], [b - rise, hi], [a + rise, hi], [a, hi - rise]] : [[a, lo], [b, lo], [b, hi - rise], [(a + b) / 2, hi], [a, hi - rise]]);
  }
  for (const e of opt.extra || []) holes.push(e);
  return { outer, holes, win: [Math.max(0, ww), Math.max(0, wh)], bridge };
}
// rng(seed): the tests' LCG, so a seed always gives the same numbers (firewood, the bale's straw)
function rng(seed) { let x = (Math.floor(Math.abs(+seed || 1)) * 2654435761) >>> 0; return () => (x = (x * 1664525 + 1013904223) >>> 0) / 4294967296; }
// splitLog: one split log lying along X, from x0 to x1, standing on a flat bottom at z0, its section centred on yc.
//   kind 'round' (a half-round top), 'wedge' (a split face slanting to one side), 'slab' (flat top, square shoulders)
//   w: the log's widest; h: its height; fb: the flat bottom's width; ft: the flat top's width (the next log up stands on it).
//   Below the widest point every face is at 45° or steeper, so the log prints with no supports; only the flat bottom faces down.
//   tilt: the end cuts' slant across the log (they only ever shorten it), bark(i, j) → inward displacement of the curved face.
// Returns { solid, endLoops: [[at x0 …], [at x1 …]] } (the end faces' loops, for the end-grain caps).
function logSection(kind, w, h, fb, ft, flip) {
  const zb = Math.min((w - fb) / 2, h * 0.45), hw = (fb / 2) + zb, sec = [[-fb / 2, 0], [fb / 2, 0], [hw, zb]];
  if (kind === 'slab') sec.push([hw, h - 0.1 * h], [hw - 0.1 * h, h], [-hw + 0.1 * h, h], [-hw, h - 0.1 * h]);
  else if (kind === 'wedge') { sec.push([hw, h], [hw - ft, h]); }
  else { const n = 6, zc = Math.max(zb, h - hw * 0.9); sec.push([hw, zc]);
    for (let k = 1; k < n; k++) { const a = (Math.PI / 2) * (k / n); sec.push([Math.max(ft / 2, hw * Math.cos(a)), zc + (h - zc) * Math.sin(a)]); }
    sec.push([ft / 2, h], [-ft / 2, h]);
    for (let k = n - 1; k >= 1; k--) { const a = (Math.PI / 2) * (k / n); sec.push([-Math.max(ft / 2, hw * Math.cos(a)), zc + (h - zc) * Math.sin(a)]); }
    sec.push([-hw, zc]); }
  sec.push([-hw, zb]);
  const out = []; for (const p of sec) if (!out.length || Math.hypot(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) > 1e-6) out.push(p);
  return flip ? out.map(([y, z]) => [-y, z]).reverse() : out; // mirrored, still counter-clockwise
}
function splitLog(x0, x1, yc, z0, sec, opt = {}) {
  const n = sec.length, tilt = opt.tilt || [0, 0], stations = Math.max(2, opt.stations || 2), bark = opt.bark || null, zb = Math.min(...sec.filter((p) => p[1] > 1e-9).map((p) => p[1])); // the 45° foot's top
  const ymin = Math.min(...sec.map((p) => p[0])), ymax = Math.max(...sec.map((p) => p[0])), span = Math.max(1e-6, ymax - ymin);
  // the end cuts: x at the start end runs from x0 (one side) to x0 + |tilt| (the other), so the cut only ever shortens the log
  const xs = (y, end) => { const t = tilt[end], f = (y - ymin) / span; return end === 0 ? x0 + Math.abs(t) * (t >= 0 ? f : 1 - f) : x1 - Math.abs(t) * (t >= 0 ? 1 - f : f); };
  const rings = [];
  for (let j = 0; j < stations; j++) { const fj = j / (stations - 1), ring = [];
    for (let i = 0; i < n; i++) { let [y, z] = sec[i]; const xa = xs(y, 0), xb = xs(y, 1), x = xa + (xb - xa) * fj;
      if (bark && j > 0 && j < stations - 1 && z > zb + 1e-6) { // the curved face only, never the 45° foot or the flat bottom
        const a = sec[(i - 1 + n) % n], b = sec[(i + 1) % n], ny = b[1] - a[1], nz = -(b[0] - a[0]), l = Math.hypot(ny, nz) || 1;
        if (Math.abs(nz / l) < 0.5) { const d = bark(i, j); y -= (ny / l) * d; z -= (nz / l) * d; } } // the steep sides only: on a near-flat top it would fold
      ring.push([x, yc + y, z0 + z]); }
    rings.push(ring); }
  const F = [];
  for (let j = 0; j + 1 < stations; j++) for (let i = 0; i < n; i++) { const i1 = (i + 1) % n; F.push([rings[j][i], rings[j + 1][i], rings[j + 1][i1], rings[j][i1]]); }
  F.push(rings[0].slice(), rings[stations - 1].slice().reverse());
  return { solid: solidFromFaces(F), ends: [rings[0], rings[stations - 1]] };
}
// minFeature (spec §2.2, Thicken: Everything): v (real mm) along axis ax, raised to the printable size for its kind when the scope
// is Everything and Thicken is on; returns v unchanged otherwise. Records what grew (label, kind, printed mm) for the info line.
const MIN_KIND = { width: 'mw', gap: 'mw', proud: 0.4, depth: 0.4, texture: 0.3 };
function thickenCtx(m, mt, k, s) { return { all: !!(m.print.thicken && mt && mt.thickenScope === 'all'), k, s, mw: m.print.minWall, grew: new Map() }; }
function minFeature(v, kind, ctx, ax, label) {
  if (!ctx || !ctx.all) return v;
  const want = MIN_KIND[kind] === 'mw' ? ctx.mw : MIN_KIND[kind], real = want / (ctx.s * ctx.k[ax]);
  if (v >= real - 1e-9) return v;
  ctx.grew.set(`${label}|${kind}`, [label, kind, want]); return real;
}
const KIND_WORD = { width: 'wide', gap: 'apart', proud: 'proud', depth: 'deep', texture: 'deep texture' };
function grewLine(ctx) { if (!ctx || !ctx.grew.size) return null; const f = (v) => (+v).toFixed(2);
  return `Thickened (Everything): ${[...ctx.grew.values()].map(([l, kd, v]) => `${l} to ${f(v)} mm ${KIND_WORD[kd]}`).join(', ')}.`; }
// a rounded rectangle with every straight side cut into `per` pieces (the bale's ends take a displacement), counter-clockwise
function rrDense(sx, sy, r, seg, perX, perY) {
  const base = rr(sx, sy, r, seg), n = seg + 1, out = [];
  for (let q = 0; q < 4; q++) { const arc = base.slice(q * n, q * n + n), next = base[((q + 1) * n) % base.length]; out.push(...arc);
    const a = arc[arc.length - 1], per = q % 2 === 0 ? perX : perY; for (let k = 1; k < per; k++) out.push([a[0] + ((next[0] - a[0]) * k) / per, a[1] + ((next[1] - a[1]) * k) / per]); }
  return out;
}

return { gridWall, rng, logSection, splitLog, thickenCtx, minFeature, grewLine, rrDense, PALETTE, hex, colorDefaults, paintsOf, floorT, rr, ngon, ccw, loftZ, cup, prismYZ, prismXZ, prismXY, rod, hexHead, frustum, many, turn };
})();
