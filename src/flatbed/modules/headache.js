// modules/headache.js — headache rack. Own size and detail scale (independent of the deck);
// prints separately (M3 bolt tabs or pegs) or integral with the deck.
import { Solid, roundRect } from '../csg.js';
import { clamp, stockScrew, offsetConvex } from '../kernel.js';
import { UP, DOWN, PX, NX, PY, inwardYZ, inwardAt, polyNormals, polyNormals2, rotateSeamY, avg } from '../seams.js';

export const headacheModule = {
  id: 'headache', label: 'Headache rack',
  enabled: (ctx) => !!ctx.r.rack.on,
  build(api) {
    const { ctx } = api, d = ctx.deck, rk = ctx.r.rack, hc = ctx.mat.holeComp;
    const rds = clamp(+rk.detailScale || 1, 0.5, 2);
    const w = rk.w == null ? 2 * d.fHalf : clamp(+rk.w, 40, 400);
    const h = rk.h == null ? clamp(ctx.cab.roofZ - d.topZ - 5, 20, 200) : clamp(+rk.h, 20, 250);
    const dep = clamp(+rk.d || 10, 4, 40);
    const P = clamp((+rk.post || 6) * rds, 2, 30);
    const integral = rk.print === 'integral' || rk.attach === 'integral';
    const tabsOn = !integral && (rk.attach === 'bolts' || rk.attach === 'both');
    const hiddenOn = !integral && (rk.attach === 'hidden' || rk.attach === 'both');
    if (integral && (rk.attach === 'hidden' || rk.attach === 'both')) api.check({ id: 'hiddenIntegral', step: 'rack', level: 'info', msg: 'Hidden rack bolts only apply to a separate rack; this rack prints as part of the deck, so there is nothing to bolt.' });
    const xF = d.xF, x0 = xF - dep, z0 = d.topZ - (integral ? 0.05 : 0), zTop = d.topZ + h; // integral: sink 0.05 into the deck
    const parts = [], subs = [];
    const bb = 0.8 * P; // bottom bar depth (also used by lean)
    const prof = ctx.rack.profile, shaped = prof.corner !== 'square';
    for (const n of prof.notes) api.check({ id: 'rackCorner', step: 'rack', level: 'info', msg: `Rack: ${n}.` });
    if (shaped) buildShaped(api, ctx, rk, prof, { x0, xF, z0, zTop, w, h, dep, P, rds, parts, integral, heavyMesh: hiddenOn });
    else {
    // posts, top bar, bottom bar
    for (const s of [1, -1]) parts.push(Solid.box(x0, xF, s * (w / 2 - P), s * (w / 2), z0, zTop));
    parts.push(Solid.box(x0, xF, -w / 2 + 0.01, w / 2 - 0.01, zTop - P, zTop));
    parts.push(Solid.box(x0, xF, -w / 2 + 0.01, w / 2 - 0.01, z0, z0 + bb));
    const yo = w / 2 - P + 0.05, zb = z0 + bb - 0.05, zt = zTop - P + 0.05;
    const ti = Math.min(dep, 3 * rds), G = { xF, dep, integral }, xb = fillX(G, dep * 0.6), xs = fillX(G, ti), xm = fillX(G, 1.6);
    const st = clamp((+rk.slatT || 3) * rds, 1, 12);
    const n = clamp(Math.round(+rk.slats || 4), 1, 20);
    const style = rk.style;
    if (zt - zb > 4) {
      if (style === 'slats') {
        for (let k = 1; k <= n; k++) { const zc = zb + ((zt - zb) * k) / (n + 1); parts.push(Solid.box(xb - (dep * 0.6) / 2, xb + (dep * 0.6) / 2, -yo, yo, zc - st / 2, zc + st / 2)); }
      } else if (style === 'ladder') {
        for (let k = 1; k <= n; k++) { const yc = -yo + (2 * yo * k) / (n + 1); parts.push(Solid.box(xb - (dep * 0.6) / 2, xb + (dep * 0.6) / 2, yc - st / 2, yc + st / 2, zb, zt)); }
      } else if (style === 'solid' || style === 'window') {
        let holes = [];
        if (style === 'window') {
          const ww = Math.min(0.62 * w, w - 2 * P - 8);
          let wz0 = Math.max(zb + 4, ctx.cab.winBot), wz1 = Math.min(zt - 4, ctx.cab.winTop);
          if (wz1 - wz0 < 8) { wz0 = zb + 0.3 * (zt - zb); wz1 = zt - 4; }
          if (wz1 - wz0 > 4 && ww > 8) holes = [roundRect(-ww / 2, ww / 2, wz0, wz1, Math.min(5, (wz1 - wz0) / 3))];
          api.feature({ name: 'rack window', group: 'rack', bb: [x0, xF, -ww / 2, ww / 2, wz0, wz1], kind: 'hole' });
        }
        parts.push(Solid.prism([[-yo, zb], [yo, zb], [yo, zt], [-yo, zt]], holes, xs - ti / 2, xs + ti / 2, 'x'));
      } else if (style === 'bands') {
        parts.push(...bandSolids(api, ctx, rk, { yo, zb, zt, x0, xF, dep, P, rds, integral, keep: null }));
      } else if (style === 'mesh') {
        const hole = clamp(+rk.mesh || 4, 1.5, 20), bar = 1.2 * rds, pitch = hole + bar;
        const holes = [];
        const ny = Math.floor((2 * yo - bar) / pitch), nz = Math.floor((zt - zb - bar) / pitch);
        const oy = -((ny * pitch - bar) / 2) - bar / 2, oz = (zb + zt) / 2 - (nz * pitch - bar) / 2 - bar / 2;
        for (let a = 0; a < ny; a++) for (let b = 0; b < nz; b++) { const y = oy + bar + a * pitch, z = oz + bar + b * pitch; holes.push([[y, z], [y + hole, z], [y + hole, z + hole], [y, z + hole]]); }
        const mp = Solid.prism([[-yo, zb], [yo, zb], [yo, zt], [-yo, zt]], holes, xm - 0.8, xm + 0.8, 'x'); if (hiddenOn && holes.length > 20) mp._heavy = true;
        parts.push(mp);
      }
    }
    }
    // top light bar
    let barTop = zTop;
    if (rk.topBar && rk.topBar !== 'none') {
      const N = rk.topBar === 'rect17' ? 17 : rk.topBar === 'rect22' ? 22 : 0;
      const bw = N ? N + 6 : 54, bh = 8 * rds;
      if (shaped && bw / 2 > prof.flatHalf - 0.5) api.check({ id: 'rackBar', step: 'rack', level: 'warn', msg: `Light bar (${bw} mm) is wider than the flat top between the corners (${(2 * prof.flatHalf).toFixed(0)} mm); it overhangs the corners.` });
      parts.push(Solid.box(x0, xF, -bw / 2, bw / 2, zTop - 0.02, zTop + bh));
      const zc = zTop + bh / 2;
      if (N) subs.push(Solid.box(xF - 4, xF + 1, -N / 2, N / 2, zc - 2.5, zc + 2.5));
      else for (const k of [-1.5, -0.5, 0.5, 1.5]) subs.push(Solid.cylinder('x', [xF - 3, k * 12, zc], (5.1 + hc) / 2, 8, 20));
      barTop = zTop + bh;
      api.bom({ kind: 'part', qty: N ? 1 : 4, size: N ? `${N} mm light bar` : '5 mm LED', what: 'rack light bar' });
    }
    // rack lights (v0.3): pods on the rear face of the upper posts, or marker dimples on the top bar
    rackLights(api, ctx, rk, { x0, xF, zTop, w, P, rds, hc, prof, shaped, parts, subs, integral });
    // attachment
    const tabL = 10 * rds, tabT = 3 * rds;
    const feet = [];
    if (tabsOn) {
      for (const s of [1, -1]) {
        const tabW = Math.max(P, 9 * rds), xh = x0 - tabL / 2;
        let yC = s * Math.min(w / 2 - tabW / 2, d.fHalf - 4.5), ty0 = s * (w / 2 - tabW), ty1 = s * (w / 2);
        const zn = ctx.clr.side && ctx.clr.side[s].toRack && ctx.style !== 'service' ? ctx.zones.find((q) => q.side === s && q.needed) : null;
        if (zn) { const lim = zn.yIn - ctx.clr.wall - 1; ty0 = s * (lim - tabW); ty1 = s * lim; yC = s * (lim - tabW / 2); } // inboard of the side boxes
        parts.push(Solid.box(x0 - tabL, x0 + 0.02, ty0, ty1, z0, z0 + tabT));
        subs.push(Solid.cylinder('z', [xh, yC, z0 + tabT / 2], (3.2 + hc) / 2, tabT + 2, 20));
        feet.push([xh, yC]);
      }
      const L = tabT + d.plateT + 6;
      api.bom({ kind: 'screw', qty: 2, size: 'M3', len: stockScrew(L), need: L, what: 'rack tabs into deck bosses (self-tapping)', math: `${tabT.toFixed(1)} tab + ${d.plateT} plate + 6 thread = ${L.toFixed(2)}` });
    }
    if (!integral && rk.attach === 'pegs') {
      const pd = clamp(+rk.pegD || 4, 2, 10), pl = clamp(+rk.pegL || 6, 2, 12);
      for (const s of [1, -1]) {
        const yC = s * (w / 2 - P / 2);
        parts.push(Solid.cylinder('z', [xF - dep / 2, yC, z0 - pl / 2 + 0.01], pd / 2, pl + 0.02, 20));
        feet.push([xF - dep / 2, Math.sign(yC) * Math.min(Math.abs(yC), d.fHalf - 4.5), pd + 2 * ctx.fit, pl + 0.5]);
      }
    }
    // perforated / mesh plates carry thousands of faces: the light frame is folded, cut and posed first, and
    // each heavy plate is added once at the end (global BSP cuts through a plate full of holes are slow and fragile)
    let rack = Solid.unionAll(parts.filter((q) => !q._heavy));
    let heavy = parts.filter((q) => q._heavy);
    rack = Solid.subtractAll(rack, subs);
    const lean = clamp(+rk.lean || 0, 0, 20);
    const hid = hiddenOn ? hiddenPlan(ctx, rk, { w, P, dep, xF }) : null;
    if (lean > 0) {
      // leaned: heavy plates join while everything is still square to the axes (robust), then the whole rack
      // is posed. Hidden-bolt holes are pre-tilted in the frame so they end up vertical, and cut in the sole.
      const holes = hid ? hiddenHoles(hid, z0) : [];
      if (holes.length) rack = rack.subtract(Solid.unionAll(holes.map((c) => c.rotate('y', lean, [x0, 0, z0]))));
      for (const hv of heavy) rack = rack.union(hv);
      heavy = [];
      rack = rack.rotate('y', -lean, [x0, 0, z0]);
      const soleH = Math.max(dep * Math.sin((lean * Math.PI) / 180) + bb, hid ? (hid.fix === 'insert' ? 7 : hid.depth + 0.5) : 0); // hidden screws stay vertical; the sole is the insert foot
      // v0.36.0 (H2): the foot's front is cut to the lean, so the rack lies flat on its leaning face
      // and stops where that cut would pass the rack's back (a shallow rack on thick posts)
      const a = (lean * Math.PI) / 180, zl = z0 + (integral ? soleH : Math.min(soleH, (dep / Math.cos(a) - 0.5) / Math.tan(a))), fx = (z) => Math.min(xF, x0 + dep / Math.cos(a) - (z - z0) * Math.tan(a)), zk = z0 + (dep / Math.cos(a) - dep) / Math.tan(a);
      let sole = integral ? Solid.box(x0, xF, -w / 2, w / 2, z0, zl) : Solid.prism([[z0, x0], [zl, x0], [zl, fx(zl)], [zk, xF], [z0, xF]], [], -w / 2, w / 2, 'y');
      if (holes.length) sole = Solid.subtractAll(sole, holes);
      rack = Solid.unionAll([rack, sole]).intersect(Solid.box(x0 - 400, xF + 1, -w, w, z0, 600));
    }
    if (hid) rack = hiddenRack(api, ctx, rk, rack, hid, { x0, xF, z0, w, P, dep, hc, sole: lean > 0, lean });
    for (const hv of heavy) rack = rack.union(hv);
    const deck = api.part('deck');
    if (integral) {
      deck.add(2, rack);
      // not for upright rungs or a filled panel
      if (!['solid', 'ladder'].includes(rk.style) && !(rk.style === 'bands' && (rk.bands || []).length && rk.bands.every((b) => b.fill === 'solid'))) api.check({ id: 'rackBridges', step: 'rack', level: 'info', msg: "The rack's bars print as long bridges. Print it as a separate part to have them flat on the bed." }); // v0.36.0 (D5)
    } else {
      const p = api.part('rack', { group: 'rack', ori: lean > 0 ? `faceDown:${lean}` : 'faceDown', split: 'y', label: 'Headache rack' });
      p.add(0, rack);
      if (ctx.r.deck.surface === 'diamond') { /* rack sits on the textured deck: leave the pattern */ }
    }
    // deck bosses + holes for the feet
    if (hid) hiddenDeck(api, ctx, deck, hid, { hc });
    for (const f of feet) {
      const isPeg = f.length > 2;
      const bossR = isPeg ? (f[2] + 5) / 2 : 4;
      let boss = Solid.cylinder('z', [f[0], f[1], (d.under + d.plateBot) / 2 + 0.01], bossR, d.plateBot - d.under + 0.02, 24);
      boss = boss.intersect(Solid.box(d.xR, d.xF, -d.fHalf + 0.01, d.fHalf - 0.01, d.under - 1, d.topZ));
      deck.add(2, boss);
      if (isPeg) deck.sub(3, Solid.cylinder('z', [f[0], f[1], d.topZ - f[3] / 2 + 0.5], (f[2] + hc) / 2, f[3] + 1, 20).tag({ name: 'rack peg socket', type: 'socket', fastener: `rack peg Ø${f[2]}` }));
      else deck.sub(3, Solid.cylinder('z', [f[0], f[1], d.topZ - 5], (2.5 + hc) / 2, 12, 16).tag({ name: 'rack bolt pilot', type: 'pilot', fastener: 'M3 self-tapping down through the rack foot' }));
    }
    rackSeams(api, ctx, rk, { x0, xF, z0, zTop, w, P, dep, rds, prof, shaped, bb, integral, tabsOn, tabT, tabL, lean, feet });
    if (!integral) api.noWeld([x0 - (tabsOn ? tabL : 0) - 0.5, xF + 0.5, -w / 2 - 0.5, w / 2 + 0.5, d.topZ - 3, d.topZ + 2]); // the rack's footprint on the deck is a mating face
    if (feet.length && !feet[0][2]) api.anchors.rackFeet = feet;
    api.anchors.rack = { x0: x0 - (feet.length && tabsOn ? tabL : 0), x1: xF, w, top: barTop };
    api.feature({ name: 'headache rack', group: 'rack', bb: [x0, xF, -w / 2, w / 2, z0, barTop], poly: shaped ? prof.outer : null });
    api.dim({ id: 'rackH', label: `rack ${h.toFixed(0)}`, a: [xF + 6, w / 2 + 6, z0], b: [xF + 6, w / 2 + 6, zTop], cls: 'amb' });
    api.dim({ id: 'cabGap', label: `gap ${ctx.cab.gap.toFixed(1)}`, a: [xF, 0, zTop + 6], b: [ctx.cab.backX, 0, zTop + 6], cls: ctx.cab.gap < 3 ? 'bad' : '' });
    if (barTop > ctx.cab.roofZ + 10) api.check({ id: 'rackRoof', step: 'rack', level: 'info', msg: `Rack top (z ${barTop.toFixed(0)}) stands ${(barTop - ctx.cab.roofZ).toFixed(0)} mm above the cab roof.` });
    if (P < 3 * ctx.lineW) api.check({ id: 'rackPost', step: 'rack', level: 'warn', msg: `Rack posts ${P.toFixed(1)} mm are thinner than 3 lines.` });
  },
};

// ---- rack with angled or rounded top corners: frame from the (y, z) profile, infill clipped to it ----
function clipConvex(subject, clip) { // Sutherland–Hodgman, both CCW convex
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length], inp = out; out = [];
    const side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    for (let j = 0; j < inp.length; j++) {
      const p = inp[j], q = inp[(j + 1) % inp.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
  }
  return out;
}
// v0.36.0 (Headache_Rack_Prints_Flat_Spec.md H1): centre (x) of a bar or plate t deep: flush with the front face, so it prints on the bed; a rack built into the deck prints standing up and keeps its infill in the middle
const fillX = (g, t) => (g.integral ? g.xF - g.dep / 2 : g.xF - t / 2);
const inset = (poly, e) => offsetConvex(poly, poly.map(() => e));
function spanAt(poly, z) { // y half-extent of a convex polygon at height z
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if ((a[1] - z) * (b[1] - z) <= 0 && a[1] !== b[1]) { const y = a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]); lo = Math.min(lo, y); hi = Math.max(hi, y); }
  }
  return hi > lo ? (hi - lo) / 2 : 0;
}
function buildShaped(api, ctx, rk, prof, g) {
  const { x0, xF, dep, P, rds, parts } = g;
  parts.push(Solid.prism(prof.outer, [prof.inner], x0, xF, 'x'));
  const innerX = inset(prof.inner, -0.05) || prof.inner; // reaches 0.05 into the frame for a clean union
  const ti = Math.min(dep, 3 * rds), xb = fillX(g, dep * 0.6), xs = fillX(g, ti), xm = fillX(g, 1.6), st = clamp((+rk.slatT || 3) * rds, 1, 12);
  const n = clamp(Math.round(+rk.slats || 4), 1, 20);
  let zb = Infinity, zt = -Infinity, ymax = 0;
  for (const q of prof.inner) { zb = Math.min(zb, q[1]); zt = Math.max(zt, q[1]); ymax = Math.max(ymax, Math.abs(q[0])); }
  if (zt - zb <= 4) return;
  const style = rk.style;
  if (style === 'slats' || style === 'ladder') {
    const bars = []; let dropped = 0;
    for (let k = 1; k <= n; k++) {
      if (style === 'slats') {
        const zc = zb + ((zt - zb) * k) / (n + 1);
        if (2 * spanAt(prof.inner, zc) < 3 * P) { dropped++; continue; }
        bars.push(Solid.box(xb - dep * 0.3, xb + dep * 0.3, -ymax - 1, ymax + 1, zc - st / 2, zc + st / 2));
      } else {
        const yc = -ymax + (2 * ymax * k) / (n + 1);
        bars.push(Solid.box(xb - dep * 0.3, xb + dep * 0.3, yc - st / 2, yc + st / 2, zb - 1, zt + 1));
      }
    }
    if (dropped) api.check({ id: 'rackSlat', step: 'rack', level: 'info', msg: `Rack: ${dropped} slat${dropped > 1 ? 's' : ''} in the corner area would be shorter than 3 posts and ${dropped > 1 ? 'were' : 'was'} left out.` });
    if (bars.length) parts.push(Solid.unionAll(bars).intersect(Solid.prism(innerX, [], x0 - 1, xF + 1, 'x')));
  } else if (style === 'solid' || style === 'window') {
    let holes = [];
    if (style === 'window') {
      const w = g.w, ww = Math.min(0.62 * w, w - 2 * P - 8);
      let wz0 = Math.max(zb + 4, ctx.cab.winBot), wz1 = Math.min(zt - 4, ctx.cab.winTop);
      if (wz1 - wz0 < 8) { wz0 = zb + 0.3 * (zt - zb); wz1 = zt - 4; }
      const lim = inset(prof.inner, 4);
      if (wz1 - wz0 > 4 && ww > 8 && lim) {
        const win = clipConvex(roundRect(-ww / 2, ww / 2, wz0, wz1, Math.min(5, (wz1 - wz0) / 3)), lim);
        if (win.length >= 3) {
          holes = [win];
          let ya = Infinity, yb = -Infinity, za = Infinity, zc = -Infinity; for (const q of win) { ya = Math.min(ya, q[0]); yb = Math.max(yb, q[0]); za = Math.min(za, q[1]); zc = Math.max(zc, q[1]); }
          api.feature({ name: 'rack window', group: 'rack', bb: [x0, xF, ya, yb, za, zc], kind: 'hole' });
        }
      }
    }
    parts.push(Solid.prism(innerX, holes, xs - ti / 2, xs + ti / 2, 'x'));
  } else if (style === 'bands') {
    parts.push(...bandSolids(api, ctx, rk, { yo: ymax + 1, zb, zt, integral: g.integral, x0, xF, dep, P, rds, keep: prof.inner, clipPoly: innerX }));
  } else if (style === 'mesh') {
    const hole = clamp(+rk.mesh || 4, 1.5, 20), bar = 1.2 * rds, pitch = hole + bar;
    const keep = inset(prof.inner, bar);
    const holes = [];
    if (keep) {
      const inside = (y, z) => keep.every((a, i) => { const b = keep[(i + 1) % keep.length]; return (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (y - a[0]) >= 0; });
      const ny = Math.floor((2 * ymax - bar) / pitch), nz = Math.floor((zt - zb - bar) / pitch);
      const oy = -((ny * pitch - bar) / 2) - bar / 2, oz = (zb + zt) / 2 - (nz * pitch - bar) / 2 - bar / 2;
      for (let a = 0; a < ny; a++) for (let b = 0; b < nz; b++) {
        const y = oy + bar + a * pitch, z = oz + bar + b * pitch;
        if (inside(y, z) && inside(y + hole, z) && inside(y + hole, z + hole) && inside(y, z + hole)) holes.push([[y, z], [y + hole, z], [y + hole, z + hole], [y, z + hole]]);
      }
    }
    const mp = Solid.prism(innerX, holes, xm - 0.8, xm + 0.8, 'x'); if (g.heavyMesh && holes.length > 20) mp._heavy = true;
    parts.push(mp);
  }
}

// ---- banded rack (v0.3): horizontal bands of different fills, top to bottom, crossbars between ----
const ngon = (cy, cz, r, n = 12) => { const o = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; o.push([cy + r * Math.cos(a), cz + r * Math.sin(a)]); } return o; };
const stadium = (cy, z0, z1, wid, seg = 6) => { const r = wid / 2, o = []; for (let i = 0; i <= seg; i++) { const a = Math.PI + (i / seg) * Math.PI; o.push([cy + r * Math.cos(a), z0 + r + r * Math.sin(a)]); } for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI; o.push([cy + r * Math.cos(a), z1 - r + r * Math.sin(a)]); } return o; };
const insidePoly = (poly, y, z) => poly.every((a, i) => { const b = poly[(i + 1) % poly.length]; return (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (y - a[0]) >= 0; });
export const BAND_FILLS = ['perforated', 'mesh', 'slots', 'louver', 'slats', 'solid', 'open'];
function bandSolids(api, ctx, rk, g) {
  const { yo, zb, zt, x0, xF, dep, P, rds } = g, xb = fillX(g, dep * 0.6);
  const list = (Array.isArray(rk.bands) && rk.bands.length ? rk.bands : [{ h: 1, fill: 'mesh' }]).slice(0, 6);
  const wts = list.map((b) => clamp(+b.h || 0, 0.05, 10)), tot = wts.reduce((a, b) => a + b, 0);
  const bar = clamp(0.8 * P, 1.2, 12), n = list.length;
  const usable = (zt - zb) - bar * (n - 1);
  const out = [], inch = ctx.inch, bar2 = 1.2 * rds, ti = Math.min(dep, 3 * rds), plateT = Math.min(dep, 1.6 * rds);
  if (usable < 3 * n) { api.check({ id: 'rackBands', step: 'rack', level: 'info', msg: `Rack: ${n} bands don't fit in ${(zt - zb).toFixed(0)} mm; using one mesh band.` }); return bandSolids(api, ctx, { ...rk, bands: [{ h: 1, fill: 'mesh' }] }, g); }
  const keep = g.keep ? (offsetConvex(g.keep, g.keep.map(() => bar2)) || null) : null;
  const okHole = (loop) => !keep || loop.every((q) => insidePoly(keep, q[0], q[1]));
  // shaped corners: plate outlines are clipped in 2D (cheap); bars and slats are intersected with the opening
  const clipS = g.clipPoly ? Solid.prism(g.clipPoly, [], x0 - 1, xF + 1, 'x') : null;
  const push = (sol) => { if (sol && !sol.empty) out.push(clipS ? sol.intersect(clipS) : sol); };
  let z = zt;
  list.forEach((b, i) => {
    const bh = usable * wts[i] / tot, z1 = z, z0 = z - bh;
    let rect = [[-yo, z0 - 0.05], [yo, z0 - 0.05], [yo, z1 + 0.05], [-yo, z1 + 0.05]]; // overlaps the bars 0.05
    if (g.clipPoly) { rect = clipConvex(rect, g.clipPoly); if (rect.length < 3) { z = z0; if (i < n - 1) { push(Solid.box(x0, xF, -yo - 0.05, yo + 0.05, z - bar, z)); z -= bar; } return; } }
    const fill = BAND_FILLS.includes(b.fill) ? b.fill : 'open';
    if (fill === 'solid') out.push(Solid.prism(rect, [], fillX(g, ti) - ti / 2, fillX(g, ti) + ti / 2, 'x'));
    else if (fill === 'mesh' || fill === 'perforated' || fill === 'slots') {
      const holes = [];
      if (fill === 'mesh') {
        const hole = clamp(+rk.mesh || 4, 1.5, 20), pitch = hole + bar2;
        const ny = Math.floor((2 * yo - bar2) / pitch), nz = Math.floor((bh - bar2) / pitch);
        const oy = -((ny * pitch - bar2) / 2) - bar2 / 2, oz = (z0 + z1) / 2 - (nz * pitch - bar2) / 2 - bar2 / 2;
        for (let a = 0; a < ny; a++) for (let c = 0; c < nz; c++) { const y = oy + bar2 + a * pitch, zz = oz + bar2 + c * pitch; const L = [[y, zz], [y + hole, zz], [y + hole, zz + hole], [y, zz + hole]]; if (okHole(L)) holes.push(L); }
      } else if (fill === 'perforated') {
        const hd = Math.max(2.0, inch(1) * rds), pitch = 1.5 * hd, rowH = pitch * Math.sqrt(3) / 2;
        const m = bar2 + hd / 2, nz = Math.max(0, Math.floor((bh - 2 * m) / rowH) + 1);
        const zs0 = (z0 + z1) / 2 - ((nz - 1) * rowH) / 2;
        for (let c = 0; c < nz; c++) {
          const zz = zs0 + c * rowH, off = c % 2 ? pitch / 2 : 0;
          const ny = Math.floor((2 * (yo - m) - off) / pitch) + 1;
          const ys0 = -((ny - 1) * pitch) / 2 + (c % 2 ? 0 : 0);
          for (let a = 0; a < ny; a++) { const y = ys0 + a * pitch; if (Math.abs(y) > yo - m + 1e-6) continue; const L = ngon(y, zz, hd / 2, 6); if (okHole(L)) holes.push(L); } // hexagons: print round at 2.5 mm, 25 % fewer faces than octagons }
        }
      } else { // slots: vertical rounded slots
        const sw = Math.max(2.0, inch(1) * rds), pitch = 2 * sw, m = bar2;
        const ny = Math.floor((2 * (yo - m) - sw) / pitch) + 1;
        const ys0 = -((ny - 1) * pitch) / 2;
        if (bh - 2 * m > sw + 1) for (let a = 0; a < ny; a++) { const L = stadium(ys0 + a * pitch, z0 + m, z1 - m, sw); if (okHole(L)) holes.push(L); }
      }
      const t = fill === 'mesh' ? 1.6 : plateT, xc = fillX(g, t);
      // shaped corners: the plate is cut to the opening by a boolean (earcut on an arc-clipped outline full of
      // holes makes long sliver triangles that can leave open seams after the union)
      let pl = Solid.prism(clipS ? [[-yo, z0 - 0.05], [yo, z0 - 0.05], [yo, z1 + 0.05], [-yo, z1 + 0.05]] : rect, holes, xc - t / 2, xc + t / 2, 'x');
      if (clipS) pl = pl.intersect(clipS);
      if (holes.length > 20) pl._heavy = true;
      out.push(pl);
    } else if (fill === 'slats') {
      const st = clamp((+rk.slatT || 3) * rds, 1, 12), k = Math.max(1, Math.round(bh / (3 * st)));
      for (let j = 1; j <= k; j++) { const zc = z0 + (bh * j) / (k + 1); push(Solid.box(xb - dep * 0.3, xb + dep * 0.3, -yo, yo, zc - st / 2, zc + st / 2)); }
    } else if (fill === 'louver') {
      const lt = 1.2 * rds, dx = dep * 0.3, rise = 2 * dx, pitch = Math.max(rise * 0.75, 2.2 * lt);
      const slats = [];
      for (let zz = z0 - rise; zz < z1; zz += pitch) slats.push(Solid.prism([[zz, xb - dx], [zz + lt * Math.SQRT2, xb - dx], [zz + rise + lt * Math.SQRT2, xb + dx], [zz + rise, xb + dx]], [], -yo, yo, 'y'));
      if (slats.length) push(Solid.unionAll(slats).intersect(Solid.box(x0 - 1, xF + 1, -yo - 1, yo + 1, z0 - 0.05, z1 + 0.05)));
    }
    z = z0;
    if (i < n - 1) { push(Solid.box(x0, xF, -yo - 0.05, yo + 0.05, z - bar, z)); z -= bar; }
  });
  return out;
}

// ---- rack lights: round / oval pods on the upper posts' rear face, or marker dimples on the top bar ----
function rackLights(api, ctx, rk, g) {
  const mode = rk.lights || 'none'; if (mode === 'none') return;
  const { x0, xF, zTop, w, P, rds, hc, prof, shaped, parts, subs } = g, inch = ctx.inch;
  if (mode === 'marker') {
    const dd = Math.max(2.0, inch(0.75) * rds);
    for (const y of [-6, 0, 6]) subs.push(Solid.cylinder('x', [x0, y * rds, zTop - P / 2], (dd + hc) / 2, 0.8, 12));
    api.bom({ kind: 'part', qty: 3, size: '2 mm amber dome / paint', what: 'rack marker lights' });
    return;
  }
  const round = mode === 'round2', lw = round ? inch(4) * rds : inch(6.5) * rds, lh = round ? lw : inch(2.25) * rds;
  const pw = lw + 2.4, ph = lh + 2.4, zc = zTop - P - ph / 2 - 1;
  // pods stop 0.05 mm inside the rack's side face and corner profile: coplanar faces in a union open the mesh
  const clip = shaped ? Solid.prism(inset(prof.outer, 0.05) || prof.outer, [], x0 - 3, xF + 1, 'x') : null;
  for (const s of [1, -1]) {
    const yc = s * (w / 2 - pw / 2 - 0.05);
    // v0.36.0 (H3): the pods reach the front face, so they start on the bed
    let pod = Solid.box(x0 - 1, g.integral ? x0 + 2.5 : xF, yc - pw / 2, yc + pw / 2, zc - ph / 2, zc + ph / 2);
    api.noWeld([x0 - 1.5, g.integral ? x0 + 3 : xF + 0.5, yc - pw / 2 - 0.5, yc + pw / 2 + 0.5, zc - ph / 2 - 0.5, zc + ph / 2 + 0.5]);
    if (clip) pod = pod.intersect(clip);
    parts.push(pod);
    const pocket = round ? Solid.cylinder('x', [x0, yc, zc], (lw + hc) / 2, 4, 24) : Solid.prism(stadium(zc, yc - lw / 2, yc + lw / 2, lh).map((q) => [q[1], q[0]]), [], x0 - 2, x0 + 1, 'x');
    subs.push(round ? pocket.translate(-1, 0, 0) : pocket);
  }
  api.bom({ kind: 'part', qty: 2, size: round ? `${lw.toFixed(1)} mm round light` : `${lw.toFixed(1)}×${lh.toFixed(1)} mm oval light`, what: 'rack lights (pods on the posts)' });
}

// ---- hidden rack bolts (v0.3 §4.10): one M3 per post up through the deck plate into the post ----
function hiddenPlan(ctx, rk, g) {
  const d = ctx.deck, { w, P, dep, xF } = g;
  const fix = rk.hiddenFix === 'insert' ? 'insert' : 'selfTap';
  const head = rk.hiddenHead === 'socket' ? { d: 5.5, k: 3.0, name: 'socket head' } : { d: 5.7, k: 1.65, name: 'button head' };
  const padT = rk.hiddenPad !== false ? 1.2 : 0, skin = 2 * ctx.lineW;
  const holeR = fix === 'insert' ? (4.0 + ctx.mat.holeComp) / 2 : 1.25; // pilot Ø2.5 bites, so no hole comp on it
  const yS = Math.min(w / 2 - P / 2, d.fHalf - skin - head.d / 2 - 0.3); // head clears the perimeter, keeping its outer skin
  const grip = d.plateT + padT, want = fix === 'insert' ? 4.0 : 8.0;
  const need = grip + want, L = stockScrew(need);
  const eng = (L ?? need) - grip, depth = fix === 'insert' ? 5.0 : eng + 1;
  return { fix, head, padT, skin, holeR, yS, grip, need, L, eng, depth, xS: xF - dep / 2 };
}
function hiddenHoles(h, z0) { return [1, -1].map((s) => Solid.cylinder('z', [h.xS, s * h.yS, z0 + (h.depth - 0.5) / 2], h.holeR, h.depth + 0.5, 20)); }
function hiddenRack(api, ctx, rk, rack, h, g) {
  const { x0, xF, z0, w, P, dep } = g;
  const adds = [];
  let innerFace = w / 2 - P;
  for (const s of [1, -1]) {
    if (h.fix === 'insert') {
      const y0 = h.yS - h.holeR - 1.6; // insert needs 1.6 mm walls: grow the post foot inboard only
      if (y0 < innerFace - 1e-6) { if (!g.sole) adds.push(Solid.box(x0, xF, s * y0, s * (w / 2 - P + 0.05), z0, z0 + 7)); if (s > 0) innerFace = g.sole ? -w / 2 : y0; } // a leaned rack's full-width sole already holds the insert
    }
  }
  if (rk.hiddenDowel) adds.push(Solid.cylinder('z', [h.xS, 0, z0 - 1.5 + 0.01], 1.5, 3.02, 16)); // centre locating peg
  let out = adds.length ? Solid.unionAll([rack, ...adds]) : rack;
  if (!g.sole) out = Solid.subtractAll(out, hiddenHoles(h, z0)); // a leaned rack had its holes cut before it was posed
  const side = Math.min(h.yS - h.holeR - innerFace, w / 2 - (h.yS + h.holeR), dep / 2 - h.holeR);
  // v0.36.0: a leaning rack's foot is cut to the lean, so the top of the hole has less in front of it
  const la = ((g.lean || 0) * Math.PI) / 180, front = Math.min(dep, dep / Math.cos(la) - h.depth * Math.tan(la)) - dep / 2 - h.holeR, wall = Math.min(side, front);
  const l2 = 2 * ctx.lineW, l3 = 3 * ctx.lineW;
  if (front < side - 1e-6 && front < l2 - 0.01) api.check({ id: 'hiddenWall', step: 'rack', level: 'warn', msg: `Hidden bolts: ${front > 0.005 ? `only ${front.toFixed(2)} mm of foot is left in front of the ${h.fix === 'insert' ? 'insert' : 'pilot'} hole` : `the ${h.fix === 'insert' ? 'insert' : 'pilot'} hole breaks through the front of the foot`} on a rack leaning ${+g.lean}° (2 lines = ${l2.toFixed(1)} mm). Use a deeper rack, less lean or bolt tabs.` });
  else if (wall < l2 - 0.01) api.check({ id: 'hiddenWall', step: 'rack', level: 'warn', msg: `Hidden bolts: only ${wall.toFixed(2)} mm of post around the ${h.fix === 'insert' ? 'insert' : 'pilot'} hole (2 lines = ${l2.toFixed(1)} mm). Use a bigger post or a narrower rack.` });
  else if (wall < l3 - 0.01) api.check({ id: 'hiddenWall', step: 'rack', level: 'info', msg: `Hidden bolts: ${wall.toFixed(2)} mm of post beside the ${h.fix === 'insert' ? 'insert' : 'pilot'} hole (the head has to clear the deck's side skin, so the screw sits ${(w / 2 - P / 2 - h.yS).toFixed(1)} mm inboard of the post centre).` });
  if (h.fix === 'insert' && innerFace < w / 2 - P - 1e-6) api.check({ id: 'hiddenFoot', step: 'rack', level: 'info', msg: `Hidden bolts: the heat-set inserts need 1.6 mm walls, so the bottom 7 mm of each post grows inboard to ${(w / 2 - innerFace).toFixed(1)} mm.` });
  return out;
}
function hiddenDeck(api, ctx, deck, h, g) {
  const d = ctx.deck, fh = d.fHalf, hc = g.hc;
  const cols = [];
  for (const s of [1, -1]) {
    const y = s * h.yS;
    deck.sub(3, Solid.cylinder('z', [h.xS, y, d.topZ - h.grip / 2], (3.2 + hc) / 2, h.grip + 4, 20).tag({ name: 'hidden rack bolt (up from under the deck)', type: 'clearance', fastener: 'M3 from below into the rack post' })); // through plate + pad
    if (h.padT) deck.add(2, Solid.cylinder('z', [h.xS, y, d.plateBot - h.padT / 2 + 0.01], 4.5, h.padT + 0.02, 28).intersect(Solid.box(d.xR, d.xF - 0.05, -fh + 0.05, fh - 0.05, d.under - 1, d.topZ)));
    // clear column under the head: spot-faces any sill, cross-member or perimeter from inside (outer skin kept)
    const top = d.plateBot - h.padT + 0.3, r = h.head.d / 2 + 0.5;
    const col = Solid.cylinder('z', [h.xS, y, (d.under - 1 + top) / 2], r, top - d.under + 1, 28).intersect(Solid.box(d.xR + h.skin, d.xF - h.skin, -fh + h.skin, fh - h.skin, d.under - 2, top));
    deck.sub(5, col);
    cols.push({ x0: h.xS - r, x1: h.xS + r, y0: y - r, y1: y + r, z0: d.under - 30, z1: top });
  }
  if (ctx.r.rack.hiddenDowel) {
    const dd = 3 + 2 * ctx.fit + hc;
    deck.add(2, Solid.cylinder('z', [h.xS, 0, (d.under + d.plateBot) / 2 + 0.01], dd / 2 + 2, d.plateBot - d.under + 0.02, 24));
    deck.sub(3, Solid.cylinder('z', [h.xS, 0, d.topZ - 1.75 + 0.5], dd / 2, 4.5, 20).tag({ name: 'rack centre dowel socket', type: 'socket', fastener: 'Ø3 dowel' }));
  }
  api.anchors.hiddenCols = cols;
  for (const k of ctx.keepouts) for (const c of cols) if (Math.abs(k.c[0] - (c.x0 + c.x1) / 2) < k.s[0] / 2 + (c.x1 - c.x0) / 2 && Math.abs(k.c[1] - (c.y0 + c.y1) / 2) < k.s[1] / 2 + (c.y1 - c.y0) / 2 && k.c[2] - k.s[2] / 2 < c.z1) api.check({ id: 'hiddenAccess', step: 'rack', level: 'warn', msg: `Hidden rack bolt: keep-out "${k.name}" sits under the screw, so it can't be driven from below. Move it, or use tabs.` });
  const L = h.L, lenTxt = L ? `M3×${L}` : `M3 (no stock length for ${h.need.toFixed(1)} mm)`;
  api.bom({ kind: 'screw', qty: 2, size: 'M3', len: L, need: h.need, what: `rack posts, ${h.head.name}, up from under the deck (${h.fix === 'insert' ? 'into heat-set inserts' : 'self-tapping into the post'}); 2 mm hex driver from below, outboard of the frame rails`, math: `${d.plateT} plate + ${h.padT} pad + ${(h.need - h.grip).toFixed(1)} thread = ${h.need.toFixed(2)}` });
  if (h.fix === 'insert') api.bom({ kind: 'part', qty: 2, size: 'M3 heat-set insert (4 mm long)', what: 'rack posts (hidden bolts)' });
  api.check({ id: 'hiddenOk', step: 'rack', level: 'ok', msg: `Hidden rack bolts: ${lenTxt} ${h.head.name}, ${h.fix === 'insert' ? 'into heat-set inserts' : 'self-tapping'}, ${h.eng.toFixed(1)} mm of thread in each post.` });
}

// ---- weld seams on the rack (v0.4) ----
function rackSeams(api, ctx, rk, g) {
  const { x0, xF, z0, zTop, w, P, dep, rds, prof, shaped, bb, integral, tabsOn, tabT, tabL, lean } = g;
  const part = integral ? 'deck' : 'rack', W = w / 2, out = [];
  const add = (sm) => out.push({ part, cls: 'rack', ...sm });
  const inner = prof.inner, mid = (t) => fillX(g, t), xr = mid(dep * 0.6) - dep * 0.3, xf = xr + dep * 0.6;
  const zbIn = Math.min(...inner.map((q) => q[1])), ztIn = Math.max(...inner.map((q) => q[1]));
  // a horizontal bar (slat) ending on the opening at height zc, thickness st: U-shaped fillet round each end
  const barEnds = (id, zc, st, xa, xb) => {
    for (const s of [1, -1]) {
      const zt = zc + st / 2, zb = zc - st / 2, yt = s * spanAt(inner, zt), yb = s * spanAt(inner, zb), ym = s * spanAt(inner, zc);
      if (!yt || !yb) continue;
      const nT = inwardAt(inner, yt, zt), nB = inwardAt(inner, yb, zb), nM = inwardAt(inner, ym, zc);
      add({ id: `${id}.${s > 0 ? 'L' : 'R'}`, kind: 'fillet', path: [[xb, yt, zt], [xa, yt, zt], [xa, yb, zb], [xb, yb, zb]],
        nAt: polyNormals2([[UP, nT], [NX, nM], [DOWN, nB]], false), n: [NX, nM] });
    }
  };
  // a vertical rung ending on the opening at y = yc
  const rungEnds = (id, yc, st) => {
    for (const [zEnd, sgn, nm] of [[ztIn, 1, 'T'], [zbIn, -1, 'B']]) {
      const nI = inwardAt(inner, yc, zEnd);
      add({ id: `${id}.${nm}`, kind: 'fillet', path: [[xf, yc + st / 2, zEnd], [xr, yc + st / 2, zEnd], [xr, yc - st / 2, zEnd], [xf, yc - st / 2, zEnd]],
        nAt: polyNormals2([[PY(1), nI], [NX, nI], [PY(-1), nI]], false), n: [NX, nI] });
      void sgn;
    }
  };
  // a plate filling an outline (CCW y-z) at rear face x = xp: fillet all round between the plate and the frame
  const plateLoop = (id, outline, xp) => {
    const nbs = inwardYZ(outline);
    add({ id, kind: 'fillet', path: outline.map((q) => [xp, q[0], q[1]]), closed: true, nAt: polyNormals(NX, nbs, true), n: [NX, null] });
  };
  const st = clamp((+rk.slatT || 3) * rds, 1, 12), n = clamp(Math.round(+rk.slats || 4), 1, 20), style = rk.style;
  if (style === 'slats') {
    for (let k = 1; k <= n; k++) { const zc = zbIn + ((ztIn - zbIn) * k) / (n + 1); if (2 * spanAt(inner, zc) < 3 * P) continue; barEnds(`rack.slat${k}`, zc, st, xr, xf); }
  } else if (style === 'ladder') {
    const ymax = Math.max(...inner.map((q) => Math.abs(q[0])));
    for (let k = 1; k <= n; k++) rungEnds(`rack.rung${k}`, -ymax + (2 * ymax * k) / (n + 1), st);
  } else if (style === 'solid' || style === 'window') plateLoop('rack.plate', inner, mid(Math.min(dep, 3 * rds)) - Math.min(dep, 3 * rds) / 2);
  else if (style === 'mesh') plateLoop('rack.plate', inner, mid(1.6) - 0.8);
  else if (style === 'bands') {
    const list = (Array.isArray(rk.bands) && rk.bands.length ? rk.bands : [{ h: 1, fill: 'mesh' }]).slice(0, 6);
    const wts = list.map((b) => clamp(+b.h || 0, 0.05, 10)), tot = wts.reduce((a, b) => a + b, 0), barH = clamp(0.8 * P, 1.2, 12), nb = list.length;
    const usable = (ztIn - zbIn) - barH * (nb - 1);
    if (usable >= 3 * nb) {
      let z = ztIn;
      list.forEach((b, i) => {
        const bh = usable * wts[i] / tot, z1 = z, z0b = z - bh;
        const rect = clipConvex([[-W, z0b], [W, z0b], [W, z1], [-W, z1]], inner);
        if (rect.length >= 3) {
          if (b.fill === 'solid' || b.fill === 'mesh' || b.fill === 'perforated' || b.fill === 'slots') { const t = b.fill === 'solid' ? Math.min(dep, 3 * rds) : b.fill === 'mesh' ? 1.6 : Math.min(dep, 1.6 * rds); plateLoop(`rack.band${i}`, rect, mid(t) - t / 2); }
          else if (b.fill === 'slats') { const k2 = Math.max(1, Math.round(bh / (3 * st))); for (let j = 1; j <= k2; j++) barEnds(`rack.band${i}.slat${j}`, z0b + (bh * j) / (k2 + 1), st, xr, xf); }
        }
        z = z0b;
        if (i < nb - 1) { // crossbar between bands: butt seams where it meets the posts, on the rear face
          const zm = z - barH / 2, ye = spanAt(inner, zm);
          for (const s of [1, -1]) add({ id: `rack.bar${i}.${s > 0 ? 'L' : 'R'}`, kind: 'flat', path: [[x0, s * ye, z - barH + 0.2], [x0, s * ye, z - 0.2]], n: [NX, null] });
          z -= barH;
        }
      });
    }
  }
  // corners: square and angled frames are mitred (one-piece shape, so decorative); the bottom bar butts the posts
  if (!shaped || prof.corner === 'angled') {
    const O = prof.outer, I = prof.inner;
    const bends = prof.corner === 'angled' ? [2, 3, 4, 5] : [2, 3];
    for (const i of bends) add({ id: `rack.mitre${i}`, kind: 'flat', real: false, path: [[x0, O[i][0], O[i][1]], [x0, I[i][0], I[i][1]]], n: [NX, null] });
  }
  if (!shaped) for (const s of [1, -1]) add({ id: `rack.foot.${s > 0 ? 'L' : 'R'}`, kind: 'flat', path: [[x0, s * (W - P), z0 + 0.4], [x0, s * (W - P), z0 + bb]], n: [NX, null] });
  // bolt tabs to the posts
  if (tabsOn) for (const s of [1, -1]) {
    const tabW = Math.max(P, 9 * rds), y1 = s * W, y0 = s * (W - tabW);
    add({ id: `rack.tab.${s > 0 ? 'L' : 'R'}`, kind: 'fillet', path: [[x0, Math.min(y0, y1), z0 + tabT], [x0, Math.max(y0, y1), z0 + tabT]], n: [UP, NX] });
  }
  // built into the deck: the rack's rear foot to the deck top
  if (integral) add({ id: 'rack.deck', kind: 'fillet', path: [[x0, -W + 0.5, ctx.deck.topZ], [x0, W - 0.5, ctx.deck.topZ]], n: [UP, NX], cls: 'rack' });
  for (const sm of out) api.seam(lean > 0 ? rotateSeamY(sm, -lean, [x0, 0, z0]) : sm);
  void tabL; void avg; void PX;
}
