// ---- modules/ammocan.js ----
self.__ACC['modules/ammocan.js'] = (function () {
'use strict';
// modules/ammocan.js — v0.22.0 of the combined designer (Bed_Gear_Accessories_Spec.md §4): a steel ammo can.
// Built at the preset's real size, stretched by the typed size ÷ the preset's on each axis (factors exactly 1 at a preset size), then
// scaled. The lever, pivot, hinge strip and handle are never thinner than the min wall printed (B4). Hollow (B5): an open box and a
// lift-off lid on a plug lip, wall and fit in printed mm. Frame: length X (hinge end −X, latch end +X), width Y, height Z, base z = 0.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { sweepTube, filletPath } = self.__ACC['shapes.js'];
const { sel, mlen, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { rr, loftZ, cup, prismYZ, prismXZ, rod, colorDefaults, paintsOf, floorT } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['body', 'Body and lid', 'olive'], ['hw', 'Handle and lever', 'olive']];
const can = (stem, l, w, h) => ({ stem, l: i(l), w: i(w), h: i(h) });
const PRESETS = {
  cal30: { label: '.30 cal can', units: 'mm', data: can('ammo-can-30cal', 10.875, 3.875, 7.0) },
  cal50: { label: '.50 cal can', units: 'mm', data: can('ammo-can-50cal', 11.75, 6.0, 7.125) },
  fat50: { label: 'Fat .50 can', units: 'mm', data: can('ammo-can-fat50', 12.0, 6.75, 8.5) },
};
const DEF = () => ({ handle: 'folded', lever: true, hinge: true, panels: 'recessed', hollow: false, wall: 1.0, lidFit: 0.2 });
const hollowOn = (c) => !!c.m.mount.hollow;
const MOUNT_ROWS = [
  sel('mount.handle', 'Handle', [['folded', 'Folded'], ['up', 'Up'], ['none', 'None']], { tip: 'Folded: the carry handle lies flat on the lid. Up: it stands upright (its top is a 45° peak, so it prints with no supports). None: just the two pivot lugs.' }),
  bool('mount.hollow', 'Hollow with lift-off lid', { tip: 'The can prints as an open box and the lid as its own part, with a plug lip that drops into the opening. The lever and hinge are decoration. Split STLs gives the body and the lid.' }),
];
const MORE_ROWS = [
  bool('mount.lever', 'Latch lever', { tip: 'The cam lever on the latch end that clamps the lid down.' }),
  bool('mount.hinge', 'Hinge', { tip: 'The hinge strip across the other end at the parting line.' }),
  sel('mount.panels', 'Side panels', [['recessed', 'Recessed'], ['flat', 'Flat']], { tip: 'The pressed panel on each long side, 0.75 in in from the edges. Recessed is 0.06 in deep, never less than 0.3 mm printed so it shows.' }),
  mlen('mount.wall', 'Wall (hollow)', 0.4, 5, 0.05, { show: hollowOn, tip: 'The hollow can\'s wall and floor, in printed mm (not scaled). 1.0 mm is two and a half lines at a 0.4 nozzle.' }),
  mlen('mount.lidFit', 'Lid fit clearance (hollow)', 0, 1, 0.05, { show: hollowOn, tip: 'The gap round the lid\'s plug lip in the opening, in printed mm.' }),
];
const natural = (d) => [d.l, d.w, d.h];

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const k = { x: m.size ? size.x / r2(n0[0]) : 1, y: m.size ? size.y / r2(n0[1]) : 1, z: m.size ? size.z / r2(n0[2]) : 1 };
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [], checks = [], parts = [];
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const add = (id, paint, solid, o = {}) => solid && parts.push({ id, paint, solid, group: o.group || 'main', merge: 'shell', body: o.body || 'body' });
  const hollow = !!mt.hollow, L = d.l, W = d.w, Ht = d.h - i(0.25), lidH = i(1.6), zp = Ht - lidH, e = i(0.2), cr = i(0.3);
  const Lb = L - i(0.5), Wb = W - i(0.5), Lr = L - i(0.2), Wr = W - i(0.2);
  const wallP = pr.thicken ? Math.max(mt.wall, mw) : mt.wall, wx = wallP / (s * k.x), wy = wallP / (s * k.y), wz = wallP / (s * k.z);
  const bodyLoops = [rr(Lb - 2 * e, Wb - 2 * e, cr - e), rr(Lb, Wb, cr), rr(Lb, Wb, cr)], bodyZs = [0, e, zp];
  let body = hollow ? cup(bodyLoops, bodyZs, [rr(Lb - 2 * wx, Wb - 2 * wy, cr - Math.min(wx, wy)), rr(Lb - 2 * wx, Wb - 2 * wy, cr - Math.min(wx, wy))], [Math.max(wz, e), zp]) : loftZ(bodyLoops, bodyZs);
  // side panels: a recess 0.75 in in from the edges on each long side, 0.06 in deep but never less than 0.3 mm printed
  let panelNote = null;
  if (mt.panels === 'recessed') {
    const want = i(0.06), dep0 = Math.max(want, 0.3 / (s * k.y)), dep = hollow ? Math.min(dep0, Math.max(0, (wallP - mw) / (s * k.y))) : dep0;
    if (dep < dep0 - 1e-9) panelNote = `Side panels ${f2(dep * k.y * s)} mm deep: held there so they don't thin the ${f2(wallP)} mm wall below the min wall.`;
    else if (dep0 > want + 1e-9) panelNote = `Side panels 0.30 mm deep: 0.06 in would be under 0.3 mm at this size, so they are held to 0.3 mm.`;
    if (dep > 1e-6) { const m0 = i(0.75), x0 = -Lb / 2 + m0, x1 = Lb / 2 - m0, z0 = e + m0 * 0.6, z1 = zp - i(0.3) - m0 * 0.6;
      if (x1 > x0 && z1 > z0) body = Solid.subtractAll(body, [-1, 1].map((sy) => Solid.box(x0, x1, sy * (Wb / 2 - dep), sy * (Wb / 2 + 1), z0, z1))); }
  }
  add('body', 'body', body);
  // the pressed rim bead round the top of the body, under the lid (45° underside)
  add('bead', 'body', loftZ([rr(Lb, Wb, cr), rr(Lr, Wr, cr + i(0.15)), rr(Lr, Wr, cr + i(0.15))], [zp - i(0.4), zp - i(0.25), zp - 0.01]));
  // lid: its lower edge at 45° over the bead, a small bevel on top
  add('lid', 'body', loftZ([rr(L - 2 * e, W - 2 * e, cr + i(0.25) - e), rr(L, W, cr + i(0.25)), rr(L, W, cr + i(0.25)), rr(L - i(0.16), W - i(0.16), cr + i(0.17))], [zp, zp + e, Ht - i(0.08), Ht]), { group: hollow ? 'lid' : 'main', body: hollow ? 'lid' : 'body' });
  if (hollow) { const pd = 1.5 / (s * k.z), cx = (wallP + mt.lidFit) / (s * k.x), cy = (wallP + mt.lidFit) / (s * k.y), pw = Lb - 2 * cx, ph = Wb - 2 * cy;
    if (pw > 0.5 && ph > 0.5) add('plug', 'body', loftZ([rr(pw, ph, Math.max(0.01, cr - cx)), rr(pw, ph, Math.max(0.01, cr - cx))], [zp - pd, zp + 0.01]), { group: 'lid', body: 'lid' }); }
  const lidG = hollow ? { group: 'lid', body: 'lid' } : {};
  // hinge strip across the −X end at the parting line
  if (mt.hinge) { const p = fl(i(0.2), 'x', 'Hinge'), xb = -Lb / 2 + i(0.05), xo = -L / 2 - p, top = hollow ? zp - 0.01 : zp + i(0.35), bot = zp - i(0.3) - (hollow ? i(0.35) : 0);
    add('hinge', 'body', prismXZ([[xb, bot - (xb - xo)], [xo, bot], [xo, top], [xb, top]], -Wb / 2 + i(0.6), Wb / 2 - i(0.6)), hollow ? {} : {}); }
  // latch lever on the +X end: a plate hanging from the lid, its back filled to the body, underside at 45°; a pivot bar on top
  if (mt.lever) {
    const tl = fl(i(0.25), 'x', 'Latch lever'), xb = Lb / 2 - i(0.05), xo = L / 2 + tl, top = hollow ? zp - 0.01 : zp + i(0.9), bot = top - i(3.0);
    add('lever', 'hw', prismXZ([[xb, bot - (xo - xb)], [xo, bot], [xo, top], [xb, top]], -i(1.75), i(1.75)), hollow ? {} : {});
    const pr0 = Math.max(fl(i(0.2), 'x', 'Lever pivot'), fl(i(0.2), 'z', 'Lever pivot'));
    add('pivot', 'hw', rod('y', [xo - pr0 * 0.6, 0, top - pr0 * 0.2], pr0, i(4.0)), hollow ? {} : {});
  }
  // carry handle: two pivot lugs on the lid's centreline, a U bar folded flat (toward −Y), standing up, or left off
  const span = Math.min(i(4.5), L * 0.6), lug = Math.max(fl(i(0.2), 'x', 'Handle lug'), 0), lugH = i(0.35);
  for (const sx of [-1, 1]) add('lug', 'hw', prismXZ([[sx * span / 2 - lug, Ht - 0.01], [sx * span / 2 + lug, Ht - 0.01], [sx * span / 2 + lug, Ht + lugH], [sx * span / 2 - lug, Ht + lugH]], -i(0.25), i(0.25)), lidG);
  if (mt.handle !== 'none') {
    const hr = Math.max(fl(i(0.15), 'z', 'Handle'), fl(i(0.15), 'y', 'Handle')), zc = Math.max(Ht + hr * 0.3, d.h - hr), leg = W / 2 - i(0.5);
    const path = mt.handle === 'up'
      ? [[-span / 2, 0, zc], [-span / 2, 0, Ht + i(1.2)], [0, 0, Ht + i(1.2) + span / 2], [span / 2, 0, Ht + i(1.2)], [span / 2, 0, zc]]
      : [[-span / 2, 0, zc], [-span / 2, -leg, zc], [span / 2, -leg, zc], [span / 2, 0, zc]];
    add('handle', 'hw', sweepTube(filletPath(path, i(0.4), 4), hr, 8), lidG);
  }
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  if (hollow && wallP < mw - 1e-9) checks.push({ lvl: 'bad', msg: `Hollow wall ${f2(wallP)} mm: under the ${mw} mm min wall.`, fix: fix('Thicken', (y) => { y.print.thicken = true; }) });
  if (panelNote) checks.push({ lvl: 'info', msg: panelNote });
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  if (hollow) checks.push({ lvl: 'info', msg: `Hollow: ${f2(wallP)} mm wall, the lid lifts off on a plug lip at ${f2(mt.lidFit)} mm clearance; the lever and hinge are decoration.` });
  const S = (sol) => sol.map((p) => [p[0] * k.x * s, p[1] * k.y * s, p[2] * k.z * s]);
  const P = (v, ax) => v * k[ax] * s;
  const out = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { upright: { label: 'Standing on its base', span: 0, fn: (p) => p } };
  const tiles = [
    { k: 'Lid', v: f2(P(lidH, 'z')), u: 'mm', s: hollow ? 'lifts off' : 'lever and hinge' },
    { k: 'Handle', v: { folded: 'Folded', up: 'Up', none: 'None' }[mt.handle], s: mt.panels === 'recessed' ? 'recessed side panels' : 'flat sides' },
    ...(hollow ? [{ k: 'Wall', v: f2(wallP), u: 'mm', s: `lid fit ${f2(mt.lidFit)} mm` }] : []),
  ];
  const dims = [{ id: 'lid', name: 'Lid height', a: [P(L / 2, 'x') + 1, P(-W / 2, 'y'), P(zp, 'z')], b: [P(L / 2, 'x') + 1, P(-W / 2, 'y'), P(Ht, 'z')], n: [1, 0, 0], value: P(lidH, 'z') }];
  const measured = [L * k.x, W * k.y, d.h * k.z];
  return { parts: out, orients, thin: hollow ? [['Hollow wall', wallP]] : [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: `${d.stem}${hollow ? '-hollow' : ''}`, details, dims, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'ammocan', label: 'Ammo can', presets: PRESETS, defaultPreset: 'cal50', optional: true, group: 'bed',
  mountLegend: 'Ammo can', moreLegend: 'Ammo can: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['upright', 'Standing on its base']], viewYaw: 30,
  axes: () => ({ x: 'X length', y: 'Y width', z: 'Z height', links: [] }),
  mountDefault: () => DEF(),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE };
})();
