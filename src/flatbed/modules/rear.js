// modules/rear.js — step/tube bumper, receiver hitch, light pockets, plate bracket, mud flaps.
import { Solid } from '../csg.js';
import { UP, DOWN, PX, NX, PY, polyNormals } from '../seams.js';
import { stockScrew, clamp, plateSpan } from '../kernel.js';
import { ballOnNeck, stadium2, railsRunOut } from '../shapes.js';

export const rearModule = {
  id: 'rear', label: 'Rear end',
  enabled: () => true,
  build(api) {
    const { ctx } = api, d0 = ctx.deck, rr = ctx.r.rear, f = ctx.frm, ds = d0.ds, hc = ctx.mat.holeComp;
    const d = { ...d0, half: d0.fHalf, w: 2 * d0.fHalf }; // floor (service body: inside the compartments)
    const deck = api.part('deck');
    const bw = rr.bumperW == null ? ctx.bumperAutoW : Math.min(+rr.bumperW, d.w);
    let rearFace = d.xR;
    if (rr.bumper === 'step') {
      const dep = 12 * ds, top = Math.max(d.under + 3, d.topZ - 6 * ds);
      deck.add(2, Solid.box(d.xR - dep, d.xR + 0.5, -bw / 2, bw / 2, d.under, top));
      rearFace = d.xR - dep;
      // v0.47.0: on between-rail tabs the whole deck tail hangs off two screws a side, and a knock on the bumper's end tore it at the
      // wheel tub. There the ends rise to deck height and the wall behind them is 5 thick (3D Builds, 3 kg on one end: 0.78 -> 0.86; now the screws set the limit).
      const tubs = ctx.zones.filter((z) => z.needed), yTub = ctx.mnt.seated && ctx.clr.mode === 'tubs' && tubs.length ? Math.min(...tubs.map((z) => z.yIn)) : 0;
      const yMax = d.half - 28; // inboard of every tail light pocket, which must stay open right through
      if (yTub > 24 && bw / 2 > 24) for (const s of [1, -1]) {
        const box = (x0, x1, a, b, z1) => deck.add(2, Solid.box(x0, x1, Math.min(s * a, s * b), Math.max(s * a, s * b), d.under, z1));
        box(d.xR - dep / 2, d.xR + 0.5, 20, Math.min(bw / 2, yMax), d.topZ); box(d.xR, d.xR + 5, 5, Math.min(yTub, yMax), d.topZ - 0.5);
      }
      // v0.56.0: the beads stop either side of the slots the rails run through
      const ye = bw / 2 - 0.5, sy0 = ctx.rail.inside / 2 - ctx.fit - 1, sy1 = ctx.rail.outside / 2 + ctx.fit + 1, slots = railsRunOut(ctx);
      const runs = slots ? [['', -Math.min(sy0, ye), Math.min(sy0, ye)], ...(ye > sy1 + 2 ? [['.R', -ye, -sy1], ['.L', sy1, ye]] : [])] : [['', -ye, ye]];
      for (const [k, ya, yb] of runs) {
        if (top < d.topZ - 1) api.seam({ id: `rear.bumper${k}`, part: 'deck', kind: 'fillet', cls: 'rear', path: [[d.xR, ya, top], [d.xR, yb, top]], n: [UP, NX] });
        api.seam({ id: `rear.bumper.top${k}`, part: 'deck', kind: 'outside', cls: 'rear', path: [[d.xR - dep, ya, top], [d.xR - dep, yb, top]], n: [UP, NX] });
      }
      if (ctx.r.deck.surface === 'diamond') deck.texture({ z: top, pitch: +ctx.r.deck.diaPitch || 3, height: +ctx.r.deck.diaH || 0.4, clip: { x0: d.xR - dep - 1, x1: d.xR + 0.2, y0: -bw / 2 - 1, y1: bw / 2 + 1 } });
      api.feature({ name: 'step bumper', group: 'deck', bb: [d.xR - dep, d.xR, -bw / 2, bw / 2, d.under, top] });
    } else if (rr.bumper === 'tube') {
      const r = 4 * ds, xc = d.xR - 5 * ds, hw = bw / 2, slots = railsRunOut(ctx);
      // [id, tube from, to, strut from, to]: a strut near each end. v0.56.0: where the rails run past the bed the tube is three pieces,
      // the middle one on two struts of its own beside the rails; an end too short for a strut is left off
      const yi = ctx.rail.inside / 2 - ctx.fit, yo = ctx.rail.outside / 2 + ctx.fit, tubes = [], struts = [];
      if (!slots || hw < yi) { tubes.push([-hw, hw]); for (const s of [1, -1]) struts.push([s, 'L R', hw - 10, hw - 4]); }
      else {
        tubes.push([-yi, yi]); for (const s of [1, -1]) struts.push([s, 'ML MR', yi - 7, yi - 1]);
        // a tire cut-out that reaches the deck's rear edge leaves nothing for a strut to stand on there
        const zEnd = ctx.zones.filter((z) => z.needed && z.x0 < d.xR + 2), end = Math.min(hw, ...zEnd.map((z) => z.yIn));
        if (end - yo >= 6) for (const s of [1, -1]) { const y0 = Math.max(Math.min(hw - 10, end - 6), yo); tubes.push(s > 0 ? [yo, hw] : [-hw, -yo]); struts.push([s, 'L R', y0, Math.min(y0 + 6, end)]); }
        else if (hw > yo + 1) api.check({ id: 'tubeEnds', step: 'extras', level: 'info', msg: 'The tube bumper stops between the rails: outside them there is no room at the rear edge to hold its ends. Switch off "Rails run past the bed" for a full-width tube when your rails end under the bed.' });
      }
      for (const [a, b] of tubes) deck.add(2, Solid.cylinder('y', [xc, (a + b) / 2, d.under + r], r, b - a, 20));
      for (const [s, id, a, b] of struts) {
        deck.add(2, Solid.box(xc, d.xR + 0.5, s * a, s * b, d.under, d.under + 2 * r));
        api.seam({ id: `rear.tube.${id.split(' ')[s > 0 ? 0 : 1]}`, part: 'deck', kind: 'fillet', cls: 'rear', path: [[d.xR, Math.min(s * a, s * b), d.under + 2 * r], [d.xR, Math.max(s * a, s * b), d.under + 2 * r]], n: [UP, NX] });
      }
      rearFace = xc - r;
      api.feature({ name: 'tube bumper', group: 'deck', bb: [xc - r, d.xR, -bw / 2, bw / 2, d.under, d.under + 2 * r], round: { axis: 'y', cx: xc, cz: d.under + r, r } });
    }
    if (rr.receiver) {
      const o = 7.5 * ds, inn = 5.1 * ds, L = 14 * ds;
      const x0 = rearFace - 8 * ds;
      deck.add(2, Solid.box(x0, d.xR + 0.5, -o / 2, o / 2, d.under, d.under + o));
      deck.sub(3, Solid.box(x0 - 1, x0 + L, -inn / 2, inn / 2, d.under + (o - inn) / 2, d.under + (o + inn) / 2));
      deck.sub(3, Solid.cylinder('y', [x0 + 3 * ds, 0, d.under + o / 2], (1.6 + hc) / 2, o + 2, 12).tag({ name: 'receiver hitch pin', type: 'through', fastener: 'Ø1.6 pin' }));
      api.feature({ name: 'receiver', group: 'deck', bb: [x0, d.xR, -o / 2, o / 2, d.under, d.under + o] });
      // receiver tube to the bumper (or the rear sill): a U round its sides and top
      api.seam({ id: 'rear.receiver', part: 'deck', kind: 'fillet', cls: 'rear', path: [[rearFace, -o / 2, d.under + 0.4], [rearFace, -o / 2, d.under + o], [rearFace, o / 2, d.under + o], [rearFace, o / 2, d.under + 0.4]], nAt: polyNormals(NX, [PY(-1), UP, PY(1)], false), n: [NX, null] });
    }
    // light pockets in the rear perimeter (a rear skirt or service compartments take them instead)
    const zl = d.plateBot - f.perimH / 2;
    const skirtR = api.anchors.rearSkirt;
    let lightOpt = skirtR ? 'none' : rr.lights;
    if (lightOpt === 'vertical' && api.anchors.svcRearLights) lightOpt = 'none';
    if (lightOpt === 'oval' || lightOpt === 'round' || lightOpt === 'vertical') {
      const inch = ctx.inch, round = lightOpt === 'round';
      if (lightOpt === 'vertical') api.check({ id: 'lightsVert', step: 'extras', level: 'info', msg: 'Vertical tail lights go in the rear compartment ends; with no rear compartments they are oval lights in the rear sill instead.' });
      const lw = (round ? inch(4) : inch(6.5)) * ds, lh = (round ? inch(4) : inch(2.25)) * ds;
      if (f.perimH < lh + 1.6) api.check({ id: 'lightsFit', step: 'extras', level: 'warn', msg: `Perimeter is ${f.perimH} mm tall; ${round ? 'round' : 'oval'} ${lw.toFixed(1)} mm lights need ${(lh + 1.6).toFixed(1)} mm. Use a rear skirt, a deeper perimeter or smaller lights. Not cut.` });
      else for (const s of [1, -1]) {
        const yc = s * (d.half - 4 - lw / 2);
        if (round) deck.sub(3, Solid.cylinder('x', [d.xR + f.perimT / 2, yc, zl], (lw + hc) / 2, f.perimT + 3, 24).tag({ name: 'tail light', type: 'through', fastener: `${lw.toFixed(1)} mm round light` }));
        else deck.sub(3, Solid.prism(stadium2(yc, zl, lw + hc, lh + hc), [], d.xR - 1.5, d.xR + f.perimT + 1.5, 'x'));
      }
      if (f.perimH >= lh + 1.6) api.bom({ kind: 'part', qty: 2, size: round ? `${lw.toFixed(1)} mm round light` : `${lw.toFixed(1)}×${lh.toFixed(1)} mm oval light`, what: 'tail lights (red)' });
    } else if (lightOpt && lightOpt !== 'none') {
      const dia = lightOpt === '3mm2' ? 3.1 : 5.1;
      if ((lightOpt === '5mm2' || lightOpt === 'rect17' || lightOpt === 'rect22') && f.perimH < 6.5) api.check({ id: 'lightsFit', step: 'extras', level: 'warn', msg: `Perimeter is ${f.perimH} mm tall; 5 mm lights need at least 6.5 mm.` });
      for (const s of [1, -1]) {
        if (lightOpt === 'rect17' || lightOpt === 'rect22') {
          const N = lightOpt === 'rect17' ? 17 : 22;
          deck.sub(3, Solid.box(d.xR - 1, d.xR + f.perimT + 1, s * (d.half - 5 - N), s * (d.half - 5), zl - 2.5, zl + 2.5));
        } else for (const off of [8, 15]) deck.sub(3, Solid.cylinder('x', [d.xR + f.perimT / 2, s * (d.half - off), zl], (dia + hc) / 2, f.perimT + 3, 20).tag({ name: 'tail light', type: 'through', fastener: `${dia === 3.1 ? 3 : 5} mm LED` }));
      }
      api.bom({ kind: 'part', qty: lightOpt.startsWith('rect') ? 2 : 4, size: lightOpt === 'rect17' ? '17 mm light' : lightOpt === 'rect22' ? '22 mm light' : `${dia === 3.1 ? 3 : 5} mm LED`, what: 'tail lights (red)' });
    }
    // marker lights: ID dimples across the rear face (the rear skirt carries them when there is one)
    if (rr.markers && !skirtR && f.perimH >= 3) {
      const md = Math.max(2.0, ctx.inch(0.75) * ds);
      for (const y of [-6 * ds, 0, 6 * ds, d.half - 3, -(d.half - 3)]) deck.sub(3, Solid.cylinder('x', [d.xR, y, zl], (md + hc) / 2, 0.8, 12).tag({ name: 'marker light dimple', type: 'recess', fastener: null }));
    }
    // gooseneck ball on the centreline just ahead of the rear axle (v0.3 §4.6)
    if (rr.gooseneck === 'ball' || rr.gooseneck === 'stowed') {
      const inch = ctx.inch, fwd = clamp(+rr.gnFwd || 0, -30, 40), gx = -ctx.wb + fwd, ballD = inch(2.3125) * ds;
      if (fwd < 0) api.check({ id: 'gnBehindAxle', step: 'extras', level: 'warn', msg: `Gooseneck ball is ${(-fwd).toFixed(0)} mm behind the rear axle; real hitches sit over it or a little ahead, never behind.` });
      if (gx < d.xR + 8 || gx > d.xF - 8) api.check({ id: 'gnOff', step: 'extras', level: 'warn', msg: 'Gooseneck ball falls outside the deck; lengthen the rear overhang. Not built.' });
      else {
        if (rr.gooseneck === 'ball') {
          deck.add(2, ballOnNeck(gx, 0, d.topZ, ballD, 4 * ds, 2 * ds));
          { const rN = 2 * ds, ring = [], nat = []; for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; ring.push([gx + rN * Math.cos(a), rN * Math.sin(a), d.topZ]); nat.push([UP, [Math.cos(a), Math.sin(a), 0]]); } api.seam({ id: 'rear.gooseneck', part: 'deck', kind: 'around', cls: 'rear', path: ring, closed: true, nAt: nat, n: [UP, null] }); }
          for (const s of [1, -1]) { // safety-chain loops
            const y = s * (ballD / 2 + 5 * ds), xl = gx - 1, q = 0.8 * ds, hw = 2.5 * ds, ht = 3 * ds;
            deck.add(2, Solid.unionAll([Solid.box(xl - hw - q, xl - hw + q, y - q, y + q, d.topZ - 0.05, d.topZ + ht), Solid.box(xl + hw - q, xl + hw + q, y - q, y + q, d.topZ - 0.05, d.topZ + ht), Solid.box(xl - hw - q, xl + hw + q, y - q, y + q, d.topZ + ht - 2 * q, d.topZ + ht)]));
          }
          if (ctx.skirt && ctx.skirt.integral) api.check({ id: 'gnIntegral', step: 'print', level: 'warn', msg: 'The deck prints top-down with integral skirts, so the raised gooseneck ball needs supports. Use the stowed (flush) ball.' });
        } else {
          const ro = ballD / 2 + 3 * ds;
          deck.sub(3, Solid.cylinder('z', [gx, 0, d.topZ], ro, 0.8, 32).subtract(Solid.cylinder('z', [gx, 0, d.topZ], ro - 0.4, 2, 32)));
          deck.sub(3, Solid.cylinder('z', [gx, 0, d.topZ - 0.5], ballD / 2 * 0.5 + 0.5, 3, 24).tag({ name: 'gooseneck ball (stowed)', type: 'recess', fastener: null }));
        }
        api.feature({ name: 'gooseneck', group: 'deck', bb: [gx - ballD / 2, gx + ballD / 2, -ballD / 2, ballD / 2, d.topZ, d.topZ + (rr.gooseneck === 'ball' ? 2 * ds + ballD : 0.1)] });
        api.dim({ id: 'gn', label: `ball ${fwd >= 0 ? fwd.toFixed(0) + ' ahead of' : (-fwd).toFixed(0) + ' behind'} axle`, a: [-ctx.wb, 0, d.topZ + 12], b: [gx, 0, d.topZ + 12], cls: fwd < 0 ? 'bad' : '' });
      }
    }
    // plate bracket — separate part, glues under the rear edge (a rear skirt carries a plate recess instead)
    if (rr.plate && !skirtR) {
      const ph = (+rr.plateH || 15) + 4, t = 1.6, { w: pwid, yc, crosses, maxW } = plateSpan(ctx); // right of the receiver, inboard of the tires; between the rails when they run past the bed
      if (crosses) api.check({ id: 'plateRail', step: 'extras', level: 'warn', msg: `The plate is too wide to hang between the rails, so its bracket is in the way of the right rail. Make it ${maxW} mm wide or less, or switch off "Rails run past the bed" when your rails end under it.`, fix: { label: `Plate ${maxW} mm wide`, set: { 'rear.plateW': maxW } } });
      const panel = Solid.box(d.xR, d.xR + t, yc - pwid / 2, yc + pwid / 2, d.under - ph, d.under + 0.02);
      const flange = Solid.box(d.xR, d.xR + 10, yc - pwid / 2, yc + pwid / 2, d.under - t, d.under);
      let br = Solid.unionAll([panel, flange]);
      br = br.subtract(Solid.box(d.xR - 1, d.xR + 0.6, yc - pwid / 2 + 2, yc + pwid / 2 - 2, d.under - ph + 2, d.under - 2));
      // v0.36.0 (Next_Level_Roadmap_Spec.md R1.5): printed on its glue flange (it lay on the flange's edge, its panel 8 mm up in the air)
      const p = api.part('plate_bracket', { group: 'rear', ori: 'roofDown', split: 'none', label: 'Plate bracket' });
      p.add(0, br);
      api.seam({ id: 'rear.plate', part: 'plate_bracket', kind: 'fillet', cls: 'rear', path: [[d.xR + t, yc - pwid / 2 + 0.3, d.under - t], [d.xR + t, yc + pwid / 2 - 0.3, d.under - t]], n: [DOWN, PX] });
      api.feature({ name: 'plate bracket', group: 'rear', bb: [d.xR, d.xR + 10, yc - pwid / 2, yc + pwid / 2, d.under - ph, d.under] });
      api.bom({ kind: 'part', qty: 1, size: `${rr.plateW || 30}×${rr.plateH || 15} plate`, what: 'licence plate (print or sticker), CA glue bracket under rear edge' });
    }
    // mud flaps (TPU) behind the rear tires, each held by a separate hanger bolted under the sill
    for (const f of ctx.flaps) {
      if (!f.ok) { api.check({ id: 'flap' + f.name, step: 'extras', level: 'warn', msg: f.msg + ' Not built.' }); continue; }
      const s = f.side, sy = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
      // flap: L-section (vertical panel + rearward tab) along y, bottom corners rounded
      const [ya, yb] = sy(f.yIn, f.yOut);
      const Lsec = [[f.ground, f.xf - f.t], [f.ground, f.xf], [f.zP, f.xf], [f.zP, f.bX1 - f.tabL], [f.zP - f.t, f.bX1 - f.tabL], [f.zP - f.t, f.xf - f.t]]; // (z, x)
      let flap = Solid.prism(Lsec, [], ya, yb, 'y');
      if (f.cornerR > 0.3) {
        const r = f.cornerR, seg = 8, o = [];
        const arc = (cy, cz, a0) => { for (let k = 0; k <= seg; k++) { const a = a0 + (k / seg) * Math.PI / 2; o.push([cy + r * Math.cos(a), cz + r * Math.sin(a)]); } };
        arc(yb - r, f.ground + r, -Math.PI / 2); o.push([yb, f.zP + 1], [ya, f.zP + 1]); arc(ya + r, f.ground + r, Math.PI);
        flap = flap.intersect(Solid.prism(o, [], f.bX1 - f.tabL - 1, f.xf + 1, 'x'));
      }
      const fp = api.part(`mudflap_${f.name}`, { group: 'tpu', ori: 'plateFlat', split: 'none', label: `Mud flap ${f.name}` });
      fp.add(0, flap);
      // hanger: pad on the sill, jog out to the run, run back past the tire, cross bar with the slot
      const z0 = f.zH0, z1 = d.under;
      const parts = [
        Solid.box(f.padX0, f.padX1, ...sy(f.padY0, f.padY1), z0, z1),
        Solid.box(f.padX0, f.padX0 + f.armW, ...sy(f.padY0 + 0.5, f.runY1), z0, z1),
        Solid.box(f.x0, Math.max(f.padX0 + f.armW, f.bX1), ...sy(f.runY0, f.runY1), z0, z1),
        Solid.box(f.bX0, f.bX1, ...sy(f.barY0, f.barY1), z0, z1),
      ];
      let hg = Solid.unionAll(parts);
      const slot = Solid.box(f.bX1 - f.tabL - 0.3, f.bX1 + 0.5, ...sy(f.yIn - f.fit - 0.05, f.yOut + f.fit + 0.05), f.zSlot - f.t / 2 - f.fit, f.zSlot + f.t / 2 + f.fit);
      const hx = (f.padX0 + f.padX1) / 2 + 2, hy = s * ctx.rail.sillY;
      hg = Solid.subtractAll(hg, [slot, Solid.cylinder('z', [hx, hy, (z0 + z1) / 2], (3.2 + hc) / 2, f.hh + 2, 18)]);
      const hp = api.part(`flap_hanger_${f.name}`, { group: 'rear', ori: 'roofDown', split: 'none', label: `Flap hanger ${f.name}` });
      hp.add(0, hg);
      api.seam({ id: `rear.hanger.${f.name}`, part: `flap_hanger_${f.name}`, kind: 'fillet', cls: 'hidden', path: [[f.padX0 + f.armW, ...sy(f.padY1, f.padY1).slice(0, 1), z0 + 0.3], [f.padX0 + f.armW, ...sy(f.padY1, f.padY1).slice(0, 1), z1 - 0.3]], n: [PX, PY(s)] });
      deck.sub(3, Solid.cylinder('z', [hx, hy, d.under + 3.5], (2.5 + hc) / 2, 7, 16).tag({ name: `flap hanger ${f.name} pilot (sill)`, type: 'pilot', fastener: 'M3 self-tapping' })); // pilot hole in the sill
      const screwL = f.hh + 6;
      api.bom({ kind: 'screw', qty: 1, size: 'M3', len: stockScrew(screwL), need: screwL, what: `flap hanger ${f.name} up into the sill (self-tapping), plus CA on the pad`, math: `${f.hh.toFixed(1)} pad + 6 thread = ${screwL.toFixed(2)}` });
      api.feature({ name: 'mud flap', group: 'tpu', bb: [f.bX1 - f.tabL, f.xf, ...sy(f.yIn, f.yOut), f.ground, f.zP] });
      api.feature({ name: 'flap hanger', group: 'rear', bb: [f.x0, f.x1, ...sy(f.padY0, f.barY1), z0, z1], kind: 'under' });
      if (f.ground < 8) api.check({ id: 'flapLow' + f.name, step: 'extras', level: 'warn', msg: `Mud flap ${f.name} is only ${f.ground.toFixed(0)} mm off the ground; scale guidance is 13–18 mm, 8 mm minimum.` });
    }
    if (ctx.flaps.length === 2 && !rr.flapLink && ctx.flaps.every((f) => f.ok)) {
      const [a, b] = ctx.flaps; const dd = Math.max(Math.abs(a.w - b.w), Math.abs(a.h - b.h), Math.abs(a.ground - b.ground));
      if (dd > 2) api.check({ id: 'flapMismatch', step: 'extras', level: 'info', msg: `Left and right mud flaps differ by up to ${dd.toFixed(0)} mm (${a.w.toFixed(0)}×${a.h.toFixed(0)} vs ${b.w.toFixed(0)}×${b.h.toFixed(0)} mm).` });
    }
  },
};
