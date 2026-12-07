// modules/service.js — service (utility) body (v0.3 §5A): left/right compartment modules beside a
// narrowed floor. Front vertical compartment drops below the deck; the over-wheel compartment has a
// radius arch; a rear compartment is built when the overhang leaves room. Modules print inner face down
// and locate on a ledge over the floor edge with pegs and one M3 each. Tailgate on filament-pin hinges.
import { Solid } from '../csg.js';
import { UP, PX, NX, PY, polyNormals } from '../seams.js';
import { stockScrew } from '../kernel.js';
import { archLip, hingeKnuckles, stadium2 } from '../shapes.js';

export const serviceModule = {
  id: 'service', label: 'Service body',
  enabled: (ctx) => ctx.style === 'service' && !!ctx.svc,
  build(api) {
    const { ctx } = api, d = ctx.deck, sv = ctx.svc, c = ctx.clr, wl = c.wall, hc = ctx.mat.holeComp, fit = ctx.fit, inch = ctx.inch, ds = d.ds;
    const deck = api.part('deck');
    const yI = sv.innerY, yO = d.half, top = sv.topZ, fh = d.fHalf;
    const diamond = ctx.r.deck.surface === 'diamond';
    const tex = (z, x0, x1, s) => ({ z, pitch: +ctx.r.deck.diaPitch || 3, height: +ctx.r.deck.diaH || 0.4, clip: { x0, x1, y0: s > 0 ? 0 : -999, y1: s > 0 ? 999 : 0 } });
    const sy = (s, a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
    api.anchors.tubs = [];
    if (yI < sv.saddleOut + 1) api.check({ id: 'svcSaddle', step: 'deck', level: 'bad', msg: `Service compartments reach in to y ${yI.toFixed(1)}, into the rail saddles (out to ${sv.saddleOut.toFixed(1)}). Reduce the compartment depth.` });
    if (sv.clipped) api.check({ id: 'styleProp', step: 'deck', level: 'info', msg: `Compartment top raised to ${top.toFixed(1)} mm: the tire (or the cab beltline) needs it.` });
    if (ctx.heightMode !== 'low') api.check({ id: 'svcHigh', step: 'deck', level: 'info', msg: 'A service body is built for the low deck; with a raised deck the compartments still drop to their bottoms but the floor sits high.' });
    const xEnd = d.xF - 0.3, xBeg = d.xR + 0.3;
    const lights = { rear: false };
    let rearComp = false;
    for (const s of [1, -1]) {
      const z = ctx.zones.find((q) => q.side === s && q.needed);
      const arch = z ? { cx: z.axleX, cz: z.cz, r: z.rHoop } : null;
      const hx0 = arch ? arch.cx - arch.r : null, hx1 = arch ? arch.cx + arch.r : null;
      const adds = [], cuts = [], late = [], seams = [];
      const compBox = (a, b, z0) => Solid.box(a, b, ...sy(s, yI, yO), z0, top);
      const doors = (a, b, z0, vertical) => {
        const L = b - a; if (L < 10 || top - z0 < 14) return;
        const n = vertical && L <= inch(32) * ds ? 1 : Math.max(1, Math.round(L / (inch(24) * ds))), seg = L / n;
        for (let k = 0; k < n; k++) {
          const p0 = a + k * seg + 2.5, p1 = a + (k + 1) * seg - 2.5; if (p1 - p0 < 6) continue;
          if (k) seams.push(a + k * seg);
          cuts.push(Solid.box(p0, p1, ...sy(s, yO - 0.5, yO + 1), z0 + 2.5, top - 2.5));
          const hz = vertical ? (z0 + top) / 2 + 6 : top - 6, hx = vertical ? (k % 2 ? p0 + 4 : p1 - 4) : (p0 + p1) / 2;
          late.push(vertical ? Solid.box(hx - 0.8, hx + 0.8, ...sy(s, yO - 0.6, yO + 0.9), hz - 4, hz + 4) : Solid.box(hx - 3, hx + 3, ...sy(s, yO - 0.6, yO + 0.9), hz - 0.8, hz + 0.8));
        }
      };
      let xMin = xEnd, xMax = xBeg;
      if (arch) {
        // over-wheel compartment: tub shell (cavity = sweep box) + outer skin with the radius arch
        const t0 = Math.max(hx0 - wl, d.xR), t1 = Math.min(hx1 + wl, xEnd);
        const zb = d.under;
        let tubS = Solid.box(t0, t1, ...sy(s, yI, yO), zb, top).subtract(Solid.box(hx0, hx1, ...sy(s, yI + wl, yO + 5), zb - 1, Math.max(z.zTop, arch.cz + arch.r)));
        const skin = Solid.box(t0, t1, ...sy(s, yO - wl, yO), zb, top).subtract(Solid.unionAll([Solid.cylinder('y', [arch.cx, s * (yO - wl / 2), arch.cz], arch.r, wl + 2, 48), Solid.box(arch.cx - arch.r, arch.cx + arch.r, ...sy(s, yO - wl - 1, yO + 1), zb - 1, arch.cz + 0.01)]));
        adds.push(tubS, skin);
        if (c.archStyle === 'flared') adds.push(archLip(arch, s, s * yO, zb, top).intersect(Solid.box(t0, t1, -400, 400, zb - 1, top + 1)));
        xMin = Math.min(xMin, t0); xMax = Math.max(xMax, t1);
        api.feature({ name: 'wheel tub', group: 'body', bb: [t0, t1, ...sy(s, yI, yO), zb, top], side: s, overWheel: true, round: { cx: arch.cx, cz: arch.cz, r: arch.r } });
        // front vertical compartment (drops below the deck to the body line)
        if (xEnd - (hx1 + wl) >= 8) {
          adds.push(compBox(hx1 + wl - 0.02, xEnd, sv.frontBottom));
          doors(hx1 + wl, xEnd, sv.frontBottom, true);
          seams.push(hx1 + wl);
          xMax = xEnd;
          api.feature({ name: 'front compartment', group: 'body', bb: [hx1 + wl, xEnd, ...sy(s, yI, yO), sv.frontBottom, top], side: s });
        }
        // rear vertical compartment, only when the overhang leaves room behind the wheel
        if ((hx0 - wl) - xBeg >= 8) {
          adds.push(compBox(xBeg, hx0 - wl + 0.02, sv.rearBottom));
          doors(xBeg, hx0 - wl, sv.rearBottom, true);
          seams.push(hx0 - wl);
          xMin = xBeg; rearComp = true;
          api.feature({ name: 'rear compartment', group: 'body', bb: [xBeg, hx0 - wl, ...sy(s, yI, yO), sv.rearBottom, top], side: s });
          // vertical tail lights in the rear compartment end
          if (ctx.r.rear.lights === 'vertical') {
            const ow = inch(2.25) * ds, oh = inch(6.5) * ds, rw = inch(4) * ds, yc = s * (yO - Math.max(ow, rw) / 2 - 4);
            const zo = top - 6 - oh / 2, zr = zo - oh / 2 - 3 - rw / 2;
            if (zr - rw / 2 > sv.rearBottom + 2) {
              cuts.push(Solid.prism(stadium2(zo, yc, oh + hc, ow + hc).map((q) => [q[1], q[0]]), [], xBeg - 1, xBeg + 2, 'x'));
              cuts.push(Solid.cylinder('x', [xBeg + 0.5, yc, zr], (rw + hc) / 2, 3, 24));
              lights.rear = true;
            }
          }
        } else api.check({ id: 'noRearComp', step: 'deck', level: 'info', msg: `No rear compartments: the wheel arch runs to the back of the body. A rear overhang of about ${Math.ceil(arch.r + wl + 0.3 + 25)} mm or more makes room for them (now ${d.rearOH.toFixed(0)}).` });
      } else {
        adds.push(compBox(xBeg, xEnd, d.under));
        doors(xBeg, xEnd, d.under, false);
        xMin = xBeg; xMax = xEnd;
      }
      // ledge over the floor edge: 3 pegs + 1 M3 into a boss under the floor
      const zl0 = d.topZ + (diamond ? (+ctx.r.deck.diaH || 0.4) + 0.05 : 0.05), zl1 = zl0 + 1.6;
      const lx0 = Math.max(xMin, d.xR + 1), lx1 = Math.min(xMax, d.xF - 1);
      adds.push(Solid.box(lx0, lx1, ...sy(s, yI - 6, yI + 0.05), zl0, zl1));
      const yp = s * (yI - 3);
      const pegXs = [lx0 + 8, (lx0 + lx1) / 2 + 10, lx1 - 8];
      for (const px of pegXs) {
        adds.push(Solid.cylinder('z', [px, yp, zl0 - 1.25 + 0.01], 1.5, 2.52, 16));
        deck.sub(3, Solid.cylinder('z', [px, yp, d.topZ - 1.25], (3 + 2 * fit + hc) / 2, 3.5, 16).tag({ name: 'compartment peg socket', type: 'socket', fastener: 'printed Ø3 peg, glue' }));
      }
      const sx = (lx0 + lx1) / 2 - 10;
      cuts.push(Solid.cylinder('z', [sx, yp, (zl0 + zl1) / 2], (3.2 + hc) / 2, 4, 16));
      deck.add(2, Solid.cylinder('z', [sx, yp, (d.under + d.plateBot) / 2 + 0.01], 4, d.plateBot - d.under + 0.02, 24).intersect(Solid.box(d.xR, d.xF, -fh + 0.01, fh - 0.01, d.under - 1, d.topZ)));
      deck.sub(3, Solid.cylinder('z', [sx, yp, d.topZ - 5], (2.5 + hc) / 2, 12, 16).tag({ name: 'compartment screw pilot', type: 'pilot', fastener: 'M3 self-tapping' }));
      let mod = Solid.unionAll(adds);
      mod = Solid.subtractAll(mod, cuts);
      if (late.length) mod = Solid.unionAll([mod, ...late]);
      // ladder-rack sockets in the compartment top
      api.anchors.svcTop = api.anchors.svcTop || {};
      api.anchors.svcTop[s] = { x0: xMin, x1: xMax, yC: s * (yI + yO) / 2, top, part: `svc_${s > 0 ? 'L' : 'R'}` };
      // compartment top: outside bead round the outer and end top edges (the inner edge prints on the plate)
      api.seam({ id: `svc.${s > 0 ? 'L' : 'R'}.top`, part: `svc_${s > 0 ? 'L' : 'R'}`, kind: 'outside', cls: 'box', path: [[xMax, s * yI, top], [xMax, s * yO, top], [xMin, s * yO, top], [xMin, s * yI, top]], nAt: polyNormals(UP, [PX, PY(s), NX], false), n: [UP, null] });
      const p = api.part(`svc_${s > 0 ? 'L' : 'R'}`, { group: 'body', material: ctx.mat.name, ori: s > 0 ? 'side' : 'sideR', split: 'x', label: `Service module ${s > 0 ? 'L' : 'R'}`, splitAt: seams });
      p.add(0, mod);
      if (diamond) p.texture(tex(top, xMin - 1, xMax + 1, s));
      api.anchors.tubs.push({ side: s, x0: xMin, x1: xMax, yIn: yI, topZ: top, kind: 'service' });
      const screwL = 1.6 + d.plateT + 6;
      api.bom({ kind: 'screw', qty: 1, size: 'M3', len: stockScrew(screwL), need: screwL, what: `service module ${s > 0 ? 'L' : 'R'}: down through the ledge into the floor boss (self-tapping)`, math: `1.6 ledge + ${d.plateT} plate + 6 thread = ${screwL.toFixed(2)}` });
    }
    if (lights.rear) { api.anchors.svcRearLights = true; api.bom({ kind: 'part', qty: 2, size: 'oval + round light set', what: 'vertical tail lights in the rear compartment ends' }); }
    void rearComp;
    // tailgate on filament-pin hinges along the floor's rear edge
    if (sv.tailgate) {
      // v0.20.0: height and thickness from sv.gate (kernel gateGeom); Auto is the v0.6.9 gate, byte for byte
      const g = sv.gate, H = g.H, rK = 2.2 * ds, pin = 1.75 + fit + hc, gh = g.half;
      const xA = d.xR + rK + 0.1, zA = d.topZ + rK + 0.35, yw = yI - 0.5;
      const hk = hingeKnuckles('y', [xA, 0, zA], -yw, yw, rK, 5, 0.4, pin);
      const blocks = hk.A.map((k) => { const b = k.bbox; return Solid.box(xA - rK, xA + rK, b.mn[1], b.mx[1], d.topZ - 0.05, zA); });
      deck.add(2, Solid.unionAll([...hk.A, ...blocks]));
      deck.sub(3, hk.pin);
      let gate = Solid.box(xA - gh, xA + gh, -yw, yw, zA, zA + H);
      gate = Solid.subtractAll(gate, hk.clearA);
      gate = Solid.unionAll([gate, ...hk.B]);
      gate = gate.subtract(hk.pin);
      const gp = api.part('tailgate', { group: 'body', material: ctx.mat.name, ori: 'faceDown', split: 'none', label: 'Tailgate' });
      gp.add(0, gate);
      api.bom({ kind: 'part', qty: 1, size: `1.75 mm filament × ${Math.round(2 * yw + 2)} mm`, what: 'tailgate hinge pin' });
      api.feature({ name: 'tailgate', group: 'body', bb: [xA - (g.tTyped ? gh : 0.8), xA + (g.tTyped ? gh : 0.8), -yw, yw, d.topZ, zA + H] });
      // v0.20.0: the tailgate's checks (spec §3.4); only for a typed height or thickness, so an Auto gate reports as before
      const over = (zA + H) - top;
      if (g.typed && over > 0.05) api.check({ id: 'svcGateOver', step: 'deck', level: 'info', msg: `The tailgate rises ${over.toFixed(1)} mm above the compartment tops.`, fix: { label: 'Flush with the compartment tops', set: { 'svc.gateH': +(g.room - 0.5).toFixed(1) } } });
      if (g.clamped) api.check({ id: 'svcGateClamp', step: 'deck', level: 'info', msg: `Tailgate height held to ${g.top.toFixed(1)} mm above the floor (it can be ${g.min.toFixed(1)}–${g.max.toFixed(1)} on this body).` });
      if (g.tClamped) api.check({ id: 'svcGateTClamp', step: 'deck', level: 'info', msg: `Tailgate thickness held to ${g.T.toFixed(1)} mm: the hinge knuckles (Ø${(2 * rK).toFixed(1)}) must stay wider than the gate.` });
      // taller than 18 × its thickness: offer the thickness that keeps that ratio, or the thickest the hinge allows
      const tNeed = Math.min(Math.ceil((H / 18) * 10) / 10, Math.floor(g.tMax * 10) / 10);
      if ((g.typed || g.tTyped) && H > 18 * 2 * gh + 1e-9) api.check({ id: 'svcGateThin', step: 'deck', level: 'info', msg: `A ${H.toFixed(0)} mm tall, ${(2 * gh).toFixed(1)} mm thick tailgate may flex.${tNeed < H / 18 ? ` The hinge allows up to ${tNeed.toFixed(1)} mm; a lower gate flexes less.` : ''}`, fix: tNeed > 2 * gh + 0.05 ? { label: `Thicken to ${tNeed.toFixed(1)} mm`, set: { 'svc.gateT': tNeed } } : undefined });
    }
    api.dim({ id: 'svcTop', label: `compartments +${(top - d.topZ).toFixed(0)}`, a: [d.xF - 4, yO + 10, d.topZ], b: [d.xF - 4, yO + 10, top], cls: 'amb' });
    api.dim({ id: 'svcFloor', label: `floor ${(2 * fh).toFixed(0)}`, a: [d.xR - 14, -fh, d.topZ], b: [d.xR - 14, fh, d.topZ], cls: 'sig' });
  },
};
