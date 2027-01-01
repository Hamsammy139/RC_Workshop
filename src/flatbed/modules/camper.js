// modules/camper.js (v0.73.0): an old corrugated cab-over camper on the flatbed (Cabover_Camper_Spec.md).
// Four prints: the body (stands on its base, open on top), the roof (flat), the bunk over the cab (stands on its back face,
// comes off) and the door (flat, on two short screws). The deck, tubs and shock openings are the ones every body uses.
// Speed: a corrugated wall is hundreds of faces, so it is made in one go with its openings left out, its edges end inside
// the flat trims, and Solid.unionLocal joins it to them. Nothing that unionLocal joins may share a face with another part.
import { Solid, roundRect } from '../csg.js';
import { clamp } from '../kernel.js';
import { hingeR, screwHinge } from '../shapes.js';

const so = (a, b) => (a < b ? [a, b] : [b, a]);
const PROUD = 0.5, SINK = 0.05; // window frames stand this far out; the siding sits this far in from the trims' faces

export function camperPlan(ctx) {
  const c = ctx.r.camper || {}, d = ctx.deck, inch = ctx.inch, v = (q, a) => (q == null || q === '' || !Number.isFinite(+q) ? a : +q);
  const wall = clamp(v(c.wall, 1.2), 0.8, 3), rib = clamp(v(c.rib, 0.8), 0, 2), pitch = Math.max(clamp(v(c.pitch, inch(3) * d.ds), 4, 20), 3 * rib + 1);
  const gap = clamp(v(c.roofGap, 6), 2, 30), autoH = clamp(inch(24), 35, 120), autoL = clamp(Math.min(inch(50), 0.8 * ctx.cab.len), 40, 220), roofT = 1.2;
  const zB = Math.max(ctx.cab.roofZ + gap, d.topZ + 40), bunkH = clamp(v(c.bunkH, autoH), 35, 120), L = clamp(v(c.bunkL, autoL), 40, 220);
  return { wall, rib, pitch, gap, autoH, autoL, roofT, zB, bunkH, L, z0: d.topZ, zT: zB + bunkH - roofT, zr: zB + bunkH, fh: d.fHalf, xF: d.xF, xR: d.xR, flat: wall + rib + 0.1, slats: c.slats !== 'open', over: c.over !== false, floorOpen: c.floorOpen !== false };
}

// the siding's outline as [out, z], from za to zb with a point at every height in `at`: ridges twice as wide as the valleys,
// 45 degree flanks. The ribs always count from the deck, so the bunk's line up with the body's.
function siding(P, za, zb, at = []) {
  const { rib: a, pitch: p } = P, pts = [[0, P.z0 - 1]];
  if (a > 0) for (let z = P.z0; z < zb; z += p) { const m = z + (p * 2) / 3 - a / 2; pts.push([0, m], [-a, m + a], [-a, z + p - a / 2], [0, z + p + a / 2]); }
  pts.push([0, Math.max(zb, pts[pts.length - 1][1]) + 1]);
  const u = (z) => { const k = Math.max(1, pts.findIndex((q) => q[1] >= z)), [a0, z0] = pts[k - 1], [a1, z1] = pts[k]; return a0 + ((a1 - a0) * (z - z0)) / (z1 - z0 || 1); };
  const zs = [za, zb, ...at, ...pts.map((q) => q[1])].filter((z) => z >= za && z <= zb).sort((x, y) => x - y).filter((z, i, l) => !i || z - l[i - 1] > 1e-4);
  return zs.map((z) => [u(z), z]);
}
// one corrugated wall, a0 to a1 along it and za to zb up, with rectangular openings [a0, a1, z0, z1]. map(a, out, z) places it
function sidingWall(P, a0, a1, za, zb, holes, map) {
  const hs = holes.filter(Boolean).map(([p, q, r, s]) => [Math.max(p, a0), Math.min(q, a1), Math.max(r, za), Math.min(s, zb)]).filter(([p, q, r, s]) => q > p && s > r);
  const prof = siding(P, za, zb, hs.flatMap((h) => [h[2], h[3]])), t = P.wall, faces = [], o = map(0, 0, 0);
  const face = (pts, dir) => { // wound so that it looks along dir = [along, out, up]
    const v = pts.map((q) => map(...q)), d = map(...dir).map((q, k) => q - o[k]), n = [0, 0, 0];
    for (let i = 0; i < v.length; i++) { const p = v[i], q = v[(i + 1) % v.length]; n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1]); }
    faces.push(n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0 ? v.reverse() : v);
  };
  const solidAt = (k) => { // the lengths of wall left between heights k and k + 1
    if (k < 0 || k >= prof.length - 1) return [];
    const m = (prof[k][1] + prof[k + 1][1]) / 2; let l = [[a0, a1]];
    for (const h of hs) if (m > h[2] && m < h[3]) l = l.flatMap(([p, q]) => [[p, Math.min(q, h[0])], [Math.max(p, h[1]), q]]).filter(([p, q]) => q - p > 1e-6);
    return l;
  };
  const less = (l, m) => m.reduce((r, [p, q]) => r.flatMap(([x, y]) => [[x, Math.min(y, p)], [Math.max(x, q), y]]).filter(([x, y]) => y - x > 1e-6), l);
  for (let k = 0; k < prof.length; k++) {
    const [u0, z0] = prof[k], here = solidAt(k), below = solidAt(k - 1);
    for (const [p, q] of less(here, below)) face([[p, u0, z0], [q, u0, z0], [q, u0 - t, z0], [p, u0 - t, z0]], [0, 0, -1]);
    for (const [p, q] of less(below, here)) face([[p, u0, z0], [q, u0, z0], [q, u0 - t, z0], [p, u0 - t, z0]], [0, 0, 1]);
    if (k === prof.length - 1) break;
    const [u1, z1] = prof[k + 1];
    for (const [p, q] of here) {
      face([[p, u0, z0], [q, u0, z0], [q, u1, z1], [p, u1, z1]], [0, 1, 0]);
      face([[p, u0 - t, z0], [q, u0 - t, z0], [q, u1 - t, z1], [p, u1 - t, z1]], [0, -1, 0]);
      for (const [x, d] of [[p, -1], [q, 1]]) face([[x, u0, z0], [x, u1, z1], [x, u1 - t, z1], [x, u0 - t, z0]], [d, 0, 0]);
    }
  }
  return Solid.fromFaces(faces);
}
const grow = ([a, b, c, d], e) => [a - e, b + e, c - e, d + e];
const rr = ([a0, a1, z0, z1], e, r) => roundRect(z0 - e, z1 + e, a0 - e, a1 + e, r, 4); // an opening [x0, x1, z0, z1] as a loop for a prism along y
// a wheel opening as one convex outline [z, x], grown by e, kept between x0 and x1
function archLoop(q, e, zLow, x0, x1, n = 48) {
  let l;
  if (q.round) { const cx = (q.x0 + q.x1) / 2, r = q.rO + e, up = (zLow - q.cz) / r; if (up >= 0.98) return null; // a deck above the wheel's middle cuts the arc off at the deck
    const a0 = up > 0 ? Math.asin(up) : 0, m = n / 2; l = up < 0 ? [[zLow, cx - r]] : []; for (let i = 0; i <= m; i++) { const a = Math.PI - a0 - (i / m) * (Math.PI - 2 * a0); l.push([q.cz + r * Math.sin(a), cx + r * Math.cos(a)]); } if (up < 0) l.push([zLow, cx + r]); }
  else l = [[zLow, q.x0 - e], [q.topZ + e, q.x0 - e], [q.topZ + e, q.x1 + e], [zLow, q.x1 + e]];
  for (const [lim, sg] of [[x0, 1], [x1, -1]]) l = l.flatMap((p, i) => { const r = l[(i + 1) % l.length], a = (p[1] - lim) * sg, b = (r[1] - lim) * sg, m = [p[0] + ((r[0] - p[0]) * a) / (a - b), lim]; return [...(a >= 0 ? [p] : []), ...(a * b < 0 ? [m] : [])]; });
  return l.length > 2 ? l : null;
}
// how high a wheel opening grown by e reaches between x0 and x1 (null = not at all)
function tubAt(q, e, x0, x1) {
  if (!q.round) return q.x1 + e > x0 && q.x0 - e < x1 ? q.topZ + e : null;
  const cx = (q.x0 + q.x1) / 2, r = q.rO + e, dx = cx >= x0 && cx <= x1 ? 0 : Math.min(Math.abs(x0 - cx), Math.abs(x1 - cx)); return dx < r ? q.cz + Math.sqrt(r * r - dx * dx) : null;
}

// an opening [y, z] whose top corners slope at 45 degrees, so at most 28 mm of its top prints as a bridge
function gable(y0, y1, za, zb) { const c = clamp((y1 - y0 - 28) / 2, 0.01, zb - za - 2); return [[y0, za], [y1, za], [y1, zb - c], [y1 - c, zb], [y0 + c, zb], [y0, zb - c]]; }

export const camperModule = {
  id: 'camper', label: 'Cab-over camper',
  enabled: (ctx) => ctx.style === 'camper',
  build(api) {
    const { ctx } = api, P = camperPlan(ctx), d = ctx.deck, fit = ctx.fit, hc = ctx.mat.holeComp, inch = ctx.inch, ds = d.ds;
    const { z0, zT, zB, zr, fh, xF, xR, L, flat } = P, deck = api.part('deck');
    const tubs = (api.anchors.tubs || []).map((q) => { // a flat deck has a framed cut-out instead of a tub: clear the tire's sweep above it
      const z = q.flat ? ctx.zones.find((o) => o.side === q.side) : null; return q.flat ? { ...q, round: false, topZ: Math.max(z0, z ? z.zTop : 0) + 1 } : q; });
    const Y = (s, a, b) => so(s * a, s * b), box = (x0, x1, s, a, b, za, zb) => Solid.box(x0, x1, ...Y(s, a, b), za, zb);
    const hole = (p, s, info) => { s.tag(info); p.holes.push({ ...s.cyl, d: 2 * s.cyl.r, stage: 1, info, mod: 'camper' }); return s; }; // cut here, before the siding goes on; listed for the hole table
    // a framed window in a side wall, louvered or open: what it adds to the trims, and what joins later
    const win = (s, w, trim, late) => {
      const yo = fh + PROUD, yi = fh - flat; trim.push(Solid.prism(rr(w, 2.4, 5.4), [rr(w, 0, 3)], ...Y(s, yo, yi), 'y'));
      const nP = Math.ceil((w[1] - w[0]) / 30) - 1; for (let k = 1; k <= nP; k++) { const x = w[0] + ((w[1] - w[0]) * k) / (nP + 1); trim.push(box(x - 1.2, x + 1.2, s, yo, yi, w[2] - 1, w[3] + 1)); } // posts: the top prints as bridges under 30 mm
      if (!P.slats) return;
      const n = Math.max(2, Math.round((w[3] - w[2]) / 6.5)), h = (w[3] - w[2] + 0.3) / n, y1 = s * (fh + 0.3), y0 = s * (yi + 0.1);
      for (let k = 0; k < n; k++) { const q = w[2] - 0.3 + k * h; late.push(Solid.prism([[y1, q], [y0, q + h * 0.55], [y0, q + h * 0.55 + 1.3], [y1, q + 1.3]], [], w[0] - 1, w[1] + 1, 'x')); }
    };

    // ---------------- body ----------------
    const body = api.part('camper_body', { group: 'body', ori: 'up', label: 'Camper body' });
    const trim = [], cut = [], holes = [], late = [], walls = [];
    const back = tubs.filter((q) => q.x1 > xR), tubF = Math.max(xR, ...back.map((q) => q.x1)), tubTop = Math.max(z0, ...back.map((q) => q.topZ)) + fit;
    const yIn = (x) => Math.min(fh, ...tubs.filter((q) => q.x0 < x).map((q) => Math.abs(q.yIn) - fit)); // the floor left between the tubs behind x
    for (const s of [1, -1]) {
      for (const [x0, x1] of [[xR, xR + 5 * ds], [xF - 4 * ds, xF]]) trim.push(box(x0, x1, s, fh, fh - flat, z0, zT)); // the corner trims hide the ribs' ends
      trim.push(box(xR, xF, s, fh, fh - flat, z0, z0 + 3), box(xR, xF, s, fh, fh - flat, zT - 3, zT), box(xR, xF, s, fh, fh - 9, z0, z0 + 2.4)); // bottom, top, floor flange
      trim.push(Solid.prism([[zT, fh - 0.5], [zT, fh - 5.5], [zT - 2, fh - 5.5], [zT - 7, fh - 0.5]].map(([z, y]) => [s * y, z]), [], xR + 0.5, xF - 0.5, 'x')); // a rail along the top, sloped underneath: it keeps the long wall from folding in
      const arch = tubs.filter((q) => q.side === s).map((q) => { const l = archLoop(q, fit, z0 - 30, -1e4, 1e4), b = archLoop(q, fit + 2.6, z0, xR, xF), i = Math.abs(q.yIn) - fit;
        if (b) trim.push(Solid.prism(b, [], ...Y(s, fh + 0.25, fh - flat), 'y')); // the trim around the wheel opening
        if (!l) return null; cut.push(Solid.prism(l, [], ...Y(s, i, 180), 'y')); return Solid.prism(archLoop(q, fit + 1.2, z0 - 30, -1e4, 1e4, 24), [], ...Y(s, i, 180), 'y'); }).filter(Boolean);
      const open = [], wh = inch(17), wl = clamp(inch(30), 20, (xF - xR) * 0.4), x1 = xF - 18, zw = Math.max(tubTop + 12, zB - wh - 14), w1 = [x1 - wl, x1, zw, zw + wh], w2 = [xR + 24, xR + 24 + inch(20), zw, zw + wh];
      if (zw + wh < zT - 8) for (const w of [w1, w2]) if (w === w1 || w2[1] < w1[0] - 12) { win(s, w, trim, late); open.push(grow(w, 0.4)); }
      const hx1 = xF - 12, h = [Math.max(tubF + fit + 8, hx1 - inch(20)), hx1, z0 + 10, z0 + 10 + inch(14)]; // baggage hatch, a raised frame
      if (hx1 - h[0] > 18 && (h[3] < zw - 4 || !open.length)) { trim.push(Solid.prism(rr(h, 0, 2), [rr(h, -1.6, 0.6)], ...Y(s, fh + PROUD, fh - flat), 'y'), Solid.prism(rr(h, -1, 1), [], ...Y(s, fh - 0.3, fh - flat), 'y')); open.push(grow(h, -0.8)); }
      const w = sidingWall(P, xR + 0.6, xF - 0.6, z0 + 0.6, zT - 0.6, open, (a, u, z) => [a, s * (fh - SINK + u), z]);
      walls.push(arch.length ? w.recut(null, Solid.unionAll(arch)) : w);
      trim.push(box(xR, xR + flat, s, fh, fh - 5 * ds, z0, zT));
    }
    trim.push(Solid.box(xR, xR + flat, -fh, fh, zT - 3, zT), Solid.box(xR, xR + flat, -fh, fh, z0, z0 + 3), Solid.box(xR, xR + 9, -fh, fh, z0, z0 + 2.4), Solid.box(xF - 9, xF, -fh, fh, z0, z0 + 2.4));
    const fw = 1.6; trim.push(Solid.box(xF - fw, xF, -fh, fh, z0, zT)); // plain front wall, toward the cab
    if (P.over) for (const s of [1, -1]) cut.push(Solid.prism(gable(...so(s * 2.5, s * (fh - 20)), zB + 14, zT - 8), [], xF - 9.5, xF + 1, 'x')); // the way through into the bunk, either side of a post

    // door, hung on two short screws like the dump body's
    const clearY = yIn(xR + 12), dw = Math.min(inch(24), 2 * (clearY - 9)), dz0 = z0 + 6, dz1 = Math.min(dz0 + inch(66), zT - 12), yh = dw / 2 + 3, rK = hingeR('screw', ds), xA = xR - rK - 0.35;
    const sh = dw >= 20 ? screwHinge('screw', [xA, yh], dz0 - 3, dz1 + 3, rK, hc) : null, rear = [];
    if (dw >= 20) { trim.push(Solid.box(xR, xR + flat, -dw / 2 - 5, dw / 2 + 6, z0, dz1 + 5)); cut.push(Solid.prism(gable(-dw / 2, dw / 2, dz0, dz1), [], xR - 1, xR + flat + 1, 'x')); rear.push([-dw / 2 - 1, dw / 2 + 1, z0, dz1 + 1]); }
    else api.check({ id: 'camperDoor', step: 'extras', level: 'info', msg: 'The camper has no rear door: the wheel tubs leave too little room between them at the back. More rear overhang brings it back.' });
    for (const q of tubs) { // a tub that reaches past the rear wall: a flat trim around its opening there
      const h = tubAt(q, fit, xR, xR + flat); if (h == null) continue;
      const s = q.side, i = Math.abs(q.yIn) - fit; trim.push(box(xR, xR + flat, s, fh, i - 3, z0, Math.min(zT, h + 3))); rear.push([...so(s * (i - 1.5), s * (fh + 1)), z0, h + 1.5]);
    }
    walls.push(sidingWall(P, -(fh - 0.6), fh - 0.6, z0 + 0.6, zT - 0.6, rear, (a, u, z) => [xR + SINK - u, a, z]));

    // roof screw blocks in the corners, sloped underneath so they print without supports
    const rs = [], M2 = { name: 'roof screw pilot', type: 'pilot', fastener: 'M2 self-tapping' };
    for (const s of [1, -1]) for (const e of [1, -1]) {
      const xw = e > 0 ? xF : xR, x1 = xw - e * 9, l = [[zT, xw - e * 0.5], [zT, x1], [zT - 7, x1], [zT - 15, xw - e * 0.5]];
      trim.push(Solid.prism(l, [], ...Y(s, fh - 1, fh - 10), 'y')); rs.push([xw - e * 5, s * (fh - 5.5)]);
      holes.push(hole(body, Solid.cylinder('z', [xw - e * 5, s * (fh - 5.5), zT - 4], 0.85, 9, 16), M2));
    }
    for (const s of [1, -1]) { // and one half way along each side, so the roof holds the walls in the middle too
      const x = (xR + xF) / 2; trim.push(Solid.prism([[zT, fh - 1], [zT, fh - 9], [zT - 7, fh - 9], [zT - 14, fh - 2], [zT - 14, fh - 1]].map(([z, y]) => [s * y, z]), [], x - 4.5, x + 4.5, 'x')); rs.push([x, s * (fh - 5)]);
      holes.push(hole(body, Solid.cylinder('z', [x, s * (fh - 5), zT - 4], 0.85, 9, 16), M2));
    }
    // hold-down: down through the floor flange into bosses under the deck, reached with the roof off
    const cz = ctx.frmClear && ctx.frmClear.zone, cleared = (x, y) => !!cz && cz.sides.includes(Math.sign(y)) && x + 4 > cz.x0;
    const ops = ctx.shk && ctx.shk.need ? ctx.shk.openings : [], sw = ctx.shk ? ctx.shk.wall : 0, yr = Math.min(fh - 15, clearY - 7), steps = (a, b, k) => Array.from({ length: Math.max(0, Math.floor((a - b) / k) + 1) }, (_, i) => a - i * k);
    const deckAt = ([x, y]) => !ops.some((o) => x > o.cut[0] - sw - 4 && x < o.cut[1] + sw + 4 && y > o.cut[2] - sw - 4 && y < o.cut[3] + sw + 4); // the shock openings leave no deck there
    const beside = (x, y) => !tubs.some((q) => Math.sign(y) === q.side && x > q.x0 - fit - 5 && x < q.x1 + fit + 5 && Math.abs(y) > Math.abs(q.yIn) - fit - 5);
    const at = [], lost = [];
    for (const s of [1, -1]) for (const e of [1, -1]) { // the front or rear edge first, then along the side to the next deck that is there
      const x0 = e > 0 ? xF - 7.5 : xR + 7.5, ys = steps(e > 0 ? fh - 15 : yr, 10, 4).map((y) => [x0, s * y]), xs = steps((xF - xR) / 2 - 12, 12, 4).reverse().map((k) => [x0 - e * k, s * (fh - 7)]);
      const p = [ys[0], ...xs, ...ys.slice(1)].filter((q) => q && deckAt(q) && beside(...q))[0]; if (p) at.push(p); else lost.push(e > 0 ? 'front' : 'rear');
    }
    if (lost.length) api.check({ id: 'camperHold', step: 'extras', level: 'warn', msg: `The camper's ${[...new Set(lost)].join(' and ')} screws have no deck under them: the shock openings take it. A longer or wider bed gives them room.` });
    const nShort = at.filter((p) => cleared(...p)).length; // no boss where the front supports were cleared away: a shorter screw holds in the plate
    for (const [x, y] of at) {
      const short = cleared(x, y); trim.push(Solid.cylinder('z', [x, y, z0 + 2], 4.5, 4, 24));
      holes.push(hole(body, Solid.cylinder('z', [x, y, z0 + 2], (3.2 + hc) / 2, 10, 20), { name: 'camper hold-down', type: 'clearance', fastener: `M3x${short ? 8 : 12} self-tapping into the deck` }));
      if (!short) deck.add(2, Solid.cylinder('z', [x, y, (d.under + d.plateBot) / 2 + 0.01], 4, d.plateBot - d.under + 0.02, 24).intersect(Solid.box(xR + 0.01, xF - 0.01, -fh + 0.01, fh - 0.01, d.under - 1, d.topZ)));
      deck.sub(3, Solid.cylinder('z', [x, y, z0 - 5], (2.5 + hc) / 2, 12, 16).tag({ name: 'camper screw pilot', type: 'pilot', fastener: 'M3 self-tapping' }));
    }
    if (nShort) api.check({ id: 'camperShort', step: 'extras', level: 'info', msg: `${nShort} of the camper's deck screws go in where the front supports are cleared away. Use M3×8 there, so they don't reach far into that space. They hold in the deck plate alone.` });
    // the bunk's screws go in from inside, through a 3.2 mm pad, clear of the roof's corner blocks
    const bs = P.over ? [1, -1].flatMap((s) => [zB + 7, zT - 7].map((z) => [s * (fh - 14), z])) : [], M3 = (3.2 + hc) / 2;
    for (const [y, z] of bs) {
      trim.push(Solid.prism([[z - 6, xF - 0.5], [z - 4.4, xF - 3.2], [z + 5, xF - 3.2], [z + 5, xF - 0.5]], [], y - 5.5, y + 5.5, 'y'));
      holes.push(hole(body, Solid.cylinder('x', [xF, y, z], M3, 12, 16), { name: 'bunk screw', type: 'clearance', fastener: 'M3x10 from inside' }));
    }
    const frame = Solid.subtractAll(Solid.unionAll(trim), [...cut, ...holes]);
    const knuckles = sh ? Solid.subtractAll(Solid.unionAll([...sh.A, ...sh.A.map((k) => { const b = k.bbox; return Solid.box(xA, xR + 1, yh - rK * 0.8, yh + rK * 0.8, b.mn[2], b.mx[2]); })]), sh.postCuts.map((h) => hole(body, h, h.holeInfo))) : null;
    body.add(0, Solid.unionLocal([frame, ...walls, ...late, ...(knuckles ? [knuckles] : [])]));
    if (sh) doorPart(api, P, { sh, xA, rK, yh, dw, za: dz0 - 3, zb: dz1 + 3 });

    // ---------------- roof: flat underneath, seams, a vent and a drip edge on top ----------------
    const ov = 1.5, x1 = xF - 0.2, R = [Solid.box(xR - ov, x1, -(fh + ov), fh + ov, zT, zr)], nS = Math.max(2, Math.round((xF - xR) / inch(24)));
    for (let k = 1; k < nS; k++) { const x = xR + ((xF - xR) * k) / nS; R.push(Solid.box(x - 0.8, x + 0.8, -(fh + ov), fh + ov, zr - 0.1, zr + 0.6)); }
    for (const s of [1, -1]) R.push(box(xR - ov, x1, s, fh + ov, fh + ov - 2, zr - 0.1, zr + 1));
    const v = inch(14) / 2, vx = (xR + xF) / 2; R.push(Solid.box(vx - v, vx + v, -v, v, zr - 0.1, zr + 2.4), Solid.box(vx - v - 1.2, vx + v + 1.2, -v - 1.2, v + 1.2, zr - 0.1, zr + 1.2));
    const rp = api.part('camper_roof', { group: 'body', ori: 'up', label: 'Camper roof' }); rp.add(0, sh ? Solid.unionAll(R).subtract(Solid.box(xR - ov - 1, xR + 0.4, yh - 3.5, yh + 3.5, zT - 1, zr + 3)) : Solid.unionAll(R)); // room for a screwdriver over the door's hinge
    for (const [x, y] of rs) rp.sub(1, Solid.cylinder('z', [x, y, zr], (2.2 + hc) / 2, 8, 16).tag({ name: 'roof screw', type: 'clearance', fastener: 'M2x8' }));

    if (P.over) bunkPart(api, P, { bs, win, hole });
    if (at.length > nShort) api.bom({ kind: 'screw', qty: at.length - nShort, size: 'M3', len: 12, need: 12, what: 'camper to deck (self-tapping)' });
    if (nShort) api.bom({ kind: 'screw', qty: nShort, size: 'M3', len: 8, need: 8, what: 'camper to deck, where the front supports are cleared away (self-tapping)' });
    api.bom({ kind: 'screw', qty: 6, size: 'M2', len: 8, need: 8, what: 'camper roof (self-tapping)' });
    api.feature({ name: 'camper body', group: 'body', bb: [xR, xF, -fh, fh, z0, zT] });
    api.dim({ id: 'camperH', label: `camper ${(zr - z0).toFixed(0)}`, a: [xF - 20, fh + 10, z0], b: [xF - 20, fh + 10, zr], cls: 'amb' });
    checks(api, P, tubs);
  },
};

function doorPart(api, P, { sh, xA, rK, yh, dw, za, zb }) { // flat on the plate; the frame, panel and handle face the rear
  const xf = xA + rK, xr = xf - 3, ye = -dw / 2 - 3, wy = dw / 2 - 11, w0 = za + (zb - za) * 0.55, w1 = zb - 10, yz = (y0, y1, a, b, r) => roundRect(y0, y1, a, b, r, 4);
  const solid = [Solid.box(xr, xf, ye, yh, za, zb), Solid.box(xr - 2.4, xr + 0.1, ye + 3, ye + 5.5, w0 - 8, w0 + 6)], gone = [], window = wy > 6 && w1 - w0 > 12;
  if (window) { solid.push(Solid.prism(yz(-wy - 2.4, wy + 2.4, w0 - 2.4, w1 + 2.4, 5), [], xr - 0.6, xr + 0.1, 'x')); gone.push(Solid.prism(yz(-wy, wy, w0, w1, 3), [], xr - 2, xf + 1, 'x'));
    if (w0 - za > 30) solid.push(Solid.prism(yz(-wy, wy, za + 9, w0 - 10, 2), [yz(-wy + 1.6, wy - 1.6, za + 10.6, w0 - 11.6, 1.5)], xr - 0.6, xr + 0.1, 'x')); }
  const edge = (a, b) => Solid.box(xr - 1, xf + 1, yh - rK - 0.35, yh + 1, a, b);
  let door = Solid.subtractAll(Solid.unionAll(solid), [...gone, ...sh.clearA.map((k, i) => edge(i ? k.bbox.mn[2] : za - 1, k.bbox.mx[2])), edge(...sh.headRoom)]);
  door = Solid.unionAll([door, ...sh.B, ...sh.B.map((k) => Solid.box(xA, xf, yh - 0.5, yh + 0.6, k.bbox.mn[2], k.bbox.mx[2]))]);
  const p = api.part('camper_door', { group: 'body', ori: 'faceDown', label: 'Camper door' }); p.add(0, door); for (const h of sh.leafCuts) p.sub(1, h);
  api.bom({ kind: 'screw', qty: 2, size: sh.S.name, len: sh.L, need: sh.L, what: 'camper door hinge: 1 from below and 1 from above (self-tapping)' });
  api.check({ id: 'hingeScrews', step: 'extras', level: 'info', msg: `The camper door hangs on two ${sh.S.name}×${sh.L} screws. Put the lower one in from below before the camper goes on the deck, drop the door over its tip, then add the upper one from above. Leave them loose enough that the door turns.` });
}

// the bunk over the cab: one shell that stands on its open back, every slope 45 degrees or steeper, with a flat front window
function bunkPart(api, P, { bs, win, hole }) {
  const { ctx } = api, { wall: t, zB, zT, zr, xF, L, fh, flat } = P, inch = ctx.inch, hc = ctx.mat.holeComp, H = zr - zB, x1 = xF + L, chin = Math.min(12, L / 4), f = 7, c45 = Math.SQRT1_2;
  const r = clamp(H * 0.55, 15, Math.min(45, L * 0.7)), dr = r * (1 - c45) + f, cx = x1 - f - r * c45, cz = zr - r;
  const pts = [[xF, zB], [x1 - chin, zB], [x1, zB + chin], [x1, zr - dr], [x1 - f, zr - dr + f]];
  for (let k = 1; k <= 6; k++) { const q = Math.PI / 4 + (k / 6) * (Math.PI / 4); pts.push([cx + r * Math.cos(q), cz + r * Math.sin(q)]); } pts.push([xF, zr]);
  const inset = (m) => { // the outline moved in by m, its back edge left where it is
    const n = pts.length, ln = pts.map((p, i) => { const q = pts[(i + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz), mm = i === n - 1 ? 0 : m; return [p[0] - (dz / l) * mm, p[1] + (dx / l) * mm, dx, dz]; });
    return ln.map((B, i) => { const A = ln[(i - 1 + n) % n], den = A[2] * B[3] - A[3] * B[2], u = ((B[0] - A[0]) * B[3] - (B[1] - A[1]) * B[2]) / den; return [A[0] + A[2] * u, A[1] + A[3] * u]; }); };
  const zx = (l) => l.map(([x, z]) => [z, x]), pr = (l, a, b) => Solid.prism(zx(l), [], ...so(a, b), 'y'), band = (m) => [...pts, ...inset(m).reverse()]; // a strip of width m along the outline, open at the back
  // stiffeners under the roof, front to back: they print straight up, and keep the thin roof from folding when something presses on it
  const deep = Math.min(7, H * 0.12), fin = [...pts.slice(4), ...inset(deep).slice(4).reverse()], nF = Math.max(3, 2 * Math.round(fh / 34) - 1), fins = Array.from({ length: nF }, (_, k) => ((k + 1) / (nF + 1) - 0.5) * 2 * fh).map((y) => pr(fin, y - 1, y + 1));
  const trim = [...fins, pr(band(t), -(fh - 0.3), fh - 0.3), Solid.box(xF, xF + 2.4, -fh, fh, zB, zr)], late = [], walls = [], holes = [];
  const cut = [Solid.box(xF - 1, xF + 2.5, -(fh - 20), fh - 20, zB + 14, zT - 8)];
  for (const s of [1, -1]) {
    trim.push(pr(band(flat + 2.2), s * fh, s * (fh - flat)));
    const wl = Math.min(inch(18), L * 0.5), wh = Math.min(inch(12), H - 24), xc = xF + L * 0.42, w = [xc - wl / 2, xc + wl / 2, zB + (H - wh) / 2, zB + (H + wh) / 2], open = [];
    if (wl >= 14 && wh >= 10 && w[0] > xF + 5) { win(s, w, trim, late); open.push(grow(w, 0.4)); }
    walls.push(sidingWall(P, xF + 0.6, x1 - 0.6, zB + 0.6, zr - 0.6, open, (a, u, z) => [a, s * (fh - SINK + u), z]).intersect(pr(inset(flat + 1), s * (fh + 1), s * (fh - 9))));
  }
  for (const [y, z] of bs) { const s = Math.sign(y); trim.push(Solid.box(xF, xF + 9, ...so(s * (fh - 1), s * (fh - 19.5)), Math.max(zB, z - 5), Math.min(zr, z + 5)));
    holes.push([Solid.cylinder('x', [xF + 3.8, y, z], (2.5 + hc) / 2, 8.4, 16), { name: 'bunk screw pilot', type: 'pilot', fastener: 'M3 self-tapping' }]); }
  const f0 = zB + chin + 3, f1 = zr - dr - 2, yw = fh * 0.62; // the front window, in three panes
  if (f1 - f0 > 8) { trim.push(Solid.prism(roundRect(-yw - 2, yw + 2, f0 - 1.8, f1 + 1.8, 3, 4), [], x1 - 1, x1 + 0.5, 'x')); cut.push(Solid.prism(roundRect(-yw, yw, f0, f1, 2.5, 4), [], x1 - t - 1, x1 + 2, 'x'));
    for (const y of [-yw / 3, yw / 3]) late.push(Solid.box(x1 - t + 0.1, x1 + 0.4, y - 1.2, y + 1.2, f0 - 0.5, f1 + 0.5)); }
  if (P.floorOpen) { // a pointed opening, so the floor prints standing up without supports
    const e = x1 - chin - 10, w = Math.min(fh - 24, e - xF - 14); if (e - xF > 24) cut.push(Solid.prism([[xF + 10, -w], [e - w, -w], [e, 0], [e - w, w], [xF + 10, w]], [], zB - 1, zB + t + 0.2, 'z')); }
  const p = api.part('camper_bunk', { group: 'body', ori: 'standBack', label: 'Camper bunk', overCab: true });
  p.add(0, Solid.unionLocal([Solid.subtractAll(Solid.unionAll(trim), [...cut, ...holes.map(([h, info]) => hole(p, h, info))]), ...walls, ...late]));
  api.bom({ kind: 'screw', qty: 4, size: 'M3', len: 10, need: 10, what: 'camper bunk to body, from inside (self-tapping)' });
  api.feature({ name: 'camper bunk', group: 'body', bb: [xF, x1, -fh, fh, zB, zr] });
  api.dim({ id: 'camperBunk', label: `bunk ${L.toFixed(0)}`, a: [xF, fh + 10, zr + 6], b: [x1, fh + 10, zr + 6], cls: 'amb' });
}

function checks(api, P, tubs) {
  const { ctx } = api, r = ctx.r, bad = (id, step, msg, label, set) => api.check({ id, step, level: 'bad', msg, fix: { label, set } });
  if (P.over) {
    const g = P.zB - ctx.cab.roofZ, six = { label: 'Gap 6 mm', set: { 'camper.roofGap': 6 } };
    if (g < 3) api.check({ id: 'camperRoof', step: 'cab', level: 'warn', msg: `The camper's bunk clears the cab roof by only ${g.toFixed(1)} mm. Body flex may make them touch.`, fix: six });
    else api.check({ id: 'camperRoof', step: 'cab', level: 'ok', msg: `Camper bunk ${g.toFixed(1)} mm over the cab roof, reaching ${P.L.toFixed(0)} mm forward.` });
  }
  if (tubs.some((q) => !q.round)) api.check({ id: 'camperBoxed', step: 'print', level: 'info', msg: "The camper's wheel openings have a flat top with square tubs or cut-outs, so they print as a long bridge. Round tubs print cleaner." });
  for (const [on, name, path] of [[r.rack.on, 'headache rack', 'rack.on'], [r.cage && r.cage.on, 'bed cage', 'cage.on'], [r.ladder.on, 'ladder rack', 'ladder.on']])
    if (on) bad('camperClash_' + path.split('.')[0], 'extras', `The ${name} stands where the camper goes.`, `Turn the ${name} off`, { [path]: false });
  const onDeck = (b) => b.type === 'lowside' || b.type === 'crossbox';
  if (r.boxes.some(onDeck)) bad('camperClash_boxes', 'extras', 'A toolbox stands on the deck where the camper goes.', 'Remove the boxes on the deck', { boxes: r.boxes.filter((b) => !onDeck(b)) });
  if (r.stakes.sides === 'stake') bad('camperClash_sides', 'extras', 'The removable stake sides stand where the camper goes.', 'Turn the stake sides off', { 'stakes.sides': 'none' });
  if (ctx.edge.lip) bad('camperClash_lip', 'mounts', "The deck's raised side rail stands where the camper's walls go.", 'Turn the side rail off', { 'frm.edge.lip': 'off' });
}
