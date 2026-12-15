// ---- modules/crate.js ----
self.__ACC['modules/crate.js'] = (function () {
'use strict';
// modules/crate.js — v0.23.0 of the combined designer (Cargo_and_Course_Accessories_Spec.md §4): a plastic milk crate. Four grid
// walls and a grid floor (gridWall prisms that overlap at the corners: the weld rule), four corner posts, handholds in a solid top
// band, and a base inset by the wall so a crate drops into the one below. The whole shell is trimmed by a loft that rounds the
// outside corners and chamfers the base at 45°. Built at the preset's real size, stretched by the typed size ÷ the preset's, scaled.
// Bars use the shared Thicken (C5): with it on, a bar under the min wall grows to it and the windows shrink; the outside never moves.
// Frame: length along X, width along Y, height Z, base at z = 0, open top up.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { sel, int, num, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { rr, loftZ, prismXY, prismXZ, prismYZ, gridWall, colorDefaults, paintsOf } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['crate', 'Crate', 'blue'], ['fill', 'Fill (stacked crates)', 'dark']];
const crate = (stem, l, w, h, qt) => ({ stem, l: i(l), w: i(w), h: i(h), qt });
const PRESETS = {
  square: { label: 'Square (16 qt)', units: 'mm', data: crate('milk-crate-square', 13, 13, 11, 16) },
  long: { label: 'Long (24 qt)', units: 'mm', data: crate('milk-crate-long', 18.75, 13, 11, 24) },
};
const DEF = () => ({ walls: 'grid', stack: 1, cols: 5, rows: 4, floorN: 6, bar: 0.35, handholds: true, thickenScope: 'walls' });
const MOUNT_ROWS = [
  sel('mount.walls', 'Walls', [['grid', 'Grid'], ['solid', 'Solid']], { tip: 'Grid: the open windows of a dairy crate. Solid: the closed-wall crate (the handholds stay).' }),
  sel('mount.stack', 'Stack', [[1, '1'], [2, '2'], [3, '3']], { tip: 'Crates stacked as they really stack, each base dropped into the top of the one below, printed as one piece. The lower crates are filled inside (dark) so the floor above has something to print on.' }),
];
const MORE_ROWS = [
  int('mount.cols', 'Windows across', 1, 12, { show: (c) => c.m.mount.walls === 'grid', tip: 'Windows across a 13 in side; a longer side gets more in proportion.' }),
  int('mount.rows', 'Windows up', 1, 8, { show: (c) => c.m.mount.walls === 'grid' }),
  int('mount.floorN', 'Floor windows', 1, 12, { show: (c) => c.m.mount.walls === 'grid', tip: 'Windows across the floor (each way, more along a long crate).' }),
  num('mount.bar', 'Bar width', 'in (full size)', 0.1, 1.5, 0.01, { show: (c) => c.m.mount.walls === 'grid', tip: 'The bars between the windows, at full size (they scale with the crate). Thicken grows them to the min wall when they print thinner.' }),
  bool('mount.handholds', 'Handholds', { tip: 'A hand slot in the top band of each side, its top a 45° arch so it prints without supports.' }),
];
const natural = (d) => [d.l, d.w, d.h];

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const k = { x: m.size ? size.x / r2(n0[0]) : 1, y: m.size ? size.y / r2(n0[1]) : 1, z: m.size ? size.z / r2(n0[2]) : 1 };
  const pr = m.print, mw = pr.minWall, checks = [], parts = [], L = d.l, W = d.w, H = d.h;
  const add = (id, paint, solid) => solid && parts.push({ id, paint, solid, group: 'main', merge: 'shell', body: 'body' });
  const grow = (v, ax) => (pr.thicken ? Math.max(v, mw / (s * k[ax])) : v); // C5: bars and walls to the min wall
  const t0 = i(0.5), tf = i(0.4), frame = i(0.6), grid = mt.walls !== 'solid', hand = !!mt.handholds;
  const tx = grow(t0, 'x'), ty = grow(t0, 'y'), tz = grow(tf, 'z'), bar0 = i(Math.max(0.05, +mt.bar));
  const band = hand ? i(2.8) : i(1.2), bi = t0, bot = Math.max(frame, tf + bi + i(0.15)); // the base is inset by the wall (it nests in the crate below)
  // the handhold: a flat bottom, 45° corners and a 45° roof to a 1 in top (2.5 mm at 1/10, the only flat over a gap)
  const handLoop = (w) => { const hw = Math.min(i(2.25), w / 2 - frame - i(0.3)); if (hw < i(0.8)) return null;
    const b0 = H - band + i(0.2), side = i(0.35), top = i(0.5), rise = hw - top, v1 = b0 + side + i(0.15) + rise;
    return [[-hw + side, b0], [hw - side, b0], [hw, b0 + side], [hw, b0 + side + i(0.15)], [top, v1], [-top, v1], [-hw, b0 + side + i(0.15)], [-hw, b0 + side]]; };
  const shortSide = Math.min(L, W) - 2 * frame;
  const wall = (len, axU, axT) => { // the panel along u (len), its windows' count in proportion to its length
    const cols = Math.max(1, Math.round((+mt.cols * (len - 2 * frame)) / shortSide)), rows = Math.max(1, +mt.rows);
    const hl = hand ? handLoop(len) : null;
    const g = gridWall(len, H, grid ? cols : 0, grid ? rows : 0, [grow(bar0, axU), grow(bar0, 'z')], frame, { top: band, bottom: bot, peak: true, extra: hl ? [hl] : [] });
    return { ...g, cols, rows };
  };
  const sideW = wall(L, 'x'), endW = wall(W, 'y');
  const shell = [];
  for (const sy of [-1, 1]) shell.push(prismXZ(sideW.outer, sy > 0 ? W / 2 - ty : -W / 2, sy > 0 ? W / 2 : -W / 2 + ty, sideW.holes));
  for (const sx of [-1, 1]) shell.push(prismYZ(endW.outer, sx > 0 ? L / 2 - tx : -L / 2, sx > 0 ? L / 2 : -L / 2 + tx, endW.holes));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) shell.push(Solid.box(sx > 0 ? L / 2 - i(1) : -L / 2, sx > 0 ? L / 2 : -L / 2 + i(1), sy > 0 ? W / 2 - i(1) : -W / 2, sy > 0 ? W / 2 : -W / 2 + i(1), 0, H));
  // trim: the outside corners round (r 0.4) and the base steps in by the wall, then out at 45°
  const cr = i(0.4), e = i(0.02), keep = loftZ([rr(L - 2 * bi, W - 2 * bi, Math.max(e, cr - bi)), rr(L - 2 * bi, W - 2 * bi, Math.max(e, cr - bi)), rr(L, W, cr), rr(L, W, cr)], [-e, tf - i(0.05), tf - i(0.05) + bi, H + e]);
  const walls = shell.map((sol) => sol.intersect(keep));
  // the floor: a grid plate, its outline just past the base's so it welds to the walls' 45° foot
  const Lf = L - 2 * bi + 2 * e, Wf = W - 2 * bi + 2 * e, fn = Math.max(1, +mt.floorN), fl = gridWall(Lf, Wf, grid ? Math.max(1, Math.round((fn * L) / Math.min(L, W))) : 0, grid ? Math.max(1, Math.round((fn * W) / Math.min(L, W))) : 0, [grow(i(0.3), 'x'), grow(i(0.3), 'y')], frame, {});
  const sh = (loop) => loop.map(([u, v]) => [u, v - Wf / 2]);
  const floor = prismXY(sh(fl.outer), 0, tz, fl.holes.map(sh));
  const N = Math.max(1, Math.min(3, +mt.stack | 0)), dz = H - tf;
  for (let j = 0; j < N; j++) {
    const z = j * dz, mv = (sol) => (z ? sol.translate(0, 0, z) : sol);
    for (const sol of [...walls, floor]) add('crate', 'crate', mv(sol)); // each its own closed shell (overlaps merge in the slicer)
    if (j + 1 < N) add('fill', 'fill', Solid.box(-L / 2 + tx + e, L / 2 - tx - e, -W / 2 + ty + e, W / 2 - ty - e, z + tz - e, z + H + e)); // the crate above prints on it
  }
  // checks (spec §4.4)
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  const barP = Math.min(...['x', 'y', 'z'].map((a) => bar0 * s * k[a])), win = sideW.win, winP = Math.min(win[0] * s * k.x, win[1] * s * k.z, endW.win[0] * s * k.y);
  if (grid && barP < mw - 1e-9 && !pr.thicken) checks.push({ lvl: 'warn', msg: `Bars ${f2(barP)} mm: under the ${mw} mm min wall.`, fix: fix('Thicken', (y) => { y.print.thicken = true; }) });
  if (grid && barP < mw - 1e-9 && pr.thicken) checks.push({ lvl: 'info', msg: `Bars thickened to ${f2(mw)} mm; the windows are ${f2(win[0] * s * k.x)} × ${f2(win[1] * s * k.z)} mm now.` });
  if (grid && winP < 1) checks.push({ lvl: 'warn', msg: `Windows ${f2(Math.max(0, winP))} mm: under 1 mm, they close up when printed.`, fix: +mt.cols > 1 || +mt.rows > 1 || fn > 1 ? fix('Fewer windows', (y) => { y.mount.cols = Math.max(1, Math.ceil(+mt.cols / 2)); y.mount.rows = Math.max(1, Math.ceil(+mt.rows / 2)); y.mount.floorN = Math.max(1, Math.ceil(fn / 2)); }) : null });
  if (hand && !handLoop(Math.min(L, W))) checks.push({ lvl: 'info', msg: 'Handholds left out: the sides are too short for them.' });
  if (N > 1) checks.push({ lvl: 'info', msg: `Stack of ${N}: one piece. The lower crate${N > 2 ? 's are' : ' is'} filled inside (dark) so the floor above has something to print on.` });
  const S = (sol) => sol.map((p) => [p[0] * k.x * s, p[1] * k.y * s, p[2] * k.z * s]);
  const out = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const bridge = Math.max(grid ? sideW.bridge * s * k.x : 0, grid ? endW.bridge * s * k.y : 0, i(1.0) * s * Math.max(k.x, k.y));
  const orients = { upright: { label: 'Upright, open top up', span: bridge, fn: (p) => p } };
  const P = (v, ax) => v * k[ax] * s;
  const tiles = [
    { k: 'Walls', v: grid ? `${sideW.cols} × ${sideW.rows}` : 'Solid', s: grid ? `windows ${f2(win[0] * s * k.x)} × ${f2(win[1] * s * k.z)} mm` : 'closed walls' },
    ...(grid ? [{ k: 'Bars', v: f2(Math.min(grow(bar0, 'x') * s * k.x, grow(bar0, 'z') * s * k.z)), u: 'mm', s: pr.thicken ? 'thickened' : 'as the real crate' }] : []),
    ...(N > 1 ? [{ k: 'Stack', v: String(N), s: `${f2(P(H + (N - 1) * dz, 'z'))} mm tall` }] : []),
  ];
  const dims = grid ? [{ id: 'bar', name: 'Bar width', a: [P(-L / 2 + frame + win[0], 'x'), P(-W / 2, 'y') - 1, P(bot, 'z')], b: [P(-L / 2 + frame + win[0], 'x') + grow(bar0, 'x') * k.x * s, P(-W / 2, 'y') - 1, P(bot, 'z')], n: [0, 0, -1], value: grow(bar0, 'x') * k.x * s },
    { id: 'window', name: 'Window height', a: [P(-L / 2 + frame, 'x'), P(-W / 2, 'y') - 1, P(bot, 'z')], b: [P(-L / 2 + frame, 'x'), P(-W / 2, 'y') - 1, P(bot + win[1], 'z')], n: [-1, 0, 0], value: P(win[1], 'z') }] : [];
  const stem = `${d.stem}${grid ? '' : '-solid'}${N > 1 ? `-x${N}` : ''}`;
  const measured = [L * k.x, W * k.y, (H + (N - 1) * dz) * k.z];
  return { parts: out, orients, thin: [['Wall', Math.min(tx * s * k.x, ty * s * k.y)]], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: stem, details: [], dims, win: [win[0] * s * k.x, win[1] * s * k.z], bar: barP, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'crate', label: 'Milk crate', presets: PRESETS, defaultPreset: 'square', optional: true, group: 'bed', thickenScope: true,
  mountLegend: 'Milk crate', moreLegend: 'Milk crate: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['upright', 'Upright, open top up']], viewYaw: 30,
  axes: () => ({ x: 'X length', y: 'Y width', z: 'Z height', links: [] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE };
})();
