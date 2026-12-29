// modules/deck.js — deck plate, surface, under-frame (perimeter, sills, cross-members).
import { Solid, roundRect } from '../csg.js';
import { UP, PX, NX, PY, polyNormals } from '../seams.js';
import { skirtHangs } from '../shapes.js';

// where the raised side rail stops at the front: just behind the rack (lean-aware), else the deck end
export function lipEndX(ctx) {
  const g = ctx.rack, d = ctx.deck;
  if (!g) return d.xF;
  return g.backAt(d.topZ + ctx.edge.lipH) - (g.integral ? -0.05 : 0.5);
}

// v0.47.0: ...and on each side it stops behind the rack's bolt tab, which sits on the deck where the rail would run
export function lipSideEnd(ctx, s) {
  const g = ctx.rack, rk = ctx.r.rack, d = ctx.deck, end = lipEndX(ctx);
  if (!g || g.integral || !(rk.attach === 'bolts' || rk.attach === 'both') || !ctx.edge.lipSide[s] || g.w / 2 <= d.half - ctx.edge.lipW) return end;
  return Math.min(end, g.x0 - 10 * g.rds - 0.5);
}

export const deckModule = {
  id: 'deck', label: 'Deck & frame',
  enabled: () => true,
  build(api) {
    const { ctx } = api, d0 = ctx.deck, f = ctx.frm, r = ctx.r.deck;
    const d = { ...d0, half: d0.fHalf, w: 2 * d0.fHalf }; // the floor (narrower than the body for the service style)
    const deck = api.part('deck', { group: 'deck', ori: 'up', split: 'x', label: 'Deck' });
    const O = 0.02; // overlap so unions merge cleanly
    // v0.6.6: members in the under-deck clear zone, or removed by click, are clipped from that member alone before it
    // joins the deck (nothing changes when the zone is off and nothing is removed)
    const fcl = ctx.frmClear, clip = (sol, of) => {
      if (!fcl || !fcl.on) return sol;
      const bs = fcl.clipFor(of); if (!bs.length) return sol;
      return sol.subtract(Solid.unionAll(bs.map((b) => Solid.box(...b))));
    };
    const outline = roundRect(d.xR, d.xF, -d.half, d.half, d.cornerR);
    deck.add(0, Solid.prism(outline, [], d.plateBot, d.topZ));
    // perimeter C-channel
    const ri = Math.max(0.3, d.cornerR - f.perimT);
    const inner = roundRect(d.xR + f.perimT, d.xF - f.perimT, -d.half + f.perimT, d.half - f.perimT, ri);
    deck.add(0, clip(Solid.prism(outline, [inner], d.plateBot - f.perimH, d.plateBot + O), 'perim'));
    // sills over the rail centrelines
    for (const s of [1, -1]) {
      const y = s * ctx.rail.sillY; // over the rail centreline, or just inboard of the rail on a seated deck
      deck.add(0, clip(Solid.box(d.xR + f.perimT - O, d.xF - f.perimT + O, y - f.sillW / 2, y + f.sillW / 2, d.plateBot - f.sillH, d.plateBot + O), 'sill'));
    }
    // cross-members: evenly spaced, every ≤ pitch
    const n = Math.max(0, Math.ceil(d.len / f.xmemPitch) - 1);
    const xs = [];
    for (let k = 1; k <= n; k++) xs.push(d.xR + (d.len * k) / (n + 1));
    const xmOff = (x) => !!(fcl && fcl.on) && fcl.isOff(`xmem.${xs.length - 1 - xs.indexOf(x)}`); // numbered from the front
    for (const x of xs) if (!xmOff(x)) deck.add(0, clip(Solid.box(x - f.xmemW / 2, x + f.xmemW / 2, -d.half + f.perimT - O, d.half - f.perimT + O, d.plateBot - f.xmemH, d.plateBot + O), 'xmem'));
    api.anchors.xmems = xs;
    if (fcl && fcl.on) {
      // the deck splits for the bed at cross-member centres, with dowels in the sills: not where they were cleared
      const z = fcl.zone, sillGone = (x) => (z && x > z.x0 - 6) || // v0.6.7: every zone takes the sill ends
         fcl.offM.some((m) => m.of === 'sill' && x > m.bb[0] - 6 && x < m.bb[1] + 6);
      api.anchors.deckSplit = xs.filter((x) => !xmOff(x) && !sillGone(x));
    }
    // surface
    const eg = ctx.edge, lipEnd = lipEndX(ctx);
    if (r.surface === 'planks') {
      const pw = Math.max(4, +r.plankW || 10), gw = +r.grooveW || 0.6, gd = Math.min(+r.grooveD || 0.4, d.plateT - 0.8);
      const gx0 = eg.lip ? d.xR + eg.lipW + 0.3 : d.xR - 1, gx1 = eg.lip && eg.lipFront ? lipEnd - eg.lipW - 0.3 : d.xF + 1;
      const yLim = eg.lip ? d.half - eg.lipW - 0.3 : d.half - 1;
      for (let y = -d.half + pw; y < d.half - pw / 2; y += pw) if (Math.abs(y) + gw / 2 < yLim) deck.sub(1, Solid.box(gx0, gx1, y - gw / 2, y + gw / 2, d.topZ - gd, d.topZ + 1));
      // board butt joints, staggered
      let k = 0;
      for (let y = -d.half; y < d.half - 1; y += pw, k++) {
        const bx = d.xR + d.len * (k % 2 ? 0.38 : 0.66);
        deck.sub(1, Solid.box(bx - gw / 2, bx + gw / 2, Math.max(-yLim, y + gw), Math.min(yLim, y + pw - gw), d.topZ - gd, d.topZ + 1));
      }
    }
    if (r.surface === 'diamond') deck.texture({ z: d.topZ, pitch: +r.diaPitch || 3, height: +r.diaH || 0.4 });
    // raised side rail: sides + rear (+ front when there is no rack), stage 0 so wheel cut-outs trim it
    if (eg.lip) {
      const innerLip = roundRect(d.xR + eg.lipW, d.xF - eg.lipW, -d.half + eg.lipW, d.half - eg.lipW, Math.max(0.3, d.cornerR - eg.lipW));
      let lip = Solid.prism(outline, [innerLip], d.topZ - 0.05, d.topZ + eg.lipH);
      if (lipEnd < d.xF - 0.01) {
        lip = lip.intersect(Solid.box(d.xR - 1, lipEnd, -d.half - 1, d.half + 1, d.topZ - 1, d.topZ + eg.lipH + 1));
        if (eg.lipFront) lip = Solid.unionAll([lip, Solid.box(lipEnd - eg.lipW, lipEnd, -d.half + eg.lipW - 0.02, d.half - eg.lipW + 0.02, d.topZ - 0.05, d.topZ + eg.lipH)]);
      }
      for (const s of [1, -1]) if (lipSideEnd(ctx, s) < lipEnd) lip = lip.subtract(Solid.box(lipSideEnd(ctx, s), d.xF + 1, s * (d.half - eg.lipW - 0.5), s * (d.half + 1), d.topZ, d.topZ + eg.lipH + 1));
      for (const s of [1, -1]) if (!eg.lipSide[s]) lip = lip.subtract(Solid.box(d.xR + eg.lipW, d.xF + 1, s * (d.half - eg.lipW - 0.5), s * (d.half + 1), d.topZ - 1, d.topZ + eg.lipH + 1)); // that side keeps its box
      deck.add(0, lip);
      api.feature({ name: 'side rail', group: 'deck', bb: [d.xR, lipEnd, -d.half, d.half, d.topZ, d.topZ + eg.lipH], kind: 'rail', w: eg.lipW });
      if (eg.lipW < 3 * ctx.lineW - 1e-6) api.check({ id: 'lipW', step: 'print', level: 'warn', msg: `Side rail is ${eg.lipW} mm wide, thinner than 3 lines (${(3 * ctx.lineW).toFixed(1)} mm).` });
    }
    // ---- weld seams (v0.4) ----
    const tubBoxes = () => (api.anchors.tubs || []).filter((t) => !t.flat).map((t) => [t.x0 - 1, t.x1 + 1, t.side > 0 ? t.yIn - 1 : -d.half - 2, t.side > 0 ? d.half + 2 : -t.yIn + 1, d.topZ - 2, d.topZ + 3]);
    if (eg.lip) {
      // raised side rail: inner foot on the deck top (sides + rear), stitched by default
      const yi = d.half - eg.lipW, xr = d.xR + eg.lipW, xe = eg.lipFront && lipEnd < d.xF - 0.01 ? lipEnd - eg.lipW : lipEnd;
      const pts = [], nbs = [];
      if (eg.lipSide[1]) { pts.push([Math.min(xe, lipSideEnd(ctx, 1)), yi, d.topZ], [xr, yi, d.topZ]); nbs.push(PY(-1)); } else pts.push([xr, yi, d.topZ]);
      pts.push([xr, -yi, d.topZ]); nbs.push(PX);
      if (eg.lipSide[-1]) { pts.push([Math.min(xe, lipSideEnd(ctx, -1)), -yi, d.topZ]); nbs.push(PY(1)); }
      api.seam({ id: 'deck.lip', part: 'deck', kind: 'fillet', cls: 'edge', path: pts, nAt: polyNormals(UP, nbs, false), n: [UP, null], clip: tubBoxes, spread: Math.min(3, d.half - ctx.rail.sillY) });
      if (eg.lipFront && lipEnd < d.xF - 0.01) api.seam({ id: 'deck.lipFront', part: 'deck', kind: 'fillet', cls: 'edge', path: [[lipEnd - eg.lipW, yi, d.topZ], [lipEnd - eg.lipW, -yi, d.topZ]], n: [UP, NX] });
    } else {
      // no side rail: an outside bead along the top outer edge of the deck plate
      const c = d.cornerR + 0.2;
      for (const s of [1, -1]) api.seam({ id: `deck.edge.${s > 0 ? 'L' : 'R'}`, part: 'deck', kind: 'outside', cls: 'edge', path: [[d.xR + c, s * d.half, d.topZ], [d.xF - c, s * d.half, d.topZ]], n: [UP, PY(s)], clip: tubBoxes });
      api.seam({ id: 'deck.edge.rear', part: 'deck', kind: 'outside', cls: 'edge', path: [[d.xR, -(d.half - c), d.topZ], [d.xR, d.half - c, d.topZ]], n: [UP, NX] });
    }
    // plug (rosette) welds over the sills and cross-members: smooth decks only, never on diamond plate
    if (r.surface === 'smooth') {
      const pitch = ctx.inch(6), m = 6;
      for (const s of [1, -1]) { const n = Math.floor((d.len - 2 * m) / pitch); for (let k = 0; k <= n; k++) { const x = d.xR + m + (d.len - 2 * m - n * pitch) / 2 + k * pitch; if (xs.some((q) => Math.abs(q - x) < 4)) continue; api.seam({ id: `deck.plug.sill.${s > 0 ? 'L' : 'R'}.${k}`, part: 'deck', kind: 'plug', cls: 'edge', path: [[x, s * ctx.rail.sillY, d.topZ]], n: [UP, null], clip: tubBoxes }); } }
      xs.forEach((x, i) => { const half = d.half - f.perimT - 4, n = Math.max(1, Math.floor((2 * half) / pitch)); for (let k = 0; k <= n; k++) { const y = -half + (2 * half * k) / n; if (Math.abs(Math.abs(y) - ctx.rail.sillY) < 5) continue; api.seam({ id: `deck.plug.xm.${i}.${k}`, part: 'deck', kind: 'plug', cls: 'edge', path: [[x, y, d.topZ]], n: [UP, null], clip: tubBoxes }); } });
    }
    // tapered rear skirt: chamfer the bottom outer corners of the last part of the skirt
    // v0.54.0: not over a separate or integral skirt, which has its own corner taper: the chamfer left a hole above it
    if (eg.skirtTaper && !skirtHangs(ctx)) {
      const cy = 6 * d.ds, cz = Math.max(1, f.perimH - 1), L = 12 * d.ds;
      for (const s of [1, -1]) deck.sub(1, Solid.prism([[s * (d.half + 1), d.under - 1], [s * (d.half + 1), d.under + cz], [s * (d.half - cy), d.under - 1]], [], d.xR - 1, d.xR + L, 'x'));
    }
    api.feature({ name: 'deck plate', group: 'deck', bb: [d.xR, d.xF, -d.half, d.half, d.plateBot, d.topZ] });
    api.feature({ name: 'perimeter', group: 'deck', bb: [d.xR, d.xF, -d.half, d.half, d.plateBot - f.perimH, d.plateBot], kind: 'under' });
    for (const s of [1, -1]) api.feature({ name: 'sill', group: 'deck', bb: [d.xR, d.xF, s * ctx.rail.sillY - f.sillW / 2, s * ctx.rail.sillY + f.sillW / 2, d.plateBot - f.sillH, d.plateBot], kind: 'under' });
    for (const x of xs) if (!xmOff(x)) api.feature({ name: 'cross-member', group: 'deck', bb: [x - f.xmemW / 2, x + f.xmemW / 2, -d.half, d.half, d.plateBot - f.xmemH, d.plateBot], kind: 'under' });
    if (fcl && fcl.on) frameClearReport(api, ctx, fcl, xs, xmOff);
    // keep-outs
    if (ctx.koMode === 'cut') for (const k of ctx.keepouts) deck.sub(5, Solid.boxC(k.c[0], k.c[1], k.c[2], k.s[0], k.s[1], k.s[2]));
    // checks
    const flat = Math.abs(f.sillH - f.xmemH) < 0.01 && Math.abs(f.sillH - f.perimH) < 0.01;
    if (!flat) api.check({ id: 'flatUnder', step: 'print', level: 'info', msg: 'Sills, cross-members and perimeter have different depths, so the underside is not flat. Printing top-up will need supports.' });
    api.dim({ id: 'deckLen', label: `deck ${d.len.toFixed(0)}`, a: [d.xF, -d.half - 14, d.topZ], b: [d.xR, -d.half - 14, d.topZ], cls: 'sig' });
    api.dim({ id: 'deckW', label: `width ${d.w.toFixed(0)}`, a: [d.xR - 14, -d.half, d.topZ], b: [d.xR - 14, d.half, d.topZ], cls: 'sig' });
  },
};

const CLEAR_PLATE_T = 7; // v0.58.0: the deck plate that makes up for a cleared front
// v0.6.6: what the under-deck clear zone (and the removed members) took out, and what that means for printing
function frameClearReport(api, ctx, fcl, xs, xmOff) {
  const d = ctx.deck, f = ctx.frm, half = d.fHalf, z = fcl.zone, drop = d.plateBot - d.under;
  const hits = (bb, b) => b[0] < bb[1] && b[1] > bb[0] && b[2] < bb[3] && b[3] > bb[2];
  const took = [];
  if (z) {
    const zb = z.boxes, any = (bb) => zb.some((b) => hits(bb, b));
    if (z.frontWall && z.sides.length > 1) took.push('the whole front wall');
    else if (any([d.xF - f.perimT, d.xF, -half, half])) took.push(z.band === 'full' ? 'the front wall' : 'the outer ends of the front wall');
    { const n = fcl.skirtKeeps() ? 0 : [1, -1].filter((s) => any([d.xR, d.xF, ...(s > 0 ? [half - f.perimT, half] : [-half, -half + f.perimT])])).length; if (n) took.push(n > 1 ? 'the side walls' : 'the side wall'); }
    { const n = z.sides.length; took.push(`${n > 1 ? 'the sill front ends' : 'the sill front end'} (${z.len.toFixed(0)} mm)`); }
    if (z.frontWall && z.sides.length === 1) took.push('its half of the front wall between the rails');
    const xm = xs.filter((x) => zb.some((b) => b[0] < x + f.xmemW / 2 && b[1] > x - f.xmemW / 2));
    if (xm.length) took.push(`${z.band === 'full' ? 'the zone\'s part of' : 'the outer ends of'} ${xm.length === 1 ? 'a cross-member' : `${xm.length} cross-members`}`);
    if (ctx.tab && ctx.tab.locators) took.push(z.sides.length > 1 ? 'the tab locators' : 'the tab locator');
    if (ctx.shk && ctx.shk.need && ctx.shk.openings.some((o) => zb.some((b) => hits([o.cut[0] - 3, o.cut[1] + 3, o.cut[2] - 3, o.cut[3] + 3], b)))) took.push('the shock cut-out walls');
  }
  const offN = fcl.offM.length;
  const side = z ? (z.sides.length === 2 ? 'both sides' : z.sides[0] > 0 ? 'left side' : 'right side') : '';
  const zw = z ? Math.max(...z.boxes.map((b) => Math.min(b[3], half) - Math.max(b[2], -half))) : 0;
  const msg = [
    z ? `Under-deck clear zone: ${z.len.toFixed(0)} mm back from the deck front, ${{ outboard: 'outside the rails', rails: 'over the rails and outboard', full: 'full width' }[z.band]} (${side}, ${zw.toFixed(0)} mm wide). Left out: ${took.length ? took.join(', ') : 'nothing (no member reaches it)'}.` : '',
    offN ? `Removed by click: ${fcl.offM.map((m) => m.label).join(', ')}.` : '',
  ].filter(Boolean).join(' ');
  api.check({ id: 'frmClearOk', step: 'mounts', level: 'ok', msg: msg + ' The mounts and the deck plate stay.' });
  // mounts in the zone stay
  if (z) {
    const keep = [];
    for (const k of fcl.stationKeep()) if (k.x1 > z.x0 && k.x0 < d.xF) keep.push(`${ctx.mnt.style === 'posts' ? 'post' : ctx.mnt.style === 'magnets' ? 'magnet' : 'saddle'} station ${k.i + 1} (the sill it ${ctx.mnt.style === 'posts' || ctx.mnt.style === 'magnets' ? 'sits in' : 'screws into'} stays)`);
    if (ctx.tab && ctx.tab.blocks) ctx.tab.blocks.forEach((b, k) => { if (z.boxes.some((q) => hits([b[0], b[1], -ctx.tab.face, ctx.tab.face], q))) keep.push(`frame tab ${k + 1}`); });
    if (keep.length) api.check({ id: 'frmClearMount', step: 'mounts', level: 'info', msg: `The clear zone covers ${keep.join(', ')}: mounts are never removed, so ${keep.length > 1 ? 'they stay' : 'it stays'}. Shorten the zone or move the mount if the part on the rail needs that space too.` });
  }
  // v0.6.7: the whole front open underneath (zone front wall across, or all three front pieces clicked)
  {
    const fwAll = (z && z.frontWall && z.sides.length > 1) || ['L', 'C', 'R'].every((k) => fcl.isOff(`perim.front.${k}`) || (k !== 'C' && z && z.sides.includes(k === 'L' ? 1 : -1)));
    if (fwAll && !fcl.skirtKeeps()) {
      const x1 = Math.max(...xs.filter((x) => !xmOff(x)), d.xR);
      api.check({ id: 'frmClearFront', step: 'mounts', level: 'info', msg: `The whole deck front is open underneath: the plate rests on cross-member 1, ${(d.xF - x1).toFixed(0)} mm back, and the mounts. Fine on the rails; don't stand the bed on its front edge.` });
    }
  }
  // printing: the deck prints standing on its under-frame, so a removed edge member leaves the plate edge off the bed
  const edge = fcl.regions.filter((q) => q.edge);
  if (edge.length) api.check({ id: 'frmClearPrint', step: 'print', level: 'warn', msg: `The deck prints standing on its under-frame. With the perimeter cleared (${[...new Set(edge.map((q) => q.what))].join(', ')}), that part of the plate prints ${drop.toFixed(1)} mm off the bed: turn on supports in the slicer under the cleared area (a support enforcer there, or supports on build plate only).` });
  const br = fcl.regions.filter((q) => q.bridge);
  if (br.length) api.check({ id: 'frmClearBridge', step: 'print', level: br.some((q) => q.span > 50) ? 'warn' : 'info', msg: `With ${br.map((q) => q.what).join(', ')} removed, the plate bridges ${br.map((q) => `${q.span.toFixed(0)} mm`).join(', ')} between the members either side${br.some((q) => q.span > 50) ? ': long for a bridge, so turn on supports in the slicer there' : '; most slicers bridge that without supports'}.` });
  // strength: a plate corner left without frame in both directions (the zone; single members leave frame round them)
  const big = fcl.regions.filter((q) => !q.bridge && q.what === 'the clear zone' && Math.min(q.x1 - q.x0, q.y1 - q.y0) > 40);
  if (big.length) api.check({ id: 'frmClearSpan', step: 'mounts', level: 'warn', msg: `The ${d.plateT} mm plate is left without frame over ${big.map((q) => `${(q.x1 - q.x0).toFixed(0)} × ${(q.y1 - q.y0).toFixed(0)} mm (${q.what})`).join(', ')}; it may flex. Keep the cleared area under 40 mm in one direction.`, fix: z && z.len > 40 ? { label: 'Shorten the zone to 40 mm', set: { 'frm.clear.len': 40 } } : undefined });
  // separate skirts glue to the deck perimeter
  if (fcl.skirtKeeps() && (z || fcl.offM.some((m) => m.of === 'perim'))) api.check({ id: 'frmClearSkirtWalls', step: 'mounts', level: 'info', msg: 'The skirt is printed with the deck and hangs from the perimeter, so the side and rear walls stay; only the members inboard of them were cleared.' });
  // v0.58.0: side skirts end where the zone starts (skirt.js), so only walls removed by click can leave a glue tab with nothing behind it
  if (ctx.skirt && !ctx.skirt.integral && fcl.offM.some((m) => m.of === 'perim')) api.check({ id: 'frmClearSkirt', step: 'mounts', level: 'warn', msg: 'The separate skirts glue to the deck perimeter, and part of it was removed: those skirt glue tabs have nothing to bond to there. Put that wall back, or glue the skirt to the side rail instead.' });
  const typedTop = ctx.r.deck.heightMode === 'manual' && ctx.r.deck.topZ != null; // a typed deck top goes up with the plate, or the plate would grow down into the rails
  // v0.58.0: the frame carried the front corners. 3D Builds estimate on a 150 mm deck, PLA, 3 kg on a front corner (target 2): 1.9 with the
  // frame, 0.8 to 1.1 without it at 3 mm, 1.6 to 2.0 at 6 mm, 2.3 at 7 mm
  if (z && z.len >= 20 && !fcl.skirtKeeps() && d.plateT < CLEAR_PLATE_T - 0.01) api.check({ id: 'frmClearPlate', step: 'mounts', level: 'warn', msg: `With the frame gone, the ${d.plateT} mm deck plate alone carries the front corners, and it can break there in a hard hit. A ${CLEAR_PLATE_T} mm plate makes up for it (estimated). The deck top ends up ${(CLEAR_PLATE_T - d.plateT).toFixed(1)} mm higher.`, fix: { label: `Use a ${CLEAR_PLATE_T} mm plate`, set: { 'deck.plateT': CLEAR_PLATE_T, ...(typedTop ? { 'deck.topZ': Math.round((d.topZ + CLEAR_PLATE_T - d.plateT) * 100) / 100 } : {}) } } });
  if (fcl.unknown.length) api.check({ id: 'frmClearGone', step: 'mounts', level: 'info', msg: `${fcl.unknown.length} removed support${fcl.unknown.length > 1 ? 's no longer exist' : ' no longer exists'} on this deck (${fcl.unknown.join(', ')}): the deck length or cross-member pitch changed.`, fix: { label: 'Forget them', set: { 'frm.off': fcl.off.filter((id) => !fcl.unknown.includes(id)) } } });
  if (z) for (const b of z.boxes) api.feature({ name: 'frame clear zone', group: 'deck', kind: 'cut', bb: [b[0], Math.min(b[1], d.xF), Math.max(b[2], -half), Math.min(b[3], half), d.under, d.plateBot] });
  void xmOff;
}
