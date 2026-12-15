// ---- modules/tote.js ----
self.__ACC['modules/tote.js'] = (function () {
'use strict';
// modules/tote.js — v0.23.0 of the combined designer (Cargo_and_Course_Accessories_Spec.md §3): a tough storage tote (gear case).
// A tapered body on an inset base, a rim flange with a 45° underside, a lid that overhangs the rim with a stacking recess (ribbed
// floor) and two tie-down channels, end handholds under the rim, optional flip latches and channelled side walls. Stacks of 1–3
// print as one piece, each case's base sitting in the recess of the lid below. Hollow (C7): the cooler's cup body and plug lid.
// Built at the preset's real size, stretched by the typed size ÷ the preset's on each axis (factors exactly 1 at a preset size),
// then scaled. Frame: length along X, width along Y, height Z, base at z = 0.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { sel, num, mlen, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { rr, loftZ, cup, prismYZ, prismXZ, prismXY, colorDefaults, paintsOf, floorT, thickenCtx, minFeature, grewLine } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['body', 'Body', 'black'], ['lid', 'Lid', 'yellow'], ['latch', 'Latches', 'red']];
const tote = (stem, l, w, h) => ({ stem, l: i(l), w: i(w), h: i(h) });
const PRESETS = {
  g12: { label: '12 gal tote', units: 'mm', data: tote('gear-tote-12gal', 21.88, 16.3, 12.5) },
  g17: { label: '17 gal tote', units: 'mm', data: tote('gear-tote-17gal', 26.7, 17.8, 12.5) },
  g27: { label: '27 gal tote', units: 'mm', data: tote('gear-tote-27gal', 28.6, 19.6, 15.2) },
};
const DEF = () => ({ latches: 0, stack: 1, hollow: false, ribs: true, tieDowns: true, channels: true, handholds: true, taperL: 2.0, taperW: 1.5, wall: 1.2, lidFit: 0.2, thickenScope: 'walls' });
const hollowOn = (c) => !!c.m.mount.hollow && +c.m.mount.stack === 1;
const MOUNT_ROWS = [
  sel('mount.latches', 'Latches', [[0, 'None'], [4, '4 (two a side)']], { tip: 'Flip latches hanging from the lid over the rim, two on each long side.' }),
  sel('mount.stack', 'Stack', [[1, '1'], [2, '2'], [3, '3']], { tip: 'Cases stacked as they really stack, each base in the recess of the lid below, printed as one piece.' }),
  bool('mount.hollow', 'Hollow with lift-off lid', { show: (c) => +c.m.mount.stack === 1, tip: 'The body prints as an open box and the lid as its own part, with a plug lip that drops into the opening. Split STLs gives the body and the lid. A single case only.' }),
];
const MORE_ROWS = [
  bool('mount.ribs', 'Lid ribs', { tip: 'A frame and a diagonal cross on the floor of the lid\'s stacking recess.' }),
  bool('mount.tieDowns', 'Tie-down channels', { tip: 'Two channels across the lid for a strap.' }),
  bool('mount.channels', 'Channelled walls', { tip: 'Upright ribs along the long sides, 1 in apart.' }),
  bool('mount.handholds', 'Handholds', { tip: 'A hand recess under the rim at each end, its roof the rim\'s 45° underside.' }),
  num('mount.taperL', 'Taper per side (length)', 'in (full size)', 0, 5, 0.05, { tip: 'How much shorter each end is at the base than at the top, at full size. A 27 gal tote is about 2 in a side.' }),
  num('mount.taperW', 'Taper per side (width)', 'in (full size)', 0, 5, 0.05, { tip: 'The same across the width; about 1.5 in a side.' }),
  mlen('mount.wall', 'Wall (hollow)', 0.4, 5, 0.05, { show: hollowOn, tip: 'The hollow body\'s wall, in printed mm (not scaled).' }),
  mlen('mount.lidFit', 'Lid fit clearance (hollow)', 0, 1, 0.05, { show: hollowOn, tip: 'The gap round the lid\'s plug lip in the opening, in printed mm. 0.2 is a snug lift-off fit.' }),
];
const natural = (d) => [d.l, d.w, d.h];

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const k = { x: m.size ? size.x / r2(n0[0]) : 1, y: m.size ? size.y / r2(n0[1]) : 1, z: m.size ? size.z / r2(n0[2]) : 1 };
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [], checks = [], parts = [], tc = thickenCtx(m, mt, k, s);
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const add = (id, paint, solid, o = {}) => solid && parts.push({ id, paint, solid, group: o.group || 'main', merge: 'shell', body: o.body || 'body' });
  const L = d.l, W = d.w, H = d.h, N = Math.max(1, Math.min(3, +mt.stack | 0)), hollow = !!mt.hollow && N === 1;
  // the outline: lid L × W; the rim 0.15 inside it; the body's top 0.6 inside the rim; the taper to the base; the base 0.5 inside that
  const ov = i(0.15), fw = i(0.6), lidH = i(1.6), rimH = i(0.5), baseH = i(0.3), bIn = i(0.5), cr = i(2.0);
  const zl = H - lidH, zr0 = zl - rimH - fw, Lr = L - 2 * ov, Wr = W - 2 * ov, Lt = Lr - 2 * fw, Wt = Wr - 2 * fw;
  const tL = Math.max(0, mt.taperL * IN), tW = Math.max(0, mt.taperW * IN), Lb = Math.max(Lt * 0.3, Lt - 2 * tL), Wb = Math.max(Wt * 0.3, Wt - 2 * tW);
  const zb = baseH + bIn; // the base's 45° flare ends here; the taper runs from here to the rim's foot
  const half = (z, top, bot) => (bot + (top - bot) * Math.max(0, Math.min(1, (z - zb) / Math.max(1e-6, zr0 - zb)))) / 2;
  const hx = (z) => half(z, Lt, Lb), hy = (z) => half(z, Wt, Wb), rc = (dw) => Math.max(i(0.1), cr - dw);
  const fpL = Lb - 2 * bIn, fpW = Wb - 2 * bIn;
  const wallP = pr.thicken ? Math.max(mt.wall, mw) : mt.wall, wx = wallP / (s * k.x), wy = wallP / (s * k.y), wz = wallP / (s * k.z);
  const bodyLoops = [rr(fpL, fpW, rc(bIn)), rr(fpL, fpW, rc(bIn)), rr(Lb, Wb, cr), rr(Lt, Wt, cr), rr(Lr, Wr, cr + fw), rr(Lr, Wr, cr + fw)];
  const bodyZs = [0, baseH, zb, zr0, zl - rimH, zl];
  // the lid, with its stacking recess (the base's footprint + 0.1 a side, 0.6 deep) and the tie-down channels
  const recD = i(0.6), rL = fpL + i(0.2), rW = fpW + i(0.2);
  const lidSolid = (covered) => {
    let lid = loftZ([rr(Lr, Wr, cr + fw), rr(L, W, cr + fw + ov), rr(L, W, cr + fw + ov), rr(L - i(0.2), W - i(0.2), cr + fw)], [zl, zl + ov, H - i(0.1), H]);
    const cut = [loftZ([rr(rL, rW, rc(bIn)), rr(rL, rW, rc(bIn)), rr(rL + 2 * i(0.3), rW + 2 * i(0.3), rc(bIn - i(0.3)))], [H - recD, H - recD + baseH, H + i(0.01)])];
    if (mt.tieDowns) { const cw = minFeature(i(1.0), 'width', tc, 'x', 'Tie-down channels'), cd = minFeature(i(0.3), 'depth', tc, 'z', 'Tie-down channels');
      for (const sx of [-1, 1]) { const x = sx * (L / 2 - (L - rL) / 4); cut.push(Solid.box(x - cw / 2, x + cw / 2, -W, W, H - cd, H + i(0.1))); } }
    lid = Solid.subtractAll(lid, cut);
    const ribs = [];
    if (mt.ribs && !covered) { // a frame round the recess floor and a diagonal cross
      const rw = minFeature(i(0.4), 'width', tc, 'x', 'Lid ribs'), rh = minFeature(i(0.3), 'proud', tc, 'z', 'Lid ribs'), z0 = H - recD - i(0.01), z1 = H - recD + rh;
      const o = rr(rL - i(0.02), rW - i(0.02), rc(bIn)), inn = rr(rL - 2 * rw, rW - 2 * rw, rc(bIn + rw));
      ribs.push(prismXY(o, z0, z1, [inn]));
      const ax = rL / 2 - rw, ay = rW / 2 - rw;
      for (const sg of [1, -1]) { const dx = ax, dy = sg * ay, l = Math.hypot(dx, dy), nx = (-dy / l) * rw / 2, ny = (dx / l) * rw / 2;
        ribs.push(prismXY([[-dx + nx, -dy + ny], [-dx - nx, -dy - ny], [dx - nx, dy - ny], [dx + nx, dy + ny]], z0, z1)); }
    }
    return { lid, ribs };
  };
  // the body (solid, or a cup when hollow), its end handholds and the side channels
  const cutters = [], recessMax = hollow ? (wallP - mw) / s : Infinity; let shallow = false;
  if (mt.handholds) for (const sx of [-1, 1]) {
    let dep = i(1.0); if (dep > recessMax / k.x) { dep = Math.max(0, recessMax / k.x); shallow = true; }
    if (dep > 0.01) { const xf = hx(zr0), zlo = zr0 - i(1.5) - dep, X = (v) => sx * v;
      const pts = [[X(xf - dep), zlo], [X(xf + i(0.05)), zlo], [X(xf + i(0.05)), zr0 + i(0.05)], [X(xf - dep), zr0 - dep]];
      cutters.push(prismXZ(pts, -i(3), i(3))); }
  }
  const caseParts = (covered) => {
    let body;
    if (hollow) { const zfl = Math.max(zb, wz), inAt = (z) => rr(2 * hx(z) - 2 * wx, 2 * hy(z) - 2 * wy, rc(Math.min(wx, wy)));
      body = cup(bodyLoops, bodyZs, [inAt(zfl), inAt(zr0), inAt(zr0)], [zfl, zr0, zl]); } // the inside follows the taper, then stands straight inside the rim
    else body = loftZ(bodyLoops, bodyZs);
    if (cutters.length) body = Solid.subtractAll(body, cutters);
    const extra = [];
    if (mt.channels) { // upright ribs on the long sides, following the taper, their feet at 45°
      const pw = minFeature(i(0.15), 'proud', tc, 'y', 'Side channels'), rw = minFeature(i(0.3), 'width', tc, 'x', 'Side channels'), z0 = zb + i(0.2), z1 = zr0 - i(0.2), e = i(0.05);
      for (let x = -hx(z0) + i(2); x <= hx(z0) - i(2) + 1e-6; x += i(1.0)) for (const sy of [-1, 1]) {
        const Y = (v) => sy * v, pts = [[Y(hy(z0) - e), z0 - pw], [Y(hy(z0) + pw), z0], [Y(hy(z1) + pw), z1], [Y(hy(z1) - e), z1]];
        extra.push(prismYZ(pts, x - rw / 2, x + rw / 2)); }
    }
    return { body, extra, ...lidSolid(covered) };
  };
  const dz = H - recD - i(0.01); // a case above sits on the recess floor of the one below (just into it, so they weld)
  for (let j = 0; j < N; j++) {
    const z = j * dz, mv = (sol) => (z ? sol.translate(0, 0, z) : sol), c = caseParts(j + 1 < N);
    add('body', 'body', mv(c.body)); for (const e of c.extra) add('channel', 'body', mv(e));
    add('lid', 'lid', mv(c.lid), hollow ? { group: 'lid', body: 'lid' } : {}); for (const r of c.ribs) add('rib', 'lid', mv(r), hollow ? { group: 'lid', body: 'lid' } : {});
    if (+mt.latches === 4) for (const sy of [-1, 1]) for (const x of [-L / 4, L / 4]) { // flip latches over the rim, their backs filled to the case, their feet at 45°
      const tl = fl(i(0.35), 'y', 'Latch'), e = i(0.03), top = hollow ? zl - i(0.01) : zl + i(0.8), bot = (hollow ? zl : zl + i(0.8)) - i(2.0);
      const Y = (v) => sy * v, yf = W / 2 + tl, yb = hy(bot) - e, zf = bot - (yf - yb);
      const back = hollow ? [[Wr / 2 - e, top], [Wr / 2 - e, zl - rimH], [hy(zr0) - e, zr0]] : [[W / 2 - e, top], [W / 2 - e, zl + ov], [Wr / 2 - e, zl], [Wr / 2 - e, zl - rimH], [hy(zr0) - e, zr0]];
      const pts = [[Y(yb), zf], [Y(yf), bot], [Y(yf), top], ...back.map(([y, zz]) => [Y(y), zz])];
      add('latch', 'latch', mv(prismYZ(pts, x - i(1.1), x + i(1.1))));
    }
  }
  if (hollow) { // the plug lip: inside the opening at the fit clearance, 1.5 mm deep (printed)
    const pd = 1.5 / (s * k.z), cx = (wallP + mt.lidFit) / (s * k.x), cy = (wallP + mt.lidFit) / (s * k.y), pw = Lt - 2 * cx, ph = Wt - 2 * cy;
    if (pw > 0.5 && ph > 0.5) add('plug', 'lid', loftZ([rr(pw, ph, rc(Math.min(cx, cy))), rr(pw, ph, rc(Math.min(cx, cy)))], [zl - pd, zl + 0.01]), { group: 'lid', body: 'lid' });
  }
  // checks (spec §3.4)
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  if (hollow && wallP < mw - 1e-9) checks.push({ lvl: 'bad', msg: `Hollow wall ${f2(wallP)} mm: under the ${mw} mm min wall.`, fix: fix('Thicken', (y) => { y.print.thicken = true; }) });
  if (tL > Lt / 4 || tW > Wt / 4) checks.push({ lvl: 'warn', msg: `Taper ${f2(Math.max(mt.taperL, mt.taperW))} in a side: more than a quarter of the width.`, fix: fix('Default taper', (y) => { y.mount.taperL = 2.0; y.mount.taperW = 1.5; }) });
  if (!!mt.hollow && N > 1) checks.push({ lvl: 'info', msg: 'Hollow is off in a stack: only the top case could open.' });
  if (shallow) checks.push({ lvl: 'info', msg: 'Hollow: the handholds are only as deep as the wall allows, so they don\'t cut through.' });
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  const gl = grewLine(tc); if (gl) checks.push({ lvl: 'info', msg: gl });
  if (hollow) checks.push({ lvl: 'info', msg: `Hollow: ${f2(wallP)} mm wall, the lid lifts off on a plug lip at ${f2(mt.lidFit)} mm clearance. The body prints open side up, the lid top up.` });
  const S = (sol) => sol.map((p) => [p[0] * k.x * s, p[1] * k.y * s, p[2] * k.z * s]);
  const out = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { upright: { label: 'Standing on its base', span: 0, fn: (p) => p } };
  const P = (v, ax) => v * k[ax] * s, Ht = H + (N - 1) * dz;
  const tiles = [
    { k: 'Lid', v: f2(P(lidH, 'z')), u: 'mm', s: `recess ${f2(P(recD, 'z'))} mm deep${hollow ? ' · lifts off' : ''}` },
    ...(N > 1 ? [{ k: 'Stack', v: String(N), s: `${f2(P(Ht, 'z'))} mm tall` }] : []),
    ...(hollow ? [{ k: 'Wall', v: f2(wallP), u: 'mm', s: `lid fit ${f2(mt.lidFit)} mm` }] : []),
  ];
  const zt = (N - 1) * dz;
  const dims = [{ id: 'lid', name: 'Lid height', a: [P(L / 2, 'x') + 1, P(-W / 2, 'y'), P(zt + zl, 'z')], b: [P(L / 2, 'x') + 1, P(-W / 2, 'y'), P(zt + H, 'z')], n: [1, 0, 0], value: P(lidH, 'z') },
    { id: 'recess', name: 'Recess depth', a: [0, P(rW / 2, 'y'), P(zt + H - recD, 'z')], b: [0, P(rW / 2, 'y'), P(zt + H, 'z')], n: [0, 1, 0], value: P(recD, 'z') }];
  if (N > 1) dims.push({ id: 'stack', name: 'Stack height', a: [P(-L / 2, 'x') - 1, P(-W / 2, 'y'), 0], b: [P(-L / 2, 'x') - 1, P(-W / 2, 'y'), P(Ht, 'z')], n: [-1, 0, 0], value: P(Ht, 'z') });
  const stem = `${d.stem}${N > 1 ? `-x${N}` : ''}${hollow ? '-hollow' : ''}`;
  const measured = [L * k.x, W * k.y, Ht * k.z];
  return { parts: out, orients, thin: hollow ? [['Hollow wall', wallP]] : [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: stem, details, dims, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'tote', label: 'Gear case', presets: PRESETS, defaultPreset: 'g27', optional: true, group: 'bed', thickenScope: true,
  mountLegend: 'Gear case', moreLegend: 'Gear case: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['upright', 'Standing on its base']], viewYaw: 30,
  axes: () => ({ x: 'X length', y: 'Y width', z: 'Z height', links: [] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE };
})();
