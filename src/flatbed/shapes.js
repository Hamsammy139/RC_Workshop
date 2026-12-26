// shapes.js — small shape helpers shared by the v0.3 body modules (lathe, hinge knuckles, 2D outlines).
import { Solid } from './csg.js';

// Solid of revolution about a vertical axis through (cx, cy). prof: [[r, z], ...] bottom to top, r ≥ 0.
// Built face by face, so it is closed by construction (no booleans).
export function lathe(cx, cy, prof, n = 20) {
  const P = prof.map(([r, z]) => [Math.max(0, r), z]);
  const ring = (r, z) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z]); } return o; };
  const rings = P.map(([r, z]) => (r < 1e-6 ? null : ring(r, z)));
  const faces = [];
  if (rings[0]) faces.push(rings[0].slice().reverse()); // bottom cap faces down
  const last = rings[rings.length - 1];
  if (last) faces.push(last.slice());
  for (let k = 0; k < P.length - 1; k++) {
    const A = rings[k], B = rings[k + 1];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (A && B) faces.push([A[i], A[j], B[j], B[i]]);
      else if (A && !B) faces.push([A[i], A[j], [cx, cy, P[k + 1][1]]]);
      else if (!A && B) faces.push([[cx, cy, P[k][1]], B[j], B[i]]);
    }
  }
  return Solid.fromFaces(faces);
}

// Ball on a neck (gooseneck hitch ball): lathe profile, base sunk `sink` into the surface at z0.
export function ballOnNeck(cx, cy, z0, ballD, neckD, neckH, sink = 0.05, seg = 8) {
  const rb = ballD / 2, rn = Math.min(neckD / 2, rb * 0.9), zc = z0 + neckH + Math.sqrt(rb * rb - rn * rn);
  const prof = [[rn, z0 - sink], [rn, z0 + neckH]];
  const aStart = -Math.acos(rn / rb); // where the neck meets the sphere, below the equator
  for (let i = 1; i <= seg; i++) { const a = aStart + ((Math.PI / 2 - aStart) * i) / seg; prof.push([i === seg ? 0 : Math.max(0.25, rb * Math.cos(a)), zc + rb * Math.sin(a)]); }
  return lathe(cx, cy, prof, 20);
}

// Alternating hinge knuckles along an axis. axis: 'x'|'y'|'z'; c = point on the axis; [a0, a1] = span along it.
// Returns { A: [solids], B: [solids], clearA: [solids], clearB: [solids], pin: solid } — A/B get alternate segments,
// clearX = the room each part must leave for the other's knuckles, pin = the filament pin hole.
export function hingeKnuckles(axis, c, a0, a1, rK, n, gap, pinD) {
  n = Math.max(3, n | 1); // odd, so part A owns both ends
  const seg = (a1 - a0 - gap * (n - 1)) / n;
  const A = [], B = [], clearA = [], clearB = [];
  const cyl = (lo, hi, r) => { const mid = (lo + hi) / 2, h = hi - lo; const p = axis === 'x' ? [mid, c[1], c[2]] : axis === 'y' ? [c[0], mid, c[2]] : [c[0], c[1], mid]; return Solid.cylinder(axis, p, r, h, 20); };
  for (let k = 0; k < n; k++) {
    const lo = a0 + k * (seg + gap), hi = lo + seg;
    (k % 2 ? B : A).push(cyl(lo, hi, rK));
    (k % 2 ? clearB : clearA).push(cyl(lo - gap * 0.9, hi + gap * 0.9, rK + 0.35));
  }
  const pin = cyl(a0 - 1, a1 + 1, pinD / 2);
  return { A, B, clearA, clearB, pin, seg };
}

// 2D rounded slot (stadium) centred at (cu, cv), long side along u.
export function stadium2(cu, cv, len, wid, segs = 6) {
  const r = wid / 2, h = Math.max(0, len / 2 - r), o = [];
  for (let i = 0; i <= segs; i++) { const a = -Math.PI / 2 + (i / segs) * Math.PI; o.push([cu + h + r * Math.cos(a), cv + r * Math.sin(a)]); }
  for (let i = 0; i <= segs; i++) { const a = Math.PI / 2 + (i / segs) * Math.PI; o.push([cu - h + r * Math.cos(a), cv + r * Math.sin(a)]); }
  return o;
}

// Arch cutter for a wheel arch {cx, cz, r}: cylinder along y over [y0, y1] plus legs down to zLow.
// style: 'radius' | 'square' | 'flared' (flared cuts like radius; the lip is added by archLip).
export function archCutter(a, y0, y1, zLow, style = 'radius', seg = 40) {
  const lo = Math.min(y0, y1), hi = Math.max(y0, y1), len = hi - lo, yc = (lo + hi) / 2;
  if (style === 'square') return Solid.box(a.cx - a.r, a.cx + a.r, lo, hi, zLow, a.cz + a.r);
  return Solid.unionAll([Solid.cylinder('y', [a.cx, yc, a.cz], a.r, len, seg), Solid.box(a.cx - a.r, a.cx + a.r, lo, hi, zLow, a.cz + 0.01)]);
}
// Flared lip: a ring (and leg strips) standing proud of an outer face at y = yFace (side s), clipped to z ≥ zLow.
export function archLip(a, s, yFace, zLow, zHigh, w = 1.6, proud = 0.8, seg = 40) {
  const y0 = yFace - s * 0.05, y1 = yFace + s * proud, lo = Math.min(y0, y1), hi = Math.max(y0, y1), yc = (lo + hi) / 2;
  const ring = Solid.cylinder('y', [a.cx, yc, a.cz], a.r + w, hi - lo, seg).subtract(Solid.cylinder('y', [a.cx, yc, a.cz], a.r, hi - lo + 2, seg));
  const upper = ring.intersect(Solid.box(a.cx - a.r - w - 1, a.cx + a.r + w + 1, lo - 1, hi + 1, a.cz, zHigh));
  const legs = [Solid.box(a.cx - a.r - w, a.cx - a.r, lo, hi, zLow, a.cz + 0.02), Solid.box(a.cx + a.r, a.cx + a.r + w, lo, hi, zLow, a.cz + 0.02)];
  return Solid.unionAll([upper, ...legs]).intersect(Solid.box(a.cx - a.r - w - 1, a.cx + a.r + w + 1, lo - 1, hi + 1, zLow, zHigh));
}

// v0.54.0: whether a side skirt hangs under the deck (it is left off when under 3 mm of it would show)
export function skirtHangs(ctx) { return !!ctx.skirt && ctx.skirt.zB <= ctx.deck.under - 0.2 - 3; }
