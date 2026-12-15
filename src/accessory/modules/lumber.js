// ---- modules/lumber.js ----
self.__ACC['modules/lumber.js'] = (function () {
'use strict';
// modules/lumber.js — v0.23.0 of the combined designer (Cargo_and_Course_Accessories_Spec.md §7): a stack of boards (2×4s, 4×4s)
// or plywood sheets. The stack's natural size comes from its options (C4, §2.1: naturalFromOptions): pieces across, layers or
// sheets, length, stickers. A typed size stretches the whole stack as for any item, and an option change keeps the stretch.
// L1 (confirmed): the gap between layers is filled (it would be a 2 ft bridge between stickers), a band inset 0.04 in so it reads
// as a shadow line, with the stickers' ends flush at the faces. Boards are 0.25 in apart across a layer, their long edges eased.
// Frame: the boards along X, across Y, layers up Z, the bottom layer on the bed.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { sel, int, num, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { rr, loftZ, prismYZ, prismXZ, colorDefaults, paintsOf, floorT, thickenCtx, minFeature, grewLine } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['wood', 'Lumber', 'wood'], ['sticker', 'Stickers', 'grey'], ['strap', 'Straps', 'black']];
const PRESETS = {
  b2x4: { label: '2×4s', units: 'mm', data: { stem: 'lumber-2x4', kind: 'board', t: i(1.5), w: i(3.5), across: 4, layers: 3, ft: 6, stickers: true } },
  b4x4: { label: '4×4s', units: 'mm', data: { stem: 'lumber-4x4', kind: 'board', t: i(3.5), w: i(3.5), across: 3, layers: 2, ft: 6, stickers: true } },
  ply: { label: 'Plywood sheets', units: 'mm', data: { stem: 'plywood', kind: 'ply', t: i(0.719), sheets: 5, sheet: 'half', ft: 4, stickers: false } },
};
const SHEETS = { full: [96, 48, '4x8ft'], half: [48, 48, '4x4ft'], quarter: [48, 24, '2x4ft'] };
const DEF = (d) => ({ lengthFt: d.ft, across: d.across || 1, layers: d.layers || 1, sheets: d.sheets || 5, sheet: d.sheet || 'half', stickers: !!d.stickers, under: false,
  eased: true, endGrain: false, rings: 3, straps: false, thickenScope: 'walls' });
const ply = (c) => c.m.data.kind === 'ply';
const MOUNT_ROWS = [
  num('mount.lengthFt', 'Length', 'ft (full size)', 1, 24, 0.5, { show: (c) => !ply(c), tip: 'The boards\' length at full size: 4, 6, 8, 10 or 12 ft, or any length.' }),
  int('mount.across', 'Pieces across', 1, 12, { show: (c) => !ply(c) }),
  int('mount.layers', 'Layers', 1, 12, { show: (c) => !ply(c) }),
  sel('mount.sheet', 'Sheet size', [['full', 'Full 4 × 8 ft'], ['half', 'Half 4 × 4 ft'], ['quarter', 'Quarter 2 × 4 ft']], { show: ply }),
  int('mount.sheets', 'Sheets', 1, 30, { show: ply }),
  bool('mount.stickers', 'Stickers between layers', { tip: 'Spacer sticks between the layers, every 2 ft. The gap is filled so it prints (each layer stands on the one below); it shows as a shadow line with the sticker ends at the faces.' }),
  bool('mount.under', 'Stickers under the bottom', { show: (c) => !!c.m.mount.stickers }),
];
const MORE_ROWS = [
  bool('mount.eased', 'Eased edges', { tip: 'The long edges chamfered 1/8 in at 45°, as milled lumber is.' }),
  bool('mount.endGrain', 'End grain', { tip: 'Growth-ring grooves on the boards\' ends, at least 0.3 mm deep printed.' }),
  int('mount.rings', 'Rings', 1, 8, { show: (c) => !!c.m.mount.endGrain && !ply(c) }),
  bool('mount.straps', 'Straps', { tip: 'Two bands round the stack, up the sides and over the top.' }),
];
const GAP = 0.25, STK = 0.75;
// the natural size from the options (real mm): length × width × height
function natural(d, mt) {
  mt = Object.assign(DEF(d), mt || {});
  const gaps = (n) => (mt.stickers ? (n - 1 + (mt.under ? 1 : 0)) * i(STK) : 0);
  if (d.kind === 'ply') { const sh = SHEETS[mt.sheet] || SHEETS.half, n = Math.max(1, +mt.sheets | 0); return [i(sh[0]), i(sh[1]), n * d.t + gaps(n)]; }
  const n = Math.max(1, +mt.across | 0), l = Math.max(1, +mt.layers | 0);
  return [i(12 * (+mt.lengthFt || d.ft)), n * d.w + (n - 1) * i(GAP), l * d.t + gaps(l)];
}

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d, mt), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const k = { x: m.size ? size.x / r2(n0[0]) : 1, y: m.size ? size.y / r2(n0[1]) : 1, z: m.size ? size.z / r2(n0[2]) : 1 };
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [], checks = [], parts = [], tc = thickenCtx(m, mt, k, s);
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const add = (id, paint, solid) => solid && parts.push({ id, paint, solid, group: 'main', merge: 'shell', body: 'body' });
  const [L, W, Hs] = n0, isPly = d.kind === 'ply', stk = !!mt.stickers, under = stk && !!mt.under;
  const nA = isPly ? 1 : Math.max(1, +mt.across | 0), nL = isPly ? Math.max(1, +mt.sheets | 0) : Math.max(1, +mt.layers | 0);
  const t = d.t, pw = isPly ? W : d.w, sg = i(STK), e = i(0.01);
  let gap = i(GAP); const gapP = gap * s * k.y; gap = minFeature(gap, 'gap', tc, 'y', 'Board gaps');
  const closes = !isPly && nA > 1 && gap * s * k.y < 0.3; // gaps under 0.3 mm printed close up: the boards join
  if (closes) gap = 0;
  const bw = isPly ? W : (W - (nA - 1) * gap) / nA; // the boards keep the stack's width when the gap changes
  const ease = mt.eased ? Math.min(i(isPly ? 0.0625 : 0.125), t * 0.3, bw * 0.3) : 0;
  const z0 = under ? sg : 0, layerZ = (j) => z0 + j * (t + (stk ? sg : 0));
  // one piece: a chamfered box along X (boards) or a chamfered slab (sheets)
  const board = (y0, y1, zb, dn = 0) => { // dn: how far the piece reaches down into the one below (so they weld)
    if (isPly) { const cr = i(0.02); return loftZ([rr(L - 2 * ease, W - 2 * ease, cr), rr(L - 2 * ease, W - 2 * ease, cr), rr(L, W, cr), rr(L, W, cr), rr(L - 2 * ease, W - 2 * ease, cr)], [zb - dn, zb, zb + ease, zb + t - ease, zb + t]); }
    const c = ease, pts = c > 0 ? [[y0 + c, zb - dn], [y1 - c, zb - dn], [y1 - c, zb], [y1, zb + c], [y1, zb + t - c], [y1 - c, zb + t], [y0 + c, zb + t], [y0, zb + t - c], [y0, zb + c], [y0 + c, zb]] : [[y0, zb - dn], [y1, zb - dn], [y1, zb + t], [y0, zb + t]];
    return prismYZ(pts, -L / 2, L / 2); };
  const rgW = minFeature(Math.max(i(0.06), 0.3 / (s * k.y)), 'width', tc, 'y', 'End grain'), rgD = minFeature(Math.max(i(0.04), 0.3 / (s * k.x)), 'depth', tc, 'x', 'End grain');
  const nRings = Math.max(1, +mt.rings | 0), ringStep = Math.min(t, bw) / (2 * (nRings + 1));
  const ringCut = (y0, y1, zb) => { const cuts = [], yc = (y0 + y1) / 2, zc = zb + t / 2;
    for (let q = 1; q <= nRings; q++) { const a = (y1 - y0) / 2 - q * ringStep, b = t / 2 - q * ringStep; if (a <= rgW || b <= rgW) break;
      const outer = rr(2 * a, 2 * b, Math.min(a, b) * 0.6, 4, yc, zc), inner = rr(2 * (a - rgW), 2 * (b - rgW), Math.max(i(0.01), Math.min(a, b) * 0.6 - rgW), 4, yc, zc);
      for (const sx of [-1, 1]) cuts.push(prismYZ(outer, sx * (L / 2 - rgD), sx * (L / 2 + i(0.1)), [inner])); }
    return cuts; };
  for (let j = 0; j < nL; j++) { const zb = layerZ(j);
    for (let a = 0; a < nA; a++) { const y0 = -W / 2 + a * (bw + gap), y1 = y0 + bw;
      let b = board(y0, y1 + (gap === 0 && a < nA - 1 ? e : 0), zb, j > 0 && !stk ? e : 0);
      if (mt.endGrain && !isPly) { const rc = ringCut(y0, y1, zb); if (rc.length) b = Solid.subtractAll(b, rc); }
      add('board', 'wood', b); } }
  // the filled gaps between layers (and under the bottom): inset 0.04 in, so a shadow line runs round the stack; the stickers' ends
  // flush with the faces, every 2 ft (at least 3), so the sticker reads as a sticker
  const inset = i(0.04);
  if (stk) { const nS = Math.max(3, Math.round(L / i(24)) + 1), sx = (q) => -L / 2 + i(2) + (q * (L - i(4))) / (nS - 1), sw = i(1.5);
    for (let j = under ? -1 : 0; j < nL - 1; j++) { const za = j < 0 ? 0 : layerZ(j) + t - e, zb = j < 0 ? sg + e : layerZ(j + 1) + e;
      add('gap', 'sticker', Solid.box(-L / 2 + inset, L / 2 - inset, -W / 2 + inset, W / 2 - inset, za, zb));
      for (let q = 0; q < nS; q++) add('sticker', 'sticker', Solid.box(sx(q) - sw / 2, sx(q) + sw / 2, -W / 2, W / 2, za, zb)); } }
  // straps: up the sides and over the top (never under: it would lift the stack)
  if (mt.straps) { const tp = fl(i(0.05), 'z', 'Strap'), ty = fl(i(0.05), 'y', 'Strap'), bw2 = i(1.25);
    for (const x of [-L / 4, L / 4]) add('strap', 'strap', prismYZ([[-W / 2 - ty, 0], [-W / 2 + e, 0], [-W / 2 + e, Hs - e], [W / 2 - e, Hs - e], [W / 2 - e, 0], [W / 2 + ty, 0], [W / 2 + ty, Hs + tp], [-W / 2 - ty, Hs + tp]], x - bw2 / 2, x + bw2 / 2)); }
  // checks (spec §7.4)
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  if (closes) checks.push({ lvl: 'info', msg: `Board gaps ${f2(gapP)} mm: under 0.3 mm printed they close up, so the boards join.` });
  const ks = [k.x, k.y, k.z], kr = Math.max(...ks) / Math.min(...ks);
  if (!isPly && ks.some((v) => Math.abs(v - 1) > 1e-6)) checks.push({ lvl: 'info', msg: `Boards are ${+(t * k.z / IN).toFixed(2)} × ${+(bw * k.y / IN).toFixed(2)} in (stretched; not a standard size)${kr > 2 ? `, ${kr.toFixed(1)}:1 against the options' proportions` : ''}.` });
  else if (isPly && kr > 2) checks.push({ lvl: 'info', msg: `Stretched ${kr.toFixed(1)}:1 against the options' proportions.` });
  if (mt.endGrain && !isPly && tc.all && (ringStep - rgW) * s * k.y < mw - 1e-9) checks.push({ lvl: 'warn', msg: `Thickened end-grain rings now touch or merge: ${f2(Math.max(0, (ringStep - rgW) * s * k.y))} mm between them.`, fix: fix('Fewer rings', (y) => { y.mount.rings = Math.max(1, Math.floor(nRings / 2)); }) });
  if (mt.endGrain && !isPly && tc.all && (ringStep - rgW) * s * k.y < mw - 1e-9) checks.push({ lvl: 'info', msg: 'Or thicken only the walls and bars.', fix: fix('Walls and bars only', (y) => { y.mount.thickenScope = 'walls'; }) });
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  const gl = grewLine(tc); if (gl) checks.push({ lvl: 'info', msg: gl });
  if (stk) checks.push({ lvl: 'info', msg: 'Stickers: the gap between layers is filled so each layer prints on the one below; it shows as a shadow line with the sticker ends at the faces.' });
  const S = (sol) => sol.map((p) => [p[0] * k.x * s, p[1] * k.y * s, p[2] * k.z * s]);
  const out = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { flat: { label: 'Flat, the bottom layer on the bed', span: 0, fn: (p) => p } };
  const P = (v, ax) => v * k[ax] * s;
  const tiles = isPly ? [{ k: 'Sheets', v: String(nL), s: `${(SHEETS[mt.sheet] || SHEETS.half)[2].replace('x', ' × ').replace('ft', ' ft')} · ${f2(P(t, 'z'))} mm each` }]
    : [{ k: 'Boards', v: `${nA} × ${nL}`, s: `${f2(P(t, 'z'))} × ${f2(P(bw, 'y'))} mm each` }, { k: 'Length', v: String(+(+mt.lengthFt).toFixed(2)), u: 'ft', s: 'full size' }];
  const dims = [{ id: 'piece', name: isPly ? 'Sheet' : 'Board', a: [P(L / 2, 'x') + 1, P(-W / 2, 'y'), P(layerZ(0), 'z')], b: [P(L / 2, 'x') + 1, P(-W / 2, 'y'), P(layerZ(0) + t, 'z')], n: [1, 0, 0], value: P(t, 'z') }];
  const ftTok = String(+(+mt.lengthFt).toFixed(2)).replace('.', 'p');
  const stem = isPly ? `plywood-${(SHEETS[mt.sheet] || SHEETS.half)[2]}-x${nL}` : `${d.stem}-${nA}x${nL}-${ftTok}ft`;
  const measured = [L * k.x, W * k.y, Hs * k.z];
  return { parts: out, orients, thin: [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: stem, details, dims, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'lumber', label: 'Lumber', presets: PRESETS, defaultPreset: 'b2x4', optional: true, group: 'bed', thickenScope: true, naturalFromOptions: true,
  mountLegend: 'Lumber', moreLegend: 'Lumber: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['flat', 'Flat, the bottom layer on the bed']], viewYaw: 30,
  axes: () => ({ x: 'X length', y: 'Y width', z: 'Z height', links: [] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE };
})();
