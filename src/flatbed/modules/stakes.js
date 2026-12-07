// modules/stakes.js — stake pockets, removable stake sides, rub rail, tie-down hooks.
import { Solid } from '../csg.js';
import { PX, NX, PY } from '../seams.js';

export const stakesModule = {
  id: 'stakes', label: 'Sides, stakes, tie-downs',
  enabled: () => true,
  build(api) {
    const { ctx } = api, d0 = ctx.deck, st = ctx.r.stakes, f = ctx.frm, ds = d0.ds;
    const d = { ...d0, half: d0.fHalf, w: 2 * d0.fHalf }; // floor edge (service body: inside the compartments)
    if (ctx.style === 'stake') { api.anchors.pockets = []; return; } // the stake body makes its own pockets and sides
    const deck = api.part('deck');
    const pw = 6 * ds, pd = 5 * ds; // pocket x × y
    const xmems = api.anchors.xmems || [];
    const tubs = api.anchors.tubs || [];
    const rack = api.anchors.rack;
    // v0.6.5: the rear shock openings (plus their wall) take precedence over pockets, hooks and the rub rail
    const shOps = ctx.shk && ctx.shk.need ? ctx.shk.openings : [], shT = ctx.shk ? ctx.shk.wall : 0;
    const breaks = (o, s) => (s > 0 ? o.open.out : o.open.outR);
    const inShock = (s, xa, xb, ya, yb) => shOps.some((o) => (o.side === s || o.side === 0) && xa < o.cut[1] + shT + 0.5 && xb > o.cut[0] - shT - 0.5 && Math.min(ya, yb) < o.cut[3] + shT && Math.max(ya, yb) > o.cut[2] - shT);
    // v0.6.6: where the under-deck clear zone (or a click) took the side or rear wall away, the rub rail and the hooks
    // that hang on it go too (they would float)
    const fcl = ctx.frmClear && ctx.frmClear.on ? ctx.frmClear : null, sideTag = (s) => (s > 0 ? 'L' : 'R');
    const wallGaps = (s) => !fcl || fcl.skirtKeeps() ? [] : [
      ...(fcl.zone && fcl.zone.sides.includes(s) ? [[fcl.zone.x0 - 0.3, d.xF + 2]] : []),
      ...fcl.offM.filter((m) => m.id.startsWith(`perim.${sideTag(s)}.`) || m.id === `perim.front.${sideTag(s)}` || m.id === `perim.rear.${sideTag(s)}`).map((m) => [m.bb[0] - 0.3, m.bb[1] + 0.3]),
    ];
    const rearGaps = () => !fcl || fcl.skirtKeeps() ? [] : fcl.offM.filter((m) => m.id.startsWith('perim.rear.')).map((m) => [m.bb[2] - 0.3, m.bb[3] + 0.3]);
    const xMax = (rack ? rack.x0 : d.xF) - pw / 2 - 4, xMin = d.xR + d.cornerR + pw / 2 + 4;
    const pockets = [];
    if (st.pockets) {
      const pitch = Math.max(12, +st.pitch || 40);
      for (const s of [1, -1]) {
        for (let x = xMax; x >= xMin; x -= pitch) {
          // nudge off cross-members
          let px = x;
          for (const xm of xmems) if (Math.abs(px - xm) < f.xmemW / 2 + pw / 2 + 1) px = xm - (f.xmemW / 2 + pw / 2 + 1.5);
          if (px < xMin) continue;
          if (tubs.some((t) => t.side === s && px > t.x0 - pw && px < t.x1 + pw)) continue;
          const wallIn = ctx.edge.lipSide[s] ? Math.max(f.perimT, ctx.edge.lipW) : f.perimT; // pockets sit just inside the side rail
          const y1 = s * (d.half - wallIn - 0.6), y0 = s * (d.half - wallIn - 0.6 - pd);
          if (inShock(s, px - pw / 2, px + pw / 2, y0, y1)) continue;
          // v0.5.1: a pocket gives way to a cage foot (the foot needs whole deck under its boss)
          if (ctx.cage && ctx.cage.feetW.some((q, k) => { const R = ctx.cage.bosses.fr[k] + 0.6, dx = Math.max(px - pw / 2 - q[0], 0, q[0] - px - pw / 2), dy = Math.max(Math.min(y0, y1) - q[1], 0, q[1] - Math.max(y0, y1)); return Math.hypot(dx, dy) < R; })) continue;
          deck.sub(3, Solid.box(px - pw / 2, px + pw / 2, y0, y1, d.plateBot - 0.5, d.topZ + 1));
          pockets.push({ x: px, s, y0, y1 });
          api.noWeld([px - pw / 2 - 0.3, px + pw / 2 + 0.3, Math.min(y0, y1) - 0.3, Math.max(y0, y1) + 0.3, d.plateBot - 1, d.topZ + 1]);
        }
      }
    }
    api.anchors.pockets = pockets;
    // rub rail (half-round) — added at stage 0 so wheel notches cut it
    const rr = 1 * ds, zr = d.plateBot - f.perimH / 2;
    if (st.rubRail) {
      const L = d.len - 2 * d.cornerR - 2, Lr = d.w - 2 * d.cornerR - 2;
      // a run [a, b] minus the gaps, pieces shorter than 3 mm dropped (no gaps: the single original rod)
      const runs = (a, b, gaps) => { let out = [[a, b]]; for (const [g0, g1] of gaps) out = out.flatMap(([u, v]) => (g1 <= u || g0 >= v ? [[u, v]] : [[u, Math.min(v, g0)], [Math.max(u, g1), v]])); return out.filter(([u, v]) => v - u >= 3); };
      for (const s of [1, -1]) {
        const gaps = [...shOps.filter((o) => breaks(o, s)).map((o) => [o.cut[0] - 0.3, o.cut[1] + 0.3]), ...wallGaps(s)];
        if (!gaps.length) { deck.add(0, Solid.cylinder('x', [(d.xF + d.xR) / 2, s * d.half, zr], rr, L, 12)); continue; }
        for (const [u, v] of runs((d.xF + d.xR) / 2 - L / 2, (d.xF + d.xR) / 2 + L / 2, gaps)) deck.add(0, Solid.cylinder('x', [(u + v) / 2, s * d.half, zr], rr, v - u, 12));
      }
      const rgaps = [...shOps.filter((o) => o.open.rear).map((o) => [o.cut[2] - 0.3, o.cut[3] + 0.3]), ...rearGaps()];
      if (!rgaps.length) deck.add(0, Solid.cylinder('y', [d.xR, 0, zr], rr, Lr, 12));
      else for (const [u, v] of runs(-Lr / 2, Lr / 2, rgaps)) deck.add(0, Solid.cylinder('y', [d.xR, (u + v) / 2, zr], rr, v - u, 12));
    }
    if (st.tiedowns === 'hooks') {
      const pitch = Math.max(30, (+st.pitch || 40) * 1.5);
      for (const s of [1, -1]) for (let x = d.xR + 18; x < d.xF - 18; x += pitch) {
        if (tubs.some((t) => t.side === s && x > t.x0 - 4 && x < t.x1 + 4)) continue;
        if (shOps.some((o) => breaks(o, s) && x - 1.2 * ds < o.cut[1] + shT + 0.5 && x + 1.2 * ds > o.cut[0] - shT - 0.5)) continue;
        if (wallGaps(s).some(([g0, g1]) => x - 1.2 * ds < g1 + 0.5 && x + 1.2 * ds > g0 - 0.5)) continue;
        deck.add(0, Solid.box(x - 1.2 * ds, x + 1.2 * ds, s * (d.half - 0.5), s * (d.half + 2.2 * ds), d.under, d.under + 3 * ds));
      }
    }
    // removable stake sides
    if (st.sides === 'stake' && pockets.length) {
      const fit = ctx.fit, H = Math.max(10, +st.sideH || 30);
      for (const s of [1, -1]) {
        const ps = pockets.filter((p) => p.s === s).sort((a, b) => a.x - b.x);
        if (ps.length < 2) { api.check({ id: 'stakeSide', step: 'extras', level: 'warn', msg: `Stake side ${s > 0 ? 'L' : 'R'} needs at least two stake pockets on that edge; tubs, the rack and cross-members leave room for ${ps.length}. Shorten the pocket pitch or use notch/fenders.` }); continue; }
        const parts = [];
        const yA = Math.min(ps[0].y0, ps[0].y1) + fit, yB = Math.max(ps[0].y0, ps[0].y1) - fit;
        for (const p of ps) parts.push(Solid.box(p.x - pw / 2 + fit, p.x + pw / 2 - fit, yA, yB, d.plateBot - 2, d.topZ + H));
        const xa = ps[0].x - pw / 2 - 3, xb = ps[ps.length - 1].x + pw / 2 + 3;
        const yo = s > 0 ? Math.max(yA, yB) : Math.min(yA, yB), bt = 2 * ds; // boards on the outboard face of the stakes
        const zLow = ctx.edge.lipSide[s] ? d.topZ + ctx.edge.lipH + 0.5 + 2.2 * ds : d.topZ; // boards clear the side rail
        for (const zf of [0.3, 0.62, 0.94]) {
          const zc = Math.max(d.topZ + H * zf, zLow + (zf - 0.3) * (H - (zLow - d.topZ)) / 0.64); parts.push(Solid.box(xa, xb, yo - s * 0.02, yo + s * bt, zc - 2.2 * ds, zc + 2.2 * ds));
          // board to each stake: fillets in the corners beside the stake (the inboard face prints on top)
          for (const p of ps) for (const [x, nx] of [[p.x - pw / 2 + fit, NX], [p.x + pw / 2 - fit, PX]]) api.seam({ id: `side_${s > 0 ? 'L' : 'R'}.p${Math.round(p.x)}.${zf}.${nx[0] > 0 ? 'f' : 'r'}`, part: `side_${s > 0 ? 'L' : 'R'}`, kind: 'fillet', cls: 'edge', path: [[x, yo, zc - 2.2 * ds + 0.3], [x, yo, zc + 2.2 * ds - 0.3]], n: [PY(-s), nx] });
        }
        const side = api.part(`side_${s > 0 ? 'L' : 'R'}`, { group: 'stakes', material: ctx.mat.name, ori: 'side', split: 'x', label: `Stake side ${s > 0 ? 'L' : 'R'}` });
        side.add(0, Solid.unionAll(parts));
        api.feature({ name: 'stake side', group: 'stakes', bb: [xa, xb, Math.min(yA, yo + s * bt), Math.max(yB, yo + s * bt), d.topZ, d.topZ + H] });
      }
    } else if (st.sides === 'stake') api.check({ id: 'stakeNoPockets', step: 'extras', level: 'warn', msg: 'Stake sides need stake pockets; turn pockets on.' });
  },
};
