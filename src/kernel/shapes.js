// ---- shapes.js ----
self.__ACC['shapes.js'] = (function () {
'use strict';
// shapes.js — primitives for turned and rounded parts (next-steps §3.2). Every primitive is a closed Solid built
// face by face (no booleans), so it meshes watertight on its own. Units are whatever the caller uses.
const { Solid, ensureOrient } = self.__ACC['csg.js'];
const earcut = self.__ACC['earcut.js'].default;
const TAU = Math.PI * 2;
const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9 && Math.abs(a[2] - b[2]) < 1e-9;
// drop repeated corners; faces left with < 3 corners vanish (zero-radius poles, zero-width strips)
function clean(face) { const o = []; for (const p of face) if (!o.length || !same(o[o.length - 1], p)) o.push(p); while (o.length > 1 && same(o[0], o[o.length - 1])) o.pop(); return o.length >= 3 ? o : null; }
function signedVolume(faces) {
  let v = 0;
  for (const f of faces) for (let i = 1; i + 1 < f.length; i++) { const a = f[0], b = f[i], c = f[i + 1]; v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
  return v;
}
// Faces → Solid, flipped if they came out inside-out. Quads are split into triangles when not planar.
function solidFromFaces(faces) {
  const out = [];
  for (const f0 of faces) {
    const f = clean(f0); if (!f) continue;
    if (f.length === 4 && !planar(f)) { out.push([f[0], f[1], f[2]], [f[0], f[2], f[3]]); } else out.push(f);
  }
  if (signedVolume(out) < 0) for (const f of out) f.reverse();
  return Solid.fromFaces(out);
}
function planar(f) {
  const n = cross(sub(f[1], f[0]), sub(f[2], f[0])); const l = Math.hypot(...n) || 1;
  return Math.abs(dot(n, sub(f[3], f[0]))) / l < 1e-7;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const V = { sub, add, mul, dot, cross, norm };

// ---------- placement ----------
// Move a solid built about the z axis (base at z = 0) so that axis points along `dir` and the base sits at `at`.
function place(solid, dir = [0, 0, 1], at = [0, 0, 0], spin = 0) {
  const d = norm(dir);
  let u = Math.abs(d[2]) < 0.9 ? norm(cross([0, 0, 1], d)) : norm(cross([0, 1, 0], d)); // any perpendicular
  let w = cross(d, u);
  if (spin) { const c = Math.cos(spin), s = Math.sin(spin); const u2 = add(mul(u, c), mul(w, s)); w = cross(d, u2); u = u2; }
  // local x → u, y → w, z → d (right-handed: u × w = d)
  return solid.map((p) => add(at, add(add(mul(u, p[0]), mul(w, p[1])), mul(d, p[2]))));
}
const scaleSolid = (solid, k) => (k === 1 ? solid : solid.map((p) => [p[0] * k, p[1] * k, p[2] * k]));

// ---------- lathe ----------
// profile: [[r, z], …] bottom to top on the OUTSIDE of the part. Open profiles are closed by flat caps at the ends
// (r > 0) or by the axis (r = 0). opt.closed: the profile is a loop (ring shapes, no caps).
// opt.a0/a1: partial revolve (radians); the cut ends are capped with the profile.
function lathe(profile, n = 32, opt = {}) {
  const a0 = opt.a0 ?? 0, a1 = opt.a1 ?? TAU, full = Math.abs(a1 - a0 - TAU) < 1e-9, closed = !!opt.closed;
  const segs = Math.max(3, Math.ceil(n * Math.abs(a1 - a0) / TAU)), cols = full ? segs : segs + 1;
  const ang = (k) => a0 + ((a1 - a0) * k) / segs;
  const P = (pr, k) => { const a = ang(k); return [pr[0] * Math.cos(a), pr[0] * Math.sin(a), pr[1]]; };
  const faces = [], m = profile.length, rows = closed ? m : m - 1;
  for (let i = 0; i < rows; i++) {
    const p = profile[i], q = profile[(i + 1) % m];
    for (let k = 0; k < (full ? segs : segs); k++) { const k1 = full ? (k + 1) % segs : k + 1; faces.push([P(p, k), P(p, k1), P(q, k1), P(q, k)]); }
  }
  if (!closed) {
    if (full) {
      const b = profile[0], t = profile[m - 1];
      if (b[0] > 1e-9) { const f = []; for (let k = segs - 1; k >= 0; k--) f.push(P(b, k)); faces.push(f); }
      if (t[0] > 1e-9) { const f = []; for (let k = 0; k < segs; k++) f.push(P(t, k)); faces.push(f); }
    }
  }
  if (!full) { // end caps: the profile polygon (closed by the axis for open profiles)
    for (const [k, rev] of [[0, false], [segs, true]]) {
      const loop = profile.map((p) => [p[0], p[1]]); if (!closed) { loop.unshift([0, profile[0][1]]); loop.push([0, profile[m - 1][1]]); }
      faces.push(...capFaces(loop, (u, v) => P([u, v], k), rev));
    }
  }
  return solidFromFaces(faces);
}
// triangulated planar cap from a 2D loop (u, v) mapped to 3D
function capFaces(loop, map, rev) {
  const L = ensureOrient(dedupe2(loop), true); const flat = []; for (const p of L) flat.push(p[0], p[1]);
  const tri = earcut(flat, null, 2), out = [];
  for (let i = 0; i < tri.length; i += 3) { const f = [map(...L[tri[i]]), map(...L[tri[i + 1]]), map(...L[tri[i + 2]])]; out.push(rev ? f.reverse() : f); }
  return out;
}
function dedupe2(l) { const o = []; for (const p of l) if (!o.length || Math.hypot(p[0] - o[o.length - 1][0], p[1] - o[o.length - 1][1]) > 1e-9) o.push(p); if (o.length > 1 && Math.hypot(o[0][0] - o[o.length - 1][0], o[0][1] - o[o.length - 1][1]) < 1e-9) o.pop(); return o; }

// Annulus / tube wall about z: inner r0, outer r1, z0..z1, optional sector.
function ring(r0, r1, z0, z1, n = 32, a0, a1) { return lathe([[r0, z0], [r1, z0], [r1, z1], [r0, z1]], n, { closed: true, a0, a1 }); }
// Quarter-ellipse dome points from (r, z0) up to (rEnd, z0 + rise·sin) — for shoulders and domed ends
function domePts(r, z0, rise, rEnd = 0, n = 10) {
  const aEnd = Math.acos(Math.max(-1, Math.min(1, rEnd / r))); const out = [];
  for (let k = 0; k <= n; k++) { const a = (aEnd * k) / n; out.push([r * Math.cos(a), z0 + rise * Math.sin(a)]); }
  return out;
}
// Quarter-round fillet points (cx, cz centre) from angle a0 to a1 (degrees) — for rolled beads in profiles
function arcPts(cr, cz, rad, a0, a1, n = 6) { const out = []; for (let k = 0; k <= n; k++) { const a = ((a0 + ((a1 - a0) * k) / n) * Math.PI) / 180; out.push([cr + rad * Math.cos(a), cz + rad * Math.sin(a)]); } return out; }

// ---------- rounded box ----------
// Box centred on the origin, size sx × sy × sz, every edge filleted with radius r (clamped), seg facets per 90°.
function rbox(sx, sy, sz, r, seg = 4) {
  r = Math.max(0, Math.min(r, sx / 2, sy / 2, sz / 2)); if (r < 1e-9) seg = 1;
  const cx = sx / 2 - r, cy = sy / 2 - r, cz = sz / 2 - r, s = seg, cols = 4 * (s + 1), rows = 2 * (s + 1);
  const P = (k, i) => {
    const top = k > s, th = ((top ? (90 * (k - s - 1)) / s : -90 + (90 * k) / s) * Math.PI) / 180;
    const q = Math.floor(i / (s + 1)), j = i % (s + 1), ph = ((q * 90 + (90 * j) / s) * Math.PI) / 180;
    const sx2 = q === 0 || q === 3 ? 1 : -1, sy2 = q < 2 ? 1 : -1;
    return [sx2 * cx + r * Math.cos(th) * Math.cos(ph), sy2 * cy + r * Math.cos(th) * Math.sin(ph), (top ? 1 : -1) * cz + r * Math.sin(th)];
  };
  const faces = [];
  for (let k = 0; k < rows - 1; k++) for (let i = 0; i < cols; i++) { const i1 = (i + 1) % cols; faces.push([P(k, i), P(k, i1), P(k + 1, i1), P(k + 1, i)]); }
  const bot = [], top = []; for (let i = 0; i < cols; i++) { bot.push(P(0, i)); top.push(P(rows - 1, i)); }
  faces.push(bot.reverse(), top);
  return solidFromFaces(faces);
}
// Rounded rectangle prism (vertical edges rounded only), centred in x/y, z0..z1
function rrectPrism(sx, sy, r, z0, z1, seg = 6) {
  r = Math.max(0, Math.min(r, sx / 2 - 1e-6, sy / 2 - 1e-6));
  return Solid.prism(rrect2(sx, sy, r, seg), [], z0, z1, 'z');
}
function rrect2(sx, sy, r, seg = 6) {
  const out = [], cx = sx / 2 - r, cy = sy / 2 - r;
  for (const [qx, qy, a] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) for (let k = 0; k <= seg; k++) { const t = ((a + (90 * k) / seg) * Math.PI) / 180; out.push([qx * cx + r * Math.cos(t), qy * cy + r * Math.sin(t)]); }
  return dedupe2(out);
}
// stadium (slot) outline centred on 0, long along u
function stadium2(len, wid, seg = 8) {
  const r = wid / 2, h = Math.max(0, len / 2 - r), out = [];
  for (let k = 0; k <= seg; k++) { const t = -Math.PI / 2 + (Math.PI * k) / seg; out.push([h + r * Math.cos(t), r * Math.sin(t)]); }
  for (let k = 0; k <= seg; k++) { const t = Math.PI / 2 + (Math.PI * k) / seg; out.push([-h + r * Math.cos(t), r * Math.sin(t)]); }
  return dedupe2(out);
}
const rot2 = (pts, deg) => { const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return pts.map(([u, v]) => [u * c - v * s, u * s + v * c]); };

// ---------- loft ----------
// Two loops with the same point count, A at z0 and B at z1 (each [u, v] in x/y), joined into one closed solid.
// Used for chamfered recess cutters: a smaller loop at the bottom, a larger one at the surface.
function loft(A, B, z0, z1) {
  A = ensureOrient(A, true); B = ensureOrient(B, true);
  const faces = [], n = A.length, P = (p, z) => [p[0], p[1], z];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([P(A[i], z0), P(A[j], z0), P(B[j], z1), P(B[i], z1)]); }
  faces.push(...capFaces(A, (u, v) => [u, v, z0], true), ...capFaces(B, (u, v) => [u, v, z1], false));
  return solidFromFaces(faces);
}

// ---------- swept tube ----------
// Round-off the corners of a polyline with arcs of radius rad (sampled n per corner) — smooth handle bends.
function filletPath(pts, rad, n = 5) {
  if (pts.length < 3 || rad <= 0) return pts.map((p) => p.slice());
  const out = [pts[0].slice()];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1], u = norm(sub(a, b)), w = norm(sub(c, b));
    const ang = Math.acos(Math.max(-1, Math.min(1, dot(u, w)))); if (ang > Math.PI - 1e-3) { out.push(b.slice()); continue; }
    const t = Math.min(rad / Math.tan(ang / 2), Math.hypot(...sub(a, b)) * 0.49, Math.hypot(...sub(c, b)) * 0.49);
    const p0 = add(b, mul(u, t)), p1 = add(b, mul(w, t));
    for (let k = 0; k <= n; k++) { const s = k / n; const q = add(add(mul(p0, (1 - s) * (1 - s)), mul(b, 2 * s * (1 - s))), mul(p1, s * s)); out.push(q); } // quadratic Bézier
  }
  out.push(pts[pts.length - 1].slice());
  return out;
}
// Tube of radius r along a path (parallel-transport frames). closed: the path is a loop (no caps).
function sweepTube(path, r, n = 12, opt = {}) {
  const closed = !!opt.closed, m = path.length;
  const T = path.map((p, i) => {
    const a = path[closed ? (i - 1 + m) % m : Math.max(0, i - 1)], b = path[closed ? (i + 1) % m : Math.min(m - 1, i + 1)];
    return norm(sub(b, a));
  });
  let N = Math.abs(T[0][2]) < 0.9 ? norm(cross(T[0], [0, 0, 1])) : norm(cross(T[0], [1, 0, 0]));
  const rings = [];
  for (let i = 0; i < m; i++) {
    if (i) { // parallel transport: carry the previous normal into the new tangent's plane
      const q = sub(N, mul(T[i], dot(N, T[i])));
      N = Math.hypot(...q) > 1e-6 ? norm(q) : norm(cross(T[i], Math.abs(T[i][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    }
    const B = cross(T[i], N), rg = [];
    for (let j = 0; j < n; j++) { const a = (TAU * j) / n; rg.push(add(path[i], add(mul(N, r * Math.cos(a)), mul(B, r * Math.sin(a))))); }
    rings.push(rg);
  }
  const faces = [];
  for (let i = 0; i < (closed ? m : m - 1); i++) { const R0 = rings[i], R1 = rings[(i + 1) % m]; for (let j = 0; j < n; j++) { const j1 = (j + 1) % n; faces.push([R0[j], R0[j1], R1[j1], R1[j]]); } }
  if (!closed) { faces.push(rings[0].slice().reverse(), rings[m - 1].slice()); }
  return solidFromFaces(faces);
}
// Full or partial torus about z (centre radius R, tube r)
function torus(R, r, n = 32, m = 10, a0 = 0, a1 = TAU) {
  const full = Math.abs(a1 - a0 - TAU) < 1e-9, segs = Math.max(3, Math.ceil(n * Math.abs(a1 - a0) / TAU)), path = [];
  for (let k = 0; k < (full ? segs : segs + 1); k++) { const a = a0 + ((a1 - a0) * k) / segs; path.push([R * Math.cos(a), R * Math.sin(a), 0]); }
  return sweepTube(path, r, m, { closed: full });
}

// ---------- v0.5: plates, oval sweeps, stretch ----------
// Closed plate from a (nu+1) × (nv+1) grid: top(i, j) and bot(i, j) give the two surfaces; the four boundary edges
// are walled off. Used for the dished shovel blade and the tapered axe head.
function plateGrid(nu, nv, top, bot) {
  const T = [], B = [];
  for (let i = 0; i <= nu; i++) { T.push([]); B.push([]); for (let j = 0; j <= nv; j++) { T[i].push(top(i, j)); B[i].push(bot(i, j)); } }
  const f = [];
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    f.push([T[i][j], T[i + 1][j], T[i + 1][j + 1], T[i][j + 1]]);
    f.push([B[i][j], B[i][j + 1], B[i + 1][j + 1], B[i + 1][j]]);
  }
  for (let i = 0; i < nu; i++) { f.push([T[i + 1][0], T[i][0], B[i][0], B[i + 1][0]]); f.push([T[i][nv], T[i + 1][nv], B[i + 1][nv], B[i][nv]]); }
  for (let j = 0; j < nv; j++) { f.push([T[0][j], T[0][j + 1], B[0][j + 1], B[0][j]]); f.push([T[nu][j + 1], T[nu][j], B[nu][j], B[nu][j + 1]]); }
  return solidFromFaces(f);
}
// Oval section swept along a path lying in a horizontal plane (handles). a(i) = half-width in the plane,
// b(i) = half-thickness in z; ring points below zFloor are pushed up to it (a flat bottom to print on).
function sweepOval(path, a, b, n = 16, zFloor = -Infinity) {
  const m = path.length, rings = [];
  for (let i = 0; i < m; i++) {
    const p = path[Math.max(0, i - 1)], q = path[Math.min(m - 1, i + 1)];
    const tx = q[0] - p[0], ty = q[1] - p[1], l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l, A = a(i), Bz = b(i), c = path[i], rg = [];
    for (let k = 0; k < n; k++) { const t = (TAU * k) / n; rg.push([c[0] + nx * A * Math.cos(t), c[1] + ny * A * Math.cos(t), Math.max(zFloor, c[2] + Bz * Math.sin(t))]); }
    rings.push(rg);
  }
  const faces = [];
  for (let i = 0; i < m - 1; i++) for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; faces.push([rings[i][k], rings[i][k1], rings[i + 1][k1], rings[i + 1][k]]); }
  faces.push(rings[0].slice().reverse(), rings[m - 1].slice());
  return solidFromFaces(faces);
}
// Axis stretch about a point (affine; keeps orientation for positive factors)
const stretchSolid = (sol, fx, fy, fz, o = [0, 0, 0]) => (fx === 1 && fy === 1 && fz === 1 ? sol : sol.map((p) => [o[0] + (p[0] - o[0]) * fx, o[1] + (p[1] - o[1]) * fy, o[2] + (p[2] - o[2]) * fz]));
function solidBox(sol) { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (const pl of sol.polys) for (const p of pl.v) for (let k = 0; k < 3; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; } return { mn, mx }; }
function partsBox(parts) { const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; for (const p of parts) { const b = solidBox(p.solid); for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], b.mn[k]); mx[k] = Math.max(mx[k], b.mx[k]); } } return { mn, mx, size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] }; }

return { solidFromFaces, place, lathe, ring, domePts, arcPts, rbox, rrectPrism, rrect2, stadium2, loft, filletPath, sweepTube, torus, plateGrid, sweepOval, solidBox, partsBox, V, scaleSolid, rot2, stretchSolid };
})();

