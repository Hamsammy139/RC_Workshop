// ---- modules/drum.js ----
self.__ACC['modules/drum.js'] = (function () {
'use strict';
// modules/drum.js — v0.22.0 of the combined designer (Bed_Gear_Accessories_Spec.md §5): a steel drum, one turned profile (chimes,
// rolling hoops, ribs, the recessed top or the open top) plus the top's details (bungs, or the lid's bolt ring and lugs).
// Built at the preset's real size, stretched by the typed size ÷ the preset's (Ø on X and Y, linked; height on Z), then scaled.
// Hoops, bungs and the bolt ring are never thinner than the min wall printed (B4). Open, no lid (B5): hollow, wall and floor in
// printed mm. Frame: the drum's axis on Z, base at z = 0.
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { lathe } = self.__ACC['shapes.js'];
const { sel, int, mlen, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { prismXY, ngon, colorDefaults, paintsOf, floorT } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['body', 'Body', 'blue'], ['top', 'Top and lid', 'blue'], ['hw', 'Bungs and bolt ring', 'dark']];
const drum = (stem, d, h, hoops, head) => ({ stem, d: i(d), h: i(h), hoops, head });
const PRESETS = {
  g55c: { label: '55 gal closed head', units: 'mm', data: drum('drum-55gal', 23, 34.75, 2, 'closed') },
  g55o: { label: '55 gal open head', units: 'mm', data: drum('drum-55gal', 23, 34.5, 3, 'open') },
  g30: { label: '30 gal', units: 'mm', data: drum('drum-30gal', 19.5, 30, 2, 'closed') },
  g16o: { label: '16 gal open head', units: 'mm', data: drum('drum-16gal', 14.25, 27, 0, 'open') },
};
const DEF = (d) => ({ head: d.head, hoops: d.hoops, ribs: false, bungs: 2, wall: 1.2, detail: 'std' });
const MOUNT_ROWS = [
  sel('mount.head', 'Head', [['closed', 'Closed (bungs)'], ['open', 'Open, with lid'], ['nolid', 'Open, no lid (hollow)']], { tip: 'Closed: a fixed top with two bung caps. Open with lid: a lid held by a bolt ring. Open, no lid: hollow and open on top, a burn barrel or trash drum for the course.' }),
  sel('mount.hoops', 'Rolling hoops', [[0, 'None'], [2, '2'], [3, '3']], { tip: 'The rolled ribs round the drum: 2 at a third and two thirds of the height, 3 at a quarter, a half and three quarters.' }),
];
const MORE_ROWS = [
  bool('mount.ribs', 'Ribs between hoops', { tip: 'Two shallow beads between each pair of hoops (and between a hoop and a chime).' }),
  sel('mount.bungs', 'Bungs (closed head)', [[2, '2 (2 in and ¾ in)'], [1, '1 (2 in)'], [0, 'None']], { show: (c) => c.m.mount.head === 'closed', tip: 'The bung caps on the closed top: the big hex 2 in bung and the small round ¾ in vent.' }),
  mlen('mount.wall', 'Wall (no lid)', 0.4, 5, 0.05, { show: (c) => c.m.mount.head === 'nolid', tip: 'The open drum\'s wall and floor, in printed mm (not scaled).' }),
  sel('mount.detail', 'Detail', [['std', 'Standard (96 around)'], ['fine', 'Fine (192 around)']], { tip: 'How many facets round the drum. Fine is smoother and a bigger file.' }),
];
const natural = (d) => [d.d, d.d, d.h];

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const kr = m.size ? size.x / r2(n0[0]) : 1, kz = m.size ? size.z / r2(n0[2]) : 1, k = { x: kr, y: kr, z: kz };
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [], checks = [], parts = [];
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const add = (id, paint, solid) => solid && parts.push({ id, paint, solid, group: 'main', merge: 'shell', body: 'body' });
  const N = mt.detail === 'fine' ? 192 : 96, H = d.h, Rc = d.d / 2, Rb = Rc - i(0.25), ch = i(0.5), dc = Rc - Rb;
  const head = mt.head, nh = +mt.hoops, hoopZ = nh === 3 ? [H / 4, H / 2, (3 * H) / 4] : nh === 2 ? [H / 3, (2 * H) / 3] : [];
  const hp = hoopZ.length ? fl(i(0.3), 'x', 'Rolling hoop') : i(0.3), hw = i(0.8);
  const wallP = pr.thicken ? Math.max(mt.wall, mw) : mt.wall, wr = wallP / (s * kr), wz = wallP / (s * kz);
  // the outer profile, bottom → top
  const out = [[Rc, 0], [Rc, ch - dc], [Rb, ch]];
  const marks = [ch, ...hoopZ, H - ch]; // the ribs sit between these
  const beads = []; // [zCentre, proud, width, kind]
  for (const z of hoopZ) beads.push([z, hp, hw, 'hoop']);
  if (mt.ribs) for (let q = 0; q + 1 < marks.length; q++) { const a = marks[q], b = marks[q + 1]; for (const f of [1 / 3, 2 / 3]) beads.push([a + (b - a) * f, fl(i(0.08), 'x', 'Rib'), i(0.3), 'rib']); }
  beads.sort((p, q) => p[0] - q[0]);
  for (const [z, p, w, kind] of beads) {
    if (kind === 'hoop') out.push([Rb, z - w / 2 - p * 0.5], [Rb + p, z - w / 2 + p * 0.5], [Rb + p, z + w / 8], [Rb + p * 0.75, z + w / 4], [Rb, z + w / 2]);
    else out.push([Rb, z - w / 2], [Rb + p, z - w / 2 + p], [Rb, z + w / 2]);
  }
  out.push([Rb, H - ch - dc], [Rc, H - ch], [Rc, H]);
  let profile;
  if (head === 'nolid') profile = [[0, 0], ...out, [Rb - wr, H], [Rb - wr, wz], [0, wz]];
  else if (head === 'open') profile = [[0, 0], ...out, [Rc - i(0.4), H], [Rc - i(0.4), H - i(0.3)], [0, H - i(0.3)]];
  else profile = [[0, 0], ...out, [Rc - i(0.4), H], [Rc - i(0.4), H - i(0.75)], [0, H - i(0.75)]];
  add('body', 'body', lathe(profile, N));
  const topZ = head === 'open' ? H - i(0.3) : H - i(0.75);
  if (head !== 'nolid') add('top', 'top', lathe([[0, topZ - i(0.05)], [Rc - i(0.4) - 0.01, topZ - i(0.05)], [Rc - i(0.4) - 0.01, topZ + 0.02], [0, topZ + 0.02]], N));
  if (head === 'closed' && +mt.bungs > 0) {
    const bh = fl(i(0.3), 'z', '2 in bung'), af = i(2.75);
    add('bung', 'hw', prismXY(ngon(af / 2 / Math.cos(Math.PI / 6), 6, i(8.5), 0), topZ - 0.01, topZ + bh));
    if (+mt.bungs > 1) { const vh = fl(i(0.25), 'z', '¾ in bung'); add('vent', 'hw', prismXY(ngon(i(0.75), 24, -i(8.5), 0), topZ - 0.01, topZ + vh)); }
  }
  if (head === 'open') {
    // the lid's two stiffening rings, the bolt ring over the top chime (lower edge at 45°) and its lug pair with the bolt
    const rh = fl(i(0.15), 'z', 'Lid ring');
    for (const rf of [0.45, 0.75]) add('lid-ring', 'top', lathe([[Rc * rf - i(0.3), topZ], [Rc * rf + i(0.3), topZ], [Rc * rf + i(0.15), topZ + rh], [Rc * rf - i(0.15), topZ + rh]], N, { closed: true }));
    const bt = fl(i(0.25), 'x', 'Bolt ring'), b0 = H - i(0.75);
    add('bolt-ring', 'hw', lathe([[Rc - i(0.02), b0 - bt], [Rc + bt, b0], [Rc + bt, H + i(0.05)], [Rc - i(0.4), H + i(0.05)], [Rc - i(0.4), H - 0.01], [Rc - i(0.02), H - 0.01]], N, { closed: true }));
    const lx = Rc + bt - 0.01, lz = b0 + i(0.75) / 2, lw = i(1.0);
    for (const sy of [-1, 1]) { const y0 = sy * i(0.45), y1 = sy * (i(0.45) + i(0.5));
      add('lug', 'hw', G.prismXZ([[lx - 0.01, lz - lw / 2 - lw], [lx + lw, lz - lw / 2], [lx + lw, lz + lw / 2], [lx - 0.01, lz + lw / 2]], Math.min(y0, y1), Math.max(y0, y1))); }
    const br = Math.max(fl(i(0.25), 'x', 'Bolt'), fl(i(0.25), 'z', 'Bolt'));
    add('bolt', 'hw', G.rod('y', [lx + lw / 2, 0, lz], br, i(2.2)));
  }
  // checks (spec §5.4)
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  if (head === 'nolid' && wallP < mw - 1e-9) checks.push({ lvl: 'bad', msg: `Open drum wall ${f2(wallP)} mm: under the ${mw} mm min wall.`, fix: fix('Thicken', (y) => { y.print.thicken = true; }) });
  if (hoopZ.length) {
    const edges = [ch, ...hoopZ, H - ch].map((z) => z * kz * s); let close = Infinity;
    for (let q = 0; q + 1 < edges.length; q++) close = Math.min(close, edges[q + 1] - edges[q] - hw * kz * s * (q === 0 || q === edges.length - 2 ? 0.5 : 1));
    if (close < 2) checks.push({ lvl: 'warn', msg: `Hoops ${f2(Math.max(0, close))} mm apart (or from a chime): under 2 mm, they run together.`, fix: nh > 0 ? fix('Fewer hoops', (y) => { y.mount.hoops = nh === 3 ? 2 : 0; }) : null });
  }
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  if (head === 'nolid') checks.push({ lvl: 'info', msg: `Open, no lid: ${f2(wallP)} mm wall and floor; the inside is open to the top, so it prints with no supports.` });
  const S = (sol) => sol.map((p) => [p[0] * kr * s, p[1] * kr * s, p[2] * kz * s]);
  const P = (v, ax) => v * k[ax] * s;
  const res = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { upright: { label: 'Standing on its base', span: 0, fn: (p) => p } };
  const tiles = [
    { k: 'Head', v: { closed: 'Closed', open: 'Open + lid', nolid: 'Open' }[head], s: head === 'closed' ? `${mt.bungs} bung${+mt.bungs === 1 ? '' : 's'}` : head === 'open' ? 'bolt ring' : `${f2(wallP)} mm wall` },
    { k: 'Hoops', v: String(nh), s: hoopZ.length ? `at ${hoopZ.map((z) => f2(P(z, 'z'))).join(', ')} mm` : 'none' },
  ];
  const dims = hoopZ.map((z, q) => ({ id: `hoop${q + 1}`, name: `Hoop ${q + 1} height`, a: [P(Rc, 'x') + 2, 0, 0], b: [P(Rc, 'x') + 2, 0, P(z, 'z')], n: [1, 0, 0], value: P(z, 'z') }));
  const measured = [d.d * kr, d.d * kr, H * kz];
  return { parts: res, orients, thin: head === 'nolid' ? [['Open drum wall', wallP]] : [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: `${d.stem}-${head}`, details, dims, hoopZ: hoopZ.map((z) => P(z, 'z')), info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'drum', label: 'Drum', presets: PRESETS, defaultPreset: 'g55c', optional: true, group: 'bed',
  mountLegend: 'Drum', moreLegend: 'Drum: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['upright', 'Standing on its base']], viewYaw: 30,
  axes: () => ({ x: 'X Ø', y: 'Y Ø', z: 'Z height', links: [['x', 'y']] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE };
})();
