// modules/cage.js — v0.5 bed cage: swept round tubes over a tube graph (src/cage.js), ball joints, bolt-down feet.
// The cage is its own part (prints standing on its front hoop); each foot takes one M3 up through the deck.
import { Solid, checkWatertight } from '../csg.js';
import { lathe } from '../shapes.js';
import { V3 } from '../cage.js';
import { cageIssues, cageGeom, stockScrew } from '../kernel.js';
import { CAGE_LABELS, CAGE_FOOT, CAGE_JOINT } from '../cage.js';

const { sub, add, mul, dot, len, nrm, cross } = V3;

// Closed tube along a polyline: rings in the mitre plane at each vertex (radius scaled so the section stays round),
// frames carried along by parallel transport, flat end caps. Built face by face: watertight by construction.
export function sweepTube(pts, r, n = 14) {
  const P = [pts[0]];
  for (let i = 1; i < pts.length; i++) if (len(sub(pts[i], P[P.length - 1])) > 1e-3) P.push(pts[i]);
  if (P.length < 2) return new Solid();
  const m = P.length, S = [];
  for (let i = 0; i < m - 1; i++) S.push(nrm(sub(P[i + 1], P[i])));
  // one frame per segment, carried along by parallel transport (minimal twist)
  const F = [];
  let N = Math.abs(S[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  for (let j = 0; j < m - 1; j++) {
    N = sub(N, mul(S[j], dot(N, S[j])));
    if (len(N) < 1e-9) N = Math.abs(S[j][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], N = sub(N, mul(S[j], dot(N, S[j])));
    N = nrm(N); F.push([N, nrm(cross(S[j], N))]);
  }
  const rings = [];
  for (let i = 0; i < m; i++) {
    const j = Math.min(i, m - 2) - (i === m - 1 ? 0 : 0), seg = i === 0 ? 0 : i - 1; // incoming segment (outgoing at the start)
    const [Nf, Bf] = F[seg], s0 = S[seg];
    const T = i === 0 || i === m - 1 ? s0 : nrm(add(S[i - 1], S[i])); // mitre plane normal at a bend
    const den = dot(s0, T), ring = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, dir = add(mul(Nf, Math.cos(a)), mul(Bf, Math.sin(a)));
      let q = add(P[i], mul(dir, r));
      if (i > 0 && i < m - 1) q = sub(q, mul(s0, (r * dot(dir, T)) / den)); // slide along the incoming axis onto the mitre plane
      ring.push(q);
    }
    void j; rings.push(ring);
  }
  const faces = [rings[0].slice().reverse(), rings[m - 1].slice()];
  for (let i = 0; i < m - 1; i++) for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n, a = rings[i][k], b = rings[i][k2], c = rings[i + 1][k2], d = rings[i + 1][k];
    faces.push([a, b, c], [a, c, d]);
  }
  return Solid.fromFaces(faces);
}

export function ball(c, r, n = 14) {
  const prof = []; const st = 7;
  for (let i = 0; i <= st; i++) { const a = -Math.PI / 2 + (Math.PI * i) / st; prof.push([i === 0 || i === st ? 0 : r * Math.cos(a), c[2] + r * Math.sin(a)]); }
  return lathe(c[0], c[1], prof, n);
}

export const cageModule = {
  id: 'cage', label: 'Bed cage',
  enabled: (ctx) => !!ctx.cage,
  build(api) {
    const { ctx } = api;
    // a crossbox (placed by the toolbox module, behind the rack and its tabs) moves the cage back behind it
    const cross = (api.features || []).filter((f) => f.name === 'crossbox' && f.bb[5] > ctx.deck.topZ + 0.5 && f.bb[1] > ctx.cage.env.xFront - ctx.cage.p.L);
    if (cross.length) {
      const env0 = ctx.cage.env, front = Math.min(...cross.map((f) => f.bb[0])) - (env0.footR + 1);
      if (front < env0.xFront - 0.01) {
        const env = { ...env0, xFront: front, maxL: Math.max(30, front - env0.xRear) }; env.L = Math.min(env.L, env.maxL);
        ctx.cageEnv = env; ctx.cage = cageGeom(ctx, ctx.r);
        api.check({ id: 'cageBehindBox', step: 'cage', level: 'info', msg: `The cage stands behind the crossbox (front feet at x ${front.toFixed(0)}).` });
      }
    }
    const cg = ctx.cage, p = cg.p, G = cg.G, d = ctx.deck, W = cg.W, hc = ctx.mat.holeComp;
    const mat = ctx.r.cage.material === 'inherit' ? ctx.mat.name : ctx.r.cage.material;
    const part = api.part('cage', { group: 'cage', material: mat, ori: 'faceDown', split: ctx.r.cage.print === 'splitLR' ? 'y' : 'none', label: 'Bed cage' });
    // Feet: a round boss on the deck with the M3 pilot, and a ball knuckle sitting 2.2 mm down in its top. Every
    // tube that lands on the foot ends at the ball centre, so no tube end ever touches the boss or the pilot, and
    // tubes sharing a foot meet inside the ball.
    const n = p.od >= 7 ? 16 : 14, { bossH, dip } = CAGE_FOOT;
    // each ball is big enough that every tube leaving it clears the boss top by 0.5 mm (a shallow kicker needs a
    // bigger ball); the ball always sits `dip` down in the boss. Sizes come from cage.footBosses via derive, so the
    // foot-site check and the solids agree.
    const { rb, fr, zb, footOf } = cg.bosses;
    const solids = [], segsW = [], curved = []; // curved: [build(extraFacets)] so a retry can re-facet them
    const pilotDep = bossH - dip - 0.6, pilotAt = (f) => Solid.cylinder('z', [f[0], f[1], d.topZ + pilotDep / 2 - 0.25], 1.25, pilotDep + 0.5, 18); // pilot bites: no hole comp
    for (const t of G.tubes) {
      const pts = t.pts.map((q) => q.slice());
      for (const i of [0, pts.length - 1]) { const k = footOf(t.pts[i]); if (k >= 0) pts[i] = [t.pts[i][0], t.pts[i][1], zb[k]]; }
      const wpts = pts.map(W);
      curved.push((e, jt = 0) => sweepTube(wpts, (t.od / 2) * (1 - jt), (t.kind === 'main' ? n : 12) + e));
      for (let i = 0; i < wpts.length - 1; i++) segsW.push([wpts[i], wpts[i + 1], t.od]);
    }
    // ball joints where a tube end lands on another tube (slightly fatter than the tube, like a fillet weld)
    // (a thinner brace's end disk already sits inside its host; only equal-size main-on-main joints need a ball)
    const tubeById = Object.fromEntries(G.tubes.map((t) => [t.id, t]));
    for (const j of G.joints) {
      const self = tubeById[j.tube]; if (!self || self.kind !== 'main') continue;
      const c = W(j.at); curved.push((e, jt = 0) => ball(c, j.r * CAGE_JOINT.ball * (1 + jt), 12 + e));
    }
    // feet: round bosses on the deck top, M3 pilot up the middle
    const feetW = G.feet.map(W);
    feetW.forEach((f, k) => {
      solids.push(Solid.cylinder('z', [f[0], f[1], d.topZ + bossH / 2], fr[k], bossH, 20).subtract(pilotAt(f)));
      curved.push((e, jt = 0) => ball([f[0], f[1], d.topZ + zb[k]], rb[k] * (1 + jt), 14 + e));
    });
    // plates: light-bar tab on the hoop top, spare-tire pad on a tower
    for (const pl of G.plates) {
      const c = W(pl.at);
      if (pl.kind === 'light') {
        const w = Math.max(16, Math.min(pl.w, 60)), h = 7 + p.od / 2;
        let tab = Solid.box(c[0] - 1.2, c[0] + 1.2, -w / 2, w / 2, c[2] - 0.3, c[2] + h);
        for (const y of [-w / 2 + 4, w / 2 - 4]) tab = tab.subtract(Solid.cylinder('x', [c[0], y, c[2] + p.od / 2 + 3], (3.2 + hc) / 2, 4, 16));
        solids.push(tab);
      } else if (pl.kind === 'spare') {
        const pr = Math.max(8, pl.d * 0.22);
        solids.push(Solid.cylinder('z', [c[0], c[1], c[2] + p.od / 2 + 0.9], pr, 2.4, 28).subtract(Solid.cylinder('z', [c[0], c[1], c[2] + p.od / 2 + 1.2], (3.2 + hc) / 2, 2.4, 16)));
      }
    }
    // Fast local union first. A crack is always a numerical coincidence where three surfaces meet on one line, so
    // the retries change the facets (1, then 3 more per tube and ball) and fall back to the sequential BSP union.
    const closed = (b) => { const m = b.toMesh(); return checkWatertight(m.idx, m.pos.length / 3).open === 0; };
    let body = null;
    // v0.6: when every facet change still cracks, the last tries nudge the sizes by 0.4–0.9 % (tubes a hair thinner,
    // balls a hair fatter) so the three surfaces stop meeting on one line. Only reached after the first five fail, so
    // every cage that closed before builds exactly as it did.
    for (const [e, how, jt] of [[0, 'local', 0], [0, 'all', 0], [1, 'local', 0], [3, 'local', 0], [1, 'all', 0], [0, 'local', 0.004], [0, 'all', 0.004], [2, 'local', 0.009], [2, 'all', 0.009]]) {
      const all = [...curved.map((f) => f(e, jt)), ...solids];
      const b = how === 'local' ? Solid.unionLocal(all) : Solid.unionAll(all);
      const ok = closed(b);
      if (ok) { body = b; break; }
      if (!body) body = b;
    }
    part.add(0, body);
    // deck: clearance hole through the plate at each foot, spot-faced from below through the frame (outer skin kept)
    const deck = api.part('deck'), skin = 2 * ctx.lineW, headR = 5.7 / 2 + 0.5;
    for (const f of feetW) {
      deck.sub(5, Solid.cylinder('z', [f[0], f[1], d.topZ - d.plateT / 2], (3.2 + hc) / 2, d.plateT + 6, 18).tag({ name: 'cage foot screw', type: 'clearance', fastener: 'M3 up into the cage foot' }));
      const topC = d.plateBot + 0.3;
      if (topC > d.under) deck.sub(5, Solid.cylinder('z', [f[0], f[1], (d.under - 1 + topC) / 2], headR, topC - d.under + 1, 24).intersect(Solid.box(d.xR + skin, d.xF - skin, -d.fHalf + skin, d.fHalf - skin, d.under - 2, topC)));
    }
    // welds: a fillet ring where each foot's ball knuckle meets the top of its boss
    const U = [0, 0, 1];
    feetW.forEach((f, k) => {
      const h = rb[k] - dip, rr = Math.sqrt(Math.max(0, rb[k] * rb[k] - h * h)), z = d.topZ + bossH, ring = [], nat = [];
      for (let i = 0; i < 28; i++) { const th = (i / 28) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th); ring.push([f[0] + rr * cs, f[1] + rr * sn, z]); nat.push([U, [cs, sn, 0]]); }
      api.seam({ id: `cage.foot.${k}`, part: 'cage', kind: 'around', cls: 'rack', group: 'rack', path: ring, closed: true, nAt: nat, n: [U, null] });
    });
    // drawing: each tube as a run of thin boxes; feet
    for (const [a, b, od] of segsW) api.feature({ name: 'cage tube', group: 'cage', kind: 'tube', seg: [a, b], od, bb: [Math.min(a[0], b[0]) - od / 2, Math.max(a[0], b[0]) + od / 2, Math.min(a[1], b[1]) - od / 2, Math.max(a[1], b[1]) + od / 2, Math.min(a[2], b[2]) - od / 2, Math.max(a[2], b[2]) + od / 2] });
    // checks
    for (const q of cageIssues(ctx)) api.check({ ...q, step: 'cage' });
    const feats = api.features || [];
    for (const f of feetW) {
      const R = Math.max(...fr), hit = feats.find((ft) => (ft.group === 'boxes' || ft.name === 'wheel tub') && f[0] > ft.bb[0] - R && f[0] < ft.bb[1] + R && f[1] > ft.bb[2] - R && f[1] < ft.bb[3] + R && ft.bb[5] > d.topZ + 0.5);
      if (hit) { api.check({ id: 'cageFootBox', step: 'cage', level: 'warn', msg: `A cage foot at x ${f[0].toFixed(0)}, y ${f[1].toFixed(0)} lands on a ${hit.name}. Move the cage or the box.` }); break; }
    }
    // v0.5.1: stake pockets give way to feet (stakes.js), but a cage moved back behind a crossbox here can still
    // land on one that was cut before the move
    for (const [k, f] of feetW.entries()) {
      const pk = (api.anchors.pockets || []).find((q) => Math.hypot(Math.max(q.x - 3 * d.ds - f[0], 0, f[0] - q.x - 3 * d.ds), Math.max(Math.min(q.y0, q.y1) - f[1], 0, f[1] - Math.max(q.y0, q.y1))) < fr[k] + 0.4);
      if (pk) { api.check({ id: 'cageFootPocket', step: 'cage', level: 'warn', msg: `A cage foot at x ${f[0].toFixed(0)}, y ${f[1].toFixed(0)} sits on a stake pocket. Change the pocket pitch or the cage length.` }); break; }
    }
    // tubes through toolboxes or tubs (anything standing on the deck)
    const solidsOnDeck = feats.filter((ft) => (ft.group === 'boxes' || ft.name === 'wheel tub' || ft.name === 'headache rack') && ft.bb[5] > d.topZ + 0.5);
    let thru = null;
    for (const [a, b, od] of segsW) { for (let k = 0; k <= 10 && !thru; k++) { const q = [a[0] + (b[0] - a[0]) * k / 10, a[1] + (b[1] - a[1]) * k / 10, a[2] + (b[2] - a[2]) * k / 10]; thru = solidsOnDeck.find((ft) => q[0] > ft.bb[0] - od / 2 && q[0] < ft.bb[1] + od / 2 && q[1] > ft.bb[2] - od / 2 && q[1] < ft.bb[3] + od / 2 && q[2] > ft.bb[4] && q[2] < ft.bb[5] + od / 2) || null; } if (thru) break; }
    if (thru) api.check({ id: 'cageThru', step: 'cage', level: 'warn', msg: `A cage tube runs through the ${thru.name}. Shorten or move the cage, or move the box.` });
    const grip = d.plateT, need = grip + pilotDep - 0.5, L = stockScrew(need);
    api.bom({ kind: 'screw', qty: feetW.length, size: 'M3', len: L, need, what: 'cage feet: button head up through the deck, self-tapping into each foot boss', math: `${grip} plate + ${pilotDep - 0.5} thread = ${need.toFixed(2)}` });
    let hMax = -Infinity; for (const t of G.tubes) for (const q of t.pts) hMax = Math.max(hMax, q[2] + t.od / 2);
    api.check({ id: 'cageOk', step: 'cage', level: 'ok', msg: `${CAGE_LABELS[p.style]} cage: ${G.tubes.length} tubes (Ø${p.od} main, Ø${p.od2} braces), ${feetW.length} feet, ${p.L.toFixed(0)} long × ${p.Wf.toFixed(0)} wide × ${hMax.toFixed(0)} tall to the tube top (H ${p.H.toFixed(0)} to the tube centre)${ctx.r.cage.seed != null ? `, seed ${ctx.r.cage.seed}` : ''}. Prints standing on its front hoop.` });
    api.dim({ id: 'cageH', label: `cage top ${hMax.toFixed(0)}`, a: [cg.x0 + 10, -d.fHalf - 10, d.topZ], b: [cg.x0 + 10, -d.fHalf - 10, d.topZ + hMax], cls: 'amb' });
    api.anchors.cage = { feet: feetW };
  },
};
