// modules/dump.js — landscape dump body (v0.3 §5D, fixed body; the working tilt comes later):
// ribbed side walls with a tube top rail and an expanded-metal upper band, a full-height bulkhead with a
// mesh window, a cab shield (separate, reaches over the cab), and rear barn doors on short screws or a filament pin.
// The walls are arch-cut around the wheel tubs and peg into the deck through an inward foot flange.
import { Solid } from '../csg.js';
import { PX, NX, PY } from '../seams.js';
import { clamp } from '../kernel.js';
import { HINGE_SCREWS, hingeBom, hingeKnuckles, hingeR, screwHinge } from '../shapes.js';

function meshHoles(u0, u1, v0, v1, hole, bar) { // square holes in (u, v), kept inside the rectangle
  const out = [], pitch = hole + bar;
  const nu = Math.floor((u1 - u0 - bar) / pitch), nv = Math.floor((v1 - v0 - bar) / pitch);
  if (nu < 1 || nv < 1) return out;
  const ou = (u0 + u1) / 2 - (nu * pitch - bar) / 2, ov = (v0 + v1) / 2 - (nv * pitch - bar) / 2;
  for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const u = ou + a * pitch, v = ov + b * pitch; out.push([[u, v], [u + hole, v], [u + hole, v + hole], [u, v + hole]]); }
  return out;
}

// v0.49.0: the rear doors' thickness (null = Auto)
export function dumpDoor(ctx) {
  const v = ctx.r.dump.doorT, autoT = clamp(4 * ctx.deck.ds, 3, 6);
  return { T: v != null && Number.isFinite(+v) ? clamp(+v, 2, 8) : autoT, autoT };
}

export const dumpModule = {
  id: 'dump', label: 'Dump body',
  enabled: (ctx) => ctx.style === 'dump',
  build(api) {
    const { ctx } = api, d = ctx.deck, dp = ctx.r.dump, fit = ctx.fit, hc = ctx.mat.holeComp, inch = ctx.inch, ds = d.ds;
    const deck = api.part('deck');
    const fh = d.fHalf, wT = Math.max(1.6, 3 * ctx.lineW), xF = d.xF, xR = d.xR, z0 = d.topZ;
    const autoSide = ctx.cab.roofZ - 10 - z0;
    const sideH = dp.sideH == null ? clamp(autoSide, 20, 200) : clamp(+dp.sideH, 15, 220);
    if (dp.sideH == null && autoSide < inch(30)) api.check({ id: 'styleProp', step: 'extras', level: 'info', msg: `Dump sides are only ${autoSide.toFixed(0)} mm (${(autoSide / inch(1)).toFixed(0)} in scale) because the deck sits high. The low deck gives full-height (about 42 in) sides.` });
    const zS = z0 + sideH;
    const bulkH = dp.bulkheadH == null ? clamp(ctx.cab.roofZ + 5 - z0, sideH, 260) : clamp(+dp.bulkheadH, sideH, 280);
    const zB = z0 + bulkH;
    const tubs = api.anchors.tubs || [];
    const railT = inch(2) * ds, ribO = 1.2 * ds;
    // tub envelopes the body must clear (+ fit)
    const tubCut = [];
    for (const t of tubs) {
      if (t.flat) continue;
      const s = t.side;
      if (t.round) { const cx = (t.x0 + t.x1) / 2; tubCut.push(Solid.unionAll([Solid.cylinder('y', [cx, s * 80, t.cz], t.rO + fit, 200, 48), Solid.box(cx - t.rO - fit, cx + t.rO + fit, s * -20, s * 180, z0 - 30, t.cz + 0.01)])); }
      else tubCut.push(Solid.box(t.x0 - fit, t.x1 + fit, s * -20, s * 180, z0 - 30, t.topZ + fit));
    }
    const parts = [], cuts = [], holes = [];
    const freeX = (s, x) => !tubs.some((t) => t.side === s && !t.flat && x > t.x0 - 6 && x < t.x1 + 6);
    for (const s of [1, -1]) {
      const yw0 = s * (fh - wT), yw1 = s * fh, lo = Math.min(yw0, yw1), hi = Math.max(yw0, yw1);
      // wall as a (z, x) prism through y, with the expanded-metal band near the top
      if (dp.upper === 'mesh') { // solid lower wall + expanded-metal band (heavy: folded in last)
        const zm = zS - railT - 0.35 * sideH;
        parts.push(Solid.prism([[z0, xR], [zm + 0.05, xR], [zm + 0.05, xF - wT + 0.02], [z0, xF - wT + 0.02]], [], lo, hi, 'y'));
        const band = Solid.prism([[zm, xR], [zS, xR], [zS, xF - wT + 0.02], [zm, xF - wT + 0.02]], meshHoles(zm + 0.6, zS - railT, xR + 4, xF - wT - 4, 4 * ds, 1.6 * ds), lo, hi, 'y');
        band._heavy = true; parts.push(band);
      } else parts.push(Solid.prism([[z0, xR], [zS, xR], [zS, xF - wT + 0.02], [z0, xF - wT + 0.02]], [], lo, hi, 'y'));
      // tube top rail (outer face flush with the ribs)
      parts.push(Solid.box(xR, xF - wT + 0.02, ...[s * (fh + ribO - railT), s * (fh + ribO)].sort((a, b) => a - b), zS - railT, zS));
      // outboard ribs on 24-in centres
      if (dp.ribs !== false) {
        const pitch = inch(24) * ds, n = Math.max(1, Math.round((xF - xR) / pitch));
        const zRib = dp.upper === 'mesh' ? zS - railT - 0.35 * sideH : zS - railT;
        for (let k = 1; k < n; k++) {
          const x = xR + ((xF - xR) * k) / n; parts.push(Solid.box(x - 1 * ds, x + 1 * ds, ...[s * (fh - 0.05), s * (fh + ribO)].sort((a, b) => a - b), z0, zS - railT + 0.02));
          // stitched fillets both sides of each rib: the classic dump-body look
          for (const [xe, nx] of [[x - 1 * ds, NX], [x + 1 * ds, PX]]) api.seam({ id: `dump.rib${k}.${s > 0 ? 'L' : 'R'}.${nx[0] > 0 ? 'f' : 'r'}`, part: 'dump_body', kind: 'fillet', cls: 'edge', path: [[xe, s * fh, z0 + 1], [xe, s * fh, zRib - 0.5]], n: [PY(s), nx], clip: () => tubs.filter((t) => t.side === s && !t.flat).map((t) => [t.x0 - 3, t.x1 + 3, -999, 999, -999, (t.round ? t.cz + t.rO : t.topZ) + 3]) });
        }
        parts.push(Solid.box(xR, xR + 2 * ds, ...[s * (fh - 0.05), s * (fh + ribO)].sort((a, b) => a - b), z0, zS - railT + 0.02)); // rear corner post
      }
      // inward foot flange + pegs into the deck
      parts.push(Solid.box(xR + 0.3, xF - wT + 0.02, ...[s * (fh - wT - 6), s * (fh - wT + 0.02)].sort((a, b) => a - b), z0, z0 + 1.6));
      for (const fx of [0.15, 0.5, 0.85]) {
        const x = xR + (xF - xR) * fx; if (!freeX(s, x)) continue;
        const y = s * (fh - wT - 3);
        parts.push(Solid.cylinder('z', [x, y, z0 - 1.25 + 0.01], 1.5, 2.52, 16));
        deck.sub(3, Solid.cylinder('z', [x, y, z0 - 1.25], (3 + 2 * fit + hc) / 2, 3.5, 16).tag({ name: 'dump side peg socket', type: 'socket', fastener: 'printed Ø3 peg, glue' }));
      }
    }
    // bulkhead with a mesh window, front foot flange
    const winZ0 = Math.max(z0 + 0.45 * sideH, ctx.cab.winBot), winZ1 = Math.min(zB - 6, ctx.cab.winTop);
    if (winZ1 - winZ0 > 8) {
      parts.push(Solid.prism([[-fh, z0], [fh, z0], [fh, winZ0 + 0.05], [-fh, winZ0 + 0.05]], [], xF - wT, xF, 'x'));
      parts.push(Solid.prism([[-fh, winZ1 - 0.05], [fh, winZ1 - 0.05], [fh, zB], [-fh, zB]], [], xF - wT, xF, 'x'));
      const win = Solid.prism([[-fh, winZ0], [fh, winZ0], [fh, winZ1], [-fh, winZ1]], meshHoles(-0.62 * fh, 0.62 * fh, winZ0, winZ1, 4 * ds, 1.6 * ds), xF - wT, xF, 'x');
      win._heavy = true; parts.push(win);
      api.feature({ name: 'bulkhead window', group: 'body', bb: [xF - wT, xF, -0.62 * fh, 0.62 * fh, winZ0, winZ1], kind: 'hole' });
    } else parts.push(Solid.prism([[-fh, z0], [fh, z0], [fh, zB], [-fh, zB]], [], xF - wT, xF, 'x'));
    parts.push(Solid.box(xF - wT - 6, xF - wT + 0.02, -(fh - wT) - 0.02, fh - wT + 0.02, z0, z0 + 1.6));
    for (const yy of [-0.5, 0.5]) { const y = yy * fh; parts.push(Solid.cylinder('z', [xF - wT - 3, y, z0 - 1.25 + 0.01], 1.5, 2.52, 16)); deck.sub(3, Solid.cylinder('z', [xF - wT - 3, y, z0 - 1.25], (3 + 2 * fit + hc) / 2, 3.5, 16).tag({ name: 'bulkhead peg socket', type: 'socket', fastener: 'printed Ø3 peg, glue' })); }
    for (const s of [1, -1]) parts.push(Solid.box(xF - wT - 3 * ds, xF - wT + 0.02, ...[s * (fh - wT - 3 * ds), s * (fh - wT + 0.02)].sort((a, b) => a - b), z0, zB)); // corner posts
    // rear barn doors: knuckles on the wall ends above the wheel arch
    const doorParts = []; let short = 0; const hinges = []; // the screws of each door, null = on filament
    if (dp.rearDoor !== 'none') {
      const rK0 = hingeR(dp.hinge, ds), pin = 1.75 + fit + hc;
      for (const s of [1, -1]) {
        const yA = fh - wT / 2;
        const rK = rK0, xA = xR - rK - 0.35;
        const above = (reach) => { let zLo = z0 + 1; for (const t of tubs) if (t.side === s && !t.flat) { // knuckles and webs (x from xA − rK to xR + reach) must sit above the arch cut
          const a0 = xA - rK, a1 = xR + reach;
          if (t.round) { const cx = (t.x0 + t.x1) / 2, R2 = t.rO + fit, dxn = cx >= a0 && cx <= a1 ? 0 : Math.min(Math.abs(a0 - cx), Math.abs(a1 - cx)); if (dxn < R2) zLo = Math.max(zLo, t.cz + Math.sqrt(R2 * R2 - dxn * dxn) + 1); }
          else if (a1 > t.x0 - fit && a0 < t.x1 + fit) zLo = Math.max(zLo, t.topZ + fit + 1);
        } return zLo; };
        const zPin = above(0.5), zLo = HINGE_SCREWS[dp.hinge] ? above(4) : zPin; // v0.61.0: the screws' post reaches further in
        if (zS - railT - zPin < 25) { api.check({ id: 'dumpDoor', step: 'extras', level: 'info', msg: 'Rear doors left off: the wheel arch leaves too little wall at the back to hang them.' }); break; }
        const sh = screwHinge(dp.hinge, [xA, s * yA], zLo, zS - 0.5, rK, hc); // v0.61.0
        hinges.push(sh);
        const hk = sh || hingeKnuckles('z', [xA, s * yA, 0], zPin, zS - railT - 1, rK, 5, 0.4, pin);
        const webs = hk.A.map((k) => { const b = k.bbox; return Solid.box(xA, xR + (sh ? 2 : 0.5), ...[s * (yA - (sh ? rK * 0.8 : wT / 2)), s * (yA + wT / 2)].sort((a, b) => a - b), b.mn[2], b.mx[2]); });
        parts.push(...hk.A, ...webs);
        if (sh) { holes.push(...sh.postCuts); parts.push(Solid.box(xR + 0.3, xR + 4, ...[s * (yA - rK * 0.8), s * yA].sort((a, b) => a - b), z0, zS - railT + 0.02)); } // a post inside the wall's end carries the knuckles
        else cuts.push(hk.pin);
        // v0.49.0: the door's cab side is flat, level with the knuckles, and prints on the plate (it used to hang on the round knuckles).
        // The body stands right in front of it, so more thickness goes to the rear.
        const T = dumpDoor(ctx).T, xf = xA + rK, xr = xf - T, zt = zS - 0.5, sorted = (p, q) => p - q;
        // a wheel tub that reaches into the door may take a 0.6 mm bite out of its cab side; past that the door starts above the tub, so it still lies flat
        let zb = z0 + 0.4;
        for (const t of tubs) if (t.side === s && !t.flat && t.x0 - fit < xf - 0.6 && t.x1 + fit > xr) {
          if (!t.round) zb = Math.max(zb, t.topZ + fit); else { const R = t.rO + fit, dx = Math.max(0, (t.x0 + t.x1) / 2 - xf + 0.6); if (dx < R) zb = Math.max(zb, t.cz + Math.sqrt(R * R - dx * dx)); }
        }
        if (zb > z0 + 0.4) short = Math.max(short, zb - z0);
        let door = Solid.box(xr, xf, ...[s * 0.3, s * yA].sort(sorted), zb, zt);
        const zm = zb > z0 + 0.4 ? (zb + zt) / 2 : z0 + (zS - z0) * 0.5;
        door = Solid.unionAll([door, Solid.box(xr - 0.8 * ds, xr + 0.02, ...[s * 3, s * (yA - 3)].sort(sorted), zm - 1.5, zm + 1.5)]); // cross brace
        // room for the body's knuckles; a strip under 2 mm left above or below them goes too
        const notch = hk.clearA.map((k, i) => { // (on screws nothing may hang under the lower one: the door has to lift off)
          const b = k.bbox; return Solid.box(xr - 0.8 * ds - 1, xf + 1, ...[s * (yA - rK - 0.35), s * (yA + 1)].sort(sorted), b.mn[2] - zb < 2 || (sh && i === 0) ? z0 - 1 : b.mn[2], zt - b.mx[2] < 2 ? zS + 1 : b.mx[2]); });
        // square feet under the door's knuckles, only as far out as clears the wall when the door swings
        const out = Math.sqrt((rK + 0.2) ** 2 - rK ** 2), feet = hk.B.map((k) => { const b = k.bbox; return Solid.box(xA, xf, ...[s * (yA - 0.5), s * (yA + out)].sort(sorted), b.mn[2], b.mx[2]); });
        door = Solid.subtractAll(door, [...notch, ...tubCut]);
        if (sh) door = door.subtract(Solid.box(xr - 1, xf + 1, ...[s * (yA - rK - 0.35), s * (yA + 1)].sort(sorted), ...sh.headRoom)); // open above the head
        door = Solid.unionAll([door, ...hk.B, ...feet]);
        if (!sh) door = door.subtract(hk.pin);
        doorParts.push({ s, door, holes: sh ? sh.leafCuts : [] });
      }
      if (doorParts.length && short) api.check({ id: 'dumpDoorTub', step: 'extras', level: 'info', msg: `The rear doors start ${short.toFixed(0)} mm above the deck, over the wheel tubs. More rear overhang gives full-height doors.` });
      hingeBom(api, dp, hinges.slice(0, doorParts.length), 'rear doors', 'body goes');
      const nPin = hinges.slice(0, doorParts.length).filter((h) => !h).length;
      if (nPin) api.bom({ kind: 'part', qty: nPin, size: `1.75 mm filament × ${Math.round(zS - z0)} mm`, what: 'rear door hinge pins' });
    }
    let body = Solid.subtractAll(Solid.unionAll(parts.filter((q) => !q._heavy)), [...cuts, ...tubCut]);
    for (const hv of parts.filter((q) => q._heavy)) body = body.union(Solid.subtractAll(hv, [...cuts, ...tubCut]));
    const bp = api.part('dump_body', { group: 'body', ori: 'up', split: 'x', label: 'Dump body' });
    bp.add(0, body); for (const h of holes) bp.sub(1, h);
    for (const { s, door, holes: hs } of doorParts) { const p = api.part(`door_${s > 0 ? 'L' : 'R'}`, { group: 'body', ori: 'faceDown', split: 'none', label: `Rear door ${s > 0 ? 'L' : 'R'}` }); p.add(0, door); for (const h of hs) p.sub(1, h); }
    api.feature({ name: 'dump body', group: 'body', bb: [xR, xF, -fh - ribO, fh + ribO, z0, zB] });
    // cab shield: a separate canopy that keys behind the bulkhead top and reaches over the cab
    if (dp.shield !== false) {
      const L = dp.shieldLen == null ? inch(12) * ds : clamp(+dp.shieldLen, 5, 120), t = 1.6 * ds;
      const sh = [Solid.box(xF - wT - 4, xF + L, -fh, fh, zB, zB + t)];
      sh.push(Solid.box(xF - wT - fit - 1.6, xF - wT - fit, -(fh - wT - 3 * ds - fit - 0.5), fh - wT - 3 * ds - fit - 0.5, zB - 5, zB + 0.02)); // key behind the bulkhead
      for (const s of [1, -1]) sh.push(Solid.prism([[zB + 0.02, xF + fit], [zB - 0.6 * L, xF + fit], [zB + 0.02, xF + L - 2]], [], ...[s * (fh - 1.6), s * fh].sort((a, b) => a - b), 'y'));
      const sp = api.part('dump_shield', { group: 'body', ori: 'roofDown', split: 'none', label: 'Cab shield', overCab: true });
      sp.add(0, Solid.unionAll(sh));
      api.feature({ name: 'cab shield', group: 'body', bb: [xF - wT - 4, xF + L, -fh, fh, zB - 0.6 * L, zB + t] });
      const gapZ = zB - ctx.cab.roofZ;
      if (gapZ < 0) api.check({ id: 'shieldGap', step: 'cab', level: 'bad', msg: `Cab shield sits ${(-gapZ).toFixed(1)} mm below the cab roof; raise the bulkhead.` });
      else if (gapZ < 3) api.check({ id: 'shieldGap', step: 'cab', level: 'warn', msg: `Cab shield clears the roof by only ${gapZ.toFixed(1)} mm.` });
      else api.check({ id: 'shieldGap', step: 'cab', level: 'ok', msg: `Cab shield ${gapZ.toFixed(1)} mm over the cab roof, reaching ${L.toFixed(0)} mm forward.` });
      if (fh - 1.6 < ctx.cab.w / 2 + 0.5 && L > ctx.cab.gap) api.check({ id: 'shieldGusset', step: 'cab', level: 'warn', msg: 'Cab-shield gussets reach forward inside the cab width; they would hit the cab. Shorten the shield or widen the body.' });
    }
    api.dim({ id: 'dumpH', label: `sides ${sideH.toFixed(0)}`, a: [xF - 20, fh + 10, z0], b: [xF - 20, fh + 10, zS], cls: 'amb' });
    api.check({ id: 'dumpTilt', step: 'extras', level: 'info', msg: 'The dump body is fixed for now; a working manual tilt (rear hinge + prop) is planned for a later version.' });
  },
};
