// modules/shocks.js — v0.6.3 rear shock clearance: an opening in the deck over each shock top (or one across the
// frame for a hoop), framed like the wheel cut-outs; or a raised hood over the shock top; or a blind pocket under the
// deck skin when the shock top stays below the deck top. Geometry comes from kernel.shockGeom (ctx.shk).
import { Solid } from '../csg.js';
import { UP, PX, NX, PY, polyNormals } from '../seams.js';
import { SHK_LABEL, PRESETS } from '../kernel.js';
import { lipEndX } from './deck.js';

export const shockModule = {
  id: 'shocks', label: 'Shock clearance',
  enabled: (ctx) => !!ctx.shk,
  build(api) {
    const { ctx } = api, d = ctx.deck, g = ctx.shk, half = d.fHalf, t = g.wall, eg = ctx.edge;
    const est = g.est.length ? ` The shock position is the frame preset's estimate (${g.est.map((k) => SHK_LABEL[k]).join(', ')}): caliper the top eye on the truck.` : '';
    // v0.25.1 Cut-out size = Length × width: the typed hole, nothing about the shock itself
    const nominal = ctx.adj && ctx.adj.on ? ' (at the nominal bed position)' : '';
    if (g.manual && g.solid) { api.check({ id: 'shkSolid', step: 'clearance', level: 'info', msg: 'Shock openings off: the deck stays solid (the cut-out is sized by hand, so the shocks are not checked).' }); return; }
    if (g.manual && !g.need) { api.check({ id: 'shkOff', step: 'clearance', level: 'info', msg: `The shock cut-out is off the deck (x ${(g.typed[0] + ctx.wb).toFixed(0)}…${(g.typed[1] + ctx.wb).toFixed(0)} from the rear axle): nothing cut.` }); return; }
    // v0.34.0 (spec §3.4): with a shock size picked, its compressed / extended lengths against the eye to eye droop to bump
    const sz = (ctx.r && ctx.r.shk && ctx.r.shk.shockSize) || '', ss = sz ? PRESETS.shockSizes.find((q) => q[0] === +sz) : null;
    if (ss && g.len) {
      const [ext, comp] = ss, lo = Math.min(g.len.bump, g.len.droop), hi = Math.max(g.len.bump, g.len.droop), f = (v) => v.toFixed(1);
      const out = [lo < comp - 1e-6 && `${f(comp - lo)} mm too short at full bump (${f(lo)} against ${comp})`, hi > ext + 1e-6 && `${f(hi - ext)} mm too long at full droop (${f(hi)} against ${ext})`].filter(Boolean);
      const msg = out.length ? `A ${ext} mm shock (${comp} to ${ext} eye to eye) doesn't fit these mounts: ${out.join(', and ')}. Check the eye positions and the up-travel, or pick another size.`
        : `A ${ext} mm shock (${comp} to ${ext}) fits: ${f(lo)} to ${f(hi)} mm eye to eye, bump to droop.`;
      api.check({ id: 'shkSize', step: 'clearance', level: 'info', msg });
    }
    if (g.solid) {
      // v0.6.8 Openings = None: no cut-out, walls, rail notch, hood or framing; the deck is not raised and gets no stands
      api.check({ id: 'shkSolid', step: 'clearance', level: 'info', msg: `Shock openings off: the deck stays solid over the rear shocks, at the deck height you set.${g.wouldCut ? ` The shocks (plus the ${g.gap} mm gap) reach ${(-g.clearBelow).toFixed(1)} mm above the deck underside: see the shock check.` : ` They stay ${g.clearBelow.toFixed(1)} mm below the deck underside.`}${est}` });
      return;
    }
    if (!g.need) {
      api.check({ id: 'shkClear', step: 'clearance', level: 'ok', msg: `Shocks stay ${g.clearBelow.toFixed(1)} mm below the deck underside in every pose: no cut-out needed.${est}` });
      return;
    }
    const deck = api.part('deck');
    const big = Math.max(d.topZ + (eg.lip ? eg.lipH : 0), g.zMax) + 2;
    // walls must not fill a wheel cut-out
    const wheelCut = [];
    for (const z of ctx.zones) if (z.needed) {
      const k = ctx.clr.side[z.side] && ctx.clr.side[z.side].kind, round = k === 'fender' || k === 'round', s = z.side;
      const x0 = round ? z.axleX - z.rHoop : z.x0, x1 = round ? z.axleX + z.rHoop : z.x1;
      wheelCut.push(Solid.box(x0, x1, Math.min(s * z.yIn, s * (half + 5)), Math.max(s * z.yIn, s * (half + 5)), d.under - 5, 400));
    }
    const inDeck = Solid.box(d.xR + 0.05, d.xF - 0.05, -half + 0.05, half - 0.05, d.under - 5, 400);
    let cutLen = 0, cutW = 0;
    g.openings.forEach((o, i) => {
      const [x0, x1, y0, y1] = o.cut, op = o.open, zf0 = d.under + 0.05;
      const S = o.side > 0 ? 'L' : o.side < 0 ? 'R' : 'C';
      let shell = null;
      if (g.mode === 'hood') {
        shell = Solid.box(x0 - t, x1 + t, y0 - t, y1 + t, zf0, g.hoodTop);
      } else if (g.frame) {
        // C-channel walls on the closed sides, deck underside to the deck top (the plate restores the rest)
        const zf1 = d.topZ - 0.05, w = [];
        if (!op.front) w.push(Solid.box(x1 - 0.05, x1 + t, y0 - t, y1 + t, zf0, zf1));
        if (!op.rear) w.push(Solid.box(x0 - t, x0 + 0.05, y0 - t, y1 + t, zf0, zf1));
        if (!op.out) w.push(Solid.box(x0 - t, x1 + t, y1 - 0.05, y1 + t, zf0, zf1));
        if (!op.outR) w.push(Solid.box(x0 - t, x1 + t, y0 - t, y0 + 0.05, zf0, zf1));
        if (w.length) shell = Solid.unionAll(w);
      }
      // v0.6.5: an opening that breaks a deck edge carrying the side rail takes the rail round the notch: the walls on
      // its closed sides rise to the rail top (perimT thick, like the wheel-well frame), or, with the frame off, a
      // rail-only wall from the deck top up does the same
      const lipUp = g.mode === 'through' && eg.lip && ((op.out && eg.lipSide[1]) || (op.outR && eg.lipSide[-1]));
      if (lipUp) {
        const za = d.topZ - 0.05, zb = d.topZ + eg.lipH, w = [];
        if (!op.front) w.push(Solid.box(x1 - 0.05, x1 + t, y0 - t, y1 + t, za, zb));
        if (!op.rear) w.push(Solid.box(x0 - t, x0 + 0.05, y0 - t, y1 + t, za, zb));
        if (!op.out) w.push(Solid.box(x0 - t, x1 + t, y1 - 0.05, y1 + t, za, zb));
        if (!op.outR) w.push(Solid.box(x0 - t, x1 + t, y0 - t, y0 + 0.05, za, zb));
        if (w.length) {
          // the rail stops behind the rack: so do these walls
          const lipEnd = lipEndX(ctx), up = Solid.unionAll(w).intersect(Solid.box(d.xR - 1, lipEnd - 0.05, -half - 1, half + 1, za - 1, zb + 1));
          shell = shell ? Solid.unionAll([shell, up]) : up;
        }
      }
      // v0.6.6: the under-deck clear zone (and a click on these walls) takes their part under the plate; the rail-height
      // wrap above the deck stays
      const fcl = ctx.frmClear;
      if (shell && fcl && fcl.on) {
        // v0.6.7: with the sill end gone, the inner wall beside it would stand alone as a 0.5 mm strip past the rail channel
        const bs = [...(fcl.zone ? [...fcl.zone.boxes, ...fcl.zone.sillBoxes] : []), ...(fcl.isOff(`shk.${S}`) ? [[x0 - t - 1, x1 + t + 1, y0 - t - 1, y1 + t + 1]] : [])];
        if (bs.length) { shell = shell.subtract(Solid.unionAll(bs.map((b) => Solid.box(b[0], b[1], b[2], b[3], fcl.zA, fcl.zB)))); if (shell.empty) shell = null; }
      }
      if (shell) {
        shell = shell.intersect(inDeck);
        if (wheelCut.length) shell = shell.subtract(Solid.unionAll(wheelCut));
        deck.add(2, shell);
      }
      if (lipUp) {
        const zw = d.topZ + eg.lipH, room = 2.2, xa = x1 + t, xb = x0 - t;
        api.feature({ name: 'shock-cut frame', group: 'deck', bb: [Math.max(xb, d.xR), Math.min(xa, d.xF), Math.max(y0 - t, -half), Math.min(y1 + t, half), g.frame ? d.under : d.topZ, zw], side: o.side, notch: true });
        // the rail's deck-side foot round the notch: fillet seam, like clr.frame
        const legs = [];
        if (op.out && !op.outR) legs.push({ s: 1, yo: half, yi: y0 - t });
        else if (op.outR && !op.out) legs.push({ s: -1, yo: -half, yi: y1 + t });
        else { legs.push({ s: 1, yo: half, yi: null }, { s: -1, yo: -half, yi: null }); } // across both edges: front and rear walls only
        for (const L of legs) {
          const pts = [], nbs = [], s2 = L.s;
          if (L.yi == null) {
            for (const [x, nx, nm] of [[xa, PX, 'f'], [xb, NX, 'r']]) if ((nm === 'f' ? !op.front && x < d.xF - room : !op.rear && x > d.xR + room) && s2 > 0) api.seam({ id: `shk.frame.${S}${i}.${nm}`, part: 'deck', kind: 'fillet', cls: 'edge', path: [[x, half, d.topZ], [x, -half, d.topZ]], n: [UP, nx] });
            continue;
          }
          if (!op.front && xa < d.xF - room) { pts.push([xa, L.yo, d.topZ]); nbs.push(PX); }
          pts.push([op.front ? d.xF : xa, L.yi, d.topZ], [op.rear ? d.xR : xb, L.yi, d.topZ]); nbs.push(PY(-s2));
          if (!op.rear && xb > d.xR + room) { pts.push([xb, L.yo, d.topZ]); nbs.push(NX); }
          if (pts.length >= 2) api.seam({ id: `shk.frame.${S}${g.openings.length > 1 && o.side === 0 ? i : ''}`, part: 'deck', kind: 'fillet', cls: 'edge', path: pts, nAt: polyNormals(UP, nbs, false), n: [UP, null] });
        }
      }
      // the opening (stage 5, like the keep-outs: nothing added earlier refills it)
      const cTop = g.mode === 'through' ? big : g.mode === 'pocket' ? g.zMax : g.hoodTop - d.plateT;
      deck.sub(5, Solid.box(x0, x1, y0, y1, d.under - 2, cTop));
      const fb = [Math.max(x0, d.xR), Math.min(x1, d.xF), Math.max(y0, -half), Math.min(y1, half)];
      api.feature({ name: g.mode === 'pocket' ? 'shock pocket' : 'shock cut-out', group: 'clear', bb: [...fb, d.under, g.mode === 'through' ? d.topZ : d.plateBot], kind: g.mode === 'pocket' ? 'cut' : 'hole', side: o.side });
      if (g.mode === 'hood') {
        if (ctx.r.deck.surface === 'diamond') deck.texture({ z: g.hoodTop, pitch: +ctx.r.deck.diaPitch || 3, height: +ctx.r.deck.diaH || 0.4, clip: { x0: x0 - t - 1, x1: x1 + t + 1, y0: y0 - t - 1, y1: y1 + t + 1 } });
        api.feature({ name: 'shock hood', group: 'deck', bb: [Math.max(x0 - t, d.xR), Math.min(x1 + t, d.xF), Math.max(y0 - t, -half), Math.min(y1 + t, half), d.plateBot, g.hoodTop], side: o.side, overWheel: false });
        // hood to deck: a fillet round its closed sides
        const room = 2.2, xa = x1 + t, xb = x0 - t, ya = y1 + t, yb = y0 - t, zt = d.topZ;
        if (xa < d.xF - room && xb > d.xR + room && ya < half - room && yb > -half + room) {
          const loop = [[xa, ya, zt], [xa, yb, zt], [xb, yb, zt], [xb, ya, zt]];
          api.seam({ id: `shk.hood.${S}${i}`, part: 'deck', kind: 'fillet', cls: 'box', path: loop, closed: true, nAt: polyNormals(UP, [PX, PY(-1), NX, PY(1)], true), n: [UP, null] });
        }
      }
      cutLen = Math.max(cutLen, fb[1] - fb[0]); cutW = Math.max(cutW, fb[3] - fb[2]);
      if (i === 0) api.dim({ id: 'shkCut', label: `shock ${g.mode === 'hood' ? 'hood' : g.mode === 'pocket' ? 'pocket' : 'cut-out'} ${(fb[1] - fb[0]).toFixed(0)}×${(fb[3] - fb[2]).toFixed(0)}`, a: [fb[0], fb[3] + 8, d.topZ], b: [fb[1], fb[3] + 8, d.topZ], cls: 'amb' });
    });
    // what was made, and why
    const n = g.openings.length, where = g.across ? 'one opening across the frame' : `${n} opening${n > 1 ? 's' : ''}, one per shock`;
    const why = g.kind === 'hoop' ? ' (a hoop joins the towers over the frame, so the deck has to drop over it)' : '';
    const what = g.mode === 'hood' ? `a hood ${(g.hoodTop - d.topZ).toFixed(0)} mm above the deck over ${where}` : g.mode === 'pocket' ? `a pocket under the deck skin over ${where}` : `${where} through the deck${g.frame ? ', framed' : ''}`;
    if (g.manual) api.check({ id: 'shkCut', step: 'clearance', level: 'info', msg: `Shock clearance: ${what}, up to ${cutLen.toFixed(1)} × ${cutW.toFixed(1)} mm${nominal} (sized by hand, the shock position isn't checked).` });
    else api.check({ id: 'shkCut', step: 'clearance', level: 'info', msg: `Shock clearance: ${what}${why}, up to ${cutLen.toFixed(0)} × ${cutW.toFixed(0)} mm. Shock tops reach z ${g.zTop.toFixed(1)} (deck top ${d.topZ.toFixed(1)}), ${g.gap} mm gap, droop to bump (eye to eye ${g.len.bump.toFixed(0)}–${g.len.droop.toFixed(0)} mm, ${g.len.ride.toFixed(0)} at ride)${ctx.adj && ctx.adj.on ? ', every bed position' : ''}.${est}` });
    if (g.mode === 'hood' && g.hoodTop - d.topZ > 30) api.check({ id: 'shkTall', step: 'clearance', level: 'warn', msg: `The shock hood stands ${(g.hoodTop - d.topZ).toFixed(0)} mm above the deck. Lower shock tops (a shorter tower), a higher deck, or an open cut-out would be lower.` });
    // the openings against the mounts
    const m = ctx.mnt, rl = ctx.rail, hit = [];
    const over = (o, x0, x1, y0, y1) => o.cut[0] < x1 && o.cut[1] > x0 && o.cut[2] < y1 && o.cut[3] > y0;
    if (ctx.tab) {
      const tb = ctx.tab;
      tb.blocks.forEach((b, k) => { if (g.openings.some((o) => over(o, b[0], b[1], -tb.face, tb.face))) hit.push(`frame tab ${k + 1}`); });
    } else if (m.stations) m.stations.forEach((X, k) => { const x0 = X + (m.x0 ?? -m.len / 2), x1 = X + (m.x1 ?? m.len / 2); if (g.openings.some((o) => over(o, x0, x1, -rl.outside / 2 - m.wall, rl.outside / 2 + m.wall))) hit.push(`mount station ${k + 1}`); });
    if (hit.length) api.check({ id: 'shkMount', step: 'mounts', level: 'bad', msg: `The shock ${g.mode === 'hood' ? 'hood' : 'cut-out'} takes away the deck over ${hit.join(', ')}. Move the mount${hit.length > 1 ? 's' : ''} clear of x ${g.openings.map((o) => `${(o.cut[0] + ctx.wb).toFixed(0)}…${(o.cut[1] + ctx.wb).toFixed(0)}`).join(', ')} (from the rear axle).` });
  },
};
