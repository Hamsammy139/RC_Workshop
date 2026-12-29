// modules/stakebody.js — stake body (v0.3 §5E): stake pockets on 24-in centres, removable slatted side
// sections (≤ 48 in each, more sections as the body grows, never stretched), bottom slats cut around the
// wheel tubs, bolt-on rear posts with swing gates on short screws or a filament pin.
// v0.37.0 (Stake_Body_One_Piece_Sides_Spec.md): stakeBody.sides 'one' = one part per side, its slats running on over the wheel
// tubs; 'sections' = removable lengths.
// v0.43.1: both kinds run their slats to the deck's rear and over the rear posts, where M2 screws tie side and post together (the
// gates still lift off with their hinge pins); sections meet edge to edge, and no side holds a loose bit.
// v0.44.0: a side is one print whatever its length (the slicer cuts it for a small bed); with no headache rack a flat front panel
// joins the two sides at the cab end; the parts interlock: tongues on the slats drop into a groove in each rear post, and the
// panel's ends drop into channels on the front stakes. Everything goes on from above, so one screw a joint locks it.
import { Solid } from '../csg.js';
import { PX, NX, PY } from '../seams.js';
import { clamp } from '../kernel.js';
import { hingeBom, hingeKnuckles, hingeR, screwHinge } from '../shapes.js';

// v0.48.0: the rear gates' thickness, and the width of the upright at each end (yA = the leaf's width, hinge to centre)
export function stakeGate(ctx, yA = Infinity) {
  const sb = ctx.r.stakeBody, ds = ctx.deck.ds, typed = (v) => v != null && Number.isFinite(+v);
  const autoT = clamp(4 * ds, 3, 6), autoW = clamp(5 * ds, 4, 10), T = typed(sb.gateT) ? clamp(+sb.gateT, 2, 8) : autoT, W = typed(sb.gateW) ? clamp(+sb.gateW, 3, 15) : autoW;
  return { T, autoT, W: Math.min(W, Math.max(3, (yA - 3 * ds) / 2 - 2)), autoW };
}

export const stakeBodyModule = {
  id: 'stakeBody', label: 'Stake body',
  enabled: (ctx) => ctx.style === 'stake',
  build(api) {
    const { ctx } = api, d = ctx.deck, sb = ctx.r.stakeBody, f = ctx.frm, fit = ctx.fit, hc = ctx.mat.holeComp, inch = ctx.inch, ds = d.ds;
    const deck = api.part('deck');
    const autoH = ctx.cab.roofZ - 10 - d.topZ;
    const H = sb.h == null ? clamp(autoH, 20, 200) : clamp(+sb.h, 15, 200);
    if (sb.h == null && autoH < inch(30)) api.check({ id: 'styleProp', step: 'extras', level: 'info', msg: `Stake sides are only ${autoH.toFixed(0)} mm (${(autoH / inch(1)).toFixed(0)} in scale) because the deck sits high under the cab roof. The low deck gives full-height (about 42 in) sides.` });
    if (ctx.edge.lip) api.check({ id: 'stakeLip', step: 'extras', level: 'warn', msg: 'The raised side rail runs through the stake sides. Set it to Auto or Off.' });
    const pw = inch(3) * ds, pd = inch(1.5) * ds, pitch = inch(24) * ds, bt = inch(1) * ds;
    const slatH = Math.min(inch(5) * ds, H / (2 * Math.max(1, sb.slats))), nS = clamp(Math.round(+sb.slats || 4), 2, 8);
    const rk = api.anchors.rack, xmems = api.anchors.xmems || [], tubs = api.anchors.tubs || [];
    const postT = 5 * ds, gates = sb.rear !== 'none' && sb.rear !== 'fixed', pin = 1.75 + fit + hc, rK = hingeR(sb.hinge, ds);
    const yoS = d.half - f.perimT - 0.6, xP0 = d.xR + 0.3, xP1 = xP0 + postT, xA = (xP0 + xP1) / 2; // the slats' inner line, the rear posts
    const halfRear = (s) => { const t = tubs.find((q) => q.side === s && !q.flat && q.x0 <= d.xR + postT + 2); return t ? t.yIn - 0.3 : yoS; };
    const gateY = (s) => halfRear(s) - postT - rK - 0.35;
    const gatesFit = gates && gateY(1) >= 20 && gateY(-1) >= 20, lap = (s) => gatesFit && halfRear(s) === yoS; // a post beside a tub stands too far in
    const ties = { 1: [], '-1': [] }, untied = { tub: [], small: [], short: [] }; // the heights of the screws from each side into its rear post
    const xMax = (rk ? rk.x0 : d.xF) - pw / 2 - 3, xOld = d.xR + d.cornerR + pw / 2 + 3, xMin = Math.max(xOld, gates ? xP1 + pw / 2 - fit : -Infinity), xLo = Math.max(xMin, gates ? xP1 + pw / 2 + 0.5 : -Infinity);
    const surf = (t, x) => { // highest tub top under a stake centred at x (null when it is off the tub)
      const xa = x - pw / 2, xb = x + pw / 2;
      if (xb < t.x0 || xa > t.x1) return null;
      if (t.round) { const cx = (t.x0 + t.x1) / 2, r = t.rO, dxn = cx >= xa && cx <= xb ? 0 : Math.min(Math.abs(xa - cx), Math.abs(xb - cx)); return dxn < r ? t.cz + Math.sqrt(r * r - dxn * dxn) : null; }
      return t.flat ? null : t.topZ;
    };
    const pockets = [];
    const wantOne = sb.sides === 'one', MIN_OVER = 4, MIN_SLAT = 2; // v0.37.0: mm the top slat keeps over a tub / the least slat height left
    const END_FREE = 22, END_TRIM = 6, JOINT = 0.4; // v0.43.1: mm a slat may run on past its end stake / give up at an end to fit the bed / between two sections
    const bedL = Math.max(ctx.bed[0], ctx.bed[1]) / (1 + (ctx.mat.shrink || 0) / 100), beadL = ctx.r.weld && ctx.r.weld.on ? 1.5 : 0; // a weld bead beside an end stake sticks out past the slat
    // the side to post screw: M2 through the slat, as deep as the post takes it (no screw on a post or a slat too small for one)
    const lapGap = fit + 0.15, TIE_SLAT = 4, bite = postT - lapGap - 0.8;
    const tieL = [10, 8, 6, 5, 4].find((L) => L - bt - 0.15 <= bite - 0.3), tie = postT >= 4 && tieL && tieL - bt - 0.15 >= 2 ? { L: tieL } : null;
    // v0.44.0 interlocks. t = mm in from the slats' inner line. A tongue on a slat (half widths KEY) slides down a groove in the post
    const cJ = clamp(fit * 0.8, 0.12, 0.4), KEY = [[0, 0.95], [0.6, 0.95], [1.15, 1.5], [2.1, 1.5]], keyed = tie && ds >= 0.9;
    const keys = { 1: [], '-1': [] }, fronts = []; // the tongues' [bottom, top] / each side's front stake, for the front panel
    const plan2 = (pts, s, yRef) => pts.map(([x, t]) => [x, yRef - s * t]); // (x, mm inward) to (x, y)
    const seams = []; // held back until the front panel is settled
    let short = 0; // the side height one piece would need
    // v0.44.0 the front panel, about the front stakes' centre cx: a channel on each stake's inner face (depth D) between a flared rear
    // tongue and a front rib; the panel's tip is thicker at its end, so the sides can't spread. Both parts print flat, no supports.
    const FP = { D: 2.5, back: 5, front: 3.5, in: -2.5, mouth: -1, body: -1.5, post: 5 };
    const frontPanel = () => {
      const no = (why) => { api.check({ id: 'stakeFront', step: 'extras', level: 'info', msg: `No front panel: ${why}` }); return null; };
      if (fronts.length < 2) return null; // a side is missing, and says so itself
      const [a, b] = fronts, cx = a.st.x, H0 = d.topZ + 0.3, zT = d.topZ + H, gap = (H - 1 - nS * slatH) / (nS - 1), Y = Math.abs(a.yIn) - cJ;
      if (ds < 0.8) return no('the stakes are too small for its joints at this detail scale.');
      if (Math.abs(a.st.x - b.st.x) > 0.01 || [a, b].some((o) => !o.st.pocket && o.st.z > H0 + 0.01)) return no('the two sides have no matching stakes at the front.');
      if (xMax - cx > 25 * Math.max(1, ds)) return no('neither side reaches the front of the deck.');
      const zone = [cx - FP.back - 0.5, cx + FP.front + 0.5], hit = (x0, x1) => x1 > zone[0] && x0 < zone[1];
      if (tubs.some((t) => !t.flat && hit(t.x0, t.x1))) return no('the wheel tubs reach the front of the deck.');
      const box = (api.features || []).find((q) => q.group !== 'stakes' && q.bb && q.bb[5] > d.topZ + 1 && hit(q.bb[0], q.bb[1]) && q.bb[2] < Y && q.bb[3] > -Y);
      if (box) return no(`the ${box.name} stands there.`);
      if (ctx.cage && ctx.cage.env && ctx.cage.env.xFront > zone[0]) return no('the cage stands there.');
      const through = bt + Math.abs(a.yOut - a.yIn) + cJ, L = [8, 10, 12, 14, 16, 20].find((q) => q - through >= 3.5), z2 = [zT - slatH / 2, ...(nS > 1 ? [zT - (nS - 1) * (slatH + gap) - slatH / 2] : [])].filter((z) => z > d.topZ + 2);
      for (const o of fronts) {
        const { s, p, yIn, yOut } = o, rib = Math.min(FP.front + cJ + 1.5, o.xb - cx), at = (pts) => Solid.prism(plan2(pts.map(([x, t]) => [cx + x, t]), s, yIn), [], H0, zT, 'z');
        p.add(0, Solid.box(cx - FP.back, cx + rib, Math.min(yIn, yOut), Math.max(yIn, yOut), H0, zT));
        p.add(0, at([[-FP.back, -0.02], [-FP.back, FP.D], [FP.mouth - cJ, FP.D], [FP.in - cJ, 0], [FP.in - cJ, -0.02]]));
        p.add(0, at([[FP.front + cJ, -0.02], [FP.front + cJ, FP.D], [rib, FP.D], [rib, -0.02]]));
        for (const z of z2) p.sub(1, Solid.cylinder('y', [cx + 1.25, (yIn + yOut + s * bt) / 2, z], (2.2 + hc) / 2, through + 2, 20).tag({ name: 'side to front panel screw', type: 'clearance', fastener: `M2×${L} self-tapping into the front panel` }));
      }
      const slip = (cJ * (FP.mouth - FP.in)) / FP.D, xf = cx + FP.front, xb = cx + FP.body, yB = Y - FP.D + cJ - 0.2, solids = []; // yB: where the full-depth body starts, clear of the side's ribs
      for (const s of [1, -1]) {
        solids.push(Solid.prism([[xf, s * Y], [cx + FP.in + slip, s * Y], [cx + FP.mouth + slip, s * (Y - FP.D)], [cx + FP.mouth + slip, s * (yB - 0.5)], [xf, s * (yB - 0.5)]], [], H0, zT, 'z'));
        solids.push(Solid.box(xb, xf, ...[s * yB, s * (yB - FP.post)].sort((p, q) => p - q), H0, zT));
      }
      for (let k = 0; k < nS; k++) { const zt = zT - k * (slatH + gap); solids.push(Solid.box(xf - bt, xf, -yB, yB, Math.max(zt - slatH, H0), zt)); }
      const n = Math.max(1, Math.round((2 * yB) / (pitch * 0.9)) - 1);
      for (let k = 1; k <= n; k++) { const y = -yB + (2 * yB * k) / (n + 1); solids.push(Solid.box(xb, xf, y - pw / 2 + fit, y + pw / 2 - fit, H0, zT)); }
      const p = api.part('stake_front', { group: 'stakes', ori: 'faceDown', split: 'none', label: 'Stake front panel' });
      p.add(0, Solid.unionAll(solids));
      const deep = L - through + 0.6;
      for (const s of [1, -1]) for (const z of z2) p.sub(1, Solid.cylinder('y', [cx + 1.25, s * (Y - deep / 2 + 0.25), z], 0.85, deep + 0.5, 16).tag({ name: 'front panel screw pilot', type: 'pilot', fastener: 'M2 self-tapping' }));
      api.bom({ kind: 'screw', qty: 2 * z2.length, size: 'M2', len: L, need: L, what: 'stake sides to the front panel, from outside through the slats (self-tapping)' });
      api.feature({ name: 'stake front panel', group: 'stakes', bb: [cx + FP.in, xf, -Y, Y, H0, zT] });
      return { x: cx, y: Y, screws: z2, L };
    };
    const wantFront = !rk && sb.front !== 'none' && ds >= 0.8;
    const hitsXmem = (x) => xmems.find((xm) => Math.abs(x - xm) < f.xmemW / 2 + pw / 2 + 1);
    for (const s of [1, -1]) {
      const yo = yoS, y1 = s * yo, y0 = s * (yo - pd);
      const ts = tubs.filter((t) => t.side === s);
      const stakes = [];
      // what the slats have to pass over: the tubs, and over a flat deck's cut-out the tire's own sweep
      const obs = ts.map((t) => { const z = t.flat && ctx.zones.find((q) => q.side === s); return t.flat ? { x0: t.x0, x1: t.x1, topZ: Math.max(d.topZ, z ? z.zTop : 0), round: false } : t; });
      const zTop = d.topZ + H, crown = Math.max(-Infinity, ...obs.map((t) => t.topZ + 0.6));
      let one = wantOne && zTop - crown >= MIN_OVER;
      if (wantOne && !one) short = Math.max(short, Math.ceil(crown + MIN_OVER - d.topZ));
      const xEnd = xP0, xFront = xMax + pw / 2 + 2;
      const gap = (H - 1 - nS * slatH) / (nS - 1);
      const slatOff = (k) => { // where a tub leaves slat k under MIN_SLAT tall: that stretch is left out
        const zl = zTop - k * (slatH + gap) - MIN_SLAT, off = [];
        for (const t of obs) {
          if (zl >= t.topZ + 0.6) continue;
          const cx = (t.x0 + t.x1) / 2, hw = !t.round || zl <= t.cz ? (t.x1 - t.x0) / 2 + 0.6 : Math.sqrt((t.rO + 0.6) ** 2 - (zl - t.cz) ** 2);
          off.push([cx - hw, cx + hw]);
        }
        return off.sort((p, q) => p[0] - q[0]);
      };
      const offs = Array.from({ length: nS }, (_, k) => slatOff(k));
      const pocketAt = (px) => {
        deck.sub(3, Solid.box(px - pw / 2, px + pw / 2, y0, y1, d.plateBot - 0.5, d.topZ + 1));
        stakes.push({ x: px, pocket: true }); pockets.push({ x: px, s, y0, y1 });
      };
      for (let x = xMax; x >= xMin; x -= pitch) {
        let px = x;
        for (const xm of xmems) if (Math.abs(px - xm) < f.xmemW / 2 + pw / 2 + 1) px = xm - (f.xmemW / 2 + pw / 2 + 1.5);
        if (px < xMin) { if (px >= xOld) px = xMin; else continue; } // v0.43.1: moved clear of the rear post, not dropped
        if (ts.some((t) => px > t.x0 - pw && px < t.x1 + pw)) continue;
        pocketAt(px);
      }
      const parted = offs.every((off) => off.length); // v0.43.1: no slat passes over the wheel, so the stretch behind it needs a pocket of its own
      if ((one || parted) && ts.length) { // a stake behind the wheel wherever there is room for one, so the side runs on over it
        const lo = xLo, hi = Math.min(...ts.map((t) => t.x0)) - pw;
        if (!stakes.some((q) => q.x <= hi)) {
          let px = lo;
          for (let k = 0, xm; k < xmems.length && (xm = hitsXmem(px)) != null; k++) px = xm + f.xmemW / 2 + pw / 2 + 1.5;
          if (px <= hi) pocketAt(px);
        }
      }
      // rest stakes standing on the wheel tubs (no pocket), at most a pitch apart
      for (const t of ts) {
        if (t.flat) continue;
        const a = Math.max(t.x0 + pw / 2 + 1, d.xR + pw / 2 + 0.5), b = Math.min(t.x1 - pw / 2 - 1, xMax);
        if (b < a) continue;
        const n = Math.max(1, Math.ceil((b - a) / pitch) + (b - a > 1 ? 1 : 0));
        for (let k = 0; k < n; k++) { const x = n === 1 ? (a + b) / 2 : a + ((b - a) * k) / (n - 1); const z = surf(t, x); if (z != null && z < d.topZ + H - (one ? MIN_OVER : 15)) stakes.push({ x, pocket: false, z: z + 0.3 }); }
      }
      stakes.sort((p, q) => p.x - q.x);
      // v0.43.1: an end the pocket spacing leaves bare gets a stake that stands on the deck: no new pocket, so it suits a deck already printed
      if (stakes.length) for (const rear of [true, false]) {
        const end = stakes[rear ? 0 : stakes.length - 1], px = rear ? xLo : xMax;
        if ((rear ? end.x - pw / 2 - (lap(s) ? xP1 : xEnd) : xFront - end.x - pw / 2) <= END_FREE || Math.abs(end.x - px) < 2 * pw || ts.some((t) => px > t.x0 - pw && px < t.x1 + pw)) continue;
        stakes[rear ? 'unshift' : 'push']({ x: px, pocket: false, z: d.topZ + 0.3, end: true });
      }
      if (!stakes.some((q) => q.pocket)) { api.check({ id: 'stakeSide', step: 'extras', level: 'warn', msg: `Stake side ${s > 0 ? 'L' : 'R'}: no room for a stake pocket on that edge. Not built.` }); continue; }
      const linked = (p, q) => offs.some((off) => !off.some(([c0, c1]) => c1 > p.x && c0 < q.x)); // some slat runs whole from one stake to the next
      // sections ≤ 48 in, each with at least one pocket stake. v0.43.1: never across a tub that parts every slat
      const runs = [];
      for (const st of stakes) { const run = runs[runs.length - 1]; if (run && linked(run[run.length - 1], st)) run.push(st); else runs.push([st]); }
      const groups = [];
      for (const run of runs) {
        if (!run.some((q) => q.pocket)) continue; // nothing holds it to the deck
        const x0s = run[0].x, span = run[run.length - 1].x - x0s + pw + 4;
        const nSec = one ? 1 : Math.max(1, Math.min(run.length, Math.ceil(span / (inch(48) * ds))));
        let gs = Array.from({ length: nSec }, () => []);
        for (const st of run) gs[Math.min(nSec - 1, Math.floor(((st.x - x0s) / Math.max(1e-6, span - pw - 4 + 1e-3)) * nSec))].push(st);
        gs = gs.filter((g) => g.length);
        for (let k = 0; k < gs.length; k++) if (!gs[k].some((q) => q.pocket)) { const j = k + 1 < gs.length ? k + 1 : k - 1; if (j >= 0) { gs[j] = [...gs[j], ...gs[k]].sort((p, q) => p.x - q.x); gs.splice(k, 1); k = -1; } }
        groups.push(...gs);
      }
      const yIn = s > 0 ? y0 + fit : y0 - fit, yOut = s > 0 ? y1 - fit : y1 + fit; // stake faces
      const tubCut = [];
      for (const t of obs) {
        if (t.flat) continue;
        if (t.round) { const cx = (t.x0 + t.x1) / 2; tubCut.push(Solid.unionAll([Solid.cylinder('y', [cx, s * 80, t.cz], t.rO + 0.6, 200, 48), Solid.box(cx - t.rO - 0.6, cx + t.rO + 0.6, s * -20, s * 180, d.topZ - 20, t.cz + 0.01)])); }
        else tubCut.push(Solid.box(t.x0 - 0.6, t.x1 + 0.6, s * -20, s * 180, d.topZ - 20, t.topZ + 0.6));
      }
      groups.forEach((g, gi) => {
        // the slats run to the ends of the side, or to the middle between this section and the next
        const prev = groups[gi - 1], next = groups[gi + 1], mid = (p, q) => (p[p.length - 1].x + q[0].x) / 2;
        let xa = prev ? mid(prev, g) + JOINT / 2 : xEnd, xb = next ? mid(g, next) - JOINT / 2 : xFront, snug = false;
        // a side only just longer than the bed gives up a little at its ends to stay one print (4.1 = the margin older versions kept, else right up to the bed)
        const canA = prev || (lap(s) && tie) ? 0 : clamp(g[0].x - pw / 2 + fit - xa, 0, END_TRIM), canB = next ? 0 : clamp(xb - g[g.length - 1].x - (wantFront ? FP.front + cJ + 1 : pw / 2 - fit), 0, END_TRIM);
        for (const margin of [4.1, 0.2]) {
          const over = xb - xa - (bedL - margin), need = over + 2 * beadL;
          if (need <= 0) break;
          if (canA + canB > 0 && over <= canA + canB) { const q = Math.min(1, need / (canA + canB)); xa += canA * q; xb -= canB * q; snug = true; break; }
        }
        const parts = [];
        for (const st of g) parts.push(Solid.box(st.x - pw / 2 + fit, st.x + pw / 2 - fit, Math.min(yIn, yOut), Math.max(yIn, yOut), st.pocket ? d.plateBot - 2 : st.z, d.topZ + H));
        for (let k = 0; k < nS; k++) { const zt = d.topZ + H - k * (slatH + gap), zb = zt - slatH; parts.push(Solid.box(xa, xb, ...[yOut - s * 0.02, yOut + s * bt].sort((p, q) => p - q), Math.max(zb, d.topZ + 0.4), zt)); }
        // A stretch of slat goes where a tub leaves it too low, and so does one that no stake holds: it would print loose.
        const thin = [], onPost = [];
        for (let k = 0; k < nS; k++) {
          const zt = zTop - k * (slatH + gap), zl = zt - MIN_SLAT, off = offs[k];
          if (!off.length) { onPost.push(k); continue; }
          let a = xa; const loose = [], ends = [...off, [xb + 1, xb + 1]];
          for (const [c0, c1] of ends) { if (c0 > a && !g.some((q) => q.x + pw / 2 - fit > a + 1 && q.x - pw / 2 + fit < c0 - 1 && (q.pocket || q.z < zl))) loose.push([a === xa ? a - 1 : a - 0.01, c0 + 0.01]); a = Math.max(a, c1); }
          if (![...off, ...loose].some(([c0]) => c0 < xP1)) onPost.push(k);
          for (const [c0, c1] of [...off, ...loose]) thin.push(Solid.box(c0, c1, s * -20, s * 180, zt - slatH - 0.01, zt + 0.01));
        }
        let sec = Solid.unionAll(parts);
        // slats to stakes: fillets in the corners beside each stake, slat by slat
        const nmS = `stake_${s > 0 ? 'L' : 'R'}${groups.length > 1 ? gi + 1 : ''}`;
        for (const st of g) for (let k = 0; k < nS; k++) {
          const zt = d.topZ + H - k * (slatH + gap), zb = Math.max(zt - slatH, d.topZ + 0.4);
          for (const [x, nx] of [[st.x - pw / 2 + fit, NX], [st.x + pw / 2 - fit, PX]]) if (!(nx === NX && lap(s) && x - xP1 < 4) && !(snug && (nx === NX ? st === g[0] : st === g[g.length - 1]))) seams.push({ st, id: `${nmS}.s${Math.round(st.x)}.${k}.${nx[0] > 0 ? 'f' : 'r'}`, part: nmS, kind: 'fillet', cls: 'edge', path: [[x, yOut, zb + 0.3], [x, yOut, zt - 0.3]], n: [PY(-s), nx], clip: () => tubCut.length ? (api.anchors.tubs || []).filter((t) => t.side === s && !t.flat).map((t) => [t.x0 - 1, t.x1 + 1, -999, 999, -999, (t.round ? t.cz + t.rO : t.topZ) + 1]) : [] });
        }
        if (tubCut.length) sec = Solid.subtractAll(sec, [...tubCut, ...thin]).union(Solid.unionAll(g.filter((q) => !q.pocket).map((st) => Solid.box(st.x - pw / 2 + fit, st.x + pw / 2 - fit, Math.min(yIn, yOut), Math.max(yIn, yOut), st.z, d.topZ + H)))); // rest stakes keep their feet
        const nm = `stake_${s > 0 ? 'L' : 'R'}${groups.length > 1 ? gi + 1 : ''}`;
        const p = api.part(nm, { group: 'stakes', ori: s > 0 ? 'sideR' : 'side', split: 'none', label: `Stake side ${s > 0 ? 'L' : 'R'}${groups.length > 1 ? ' ' + (gi + 1) : ''}` });
        p.add(0, sec);
        if (!next) fronts.push({ s, p, st: g[g.length - 1], xb, yIn, yOut });
        if (gi === 0 && !lap(s)) { if (gatesFit) untied.tub.push(s); }
        else if (gi === 0) { // the top and the bottom slat that reach the post
          const zs = onPost.map((k) => { const zt = zTop - k * (slatH + gap), zb = Math.max(zt - slatH, d.topZ + 0.4); return zt - zb >= TIE_SLAT ? (zt + zb) / 2 : null; }).filter((z) => z != null && z > d.topZ + 3);
          if (!onPost.length) untied.short.push(s); else if (!tie || !zs.length) untied.small.push(s);
          else if (keyed && zs.length > 1) { // v0.44.0: the lowest slat takes the screw, every slat above it a tongue
            ties[s] = [zs[zs.length - 1]];
            for (const z of zs.slice(0, -1)) {
              const k = onPost.find((q) => Math.abs(zTop - q * (slatH + gap) - slatH / 2 - z) < slatH / 2), zt = zTop - k * (slatH + gap);
              keys[s].push([zt - slatH, zt]);
              p.add(0, Solid.prism(plan2([[xA - KEY[0][1], -0.02], ...KEY.map(([t, w]) => [xA - w, t]), ...KEY.slice().reverse().map(([t, w]) => [xA + w, t]), [xA + KEY[0][1], -0.02]], s, yOut), [], zt - slatH, zt, 'z'));
            }
          } else ties[s] = zs.length > 1 ? [zs[0], zs[zs.length - 1]] : zs;
          for (const z of ties[s]) p.sub(1, Solid.cylinder('y', [xA, yOut + s * bt / 2, z], (2.2 + hc) / 2, bt + 2, 20).tag({ name: 'side to rear post screw', type: 'clearance', fastener: `M2×${tie.L} self-tapping into the rear post` }));
        }
        api.feature({ name: 'stake side', group: 'stakes', bb: [xa, xb, Math.min(yIn, yOut + s * bt), Math.max(yIn, yOut + s * bt), d.topZ, d.topZ + H], side: s });
      });
    }
    if (short) api.check({ id: 'stakeOne', step: 'extras', level: 'info', msg: `One-piece sides need a side height of ${short} mm or more to pass over the wheel tubs. Built in sections.` });
    const front = !rk && sb.front !== 'none' ? frontPanel() : null; // (below 0.8 it says why not)
    for (const sm of seams) { const { st, ...q } = sm; if (front && fronts.some((o) => o.st === st)) { if (q.n[1] === PX) continue; q.path = q.path.map(([, y, z]) => [st.x - FP.back, y, z]); } api.seam(q); }
    api.anchors.pockets = pockets; api.anchors.stakeTies = ties; api.anchors.stakeKeys = keys; api.anchors.stakeFront = front;
    // rear posts + swing gates
    if (gates) {
      let held = null, blocked = null; const hinges = []; // v0.48.0: what limits the gates' thickness
      for (const s of [1, -1]) {
        const yh = halfRear(s), yA = gateY(s);
        if (!gatesFit) { api.check({ id: 'stakeGate', step: 'extras', level: 'info', msg: 'No room for rear gates between the wheel tubs.' }); break; }
        const sh = screwHinge(sb.hinge, [xA, s * yA], d.topZ + 0.4, d.topZ + H, rK, hc); hinges.push(sh); // v0.61.0
        const hk = sh || hingeKnuckles('z', [xA, s * yA, 0], d.topZ + 1, d.topZ + H - 1, rK, 5, 0.4, pin);
        let post = Solid.box(xP0, xP1, ...[s * (yh - postT), s * (yh - (lap(s) ? lapGap : 0))].sort((p, q) => p - q), d.topZ, d.topZ + H);
        const webs = hk.A.map((k) => { const b = k.bbox; return Solid.box(xA - rK * 0.8, xA + rK * 0.8, ...[s * yA, s * (yh - postT + 0.05)].sort((p, q) => p - q), b.mn[2], b.mx[2]); });
        post = Solid.unionAll([post, ...hk.A, ...webs, Solid.cylinder('z', [xA, s * (yh - postT / 2), d.topZ - 1.5 + 0.01], 1.5, 3.02, 16)]); if (!sh) post = post.subtract(hk.pin);
        deck.sub(3, Solid.cylinder('z', [xA, s * (yh - postT / 2), d.topZ - 1.75 + 0.5], (3 + 2 * fit + hc) / 2, 4.5, 16).tag({ name: 'rear post peg socket', type: 'socket', fastener: 'printed Ø3 peg, glue' }));
        if (keys[s].length) { // v0.44.0: open at the top, so the side drops in; it stops above the slat that takes the screw
          const g0 = KEY[1][0] + cJ - cJ * Math.SQRT2, yS = s * (yh - fit), prof = [[-1, KEY[0][1] + cJ], [g0, KEY[0][1] + cJ], [g0 + KEY[2][0] - KEY[1][0], KEY[2][1] + cJ], [KEY[3][0] + 0.25, KEY[2][1] + cJ]];
          post = post.subtract(Solid.prism(plan2([...prof.map(([t, w]) => [xA - w, t]), ...prof.slice().reverse().map(([t, w]) => [xA + w, t])], s, yS), [], Math.min(...keys[s].map((k) => k[0])) - 0.4, d.topZ + H + 1, 'z'));
        }
        const pp = api.part(`rear_post_${s > 0 ? 'L' : 'R'}`, { group: 'stakes', ori: 'up', split: 'none', label: `Rear post ${s > 0 ? 'L' : 'R'}` });
        pp.add(0, post); if (sh) for (const h of sh.postCuts) pp.sub(1, h);
        for (const z of ties[s]) pp.sub(1, Solid.cylinder('y', [xA, s * (yh - lapGap - bite / 2 + 0.25), z], 0.85, bite + 0.5, 16).tag({ name: 'side screw pilot', type: 'pilot', fastener: 'M2 self-tapping' })); // pilot bites: no hole comp
        // gate: a stile at each end, slats, knuckles on the hinge edge. v0.48.0: its cab side is flat, level with the knuckles, and prints on the
        // plate (it used to hang on the round knuckles). It never comes more than 0.8 mm behind the pin, so it opens as far as before; more
        // thickness goes toward the cab. The hinge stile keeps its whole width beside the notches for the post's knuckles.
        // Thickness stops short of what stands on the deck in front of the gate: a wheel tub, or a bed cage's foot.
        const g = stakeGate(ctx, yA), cg = ctx.cage, reach = yA + rK + 0.3;
        const xTub = Math.min(Infinity, ...tubs.filter((t) => t.side === s && !t.flat && t.yIn < reach && t.x1 > xA).map((t) => t.x0)) - 0.5;
        const xFoot = cg && cg.feetW ? Math.min(Infinity, ...cg.feetW.map((q, k) => (Math.abs(q[1]) - cg.bosses.fr[k] < reach ? q[0] - cg.bosses.fr[k] : Infinity))) - 0.5 : Infinity;
        const room = Math.min(xTub, xFoot) - xA, Tmax = Math.max(room, rK) + 0.8 * ds, what = xTub < xFoot ? 'wheel tubs' : "bed cage's rear feet";
        if (room < rK) blocked = what; else if (g.T > Tmax + 1e-9) { g.T = Math.floor(Tmax * 10) / 10; held = { T: g.T, what }; }
        const xf = xA + Math.max(rK, g.T - 0.8 * ds), xr = xf - g.T, sorted = (p, q) => p - q;
        const yC = s * Math.max(0.3, (xf - xA) ** 2 / (4 * yA) + 0.1), zb0 = d.topZ + 0.4, zt0 = d.topZ + H, nIn = rK + 0.35; // yC: a thick, narrow leaf swings past its partner
        const bar = (ya, yb, za, zb) => Solid.box(xr, xf, ...[ya, yb].sort(sorted), za, zb);
        const gp = [bar(yC, yC + s * g.W, zb0, zt0), bar(s * (yA - nIn - g.W), s * yA, zb0, zt0)];
        const gap = (H - 1 - nS * slatH) / (nS - 1);
        for (let k = 0; k < nS; k++) { const zt = d.topZ + H - k * (slatH + gap); gp.push(bar(yC, s * yA, Math.max(zt - slatH, zb0), zt)); }
        const notch = hk.clearA.map((k, i) => { const b = k.bbox; return Solid.box(xr - 1, xf + 1, ...[s * (yA - nIn), s * (yA + 1)].sort(sorted), i ? b.mn[2] : d.topZ, sh || i < hk.clearA.length - 1 ? b.mx[2] : zt0 + 1); });
        const feet = hk.B.map((k) => { const b = k.bbox; return Solid.box(xA, xf, ...[s * (yA - 0.5), s * (yA + rK)].sort(sorted), b.mn[2], b.mx[2]); }); // square to the plate, not a round edge
        let gate = Solid.subtractAll(Solid.unionAll(gp), notch);
        if (sh) gate = gate.subtract(Solid.box(xr - 1, xf + 1, ...[s * (yA - nIn), s * (yA + 1)].sort(sorted), ...sh.headRoom)); // open above the head
        gate = Solid.unionAll([gate, ...hk.B, ...feet]); if (!sh) gate = gate.subtract(hk.pin);
        const gpart = api.part(`gate_${s > 0 ? 'L' : 'R'}`, { group: 'stakes', ori: 'faceDown', split: 'none', label: `Rear gate ${s > 0 ? 'L' : 'R'}` });
        gpart.add(0, gate); if (sh) for (const h of sh.leafCuts) gpart.sub(1, h);
        api.feature({ name: 'rear gate', group: 'stakes', bb: [xr, xf, ...[s * 0.3, s * yh].sort((p, q) => p - q), d.topZ, d.topZ + H], side: s });
      }
      hingeBom(api, sb, hinges, 'rear gates', 'rear posts go');
      if (!hinges[0]) api.bom({ kind: 'part', qty: 2, size: `1.75 mm filament × ${Math.round(H)} mm`, what: 'rear gate hinge pins (pull them to lift the gates off)' });
      if (blocked) api.check({ id: 'stakeGateRoom', step: 'extras', level: 'warn', msg: `The ${blocked} stand against the closed rear gates. Move them forward, or set the rear to Open.` });
      else if (held) api.check({ id: 'stakeGateRoom', step: 'extras', level: 'info', msg: `Rear gates held to ${held.T.toFixed(1)} mm thick: the ${held.what} stand right in front of them.` });
      const nT = ties[1].length + ties[-1].length;
      if (nT) api.bom({ kind: 'screw', qty: nT, size: 'M2', len: tie.L, need: tie.L, what: 'stake sides to the rear posts, from outside through the slats (self-tapping)' });
for (const [why, msg] of [['tub', (w) => `The rear post stands between the wheel tubs, so ${w} can't be screwed to it. More rear overhang moves the posts out to the sides.`], ['small', (w) => `The slats or rear posts are too small for a screw: glue ${w} to the rear post.`], ['short', (w) => `No slat of ${w} reaches the rear post, so nothing ties them together there. Higher sides or more rear overhang can close it.`]]) {
        const w = untied[why]; if (w.length) api.check({ id: `stakeTie_${why}`, step: 'extras', level: 'info', msg: msg(w.length > 1 ? 'the stake sides' : `stake side ${w[0] > 0 ? 'L' : 'R'}`) });
      }
    }
    api.dim({ id: 'stakeH', label: `stake sides ${H.toFixed(0)}`, a: [d.xF - 20, d.half + 10, d.topZ], b: [d.xF - 20, d.half + 10, d.topZ + H], cls: 'amb' });
  },
};
