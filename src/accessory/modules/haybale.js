// ---- modules/haybale.js ----
self.__ACC['modules/haybale.js'] = (function () {
'use strict';
// modules/haybale.js — v0.23.0 of the combined designer (Cargo_and_Course_Accessories_Spec.md §9): a small square bale of hay or
// straw. A box with soft edges (rounded on top, a 45° foot so it prints), the twine (grooves round the bale lengthwise, or raised
// strands), the flakes (cross grooves on the sides and top) and the cut straw on the two ends: a seeded inward displacement (C9),
// so one recipe always gives the same mesh. Built at the preset's real size, stretched by the typed size ÷ the preset's, scaled.
// Grooves are never under 0.3 mm deep printed; raised twine is never under the min wall (B4). Frame: X length, Y width, Z up.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { sel, int, num, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { loftZ, rrDense, prismXZ, prismYZ, rng, colorDefaults, paintsOf, floorT, thickenCtx, minFeature, grewLine } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['bale', 'Bale', 'straw'], ['twine', 'Twine', 'orange']];
const bale = (stem, l, w, h, strings) => ({ stem, l: i(l), w: i(w), h: i(h), strings });
const PRESETS = {
  s2: { label: '2-string bale', units: 'mm', data: bale('hay-bale-2string', 36, 18, 14, 2) },
  s3: { label: '3-string bale', units: 'mm', data: bale('hay-bale-3string', 44, 22, 16, 3) },
};
const DEF = (d) => ({ strings: d.strings, twine: 'groove', flakes: true, flakeEvery: 3, texture: true, seed: 1234, thickenScope: 'walls' });
const MOUNT_ROWS = [
  sel('mount.strings', 'Strings', [[2, '2'], [3, '3']], { tip: 'How many twines run round the bale lengthwise. Set by the preset.' }),
  sel('mount.twine', 'Twine', [['groove', 'Grooves'], ['raised', 'Raised strands']], { tip: 'Grooves: the twine pulled into the bale. Raised: a strand standing proud, at least the min wall thick.' }),
  { type: 'action', label: 'Shuffle the straw', tip: 'A new random pattern for the cut straw on the ends (the seed is kept in the recipe).', apply: (v) => { v.mount.seed = 1 + Math.floor(Math.random() * 9998); return v; }, msg: () => 'Shuffled the straw.' },
];
const MORE_ROWS = [
  bool('mount.flakes', 'Flakes', { tip: 'Shallow cross grooves on the sides and top where the baler cut the slices.' }),
  num('mount.flakeEvery', 'Flake spacing', 'in (full size)', 1, 12, 0.5, { show: (c) => !!c.m.mount.flakes, tip: 'The flakes\' spacing along the bale, at full size; real flakes are 2–3 in.' }),
  bool('mount.texture', 'Straw texture on the ends', { tip: 'The cut straw on the two ends: a random relief of up to 0.2 in (from the seed).' }),
  int('mount.seed', 'Seed', 1, 9999, { show: (c) => !!c.m.mount.texture, tip: 'The straw pattern\'s seed. Shuffle picks a new one; the same seed always gives the same bale.' }),
];
const natural = (d) => [d.l, d.w, d.h];

// the bale's outline in a plane (u across, v up), counter-clockwise: a 45° foot c, upright sides, a rounded top r
function profile(w, h, c, r, n = 6) {
  const p = [[-w / 2 + c, 0], [w / 2 - c, 0], [w / 2, c], [w / 2, h - r]];
  for (let q = 1; q < n; q++) { const a = (Math.PI / 2) * (q / n); p.push([w / 2 - r + r * Math.cos(a), h - r + r * Math.sin(a)]); }
  p.push([w / 2 - r, h], [-w / 2 + r, h]);
  for (let q = 1; q < n; q++) { const a = Math.PI / 2 + (Math.PI / 2) * (q / n); p.push([-w / 2 + r + r * Math.cos(a), h - r + r * Math.sin(a)]); }
  p.push([-w / 2, h - r], [-w / 2, c]);
  return p;
}
// a convex outline offset by dd (outward positive): each corner where its two neighbouring edges' offset lines meet
function offsetConvex(P, dd) {
  const n = P.length, L = [];
  for (let k = 0; k < n; k++) { const a = P[k], b = P[(k + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l;
    L.push([a[0] + nx * dd, a[1] + ny * dd, dx, dy]); }
  return L.map((e, k) => { const f = L[(k - 1 + n) % n], det = f[2] * e[3] - f[3] * e[2];
    if (Math.abs(det) < 1e-12) return [e[0], e[1]];
    const t = ((e[0] - f[0]) * e[3] - (e[1] - f[1]) * e[2]) / det; return [f[0] + f[2] * t, f[1] + f[3] * t]; });
}

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const k = { x: m.size ? size.x / r2(n0[0]) : 1, y: m.size ? size.y / r2(n0[1]) : 1, z: m.size ? size.z / r2(n0[2]) : 1 };
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [], checks = [], parts = [], tc = thickenCtx(m, mt, k, s);
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const add = (id, paint, solid) => solid && parts.push({ id, paint, solid, group: 'main', merge: 'shell', body: 'body' });
  const L = d.l, W = d.w, H = d.h, c = i(0.5), r = i(0.75), ns = Math.max(2, Math.min(3, +mt.strings | 0)), ys = [];
  for (let q = 0; q < ns; q++) ys.push(-W / 2 + (W * (q + 1)) / (ns + 1));
  // the body: loops up the bale, dense across the ends so the straw can be displaced; the foot and the top rounding stay plain
  const per = 24, zs = [0, c], loops = [];
  const step = i(0.45), zTop = H - r; for (let z = c + step; z < zTop - step * 0.5; z += step) zs.push(z); zs.push(zTop);
  const nTop = 5; for (let q = 1; q <= nTop; q++) zs.push(H - r + r * Math.sin((Math.PI / 2) * (q / nTop)));
  const inset = (z) => (z < c ? c - z : z > zTop ? r - Math.sqrt(Math.max(0, r * r - (z - zTop) ** 2)) : 0);
  const rnd = rng(mt.seed), amp = mt.texture ? minFeature(i(0.2), 'texture', tc, 'x', 'Straw texture') : 0, grooveAt = (y) => ys.some((y0) => Math.abs(y - y0) < i(0.4));
  for (const z of zs) { const e = inset(z), loop = rrDense(L - 2 * e, W - 2 * e, Math.max(i(0.05), r - e), 3, 1, per);
    if (amp > 0 && z > c + 1e-6 && z < zTop - 1e-6) for (const p of loop) { const v = rnd();
      if (Math.abs(Math.abs(p[0]) - L / 2) < 1e-6 && Math.abs(p[1]) < W / 2 - r + 1e-6 && !grooveAt(p[1])) p[0] -= Math.sign(p[0]) * amp * v; }
    loops.push(loop); }
  let body = loftZ(loops, zs);
  // twine grooves round the bale lengthwise (top, ends, bottom), flakes across the sides and top
  const cut = [], Pxz = profile(L, H, c, r), Pyz = profile(W, H, c, r);
  const gw0 = i(0.25), gd0 = Math.max(i(0.15), 0.3 / (s * Math.min(k.x, k.z))), heldGroove = gd0 > i(0.15) + 1e-9;
  if (mt.twine === 'groove') {
    const gw = minFeature(gw0, 'width', tc, 'y', 'Twine grooves'), gd = minFeature(gd0, 'depth', tc, 'z', 'Twine grooves');
    for (const y of ys) cut.push(prismXZ(offsetConvex(Pxz, i(1)), y - gw / 2, y + gw / 2, [offsetConvex(Pxz, -gd)]));
  } else { // raised strands: from the bed over the ends and the top, never under the bale (it would lift it)
    const tp = fl(i(0.15), 'z', 'Twine'), tw = fl(gw0, 'y', 'Twine'), keepUp = Solid.box(-L, L, -W, W, 0, H * 2);
    for (const y of ys) add('twine', 'twine', prismXZ(offsetConvex(Pxz, tp), y - tw / 2, y + tw / 2, [offsetConvex(Pxz, -i(0.05))]).intersect(keepUp));
  }
  const every = Math.max(i(1), i(+mt.flakeEvery || 3)), fw = minFeature(i(0.12), 'width', tc, 'x', 'Flakes'), fd = minFeature(Math.max(i(0.08), 0.3 / (s * Math.min(k.y, k.z))), 'depth', tc, 'z', 'Flakes');
  let nFlakes = 0;
  if (mt.flakes) { const above = Solid.box(-L, L, -W, W, c, H * 2);
    for (let x = -L / 2 + every; x < L / 2 - every * 0.5; x += every) { nFlakes++; cut.push(prismYZ(offsetConvex(Pyz, i(1)), x - fw / 2, x + fw / 2, [offsetConvex(Pyz, -fd)]).intersect(above)); } }
  if (cut.length) body = Solid.subtractAll(body, cut);
  add('bale', 'bale', body);
  // checks (spec §9.3)
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  if (heldGroove && mt.twine === 'groove') checks.push({ lvl: 'info', msg: 'Twine grooves held at 0.3 mm deep so they show when printed.' });
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  const gl = grewLine(tc); if (gl) checks.push({ lvl: 'info', msg: gl });
  const land = (every - fw) * s * k.x;
  if (tc.all && mt.flakes && nFlakes && land < mw - 1e-9) {
    checks.push({ lvl: 'warn', msg: `Thickened flakes now touch or merge: ${f2(Math.max(0, land))} mm between them.`, fix: fix('Fewer flakes', (y) => { y.mount.flakeEvery = (+mt.flakeEvery || 3) * 2; }) });
    checks.push({ lvl: 'info', msg: 'Or thicken only the walls and bars.', fix: fix('Walls and bars only', (y) => { y.mount.thickenScope = 'walls'; }) }); }
  const S = (sol) => sol.map((p) => [p[0] * k.x * s, p[1] * k.y * s, p[2] * k.z * s]);
  const out = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { flat: { label: 'Flat on its long face', span: gw0 * s * k.y, fn: (p) => p } };
  const P = (v, ax) => v * k[ax] * s;
  const tiles = [
    { k: 'Strings', v: String(ns), s: mt.twine === 'groove' ? `grooves ${f2(P(gd0, 'z'))} mm deep` : 'raised strands' },
    { k: 'Flakes', v: mt.flakes ? String(nFlakes) : 'None', s: mt.flakes ? `every ${f2(P(every, 'x'))} mm` : '' },
  ];
  const dims = ys.length > 1 ? [{ id: 'strings', name: 'String spacing', a: [P(L / 2, 'x') + 1, P(ys[0], 'y'), P(H, 'z')], b: [P(L / 2, 'x') + 1, P(ys[1], 'y'), P(H, 'z')], n: [0, 0, 1], value: P(ys[1] - ys[0], 'y') }] : [];
  const measured = [L * k.x, W * k.y, H * k.z];
  return { parts: out, orients, thin: [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: `${d.stem}${mt.twine === 'raised' ? '-raised' : ''}`, details, dims, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'haybale', label: 'Hay bale', presets: PRESETS, defaultPreset: 's2', optional: true, group: 'bed', thickenScope: true,
  mountLegend: 'Hay bale', moreLegend: 'Hay bale: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['flat', 'Flat on its long face']], viewYaw: 30,
  axes: () => ({ x: 'X length', y: 'Y width', z: 'Z height', links: [] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE, offsetConvex, profile };
})();
