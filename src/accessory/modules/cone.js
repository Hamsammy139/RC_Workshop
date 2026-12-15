// ---- modules/cone.js ----
self.__ACC['modules/cone.js'] = (function () {
'use strict';
// modules/cone.js — v0.23.0 of the combined designer (Cargo_and_Course_Accessories_Spec.md §11): a traffic cone, course gear.
// Built at the size typed, in model mm, with no scale (C3), like the gate dome; the presets are real cones at 1/10. A square base
// plate (its top edge at 45°), a turned cone, the reflective bands as 0.4 mm recesses (a strip of tape sits flush) or raised
// bands, an optional flag hole, a hollow stackable version (open through the plate; the inside is steeper than 45°) and a magnet
// pocket under the base (its roof a 45° cone, so no bridge). Shape in fractions of the height H and the base, so both presets
// share it. Frame: the cone's axis on Z, base at z = 0.
const { Solid } = self.__ACC['csg.js'];
const { clone, f2 } = self.__ACC['kernel.js'];
const { lathe } = self.__ACC['shapes.js'];
const { sel, mlen, num, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { rr, loftZ, colorDefaults, paintsOf } = G;
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['cone', 'Cone', 'orange'], ['base', 'Base', 'black'], ['bands', 'Bands (raised)', 'white']];
const IN10 = 2.54; // 1 in at 1/10, in mm
const PRESETS = {
  short: { label: 'Short (18 in cone at 1/10)', units: 'mm', data: { stem: 'traffic-cone-short', b: 11 * IN10, h: 18 * IN10, bands: [[3, 6]] } },
  tall: { label: 'Tall (28 in cone at 1/10)', units: 'mm', data: { stem: 'traffic-cone-tall', b: 14 * IN10, h: 28 * IN10, bands: [[3.5, 6], [11.5, 4]] } },
};
const DEF = () => ({ bands: 'grooves', bandDepth: 0.4, flagHole: false, hollow: false, wall: 1.2, magnet: false, magD: 6, magH: 2, baseT: 0, tip: 0.065, detail: 'std' });
const MOUNT_ROWS = [
  sel('mount.bands', 'Bands', [['grooves', 'Grooves (for tape)'], ['raised', 'Raised'], ['none', 'None']], { tip: 'The reflective collars. Grooves: recesses as deep as a strip of reflective tape, so it sits flush. Raised: bands standing proud, in their own colour.' }),
  bool('mount.hollow', 'Hollow (stackable)', { tip: 'A hollow cone, open through the base plate, as the real ones stack. The inside is steeper than 45°, so it prints upright with no supports.' }),
  bool('mount.magnet', 'Magnet pocket', { tip: 'A pocket under the base for a disc magnet, to pin cones to a steel course plate. Its roof is a 45° cone, so it needs no bridge.' }),
];
const MORE_ROWS = [
  mlen('mount.bandDepth', 'Band depth', 0.1, 2, 0.05, { show: (c) => c.m.mount.bands !== 'none', tip: 'How deep the grooves are (or how proud the raised bands), in mm. 0.4 is about the thickness of reflective tape or vinyl.' }),
  bool('mount.flagHole', 'Flag hole', { tip: 'A hole down the top for a flag or a pin.' }),
  mlen('mount.wall', 'Wall (hollow)', 0.4, 5, 0.05, { show: (c) => !!c.m.mount.hollow }),
  mlen('mount.magD', 'Magnet Ø', 2, 20, 0.1, { show: (c) => !!c.m.mount.magnet }),
  mlen('mount.magH', 'Magnet thickness', 0.5, 10, 0.1, { show: (c) => !!c.m.mount.magnet }),
  mlen('mount.baseT', 'Base thickness (0 = auto)', 0, 20, 0.1, { tip: 'The base plate\'s thickness in mm. 0 keeps it at 3.5 % of the height, as the real cone.' }),
  num('mount.tip', 'Tip Ø', '× base', 0.02, 0.3, 0.005, { tip: 'The flat top\'s Ø as a share of the base: 0.065 on the real cone.' }),
  sel('mount.detail', 'Detail', [['std', 'Standard (96 around)'], ['fine', 'Fine (192 around)']]),
];
const natural = (d) => [d.b, d.b, d.h];

function build(m) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const B = size.x, H = size.z, checks = [], parts = [], mw = m.print.minWall, N = mt.detail === 'fine' ? 192 : 96;
  const add = (id, paint, solid) => solid && parts.push({ id, paint, solid, group: 'main', merge: 'shell', body: 'body' });
  const mag = !!mt.magnet, md = +mt.magD + 0.2, mh = +mt.magH, roof = md / 2; // the pocket: Ø + 0.1 a side, its roof a 45° cone
  const tB = +mt.baseT > 0 ? +mt.baseT : 0.035 * H, hollow = !!mt.hollow;
  const R0 = 0.375 * B, Rt = Math.max(0.05, (mt.tip * B) / 2), slope = (R0 - Rt) / (H - tB), Rz = (z) => R0 - slope * (z - tB);
  // the base plate: rounded square, its top edge chamfered at 45°
  const c = Math.min(tB * 0.4, B * 0.03), rc = 0.1 * B;
  let plate = loftZ([rr(B, B, rc), rr(B, B, rc), rr(B - 2 * c, B - 2 * c, Math.max(0.05, rc - c))], [0, tB - c, tB]);
  // the cone's outer profile, bottom → top, with the bands as 0.4 mm recesses (45° above each, so the cone above never overhangs)
  const bd = Math.max(0.05, +mt.bandDepth), bands = mt.bands === 'none' ? [] : d.bands.map(([from, wide]) => [H - (from / (d.h / IN10)) * H, H - ((from + wide) / (d.h / IN10)) * H]); // [top, bottom] z
  const prof = [[R0 + 0.01, tB - 0.01]];
  if (mt.bands === 'grooves') for (const [zt, zb] of bands.slice().reverse()) prof.push([Rz(zb), zb], [Rz(zb) - bd, zb], [Rz(zt - bd) - bd, zt - bd], [Rz(zt), zt]);
  prof.push([Rt, H]);
  const flag = mt.flagHole ? Math.max(0.6, 0.03 * H) / 2 : 0, flagD = 0.15 * H;
  let cone = lathe([[0, tB - 0.01], ...prof, [0, H]], N);
  if (hollow) { // the inside: the outer cone moved in by the wall (measured square to the slant), open down through the plate
    const w = +mt.wall / Math.cos(Math.atan(slope)), zA = Math.min(H - +mt.wall, tB + (R0 - w) / slope), hole = Math.max(0.5, Math.min(0.3 * B, R0 - w - 0.5));
    const zT = H - +mt.wall, rT = Math.max(0.05, Rz(zT) - w); // the inside runs parallel to the outside up to a wall below the tip
    cone = Solid.subtractAll(cone, [lathe(rT > 0.06 ? [[0, tB - 1], [R0 - w, tB - 1], [R0 - w, tB], [rT, zT], [0, zT]] : [[0, tB - 1], [R0 - w, tB - 1], [R0 - w, tB], [0, zA]], N)]);
    if (!mag) plate = Solid.subtractAll(plate, [Solid.cylinder('z', [0, 0, tB / 2], hole, tB + 1, N)]);
  }
  if (flag) cone = Solid.subtractAll(cone, [Solid.cylinder('z', [0, 0, H - flagD / 2 + 0.5], flag, flagD + 1, 24)]);
  if (mag) { // the pocket under the base, its roof a 45° cone
    const pk = lathe([[0, -0.5], [md / 2, -0.5], [md / 2, mh], [0, mh + roof]], 48);
    plate = Solid.subtractAll(plate, [pk]); if (!hollow) cone = Solid.subtractAll(cone, [pk]); }
  add('base', 'base', plate); add('cone', 'cone', cone);
  if (mt.bands === 'raised') for (const [zt, zb] of bands) add('band', 'bands', lathe([[Rz(zb) - 0.05, zb - bd], [Rz(zb) + bd, zb], [Rz(zt) + bd, zt], [Rz(zt) - 0.05, zt]], N, { closed: true }));
  // checks (spec §11.3)
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  if (2 * Rt < 1) checks.push({ lvl: 'warn', msg: `Tip Ø ${f2(2 * Rt)} mm: under 1 mm, it won't print cleanly.`, fix: fix('Blunter tip', (y) => { y.mount.tip = Math.max(+mt.tip, 1.2 / B); }) });
  const need = mh + roof + mw;
  if (mag && hollow && tB < need - 1e-9) checks.push({ lvl: 'bad', msg: `Magnet pocket ${f2(mh + roof)} mm deep (with its 45° roof): deeper than the ${f2(tB)} mm base, it opens into the hollow.`, fix: fix('Thicker base', (y) => { y.mount.baseT = Math.ceil(need * 10) / 10; }) });
  if (hollow && +mt.wall < mw - 1e-9) checks.push({ lvl: 'bad', msg: `Hollow wall ${f2(+mt.wall)} mm: under the ${mw} mm min wall.`, fix: fix('Thicken', (y) => { y.mount.wall = mw; }) });
  if (mag && hollow) checks.push({ lvl: 'info', msg: 'Hollow with a magnet: the base plate stays closed under the cone to hold the pocket.' });
  const orients = { upright: { label: 'Standing on its base', span: 0, fn: (p) => p } };
  const tiles = [
    { k: 'Bands', v: { grooves: 'Grooves', raised: 'Raised', none: 'None' }[mt.bands], s: mt.bands === 'none' ? '' : `${bands.length} × ${f2(bd)} mm ${mt.bands === 'grooves' ? 'deep' : 'proud'}` },
    { k: 'Cone', v: hollow ? 'Hollow' : 'Solid', s: `${mag ? `magnet ${f2(+mt.magD)} × ${f2(mh)}` : 'no magnet'}${mt.flagHole ? ' · flag hole' : ''}` },
  ];
  const dims = bands.map(([zt, zb], q) => ({ id: `band${q + 1}`, name: `Band ${q + 1}`, a: [Rz(zb) + 2, 0, zb], b: [Rz(zt) + 2, 0, zt], n: [1, 0, 0], value: zt - zb }));
  const measured = [B, B, H];
  return { parts, orients, thin: hollow ? [['Hollow wall', +mt.wall]] : [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: `${d.stem}-${f2(B)}x${f2(H)}`, details: [], dims, bandZ: bands, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'cone', label: 'Traffic cone', presets: PRESETS, defaultPreset: 'tall', optional: true, group: 'bed',
  modelSize: true, // course gear: built at the size typed (model mm), no scale (spec C3)
  mountLegend: 'Traffic cone', moreLegend: 'Traffic cone: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['upright', 'Standing on its base']], viewYaw: 30,
  axes: () => ({ x: 'X base', y: 'Y base', z: 'Z height', links: [['x', 'y']] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE };
})();
