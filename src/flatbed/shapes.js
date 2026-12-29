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

// v0.61.0: a hinge on two short screws, for a leaf that hangs on a vertical axis. The lower screw goes up through the post's lower
// knuckle and its tip is the pivot; the leaf drops over that tip, and the upper screw goes down through the leaf's top knuckle
// into the post, with its head below the leaf's top edge. Take the upper screw out and the leaf lifts off.
export const HINGE_SCREWS = {
  screw: { name: 'M2', pilot: 1.7, clear: 2.3, head: 2.4 }, screw25: { name: 'M2.5', pilot: 2.1, clear: 2.8, head: 2.9 }, // head: the height kept free for it
};
export const hingeR = (kind, ds) => (HINGE_SCREWS[kind] ? Math.max(2.5, 2.2 * ds) : 2.2 * ds);
// c = [x, y] of the axis, z0..z1 = the leaf's height. Returns null when the shortest screw doesn't fit, else hingeKnuckles' A, B and
// clearA (A = the post's), plus postCuts / leafCuts (the holes), L (screw length) and lift (how far the leaf goes up to come off).
export function screwHinge(kind, c, z0, z1, rK, hc, gap = 0.4) {
  const S = HINGE_SCREWS[kind]; if (!S) return null;
  const cyl = (lo, hi, r, n = 20) => Solid.cylinder('z', [c[0], c[1], (lo + hi) / 2], r, hi - lo, n);
  for (const L of [10, 8]) {
    const low = 0.6 * L, top = 0.45 * L, lift = L - low + 0.4; // low = the post's lower knuckle, top = the leaf's upper one
    const a0 = z0 + S.head, a1 = a0 + low, b0 = a1 + gap, u1 = z1 - S.head, u0 = u1 - top, p1 = u0 - gap, p0 = p1 - (L - top - gap) - 1;
    const b1 = p0 - lift - 0.2; if (b1 - b0 < L - low) continue; // the leaf's barrel runs on up, as far as lifting it off allows: that is what makes it strong
    const hole = (lo, hi, d, type, fastener) => cyl(lo, hi, d / 2).tag({ name: 'door hinge screw', type, fastener });
    return {
      L, S, lift, A: [cyl(a0, a1, rK), cyl(p0, p1, rK)], B: [cyl(b0, b1, rK), cyl(u0, u1, rK)],
      // the leaf keeps clear of the post's knuckles on its way up too
      clearA: [cyl(z0 - 1, a1 + gap * 0.9, rK + 0.35), cyl(b1, p1 + gap * 0.9, rK + 0.35)],
      headRoom: [u1, z1 + 1],
      postCuts: [hole(a0 - 1, a1 + 1, S.pilot, 'pilot', `${S.name}×${L} self-tapping, from below`), hole(p0 - 1, p1 + 1, S.pilot, 'pilot', `${S.name}×${L} self-tapping, from above`)],
      leafCuts: [hole(b0 - 1, Math.min(b1 + 1, b0 + L - low + 0.6), S.clear + hc, 'clearance', `turns on the tip of the lower ${S.name}×${L}`), hole(u0 - 1, z1 + 2, S.clear + hc, 'clearance', `${S.name}×${L} from above`)],
    };
  }
  return null;
}

// v0.61.0: the parts list and the assembly order of the screw hinges (the stake body's gates use it too). list = each door's
// screwHinge, or null where it hangs on filament
export function hingeBom(api, set, list, what, on) {
  const lens = [...new Set(list.filter(Boolean).map((h) => h.L))].sort((a, b) => b - a), name = (HINGE_SCREWS[set.hinge] || {}).name;
  for (const L of lens) api.bom({ kind: 'screw', qty: 2 * list.filter((h) => h && h.L === L).length, size: name, len: L, need: L, what: `${what}' hinges: 1 from below and 1 from above per door (self-tapping)` });
  if (lens.length) api.check({ id: 'hingeScrews', step: 'extras', level: 'info', msg: `The ${what} hang on ${lens.map((L) => `${name}×${L}`).join(' and ')} screws. Put the lower ones in from below before the ${on} on the deck, drop each door over the tip, then add the upper ones from above. Leave them loose enough that the doors turn.` });
  if (name && list.some((h) => !h)) api.check({ id: 'hingeShort', step: 'extras', level: 'info', msg: `${lens.length ? 'One of the' : 'The'} ${what} ${lens.length ? 'is' : 'are'} too low for screw hinges, so ${lens.length ? 'it hangs' : 'they hang'} on 1.75 mm filament.` });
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

// v0.56.0: the outboard locators of the between-rail tabs (fingers beside the rails, ahead of the first tab), as boxes per
// side. mounts.js builds them and skirt.js keeps the skirts off them. [] = none; null = they don't fit under this deck.
export function tabLocators(ctx) {
  const t = ctx.tab, d = ctx.deck, rl = ctx.rail;
  if (!t || !t.locators) return [];
  const outF = rl.outside / 2 + ctx.fit, xc = Math.min(t.x1 + t.locAhead, d.xF - 0.2 - t.locLen / 2); // the reference's locators start at the deck front
  const x0 = xc - t.locLen / 2, x1 = xc + t.locLen / 2;
  if (outF + t.locT > d.fHalf - 0.2 || x0 < d.xR + 0.2) return null;
  // a locator removed by click is left off
  return [1, -1].filter((s) => !(ctx.frmClear && ctx.frmClear.on && ctx.frmClear.isOff(`loc.${s > 0 ? 'L' : 'R'}`)))
    .map((s) => ({ s, x0, x1, ya: Math.min(s * outF, s * (outF + t.locT)), yb: Math.max(s * outF, s * (outF + t.locT)), zb: rl.top - t.hang }));
}

// v0.58.0: where the frame rails have to end when something across the bed's rear already stands in their way (a rear skirt, or a whole
// tube bumper at rail height): x of the last free point. null = the way is clear, so the rails can run on past the bed.
export function railStopX(ctx) {
  const d = ctx.deck, sk = ctx.skirt, pT = ctx.frm.perimT, fit = ctx.fit, rl = ctx.rail, rr = ctx.r.rear;
  if (skirtHangs(ctx) && sk.zBR < d.under - 0.2 - 3 && sk.zBR < rl.top) return d.xR + pT + (sk.integral ? fit : 2 * fit + 1.6); // 1.6: the rear skirt's glue tab (skirt.js)
  const hw = (rr.bumperW == null ? ctx.bumperAutoW : Math.min(+rr.bumperW, 2 * d.fHalf)) / 2; // as rear.js; a tube between the rails is in nobody's way
  return rr.bumper === 'tube' && !(ctx.tab && ctx.tab.through) && d.under < rl.top && hw > rl.inside / 2 - fit ? d.xR + pT + fit : null;
}
// v0.58.0: whether the bumper leaves gaps for the rails: never behind a rear skirt, which stops them anyway
export function railsRunOut(ctx) { return !!(ctx.tab && ctx.tab.through) && railStopX(ctx) == null; }
