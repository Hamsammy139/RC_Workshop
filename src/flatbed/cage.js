// cage.js — bed cage tube graphs (v0.5). Pure: no DOM, no solids, no imports.
// Deck frame: u = mm rearward from the cage front line, v = mm left (+y), w = mm above the deck top.
// A cage is main tubes (bent, filleted at bendR) plus brace tubes, bolt-down feet and a few plates.
// Styles are original tube layouts; see Frame_Presets_and_Cage_Styles.md §5.

export const CAGE_STYLES = ['chase', 'tower', 'warren', 'double', 'fender', 'tripod', 'sport'];
export const CAGE_LABELS = { chase: 'Chase hoop', tower: 'Spare tower', warren: 'Warren rails', double: 'Double hoop roof', fender: 'Fender bars', tripod: 'Tripod tail', sport: 'Sport bar + kickers' };
// what each style reads (for the panel and the randomizer)
export const CAGE_USES = {
  chase: ['lean', 'hoopTop', 'hoopBrace', 'planX', 'rearBar', 'Wr'],
  tower: ['hoopTop', 'hoopBrace', 'H2', 'towerSet', 'spareD', 'Wr'],
  warren: ['bays', 'rearFrac'],
  double: ['lean', 'hoopTop', 'hoopBrace', 'H2', 'roof', 'Wr'],
  fender: ['hoopTop', 'hoopBrace', 'Wout', 'barH'],
  tripod: ['hoopTop', 'hoopBrace', 'midU', 'Wmid', 'tailH'],
  sport: ['lean', 'kickU', 'lightTab'],
};
// Foot: boss on the deck + ball knuckle sunk `dip` into its top (modules/cage.js). Nothing may attach below the ball.
export const CAGE_FOOT = { bossH: 8, dip: 2.2, ballK: 1.15, headR: 5.7 / 2 + 0.5, gap: 0.4 }; // headR: the spot-face for the M3 button head under the deck
// What moves each style's feet (the foot-site snap in kernel.js tries these, smallest move first).
// Wf/Wr/Wmid/Wq = foot widths, L = front-to-rear feet, kickU/midU = where a middle foot lands, bays = warren web count,
// shift = the whole cage stands further back on the deck.
export const CAGE_KNOBS = {
  chase: ['Wf', 'Wr', 'L', 'shift'], tower: ['Wf', 'Wr', 'L', 'shift'], warren: ['Wf', 'L', 'bays', 'shift'], double: ['Wf', 'Wr', 'L', 'shift'],
  fender: ['Wf', 'Wq', 'L', 'shift'], tripod: ['Wf', 'Wmid', 'midU', 'L', 'shift'], sport: ['Wf', 'kickU', 'shift'],
};
// v0.6.2 joint spacing: a brace end stays this far (surface to surface, mm) from another joint on the same tube,
// and two tubes that are not joined stay this far apart (or overlap at least this much). JBALL = main-on-main ball (modules/cage.js).
export const CAGE_JOINT = { gap: 1.5, keep: 1.0, ball: 1.3 };
export const CAGE_FAMILY_WEIGHT = { chase: 3, double: 3, tower: 2, warren: 2, sport: 2, fender: 1, tripod: 1 };

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// closest points between segments p1–q1 and p2–q2: { d, c } (c on the first)
function segSeg(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1), e = dot(d2, d2) || 1e-12, f = dot(d2, r), c0 = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
  let s = den > 1e-12 ? Math.max(0, Math.min(1, (b * f - c0 * e) / den)) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -c0 / (a || 1e-12))); } else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (b - c0) / (a || 1e-12))); }
  const c1 = add(p1, mul(d1, s)), c2 = add(p2, mul(d2, t));
  return { d: len(sub(c1, c2)), c: c1 };
}
export const V3 = { sub, add, mul, dot, len, nrm, lerp, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };

// Round the interior corners of a polyline with true circular arcs of radius R (trimmed so an arc uses at most 40 %
// of each leg). A corner whose arc would come out tighter than rMin (a tube can't bend tighter than its own radius
// without folding over itself) is straightened out instead. Returns { pts, mids }: mids[i] = the arc midpoint at
// interior vertex i (the attachment anchor), or the nearest point on the straightened run.
export function fillet(poly, R, seg = 6, rMin = 0) {
  let P = poly.map((p, i) => ({ q: p.slice(), i }));
  const mids = {};
  const fit = (a, b, c) => {
    const d1 = nrm(sub(a, b)), d2 = nrm(sub(c, b)), ang = Math.acos(Math.max(-1, Math.min(1, dot(d1, d2))));
    if (ang > Math.PI - 1e-3) return { straight: true, R: Infinity };
    const tMax = 0.4 * Math.min(len(sub(a, b)), len(sub(c, b)));
    let t = R / Math.tan(ang / 2), r = R;
    if (t > tMax) { t = tMax; r = t * Math.tan(ang / 2); }
    return { d1, d2, ang, t, R: r };
  };
  // straighten the tightest corner until every remaining one can take at least rMin
  for (;;) {
    let worst = -1, wr = Infinity;
    for (let k = 1; k < P.length - 1; k++) { const f = fit(P[k - 1].q, P[k].q, P[k + 1].q); if (!f.straight && f.R < wr) { wr = f.R; worst = k; } }
    if (worst < 0 || wr >= rMin || R <= 0) break;
    const a = P[worst - 1].q, b = P[worst].q, c = P[worst + 1].q, ab = sub(c, a), u = Math.max(0, Math.min(1, dot(sub(b, a), ab) / (dot(ab, ab) || 1)));
    mids[P[worst].i] = add(a, mul(ab, u));
    P.splice(worst, 1);
  }
  const out = [P[0].q];
  for (let k = 1; k < P.length - 1; k++) {
    const a = P[k - 1].q, b = P[k].q, c = P[k + 1].q, f = fit(a, b, c);
    if (f.straight || R <= 0) { out.push(b); mids[P[k].i] = b; continue; }
    const p1 = add(b, mul(f.d1, f.t)), p2 = add(b, mul(f.d2, f.t));
    const ctr = add(b, mul(nrm(add(f.d1, f.d2)), f.R / Math.sin(f.ang / 2)));
    const u0 = sub(p1, ctr), u1 = sub(p2, ctr), th = Math.PI - f.ang, n = Math.max(2, Math.ceil(th / (Math.PI / 12)));
    for (let j = 0; j <= n; j++) { const g = j / n; out.push(add(ctr, add(mul(u0, Math.sin((1 - g) * th) / Math.sin(th)), mul(u1, Math.sin(g * th) / Math.sin(th))))); }
    mids[P[k].i] = add(ctr, mul(nrm(add(u0, u1)), f.R));
  }
  out.push(P[P.length - 1].q);
  const pts = [out[0]];
  for (let i = 1; i < out.length; i++) if (len(sub(out[i], pts[pts.length - 1])) > 1e-4) pts.push(out[i]);
  void seg;
  return { pts, mids };
}

// ---------------- graph builder ----------------
// v0.6.6: a tube that lands on a foot ends at the foot ball's centre (modules/cage.js), z above the deck. Before
// v0.6.6 the graph put those ends at w = 0 and only the solids lifted them, so every brace placed part-way along a
// stay, hoop leg or kicker sat up to that lift below the tube as built (the rear bar and plan X hung under the stays).
// Now the graph lifts them itself: lz(q) maps a deck-level point (w exactly 0) to its foot's ball centre. p._lift is
// [[u, v, z]] from footBosses on a first pass (cageGraph); without it, the smallest ball (main tube) is assumed.
function footZ(p, q) {
  const L = p._lift; if (L) for (const f of L) if (Math.abs(f[0] - q[0]) < 1e-6 && Math.abs(f[1] - q[1]) < 1e-6) return f[2];
  return CAGE_FOOT.bossH - CAGE_FOOT.dip + (CAGE_FOOT.ballK * p.od) / 2;
}
function graph(p) {
  const G = { nodes: {}, tubes: [], feet: [], plates: [], joints: [], p };
  const lz = (q) => (Array.isArray(q) && q[2] === 0 ? [q[0], q[1], footZ(p, q)] : q);
  G.lz = lz;
  G.n = (name, q) => { G.nodes[name] = { raw: lz(q.slice()), at: null }; return name; };
  G.P = (name) => { const nd = G.nodes[name]; if (!nd) throw new Error(`cage node ${name}`); return (nd.at || nd.raw).slice(); };
  // main tube through named nodes; interior nodes become bends (their arc midpoints are the anchors)
  G.main = (names, o = {}) => {
    const raw = names.map((nm) => (typeof nm === 'string' ? G.P(nm) : lz(nm)));
    const od = o.od || p.od;
    const { pts, mids } = o.bend === false ? { pts: raw, mids: {} } : fillet(raw, Math.max(p.bendR, 0.6 * od), 6, 0.6 * od); // never bend tighter than 1.2 × the tube radius
    names.forEach((nm, i) => { if (typeof nm === 'string' && mids[i] && !G.nodes[nm].at) G.nodes[nm].at = mids[i]; });
    const t = { pts, od, kind: 'main', ends: [names[0], names[names.length - 1]], id: o.id || `m${G.tubes.length}` };
    G.tubes.push(t);
    return t;
  };
  // brace: straight (or bent) tube between two points; each end that lands on another tube is a joint
  G.brace = (pts, o = {}) => {
    const P = pts.map((q) => (typeof q === 'string' ? G.P(q) : lz(q)));
    const bod = o.od || (o.kind === 'main' ? p.od : p.od2);
    const pp = o.bend && P.length > 2 ? fillet(P, Math.max(p.bendR, 0.6 * bod), 6, 0.6 * bod).pts : P;
    const t = { pts: pp, od: o.od || (o.kind === 'main' ? p.od : p.od2), kind: o.kind || 'brace', id: o.id || `b${G.tubes.length}` };
    G.tubes.push(t);
    return t;
  };
  // fraction of the run a→b that keeps a brace end clear of the ball joint at a (and at b when used from b)
  G.clearT = (a, b, tMin = 0, tMax = 0.45) => {
    const A = typeof a === 'string' ? G.P(a) : a, B = typeof b === 'string' ? G.P(b) : b;
    const r = (CAGE_JOINT.ball * p.od) / 2 + p.od2 / 2 + CAGE_JOINT.gap; // ball at a + this brace + gap
    return Math.min(tMax, Math.max(tMin, r / Math.max(1, len(sub(B, A)))));
  };
  G.foot = (q) => G.feet.push(typeof q === 'string' ? G.P(q) : lz(q));
  // the point on the run a→b at height z above the deck (heights are the user's numbers; with lifted feet a
  // fraction of the run no longer equals a fraction of the height)
  G.tAtZ = (a, b, z) => { const A = typeof a === 'string' ? G.P(a) : a, B = typeof b === 'string' ? G.P(b) : b; return Math.abs(B[2] - A[2]) < 1e-9 ? 0 : (z - A[2]) / (B[2] - A[2]); };
  G.atZ = (a, b, z) => G.along(a, b, G.tAtZ(a, b, z));
  // a point part-way between two points; when it lands near an existing tube (a chord across a bend), it snaps onto
  // that tube's centreline, so a brace end always sits on the axis of the tube it joins
  G.along = (a, b, t) => {
    const q = lerp(typeof a === 'string' ? G.P(a) : a, typeof b === 'string' ? G.P(b) : b, t);
    let best = null, bd = Infinity;
    for (const tb of G.tubes) for (let i = 0; i < tb.pts.length - 1; i++) {
      const A = tb.pts[i], ab = sub(tb.pts[i + 1], A), L2 = dot(ab, ab) || 1, u = Math.max(0, Math.min(1, dot(sub(q, A), ab) / L2));
      const c = add(A, mul(ab, u)), dd = len(sub(q, c));
      if (dd < bd && dd < 0.75 * tb.od) { bd = dd; best = c; }
    }
    return best || q;
  };
  // a point on a hoop's top run at lateral position v (follows an arched or notched top, not the straight chord)
  G.onTop = (tag, v) => {
    const t = G.tubes.find((q) => q.id === `${tag}hoop`), P = t.pts, wTop = Math.max(...P.map((q) => q[2]));
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1];
      if (Math.min(a[2], b[2]) < 0.55 * wTop) continue;
      if ((a[1] - v) * (b[1] - v) <= 0 && Math.abs(b[1] - a[1]) > 1e-9) return lerp(a, b, (v - a[1]) / (b[1] - a[1]));
    }
    return lerp(G.P(`${tag}TL`), G.P(`${tag}TR`), 0.5 - v / Math.max(1e-6, G.P(`${tag}TL`)[1] - G.P(`${tag}TR`)[1]));
  };
  return G;
}

// hoop: feet (0, ±wf/2, 0), top corners (du, ±wt/2, H); hoopTop flat / arch / notch
function hoop(G, tag, u, wf, wt, H, lean, top, notch) {
  const p = G.p, du = H * Math.tan((lean * Math.PI) / 180);
  G.n(`${tag}FL`, [u, wf / 2, 0]); G.n(`${tag}FR`, [u, -wf / 2, 0]);
  G.n(`${tag}TL`, [u + du, wt / 2, H]); G.n(`${tag}TR`, [u + du, -wt / 2, H]);
  const mid = [];
  if (top === 'arch') { const a = Math.min(notch, H * 0.3); mid.push([u + du, wt / 4, H + 0.72 * a], [u + du, 0, H + a], [u + du, -wt / 4, H + 0.72 * a]); }
  else if (top === 'notch') { const pp = G.p, tL = Math.min(0.5, Math.max(0.12, (pp.ballTop + pp.od2) / Math.max(1, H))), tT = Math.min(0.3, Math.max(0.04, (1.6 * pp.od) / Math.max(1, H)));
    const zc = pp.hoopBrace === 'X' || pp.hoopBrace === '/' ? (H * (tL + 1 - tT)) / 2 : -Infinity; // where a hoop diagonal crosses the middle
    const a = Math.max(0, Math.min(notch, H * 0.35, H - zc - (pp.od + pp.od2) / 2 - 2 * CAGE_JOINT.gap)), s = wt * 0.22; mid.push([u + du, wt / 2 - s, H], [u + du, wt / 2 - 2 * s, H - a], [u + du, -(wt / 2 - 2 * s), H - a], [u + du, -(wt / 2 - s), H]); }
  const t = G.main([`${tag}FL`, `${tag}TL`, ...mid, `${tag}TR`, `${tag}FR`], { id: `${tag}hoop` });
  G.foot(`${tag}FL`); G.foot(`${tag}FR`);
  G.nodes[`${tag}FL`].at = lz0(G, [u, wf / 2, 0]); G.nodes[`${tag}FR`].at = lz0(G, [u, -wf / 2, 0]);
  void p; return { du, tube: t };
}
function lz0(G, q) { return G.lz(q); }
// diagonal bracing inside a hoop (in its own plane)
// opt.tMax: highest the low ends may start (fraction of the leg); opt.shareZ: when even tMax is too low to clear the
// joint below (v0.6.2: a fender side bar, at height shareZ), the low ends start AT that joint instead (one ball, three tubes)
function hoopBraces(G, tag, kind, zMin = 0, opt = {}) {
  const fl = G.P(`${tag}FL`), fr = G.P(`${tag}FR`), tl = G.P(`${tag}TL`), tr = G.P(`${tag}TR`);
  const tMax = opt.tMax || 0.5, tWant = G.tAtZ(fl, tl, Math.max(zMin, G.p.ballTop + G.p.od2));
  const tShare = opt.shareZ != null ? G.tAtZ(fl, tl, opt.shareZ) : null;
  const tLow = tShare != null && tWant > tMax ? tShare : Math.min(tMax, Math.max(0.12, tWant));
  // the top ends stay 1.6 tube diameters down the leg from the corner joint (a stay or rail may start there)
  const tTop = Math.min(0.3, Math.max(0.04, (1.6 * G.p.od) / Math.max(1, len(sub(tl, fl)))));
  const low = (a, b) => G.along(a, b, tLow), top = (a, b) => G.along(a, b, tTop);
  if (kind === 'X') { G.brace([low(fl, tl), top(tr, fr)], { id: `${tag}x1` }); G.brace([low(fr, tr), top(tl, fl)], { id: `${tag}x2` }); }
  else if (kind === '/') G.brace([low(fl, tl), top(tr, fr)], { id: `${tag}x1` });
  else if (kind === 'V') {
    const c = [fl[0], 0, 0]; G.n(`${tag}C`, c); G.foot(c);
    G.brace([top(tl, fl), c], { id: `${tag}v1` }); G.brace([top(tr, fr), c], { id: `${tag}v2` });
  }
}

// ---------------- styles ----------------
const STYLE_FN = {
  chase(G, p) {
    const { L, H, Wf, Wt, Wr } = p;
    const h = hoop(G, 'H', 0, Wf, Wt, H, p.lean, p.hoopTop, p.notch);
    hoopBraces(G, 'H', p.hoopBrace);
    for (const s of [1, -1]) {
      const k = s > 0 ? 'L' : 'R';
      G.n(`R${k}`, [L, s * Wr / 2, 0]);
      G.main([`HT${k}`, `R${k}`], { bend: false, id: `stay${k}` }); G.foot(`R${k}`);
    }
    const zR = Math.min(Math.max(Math.min(p.rearBarH, H * 0.5), p.ballTop + p.od2), H * 0.6);
    // v0.6.2: the plan X end slides toward the hoop when it would land on the rear bar's joint (rearBarH is the user's)
    const stayLen = len(sub(G.P('RL'), G.P('HTL'))), tRear = G.tAtZ('HTL', 'RL', zR), dT = (p.od2 + CAGE_JOINT.gap) / Math.max(1, stayLen);
    const tPlan = p.rearBar && Math.abs(0.6 - tRear) < dT ? Math.max(0.2, tRear - dT) : 0.6;
    // v0.6.6: the plan X runs stay to stay by default, so it lies in the stays' plane and enters both stays (from the
    // side it hides behind them instead of hanging just under them); planX 'hoop' keeps the v0.6.5 start on the hoop top
    const tFront = G.clearT('HTL', 'RL', 0.08);
    if (p.planX) for (const s of [1, -1]) {
      const k = s > 0 ? 'L' : 'R', o = s > 0 ? 'R' : 'L';
      const a = p.planX === 'hoop' ? G.onTop('H', s * Wt * 0.28) : G.along(`HT${k}`, `R${k}`, tFront);
      G.brace([a, G.along(`HT${o}`, `R${o}`, tPlan)], { id: `plan${k}` });
    }
    if (p.rearBar) G.brace([G.atZ('RL', 'HTL', zR), G.atZ('RR', 'HTR', zR)], { id: 'rearBar' });
    void h;
  },
  tower(G, p) {
    const { L, H, Wf, Wt, Wr } = p, H2 = p.H2, ut = L - p.towerSet;
    hoop(G, 'H', 0, Wf, Wt, H, 0, p.hoopTop, p.notch);
    hoopBraces(G, 'H', p.hoopBrace);
    const wr = Wr / 2, wt2 = wr * 0.9;
    G.n('TFL', [L, wr, 0]); G.n('TFR', [L, -wr, 0]); G.n('TTL', [ut, wt2, H2]); G.n('TTR', [ut, -wt2, H2]);
    G.main(['TFL', 'TTL', 'TTR', 'TFR'], { id: 'tower' }); G.foot('TFL'); G.foot('TFR');
    G.nodes.TFL.at = G.lz([L, wr, 0]); G.nodes.TFR.at = G.lz([L, -wr, 0]);
    for (const s of [1, -1]) {
      const k = s > 0 ? 'L' : 'R';
      G.main([`HT${k}`, `TT${k}`], { bend: false, id: `stay${k}` });
      G.brace([G.P(`HF${k}`), G.along(`HT${k}`, `TT${k}`, 0.5)], { id: `kick${k}` });
    }
    const tE = G.clearT('HTL', 'TTL', 0.08); G.brace([G.along('HTL', 'TTL', tE), G.along('TTR', 'HTR', tE)], { id: 'planL' }); G.brace([G.along('HTR', 'TTR', tE), G.along('TTL', 'HTL', tE)], { id: 'planR' }); // ends off the stay joints
    G.plates.push({ kind: 'spare', at: lerp(G.P('TTL'), G.P('TTR'), 0.5), d: p.spareD });
  },
  warren(G, p) {
    const { L, H, Wt } = p, Wd = p.Wd, n = Math.max(2, Math.min(5, Math.round(p.bays)));
    // v0.6: the low rear hoop keeps the same floor as every other rear hoop (ballTop + 2 tube diameters); lower, it
    // dips under its own foot balls and the tube folds into itself (a low, wide warren could not close)
    const hB = Math.min(H, Math.max(H * p.rearFrac, p.ballTop + 2 * p.od)), rf = hB / H;
    hoop(G, 'H', 0, Wd, Wt, H, 0, 'flat', 0);
    hoop(G, 'B', L, Wd, Wt, hB, 0, 'flat', 0);
    const hu = (u) => H + (H * rf - H) * (u / L);
    for (const s of [1, -1]) {
      const k = s > 0 ? 'L' : 'R';
      G.main([`HT${k}`, `BT${k}`], { bend: false, id: `top${k}` });
      for (let i = 0; i < n; i++) {
        const u0 = (L * i) / n, u1 = (L * (i + 1)) / n, um = (u0 + u1) / 2, ft = [um, s * Wd / 2, 0];
        const a = G.along(`HT${k}`, `BT${k}`, u0 / L), b = G.along(`HT${k}`, `BT${k}`, u1 / L);
        const tW = Math.min(0.03, Math.max(0, (CAGE_JOINT.ball * p.od - p.od2) / 2 - 0.2) / Math.max(1, L / n)); // web end inside the corner ball
        if (i > 0) G.brace([i === 0 ? G.along(a, b, tW) : a, ft], { id: `w${k}${i}a` }); // v0.6.2: the hoop legs stand in for the end half-webs
        if (i < n - 1) G.brace([ft, i === n - 1 ? G.along(b, a, tW) : b], { id: `w${k}${i}b` });
        G.foot(ft); void hu;
      }
    }
  },
  double(G, p) {
    const { L, H, Wf, Wt, Wr } = p, H2 = p.H2;
    hoop(G, 'H', 0, Wf, Wt, H, p.lean, p.hoopTop, p.notch);
    hoopBraces(G, 'H', p.hoopBrace);
    hoop(G, 'B', L, Wr, Math.max(20, Wr - 6), H2, -p.lean, 'flat', 0);
    for (const s of [1, -1]) { const k = s > 0 ? 'L' : 'R'; G.main([`HT${k}`, `BT${k}`], { bend: false, id: `top${k}` }); }
    if (p.roof === 'X') { const tE = G.clearT('HTL', 'BTL', 0.03); G.brace([G.along('HTL', 'BTL', tE), G.along('BTR', 'HTR', tE)], { id: 'roof1' }); G.brace([G.along('HTR', 'BTR', tE), G.along('BTL', 'HTL', tE)], { id: 'roof2' }); }
    else G.brace([G.onTop('H', 0), G.onTop('B', 0)], { id: 'spine' });
    // v0.6.6: the kicker starts at the rear foot's ball centre (about 10 mm up), which flattens it against the top
    // rail and leaves the foot closer to the rear hoop leg. Pick the top end nearest 0.35 along the top rail where it
    // meets the rail and leaves the leg at 27° or more and stays clear of the roof ends on that rail.
    const roofEnds = G.tubes.filter((t) => t.id.startsWith('roof')).flatMap((t) => [t.pts[0], t.pts[t.pts.length - 1]]);
    for (const s of [1, -1]) {
      const k = s > 0 ? 'L' : 'R', ft = G.P(`BF${k}`), rail = nrm(sub(G.P(`BT${k}`), G.P(`HT${k}`)));
      const bh = G.tubes.find((t) => t.id === 'Bhoop'), legDir = nrm(sub(s > 0 ? bh.pts[1] : bh.pts[bh.pts.length - 2], ft));
      const deg = (a, b) => (Math.acos(Math.min(1, Math.abs(dot(a, b)))) * 180) / Math.PI;
      const sep = p.od2 + CAGE_JOINT.gap + 0.5;
      const score = (t) => { const q = G.along(`HT${k}`, `BT${k}`, t), dk = nrm(sub(q, ft)); return Math.min(deg(dk, rail), deg(dk, legDir), roofEnds.some((e) => len(sub(e, q)) < sep) ? 0 : 90); };
      let tK = 0.35, best = score(0.35);
      if (best < 27) for (let i = 1; i <= 25; i++) for (const t of [0.35 + i * 0.01, 0.35 - i * 0.01]) { const sc = score(t); if (sc > best + 1e-9) { best = sc; tK = t; } if (best >= 27) break; }
      G.brace([ft, G.along(`HT${k}`, `BT${k}`, tK)], { id: `kick${k}` });
    }
  },
  fender(G, p) {
    const { L, H, Wf, Wt } = p, wo = p.Wout, hb = Math.min(Math.max(Math.min(p.barH, H * 0.45), p.ballTop + p.od), H * 0.6), wr = p.Wq / 2; // rear feet (resolveCage steps them inboard of the rail band)
    hoop(G, 'H', 0, Wf, Wt, H, 0, p.hoopTop, p.notch);
    const sep = (CAGE_JOINT.ball * p.od) / 2 + p.od2 / 2 + CAGE_JOINT.gap; // v0.6.2: clear of the side bar's ball, or sharing it
    hoopBraces(G, 'H', p.hoopBrace, hb + Math.max(1.6 * p.od, sep), { tMax: 0.62, shareZ: hb }); // the diagonals start above the side bars' joint on the leg
    for (const s of [1, -1]) {
      const k = s > 0 ? 'L' : 'R';
      const pw = Math.min(H * 0.6, hb + 2.6 * p.od); // the upper bar's rear post top sits well above the side bar
      G.n(`U${k}`, [L * 0.45, s * Wt / 2, Math.max(H * 0.55, pw + p.od)]); G.n(`P${k}`, [L, s * wr, pw]); G.n(`Q${k}`, [L, s * wr, 0]);
      G.main([`HT${k}`, `U${k}`, `P${k}`, `Q${k}`], { id: `upper${k}` }); G.foot(`Q${k}`);
      G.nodes[`Q${k}`].at = G.lz([L, s * wr, 0]);
      // low side bar: from the hoop leg out to the side, back along it, and wrapping in round the tail
      const leg = G.atZ(`HF${k}`, `HT${k}`, hb);
      G.n(`S0${k}`, leg); G.n(`S1${k}`, [12, s * wo / 2, hb]); G.n(`S2${k}`, [L - 12, s * wo / 2, hb]); G.n(`S3${k}`, [L, s * (wo / 2 - 8), hb]);
      const tail = G.atZ(`P${k}`, `Q${k}`, hb);
      G.main([`S0${k}`, `S1${k}`, `S2${k}`, `S3${k}`, tail], { id: `side${k}` });
      G.brace([G.along(`S1${k}`, `S2${k}`, (L * 0.45 - 12) / (L - 24)), G.P(`U${k}`)], { id: `post${k}` });
    }
    G.brace(['PL', 'PR'], { id: 'tailBar' }); // between the rear-post bends, clear of the side bars' joints
  },
  tripod(G, p) {
    const { L, H, Wf, Wt } = p, um = p.midU * L, wm = p.Wmid, th = p.tailH;
    hoop(G, 'H', 0, Wf, Wt, H, 0, p.hoopTop, p.notch);
    hoopBraces(G, 'H', p.hoopBrace === 'V' ? 'X' : p.hoopBrace);
    G.n('TOP', G.onTop('H', 0)); G.n('TT', [L, 0, th]); G.n('TF', [L, 0, 0]);
    G.main(['TOP', 'TT', 'TF'], { id: 'spine' }); G.foot('TF'); G.nodes.TF.at = G.lz([L, 0, 0]);
    for (const s of [1, -1]) {
      const k = s > 0 ? 'L' : 'R', ft = [um, s * wm / 2, 0];
      G.main([`HT${k}`, ft], { bend: false, id: `stay${k}` }); G.foot(ft);
      const zA = p.ballTop + (s > 0 ? 0.8 : 1.9) * p.od; // staggered, above the tail foot's knuckle: two brace ends never share a point
      G.brace([ft, G.atZ('TT', 'TF', zA)], { id: `low${k}` });
      const dS = Math.max(0.05, (p.od2 + CAGE_JOINT.gap) / Math.max(1, len(sub(G.P('TT'), G.P('TOP'))))); // the two tri ends stay a tube apart on the spine
      G.brace([G.along(`HT${k}`, ft, G.clearT(`HT${k}`, ft, 0.12)), G.along('TOP', 'TT', s > 0 ? 0.55 - dS : 0.55 + dS)], { id: `tri${k}` });
    }
  },
  sport(G, p) {
    const { L, H, Wf, Wt } = p;
    const h = hoop(G, 'H', 0, Wf, Wt, H, Math.max(0, p.lean), 'flat', 0);
    const hp = h.tube.pts, zT = G.P('HTL')[2], zTan = Math.min(hp[1][2], hp[hp.length - 2][2]); // where the corner bend starts on the legs
    const zH = Math.min(H - (p.od + p.od2) / 2 - CAGE_JOINT.gap, zTan - p.od2 / 2 - CAGE_JOINT.gap); // harness on the straight leg, clear of the bend
    const zK = zH - ((CAGE_JOINT.ball * p.od) / 2 + p.od2 / 2 + CAGE_JOINT.gap); // kickers start below the harness joint
    const shared = zK < p.ballTop + p.od; // short hoop: the kickers start at the harness joint (one ball, three tubes)
    const hb = G.brace([G.atZ('HTL', 'HFL', zH), G.atZ('HTR', 'HFR', zH)], { id: 'harness' });
    const tK = Math.min(0.75, G.tAtZ('HFL', 'HTL', shared ? zH : zK));
    for (const s of [1, -1]) {
      const k = s > 0 ? 'L' : 'R', ft = [L * p.kickU, s * Wf / 2 * 0.92, 0];
      G.main([shared ? hb.pts[s > 0 ? 0 : hb.pts.length - 1].slice() : G.along(`HF${k}`, `HT${k}`, tK), ft], { bend: false, id: `kick${k}` }); G.foot(ft);
    }
    if (p.lightTab !== false) G.plates.push({ kind: 'light', at: lerp(G.P('HTL'), G.P('HTR'), 0.5), w: Wt * 0.55 });
    void h;
  },
};

// Build the tube graph for resolved parameters p (all numbers filled in).
export function cageGraph(p) {
  // v0.6.6: build, size the foot balls, rebuild with every foot end at its ball centre; repeat until the lifts settle
  // (a bent hoop's last bend moves a little with its foot, which can change that foot's ball by 0.1 mm)
  let q = { ...p, _lift: null }, G = null;
  for (let pass = 0; pass < 4; pass++) {
    G = cageGraph1(q);
    const { zb } = footBosses(G, q, 0), lift = G.feet.map((f, k) => [f[0], f[1], zb[k]]);
    const moved = !q._lift || lift.some((f, k) => Math.abs(f[2] - G.feet[k][2]) > 0.01);
    if (!moved) break;
    q = { ...p, _lift: lift };
  }
  return G;
}
function cageGraph1(p) {
  const G = graph(p);
  (STYLE_FN[p.style] || STYLE_FN.chase)(G, p);
  if (p.lightTab && p.style !== 'sport' && G.nodes.HTL) G.plates.push({ kind: 'light', at: G.onTop('H', 0), w: p.Wt * 0.55 });
  // joints: every tube end that is not a foot sits on another tube
  const isFoot = (q) => G.feet.some((f) => len(sub(f, q)) < 1e-6);
  for (const t of G.tubes) for (const e of [t.pts[0], t.pts[t.pts.length - 1]]) if (!isFoot(e)) G.joints.push({ at: e, r: t.od / 2, tube: t.id });
  return G;
}

// Resolve recipe params against an envelope { L, Wf, Wr, H, od, Wd (deck width), footR }.
export function resolveCage(c, env) {
  const n = (v, d) => (v === null || v === undefined || v === '' || !Number.isFinite(+v) ? d : +v);
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const style = CAGE_STYLES.includes(c.style) ? c.style : 'chase';
  const od = cl(n(c.od, env.od), 3, 16);
  const maxW = env.maxW;
  const Wf = cl(n(c.Wf, env.Wf), 30, maxW);
  const p = {
    style, od, od2: cl(n(c.od2, Math.round(od * 0.75 * 10) / 10), 2.4, od), bendR: cl(n(c.bendR, 2 * od), 0, 6 * od),
    L: cl(n(c.L, env.L), 30, env.maxL), H: cl(n(c.H, env.H), CAGE_FOOT.bossH - CAGE_FOOT.dip + (CAGE_FOOT.ballK + 3) * od, 250), Wf,
    ballTop: CAGE_FOOT.bossH - CAGE_FOOT.dip + CAGE_FOOT.ballK * od,
    Wt: cl(n(c.Wt, Wf - 6), 20, Wf + 40), Wr: cl(n(c.Wr, env.Wr), 16, maxW), Wd: cl(n(c.Wf, maxW), 30, maxW),
    lean: cl(n(c.lean, 0), -15, 20), hoopTop: ['flat', 'arch', 'notch'].includes(c.hoopTop) ? c.hoopTop : 'flat', notch: cl(n(c.notch, 12), 2, 60),
    hoopBrace: ['X', '/', 'V', 'none'].includes(c.hoopBrace) ? c.hoopBrace : 'X', planX: c.planX === 'hoop' ? 'hoop' : c.planX !== false && c.planX !== 'false', rearBar: c.rearBar !== false, rearBarH: cl(n(c.rearBarH, 12), 4, 80),
    towerSet: cl(n(c.towerSet, 14), 0, 60), spareD: cl(n(c.spareD, 72), 20, 160), bays: cl(Math.round(n(c.bays, 3)), 2, 5), rearFrac: cl(n(c.rearFrac, 0.55), 0.25, 1),
    roof: c.roof === 'spine' ? 'spine' : 'X', barH: cl(n(c.barH, 14), 4, 60), midU: cl(n(c.midU, 0.55), 0.3, 0.8), kickU: cl(n(c.kickU, 0.45), 0.2, 0.9), lightTab: !!c.lightTab,
  };
  // feet can't sit over the frame rails (their screws come up from below): default widths step off the rail band
  const off = (hw) => { const b = env.railBand; if (!b || hw <= b[0] || hw >= b[1]) return hw; return hw - b[0] < b[1] - hw || b[1] + 0.5 > maxW / 2 ? b[0] - 0.5 : b[1] + 0.5; };
  if (c.Wf == null) { p.Wf = 2 * off(p.Wf / 2); if (c.Wt == null) p.Wt = Math.max(20, p.Wf - 6); if (style === 'warren') p.Wd = p.Wf; }
  if (c.Wr == null) p.Wr = 2 * off(p.Wr / 2);
  if (style === 'fender') p.H = Math.max(p.H, p.ballTop + 6 * od); // room for side bars, rear posts and their joints
  p.H2 = cl(n(c.H2, Math.round(p.H * 0.6)), p.ballTop + 2 * od, Math.max(p.ballTop + 2 * od, p.H + 40)); // a lower hoop would dip under its own foot balls
  p.Wout = cl(n(c.Wout, Math.min(env.Wd - od - 2, env.maxW - od)), 30, env.Wd + 80); // default: just inside the deck edge, or inside the wheel-tub walls
  p.Wmid = cl(n(c.Wmid, 2 * off(Math.round(p.Wf * 0.7) / 2)), 20, maxW);
  p.tailH = cl(n(c.tailH, Math.round(p.H * 0.45)), p.ballTop + 3 * od, Math.max(p.ballTop + 3 * od, p.H + 40));
  if (style === 'warren') p.Wd = p.Wf; // the web lands at the front-foot width
  { const b = p.railBand = env.railBand || null, w0 = Math.min(p.Wt, p.Wf) * 0.4; p.Wq = 2 * (!b || w0 <= b[0] || w0 >= b[1] ? w0 : b[0] - 0.5); } // fender rear feet
  return p;
}

// Foot positions only (no tubes), in the same order cageGraph(p).feet lists them. The foot-site snap evaluates
// thousands of candidate layouts with this; test/feet.mjs checks it against cageGraph over random cages.
export function cageFeet(p) {
  const F = [], hoopFeet = (u, w) => F.push([u, w / 2, 0], [u, -w / 2, 0]);
  const vFoot = () => { if (p.hoopBrace === 'V') F.push([0, 0, 0]); };
  const { L } = p;
  switch (CAGE_STYLES.includes(p.style) ? p.style : 'chase') {
    case 'chase': hoopFeet(0, p.Wf); vFoot(); F.push([L, p.Wr / 2, 0], [L, -p.Wr / 2, 0]); break;
    case 'tower': hoopFeet(0, p.Wf); vFoot(); F.push([L, p.Wr / 2, 0], [L, -p.Wr / 2, 0]); break;
    case 'warren': {
      const n = Math.max(2, Math.min(5, Math.round(p.bays)));
      hoopFeet(0, p.Wd); hoopFeet(L, p.Wd);
      for (const sg of [1, -1]) for (let i = 0; i < n; i++) F.push([((L * i) / n + (L * (i + 1)) / n) / 2, sg * p.Wd / 2, 0]);
      break;
    }
    case 'double': hoopFeet(0, p.Wf); vFoot(); hoopFeet(L, p.Wr); break;
    case 'fender': hoopFeet(0, p.Wf); vFoot(); F.push([L, p.Wq / 2, 0], [L, -p.Wq / 2, 0]); break;
    case 'tripod': hoopFeet(0, p.Wf); if (p.hoopBrace === 'V') { /* tripod turns V into X */ } F.push([L, 0, 0]); for (const sg of [1, -1]) F.push([p.midU * L, sg * p.Wmid / 2, 0]); break;
    case 'sport': hoopFeet(0, p.Wf); for (const sg of [1, -1]) F.push([L * p.kickU, sg * p.Wf / 2 * 0.92, 0]); break;
  }
  return F;
}

// Foot bosses: each ball is big enough that every tube leaving it clears the boss top by 0.5 mm (a shallow kicker
// needs a bigger ball); the ball sits `dip` down in the boss; the boss is 0.8 mm wider than the ball (at least footR).
// Shared by the solid builder (modules/cage.js) and the foot-site check (kernel.js), so both use the same sizes.
export function footBosses(G, p, footR) {
  const { bossH, dip, ballK } = CAGE_FOOT;
  const footOf = (q) => G.feet.findIndex((f) => len(sub(f, q)) < 1e-6);
  const tr = G.feet.map(() => 0);
  for (const t of G.tubes) for (const e of [t.pts[0], t.pts[t.pts.length - 1]]) { const k = footOf(e); if (k >= 0) tr[k] = Math.max(tr[k], t.od / 2); }
  const rb = tr.map((r, k) => {
    let R = ballK * (r || p.od / 2);
    for (const t of G.tubes) for (const [i, j] of [[0, 1], [t.pts.length - 1, t.pts.length - 2]]) {
      if (footOf(t.pts[i]) !== k) continue;
      const rt = t.od / 2, dv = sub(t.pts[j], [t.pts[i][0], t.pts[i][1], bossH + R - dip]), al = Math.atan2(dv[2], Math.hypot(dv[0], dv[1]));
      while (R < rt + 8 && R + Math.sqrt(Math.max(0, R * R - rt * rt)) * Math.sin(al) - rt * Math.cos(al) < dip + 0.5) R += 0.1;
    }
    return R;
  });
  return { rb, fr: rb.map((r) => Math.max(footR, r + 0.8)), zb: rb.map((r) => bossH + r - dip), footOf };
}

// ---------------- graph checks (no solids) ----------------
// Smallest angle where a tube end meets its host tube, longest unbraced main span, open panels.
export function graphChecks(G) {
  const out = { minAngle: 180, minAt: null, longSpan: 0, open: false };
  const segs = []; for (const t of G.tubes) for (let i = 0; i < t.pts.length - 1; i++) segs.push({ t, a: t.pts[i], b: t.pts[i + 1] });
  // the host is a tube the end lands on part-way along (not another tube that merely starts at the same place)
  const hostDir = (q, self) => {
    let best = null, bd = Infinity;
    for (const s of segs) {
      if (s.t === self) continue;
      const e0 = s.t.pts[0], e1 = s.t.pts[s.t.pts.length - 1];
      if (len(sub(q, e0)) < s.t.od || len(sub(q, e1)) < s.t.od) continue;
      const ab = sub(s.b, s.a), L2 = dot(ab, ab) || 1, tt = Math.max(0, Math.min(1, dot(sub(q, s.a), ab) / L2));
      const d = len(sub(q, add(s.a, mul(ab, tt))));
      if (d < s.t.od / 2 + 0.05 && d < bd) { bd = d; best = nrm(ab); }
    }
    return best;
  };
  for (const t of G.tubes) {
    for (const [e, nb] of [[t.pts[0], t.pts[1]], [t.pts[t.pts.length - 1], t.pts[t.pts.length - 2]]]) {
      const h = hostDir(e, t); if (!h) continue;
      const d = nrm(sub(nb, e)); const a = (Math.acos(Math.min(1, Math.abs(dot(d, h)))) * 180) / Math.PI;
      if (a < out.minAngle) { out.minAngle = a; out.minAt = t.id; }
    }
  }
  // unbraced span: straight main-tube runs between attachment points
  for (const t of G.tubes) {
    if (t.kind !== 'main') continue;
    const att = [0];
    const L = t.pts.reduce((acc, q, i) => (i ? acc + len(sub(q, t.pts[i - 1])) : 0), 0);
    let run = 0; const cum = [0]; for (let i = 1; i < t.pts.length; i++) { run += len(sub(t.pts[i], t.pts[i - 1])); cum.push(run); }
    for (const j of G.joints) { if (j.tube === t.id) continue; let bd = Infinity, bs = 0; for (let i = 0; i < t.pts.length - 1; i++) { const a = t.pts[i], ab = sub(t.pts[i + 1], a), L2 = dot(ab, ab) || 1, tt = Math.max(0, Math.min(1, dot(sub(j.at, a), ab) / L2)), d = len(sub(j.at, add(a, mul(ab, tt)))); if (d < bd) { bd = d; bs = cum[i] + tt * Math.sqrt(L2); } } if (bd < t.od) att.push(bs); }
    att.push(L); att.sort((a, b) => a - b);
    for (let i = 1; i < att.length; i++) out.longSpan = Math.max(out.longSpan, att[i] - att[i - 1]);
  }
  // v0.6.2: smallest angle between two tubes leaving one joint or foot, and the largest gap from a tube end to its host
  const nodes = [...G.joints.map((j) => j.at), ...G.feet];
  const dirsAt = (t, P) => { const r = []; for (let i = 0; i < t.pts.length - 1; i++) { const a = t.pts[i], ab = sub(t.pts[i + 1], a), L2 = dot(ab, ab) || 1, u = Math.max(0, Math.min(1, dot(sub(P, a), ab) / L2)), c = add(a, mul(ab, u)); if (len(sub(P, c)) > t.od / 2) continue; for (const q of [a, t.pts[i + 1]]) { const v = sub(q, c); if (len(v) > 0.3) r.push(nrm(v)); } } return r; };
  out.nodeAngle = 180; out.nodeAt = null;
  for (const P of nodes) { const ts = G.tubes.map((t) => [t, dirsAt(t, P)]).filter((x) => x[1].length); for (let i = 0; i < ts.length; i++) for (let k = i + 1; k < ts.length; k++) for (const u of ts[i][1]) for (const v of ts[k][1]) { const a = (Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180) / Math.PI; if (a < out.nodeAngle) { out.nodeAngle = a; out.nodeAt = `${ts[i][0].id}/${ts[k][0].id}`; } } }
  out.endGap = 0; out.endGapAt = null;
  const footAt = (q) => G.feet.some((f) => len(sub(f, q)) < 1e-6);
  for (const t of G.tubes) for (const e of [t.pts[0], t.pts[t.pts.length - 1]]) { if (footAt(e)) continue; let bd = Infinity; for (const s of segs) { if (s.t === t) continue; const ab = sub(s.b, s.a), L2 = dot(ab, ab) || 1, tt = Math.max(0, Math.min(1, dot(sub(e, s.a), ab) / L2)); bd = Math.min(bd, len(sub(e, add(s.a, mul(ab, tt))))); } if (bd > out.endGap) { out.endGap = bd; out.endGapAt = t.id; } }
  // v0.6.2: two tubes that aren't joined passing within CAGE_JOINT.keep of touching (outside every shared node's
  // wedge, which nodeAngle judges), and two tube ends crowding each other
  const wedges = [];
  for (const P of nodes) { const ts = G.tubes.map((t) => [t, dirsAt(t, P)]).filter((x) => x[1].length); for (let i = 0; i < ts.length; i++) for (let k = i + 1; k < ts.length; k++) { let th = 180; for (const u of ts[i][1]) for (const v of ts[k][1]) th = Math.min(th, (Math.acos(Math.max(-1, Math.min(1, dot(u, v)))) * 180) / Math.PI); wedges.push({ P, a: ts[i][0], b: ts[k][0], reach: ((ts[i][0].od + ts[k][0].od) / 2 + 1) / Math.max(0.05, Math.sin((th * Math.PI) / 360)) + 1 }); } }
  out.nearMiss = Infinity; out.nearAt = null;
  for (let i = 0; i < segs.length; i++) for (let k = i + 1; k < segs.length; k++) {
    const A = segs[i], B = segs[k]; if (A.t === B.t) continue;
    const { d, c } = segSeg(A.a, A.b, B.a, B.b), R = (A.t.od + B.t.od) / 2, m = Math.abs(d - R);
    if (m >= out.nearMiss || m >= 1.5) continue;
    if (wedges.some((w) => ((w.a === A.t && w.b === B.t) || (w.a === B.t && w.b === A.t)) && len(sub(c, w.P)) < w.reach)) continue;
    if (G.joints.some((j) => len(sub(j.at, c)) < R + 2) || G.feet.some((f) => len(sub(f, c)) < R + 2)) continue;
    out.nearMiss = m; out.nearAt = `${A.t.id}/${B.t.id}`;
  }
  // v0.6.6: a brace that runs alongside a main tube (within both radii + keep of its axis) for more than one main-tube
  // diameter, away from where it joins: from most views it looks hung under that tube rather than joined to it.
  // At a joint only a fixed ball-sized zone is excused (not nearMiss's angle-based wedge, which grows as the angle
  // shrinks and so excuses exactly the shallow runs this is about).
  out.shadow = 0; out.shadowAt = null;
  {
    const mains = G.tubes.filter((t) => t.kind === 'main');
    const nodesAll = [...G.joints.map((j) => j.at), ...G.feet];
    for (const t of G.tubes) {
      if (t.kind === 'main') continue;
      const rb = t.od / 2, step = 0.5;
      for (const h of mains) {
        const lim = h.od / 2 + rb + CAGE_JOINT.keep, excuse = (CAGE_JOINT.ball * h.od) / 2 + rb;
        let run = 0, best = 0;
        for (let i = 0; i < t.pts.length - 1; i++) {
          const A = t.pts[i], B = t.pts[i + 1], L = len(sub(B, A)), n = Math.max(1, Math.ceil(L / step));
          for (let k = 0; k <= n; k++) {
            const q = lerp(A, B, k / n);
            let d = Infinity; for (let j = 0; j < h.pts.length - 1; j++) { const a = h.pts[j], ab = sub(h.pts[j + 1], a), L2 = dot(ab, ab) || 1, u = Math.max(0, Math.min(1, dot(sub(q, a), ab) / L2)); d = Math.min(d, len(sub(q, add(a, mul(ab, u))))); }
            const near = d < lim && !nodesAll.some((P) => len(sub(P, q)) < excuse);
            if (near) { run += L / n; best = Math.max(best, run); } else run = 0;
          }
        }
        if (best > out.shadow) { out.shadow = best; out.shadowAt = `${t.id}/${h.id}`; }
      }
    }
    out.shadowLim = Math.max(...mains.map((m) => m.od), 0);
  }
  out.crowd = Infinity; out.crowdAt = null;
  for (let i = 0; i < G.joints.length; i++) for (let k = i + 1; k < G.joints.length; k++) {
    const a = G.joints[i], b = G.joints[k]; if (a.tube === b.tube) continue;
    const dd = len(sub(a.at, b.at)); if (dd <= 0.5) continue; // one shared node
    const gap = dd - a.r - b.r; if (gap < out.crowd) { out.crowd = gap; out.crowdAt = `${a.tube}/${b.tube}`; }
  }
  out.open = G.p && G.p.hoopBrace === 'none' && ['chase', 'tower', 'double', 'fender'].includes(G.p.style) && G.p.Wt / Math.max(1, G.p.H) > 2;
  return out;
}

// Seeded PRNG (mulberry32), so a seed always gives the same cage.
export function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// The randomizer's ranges (fractions of the envelope unless noted). Locks keep the recipe's value.
export const CAGE_RANGES = { H: [0.55, 1.15], Wt: [0.8, 1.0], Wr: [0.45, 1.0], lean: [-6, 12], bendR: [1.5, 3.0], H2: [0.45, 0.8], tailH: [0.3, 0.6], rearFrac: [0.4, 0.8], midU: [0.45, 0.65], kickU: [0.35, 0.6], barH: [10, 20], notch: [6, 16] };
export const CAGE_LOCKABLE = ['style', 'H', 'width', 'lean', 'bracing', 'tube'];
// One random draw of cage parameters (before validation). env = the derived envelope; locks = CAGE_LOCKABLE subset.
export function drawCage(cur, env, seed, locks = []) {
  const R = rng(seed), U = (a, b) => a + (b - a) * R(), pick = (arr) => arr[Math.floor(R() * arr.length) % arr.length];
  const lk = new Set(locks), c = { ...cur };
  let style = cur.style;
  if (!lk.has('style')) { const tot = Object.values(CAGE_FAMILY_WEIGHT).reduce((a, b) => a + b, 0); let x = R() * tot; for (const [k, w] of Object.entries(CAGE_FAMILY_WEIGHT)) { x -= w; if (x <= 0) { style = k; break; } } }
  else R();
  c.style = style;
  const Hb = env.H, Wb = env.Wf;
  const H = Math.round(Hb * U(...CAGE_RANGES.H)); if (!lk.has('H')) c.H = H;
  const Hn = c.H == null ? Hb : +c.H;
  const wt = Math.round(Wb * U(...CAGE_RANGES.Wt)), wr = Math.round(Math.max(30, Wb * U(...CAGE_RANGES.Wr)));
  if (!lk.has('width')) { c.Wt = wt; c.Wr = wr; c.Wf = null; }
  const lean = Math.round(U(...CAGE_RANGES.lean)); if (!lk.has('lean')) c.lean = style === 'sport' ? Math.abs(lean) : lean;
  const bend = Math.round(env.od * U(...CAGE_RANGES.bendR) * 10) / 10; if (!lk.has('tube')) c.bendR = bend;
  c.H2 = Math.round(Hn * U(...CAGE_RANGES.H2)); c.tailH = Math.round(Hn * U(...CAGE_RANGES.tailH));
  c.rearFrac = Math.round(U(...CAGE_RANGES.rearFrac) * 100) / 100; c.midU = Math.round(U(...CAGE_RANGES.midU) * 100) / 100;
  c.kickU = Math.round(U(...CAGE_RANGES.kickU) * 100) / 100; c.barH = Math.round(U(...CAGE_RANGES.barH)); c.notch = Math.round(U(...CAGE_RANGES.notch));
  const hb = pick(['X', '/', 'V', 'none']), top = pick(['flat', 'flat', 'arch', 'notch']), roof = pick(['X', 'spine']), planX = R() < 0.6, rearBar = R() < 0.7, bays = pick([2, 3, 4]);
  if (!lk.has('bracing')) { c.hoopBrace = hb; c.roof = roof; c.planX = planX; c.rearBar = rearBar; c.bays = bays; }
  c.hoopTop = top;
  c.seed = seed;
  return c;
}
// Score a validated draw (higher is better): triangulated, short spans, angles well above the limit.
export function scoreCage(chk) {
  return Math.min(chk.minAngle, 60) / 60 - Math.max(0, chk.longSpan - 70) / 100 - (chk.open ? 0.4 : 0);
}
