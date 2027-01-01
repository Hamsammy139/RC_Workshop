// modules/skirt.js — side skirts with radius wheel arches, skirt toolboxes, side steps, and a deep rear
// skirt with tapered corners, light pods, markers and a plate recess (v0.3 skirted hauler / open deck).
// Skirts print as separate parts standing on their bottom edge; a tab behind the deck perimeter takes the glue.
import { Solid } from '../csg.js';
import { archProfile, archHalfAt, clamp } from '../kernel.js';
import { archCutter, archLip, stadium2, skirtHangs, tabLocators } from '../shapes.js';

const STEP_MIN = 12; // v0.6.1: tread 2 + roof 1.6 + an 8 mm opening

export const skirtModule = {
  id: 'skirt', label: 'Skirts',
  enabled: (ctx) => !!ctx.skirt,
  build(api) {
    const { ctx } = api, d = ctx.deck, sk = ctx.skirt, f = ctx.frm, fit = ctx.fit, hc = ctx.mat.holeComp, inch = ctx.inch, ds = d.ds;
    const fh = d.fHalf, pT = f.perimT, tabT = 1.6, zTop = d.under - 0.2, g = ctx.clr.gap;
    const deck = api.part('deck');
    // v0.54.0: deck.js asks the same question before it tapers its rear corners
    if (!skirtHangs(ctx)) { api.check({ id: 'skirtLow', step: 'deck', level: 'info', msg: `Skirts left off: the deck underside (z ${d.under.toFixed(0)}) is already at the body rocker line (${ctx.body.rockerZ} mm).` }); return; }
    const integral = sk.integral;
    if (sk.wantIntegral && !integral) api.check({ id: 'skirtIntegral', step: 'print', level: 'info', msg: 'Integral skirts need the deck to print top-down, which a diamond-plate top can\'t do; the skirts print separately.' });
    if (integral) {
      deck.ori = 'roofDown';
      const raised = [ctx.edge.lip && 'the side rail', ctx.rack && ctx.rack.integral && 'the integral rack', (ctx.r.boxes || []).some((b) => b.type !== 'underbody' && b.attach !== 'separate') && 'integral toolboxes'].filter(Boolean);
      if (raised.length) api.check({ id: 'skirtTopDown', step: 'print', level: 'warn', msg: `With integral skirts the deck prints top-down, so ${raised.join(', ')} stand${raised.length > 1 ? '' : 's'} off the bed and need supports.` });
    }
    const archStyle = ctx.r.clr.archStyle || 'radius';
    const boxD = Math.max(pT + fit + tabT + 2, Math.min(sk.boxD, fh - (ctx.rail.outside / 2 + fit + ctx.mnt.wall + 2)));
    const xm = api.anchors.xmems || [];
    const sy = (s, a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
    // things the skirts must stay clear of: mud-flap hangers
    const keepClear = [];
    for (const fl of ctx.flaps) if (fl.ok) {
      const s = fl.side;
      keepClear.push(Solid.box(fl.padX0 - fit, fl.padX0 + fl.armW + fit, ...sy(s, fl.padY0 - fit, fl.runY1 + fit), fl.zH0 - fit, d.under + 1));
      keepClear.push(Solid.box(fl.x0 - fit, Math.max(fl.padX0 + fl.armW, fl.bX1) + fit, ...sy(s, fl.runY0 - fit, fl.runY1 + fit), fl.zH0 - fit, d.under + 1));
      keepClear.push(Solid.box(fl.bX0 - fit, fl.bX1 + fit, ...sy(s, fl.barY0 - fit, fl.barY1 + fit), fl.zH0 - fit, d.under + 1));
    }
    // v0.56.0: the locators of the between-rail tabs hang beside the rails; on a high deck they reached into the skirt toolboxes
    for (const q of tabLocators(ctx) || []) keepClear.push(Solid.box(q.x0 - fit, q.x1 + fit, q.ya - fit, q.yb + fit, q.zb - fit, d.under + 1));
    const tabNotches = (lo, hi, along) => { // cut the glue tab around cross-members (side tabs) or sills (rear tab)
      const out = [];
      if (along === 'x') for (const x of xm) out.push(Solid.box(x - f.xmemW / 2 - fit, x + f.xmemW / 2 + fit, lo, hi, d.under - 0.1, d.under + 40));
      else for (const s of [1, -1]) out.push(Solid.box(lo, hi, s * ctx.rail.sillY - f.sillW / 2 - fit, s * ctx.rail.sillY + f.sillW / 2 + fit, d.under - 0.1, d.under + 40));
      return out;
    };
    const addPiece = (name, label, solid, tex) => {
      if (!solid || solid.empty) return;
      if (integral) { deck.add(2, solid); if (tex) deck.texture(tex); return; }
      const p = api.part(name, { group: 'body', ori: 'up', split: 'x', label });
      p.add(0, solid); if (tex) p.texture(tex);
    };
    api.anchors.skirtBoxes = [];
    api.anchors.skirtTabs = []; // v0.6.1: glue-tab bands, notched later by skirtFitModule around everything else in the deck frame
    const xmNotch = xm.map((x) => [x - f.xmemW / 2 - fit, x + f.xmemW / 2 + fit]);
    const stepH = Math.min(inch(8.5) * ds, zTop - sk.zB); // v0.6.1: the step never rises above the skirt top (it used to reach into the deck frame)
    let stepShallow = false;
    let nPieces = 0;
    // ---------------- rear corners (v0.4): wrap the short side pieces into the rear skirt, or lap-joint them ----------------
    const zR0 = sk.zBR, rearOn = zR0 < zTop - 3, mode = sk.rearCorners;
    const lapL = Math.max(8, 3 * pT), MIN_PIECE = 30, MIN_TAB = 20;
    const corner = { 1: null, '-1': null }; // per side: { kind: 'wrap'|'lap', xEnd (return end x), zB (return bottom) }
    const archOf = {};
    // v0.58.0: a separate side skirt ends where the under-deck clear zone starts: ahead of it there is no deck frame to glue to
    const zone = ctx.frmClear && ctx.frmClear.zone, frontOf = (s) => (zone && !integral && zone.sides.includes(s) ? zone.x0 : Infinity), ended = [], lost = [];
    for (const s of [1, -1]) {
      const a = archProfile(ctx, s, fh - boxD, fh); archOf[s] = a;
      if (!rearOn || mode === 'separate') continue;
      const wTop = archHalfAt(a, zTop), xRet = a && wTop > 0 ? Math.min(d.xF - 0.3, a.cx - wTop) : null;
      if (xRet != null && xRet < d.xR + pT + 4) continue; // the arch runs out the back: no side skirt behind it to join
      let kind = 'lap', why = null;
      if (xRet == null) why = 'no wheel arch on that side, so the side skirt is one full-length piece';
      else if (xRet - d.xR > sk.wrapMax) why = `the return would be ${(xRet - d.xR).toFixed(0)} mm long (more than ${sk.wrapMax} mm)`;
      else if (mode === 'wrap') kind = 'wrap'; // v0.45.0: whatever the printer's bed
      if (mode === 'wrap' && kind === 'lap' && why) api.check({ id: 'skirtWrapLap', step: 'deck', level: 'info', msg: `Rear skirt ${s > 0 ? 'L' : 'R'} corner is lap-jointed instead of wrapped: ${why}.` });
      let xEnd = kind === 'wrap' ? xRet : Math.min(d.xR + lapL, xRet ?? Infinity);
      if (kind === 'lap' && xRet != null && xRet - (xEnd + fit) < MIN_PIECE) xEnd = xRet; // no stub behind the joint: the return runs to the arch
      corner[s] = { kind, xEnd, zB: sk.zB };
    }
    // x-z taper on a return (grown to hide a deeper side skirt), cutting only the return wall's y band
    const taperOf = (zB, xEnd) => { // its length along the return and its height
      const tp = Math.min(12 * ds, zTop - zR0 - 2), hide = zR0 - zB + 4, max = zTop - zB - 2;
      if (hide > 4.01 && hide > max + 0.01) return { tp, tx: 0, tz: 0, none: true }; // v0.56.0: a skirt this shallow has no height to taper past a deeper return (it left a nick with a strip under it)
      const tx = Math.min(Math.max(tp, hide), max, xEnd - d.xR - 1);
      return { tp, tx, tz: Math.max(tx, Math.min(hide, max)), short: Math.min(hide, max) > tx + 0.01 }; // v0.54.0: steeper where the return is too short for 45 degrees (it left a strip hanging under a hole)
    };
    const returnTaper = (s, zB, xEnd, yIn) => {
      const { tp, tx, tz } = taperOf(zB, xEnd);
      if (!(tx > 0.5)) return null;
      const cut = Solid.prism([[zB - 1, d.xR - 1], [zB - 1, d.xR + tx], [zB + tz + 1, d.xR - 1]], [], s * yIn, s * (fh + 2), 'y');
      // v0.54.0: where the rear skirt hangs lower than the side, the taper stays off the rear panel (it cut a slot through it)
      const slots = zR0 < zB - 0.01 && (yIn < fh - pT - 1 || zB - 1 > zR0 + tp - pT - 0.3);
      return slots ? cut.intersect(Solid.box(d.xR + pT, d.xR + tx + 1, -fh - 3, fh + 3, zB - 2, zTop + 1)) : cut;
    };
    // ---------------- side skirts ----------------
    const returns = [], butt = {}; // butt: per side, the inner face of a separate side skirt right at the rear panel
    for (const s of [1, -1]) {
      const a = archOf[s];
      const wTop = archHalfAt(a, zTop), wB = archHalfAt(a, sk.zB);
      const cn = corner[s];
      const xa = cn ? (cn.kind === 'wrap' ? d.xR : cn.xEnd + fit) : d.xR + pT + 0.3, xb = Math.min(d.xF - 0.3, frontOf(s));
      let iv = [[xa, xb]];
      if (a && wTop > 0) iv = [[xa, Math.min(xb, a.cx - wTop)], [Math.max(xa, a.cx + wTop), xb]];
      iv = iv.filter(([p, q]) => q - p >= 6);
      if (frontOf(s) < Infinity && !iv.some(([, q]) => q === frontOf(s)) && d.xF - 0.3 - (a && wTop > 0 ? Math.max(xa, a.cx + wTop) : xa) >= 6) lost.push(s);
      iv.forEach(([x0, x1], k) => {
        const front = a ? x0 >= a.cx : true;
        const wrapped = cn && cn.kind === 'wrap' && !front && x0 <= d.xR + 0.01; // this piece becomes the rear skirt's return
        const lapped = cn && cn.kind === 'lap' && Math.abs(x0 - (cn.xEnd + fit)) < 0.01;
        if (!wrapped && cn && x1 - x0 < MIN_PIECE) { // sliver rule: never a separate stub
          api.check({ id: 'skirtSliver', step: 'deck', level: 'info', msg: `Skirt ${s > 0 ? 'L' : 'R'} ${front ? 'ahead of' : 'behind'} the arch would be ${(x1 - x0).toFixed(0)} mm long; left off.` });
          return;
        }
        if (x1 === frontOf(s)) ended.push(s);
        const clearLen = a ? (front ? x1 - Math.max(x0, a.cx + wB) : Math.min(x1, a.cx - wB) - x0) : x1 - x0; // full-depth length clear of the arch
        const isBox = sk.boxes && sk.depth >= 20 && clearLen >= 30;
        // a wrapped return's wall is part of the rear skirt's one-piece U outline; this piece only adds its extras
        const sol = wrapped ? [] : [Solid.box(x0, x1, ...sy(s, fh - pT, fh), sk.zB, zTop)];
        const tx0 = Math.max(x0, d.xR + pT + fit), tx1 = Math.min(x1, d.xF - pT - fit);
        if (!cn && mode === 'separate' && tx1 - tx0 < MIN_TAB || !cn && mode === 'separate' && x1 - x0 < MIN_PIECE) api.check({ id: 'skirtSliver', step: 'deck', level: 'warn', msg: `Skirt ${s > 0 ? 'L' : 'R'} ${front ? 'front' : 'rear'} is ${(x1 - x0).toFixed(1)} mm long with ${Math.max(0, tx1 - tx0).toFixed(0)} mm of glue tab; it will break off. Use Wrap around the corners.` });
        if (lapped) { cn.strap = true; // glue strap on the inner face, 6 mm past the joint, against the rear skirt's return
          const yi = fh - pT, yf = yi - fit, strap = [[x0 - 6, yf - 1.2], [x0 + 6, yf - 1.2], [x0 + 6, yi + 0.02], [x0, yi + 0.02], [x0, yf], [x0 - 6, yf]].map(([x, y]) => [x, s * y]);
          sol.push(Solid.prism(strap, [], sk.zB + 2, zTop, 'z'));
        }
        if (tx1 - tx0 > 4) {
          sol.push(Solid.box(tx0, tx1, ...sy(s, fh - pT - fit - tabT, fh - pT - fit), d.under - 3, d.under + f.perimH - 2.5));
          sol.push(Solid.box(tx0, tx1, ...sy(s, fh - pT - fit - tabT, fh - pT + 0.02), d.under - 3, zTop));
        }
        if (isBox) sol.push(Solid.box(wrapped ? d.xR + pT - 0.02 : x0, x1, ...sy(s, fh - boxD, fh - pT + 0.02), sk.zB, zTop));
        if (!cn && x0 < d.xR + pT + 2 * fit + tabT) butt[s] = isBox ? fh - boxD : fh - pT - fit - tabT;
        // side step next to the arch: a tread with a pocket above it, open to the outside
        let step = null;
        if (sk.steps && sk.depth >= 30 && a && stepH < STEP_MIN) stepShallow = true;
        else if (sk.steps && sk.depth >= 30 && a) {
          const L = inch(10) * ds, e = front ? a.cx + wB + 1 : a.cx - wB - 1;
          const s0 = front ? e : e - L, s1 = front ? e + L : e;
          if (s0 >= x0 + 0.5 && s1 <= x1 - 0.5) { step = [s0, s1]; sol.push(Solid.box(s0, s1, ...sy(s, fh - inch(6) * ds, fh), sk.zB, sk.zB + stepH)); }
        }
        let piece = Solid.unionAll(sol);
        const cuts = [...tabNotches(...sy(s, fh - pT - fit - tabT - 0.5, fh - pT + 0.5), 'x'), ...keepClear];
        if (a) cuts.push(archCutter(a, s * (fh - boxD - 1), s * (fh + 3), sk.zB - 5, archStyle));
        if (wrapped) cuts.push(returnTaper(s, sk.zB, x1, isBox ? fh - boxD - 1 : fh - pT - 0.3)); // the corner taper continues on the return (x-z)
        let tex = null;
        if (step) {
          const tz = sk.zB + 2;
          cuts.push(Solid.box(step[0] + 1.6, step[1] - 1.6, ...sy(s, fh - inch(6) * ds + 1.6, fh + 1), tz, sk.zB + stepH - 1.6));
          if (ctx.r.deck.surface === 'diamond') tex = { z: tz, pitch: +ctx.r.deck.diaPitch || 3, height: +ctx.r.deck.diaH || 0.4, clip: { x0: step[0], x1: step[1], y0: s > 0 ? 0 : -999, y1: s > 0 ? 999 : 0 } };
        }
        // doors on the skirt box, clear of the arch and the step
        if (isBox) {
          let da = x0, db = x1;
          if (a) { if (front) da = Math.max(da, a.cx + wB); else db = Math.min(db, a.cx - wB); }
          if (step) { if (front) da = Math.max(da, step[1]); else db = Math.min(db, step[0]); }
          const L = db - da, n = L <= inch(32) ? 1 : Math.max(1, Math.round(L / inch(24))), seg = L / n;
          const hs = [];
          for (let j = 0; j < n; j++) {
            const p0 = da + j * seg + 2.5, p1 = da + (j + 1) * seg - 2.5; if (p1 - p0 < 6) continue;
            cuts.push(Solid.box(p0, p1, ...sy(s, fh - 0.5, fh + 1), sk.zB + 2.5, zTop - 2.5));
            const hz = zTop - 7, hx = (p0 + p1) / 2;
            hs.push(Solid.box(hx - 3, hx + 3, ...sy(s, fh - 0.6, fh + 0.9), hz - 0.8, hz + 0.8));
          }
          piece = Solid.subtractAll(piece, cuts);
          if (hs.length) piece = Solid.unionAll([piece, ...hs]);
          api.anchors.skirtBoxes.push({ side: s, x0, x1 });
          api.feature({ name: 'skirt toolbox', group: 'body', bb: [x0, x1, ...sy(s, fh - boxD, fh), sk.zB, zTop], side: s });
        } else piece = Solid.subtractAll(piece, cuts);
        if (a && archStyle === 'flared') piece = Solid.unionAll([piece, archLip(a, s, s * fh, sk.zB, zTop).intersect(Solid.box(x0, x1, -400, 400, sk.zB - 1, zTop + 1))]);
        api.feature({ name: 'side skirt', group: 'body', bb: [x0, x1, ...sy(s, fh - pT, fh), sk.zB, zTop], side: s });
        const nm = wrapped ? 'skirt_rear' : `skirt_${s > 0 ? 'L' : 'R'}${iv.length > 1 ? (front ? 'f' : 'r') : ''}`;
        if (!integral && tx1 - tx0 > 4) api.anchors.skirtTabs.push({ part: nm, label: `Skirt ${s > 0 ? 'L' : 'R'}`, along: 'x', band: [tx0, tx1, ...sy(s, fh - pT - fit - tabT, fh - pT - fit), d.under - 0.1, d.under + f.perimH - 2.5], cut: [...sy(s, fh - pT - fit - tabT - 0.5, fh - pT + 0.5)], done: xmNotch });
        if (wrapped) { returns.push({ s, piece, tex, cuts: cuts.filter(Boolean) }); return; }
        addPiece(nm, `Skirt ${s > 0 ? 'L' : 'R'}${iv.length > 1 ? (front ? ' front' : ' rear') : ''}`, piece, tex);
        nPieces++;
        void k;
      });
      if (a) api.feature({ name: 'wheel arch', group: 'clear', bb: [a.cx - a.r, a.cx + a.r, ...sy(s, fh - boxD, fh), sk.zB, a.cz + a.r], kind: 'cut', round: { cx: a.cx, cz: a.cz, r: a.r } });
    }
    const which = (l) => (l.length > 1 ? 'both sides' : l[0] > 0 ? 'the left' : 'the right');
    if (ended.length) api.check({ id: 'frmClearSkirtEnd', step: 'mounts', level: 'info', msg: `The side skirt on ${which(ended)} ends where the cleared area starts, ${zone.len.toFixed(0)} mm back from the deck front, because there is no frame ahead of it to glue to.` });
    if (lost.length) api.check({ id: 'frmClearSkirtGone', step: 'mounts', level: 'warn', msg: `The cleared area takes the whole side skirt ahead of the wheel on ${which(lost)}: no frame is left there to glue it to. Shorten the zone to keep the skirt.` });
    // ---------------- rear skirt ----------------
    if (rearOn) {
      // one-piece U outline (rear panel + returns) so the corners have no internal faces; where the panel and the
      // returns hang to different depths, the deeper part continues below as an extension inset 0.02 mm
      const U = [], zBc = corner[1] || corner[-1] ? sk.zB : zR0, zU = Math.max(zR0, zBc), M = 0.02;
      U.push([d.xR, -fh], [d.xR, fh]);
      if (corner[1]) U.push([corner[1].xEnd, fh], [corner[1].xEnd, fh - pT], [d.xR + pT, fh - pT]); else U.push([d.xR + pT, fh]);
      if (corner[-1]) U.push([d.xR + pT, -(fh - pT)], [corner[-1].xEnd, -(fh - pT)], [corner[-1].xEnd, -fh]); else U.push([d.xR + pT, -fh]);
      const sol = [Solid.prism(U, [], zU, zTop, 'z')];
      if (zR0 < zU - 0.01) sol.push(Solid.box(d.xR + M, d.xR + pT - M, -(fh - M), fh - M, zR0, zU + M));
      for (const s of [1, -1]) {
        const cn = corner[s]; if (!cn) continue;
        if (cn.zB < zU - 0.01) sol.push(Solid.box(d.xR + M, cn.xEnd - M, ...sy(s, fh - pT + M, fh - M), cn.zB, zU + M));
        // inside-corner gusset, starting above both corner tapers so nothing hangs below the clipped corner
        const { tp, tx, tz } = taperOf(cn.zB, cn.xEnd);
        const zp = zR0 - 1 + (tp - pT) * (tp + 2) / (tp + 1), zr = tx > 0.5 ? cn.zB + tz + 1 - (pT + 1) * (tz + 2) / (tx + 1) : cn.zB;
        const gg = clamp(4 * ds, 3, 6), gz0 = Math.max(zR0 + 2, zp + 0.3, zr + 0.3);
        if (zTop - gz0 > 2 && cn.xEnd - d.xR > pT + gg + 1) sol.push(Solid.prism([[d.xR + pT - M, fh - pT + M], [d.xR + pT + gg, fh - pT + M], [d.xR + pT - M, fh - pT - gg]].map(([x, y]) => [x, s * y]), [], gz0, zTop, 'z'));
      }
      const ty = fh - pT - fit;
      if (!integral) api.anchors.skirtTabs.push({ part: 'skirt_rear', label: 'Rear skirt', along: 'y', band: [d.xR + pT + fit, d.xR + pT + fit + tabT, -ty, ty, d.under - 0.1, d.under + f.perimH - 2.5], cut: [d.xR + pT + fit - 0.5, d.xR + pT + fit + tabT + 0.5], done: [1, -1].map((q) => [q * ctx.rail.sillY - f.sillW / 2 - fit, q * ctx.rail.sillY + f.sillW / 2 + fit]) });
      sol.push(Solid.box(d.xR + pT + fit, d.xR + pT + fit + tabT, -ty, ty, d.under - 3, d.under + f.perimH - 2.5));
      sol.push(Solid.box(d.xR + pT - 0.02, d.xR + pT + fit + tabT, -ty, ty, d.under - 3, zTop));
      let rs = Solid.unionAll(sol);
      const cuts = [...tabNotches(d.xR + pT + fit - 0.5, d.xR + pT + fit + tabT + 0.5, 'y'), ...keepClear];
      // tapered bottom corners
      const tp = Math.min(12 * ds, zTop - zR0 - 2);
      for (const s of [1, -1]) {
        const cn = corner[s], tq = cn ? taperOf(cn.zB, cn.xEnd) : {}, short = tq.short;
        if (!tq.none) cuts.push(Solid.prism([[s * (fh + 1), zR0 - 1], [s * (fh - tp), zR0 - 1], [s * (fh + 1), zR0 + tp + 1]], [], d.xR - 2, d.xR + pT + (short ? 0 : fit + tabT + 2), 'x'));
        // v0.54.0: the rear glue tab ends beside a side skirt that butts against the rear panel (it ran into its tab or box)
        if (butt[s] != null && !integral) cuts.push(Solid.box(d.xR + pT, d.xR + pT + 2 * fit + tabT, ...sy(s, butt[s] - fit, fh - pT + 1), d.under - 4, d.under + f.perimH));
        if (!cn) continue;
        if (cn.kind === 'lap') { const c = returnTaper(s, cn.zB, cn.xEnd, fh - pT - 0.3); if (c) cuts.push(c); }
        // v0.54.0: room for the side skirt's glue strap, which sits where the rear glue tab and the corner gusset end
        if (cn.strap && !integral) cuts.push(Solid.box(d.xR + pT, cn.xEnd + fit + 6, ...sy(s, fh - pT - 2 * fit - 1.2, fh - pT), cn.zB + 2 - fit, d.under + f.perimH));
      }
      for (const q of returns) cuts.push(...q.cuts); // a wrapped side's arch, doors, taper and notches cut the U too
      // wheel arches where the tire passes the rear corners
      let yTire = fh;
      for (const s of [1, -1]) {
        let yi = Infinity;
        for (const { p, pts } of ctx.sweepPts.rear) if (p.side === s) for (const q of pts) if (q[2] > zR0 - g && q[0] < d.xR + pT + 10 && q[0] > d.xR - 10) yi = Math.min(yi, s * q[1]);
        if (!Number.isFinite(yi)) continue;
        const ya = Math.max(0, yi - g - 0.6); yTire = Math.min(yTire, ya);
        const a = archProfile(ctx, s, ya, fh);
        if (a) cuts.push(archCutter(a, s * (ya - 0.01), s * (fh + 3), zR0 - 5, archStyle));
      }
      rs = Solid.subtractAll(rs, cuts);
      // lights: pods for oval / round, holes for LEDs and bars
      const lo = ctx.r.rear.lights, adds = [], holes = [];
      const zc = (zR0 + zTop) / 2;
      if (lo === 'oval' || lo === 'round' || lo === 'vertical') {
        const round = lo === 'round', lw = (round ? inch(4) : inch(6.5)) * ds, lh = (round ? inch(4) : inch(2.25)) * ds;
        if (lh + 3 > zTop - zR0) api.check({ id: 'skirtLights', step: 'extras', level: 'warn', msg: `The rear skirt (${(zTop - zR0).toFixed(0)} mm) is too shallow for ${lw.toFixed(1)} mm lights. Not cut.` });
        else for (const s of [1, -1]) {
          const yc = s * Math.min(fh - lw / 2 - 6 * ds, yTire - lw / 2 - 3);
          adds.push(Solid.box(d.xR - 1, d.xR + 0.02, yc - lw / 2 - 1.2, yc + lw / 2 + 1.2, zc - lh / 2 - 1.2, zc + lh / 2 + 1.2));
          holes.push(round ? Solid.cylinder('x', [d.xR, yc, zc], (lw + hc) / 2, 4, 24) : Solid.prism(stadium2(yc, zc, lw + hc, lh + hc), [], d.xR - 2, d.xR + Math.min(1, pT - 0.8), 'x'));
        }
        if (lh + 3 <= zTop - zR0) api.bom({ kind: 'part', qty: 2, size: round ? `${lw.toFixed(1)} mm round light` : `${lw.toFixed(1)}×${lh.toFixed(1)} mm oval light`, what: 'tail lights in the rear skirt pods' });
      } else if (lo === '5mm2' || lo === '3mm2') {
        const dia = lo === '3mm2' ? 3.1 : 5.1;
        for (const s of [1, -1]) for (const off of [0, 7]) holes.push(Solid.cylinder('x', [d.xR + pT / 2, s * (Math.min(fh - 8, yTire - 6) - off), zc], (dia + hc) / 2, pT + 3, 20));
        api.bom({ kind: 'part', qty: 4, size: `${dia === 3.1 ? 3 : 5} mm LED`, what: 'tail lights in the rear skirt' });
      } else if (lo === 'rect17' || lo === 'rect22') {
        const N = lo === 'rect17' ? 17 : 22;
        for (const s of [1, -1]) { const y1 = Math.min(fh - 5, yTire - 3); holes.push(Solid.box(d.xR - 1, d.xR + pT + 1, s * (y1 - N), s * y1, zc - 2.5, zc + 2.5)); }
        api.bom({ kind: 'part', qty: 2, size: `${N} mm light`, what: 'tail lights in the rear skirt' });
      }
      if (adds.length) rs = Solid.unionAll([rs, ...adds]);
      // pockets for the round lights are cylinders centred on the face: shift them so they bite 2 mm
      const hs = holes.map((h) => (h.bbox.mx[0] - h.bbox.mn[0] > 3.9 && lo === 'round' ? h.translate(-1, 0, 0) : h));
      // markers and plate recess
      if (ctx.r.rear.markers) { const md = Math.max(2.0, inch(0.75) * ds); for (const y of [-6 * ds, 0, 6 * ds]) hs.push(Solid.cylinder('x', [d.xR, y, zTop - 3], (md + hc) / 2, 0.8, 12)); for (const s of [1, -1]) hs.push(Solid.cylinder('x', [d.xR, s * (yTire - 4), zTop - 3], (md + hc) / 2, 0.8, 12)); }
      if (ctx.r.rear.plate) {
        const pw = +ctx.r.rear.plateW || 30, ph = +ctx.r.rear.plateH || 15, yc = -(pw / 2 + 10 * ds);
        if (ph + 2 <= zTop - zR0 && pw / 2 + Math.abs(yc) < yTire - 2) { hs.push(Solid.box(d.xR - 1, d.xR + 0.5, yc - pw / 2, yc + pw / 2, zc - ph / 2, zc + ph / 2)); api.bom({ kind: 'part', qty: 1, size: `${pw}×${ph} plate`, what: 'licence plate (print or sticker), glued into the rear-skirt recess' }); }
        else api.check({ id: 'skirtPlate', step: 'extras', level: 'info', msg: 'No room for the licence plate on the rear skirt.' });
      }
      rs = Solid.subtractAll(rs, hs);
      const wrappedAny = returns.length > 0;
      if (wrappedAny) rs = Solid.unionAll([rs, ...returns.map((q) => q.piece)]);
      addPiece('skirt_rear', wrappedAny ? 'Rear skirt (wrapped)' : 'Rear skirt', rs, null);
      for (const q of returns) if (q.tex) (integral ? deck : api.part('skirt_rear')).texture(q.tex);
      // corner welds (outside vertical edges of the wrap), registered for the weld module
      for (const s of [1, -1]) if (corner[s]) api.seam && api.seam({ id: `skirt.corner.${s > 0 ? 'L' : 'R'}`, part: integral ? 'deck' : 'skirt_rear', kind: 'outside', cls: 'rear',
        path: [[d.xR, s * fh, Math.max(zR0, corner[s].zB) + Math.min(12 * ds, zTop - zR0 - 2) + 1.5], [d.xR, s * fh, zTop]], n: [[-1, 0, 0], [0, s, 0]] });
      api.anchors.rearSkirt = { zB: zR0, zTop, yTire };
      api.feature({ name: 'rear skirt', group: 'body', bb: [d.xR, d.xR + pT, -fh, fh, zR0, zTop] });
      nPieces++;
    }
    if (stepShallow) api.check({ id: 'skirtStepShallow', step: 'deck', level: 'info', msg: `Side steps left off: the skirt hangs only ${(zTop - sk.zB).toFixed(1)} mm below the deck frame (a step needs ${STEP_MIN}).` });
    if (!integral && nPieces) api.bom({ kind: 'part', qty: nPieces, size: 'CA glue', what: 'skirt tabs to the inside of the deck perimeter' });
    api.dim({ id: 'skirt', label: `skirt ${(zTop - sk.zB).toFixed(0)}`, a: [d.xF - 10, fh + 8, sk.zB], b: [d.xF - 10, fh + 8, zTop], cls: 'amb' });
  },
};

// v0.6.1 — skirt fit. Runs after every other module, so the deck frame is complete. A glue tab rises into the deck's
// frame cavity; skirt.js already notches it at the cross-members (side tabs) and sills (rear tab). Here it is also
// notched around anything else another module put in that cavity: framed wheel cut-out walls, rack bolt bosses,
// hidden-bolt pads, magnet pads, tab blocks, gussets. Each intruder takes a notch over its own extent along the tab
// plus the fit on both ends. Nothing is added when nothing intrudes, so those builds are byte-identical.
const WHAT = { deck: 'the deck frame', clearance: 'the wheel cut-out frame', headache: 'a rack bolt boss', mounts: 'a mount', stakes: 'the rub rail', rear: 'the rear bumper', toolbox: 'a toolbox', service: 'a compartment ledge', ladder: 'a ladder foot', dump: 'the dump body', camper: 'a camper screw boss', stakebody: 'a stake pocket', cage: 'a cage foot' };
export const skirtFitModule = {
  id: 'skirtFit', label: 'Skirt fit',
  enabled: (ctx) => !!ctx.skirt && !ctx.skirt.integral,
  build(api) {
    const tabs = api.anchors.skirtTabs || [];
    if (!tabs.length) return;
    const { ctx } = api, fit = ctx.fit, deck = api.part('deck'), E = 1e-6;
    const notes = new Map();
    for (const t of tabs) {
      const [x0, x1, y0, y1, z0, z1] = t.band, k = t.along === 'x' ? 0 : 1, band = Solid.box(x0, x1, y0, y1, z0, z1);
      const iv = [];
      for (const o of deck.ops) {
        if (o.kind !== 'add') continue;
        const b = o.s.bbox;
        if (b.mx[0] <= x0 || b.mn[0] >= x1 || b.mx[1] <= y0 || b.mn[1] >= y1 || b.mx[2] <= z0 || b.mn[2] >= z1) continue;
        const hit = o.s.intersect(band);
        if (hit.empty) continue;
        const h = hit.bbox;
        if (h.mx[0] - h.mn[0] < 0.01 || h.mx[1] - h.mn[1] < 0.01 || h.mx[2] - h.mn[2] < 0.01) continue; // touching, not overlapping
        const c = [h.mn[k] - fit, h.mx[k] + fit];
        if (t.done.some(([a, q]) => a <= c[0] + E && q >= c[1] - E)) continue; // already notched (cross-member / sill)
        iv.push(c);
        const key = t.label; if (!notes.has(key)) notes.set(key, new Set()); notes.get(key).add(WHAT[o.mod] || 'a deck feature');
      }
      if (!iv.length) continue;
      iv.sort((a, q) => a[0] - q[0]);
      const merged = [iv[0].slice()];
      for (const c of iv.slice(1)) { const m = merged[merged.length - 1]; if (c[0] <= m[1]) m[1] = Math.max(m[1], c[1]); else merged.push(c.slice()); }
      const p = api.part(t.part);
      for (const [a, q] of merged) p.sub(5, k === 0 ? Solid.box(a, q, t.cut[0], t.cut[1], z0, ctx.deck.under + 40) : Solid.box(t.cut[0], t.cut[1], a, q, z0, ctx.deck.under + 40));
    }
    for (const [lab, set] of notes) api.check({ id: 'skirtTabFit', step: 'deck', level: 'info', msg: `${lab} glue tab notched around ${[...set].join(', ')} so it slides up into the deck.` });
  },
};
