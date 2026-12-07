// modules/clearance.js — rear-tire clearance: notch, wheel tubs (+ service-body compartments),
// fenders, and the flat deck (framed wheel cut-outs, or a deck high enough to clear the sweep).
// v0.3: each side has its own over-wheel state (ctx.clr.side[s].kind): box / round / fender / frame / notch.
import { Solid } from '../csg.js';
import { UP, PX, NX, PY, polyNormals, avg } from '../seams.js';

export const clearanceModule = {
  id: 'clearance', label: 'Tire clearance',
  enabled: (ctx) => ctx.clr.mode !== 'none' && ctx.style !== 'service', // the service body builds its own compartments
  build(api) {
    const { ctx } = api, d = ctx.deck, c = ctx.clr, wl = c.wall, eg = ctx.edge, rack = ctx.rack;
    const deck = api.part('deck');
    const rackD = ctx.r.rack.on ? +ctx.r.rack.d || 10 : 0;
    const xMaxBox = d.xF - rackD - 2;
    const notchTop = d.topZ + 1 + (eg.lip ? eg.lipH : 0); // the cut also clears the raised side rail
    api.anchors.tubs = [];
    if (c.mode === 'flat' && c.flatHeight === 'clear') api.check({ id: 'flatClear', step: 'clearance', level: 'info', msg: `Flat deck rides over the tires at z ${d.topZ.toFixed(1)} (${(d.topZ - ctx.rail.top).toFixed(0)} mm above the frame). Narrow the deck or reduce up-travel to lower it, or switch to notched edges.` });
    for (const z of ctx.zones) {
      if (!z.needed) continue;
      const s = z.side, sd = c.side[s], kind = sd.kind;
      if (sd.state === 'none') api.check({ id: 'overWheelOff', step: 'clearance', level: 'info', msg: `No over-wheel box on the ${s > 0 ? 'left' : 'right'}: that tire is cleared by ${kind === 'fender' ? 'a fender' : kind === 'frame' ? 'a framed cut-out' : 'a plain cut-out'} at deck height ${d.topZ.toFixed(1)}.` });
      const round = kind === 'fender' || kind === 'round';
      const hx0 = round ? z.axleX - z.rHoop : z.x0, hx1 = round ? z.axleX + z.rHoop : z.x1;
      const yA = s * z.yIn, yB = s * (d.half + 5);
      // notch through the deck structure
      deck.sub(1, Solid.box(hx0, hx1, yA, yB, d.under - 1, notchTop));
      api.feature({ name: 'wheel notch', group: 'clear', bb: [hx0, hx1, Math.min(yA, s * d.half), Math.max(yA, s * d.half), d.under, d.topZ], kind: 'cut', side: s });
      const clipX = Solid.box(d.xR, d.xF, -d.half - 60, d.half + 60, d.under - 5, 400);
      let topZ = d.topZ;
      let frameT = 0;
      if (kind === 'box') {
        topZ = z.zTop + wl;
        if (sd.comps && c.boxH != null) {
          const want = d.topZ + c.boxH;
          if (want < topZ - 0.01) api.check({ id: 'boxH', step: 'clearance', level: 'info', msg: `Box height ${c.boxH} mm is below the tub top; using ${(topZ - d.topZ).toFixed(1)} mm (the tire needs it).` });
          topZ = Math.max(topZ, want);
        }
        const zb = d.plateBot + 0.05; // just above the plate underside: avoids coplanar faces in the union
        const outer = Solid.box(hx0 - wl, hx1 + wl, s * (z.yIn - wl), s * d.half, zb, topZ);
        const cav = Solid.box(hx0, hx1, yA, yB, d.plateBot - 1, z.zTop);
        deck.add(2, outer.subtract(cav).intersect(clipX));
        api.feature({ name: 'wheel tub', group: 'deck', bb: [Math.max(hx0 - wl, d.xR), Math.min(hx1 + wl, d.xF), Math.min(s * (z.yIn - wl), s * d.half), Math.max(s * (z.yIn - wl), s * d.half), d.plateBot, topZ], side: s, overWheel: true });
      } else if (round) {
        const fender = kind === 'fender';
        const rO = z.rHoop + wl, len = (fender ? (ctx.tire.trackHalf + ctx.tire.W / 2 + c.gap + 2) : d.half) - (z.yIn - wl);
        const yc = s * ((z.yIn - wl) + len / 2);
        const cylO = Solid.cylinder('y', [z.axleX, yc, z.cz], rO, len, 40);
        const lowO = Solid.box(z.axleX - rO, z.axleX + rO, s * (z.yIn - wl), s * (z.yIn - wl + len), d.plateBot + 0.05, z.cz);
        const cylI = Solid.cylinder('y', [z.axleX, yc + s * wl, z.cz], z.rHoop, len, 40);
        const lowI = Solid.box(z.axleX - z.rHoop, z.axleX + z.rHoop, yA, s * (z.yIn + len + 5), d.plateBot - 1, z.cz + 0.01);
        let shell = Solid.unionAll([cylO, lowO]).subtract(Solid.unionAll([cylI, lowI]));
        shell = shell.intersect(Solid.box(z.axleX - rO - 1, z.axleX + rO + 1, -400, 400, (fender ? d.topZ - 0.05 : d.plateBot + 0.05), 400));
        if (!fender) shell = shell.intersect(clipX);
        deck.add(2, shell);
        topZ = z.cz + rO;
        api.feature({ name: fender ? 'fender' : 'wheel tub', group: 'deck', bb: [z.axleX - rO, z.axleX + rO, Math.min(s * (z.yIn - wl), s * (z.yIn - wl + len)), Math.max(s * (z.yIn - wl), s * (z.yIn - wl + len)), d.plateBot, topZ], round: { cx: z.axleX, cz: z.cz, r: rO }, side: s, overWheel: true });
        if (fender) api.check({ id: 'fenderSupport', step: 'print', level: 'info', msg: 'Fenders reach past the deck edge, so their outer ends need supports when the deck prints top-up.' });
      } else if (kind === 'frame') {
        // flat deck: C-channel walls around the cut-out restore the stiffness the notch removes
        const t = ctx.frm.perimT, zf0 = d.under + 0.05, zf1 = eg.lip ? d.topZ + eg.lipH : d.topZ - 0.05;
        const yi = z.yIn, clipF = Solid.box(d.xR + 0.05, d.xF - 0.05, -d.half - 60, d.half + 60, d.under - 5, 400);
        const walls = [
          Solid.box(hx1 - 0.05, hx1 + t, s * (yi - t), s * (d.half - 0.05), zf0, zf1),
          Solid.box(hx0 - t, hx0 + 0.05, s * (yi - t), s * (d.half - 0.05), zf0, zf1),
          Solid.box(hx0 - t, hx1 + t, s * (yi - t), s * (yi + 0.05), zf0, zf1),
        ];
        deck.add(2, Solid.unionAll(walls).intersect(clipF));
        frameT = t;
        api.feature({ name: 'wheel-well frame', group: 'deck', bb: [Math.max(hx0 - t, d.xR), Math.min(hx1 + t, d.xF), Math.min(s * (yi - t), s * d.half), Math.max(s * (yi - t), s * d.half), d.under, zf1], side: s, notch: true });
      }
      const tub = { side: s, x0: hx0 - wl, x1: hx1 + wl, yIn: z.yIn - wl, topZ, kind, round, cz: z.cz, rO: round ? z.rHoop + wl : null };
      if (kind !== 'box' && !round) tub.flat = true;
      // service-body compartments either side of the tub (or stand-alone when the over-wheel box is off)
      if (sd.comps) {
        const lone = kind !== 'box';
        let boxTop = topZ;
        if (lone) { boxTop = Math.max(z.zTop + wl, c.boxH != null ? d.topZ + c.boxH : 0); }
        const fwd0 = lone ? hx1 + frameT + 1 : hx1 + wl, aft1 = lone ? hx0 - frameT - 1 : hx0 - wl;
        const segs = [];
        if (c.boxFwd === 'toRack') {
          const end = rack ? (rack.integral ? rack.backAt(boxTop) + 0.05 : rack.backAt(boxTop) - 0.5) : d.xF - 0.3;
          segs.push([fwd0, end]);
        } else if (c.boxFwd !== 'none') segs.push([fwd0, Math.min(fwd0 + c.boxLenFwd, xMaxBox)]);
        if (c.boxAft === 'toRear') segs.push([d.xR + 0.3, aft1]);
        else if (c.boxAft !== 'none') segs.push([Math.max(aft1 - c.boxLenAft, d.xR), aft1]);
        for (const [a, b] of segs) {
          if (b - a < 8) continue;
          deck.add(2, Solid.box(a - 0.02, b + 0.02, s * (z.yIn - wl), s * d.half, d.plateBot + 0.05, boxTop));
          // door panel recesses + handles on the outboard face (one door per ~40 mm unless set)
          if (boxTop - d.topZ > 10) {
            const n = c.boxDoors ?? Math.max(1, Math.round((b - a) / 40)), seg = (b - a) / n;
            for (let k = 0; k < n; k++) {
              const da = a + k * seg + 2.5, db = a + (k + 1) * seg - 2.5;
              if (db - da < 4) continue;
              deck.sub(3, Solid.box(da, db, s * (d.half - 0.5), s * (d.half + 1), d.topZ + 2.5, boxTop - 2.5));
              const hz = boxTop - 6, hx = (da + db) / 2;
              deck.add(4, Solid.box(hx - 3, hx + 3, s * (d.half - 0.6), s * (d.half + 0.9), hz - 0.8, hz + 0.8));
            }
          }
          if (!lone) { tub.x0 = Math.min(tub.x0, a); tub.x1 = Math.max(tub.x1, b); }
          else (tub.lone || (tub.lone = [])).push([a, b, boxTop]);
          api.feature({ name: 'compartment', group: 'deck', bb: [a, b, Math.min(s * (z.yIn - wl), s * d.half), Math.max(s * (z.yIn - wl), s * d.half), d.plateBot, boxTop], side: s });
          if (lone && ctx.r.deck.surface === 'diamond') deck.texture({ z: boxTop, pitch: +ctx.r.deck.diaPitch || 3, height: +ctx.r.deck.diaH || 0.4, clip: { x0: a - 1, x1: b + 1, y0: s > 0 ? 0 : -999, y1: s > 0 ? 999 : 0 } });
        }
      }
      api.anchors.tubs.push(tub);
      // ---- weld seams (v0.4) ----
      const S = s > 0 ? 'L' : 'R', zt = d.topZ, room = 2.2; // a fillet needs deck in front of the face
      if (kind === 'box') {
        const x0 = Math.max(tub.x0, d.xR), x1 = Math.min(tub.x1, d.xF), yi = s * (z.yIn - wl), yo = s * d.half;
        const front = x1 < d.xF - room && !(sd.toRack), rear = x0 > d.xR + room;
        const pts = [], nbs = [];
        if (front) { pts.push([x1, yo, zt]); nbs.push(PX); }
        pts.push([x1, yi, zt], [x0, yi, zt]); nbs.push(PY(-s));
        if (rear) { pts.push([x0, yo, zt]); nbs.push(NX); }
        api.seam({ id: `clr.box.${S}.base`, part: 'deck', kind: 'fillet', cls: 'box', path: pts, nAt: polyNormals(UP, nbs, false), n: [UP, null] });
        // vertical corners and the top outer edges
        for (const [x, nx, y, ny, nm] of [[x1, PX, yi, PY(-s), 'fi'], [x0, NX, yi, PY(-s), 'ri'], [x1, PX, yo, PY(s), 'fo'], [x0, NX, yo, PY(s), 'ro']]) {
          if ((nm[0] === 'f' && !front) || (nm[0] === 'r' && !rear)) continue;
          api.seam({ id: `clr.box.${S}.v${nm}`, part: 'deck', kind: 'outside', cls: 'box', path: [[x, y, zt + 0.3], [x, y, topZ]], n: [nx, ny] });
        }
        const loop = [[x1, yo, topZ], [x1, yi, topZ], [x0, yi, topZ], [x0, yo, topZ]], lnb = [PX, PY(-s), NX, PY(s)];
        api.seam({ id: `clr.box.${S}.top`, part: 'deck', kind: 'outside', cls: 'box', path: s > 0 ? loop : loop.slice().reverse(), closed: true, nAt: polyNormals(UP, s > 0 ? lnb : [lnb[2], lnb[1], lnb[0], lnb[3]], true), n: [UP, null] });
      } else if (round) {
        // hoop to deck at both legs, and the outside bead round the inboard edge of the hoop
        const rO = z.rHoop + wl, yIn = z.yIn - wl, yEnd = kind === 'fender' ? d.half : s * d.half;
        for (const [x, nx, nm] of [[z.axleX + rO, PX, 'f'], [z.axleX - rO, NX, 'r']]) if (x < d.xF - room && x > d.xR + room) api.seam({ id: `clr.hoop.${S}.${nm}`, part: 'deck', kind: 'fillet', cls: 'box', path: [[x, s * yIn, zt], [x, s * Math.min(d.half, Math.abs(yEnd)), zt]], n: [UP, nx] });
        const arc = [], nat = [], segs = 24;
        arc.push([z.axleX + rO, s * yIn, zt + 0.3]); nat.push([PY(-s), PX]);
        for (let k = 0; k <= segs; k++) { const a = (k / segs) * Math.PI; arc.push([z.axleX + rO * Math.cos(a), s * yIn, z.cz + rO * Math.sin(a)]); nat.push([PY(-s), [Math.cos(a), 0, Math.sin(a)]]); }
        arc.push([z.axleX - rO, s * yIn, zt + 0.3]); nat.push([PY(-s), NX]);
        api.seam({ id: `clr.hoop.${S}.edge`, part: 'deck', kind: 'outside', cls: 'box', path: arc, nAt: nat, n: [PY(-s), null] });
      } else if (kind === 'frame' && eg.lip) {
        // framed cut-out walls standing above the deck: fillet round their deck side
        const t = ctx.frm.perimT, yi = s * (z.yIn - t), yo = s * d.half, xa = hx1 + t, xb = hx0 - t;
        const pts = [], nbs = [];
        if (xa < d.xF - room) { pts.push([xa, yo, zt]); nbs.push(PX); }
        pts.push([xa, yi, zt], [xb, yi, zt]); nbs.push(PY(-s));
        if (xb > d.xR + room) { pts.push([xb, yo, zt]); nbs.push(NX); }
        api.seam({ id: `clr.frame.${S}`, part: 'deck', kind: 'fillet', cls: 'edge', path: pts, nAt: polyNormals(UP, nbs, false), n: [UP, null] });
      }
      if (ctx.r.deck.surface === 'diamond' && topZ > d.topZ + 1 && !round) deck.texture({ z: topZ, pitch: +ctx.r.deck.diaPitch || 3, height: +ctx.r.deck.diaH || 0.4, clip: { x0: tub.x0 - 1, x1: tub.x1 + 1, y0: s > 0 ? 0 : -999, y1: s > 0 ? 999 : 0 } });
      if (s > 0 && topZ > d.topZ + 1) api.dim({ id: 'tubH', label: `tub +${(topZ - d.topZ).toFixed(0)}`, a: [(hx0 + hx1) / 2, d.half + 10, d.topZ], b: [(hx0 + hx1) / 2, d.half + 10, topZ], cls: 'amb' });
      if (s > 0 && (c.mode === 'flat' || sd.state === 'none') && !round) api.dim({ id: 'notch', label: `cut-out ${(hx1 - hx0).toFixed(0)}×${(d.half - z.yIn).toFixed(0)}`, a: [hx0, d.half + 10, d.topZ], b: [hx1, d.half + 10, d.topZ], cls: 'amb' });
    }
  },
};
