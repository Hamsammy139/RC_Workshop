// ---- modules/bucket.js ----
self.__ACC['modules/bucket.js'] = (function () {
'use strict';
// modules/bucket.js — v0.23.0 of the combined designer (Cargo_and_Course_Accessories_Spec.md §5): a 5-gallon pail. One turned
// profile (a straight taper, two stacking ribs and the top lip, their undersides at 45°), eight stiffening lugs, two handle ears and
// the wire bail (Down against the side, Up over the top, or None), and the lid of the lidded preset. Open (C7): hollow, the wall and
// floor in printed mm. The bail is never thinner than the min wall (B4). The recessed bottom of a real pail is left out: it would be
// a bridge the full width of the bucket. Built at the preset's real size (Ø on X and Y, linked; height on Z), stretched, scaled.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { lathe, sweepTube } = self.__ACC['shapes.js'];
const { sel, mlen, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { prismXZ, colorDefaults, paintsOf, floorT, solidFromFaces, thickenCtx, minFeature, grewLine } = Object.assign({}, G, self.__ACC['shapes.js']);
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;
const TAU = Math.PI * 2;

const ZONES = [['body', 'Bucket', 'white'], ['lid', 'Lid', 'white'], ['handle', 'Handle', 'silver'], ['grip', 'Grip', 'black']];
const pail = (stem, lid) => ({ stem, d: i(11.91), db: i(10.33), h: i(lid ? 15.25 : 14.5), lid });
const PRESETS = {
  open: { label: '5 gal open', units: 'mm', data: pail('bucket-5gal-open', false) },
  lid: { label: '5 gal with lid', units: 'mm', data: pail('bucket-5gal-lid', true) },
};
const DEF = (d) => ({ lid: !!d.lid, handle: 'down', wall: 1.0, ribs: true, lugs: true, detail: 'std', thickenScope: 'walls' });
const MOUNT_ROWS = [
  bool('mount.lid', 'Lid on', { tip: 'A lid snapped over the lip, its skirt down to the lower stacking rib. With the lid on the bucket is solid; off, it is open and hollow.' }),
  sel('mount.handle', 'Handle', [['down', 'Down (against the side)'], ['up', 'Up (over the top)'], ['none', 'None (ears only)']], { tip: 'The wire bail with its grip. Down: it lies on the side wall, so it prints on it. Up: standing over the bucket, its top a 45° peak.' }),
];
const MORE_ROWS = [
  mlen('mount.wall', 'Wall (open)', 0.4, 5, 0.05, { show: (c) => !c.m.mount.lid, tip: 'The open bucket\'s wall and floor, in printed mm (not scaled).' }),
  bool('mount.ribs', 'Stacking ribs', { tip: 'The two hoops below the lip that stop stacked pails jamming.' }),
  bool('mount.lugs', 'Side lugs', { tip: 'Eight upright stiffening lugs at the foot of the rim.' }),
  sel('mount.detail', 'Detail', [['std', 'Standard (96 around)'], ['fine', 'Fine (192 around)']], { tip: 'How many facets round the bucket.' }),
];
// the size follows the Lid option (spec §2.1's naturalFromOptions): 14.5 in open, 15.25 with the lid on
const natural = (d, mt) => [d.d, d.d, i(14.5) + ((mt ? mt.lid : d.lid) ? i(0.75) : 0)];

// a bead swept round the bucket at a falling height: its section in (r, z) is [[dr, dz], …] about (R(z) at the path, z(φ));
// the sections are joined round φ0 → φ1, capped at both ends. Its underside is steeper than 45° (the bail lies on the wall).
function bead(Rof, zOf, sec, a0, a1, n) {
  const rings = [];
  for (let k = 0; k <= n; k++) { const a = a0 + ((a1 - a0) * k) / n, z = zOf(a), R = Rof(z); rings.push(sec.map(([dr, dz]) => [(R + dr) * Math.cos(a), (R + dr) * Math.sin(a), z + dz])); }
  const F = [], m = sec.length;
  for (let k = 0; k < n; k++) for (let j = 0; j < m; j++) { const j1 = (j + 1) % m; F.push([rings[k][j], rings[k][j1], rings[k + 1][j1], rings[k + 1][j]]); }
  F.push(rings[0].slice().reverse(), rings[n].slice());
  return solidFromFaces(F);
}

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d, mt), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const kr = m.size ? size.x / r2(n0[0]) : 1, kz = m.size ? size.z / r2(n0[2]) : 1, k = { x: kr, y: kr, z: kz };
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [], checks = [], parts = [], tc = thickenCtx(m, mt, k, s);
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const add = (id, paint, solid) => solid && parts.push({ id, paint, solid, group: 'main', merge: 'shell', body: 'body' });
  const N = mt.detail === 'fine' ? 192 : 96, lidOn = !!mt.lid;
  // the profile in real inches: taper Ø10.33 → Ø11.41 at 12.6, then straight; ribs at 12.8 and 13.3; the lip bead at the top
  const Hb = i(14.5), Rl = d.d / 2, Rt = Rl - i(0.25), Rb = d.db / 2, zT = i(12.6), ch = i(0.12);
  const Rof = (z) => (z >= zT ? Rt : Rb + (Rt - Rb) * Math.max(0, z) / zT);
  const ribP = minFeature(i(0.15), 'proud', tc, 'x', 'Stacking ribs'), z1 = i(12.8), z2 = i(13.3), zl = Hb - i(0.5);
  const out = [[Rb - ch, 0], [Rb, ch], [Rt, zT]];
  if (mt.ribs) for (const z of [z1, z2]) out.push([Rt, z], [Rt + ribP, z + ribP], [Rt + ribP, z + i(0.3)], [Rt, z + i(0.3)]);
  out.push([Rt, zl], [Rl, zl + i(0.25)], [Rl, Hb]);
  const wallP = pr.thicken ? Math.max(mt.wall, mw) : mt.wall, wr = wallP / (s * kr), wz = wallP / (s * kz);
  let profile;
  if (lidOn) profile = [[0, 0], ...out, [0, Hb]];
  else { // open: the inside follows the taper, the wall measured across it
    const inner = [[Rt - wr, Hb], [Rt - wr, zT], [Rb - wr + (Rt - Rb) * wz / zT, wz], [0, wz]];
    profile = [[0, 0], ...out, ...inner]; }
  add('body', 'body', lathe(profile, N));
  // side lugs: eight upright ribs at the rim's foot, their feet at 45°, clear of the ears
  if (mt.lugs) { const p = minFeature(i(0.15), 'proud', tc, 'x', 'Side lugs'), w = minFeature(i(0.3), 'width', tc, 'x', 'Side lugs'), za = z1 - i(1.2), zb2 = z1 + 0.01;
    for (let q = 0; q < 8; q++) { const a = (TAU * (q + 0.5)) / 8;
      add('lug', 'body', prismXZ([[Rof(za) - i(0.03), za - p], [Rof(za) + p, za], [Rt + p, zb2], [Rt - i(0.03), zb2]], -w / 2, w / 2).rotate('z', (a * 180) / Math.PI)); } }
  // handle ears: bosses under the lip on ±X, their undersides at 45°
  const ep = fl(i(0.3), 'x', 'Handle ear'), zE0 = zl - i(0.8), zE1 = zl + 0.01, ex = Rt + ep;
  for (const sx of [1, -1]) add('ear', 'body', prismXZ([[Rof(zE0) - i(0.03), zE0 - ep], [ex, zE0], [ex, zE1], [Rt - i(0.03), zE1]], -i(0.5), i(0.5)).rotate('z', sx > 0 ? 0 : 180));
  const zp = (zE0 + zE1) / 2; // the bail's pivot height
  if (mt.handle !== 'none') {
    const wd = Math.max(fl(i(0.16), 'x', 'Bail'), fl(i(0.16), 'z', 'Bail')), gd = i(0.6);
    if (mt.handle === 'down') { // a bead lying on the wall from one ear, down round −Y, up to the other: z falls 3 in at the middle
      const drop = i(3.0), zOf = (a) => zp - drop * Math.sin(Math.min(Math.PI, Math.max(0, -a))), e = i(0.02);
      const sec = (t) => [[-e, -t * 1.25], [t, 0], [t, t * 0.6], [-e, t * 0.6]]; // the underside steeper than 45° along a falling path
      add('bail', 'handle', bead(Rof, zOf, sec(wd), 0, -Math.PI, 72));
      const ga = i(2) / Rof(zp - drop); // the grip: 4 in of arc round the middle
      add('grip', 'grip', bead(Rof, zOf, sec(gd / 2), -Math.PI / 2 - ga, -Math.PI / 2 + ga, 16));
    } else { // Up: legs from the ears, 45° shoulders, a peak; the grip along the top
      const xe = ex + wd, h1 = i(1.2), top = zp + h1 + xe;
      const path = [[xe, 0, zp], [xe, 0, zp + h1], [0, 0, top], [-xe, 0, zp + h1], [-xe, 0, zp]];
      add('bail', 'handle', sweepTube(path, wd, 8));
      const g = i(2) / Math.SQRT2;
      for (const sx of [1, -1]) add('grip', 'grip', sweepTube([[sx * g, 0, top - g], [0, 0, top]], gd / 2, 8));
    }
  }
  // the lid: a disc over the lip, its skirt down to the lower rib with a 45° lower edge; a raised ring and six tear tabs
  if (lidOn) {
    const Rs = Rl + i(0.1), zs = mt.ribs ? z1 : zl - i(0.3), Ri = Rt - i(0.12), H = n0[2];
    add('lid', 'lid', lathe([[0, Hb - i(0.1)], [Ri, Hb - i(0.1)], [Ri, zs], [Rs, zs + (Rs - Ri)], [Rs, H - i(0.1)], [Rs - i(0.1), H], [0, H]], N));
    const rh = minFeature(i(0.08), 'proud', tc, 'z', 'Lid ring');
    add('lid-ring', 'lid', lathe([[i(3.5), H - 0.01], [i(4.0), H - 0.01], [i(3.9), H + rh], [i(3.6), H + rh]], N, { closed: true }));
    const tp = fl(i(0.1), 'x', 'Tear tab'), tz0 = zs + (Rs - Ri) + i(0.05);
    const th = Math.max(i(0.5), tp + i(0.2)); // a floored tab stays taller than its 45° foot
    for (let q = 0; q < 6; q++) add('tab', 'lid', prismXZ([[Rs - i(0.02), tz0], [Rs + tp, tz0 + tp], [Rs + tp, tz0 + th], [Rs - i(0.02), tz0 + th]], -i(0.3), i(0.3)).rotate('z', 30 + 60 * q));
  }
  // checks (spec §5.3)
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  if (!lidOn && wallP < mw - 1e-9) checks.push({ lvl: 'bad', msg: `Bucket wall ${f2(wallP)} mm: under the ${mw} mm min wall.`, fix: fix('Thicken', (y) => { y.print.thicken = true; }) });
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  const gl = grewLine(tc); if (gl) checks.push({ lvl: 'info', msg: gl });
  if (!lidOn) checks.push({ lvl: 'info', msg: `Open: ${f2(wallP)} mm wall and floor; the inside is open to the top, so it prints with no supports.` });
  const S = (sol) => sol.map((p) => [p[0] * kr * s, p[1] * kr * s, p[2] * kz * s]);
  const res = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { upright: { label: 'Standing on its base', span: 0, fn: (p) => p } };
  const P = (v, ax) => v * k[ax] * s;
  const tiles = [
    { k: 'Bucket', v: lidOn ? 'Lidded' : 'Open', s: lidOn ? 'solid' : `${f2(wallP)} mm wall` },
    { k: 'Handle', v: { down: 'Down', up: 'Up', none: 'None' }[mt.handle], s: mt.handle === 'none' ? 'ears only' : 'wire bail with grip' },
  ];
  const dims = [{ id: 'bottom', name: 'Bottom Ø', a: [P(-Rb, 'x'), P(-Rb, 'y') - 2, 0], b: [P(Rb, 'x'), P(-Rb, 'y') - 2, 0], n: [0, -1, 0], value: P(2 * Rb, 'x') }];
  if (!lidOn) dims.push({ id: 'wall', name: 'Wall', a: [P(Rt, 'x') - wallP, 0, P(Hb, 'z')], b: [P(Rt, 'x'), 0, P(Hb, 'z')], n: [0, 0, 1], value: wallP });
  const measured = [d.d * kr, d.d * kr, n0[2] * kz];
  return { parts: res, orients, thin: lidOn ? [] : [['Bucket wall', wallP]], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: `bucket-5gal-${lidOn ? 'lid' : 'open'}`, details, dims, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'bucket', label: 'Bucket', presets: PRESETS, defaultPreset: 'open', optional: true, group: 'bed', thickenScope: true, naturalFromOptions: true,
  mountLegend: 'Bucket', moreLegend: 'Bucket: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['upright', 'Standing on its base']], viewYaw: 30,
  axes: () => ({ x: 'X Ø', y: 'Y Ø', z: 'Z height', links: [['x', 'y']] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE };
})();
