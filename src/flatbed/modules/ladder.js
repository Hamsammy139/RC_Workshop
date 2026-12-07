// modules/ladder.js — overhead ladder rack (v0.3 §4.5): side rails on uprights, a fixed front crossbar and
// a rear crossbar. Sits on the service-body compartment tops, else on the deck edge (or a box
// tub top). Uprights peg into sockets. Prints upside down (rails on the plate). Optional over-cab cantilever.
// v0.20.0 (Service_Body_Enclosed_Tailgate_Ladder_Spec.md §3.5): the rear crossbar sits between the rails, level with them,
// like the front one (it used to lie across the rail tops). ladder.rearBar: fixed (welded, part of the rack; default) ·
// removable (its own part; tenons drop into slots in the rails' inner faces) · none.
import { Solid } from '../csg.js';
import { PX, NX, PY, DOWN } from '../seams.js';
import { clamp } from '../kernel.js';

export const ladderModule = {
  id: 'ladder', label: 'Ladder rack',
  enabled: (ctx) => !!ctx.r.ladder.on,
  build(api) {
    const { ctx } = api, d = ctx.deck, L = ctx.r.ladder, fit = ctx.fit, hc = ctx.mat.holeComp, inch = ctx.inch, ds = d.ds;
    const tube = L.tube == null ? Math.max(3.2, inch(1.5) * ds) : clamp(+L.tube, 2.4, 10);
    const svc = api.anchors.svcTop;
    const rk = api.anchors.rack;
    const front = (rk ? rk.x0 : d.xF) - 0.5;
    const sides = [];
    for (const s of [1, -1]) {
      if (svc && svc[s]) { const t = svc[s]; sides.push({ s, y: t.yC, x0: t.x0, x1: Math.min(t.x1, front), base: () => t.top, part: t.part }); continue; }
      const y = s * (d.fHalf - (ctx.edge.lipSide[s] ? ctx.edge.lipW : 0) - tube / 2 - 1.5);
      const tubs = (api.anchors.tubs || []).filter((t) => t.side === s);
      sides.push({ s, y, x0: d.xR + 0.5, x1: front, base: (x) => { const t = tubs.find((q) => x > q.x0 - tube && x < q.x1 + tube); return t ? (t.kind === 'box' && !t.lone ? t.topZ : null) : d.topZ; }, part: 'deck' });
    }
    // uprights: front and rear (+ middle when the span is long); a spot over a cut-out moves forward
    const span = Math.min(...sides.map((q) => q.x1)) - Math.max(...sides.map((q) => q.x0));
    if (span < 40) { api.check({ id: 'ladderRoom', step: 'extras', level: 'warn', msg: 'Ladder rack: less than 40 mm of base to stand on. Not built.' }); return; }
    const xs0 = [Math.min(...sides.map((q) => q.x1)) - tube / 2 - 3, Math.max(...sides.map((q) => q.x0)) + tube / 2 + 3];
    if (span > inch(48) * ds) xs0.splice(1, 0, (xs0[0] + xs0[1]) / 2);
    const posts = [];
    for (const sd of sides) for (const x of xs0) {
      let xx = x, b = sd.base(xx), tries = 0;
      while (b == null && tries++ < 60) { xx += 2; b = sd.base(xx); }
      if (b == null || xx > sd.x1) { api.check({ id: 'ladderPost', step: 'extras', level: 'info', msg: `Ladder rack: no flat spot for an upright on the ${sd.s > 0 ? 'left' : 'right'} near x ${(x + ctx.wb).toFixed(0)} from the rear axle; left out.` }); continue; }
      posts.push({ sd, x: xx, base: b });
    }
    if (posts.length < 4) { api.check({ id: 'ladderRoom', step: 'extras', level: 'warn', msg: 'Ladder rack needs two uprights per side. Not built.' }); return; }
    const maxBase = Math.max(...posts.map((p) => p.base));
    const auto = ctx.cab.roofZ + 5 + tube - maxBase;
    let h = L.h == null ? auto : clamp(+L.h, 15, 200);
    if (svc && L.h == null) h = clamp(h, inch(21), inch(31)); // real service-body racks: 21–31 in uprights
    const zT = maxBase + h, zB = zT - tube;
    const parts = [], subs = [];
    const xF = Math.max(...posts.map((p) => p.x)) + tube / 2, xRr = Math.min(...posts.map((p) => p.x)) - tube / 2;
    const cant = L.overCab ? clamp(+L.overCabLen || 60, 10, 200) : 0;
    for (const sd of sides) parts.push(Solid.box(xRr, xF + cant, sd.y - tube / 2, sd.y + tube / 2, zB, zT));
    const yL = Math.max(...sides.map((q) => Math.abs(q.y)));
    parts.push(Solid.box(xF + cant - tube, xF + cant, -yL + tube / 2 - 0.02, yL - tube / 2 + 0.02, zB, zT)); // front crossbar
    if (cant) parts.push(Solid.box(xF - tube, xF, -yL + tube / 2 - 0.02, yL - tube / 2 + 0.02, zB, zT));
    const pegD = 3, pegL = 3, sock = (pegD + 2 * fit + hc) / 2;
    for (const p of posts) {
      parts.push(Solid.box(p.x - tube / 2, p.x + tube / 2, p.sd.y - tube / 2, p.sd.y + tube / 2, p.base + (p.sd.part === 'deck' && !svc ? 0 : 0), zB + 0.02));
      parts.push(Solid.cylinder('z', [p.x, p.sd.y, p.base - pegL / 2 + 0.01], pegD / 2, pegL + 0.02, 16));
      const tgt = api.part(p.sd.part);
      tgt.sub(3, Solid.cylinder('z', [p.x, p.sd.y, p.base - (pegL + 0.5) / 2 + 0.25], sock, pegL + 1, 16).tag({ name: 'ladder rack peg socket', type: 'socket', fastener: 'printed Ø3 peg, glue' }));
    }
    // welds: uprights to the rails (front and back faces), front crossbar(s) to the rails
    for (const p of posts) for (const [x, nx] of [[p.x + tube / 2, PX], [p.x - tube / 2, NX]]) api.seam({ id: `ladder.post${Math.round(p.x)}.${p.sd.s > 0 ? 'L' : 'R'}.${nx[0] > 0 ? 'f' : 'r'}`, part: 'ladder', kind: 'fillet', cls: 'rack', path: [[x, p.sd.y - tube / 2 + 0.2, zB], [x, p.sd.y + tube / 2 - 0.2, zB]], n: [DOWN, nx] });
    for (const xb0 of cant ? [xF + cant - tube, xF - tube] : [xF + cant - tube]) for (const s of [1, -1]) api.seam({ id: `ladder.bar${Math.round(xb0)}.${s > 0 ? 'L' : 'R'}`, part: 'ladder', kind: 'fillet', cls: 'rack', path: [[xb0, s * (yL - tube / 2), zB + 0.2], [xb0, s * (yL - tube / 2), zT - 0.2]], n: [NX, PY(-s)] });
    // v0.20.0: the rear crossbar, between the rails at their rear end (over the rearmost uprights), level with them
    const rearBar = ['fixed', 'removable', 'none'].includes(L.rearBar) ? L.rearBar : 'fixed';
    const xb0 = xRr, xb1 = xRr + tube, yIn = yL - tube / 2; // the bar's x span; the rails' inner faces at ±yIn
    let bar = null;
    if (rearBar === 'fixed') {
      parts.push(Solid.box(xb0, xb1, -yIn - 0.02, yIn + 0.02, zB, zT)); // as the front crossbar, welded to the rails
      for (const s of [1, -1]) api.seam({ id: `ladder.bar${Math.round(xb1)}.${s > 0 ? 'L' : 'R'}`, part: 'ladder', kind: 'fillet', cls: 'rack', path: [[xb1, s * yIn, zB + 0.2], [xb1, s * yIn, zT - 0.2]], n: [PX, PY(-s)] });
    } else if (rearBar === 'removable') {
      // a tenon at each end drops into a slot in the rail's inner face, open at the rail top (the rack prints top down)
      const xc = (xb0 + xb1) / 2, tw = tube / 2, dep = Math.min(tube - 0.8, Math.max(1.6, 0.6 * tube)), g = fit;
      bar = Solid.box(xb0, xb1, -yIn + g, yIn - g, zB, zT);
      const ten = [];
      for (const s of [1, -1]) {
        ten.push(Solid.box(xc - tw / 2, xc + tw / 2, ...[s * (yIn - g - 0.01), s * yL].sort((a, b) => a - b), zT - dep, zT));
        subs.push(Solid.box(xc - tw / 2 - g, xc + tw / 2 + g, ...[s * (yIn - 0.01), s * (yL + g)].sort((a, b) => a - b), zT - dep - g, zT + 1));
      }
      bar = Solid.unionAll([bar, ...ten]);
    } else api.check({ id: 'ladderNoRear', step: 'extras', level: 'info', msg: 'Ladder rack: no rear crossbar, so the rails are tied together only at the front.' });
    let rack = Solid.subtractAll(Solid.unionAll(parts), subs);
    const p = api.part('ladder', { group: 'rack', material: ctx.r.rack.material === 'inherit' ? ctx.mat.name : ctx.r.rack.material, ori: 'roofDown', split: 'x', label: 'Ladder rack', overCab: cant > 0 });
    p.add(0, rack);
    if (bar) {
      const pb = api.part('ladder_bar', { group: 'rack', material: p.material, ori: 'roofDown', split: 'none', label: 'Ladder rack rear bar' });
      pb.add(0, bar);
    }
    api.feature({ name: 'ladder rack', group: 'rack', bb: [xRr, xF + cant, -yL - tube / 2, yL + tube / 2, maxBase, zT] });
    api.dim({ id: 'ladderH', label: `ladder ${h.toFixed(0)}`, a: [xRr - 6, yL + 6, maxBase], b: [xRr - 6, yL + 6, zT], cls: 'amb' });
    if (cant && zB < ctx.cab.roofZ + 3) api.check({ id: 'ladderRoof', step: 'extras', level: 'bad', msg: `Ladder rack: the over-cab rails sit ${(zB - ctx.cab.roofZ).toFixed(1)} mm above the cab roof (need 3). Raise the rack.` });
    if (!cant && zT < ctx.cab.roofZ - 2 && svc) api.check({ id: 'ladderLow', step: 'extras', level: 'info', msg: `Ladder rack top (z ${zT.toFixed(0)}) is below the cab roof (${ctx.cab.roofZ.toFixed(0)}); long loads won't clear the cab.` });
    api.bom({ kind: 'part', qty: posts.length, size: 'CA glue', what: 'ladder-rack pegs into their sockets (or leave them dry-fit)' }); // v0.20.0: the rear bar has no pegs now
    if (bar) api.bom({ kind: 'part', qty: 1, size: 'rear crossbar', what: 'ladder rack: drops into the slots at the rails\' rear ends; lift it out to load long items' });
  },
};
