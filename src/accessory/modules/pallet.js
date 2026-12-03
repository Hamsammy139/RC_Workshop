// ---- modules/pallet.js ----
self.__ACC['modules/pallet.js'] = (function () {
'use strict';
// modules/pallet.js — Module 1: wooden pallets (spec §3–§4). v0.1: stringer construction.
// layoutPallet() works in REAL millimetres and knows nothing about printing; buildPallet() scales the layout,
// applies print-only adjustments (min wall) and returns one Solid per part.
// Frame: X along the stringers (pallet length), Y across (width), Z up; origin at floor centre.
const { Solid } = self.__ACC['csg.js'];
const { IN, UNITS, fmtU, f2, clone } = self.__ACC['kernel.js'];
const EPS = 0.5; // real mm: closure / overlap tolerance

// ---------- deck rows ----------
// Widths for an n-board deck: lead boards at both ends, inner boards between.
const widthsOf = (d) => Array.from({ length: d.n }, (_, k) => (k === 0 || k === d.n - 1 ? d.wl : d.wi));

// Place boards along [0, L] from a gap list (n − 1 gaps). Returns [{x0, x1}].
function placeByGaps(ws, gaps) {
  const out = []; let x = 0;
  for (let k = 0; k < ws.length; k++) { out.push({ x0: x, x1: x + ws[k] }); x += ws[k] + (k < gaps.length ? gaps[k] : 0); }
  return out;
}
const evenGaps = (ws, L) => { const n = ws.length; const g = n > 1 ? (L - ws.reduce((a, b) => a + b, 0)) / (n - 1) : 0; return Array(Math.max(0, n - 1)).fill(g); };

function deckRow(d, L, mode, notches) {
  const ws = widthsOf(d);
  if (ws.length === 1) return { boards: [{ x0: (L - ws[0]) / 2, x1: (L + ws[0]) / 2 }], mode: 'centre' };
  if (mode === 'fixed') return { boards: placeByGaps(ws, Array(ws.length - 1).fill(d.gap)), mode };
  if (mode === 'custom') {
    const g = (d.gaps || []).slice(0, ws.length - 1);
    while (g.length < ws.length - 1) g.push(d.gap);
    return { boards: placeByGaps(ws, g), mode };
  }
  if (mode === 'notch' && notches) {
    // Lead boards at the ends; inner boards fill the solid stretch between the notches' inner ends (spec §3.3:
    // the wide openings sit right under the notches). Ref A: 5.5 · 9.5 · 3.5 · 3.75 · 3.5 · 3.75 · 3.5 · 9.5 · 5.5.
    const a = notches.innerA, b = notches.innerB, inner = ws.slice(1, -1), sum = inner.reduce((p, q) => p + q, 0);
    if (b - a >= sum - EPS) {
      const boards = [{ x0: 0, x1: ws[0] }];
      if (inner.length === 1) boards.push({ x0: (a + b - inner[0]) / 2, x1: (a + b + inner[0]) / 2 });
      else if (inner.length > 1) { const g = (b - a - sum) / (inner.length - 1); let x = a; for (const w of inner) { boards.push({ x0: x, x1: x + w }); x += w + g; } }
      boards.push({ x0: L - ws[ws.length - 1], x1: L });
      return { boards, mode };
    }
    return { boards: placeByGaps(ws, evenGaps(ws, L)), mode: 'even', fallback: 'inner boards do not fit between the notches' };
  }
  return { boards: placeByGaps(ws, evenGaps(ws, L)), mode: 'even', fallback: mode === 'notch' ? 'no notches to align to' : null };
}

// Notch end geometry: the fillet of radius r joins the notch top (height d) to the opening at the bottom edge.
// run = horizontal length of the curved end. r ≤ d: quarter arc + vertical; r > d: partial arc meeting the bottom edge.
function notchRun(r, d) { if (r <= 0) return 0; return r <= d ? r : Math.sqrt(Math.max(0, 2 * r * d - d * d)); }

// ---------- layout (real mm) ----------
function layoutPallet(r) {
  const P = r.pal, T = r.top, S = r.str;
  const L = P.L, W = P.W, single = P.faces === 'single', reversible = P.faces === 'reversible';
  const B = reversible ? { ...T, pattern: T.spacing } : r.bot;
  const inset = P.edge === 'wing' ? Math.max(0, P.wing) : 0;
  const tb = single ? 0 : B.t, tt = T.t, sh = S.h;
  const H = tb + sh + tt;
  const lay = { L, W, H, tb, tt, sh, inset, single, reversible, fallbacks: [] };

  // stringers (y positions)
  let centres;
  if (S.place === 'custom' && S.pos && S.pos.length) centres = S.pos.map((p) => p - W / 2);
  else {
    const n = Math.max(2, S.n | 0), y0 = -W / 2 + inset + S.w / 2, y1 = W / 2 - inset - S.w / 2;
    centres = Array.from({ length: n }, (_, k) => y0 + ((y1 - y0) * k) / (n - 1));
  }
  lay.stringers = centres.map((c, k) => ({ id: `stringer-${k + 1}`, y0: c - S.w / 2, y1: c + S.w / 2 }));

  // notches (x ranges at the bottom edge of every stringer)
  if (S.notch) {
    const a0 = S.ne, a1 = S.ne + S.nl;
    lay.notch = { a0, a1, b0: L - a1, b1: L - a0, d: S.nd, r: S.nr, innerA: a1, innerB: L - a1 };
  } else lay.notch = null;

  // decks
  const top = deckRow(T, L, T.spacing, null);
  lay.top = top.boards.map((b, k) => ({ id: `top-${k + 1}`, ...b }));
  lay.topMode = top.mode;
  if (!single) {
    const bot = deckRow(B, L, reversible ? T.spacing : B.pattern, lay.notch);
    lay.bot = bot.boards.map((b, k) => ({ id: `bottom-${k + 1}`, ...b }));
    lay.botMode = bot.mode; if (bot.fallback) lay.fallbacks.push(`Bottom deck spaced evenly: ${bot.fallback}.`);
  } else lay.bot = [];
  return lay;
}

// ---------- facts used by checks + metrics (real mm) ----------
function analyzePallet(lay) {
  const A = {};
  const closure = (row) => (row.length ? lay.L - row[row.length - 1].x1 : 0);
  const minGap = (row) => { let m = Infinity; for (let k = 1; k < row.length; k++) m = Math.min(m, row[k].x0 - row[k - 1].x1); return m; };
  A.topClose = closure(lay.top); A.topMinGap = minGap(lay.top);
  A.botClose = closure(lay.bot); A.botMinGap = minGap(lay.bot);
  // stringers: overlap / outside the deck
  A.strMinGap = Infinity; const st = lay.stringers;
  for (let k = 1; k < st.length; k++) A.strMinGap = Math.min(A.strMinGap, st[k].y0 - st[k - 1].y1);
  A.strOutside = st.some((s) => s.y0 < -lay.W / 2 - EPS || s.y1 > lay.W / 2 + EPS);
  A.strClear = st.length > 1 ? Math.max(...st.slice(1).map((s, k) => s.y0 - st[k].y1)) : 0;
  // notches
  const N = lay.notch;
  if (N) {
    A.notchDepthRatio = N.d / lay.sh;
    A.notchPastMid = N.a1 > lay.L / 2 - 1 || N.a0 < 0;
    A.notchRun = notchRun(N.r, N.d);
    A.notchFlat = (N.a1 - N.a0) - 2 * A.notchRun;
    A.blocked = lay.bot.filter((b) => [[N.a0, N.a1], [N.b0, N.b1]].some(([a, c]) => b.x1 > a + EPS && b.x0 < c - EPS)).map((b) => b.id);
    A.notchFloor = (x0, x1) => lay.bot.some((b) => b.x0 < x0 + EPS && b.x1 > x1 - EPS);
  } else A.blocked = [];
  // fork openings
  A.openings = [];
  const ends = Math.max(0, st.length - 1);
  if (ends) A.openings.push({ face: 'ends', count: ends * 1, w: A.strClear, h: lay.sh, label: 'stringer ends' });
  if (N) {
    const under = A.blocked.length > 0;
    A.openings.push({ face: 'sides', count: 2, w: N.a1 - N.a0, h: N.d + (under ? 0 : lay.tb), label: 'through notches', blocked: under });
  }
  A.entry = N && !A.blocked.length ? 'Partial 4-way' : '2-way';
  // pallet-jack path from the stringer ends: an opening behind each lead board for the load wheels
  if (lay.single) A.jack = { ok: true, gap: Infinity };
  else if (lay.bot.length >= 2) { const g = lay.bot[1].x0 - lay.bot[0].x1; A.jack = { ok: g >= 6 * IN, gap: g }; }
  else A.jack = { ok: true, gap: Infinity };
  return A;
}

// ---------- geometry (model mm) ----------
// opt: { s: scale factor, minWall, thicken }. Returns { parts: [{id, kind, solid}], thick: [notes], dims }.
function buildPallet(lay, opt) {
  const s = opt.s, X = (x) => x * s - (lay.L * s) / 2;
  const H = lay.H * s, W2 = (lay.W * s) / 2;
  const thick = [];
  const grow = (v, what) => { if (opt.thicken && v < opt.minWall) { thick.push(`${what} ${v.toFixed(2)} → ${opt.minWall.toFixed(2)} mm`); return opt.minWall; } return v; };
  const tt = grow(lay.tt * s, 'Top deck'), tb = lay.single ? 0 : grow(lay.tb * s, 'Bottom deck');
  const zStr0 = lay.tb * s, zStr1 = H - lay.tt * s; // stringers keep their real span; thickened decks overlap them
  const parts = [];
  for (const b of lay.top) parts.push({ id: b.id, kind: 'top', solid: Solid.box(X(b.x0), X(b.x1), -W2, W2, H - tt, H) });
  for (const b of lay.bot) parts.push({ id: b.id, kind: 'bottom', solid: Solid.box(X(b.x0), X(b.x1), -W2, W2, 0, tb) });
  let sw = lay.stringers.length ? (lay.stringers[0].y1 - lay.stringers[0].y0) * s : 0;
  const swP = grow(sw, 'Stringer width');
  if (swP !== sw) thick.splice(thick.length - 1, 1, `Stringers ${sw.toFixed(2)} → ${swP.toFixed(2)} mm wide`);
  const prof = stringerProfile(lay, s);
  for (const st of lay.stringers) {
    let y0 = st.y0 * s, y1 = st.y1 * s;
    if (swP > sw) { const c = (y0 + y1) / 2; y0 = c - swP / 2; y1 = c + swP / 2; if (y0 < -W2) { y1 += -W2 - y0; y0 = -W2; } if (y1 > W2) { y0 -= y1 - W2; y1 = W2; } }
    parts.push({ id: st.id, kind: 'stringer', solid: Solid.prism(prof.map(([x, z]) => [z, x]), [], y0, y1, 'y') });
  }
  return { parts, thick, dims: { L: lay.L * s, W: lay.W * s, H, tt, tb, sh: (zStr1 - zStr0), sw: swP } };
}

// Stringer side profile in (x, z), model mm, CCW. Notches cut from the bottom edge with filleted ends.
function stringerProfile(lay, s) {
  const X = (x) => x * s - (lay.L * s) / 2;
  const z0 = lay.tb * s, z1 = (lay.H - lay.tt) * s, L0 = X(0), L1 = X(lay.L);
  const N = lay.notch;
  if (!N) return [[L0, z0], [L1, z0], [L1, z1], [L0, z1]];
  const d = N.d * s;
  // clamp the radius so the two curved ends never overlap
  let r = Math.max(0, N.r * s); while (r > 0 && 2 * notchRun(r, d) > (N.a1 - N.a0) * s - 1e-3) r *= 0.95;
  const seg = 8;
  const notchPts = (a, b) => { // bottom edge from x=a to x=b replaced by the notch outline (left → right)
    const pts = [];
    if (r <= 1e-6) return [[a, z0], [a, z0 + d], [b, z0 + d], [b, z0]];
    const run = notchRun(r, d), cz = z0 + d - r; // arc centres sit r below the notch top
    const cxA = a + run, cxB = b - run;
    // left end: from (a, z0) up the (optional) vertical, then the arc to (cxA, z0 + d)
    pts.push([a, z0]);
    if (r <= d) { pts.push([a, cz]); }
    const a0 = r <= d ? Math.PI : Math.atan2(z0 - cz, a - cxA); // angle of the start point about the left centre
    for (let k = 1; k <= seg; k++) { const t = a0 + ((Math.PI / 2 - a0) * k) / seg; pts.push([cxA + r * Math.cos(t), cz + r * Math.sin(t)]); }
    // right end mirrors the left
    const b0 = r <= d ? 0 : Math.atan2(z0 - cz, b - cxB);
    for (let k = 0; k < seg; k++) { const t = Math.PI / 2 + ((b0 - Math.PI / 2) * k) / seg; pts.push([cxB + r * Math.cos(t), cz + r * Math.sin(t)]); }
    if (r <= d) pts.push([b, cz]);
    pts.push([b, z0]);
    return pts;
  };
  const out = [[L0, z0], ...notchPts(X(N.a0), X(N.a1)), ...notchPts(X(N.b0), X(N.b1)), [L1, z0], [L1, z1], [L0, z1]];
  // drop duplicate consecutive points
  return out.filter((p, k) => { const q = out[(k + out.length - 1) % out.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
}

// =====================================================================================================
// Module definition (next-steps §3.1)
// =====================================================================================================
const i = (v) => +(v * IN).toFixed(4);
// Reference A: North American 48 × 40 in stringer pallet, partial 4-way (spec §3.3)
const REF_A = {
  pal: { type: 'stringer', L: i(48), W: i(40), faces: 'double', edge: 'flush', wing: i(1.5) },
  top: { n: 7, t: i(0.63), wi: i(3.5), wl: i(5.5), spacing: 'even', gap: i(3.25), gaps: [] },
  bot: { pattern: 'notch', n: 5, t: i(0.63), wi: i(3.5), wl: i(5.5), gap: i(3.75), gaps: [] },
  str: { n: 3, w: i(1.38), h: i(3.5), place: 'even', pos: [], notch: true, nl: i(9), nd: i(1.38), ne: i(6), nr: i(1.5) },
};
const merge = (base, over) => clone(Object.fromEntries(Object.entries(base).map(([k, v]) => [k, { ...v, ...(over[k] || {}) }])));
const PRESETS = {
  na4840: { label: '48 × 40 stringer, notched', units: 'in', data: merge(REF_A, {}) },
  na4840two: { label: '48 × 40 stringer, 2-way (no notches)', units: 'in', data: merge(REF_A, { str: { notch: false }, bot: { pattern: 'even' } }) },
  na4840plain: { label: '48 × 40 stringer, plain deck (all 3½ in boards)', units: 'in', data: merge(REF_A, { top: { t: i(0.75), wl: i(3.5) }, bot: { t: i(0.75), wl: i(3.5), pattern: 'even' }, str: { w: i(1.5), notch: false } }) },
  na4840heavy: { label: '48 × 40 stringer, heavy (4 stringers, ¾ in decks)', units: 'in', data: merge(REF_A, { top: { n: 9, t: i(0.75) }, bot: { t: i(0.75) }, str: { n: 4, w: i(1.5) } }) },
  sq42: { label: '42 × 42 stringer, square', units: 'in', data: merge(REF_A, { pal: { L: i(42), W: i(42) }, str: { nl: i(7.5) } }) },
  skid: { label: 'Single-face skid (no bottom deck)', units: 'in', data: merge(REF_A, { pal: { faces: 'single' }, str: { notch: false } }) },
};

// Longest unsupported span per orientation (model mm). Single-face on its side leaves cantilevers (count double).
function bridgeSpans(lay, A, d, s) {
  const clear = A.strClear * s, flat = lay.notch ? Math.max(0, A.notchFlat) * s : 0;
  return { side: lay.single ? 2 * d.sh : d.sh, topDown: lay.single ? 0 : clear, upright: Math.max(clear, flat) };
}
// Presets are valid by construction; these only fire if a size stretch ever breaks a layout (no fix: reset size).
function palletProblems(lay, A) {
  const out = [];
  if (Math.abs(A.topClose) > EPS || A.topMinGap < -EPS) out.push('Top deck boards overlap at this size.');
  if (!lay.single && !lay.reversible && (Math.abs(A.botClose) > EPS || A.botMinGap < -EPS)) out.push('Bottom deck boards overlap at this size.');
  if (A.strMinGap < -EPS || A.strOutside) out.push('Stringers overlap at this size.');
  if (lay.notch && A.blocked.length) out.push('A bottom board sits under a notch at this size.');
  if (lay.notch && (A.notchDepthRatio > 0.5 + 1e-6 || A.notchPastMid)) out.push('Notches no longer fit the stringers at this size.');
  return out;
}
const natural = (d) => [d.pal.L, d.pal.W, (d.pal.faces === 'single' ? 0 : d.bot.t) + d.str.h + d.top.t];

// Smart axes (simplify §2.2): X/Y set the pallet length/width and the gaps re-solve (boards keep their real width;
// they shrink only when the pallet does); Z scales deck thickness, stringer height and notch depth together.
function sizedData(d0, size) {
  const n0 = natural(d0), fx = size.x / n0[0], fy = size.y / n0[1], fz = size.z / n0[2], r = clone(d0);
  r.pal.L = size.x; r.pal.W = size.y;
  for (const k of ['top', 'bot']) r[k].t *= fz;
  r.str.h *= fz; r.str.nd *= fz; r.str.ne *= fx; r.str.nl *= fx; r.str.nr *= Math.min(fx, fz);
  if (fx < 1) for (const k of ['top', 'bot']) { r[k].wi *= fx; r[k].wl *= fx; r[k].gap *= fx; }
  if (fy < 1) { r.str.w *= fy; r.pal.wing *= fy; }
  return r;
}

const MODULE = {
  key: 'pallet', label: 'Pallet', presets: PRESETS, defaultPreset: 'na4840',
  orientations: [['side', 'On side'], ['topDown', 'Top deck down'], ['upright', 'Upright (bottom deck down)']],
  axes: () => ({ x: 'X length (along stringers)', y: 'Y width (board length)', z: 'Z height', links: [] }),
  paints: () => ({ top: { label: 'Top deck', color: '#C9A46B' }, bottom: { label: 'Bottom deck', color: '#A9845A' }, stringer: { label: 'Stringers', color: '#8A6A45' } }),
  natural: (d) => natural(d),
  build(m, { s }) {
    const pr = m.print, u = m.units, Ul = UNITS[u].label, n0 = natural(m.data);
    const size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
    const r = { ...sizedData(m.data, size), units: u, print: pr };
    const lay = layoutPallet(r), A = analyzePallet(lay);
    const b = buildPallet(lay, { s, minWall: pr.minWall, thicken: pr.thicken });
    const d = b.dims;
    const parts = b.parts.map((p) => ({ id: p.id, paint: p.kind, solid: p.solid, group: 'main', merge: 'union' }));
    const spans = bridgeSpans(lay, A, d, s);
    const orients = {
      side: { label: 'On side', span: spans.side, fn: (p) => [p[0], d.H / 2 - p[2], p[1] + d.W / 2] },
      topDown: { label: 'Top deck down', span: spans.topDown, fn: (p) => [p[0], -p[1], d.H - p[2]] },
      upright: { label: 'Upright (bottom deck down)', span: spans.upright, fn: (p) => p },
    };
    const thin = [['Top deck boards', d.tt], ...(lay.single ? [] : [['Bottom deck boards', d.tb]]), ['Stringers (width)', d.sw],
      ['Narrowest deck board', Math.min(r.top.wi, r.top.wl, ...(lay.single ? [] : [r.bot.wi, r.bot.wl])) * s]];
    if (lay.notch) thin.push(['Stringer above notch', (lay.sh - lay.notch.d) * s]);
    const checks = palletProblems(lay, A).map((msg) => ({ lvl: 'bad', msg, fix: { label: 'Reset size', apply: (v) => { const y = clone(v); y.size = null; return y; } } }));
    const gaps = [A.topMinGap, ...(lay.single ? [] : [A.botMinGap])].filter((g) => Number.isFinite(g) && g > 0).map((g) => g * s);
    if (gaps.length && Math.min(...gaps) < pr.nozzle) checks.push({ lvl: 'warn', msg: `Smallest board gap is ${f2(Math.min(...gaps))} mm: narrower than one ${pr.nozzle} mm line, it will print closed.` });
    const op = A.openings.filter((o) => !o.blocked);
    const tiles = [
      { k: 'Boards', v: `${lay.top.length}${lay.bot.length ? ' + ' + lay.bot.length : ''}`, s: `${lay.stringers.length} stringers` },
      { k: 'Fork openings', v: String(op.reduce((a, o) => a + 2 * o.count, 0)), s: op.map((o) => `${o.count} × ${fmtU(o.w, u, 1)} × ${fmtU(o.h, u, 2)} ${Ul} per ${o.face === 'ends' ? 'end' : 'side'}`).join(' · ') },
      { k: 'Entry', v: A.entry, cls: 'small' },
    ];
    const dims = `${fmtU(size.x, u, 0)}x${fmtU(size.y, u, 0)}${u === 'mm' ? 'mm' : ''}`;
    const kind = r.pal.faces === 'single' ? 'skid' : r.str.notch ? 'stringer-notched' : 'stringer';
    const info = (id) => {
      const bd = [...lay.top, ...lay.bot].find((q) => q.id === id), st = lay.stringers.find((q) => q.id === id);
      if (bd) { const t = id.startsWith('top') ? lay.tt : lay.tb, w = bd.x1 - bd.x0; return `${id}: ${fmtU(w, u)} × ${fmtU(lay.W, u)} × ${fmtU(t, u)} ${Ul} (model ${f2(w * s)} × ${f2(lay.W * s)} × ${f2(t * s)} mm)`; }
      if (st) { const w = st.y1 - st.y0; return `${id}: ${fmtU(w, u)} × ${fmtU(lay.sh, u)} × ${fmtU(lay.L, u)} ${Ul} (model ${f2(w * s)} × ${f2(lay.sh * s)} × ${f2(lay.L * s)} mm)`; }
      return id;
    };
    return { lay, A, dims: d, parts, orients, thin, thick: b.thick, checks, tiles, real: [lay.L, lay.W, lay.H], natural: n0, measured: [lay.L, lay.W, lay.H], fileStem: `pallet-${dims}-${kind}`, info };
  },
};

return { notchRun, layoutPallet, analyzePallet, buildPallet, stringerProfile, palletProblems, sizedData, MODULE };
})();

