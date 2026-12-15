// ---- modules/propane.js ----
self.__ACC['modules/propane.js'] = (function () {
'use strict';
// modules/propane.js — v0.22.0 of the combined designer (Bed_Gear_Accessories_Spec.md §6): a propane cylinder. One turned body
// (2:1 heads, the straight shell taking up the rest of the height, an optional weld seam), the foot ring (notches cut from the
// bottom), the collar with its hand holes (45° pointed tops, so nothing bridges) and the valve inside it. Every size is a fraction
// of the Ø D and the height H, so every preset uses the one profile. Built at the preset's real size, stretched by the typed size ÷
// the preset's (Ø on X and Y, linked; height on Z), then scaled; the collar wall and the valve are never under the min wall (B4).
// Mount (B7): the extinguisher's strap bracket or tube clamp, built for this cylinder's printed Ø, in model mm.
// Frame: the axis on Z, base at z = 0, the mount behind on −X (as the extinguisher's).
const { Solid } = self.__ACC['csg.js'];
const { IN, SCREWS, clone, f2 } = self.__ACC['kernel.js'];
const { lathe } = self.__ACC['shapes.js'];
const { sel, mlen, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { prismYZ, prismXY, ngon, colorDefaults, paintsOf, floorT } = G;
const { buildMount } = self.__ACC['modules/extinguisher.js'];
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['body', 'Body', 'white'], ['collar', 'Collar and foot', 'white'], ['valve', 'Valve', 'brass'], ['mount', 'Mount', 'dark']];
const tank = (stem, d, h, seam) => ({ stem, d: i(d), h: i(h), seam: !!seam });
const PRESETS = {
  lb5: { label: '5 lb', units: 'mm', data: tank('propane-5lb', 8, 12) },
  lb20: { label: '20 lb', units: 'mm', data: tank('propane-20lb', 12.25, 18, true) },
  lb30: { label: '30 lb', units: 'mm', data: tank('propane-30lb', 12.25, 23.25, true) },
  lb40: { label: '40 lb', units: 'mm', data: tank('propane-40lb', 12.25, 30) },
  lb100: { label: '100 lb', units: 'mm', data: tank('propane-100lb', 15, 48) },
};
const DEF = (d) => ({ holes: 2, seam: !!d.seam, notches: true, valve: true, detail: 'std', type: 'strap', screw: 'M2', tubeD: 6, fit: 0.25 });
const MOUNT_ROWS = [
  sel('mount.type', 'Mount', [['strap', 'Strap bracket'], ['clamp', 'Cage tube clamp'], ['none', 'None']], { tip: 'The extinguisher\'s mount, sized for this cylinder: two straps that snap round it on a bracket you screw to the bed, or on a clamp for a cage tube. Printed as a separate piece, laid flat beside the cylinder.' }),
  sel('mount.screw', 'Screws', [['M2', 'M2'], ['M3', 'M3']], { show: (c) => c.m.mount.type === 'strap', tip: 'The screws through the bracket\'s back plate (counterbored).' }),
  mlen('mount.tubeD', 'Cage tube Ø', 2, 25, 0.1, { show: (c) => c.m.mount.type === 'clamp', tip: 'The model tube on your crawler (brass rod or printed cage), in mm.' }),
  mlen('mount.fit', 'Fit clearance', 0, 0.8, 0.05, { show: (c) => c.m.mount.type !== 'none', tip: 'The gap inside the straps (and round the tube), in mm.' }),
];
const MORE_ROWS = [
  sel('mount.holes', 'Hand holes', [[2, '2'], [3, '3'], [0, 'None']], { tip: 'The carry holes in the collar round the valve. Their tops are 45° points, so they print with no supports.' }),
  bool('mount.seam', 'Weld seam', { tip: 'The bead round the middle where the two halves are welded (the 20 and 30 lb cylinders have one).' }),
  bool('mount.notches', 'Foot notches', { tip: 'Three drain notches cut up from the bottom of the foot ring.' }),
  bool('mount.valve', 'Valve', { tip: 'The valve and its handwheel inside the collar.' }),
  sel('mount.detail', 'Detail', [['std', 'Standard (64 around)'], ['fine', 'Fine (128 around)']], { tip: 'How many facets round the cylinder.' }),
];
const natural = (d) => [d.d, d.d, d.h];

// the heights of the profile, all from D and H (spec §6.2)
function layout(D, H) {
  const R = D / 2, hf = 0.11 * H, hh = D / 4, zb0 = hf - hh / 2, zcr = 0.78 * H, zt0 = zcr - hh, zs0 = zb0 + hh;
  return { R, hf, hh, zb0, zs0, zt0, zcr, shell: zt0 - zs0 };
}

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const kr = m.size ? size.x / r2(n0[0]) : 1, kz = m.size ? size.z / r2(n0[2]) : 1, k = { x: 1, y: 1, z: 1 }; // built at the typed size (below)
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [], checks = [], parts = [];
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const add = (id, paint, solid, group = 'main') => solid && parts.push({ id, paint, solid, group, merge: 'shell', body: group === 'main' ? 'body' : group });
  // built straight at the typed size (Ø × kr, height × kz, real mm): the heads follow the Ø, the foot and collar the height, and the
  // straight shell takes up the rest (the block's cores rule); at a preset size both factors are exactly 1
  const N = mt.detail === 'fine' ? 128 : 64, D = d.d * kr, H = d.h * kz, Ly = layout(D, H), { R, hf, hh, zb0, zs0, zt0, zcr } = Ly;
  // the body: bottom head (sunk half its height into the foot), the straight shell, the top head up to its crown
  const ell = (z0, up) => { const o = []; for (let q = 0; q <= 10; q++) { const a = (Math.PI / 2) * (q / 10); o.push(up ? [R * Math.cos(a), z0 + hh * Math.sin(a)] : [R * Math.sin(a), z0 + hh - hh * Math.cos(a)]); } return o; };
  const bot = ell(zb0, false), top = ell(zt0, true), prof = [...bot];
  if (mt.seam) { const zm = (zs0 + zt0) / 2, bp = fl(0.012 * D, 'x', 'Weld seam'), bw = 0.02 * D; prof.push([R, zm - bw / 2 - bp], [R + bp, zm - bw / 2], [R + bp * 0.6, zm + bw / 2], [R, zm + bw / 2 + bp * 0.4]); }
  prof.push(...top.slice(1));
  add('body', 'body', lathe(prof, N));
  // foot ring (solid), notches cut up from the bottom
  let foot = lathe([[0, 0], [0.41 * D, 0], [0.41 * D, hf], [0, hf]], N);
  if (mt.notches) { const nw = 0.15 * D, nh = 0.5 * hf; foot = Solid.subtractAll(foot, [0, 120, 240].map((a) => Solid.box(0.2 * D, 0.5 * D, -nw / 2, nw / 2, -1, nh).rotate('z', a + 60))); }
  add('foot', 'collar', foot);
  // collar: a tube Ø 0.6 D, wall 0.05 D (floored), 0.22 H above the crown, its hand holes with 45° pointed tops
  const rc = 0.3 * D, cw = fl(0.05 * D, 'x', 'Collar wall'), zc0 = zt0 + 0.7 * hh;
  let collar = lathe([[rc - cw, zc0], [rc, zc0], [rc, H], [rc - cw, H]], N, { closed: true });
  const nHoles = +mt.holes, hw = 0.28 * D, hhole = 0.08 * H, hb = zcr + 0.02 * H, apex = hb + hhole + hw / 2;
  if (nHoles > 0) {
    if (hhole * kz * s < 1) checks.push({ lvl: 'info', msg: `Hand holes ${f2(hhole * kz * s)} mm tall: under 1 mm, so they are left out.` });
    else if (apex > H - 0.01 * H) checks.push({ lvl: 'info', msg: 'The hand holes don\'t fit under the collar\'s top at this size: left out.' });
    else { const cut = []; for (let q = 0; q < nHoles; q++) { const a = 90 + (360 * q) / nHoles;
      cut.push(prismYZ([[-hw / 2, hb], [hw / 2, hb], [hw / 2, hb + hhole], [0, apex], [-hw / 2, hb + hhole]], rc - cw - 1, rc + 1).rotate('z', a)); }
      collar = Solid.subtractAll(collar, cut); }
  }
  add('collar', 'collar', collar);
  if (mt.valve) { // the valve body and its handwheel, whose top is 0.03 H under the collar's top
    const vr = fl(0.05 * D, 'x', 'Valve'), wr = 0.1 * D, wt = fl(0.025 * H, 'z', 'Handwheel'), wTop = H - 0.03 * H;
    add('valve', 'valve', prismXY(ngon(vr, 16), zcr - 0.05 * D, wTop - wt + 0.01));
    add('handwheel', 'valve', prismXY(ngon(wr, 24), wTop - wt, wTop));
  }
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  const shellPrinted = (zt0 - zs0) * s;
  if (shellPrinted < 0.2 * H * s) checks.push({ lvl: 'warn', msg: `Straight shell ${f2(Math.max(0, shellPrinted))} mm: shorter than a fifth of the height, the heads nearly meet.`, fix: fix('Preset height', (y) => { y.size = Object.assign({}, y.size, { z: r2(n0[2]) * (y.size.x / r2(n0[0])) }); }) });
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  const S = (sol) => sol.map((p) => [p[0] * s, p[1] * s, p[2] * s]);
  const out = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  // the mount (model mm): straps at 22 % and 68 % of a height that puts both on the straight shell
  let groupPrint = null; const mtype = mt.type;
  if (mtype === 'strap' || mtype === 'clamp') {
    const zsP = zs0, ztP = zt0, bh = Math.max(zsP / 0.22, Math.min(ztP / 0.68, (zsP / 0.22 + ztP / 0.68) / 2));
    const MT = buildMount({ style: 'modern', mount: { type: mtype, screw: mt.screw, fit: mt.fit, tubeD: mt.tubeD }, print: pr }, s, { R, bodyH: bh }, {});
    for (const p of MT.parts) out.push({ ...p, body: 'mount' });
    groupPrint = { mount: mtype === 'clamp' ? (p) => p : (p) => [-p[2], p[1], p[0]] };
    if (mtype === 'strap' && MT.notes.plateW) { const sc = SCREWS[mt.screw], wall = (MT.notes.plateW - sc.head) / 2;
      if (wall < 1) checks.push({ lvl: 'bad', msg: `${mt.screw} counterbore leaves ${wall.toFixed(2)} mm of bracket beside it at this size.`, fix: mt.screw === 'M3' ? fix('Use M2', (y) => { y.mount.screw = 'M2'; }) : null });
      else checks.push({ lvl: 'ok', msg: `Bracket takes ${mt.screw} screws (${wall.toFixed(1)} mm beside the counterbore).` }); }
    if (mtype === 'clamp') checks.push({ lvl: 'info', msg: `Tube clamp fits a ${mt.tubeD} mm tube with ${mt.fit} mm clearance; one ${mt.screw} pinch screw.` });
    checks.push({ lvl: 'info', msg: `The mount prints as a separate piece: the straps snap over the cylinder from the front (the extinguisher's mount, sized for a Ø${f2(D * s)} mm cylinder).` });
  }
  const P = (v, ax) => v * k[ax] * s;
  const orients = { upright: { label: 'Standing on its foot ring', span: 0, fn: (p) => p } };
  const tiles = [
    { k: 'Collar', v: f2(P(2 * rc, 'x')), u: 'mm', s: `${nHoles ? `${nHoles} hand holes` : 'no hand holes'}${mt.valve ? ' · valve' : ''}` },
    { k: 'Mount', v: { strap: 'Strap bracket', clamp: `Tube clamp ${mt.tubeD} mm`, none: 'None' }[mtype], cls: 'small', s: mtype === 'strap' ? `${mt.screw} screws` : null },
  ];
  const dims = [{ id: 'collar', name: 'Collar Ø', a: [P(-rc, 'x'), P(-rc, 'y') - 2, P(H, 'z')], b: [P(rc, 'x'), P(-rc, 'y') - 2, P(H, 'z')], n: [0, -1, 0], value: P(2 * rc, 'x') }];
  const measured = [D, D, H];
  return { parts: out, orients, groupPrint, thin: [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: d.stem, details, dims, layout: Ly, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'propane', label: 'Propane', presets: PRESETS, defaultPreset: 'lb20', optional: true, group: 'bed',
  mountLegend: 'Propane cylinder', moreLegend: 'Propane cylinder: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['upright', 'Standing on its foot ring']], viewYaw: 30,
  axes: () => ({ x: 'X Ø', y: 'Y Ø', z: 'Z height', links: [['x', 'y']] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE, layout };
})();
