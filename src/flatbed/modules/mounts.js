// modules/mounts.js — chassis mounts: rail saddles (inverted U over both rails), body posts, magnets.
import { Solid } from '../csg.js';
import { UP, PY } from '../seams.js';
import { stockScrew } from '../kernel.js';
import { tabLocators, railStopX, railsRunOut } from '../shapes.js';

export const mountsModule = {
  id: 'mounts', label: 'Frame & mounts',
  enabled: (ctx) => ctx.mnt.seated || ctx.mnt.stations.length > 0,
  build(api) {
    const { ctx } = api, d = ctx.deck, m = ctx.mnt, rl = ctx.rail, hc = ctx.mat.holeComp;
    if (m.seated) { seatedMounts(api); return; }
    const deck = api.part('deck');
    const style = m.style;
    const clearD = m.bolt + 0.2 + hc, pilotD = m.bolt - 0.5 + hc;
    const inner = rl.outside / 2 + ctx.fit, outer = inner + m.wall, aj = ctx.adj;
    m.stations.forEach((X, i) => {
      if (style === 'saddle' || style === 'saddle+magnets') {
        const sad = api.part(`saddle_${i + 1}`, { group: 'mounts', ori: 'roofDown', split: 'none', label: `Saddle ${i + 1}` });
        const roof0 = d.under - m.wall, xa = X + m.x0, xb = X + m.x1; // v0.6.2: grown along the rail for extra holes
        sad.add(0, Solid.box(xa, xb, -outer, outer, roof0, d.under));
        const cheekBot = m.cheekBot;
        for (const s of [1, -1]) sad.add(0, Solid.box(xa, xb, s * inner, s * outer, cheekBot, roof0 + 0.02));
        for (const s of [1, -1]) api.seam({ id: `saddle_${i + 1}.${s > 0 ? 'L' : 'R'}`, part: `saddle_${i + 1}`, kind: 'outside', cls: 'frame', path: [[xa + 0.3, s * outer, d.under], [xb - 0.3, s * outer, d.under]], n: [UP, PY(s)] });
        const boltZ = m.boltZ;
        for (const dx of aj.on ? aj.dxs : [0]) for (const lift of aj.on ? aj.lifts : [0]) sad.sub(1, Solid.cylinder('y', [X + dx, 0, boltZ - lift], clearD / 2, 2 * outer + 4, 20).tag({ name: `saddle ${i + 1} cheek bolt (through both cheeks and the rails)`, type: 'clearance', fastener: `M${m.bolt} bolt + nylock nut` }));
        for (const s of [1, -1]) {
          sad.sub(1, Solid.cylinder('z', [X, s * rl.cl, roof0 + m.wall / 2], clearD / 2, m.wall + 2, 20).tag({ name: `saddle ${i + 1} roof screw`, type: 'clearance', fastener: `M${m.bolt} up into the sill` }));
          deck.sub(3, Solid.cylinder('z', [X, s * rl.cl, d.under + 3.5], pilotD / 2, 7, 16).tag({ name: `saddle ${i + 1} roof screw pilot (sill)`, type: 'pilot', fastener: `M${m.bolt} self-tapping` }));
        }
        api.feature({ name: 'saddle', group: 'mounts', bb: [xa, xb, -outer, outer, cheekBot, d.under] });
        api.anchors.boltZ = boltZ;
        const nutH = 2.4;
        const cheekBolt = m.wall + rl.t + nutH + 1;
        const upScrew = m.wall + 7;
        api.bom({ kind: 'screw', qty: 2, size: `M${m.bolt}`, len: stockScrew(cheekBolt), need: cheekBolt, what: `saddle ${i + 1}: through cheek + rail, nylock nut inside`, math: `${m.wall} cheek + ${rl.t} rail + ${nutH} nut + 1 = ${cheekBolt.toFixed(2)}` });
        api.bom({ kind: 'screw', qty: 2, size: `M${m.bolt}`, len: stockScrew(upScrew), need: upScrew, what: `saddle ${i + 1}: up through roof into the sill`, math: `${m.wall} roof + 7 thread = ${upScrew.toFixed(2)}` });
        api.bom({ kind: 'nut', qty: 2, size: `M${m.bolt} nylock`, what: `saddle ${i + 1}` });
        if (cheekBot < 4) api.check({ id: 'cheekLow', step: 'mounts', level: 'warn', msg: `Saddle cheeks reach down to z ${cheekBot.toFixed(1)}; shorten the cheek.` });
      }
      if (style === 'posts') {
        for (const s of [1, -1]) deck.sub(5, Solid.cylinder('z', [X, s * rl.cl, (d.under + d.topZ) / 2], (m.postD + hc) / 2, d.topZ - d.under + 4, 24).tag({ name: 'body post hole', type: 'through', fastener: 'body post + clip' }));
        api.bom({ kind: 'part', qty: 2, size: 'body clip', what: `post station ${i + 1}` });
        api.feature({ name: 'body posts', group: 'mounts', bb: [X - m.postD / 2, X + m.postD / 2, -rl.cl - m.postD / 2, rl.cl + m.postD / 2, d.under, d.topZ] });
      }
      if (style === 'magnets' || style === 'saddle+magnets') {
        for (const s of [1, -1]) {
          const y = style === 'saddle+magnets' ? s * (rl.cl - m.magD / 2 - 1) : s * rl.cl;
          const x = style === 'saddle+magnets' ? X + m.x1 + m.magD / 2 + 2 : X;
          deck.add(2, Solid.cylinder('z', [x, y, (d.under + d.plateBot) / 2 + 0.01], (m.magD + 4) / 2, d.plateBot - d.under + 0.02, 28));
          deck.sub(3, Solid.cylinder('z', [x, y, d.under + m.magT / 2 - 0.5], (m.magD + 0.2) / 2, m.magT + 1, 28).tag({ name: 'magnet pocket (underside)', type: 'pocket', fastener: `Ø${m.magD}×${m.magT} magnet, glue` }));
        }
        api.bom({ kind: 'part', qty: 2, size: `Ø${m.magD}×${m.magT} magnet`, what: `station ${i + 1} (plus 2 matching on the frame)` });
      }
    });
    if (style === 'saddle' || style === 'saddle+magnets') {
      const boxes = m.stations.map((X) => [X + m.x0, X + m.x1]);
      adjShims(api, boxes, m.stations, true); // v0.24.0
      adjChecks(api, 'Saddles', boxes, m.use || []);
      if (aj.on && m.cheekBot < rl.top - rl.h - 0.01) api.check({ id: 'adjCheek', step: 'mounts', level: 'warn', msg: `The saddle cheeks reach ${(rl.top - rl.h - m.cheekBot).toFixed(1)} mm below the rail bottom to hold the lift rows. Check the axle and links under them, or use fewer rows.` });
    }
    if (!ctx.r.rail.holes.length && (style === 'saddle' || style === 'saddle+magnets')) {
      api.check({ id: 'noHoles', step: 'mounts', level: 'info', msg: `No rail holes defined: drill Ø${clearD.toFixed(1)} through each rail at x = ${m.stations.map((x) => (x + ctx.wb).toFixed(0)).join(', ')} mm from the rear axle, ${(rl.top - (api.anchors.boltZ ?? rl.top)).toFixed(0)} mm below the rail top.` });
    }
    if (style === 'saddle' || style === 'saddle+magnets') api.check({ id: 'saddleFit', step: 'mounts', level: 'ok', msg: `Saddle inner width ${(2 * inner).toFixed(2)} mm over ${rl.outside.toFixed(1)} mm rails (${ctx.fit} mm fit per side).` }); // v0.24.0
  },
};

// ---------------- v0.5: decks seated on the rails ----------------
// 'inboard' (Pattern A): blocks hang between the rails from the deck, one sideways M3 per block through the rail.
// (v0.6.4: the cross-brace style, Pattern B, was removed.)
function seatedMounts(api) {
  const { ctx } = api, d = ctx.deck, rl = ctx.rail, t = ctx.tab, hc = ctx.mat.holeComp, l3 = 3 * ctx.lineW;
  const deck = api.part('deck'), aj = ctx.adj;
  const O = 0.02, zt = rl.top, face = t.face, outF = rl.outside / 2 + ctx.fit;
  const name = 'Between-rail tabs';
  // rail channels: nothing of the deck's frame may sit where the rails run (full length, below the rail top)
  if (d.plateBot > zt - 0.01 || d.under < zt) {
    // v0.56.0: a step bumper or a rub rail hangs behind the deck at rail height, so the channels run on through it (rails often reach past the bed; rear.js builds the tube bumper around them)
    // v0.58.0: with a rear skirt or a whole tube bumper behind it the rear wall is closed: no rail could pass there, so the slot was only a hole
    const stop = railStopX(ctx), xr = d.xR - (railsRunOut(ctx) ? 12 * d.ds : 0), x0 = stop == null ? xr - 1 : d.xR + ctx.frm.perimT;
    for (const s of [1, -1]) deck.sub(5, Solid.box(x0, d.xF + 1, s * (face + O), s * (outF - O), Math.min(d.under, zt - 60) - 1, Math.min(zt, d.plateBot)));
    for (const s of [1, -1]) api.feature({ name: 'rail channel', group: 'mounts', bb: [Math.max(x0, xr), d.xF, Math.min(s * face, s * outF), Math.max(s * face, s * outF), d.under, Math.min(zt, d.plateBot)], kind: 'cut' });
    if (stop != null) {
      const fwd = ctx.adj && ctx.adj.on ? Math.max(0, ...ctx.adj.bs) : 0, xe = stop + fwd; // fwd: how far forward the bracket's holes let the bed sit
      api.check({ id: 'railEnd', step: 'mounts', level: 'info', msg: `The frame rails end inside the bed: they need to stop at least ${(xe - d.xR).toFixed(1)} mm ahead of its rear face, which is ${Math.abs(xe + ctx.wb).toFixed(1)} mm ${xe + ctx.wb < 0 ? 'behind' : 'ahead of'} the rear axle.${fwd ? ' That covers every bed position.' : ''} If yours are longer, trim them or make the rear overhang longer by the difference.` });
    }
  }
  const top = d.plateBot + O;
  const pilotHole = (x, s, z, dep) => Solid.cylinder('y', [x, s * (face + 0.5 - (dep + 0.5) / 2), z], t.pilot / 2, dep + 0.5, 20).tag({ name: 'frame tab pilot (screw from outside the rail)', type: 'pilot', fastener: 'M3 self-tapping' }); // pilot bites: no hole comp
  const zH = zt - t.drop;
  {
    const zb = zt - t.hang, rise = Math.max(0, t.hang - t.bridgeDrop), flat = Math.max(2, t.reach - rise / 2);
    const yB = face - flat, yC = Math.max(0.5, yB - rise), zr = Math.min(top - 0.6, zt - t.bridgeDrop);
    const prof = rise > 0.05 && yB > 0.6
      ? [[-face, zb], [-yB, zb], [-yC, zb + (yB - yC)], [yC, zb + (yB - yC)], [yB, zb], [face, zb], [face, top], [-face, top]]
      : [[-face, zb], [face, zb], [face, top], [-face, top]];
    void zr;
    for (const [b0, b1] of t.blocks) { // v0.6.2: one block per tab, grown (or merged) for extra holes
      deck.add(0, Solid.prism(prof, [], b0, b1, 'x'));
      api.feature({ name: 'frame tab', group: 'mounts', bb: [b0, b1, -face, face, zb, d.plateBot], kind: 'under' });
    }
    for (const [i, X] of t.holes.entries()) {
      for (const dx of aj.on ? aj.dxs : [0]) for (const lift of aj.on ? aj.lifts : [0]) for (const s of [1, -1]) deck.sub(3, pilotHole(X + dx, s, zH - lift, t.depth));
      api.dim({ id: `tab${i}`, label: `tab ${i + 1}: ${(X + ctx.wb).toFixed(1)} from rear axle`, a: [X, face + 16, zt], b: [X, face + 16, zH], cls: 'amb' });
    }
    // outboard locators ahead of the first tab (no screw): fingers either side of the rails
    if (t.locators) {
      const locs = tabLocators(ctx);
      if (!locs) api.check({ id: 'tabLocators', step: 'mounts', level: 'info', msg: 'The outboard locators don\'t fit inside the deck footprint, so they were left off.' });
      else for (const { x0, x1, ya, yb } of locs) {
        // v0.6.6: a locator inside the under-deck clear zone is left off (or trimmed to the zone)
        const fcl = ctx.frmClear;
        let loc = Solid.box(x0, x1, ya, yb, zb, top);
        if (fcl && fcl.on) {
          const zs = fcl.zone ? fcl.zone.boxes.filter((b) => b[0] < x1 && b[1] > x0 && b[2] < yb && b[3] > ya) : [];
          if (zs.some((b) => b[0] <= x0 && b[1] >= x1 && b[2] <= ya && b[3] >= yb)) continue;
          if (zs.length) { loc = loc.subtract(Solid.unionAll(zs.map((b) => Solid.box(b[0], b[1], b[2], b[3], fcl.zA, fcl.zB)))); if (loc.empty) continue; }
        }
        deck.add(0, loc); api.feature({ name: 'locator', group: 'mounts', bb: [x0, x1, ya, yb, zb, d.plateBot], kind: 'under' });
      }
    }
    // checks
    const below = (zH - (aj.on ? aj.lifts[aj.lifts.length - 1] : 0) - t.pilot / 2) - zb, beside = (t.blockLen - t.pilot) / 2;
    if (below < l3 - 0.01 || beside < l3 - 0.01) api.check({ id: 'tabWall', step: 'mounts', level: 'warn', msg: `Frame tabs: ${Math.min(below, beside).toFixed(2)} mm of plastic ${below < beside ? 'below' : 'beside'} the pilot hole (3 lines = ${l3.toFixed(1)} mm). Lengthen the tab or let it hang lower.` });
    if (d.plateBot > zt + 0.01) api.check({ id: 'tabHigh', step: 'mounts', level: 'info', msg: `The deck rides ${(d.plateBot - zt).toFixed(1)} mm above the rails, so the tabs hang ${(d.plateBot - zb).toFixed(1)} mm below the plate and the deck needs supports under them. Low height keeps the underside flat.` });
    if (ctx.frm.grown) api.check({ id: 'tabFrame', step: 'mounts', level: 'info', msg: `Sills, cross-members and perimeter run ${ctx.frm.grown.toFixed(1)} mm deep (the tab depth), so the deck still prints flat on its underside.` });
  }
  // rail-top reliefs (Pattern A): the deck narrows to the rails where features stand up from the rail tops
  for (const [a, b] of t.reliefs) {
    const x0 = t.x1 - b, x1 = t.x1 - a, yo = t.reliefOut == null ? d.half + 2 : rl.outside / 2 + t.reliefOut;
    for (const s of [1, -1]) deck.sub(5, Solid.box(x0, x1, s * (rl.inside / 2 - 0.5), s * yo, d.under - 2, d.topZ + 40));
    api.feature({ name: 'rail relief', group: 'mounts', bb: [x0, x1, -yo, yo, d.under, d.topZ], kind: 'cut' });
  }
  if (t.reliefs.length) api.check({ id: 'tabRelief', step: 'mounts', level: 'info', msg: `The deck narrows to ${(rl.inside - 1).toFixed(1)} mm over ${t.reliefs.length} stretch${t.reliefs.length > 1 ? 'es' : ''} of rail, where parts stand up from the rail tops.` });
  // side screws through the rails
  const nS = 2 * t.holes.length, sc = t.screw;
  api.bom({ kind: 'screw', qty: nS, size: 'M3', len: sc.L, need: sc.need, what: `${name.toLowerCase()}: from outside through each rail, self-tapping into the Ø${t.pilot} pilot`, math: `${rl.t} rail + ${(sc.need - rl.t).toFixed(1)} thread = ${sc.need.toFixed(2)}` });
  if (!sc.okEng) api.check({ id: 'tabScrew', step: 'mounts', level: 'warn', msg: `Frame screws: M3×${sc.L} leaves ${sc.eng.toFixed(1)} mm of thread in a ${t.depth} mm pilot (want 7.5 to ${(t.depth - 0.5).toFixed(1)}).` });
  if (t.drop + t.pilot / 2 + 1 > rl.h) api.check({ id: 'tabDrop', step: 'mounts', level: 'bad', msg: `The frame screws sit ${t.drop} mm below the rail top, below a ${rl.h} mm rail.` });
  const outOfDeck = t.span[0] < d.xR + 0.5 || t.span[1] > d.xF - 0.5;
  if (outOfDeck) api.check({ id: 'tabSpan', step: 'mounts', level: 'bad', msg: `${name} run from x ${t.span[0].toFixed(0)} to ${t.span[1].toFixed(0)}, past the deck (${d.xR.toFixed(0)} to ${d.xF.toFixed(0)}). Move the pattern or lengthen the deck.` });
  const xs = t.holes.map((x) => (x + ctx.wb).toFixed(1)).join(', ');
  if (!ctx.r.rail.holes.length) api.check({ id: 'noHoles', step: 'mounts', level: 'info', msg: `No rail holes entered: drill Ø3.2 through each rail at ${xs} mm forward of the rear axle, ${t.drop} mm below the rail top${ctx.r.tab.at == null ? ' (pattern placed from the deck front; caliper your frame and enter the real position)' : ''}.` });
  api.check({ id: 'tabOk', step: 'mounts', level: 'ok', msg: `${name}: ${nS} × M3 through the rails at ${xs} mm from the rear axle, ${t.drop} mm below the rail top; ${(2 * face).toFixed(1)} mm between the tab faces on ${rl.inside} mm rails.` });
  // v0.6.2 extra rail-hole positions
  const bxs = t.blocks;
  adjShims(api, bxs, null, false); // v0.24.0
  adjChecks(api, name, bxs, t.use ? [t.use] : []);
  if (aj.on && t.merged) api.check({ id: 'adjOverlap', step: 'mounts', level: 'info', msg: `The grown frame tabs ran into each other, so they were merged into ${t.blocks.length} block${t.blocks.length > 1 ? 's' : ''}.` });
  if (aj.on && (t.grownLen || t.grownHang)) api.check({ id: 'adjGrow', step: 'mounts', level: 'info', msg: `${name} grown to hold every hole position: ${[t.grownLen ? `tab blocks ${t.grownLen.toFixed(1)} mm long` : '', t.grownHang ? `tabs hang ${t.grownHang.toFixed(1)} mm below the rail top` : ''].filter(Boolean).join(', ')}.` });
  api.anchors.tab = t;
}

// ---------------- v0.6.2 extra rail-hole positions ----------------
// Lift shims (grid only): one part per lift row, a strip on each rail top under each bracket, notched for the roof
// screws (saddles) and with a small lip down the inside of the rail so it stays put.
function adjShims(api, boxes, stations, saddle) { // v0.24.0
  const { ctx } = api, aj = ctx.adj, rl = ctx.rail;
  if (!aj.on || aj.mode !== 'grid' || !aj.shims) return;
  const lipT = Math.max(0.8, 2 * ctx.lineW), headR = 5.7 / 2 + 0.5;
  for (let k = 1; k < aj.lifts.length; k++) {
    const h = aj.lifts[k], part = api.part(`shim_${k}`, { group: 'mounts', ori: 'up', split: 'none', label: `Lift shim ${h} mm` });
    boxes.forEach(([x0, x1], i) => {
      for (const s of [1, -1]) {
        const yi = rl.inside / 2 - ctx.fit, yo = rl.outside / 2, y0 = Math.min(s * (yi - lipT), s * yo), y1 = Math.max(s * (yi - lipT), s * yo);
        let b = Solid.box(x0, x1, y0, y1, rl.top, rl.top + h);
        if (saddle) b = b.union(Solid.box(x0, x1, Math.min(s * (yi - lipT), s * yi), Math.max(s * (yi - lipT), s * yi), rl.top - 2, rl.top + 0.02));
        if (saddle && stations) b = b.subtract(Solid.cylinder('z', [stations[i], s * rl.cl, rl.top + h / 2], headR, h + 2, 24)); // the roof screw head
        part.add(0, b);
      }
    });
  }
  const n = boxes.length * 2;
  api.bom({ kind: 'part', qty: n, size: `lift shims (${aj.lifts.slice(1).map((v) => v + ' mm').join(', ')})`, what: `printed: shim_1${aj.lifts.length > 2 ? `…shim_${aj.lifts.length - 1}` : ''}, one under each ${saddle ? 'saddle roof' : 'tab'} on each rail when the bed sits on a lift row` });
}
function adjChecks(api, name, boxes, use) {
  const { ctx } = api, aj = ctx.adj, rl = ctx.rail;
  if (!aj.on) return;
  const f1 = (v) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));
  if (aj.raisedX || aj.raisedZ) api.check({ id: 'adjPitch', step: 'mounts', level: 'info', msg: `Hole step raised to ${f1(aj.minStep)} mm (the hole Ø${f1(aj.holeD)} plus 3 lines of plastic between neighbours).` });
  const fwdMax = aj.fwd * aj.pitchX;
  if (fwdMax > ctx.cab.gap + 1e-9) api.check({ id: 'adjCab', step: 'mounts', level: 'warn', msg: `The forward bracket holes would move the bed up to ${f1(fwdMax)} mm forward, into the cab (gap ${f1(ctx.cab.gap)} mm). Use ${Math.floor(ctx.cab.gap / aj.pitchX + 1e-9)} forward step${Math.floor(ctx.cab.gap / aj.pitchX + 1e-9) === 1 ? '' : 's'} or a bigger cab gap.` });
  if (aj.bs.length > 1) api.check({ id: 'adjZones', step: 'mounts', level: 'info', msg: `Wheel cut-outs and every tire check cover all ${aj.bs.length} bed positions (${f1(aj.aft * aj.pitchX)} mm back to ${f1(fwdMax)} mm forward), so the openings are up to ${f1((aj.fwd + aj.aft) * aj.pitchX)} mm longer than for one position.` });
  if (aj.mode === 'grid' && !aj.shims) api.check({ id: 'adjShims', step: 'mounts', level: 'warn', msg: 'Lift rows without shims leave the bed hanging on the side bolts only. Turn on "Print lift shims".' });
  for (const f of ctx.flaps || []) if (f.ok && boxes.some(([x0, x1]) => f.padX1 > x0 && f.padX0 < x1)) { api.check({ id: 'adjFlap', step: 'mounts', level: 'warn', msg: `The grown ${name.toLowerCase()} reach the ${f.name} mud-flap hanger. Use fewer hole steps or move the mount station.` }); break; }
  use.forEach((u, i) => { if (u) api.check({ id: `adjUse${i}`, step: 'mounts', level: 'info', msg: `${name} ${use.length > 1 ? i + 1 + ' ' : ''}: the rail hole at ${f1(u.hole)} mm lines up with ${u.dx === 0 ? 'the nominal bracket hole' : `the bracket hole ${f1(Math.abs(u.dx))} mm ${u.dx > 0 ? 'forward' : 'back'} of nominal (bed ${f1(Math.abs(u.b))} mm ${u.b > 0 ? 'forward' : 'back'})`}.` }); });
  const lifts = aj.lifts.slice(1);
  api.check({ id: 'adjOk', step: 'mounts', level: 'ok', msg: `${name}: ${aj.n} hole positions per rail. The bed can sit ${aj.aft ? `${f1(aj.aft * aj.pitchX)} mm back` : ''}${aj.aft && aj.fwd ? ' to ' : ''}${aj.fwd ? `${f1(fwdMax)} mm forward` : ''}${aj.aft || aj.fwd ? ` in ${f1(aj.pitchX)} mm steps` : ''}${lifts.length ? `${aj.aft || aj.fwd ? ', and ' : ''}up ${lifts.map(f1).join(' or ')} mm${aj.shims ? ' on the printed shims' : ''}` : ''}. Drill only the nominal hole in each rail.` });
  void rl;
}
