// ---- modules/firewood.js ----
self.__ACC['modules/firewood.js'] = (function () {
'use strict';
// modules/firewood.js — v0.23.0 of the combined designer (Cargo_and_Course_Accessories_Spec.md §10): a bundle of split firewood.
// Logs are split sections (half-round, wedge, slab) picked by a seed (C9: mount.seed; Shuffle picks another, so the same recipe
// always gives the same mesh and A-tag). They lie in columns, each on the flat top of the one below, and every log's faces below its
// widest point are 45° or steeper, so nothing overhangs: only each log's flat bottom faces down, on the bed or on a log. Lengths and
// the ±5° end cuts only ever shorten a log, and a log is never longer than the one it lies on. L3 (confirmed): a solid core fills
// the bundle's inside, inset 0.6 in and recessed 0.5 in from the ends, so it reads as dark gaps at the ends. A carry strap and a loop
// handle (45° arch). Built at the preset's real size, stretched by the typed size ÷ the preset's, scaled. Frame: logs along X.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { sweepTube } = self.__ACC['shapes.js'];
const { int, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { rng, logSection, splitLog, colorDefaults, paintsOf, floorT, thickenCtx, minFeature, grewLine } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['wood', 'Wood (ends)', 'wood'], ['bark', 'Bark', 'brown'], ['core', 'Core', 'dark'], ['strap', 'Strap', 'white']];
const bundle = (stem, l, w, h, logs) => ({ stem, l: i(l), w: i(w), h: i(h), logs });
const PRESETS = {
  small: { label: 'Small bundle (about 0.6 cu ft)', units: 'mm', data: bundle('firewood-small', 15, 9, 9, 8) },
  large: { label: 'Large bundle (about 0.75 cu ft)', units: 'mm', data: bundle('firewood-large', 16, 11, 9, 12) },
};
const DEF = (d) => ({ count: d.logs, seed: 1234, strap: true, bark: true, core: true, thickenScope: 'walls' });
const MOUNT_ROWS = [
  int('mount.count', 'Logs', 4, 20, { tip: 'How many logs. They pack in rows across the bundle, bottom row first; real split logs are at least about 2.5 in across.' }),
  { type: 'action', label: 'Shuffle', tip: 'A new random set of splits, lengths and turns (the seed is kept in the recipe and the file name).', apply: (v) => { v.mount.seed = 1 + Math.floor(Math.random() * 9998); return v; }, msg: () => 'Shuffled the logs.' },
  bool('mount.strap', 'Strap and handle', { tip: 'A carry band round the middle and a loop handle on top, its arch at 45°.' }),
];
const MORE_ROWS = [
  bool('mount.bark', 'Bark texture', { tip: 'A coarse relief on the logs\' curved faces (up to 0.08 in).' }),
  bool('mount.core', 'Core', { tip: 'A solid block inside the bundle that ties the logs into one piece; it shows as dark gaps at the ends.' }),
  int('mount.seed', 'Seed', 1, 9999, { tip: 'The seed behind the splits, lengths and turns. Shuffle picks a new one; it is in the file name.' }),
];
const natural = (d) => [d.l, d.w, d.h];
const MIN_LOG = 2.5; // in: the thinnest split log worth making
const grid = (n, W, H) => { const nc = Math.max(1, Math.round(Math.sqrt((n * W) / H))), nr = Math.ceil(n / nc); return { nc, nr }; };
const mostThatFit = (W, H) => Math.max(4, Math.min(20, Math.floor(W / i(MIN_LOG)) * Math.floor(H / i(MIN_LOG))));

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const k = { x: m.size ? size.x / r2(n0[0]) : 1, y: m.size ? size.y / r2(n0[1]) : 1, z: m.size ? size.z / r2(n0[2]) : 1 };
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [], checks = [], parts = [], tc = thickenCtx(m, mt, k, s);
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const add = (id, paint, solid) => solid && parts.push({ id, paint, solid, group: 'main', merge: 'shell', body: 'body' });
  const L = d.l, W = d.w, H = d.h, N = Math.max(4, Math.min(20, +mt.count | 0)), R = rng(mt.seed), e = i(0.02);
  const { nc, nr } = grid(N, W, H), cw = W / nc, ch = H / nr, rowN = (r) => Math.min(nc, N - r * nc);
  const gapMin = minFeature(i(0.12), 'gap', tc, 'y', 'Log gaps'), tilt5 = Math.tan((5 * Math.PI) / 180);
  // the logs, column by column: widths and lengths fall going up, so each log lies wholly on the flat top of the one below
  const cols = [];
  for (let c = 0; c < nc; c++) {
    const n = []; for (let r = 0; r < nr; r++) { const cnt = rowN(r), off = Math.floor((nc - cnt) / 2); if (c >= off && c < off + cnt) n.push(r); }
    const logs = n.map(() => ({ kind: (() => { const v = R(); return v < 0.45 ? 'round' : v < 0.8 ? 'wedge' : 'slab'; })(), w: Math.min(cw - gapMin, cw * (0.86 + 0.08 * R())), len: L - i(2) * R(), flip: R() < 0.5, t0: (2 * R() - 1), t1: (2 * R() - 1) }));
    logs.sort((a, b) => b.w - a.w); logs.sort((a, b) => b.len - a.len);
    for (let q = 1; q < logs.length; q++) { const lo = logs[q - 1], maxT = tilt5 * lo.w * Math.max(Math.abs(lo.t0), Math.abs(lo.t1)); logs[q].len = Math.min(logs[q].len, lo.len - 2 * maxT - e); logs[q].w = Math.min(logs[q].w, lo.w); }
    cols.push(n.map((r, q) => ({ r, ...logs[q] })));
  }
  if (cols[0][0]) cols[0][0].len = L; // the longest log sets the bundle's length exactly
  const cx = cols.map((col, c) => { const w = col[0] ? col[0].w : cw; return c === 0 && nc > 1 ? -W / 2 + w / 2 : c === nc - 1 && nc > 1 ? W / 2 - w / 2 : -W / 2 + cw * (c + 0.5); });
  if (nc === 1) cx[0] = 0;
  const bark = mt.bark ? minFeature(i(0.08), 'texture', tc, 'y', 'Bark') : 0, tops = cols.map(() => 0);
  let minLen = L;
  cols.forEach((col, c) => col.forEach((g) => {
    const z0 = g.r * ch - (g.r > 0 ? e : 0), h = ch + (g.r > 0 ? e : 0), sec = logSection(g.kind, g.w, h, 0.42 * g.w, g.kind === 'wedge' ? 0.72 * g.w : 0.5 * g.w, g.flip);
    const tl = [tilt5 * g.w * g.t0, tilt5 * g.w * g.t1], st = Math.max(2, Math.ceil(g.len / i(1.5)) + 1), rb = rng((+mt.seed * 31 + g.r * 7 + c * 13) | 0);
    const bv = bark ? Array.from({ length: st * sec.length }, () => bark * rb()) : null;
    const lg = splitLog(-g.len / 2, g.len / 2, cx[c], z0, sec, { tilt: tl, stations: st, bark: bv ? (p, j) => bv[j * sec.length + p] : null });
    add('log', 'bark', lg.solid);
    // the end grain: the section shrunk 0.1 in about its middle, just proud of the ends (it follows their cut)
    const my = sec.reduce((a, p) => a + p[0], 0) / sec.length, mz = h / 2, sh = Math.max(0.5, 1 - i(0.1) / Math.max(1e-6, g.w / 2)), inner = sec.map(([y, z]) => [my + (y - my) * sh, mz + (z - mz) * sh]);
    add('end', 'wood', splitLog(-g.len / 2 - e / 2, g.len / 2 + e / 2, cx[c], z0, inner, { tilt: tl, stations: 2 }).solid);
    tops[c] = Math.max(tops[c], g.r * ch + ch); minLen = Math.min(minLen, g.len - 2 * Math.max(Math.abs(tl[0]), Math.abs(tl[1])));
  }));
  // the core: inset 0.6 in from the outline, recessed 0.5 in from the shortest log's ends, up to the last full row less 0.6 in
  const fullRows = (() => { let f = 0; for (let r = 0; r < nr; r++) if (rowN(r) === nc) f++; return f; })(), cin = i(0.6), coreTop = Math.max(0, fullRows * ch - cin);
  if (mt.core && coreTop > i(0.3) && W - 2 * cin > i(0.3)) add('core', 'core', Solid.box(-minLen / 2 + i(0.5), minLen / 2 - i(0.5), -W / 2 + cin, W / 2 - cin, 0, coreTop));
  // the strap round the middle (up the outer faces and over each column, filled down to the core so nothing bridges) and the handle
  if (mt.strap) {
    const st = fl(i(0.05), 'z', 'Strap'), sy = fl(i(0.05), 'y', 'Strap'), bw = i(1.0), xa = -bw / 2, xb = bw / 2, fillTo = (z) => (mt.core ? Math.min(coreTop, z - ch) : 0);
    add('strap', 'strap', Solid.box(xa, xb, -W / 2 - sy, -W / 2 + e, 0, tops[0] + st));
    add('strap', 'strap', Solid.box(xa, xb, W / 2 - e, W / 2 + sy, 0, tops[nc - 1] + st));
    for (let c = 0; c < nc; c++) { const y0 = c === 0 ? -W / 2 - sy : -W / 2 + c * cw, y1 = c === nc - 1 ? W / 2 + sy : -W / 2 + (c + 1) * cw;
      add('strap', 'strap', Solid.box(xa, xb, y0 - e, y1 + e, Math.max(0, fillTo(tops[c])), tops[c] + st)); }
    const hr = Math.max(fl(i(0.25), 'x', 'Handle'), fl(i(0.25), 'z', 'Handle')), a = Math.min(i(1.75), W / 2 - hr), col = (y) => Math.max(0, Math.min(nc - 1, Math.floor((y + W / 2) / cw)));
    const zl = tops[col(-a)] + st, zr = tops[col(a)] + st, zf = Math.max(zl, zr);
    add('handle', 'strap', sweepTube([[0, -a, zl - hr * 0.5], [0, -a, zf], [0, 0, zf + a], [0, a, zf], [0, a, zr - hr * 0.5]], hr, 8));
  }
  // checks (spec §10.3)
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  const most = mostThatFit(W, H);
  if (cw < i(MIN_LOG) - 1e-6 || ch < i(MIN_LOG) - 1e-6) checks.push({ lvl: 'warn', msg: `${N} logs: each under ${MIN_LOG} in across, too thin for split firewood.`, fix: N > most ? fix('Most that fit', (y) => { y.mount.count = most; }) : null });
  if (!mt.core) checks.push({ lvl: 'info', msg: 'Core off: the columns of logs touch only here and there, so they may print as separate pieces.' });
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  const gl = grewLine(tc); if (gl) checks.push({ lvl: 'info', msg: gl });
  const S = (sol) => sol.map((p) => [p[0] * k.x * s, p[1] * k.y * s, p[2] * k.z * s]);
  const out = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { lying: { label: 'Lying, the logs flat', span: 0, fn: (p) => p } };
  const P = (v, ax) => v * k[ax] * s;
  const tiles = [{ k: 'Logs', v: String(N), s: `${nc} across × ${nr} up · seed ${mt.seed}` }];
  const dims = [{ id: 'log', name: 'Log height', a: [P(L / 2, 'x') + 1, P(-W / 2, 'y'), 0], b: [P(L / 2, 'x') + 1, P(-W / 2, 'y'), P(ch, 'z')], n: [1, 0, 0], value: P(ch, 'z') }];
  const measured = [L * k.x, W * k.y, H * k.z];
  return { parts: out, orients, thin: [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: `${d.stem}-s${mt.seed}`, details, dims, grid: { nc, nr }, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'firewood', label: 'Firewood', presets: PRESETS, defaultPreset: 'small', optional: true, group: 'bed', thickenScope: true,
  mountLegend: 'Firewood', moreLegend: 'Firewood: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['lying', 'Lying, the logs flat']], viewYaw: 30,
  axes: () => ({ x: 'X length', y: 'Y width', z: 'Z height', links: [] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE, grid, mostThatFit };
})();
