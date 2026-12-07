// seams.js — small helpers modules use to describe weld seams (v0.4). Pure, no geometry kernel.
export const UP = [0, 0, 1];
export const DOWN = [0, 0, -1];
export const PX = [1, 0, 0];
export const NX = [-1, 0, 0];
export const PY = (s = 1) => [0, s, 0];
const nrm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const avg = (a, b) => nrm([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);

// Per-vertex normals for a polyline whose segments have face-B normals nbs[i] (segment i: vertex i → i+1) and a
// constant face-A normal. Corner vertices get the average (the bead mitres round the corner).
export function polyNormals(nA, nbs, closed) {
  const n = closed ? nbs.length : nbs.length + 1, out = [];
  for (let i = 0; i < n; i++) {
    const prev = i > 0 ? nbs[i - 1] : closed ? nbs[nbs.length - 1] : null, next = i < nbs.length ? nbs[i] : closed ? nbs[0] : null;
    out.push([nA, prev && next ? avg(prev, next) : prev || next]);
  }
  out.seg = nbs.map((nb) => [nA, nb]); // straight segments keep their own face normals (only corners are averaged)
  return out;
}
// face-B normal varying along a polyline but face A varying too: pass [[nA, nB] …] per segment
export function polyNormals2(pairs, closed) {
  const n = closed ? pairs.length : pairs.length + 1, out = [];
  for (let i = 0; i < n; i++) {
    const prev = i > 0 ? pairs[i - 1] : closed ? pairs[pairs.length - 1] : null, next = i < pairs.length ? pairs[i] : closed ? pairs[0] : null;
    out.push(prev && next ? [avg(prev[0], next[0]), avg(prev[1], next[1])] : (prev || next));
  }
  out.seg = pairs.slice();
  return out;
}
// Inward normals (toward the interior) of a CCW polygon in (y, z), as 3-D vectors in the y-z plane.
export function inwardYZ(poly) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], dy = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dy, dz) || 1;
    out.push([0, -dz / L, dy / L]);
  }
  return out;
}
// Inward normal of a convex CCW (y, z) polygon at the boundary point nearest (y, z).
export function inwardAt(poly, y, z) {
  let best = Infinity, n = [0, 0, 1];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], dy = b[0] - a[0], dz = b[1] - a[1], L2 = dy * dy + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((y - a[0]) * dy + (z - a[1]) * dz) / L2)), py = a[0] + dy * t, pz = a[1] + dz * t, d = Math.hypot(y - py, z - pz);
    if (d < best) { best = d; const L = Math.sqrt(L2); n = [0, -dz / L, dy / L]; }
  }
  return n;
}
// Rotate a seam about the y axis through o (same convention as Solid.rotate('y', deg, o)).
export function rotateSeamY(sm, deg, o) {
  if (!deg) return sm;
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const R = (p) => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
  const P = (p) => { const q = R([p[0] - o[0], p[1] - o[1], p[2] - o[2]]); return [q[0] + o[0], q[1] + o[1], q[2] + o[2]]; };
  const seg = sm.nSeg || (sm.nAt && sm.nAt.seg);
  return { ...sm, path: sm.path.map(P), n: sm.n ? sm.n.map((v) => (v ? R(v) : v)) : sm.n, nAt: sm.nAt ? sm.nAt.map((pr) => pr.map((v) => (v ? R(v) : v))) : sm.nAt, nSeg: seg ? seg.map((pr) => pr.map((v) => (v ? R(v) : v))) : undefined };
}
