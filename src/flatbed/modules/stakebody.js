// modules/stakebody.js — stake body (v0.3 §5E): stake pockets on 24-in centres, removable slatted side
// sections (≤ 48 in each, more sections as the body grows, never stretched), bottom slats cut around the
// wheel tubs, bolt-on rear posts with swing gates on filament-pin hinges.
import { Solid } from '../csg.js';
import { PX, NX, PY } from '../seams.js';
import { clamp } from '../kernel.js';
import { hingeKnuckles } from '../shapes.js';

export const stakeBodyModule = {
  id: 'stakeBody', label: 'Stake body',
  enabled: (ctx) => ctx.style === 'stake',
  build(api) {
    const { ctx } = api, d = ctx.deck, sb = ctx.r.stakeBody, f = ctx.frm, fit = ctx.fit, hc = ctx.mat.holeComp, inch = ctx.inch, ds = d.ds;
    const deck = api.part('deck');
    const autoH = ctx.cab.roofZ - 10 - d.topZ;
    const H = sb.h == null ? clamp(autoH, 20, 200) : clamp(+sb.h, 15, 200);
    if (sb.h == null && autoH < inch(30)) api.check({ id: 'styleProp', step: 'extras', level: 'info', msg: `Stake sides are only ${autoH.toFixed(0)} mm (${(autoH / inch(1)).toFixed(0)} in scale) because the deck sits high under the cab roof. The low deck gives full-height (about 42 in) sides.` });
    const pw = inch(3) * ds, pd = inch(1.5) * ds, pitch = inch(24) * ds, bt = inch(1) * ds;
    const slatH = Math.min(inch(5) * ds, H / (2 * Math.max(1, sb.slats))), nS = clamp(Math.round(+sb.slats || 4), 2, 8);
    const rk = api.anchors.rack, xmems = api.anchors.xmems || [], tubs = api.anchors.tubs || [];
    const postT = 5 * ds, gates = sb.rear !== 'none' && sb.rear !== 'fixed';
    const xMax = (rk ? rk.x0 : d.xF) - pw / 2 - 3, xMin = d.xR + d.cornerR + pw / 2 + 3 + (gates ? 0 : 0);
    const surf = (t, x) => { // highest tub top under a stake centred at x (null when it is off the tub)
      const xa = x - pw / 2, xb = x + pw / 2;
      if (xb < t.x0 || xa > t.x1) return null;
      if (t.round) { const cx = (t.x0 + t.x1) / 2, r = t.rO, dxn = cx >= xa && cx <= xb ? 0 : Math.min(Math.abs(xa - cx), Math.abs(xb - cx)); return dxn < r ? t.cz + Math.sqrt(r * r - dxn * dxn) : null; }
      return t.flat ? null : t.topZ;
    };
    const pockets = [];
    for (const s of [1, -1]) {
      const yo = d.half - f.perimT - 0.6, y1 = s * yo, y0 = s * (yo - pd);
      const ts = tubs.filter((t) => t.side === s);
      const stakes = [];
      for (let x = xMax; x >= xMin; x -= pitch) {
        let px = x;
        for (const xm of xmems) if (Math.abs(px - xm) < f.xmemW / 2 + pw / 2 + 1) px = xm - (f.xmemW / 2 + pw / 2 + 1.5);
        if (px < xMin) continue;
        if (ts.some((t) => px > t.x0 - pw && px < t.x1 + pw)) continue;
        deck.sub(3, Solid.box(px - pw / 2, px + pw / 2, y0, y1, d.plateBot - 0.5, d.topZ + 1));
        stakes.push({ x: px, pocket: true }); pockets.push({ x: px, s, y0, y1 });
      }
      // rest stakes standing on the wheel tubs (no pocket), at most a pitch apart
      for (const t of ts) {
        if (t.flat) continue;
        const a = Math.max(t.x0 + pw / 2 + 1, d.xR + pw / 2 + 0.5), b = Math.min(t.x1 - pw / 2 - 1, xMax);
        if (b < a) continue;
        const n = Math.max(1, Math.ceil((b - a) / pitch) + (b - a > 1 ? 1 : 0));
        for (let k = 0; k < n; k++) { const x = n === 1 ? (a + b) / 2 : a + ((b - a) * k) / (n - 1); const z = surf(t, x); if (z != null && z < d.topZ + H - 15) stakes.push({ x, pocket: false, z: z + 0.3 }); }
      }
      stakes.sort((p, q) => p.x - q.x);
      if (!stakes.some((q) => q.pocket)) { api.check({ id: 'stakeSide', step: 'extras', level: 'warn', msg: `Stake side ${s > 0 ? 'L' : 'R'}: no room for a stake pocket on that edge. Not built.` }); continue; }
      // sections ≤ 48 in, each with at least one pocket stake
      const span = stakes[stakes.length - 1].x - stakes[0].x + pw + 4;
      const nSec = Math.max(1, Math.min(stakes.length, Math.ceil(span / (inch(48) * ds))));
      let groups = [];
      for (let k = 0; k < nSec; k++) groups.push([]);
      const x0s = stakes[0].x;
      for (const st of stakes) groups[Math.min(nSec - 1, Math.floor(((st.x - x0s) / Math.max(1e-6, span - pw - 4 + 1e-3)) * nSec))].push(st);
      groups = groups.filter((g) => g.length);
      for (let k = 0; k < groups.length; k++) if (!groups[k].some((q) => q.pocket)) { const j = k + 1 < groups.length ? k + 1 : k - 1; if (j >= 0) { groups[j] = [...groups[j], ...groups[k]].sort((p, q) => p.x - q.x); groups.splice(k, 1); k = -1; } }
      const yIn = s > 0 ? y0 + fit : y0 - fit, yOut = s > 0 ? y1 - fit : y1 + fit; // stake faces
      const tubCut = [];
      for (const t of ts) {
        if (t.flat) continue;
        if (t.round) { const cx = (t.x0 + t.x1) / 2; tubCut.push(Solid.unionAll([Solid.cylinder('y', [cx, s * 80, t.cz], t.rO + 0.6, 200, 48), Solid.box(cx - t.rO - 0.6, cx + t.rO + 0.6, s * -20, s * 180, d.topZ - 20, t.cz + 0.01)])); }
        else tubCut.push(Solid.box(t.x0 - 0.6, t.x1 + 0.6, s * -20, s * 180, d.topZ - 20, t.topZ + 0.6));
      }
      groups.forEach((g, gi) => {
        const parts = [];
        for (const st of g) parts.push(Solid.box(st.x - pw / 2 + fit, st.x + pw / 2 - fit, Math.min(yIn, yOut), Math.max(yIn, yOut), st.pocket ? d.plateBot - 2 : st.z, d.topZ + H));
        const xa = Math.max(d.xR + 0.3, g[0].x - pw / 2 - 2), xb = Math.min(xMax + pw / 2 + 2, g[g.length - 1].x + pw / 2 + 2);
        const gap = (H - 1 - nS * slatH) / (nS - 1);
        for (let k = 0; k < nS; k++) { const zt = d.topZ + H - k * (slatH + gap), zb = zt - slatH; parts.push(Solid.box(xa, xb, ...[yOut - s * 0.02, yOut + s * bt].sort((p, q) => p - q), Math.max(zb, d.topZ + 0.4), zt)); }
        let sec = Solid.unionAll(parts);
        // slats to stakes: fillets in the corners beside each stake, slat by slat
        const nmS = `stake_${s > 0 ? 'L' : 'R'}${groups.length > 1 ? gi + 1 : ''}`;
        for (const st of g) for (let k = 0; k < nS; k++) {
          const zt = d.topZ + H - k * (slatH + gap), zb = Math.max(zt - slatH, d.topZ + 0.4);
          for (const [x, nx] of [[st.x - pw / 2 + fit, NX], [st.x + pw / 2 - fit, PX]]) api.seam({ id: `${nmS}.s${Math.round(st.x)}.${k}.${nx[0] > 0 ? 'f' : 'r'}`, part: nmS, kind: 'fillet', cls: 'edge', path: [[x, yOut, zb + 0.3], [x, yOut, zt - 0.3]], n: [PY(-s), nx], clip: () => tubCut.length ? (api.anchors.tubs || []).filter((t) => t.side === s && !t.flat).map((t) => [t.x0 - 1, t.x1 + 1, -999, 999, -999, (t.round ? t.cz + t.rO : t.topZ) + 1]) : [] });
        }
        if (tubCut.length) sec = Solid.subtractAll(sec, tubCut).union(Solid.unionAll(g.filter((q) => !q.pocket).map((st) => Solid.box(st.x - pw / 2 + fit, st.x + pw / 2 - fit, Math.min(yIn, yOut), Math.max(yIn, yOut), st.z, d.topZ + H)))); // rest stakes keep their feet
        const nm = `stake_${s > 0 ? 'L' : 'R'}${groups.length > 1 ? gi + 1 : ''}`;
        const p = api.part(nm, { group: 'stakes', material: ctx.mat.name, ori: s > 0 ? 'sideR' : 'side', split: 'x', label: `Stake side ${s > 0 ? 'L' : 'R'}${groups.length > 1 ? ' ' + (gi + 1) : ''}`, splitAt: g.map((q) => q.x) });
        p.add(0, sec);
        api.feature({ name: 'stake side', group: 'stakes', bb: [xa, xb, Math.min(yIn, yOut + s * bt), Math.max(yIn, yOut + s * bt), d.topZ, d.topZ + H], side: s });
      });
    }
    api.anchors.pockets = pockets;
    // rear posts + swing gates
    if (gates) {
      const rK = 2.2 * ds, pin = 1.75 + fit + hc;
      const halfRear = (s) => { const t = tubs.find((q) => q.side === s && !q.flat && q.x0 <= d.xR + postT + 2); return t ? t.yIn - 0.3 : d.half - f.perimT - 0.6; };
      for (const s of [1, -1]) {
        const yh = halfRear(s), xP0 = d.xR + 0.3, xP1 = xP0 + postT, xA = (xP0 + xP1) / 2;
        const yA = yh - postT - rK - 0.35;
        if (yA < 20) { api.check({ id: 'stakeGate', step: 'extras', level: 'info', msg: 'No room for rear gates between the wheel tubs.' }); break; }
        const hk = hingeKnuckles('z', [xA, s * yA, 0], d.topZ + 1, d.topZ + H - 1, rK, 5, 0.4, pin);
        let post = Solid.box(xP0, xP1, ...[s * (yh - postT), s * yh].sort((p, q) => p - q), d.topZ, d.topZ + H);
        const webs = hk.A.map((k) => { const b = k.bbox; return Solid.box(xA - rK * 0.8, xA + rK * 0.8, ...[s * yA, s * (yh - postT + 0.05)].sort((p, q) => p - q), b.mn[2], b.mx[2]); });
        post = Solid.unionAll([post, ...hk.A, ...webs, Solid.cylinder('z', [xA, s * (yh - postT / 2), d.topZ - 1.5 + 0.01], 1.5, 3.02, 16)]).subtract(hk.pin);
        deck.sub(3, Solid.cylinder('z', [xA, s * (yh - postT / 2), d.topZ - 1.75 + 0.5], (3 + 2 * fit + hc) / 2, 4.5, 16).tag({ name: 'rear post peg socket', type: 'socket', fastener: 'printed Ø3 peg, glue' }));
        const pp = api.part(`rear_post_${s > 0 ? 'L' : 'R'}`, { group: 'stakes', material: ctx.mat.name, ori: 'up', split: 'none', label: `Rear post ${s > 0 ? 'L' : 'R'}` });
        pp.add(0, post);
        // gate: stile at the centre, slats, knuckles on the hinge edge
        const gp = [Solid.box(xA - 0.8 * ds, xA + 0.8 * ds, ...[s * 0.3, s * (0.3 + 3 * ds)].sort((p, q) => p - q), d.topZ + 0.4, d.topZ + H)];
        const gap = (H - 1 - nS * slatH) / (nS - 1);
        for (let k = 0; k < nS; k++) { const zt = d.topZ + H - k * (slatH + gap); gp.push(Solid.box(xA - 0.8 * ds, xA + 0.8 * ds, ...[s * 0.3, s * yA].sort((p, q) => p - q), Math.max(zt - slatH, d.topZ + 0.4), zt)); }
        gp.push(Solid.box(xA - 0.8 * ds, xA + 0.8 * ds, ...[s * (yA - 3 * ds), s * yA].sort((p, q) => p - q), d.topZ + 0.4, d.topZ + H));
        let gate = Solid.subtractAll(Solid.unionAll(gp), hk.clearA);
        gate = Solid.unionAll([gate, ...hk.B]).subtract(hk.pin);
        const gpart = api.part(`gate_${s > 0 ? 'L' : 'R'}`, { group: 'stakes', material: ctx.mat.name, ori: 'faceDown', split: 'none', label: `Rear gate ${s > 0 ? 'L' : 'R'}` });
        gpart.add(0, gate);
        api.feature({ name: 'rear gate', group: 'stakes', bb: [xA - 0.8, xA + 0.8, ...[s * 0.3, s * yh].sort((p, q) => p - q), d.topZ, d.topZ + H], side: s });
      }
      api.bom({ kind: 'part', qty: 2, size: `1.75 mm filament × ${Math.round(H)} mm`, what: 'rear gate hinge pins' });
    }
    api.dim({ id: 'stakeH', label: `stake sides ${H.toFixed(0)}`, a: [d.xF - 20, d.half + 10, d.topZ], b: [d.xF - 20, d.half + 10, d.topZ + H], cls: 'amb' });
  },
};
