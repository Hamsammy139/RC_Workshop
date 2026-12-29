// modules/toolbox.js — crossbox, low-side and underbody toolboxes (list; add as many as needed).
import { Solid } from '../csg.js';
import { UP, PX, NX, PY, polyNormals } from '../seams.js';
import { clamp } from '../kernel.js';
import { tabLocators } from '../shapes.js';
import { CAGE_FOOT } from '../cage.js';

function boxDetail(o) {
  // o: {x0,x1,y0,y1,z0,z1, face:'+y'|'-y'|'-x', doors, seam, hinge}
  const adds = [], subs = [], late = [];
  const { x0, x1, y0, y1, z0, z1 } = o;
  if (o.seam && z1 - z0 > 8) {
    const zg = z1 - 3;
    const ring = Solid.box(x0 - 1, x1 + 1, y0 - 1, y1 + 1, zg - 0.4, zg + 0.4).subtract(Solid.box(x0 + 0.5, x1 - 0.5, y0 + 0.5, y1 - 0.5, zg - 1, zg + 1));
    subs.push(ring);
  }
  const dz0 = z0 + 2.5, dz1 = z1 - (o.seam ? 5 : 2.5);
  if (o.face && o.doors && dz1 - dz0 > 5) {
    if (o.face === '+y' || o.face === '-y') {
      const s = o.face === '+y' ? 1 : -1, yf = s > 0 ? y1 : y0;
      const n = x1 - x0 > 60 ? 2 : 1, seg = (x1 - x0) / n;
      for (let k = 0; k < n; k++) {
        const a = x0 + k * seg + 2.5, b = x0 + (k + 1) * seg - 2.5; if (b - a < 4) continue;
        subs.push(Solid.box(a, b, yf - s * 0.5, yf + s * 1, dz0, dz1));
        const hx = (a + b) / 2, hz = dz1 - 3;
        late.push(Solid.box(hx - 3, hx + 3, yf - s * 0.6, yf + s * 0.9, hz - 0.8, hz + 0.8));
      }
    } else if (o.face === '-x') {
      const n = y1 - y0 > 60 ? 2 : 1, seg = (y1 - y0) / n;
      for (let k = 0; k < n; k++) {
        const a = y0 + k * seg + 2.5, b = y0 + (k + 1) * seg - 2.5; if (b - a < 4) continue;
        const hy = (a + b) / 2;
        late.push(Solid.box(x0 - 0.9, x0 + 0.6, hy - 2, hy + 2, z1 - 6, z1 - 2)); // latch
      }
    }
  }
  if (o.hinge) late.push(Solid.cylinder('y', [x1 - 1.2, (y0 + y1) / 2, z1 - 1.2], 1.2, y1 - y0 - 4, 14));
  return { adds, subs, late };
}

const sepType = (b) => b.attach === 'separate' || b.type === 'underbody';

export const toolboxModule = {
  id: 'toolbox', label: 'Toolboxes',
  enabled: (ctx) => (ctx.r.boxes || []).length > 0,
  build(api) {
    const { ctx } = api, d0 = ctx.deck, hc = ctx.mat.holeComp;
    const d = { ...d0, half: d0.fHalf, w: 2 * d0.fHalf }; // floor (service body: inside the compartments)
    const deck = api.part('deck');
    const rack = api.anchors.rack;
    const rackX0 = rack ? rack.x0 : d.xF;
    let crossEnd = rackX0;
    // occupied x-intervals per side, so auto-placed boxes land in free deck space
    const tireBand = [-ctx.wb - ctx.tire.R - ctx.clr.gap - 2, -ctx.wb + ctx.tire.R + ctx.clr.gap + 2];
    const occ = { 1: [], '-1': [] }, occU = { 1: [], '-1': [] }; // on-deck / under-deck
    for (const s of [1, -1]) {
      occ[s].push([rackX0 - 1, d.xF + 1]);
      const t = (api.anchors.tubs || []).find((q) => q.side === s);
      occ[s].push(t ? [t.x0 - 1, t.x1 + 1] : tireBand);
      occU[s].push(tireBand); if (t) occU[s].push([t.x0 - 1, t.x1 + 1]);
    }
    for (const f of ctx.flaps) if (f.ok) occU[f.side].push([f.x0 - 1, f.x1 + 1]); // mud-flap hangers run under the deck
    for (const t of api.anchors.tubs || []) for (const [a, b] of t.lone || []) occ[t.side].push([a - 1, b + 1]); // stand-alone side boxes
    for (const sb of api.anchors.skirtBoxes || []) occU[sb.side].push([sb.x0 - 1, sb.x1 + 1]); // skirt toolboxes
    for (const c of api.anchors.hiddenCols || []) occU[c.y0 > 0 ? 1 : -1].push([c.x0 - 2, c.x1 + 2]); // keep the hidden rack screws reachable
    // v0.6.7: an underbody box glues to the bottom of the deck frame; under the clear zone there's none left
    const fz = ctx.frmClear && ctx.frmClear.zone;
    if (fz) for (const s of fz.sides) occU[s].push([fz.x0 - 1, d.xF + 1]);
    // v0.5.1: cage feet stand on the deck and take a screw from below; auto-placed boxes stay off both
    if (ctx.cage) ctx.cage.feetW.forEach((f, k) => {
      const R = ctx.cage.bosses.fr[k] + 1, hR = CAGE_FOOT.headR + 1, s = f[1] >= 0 ? 1 : -1, ay = Math.abs(f[1]);
      if (ay + R > d.half - 40) occ[s].push([f[0] - R, f[0] + R]); // a low-side box is at most ~40 deep at the auto width
      if (ay + hR > ctx.rail.outside / 2 + ctx.fit + ctx.mnt.wall + 2) occU[s].push([f[0] - hR, f[0] + hR]);
    });
    const freeSpans = (list, lo = d.xR + 1, hi = d.xF - 1) => {
      const iv = list.map((q) => [Math.max(lo, q[0]), Math.min(hi, q[1])]).filter((q) => q[1] > q[0]).sort((a, b) => a[0] - b[0]);
      const out = []; let cur = lo;
      for (const [a, b] of iv) { if (a > cur) out.push([cur, a]); cur = Math.max(cur, b); }
      if (hi > cur) out.push([cur, hi]);
      return out;
    };
    // centre x for an auto-placed box, or null (with a warning) when it doesn't fit anywhere
    const autoX = (list, len, i, kind) => {
      const sp = freeSpans(list).filter((q) => q[1] - q[0] >= len).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]));
      if (!sp.length) {
        const best = Math.max(0, ...freeSpans(list).map((q) => q[1] - q[0]));
        api.check({ id: `boxroom${i}`, step: 'extras', level: 'warn', msg: `${kind[0].toUpperCase() + kind.slice(1)} ${i + 1} (${len} mm) was not built: the largest free span is ${best.toFixed(0)} mm. Shorten it, or set its centre x to place it by hand.` });
        return null;
      }
      return (sp[0][0] + sp[0][1]) / 2;
    };
    (ctx.r.boxes || []).forEach((b, i) => {
      const len = clamp(+b.len || 40, 8, 400), h = clamp(+b.h || 30, 6, 200);
      const sides = b.type === 'crossbox' ? [0] : b.side === 'left' ? [1] : b.side === 'right' ? [-1] : [1, -1];
      for (const s of sides) {
        let x0, x1, y0, y1, z0, z1, face, hinge = false, sep = b.attach === 'separate' || b.type === 'underbody';
        if (b.type === 'crossbox') {
          // full-length side boxes reach the rack, so an auto crossbox fits between them
          const tr = (api.anchors.tubs || []).filter((t) => ctx.clr.side && ctx.clr.side[t.side].toRack && !t.lone);
          const sideIn = ctx.clr.boxToRack && tr.length ? Math.min(...tr.map((t) => t.yIn)) : null;
          const W = b.w == null ? (sideIn != null ? Math.min(d.w - 28, 2 * sideIn - 2) : d.w - 28) : clamp(+b.w, 20, d.w);
          if (sideIn != null && W / 2 > sideIn - 0.5) api.check({ id: `boxwide${i}`, step: 'extras', level: 'warn', msg: `Crossbox ${i + 1} is ${W.toFixed(0)} mm wide but only ${(2 * sideIn - 2).toFixed(0)} mm fits between the side boxes.` });
          x1 = b.x == null ? crossEnd - 1 : -ctx.wb + +b.x + len / 2; x0 = x1 - len;
          y0 = -W / 2; y1 = W / 2; z0 = d.topZ - (sepType(b) ? 0 : 0.05); z1 = d.topZ + h; face = '-x'; hinge = true; // sunk 0.05 into the deck when integral (no coplanar faces)
          crossEnd = Math.min(crossEnd, x0);
          for (const ss of [1, -1]) occ[ss].push([x0 - 1, x1 + 1]);
        } else if (b.type === 'lowside') {
          const D = b.w == null ? 22 : clamp(+b.w, 8, d.half);
          const xc = b.x == null ? autoX(occ[s], len, i, 'low-side box') : -ctx.wb + +b.x;
          if (xc == null) continue;
          x0 = xc - len / 2; x1 = xc + len / 2;
          const eIn = ctx.edge.lipSide[s] ? ctx.edge.lipW + 0.3 : 1; // stay inside the raised side rail
          y0 = s > 0 ? d.half - eIn - D : -d.half + eIn; y1 = s > 0 ? d.half - eIn : -d.half + eIn + D;
          z0 = d.topZ - (sepType(b) ? 0 : 0.05); z1 = d.topZ + h; face = s > 0 ? '+y' : '-y'; // sunk 0.05 into the deck when integral (no coplanar faces)
        } else { // underbody
          let yInner = ctx.rail.outside / 2 + ctx.fit + ctx.mnt.wall + 2;
          // v0.6: an auto-placed box stays out of the rock slider's space when it would hang down into it
          const sl = ctx.slider, inSl = sl && d.under - h < sl.zBody - 1e-6 && yInner < sl.yOut && d.half - 1 > sl.yIn;
          const xc = b.x == null ? autoX(inSl ? [...occU[s], [sl.x0 - 1, sl.x1 + 1]] : occU[s], len, i, 'underbody box') : -ctx.wb + +b.x;
          if (xc == null) continue;
          x0 = xc - len / 2; x1 = xc + len / 2;
          // v0.56.0: on a raised deck the between-rail tabs' locators hang beside the rails; the box starts outside them
          for (const q of tabLocators(ctx) || []) if (q.s === s && q.x0 < x1 + ctx.fit && q.x1 > x0 - ctx.fit && q.zb < d.under - 0.05) yInner = Math.max(yInner, Math.max(Math.abs(q.ya), Math.abs(q.yb)) + ctx.fit);
          y0 = s > 0 ? yInner : -(d.half - 1); y1 = s > 0 ? d.half - 1 : -yInner;
          z1 = d.under + 0.02; z0 = z1 - h; face = s > 0 ? '+y' : '-y';
        }
        if (b.type === 'lowside') occ[s].push([x0 - 1, x1 + 1]);
        if (b.type === 'underbody') occU[s].push([x0 - 1, x1 + 1]);
        if (b.type === 'underbody' && b.x != null && fz && fz.sides.includes(s) && x1 > fz.x0 && x0 < d.xF) api.check({ id: `frmClearBox${i}`, step: 'extras', level: 'warn', msg: `Underbody box ${i + 1} sits under the clear zone, where there's no frame left to glue it to. Move it back past x ${(fz.x0 + ctx.wb - len / 2 - 1).toFixed(1)} (from the rear axle) or shorten the zone.`, fix: { label: 'Move it behind the zone', set: { [`boxes.${i}.x`]: +(fz.x0 + ctx.wb - len / 2 - 1).toFixed(1) } } });
        if (x0 < d.xR - 0.01 || x1 > d.xF + 0.01) api.check({ id: `box${i}`, step: 'extras', level: 'warn', msg: `Toolbox ${i + 1} (${b.type}) hangs past the deck ends.` });
        let body = Solid.box(x0, x1, y0, y1, z0, z1);
        const name = `box${i + 1}${s > 0 ? 'L' : s < 0 ? 'R' : ''}`;
        let lid = null;
        if (b.hollow && b.type !== 'underbody') {
          const t = 1.6;
          body = body.subtract(Solid.box(x0 + t, x1 - t, y0 + t, y1 - t, z0 + t, z1 + 1));
          const f = ctx.fit;
          lid = Solid.unionAll([Solid.box(x0, x1, y0, y1, z1, z1 + 2), Solid.box(x0 + t + f, x1 - t - f, y0 + t + f, y1 - t - f, z1 - 1.5, z1 + 0.02)]);
        }
        const det = boxDetail({ x0, x1, y0, y1, z0, z1, face, doors: b.door !== 'plain', seam: !b.hollow, hinge: hinge && !b.hollow });
        const target = sep ? api.part(name, { group: 'boxes', ori: 'up', split: 'none', label: `Toolbox ${i + 1}${s ? (s > 0 ? ' L' : ' R') : ''}` }) : deck;
        target.add(sep ? 0 : 2, body);
        for (const c of det.subs) target.sub(3, c);
        for (const c of det.late) target.add(4, c);
        const topZ = lid ? null : z1;
        if (b.diamond && topZ && b.type !== 'underbody') target.texture({ z: topZ, pitch: +ctx.r.deck.diaPitch || 3, height: +ctx.r.deck.diaH || 0.4, clip: { x0: x0 - 0.5, x1: x1 + 0.5, y0: y0 - 0.5, y1: y1 + 0.5 } });
        if (lid) {
          const lp = api.part(`${name}_lid`, { group: 'boxes', ori: 'lidDown', split: 'none', label: `Toolbox ${i + 1} lid` });
          lp.add(0, lid);
          if (b.diamond) lp.texture({ z: z1 + 2, pitch: +ctx.r.deck.diaPitch || 3, height: +ctx.r.deck.diaH || 0.4 });
        }
        if (b.type === 'underbody') api.bom({ kind: 'part', qty: 1, size: 'CA glue or 2× M3×10', what: `underbody box ${name} to the deck underside` });
        api.feature({ name: `${b.type}`, group: 'boxes', bb: [x0, x1, y0, y1, z0, z1] });
        // ---- weld seams (v0.4): box corners, and the base to the deck when it is built in ----
        const part = sep ? name : 'deck', zb = b.type === 'underbody' ? z0 : d.topZ;
        const C = [[x1, y1, PX, PY(1)], [x0, y1, NX, PY(1)], [x0, y0, NX, PY(-1)], [x1, y0, PX, PY(-1)]];
        C.forEach(([x, y, na, nb], k) => api.seam({ id: `${name}.v${k}`, part, kind: 'outside', cls: 'box', path: [[x, y, zb + 0.3], [x, y, z1]], n: [na, nb] }));
        if (b.type !== 'underbody' && !lid) {
          const top = [[x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1]], nbs = [PX, PY(1), NX, PY(-1)];
          api.seam({ id: `${name}.top`, part, kind: 'outside', cls: 'box', path: top, closed: true, nAt: polyNormals(UP, nbs, true), n: [UP, null], clip: hinge ? [[x1 - 3, x1 + 1, y0 - 1, y1 + 1, z1 - 3, z1 + 1]] : [] });
        }
        if (!sep) {
          const eIn = b.type === 'lowside' && ctx.edge.lipSide[s] ? 1 : 0; // the side facing the rail has no room for a bead
          const base = [[x1, y0, d.topZ], [x1, y1, d.topZ], [x0, y1, d.topZ], [x0, y0, d.topZ]], nbs = [PX, PY(1), NX, PY(-1)];
          if (!eIn) api.seam({ id: `${name}.base`, part: 'deck', kind: 'fillet', cls: 'box', path: base, closed: true, nAt: polyNormals(UP, nbs, true), n: [UP, null] });
          else { const yo = s > 0 ? y0 : y1; api.seam({ id: `${name}.base`, part: 'deck', kind: 'fillet', cls: 'box', path: [[x1, s > 0 ? y1 : y0, d.topZ], [x1, yo, d.topZ], [x0, yo, d.topZ], [x0, s > 0 ? y1 : y0, d.topZ]], nAt: polyNormals(UP, [PX, PY(-s), NX], false), n: [UP, null] }); }
        }
        // keep-outs vs underbody boxes
        for (const k of ctx.keepouts) {
          if (Math.abs(k.c[0] - (x0 + x1) / 2) < k.s[0] / 2 + (x1 - x0) / 2 && Math.abs(k.c[1] - (y0 + y1) / 2) < k.s[1] / 2 + (y1 - y0) / 2 && Math.abs(k.c[2] - (z0 + z1) / 2) < k.s[2] / 2 + (z1 - z0) / 2) api.check({ id: `boxko${i}`, step: 'extras', level: 'bad', msg: `Toolbox ${i + 1} hits keep-out "${k.name}".` });
        }
      }
    });
    void hc;
  },
};
