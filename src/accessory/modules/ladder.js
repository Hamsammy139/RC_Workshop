// ---- modules/ladder.js ----
self.__ACC['modules/ladder.js'] = (function () {
'use strict';
// modules/ladder.js — v0.23.0 of the combined designer (Cargo_and_Course_Accessories_Spec.md §8): a loose ladder carried in the bed
// (not the service body's fixed ladder, which is the Flatbed tab's). Straight: two rails, D-shaped rungs at the rails' bed face
// (L2, confirmed: they print on the bed), rubber feet. Step (folded): the front section (rails, treads standing at 75°) with the rear
// section lying on it (rails, braces resting on the treads), the spreaders on the sides and the top cap at the head. Lying on its
// face. The length is an option (feet), so the natural size comes from the options (spec §2.1); rungs keep their 12 in pitch.
// Rails and rungs are never thinner than the min wall printed (B4). Frame: the length along X (feet at −X), width Y, depth Z.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { int, num, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { prismXY, prismXZ, prismYZ, colorDefaults, paintsOf, floorT, thickenCtx, grewLine } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['rails', 'Rails', 'silver'], ['rungs', 'Rungs and steps', 'silver'], ['feet', 'Feet and cap', 'black']];
const PRESETS = {
  st8: { label: 'Straight 8 ft', units: 'mm', data: { stem: 'ladder-straight', kind: 'straight', ft: 8, w: i(16), dp: i(3), rails: 'silver' } },
  st6: { label: 'Straight 6 ft', units: 'mm', data: { stem: 'ladder-straight', kind: 'straight', ft: 6, w: i(16), dp: i(3), rails: 'silver' } },
  sp6: { label: 'Step 6 ft (folded)', units: 'mm', data: { stem: 'ladder-step', kind: 'step', ft: 6, w: i(23.4), dp: i(9), rails: 'yellow' } },
  sp4: { label: 'Step 4 ft (folded)', units: 'mm', data: { stem: 'ladder-step', kind: 'step', ft: 4, w: i(19.8), dp: i(7.5), rails: 'yellow' } },
};
const DEF = (d) => ({ lengthFt: d.ft, count: 0, feet: true, tray: true, thickenScope: 'walls' });
const MOUNT_ROWS = [
  num('mount.lengthFt', 'Length', 'ft (full size)', 2, 24, 0.5, { tip: 'The ladder\'s length at full size. The rungs or steps keep their 12 in pitch, so their count follows the length unless you type one.' }),
  int('mount.count', 'Rungs or steps', 0, 30, { tip: '0: automatic, one every 12 in. Any other number spaces that many evenly.' }),
];
const MORE_ROWS = [
  bool('mount.feet', 'Feet', { tip: 'Rubber feet at the bottom ends of the rails.' }),
  bool('mount.tray', 'Top cap tray (step)', { show: (c) => c.m.data.kind === 'step', tip: 'The tool tray moulded in the step ladder\'s top cap.' }),
];
const natural = (d, mt) => [i(12 * (+(mt && mt.lengthFt) || d.ft)), d.w, d.dp];

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d, mt), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const k = { x: m.size ? size.x / r2(n0[0]) : 1, y: m.size ? size.y / r2(n0[1]) : 1, z: m.size ? size.z / r2(n0[2]) : 1 };
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [], checks = [], parts = [], tc = thickenCtx(m, mt, k, s);
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const add = (id, paint, solid) => solid && parts.push({ id, paint, solid, group: 'main', merge: 'shell', body: 'body' });
  const [L, W, D] = n0, x0 = -L / 2, x1 = L / 2, e = i(0.02), auto = !(+mt.count > 0);
  let n, pitch, xs = [];
  if (d.kind === 'straight') {
    const rt = fl(i(0.75), 'y', 'Rail'), rd = i(3.0), fp = mt.feet ? i(0.5) : 0, xr0 = x0 + fp;
    for (const sy of [-1, 1]) { const ya = sy > 0 ? W / 2 - rt : -W / 2, yb = sy > 0 ? W / 2 : -W / 2 + rt;
      add('rail', 'rails', Solid.box(xr0 - e, x1, ya, yb, 0, rd));
      if (mt.feet) add('foot', 'feet', Solid.box(x0, xr0 + i(1.0), ya, yb, 0, rd + i(0.1))); }
    n = auto ? Math.max(2, Math.round(L / i(12))) : +mt.count; pitch = (x1 - xr0) / n;
    const rr0 = Math.max(fl(i(0.625), 'x', 'Rung'), fl(i(0.625), 'z', 'Rung')), ns = 8;
    const D_ = (xc) => { const p = [[xc - rr0, 0], [xc + rr0, 0]]; for (let q = 1; q < ns; q++) { const a = (Math.PI * q) / ns; p.push([xc + rr0 * Math.cos(a), rr0 * Math.sin(a)]); } return p; };
    for (let q = 0; q < n; q++) { const xc = xr0 + pitch * (q + 0.5); xs.push(xc); add('rung', 'rungs', prismXZ(D_(xc), -W / 2 + rt - e, W / 2 - rt + e)); }
    if (2 * rr0 * 2 > pitch) checks.push({ lvl: 'warn', msg: `Rungs ${f2(pitch * k.x * s)} mm apart: closer than twice their Ø, they run together.`, fix: auto ? null : { label: 'Auto count', apply: (v) => { const y = clone(v); y.mount.count = 0; return y; } } });
  } else {
    // the folded step ladder: front rails (3.125 deep) on the bed, tapering from W at the feet to 14.5 in at the top cap
    const rt = fl(i(1.0), 'y', 'Rail'), fd = i(3.125), rd = i(1.875), wTop = i(14.5), cap = i(2.0), xc0 = x1 - cap;
    const half = (x) => (W + (wTop - W) * Math.max(0, Math.min(1, (x - x0) / (xc0 - x0)))) / 2; // outer half-width at x
    const rail = (sy, z0, z1) => { const Y = (v) => sy * v, pts = [[x0, Y(half(x0))], [xc0 + e, Y(half(xc0 + e))], [xc0 + e, Y(half(xc0 + e) - rt)], [x0, Y(half(x0) - rt)]]; return prismXY(pts, z0, z1); };
    for (const sy of [-1, 1]) { add('rail', 'rails', rail(sy, 0, fd)); add('rail', 'rails', rail(sy, fd - e, fd + rd)); }
    // treads: slabs standing at 75° on the bed, between the rails; the rear section's braces lie on their top edges
    n = auto ? Math.max(1, Math.round((xc0 - x0) / i(12)) - 1) : +mt.count; pitch = (xc0 - x0) / (n + 1);
    const tt = fl(i(0.6), 'x', 'Step'), lean = fd / Math.tan((75 * Math.PI) / 180);
    for (let q = 0; q < n; q++) { const xa = x0 + pitch * (q + 1) - tt / 2, hw = half(xa) - rt + e; xs.push(xa + tt / 2);
      add('step', 'rungs', prismXZ([[xa, 0], [xa + tt, 0], [xa + tt + lean, fd], [xa + lean, fd]], -hw, hw));
      const bw = half(xa + lean) - rt + e; add('brace', 'rails', Solid.box(xa + lean, xa + lean + tt, -bw, bw, fd - e, fd + fl(i(0.25), 'z', 'Brace'))); }
    // the spreaders: flat bars on the rails' outer faces from the bed up to the rear section, at 45° (so they print on the bed)
    const sp = fl(i(0.15), 'y', 'Spreader'), xm = x0 + (xc0 - x0) * 0.55, sl = fd + rd - i(0.4);
    for (const sy of [-1, 1]) { const y0 = sy * (half(xm + sl) - e), y1 = sy * (half(xm) + sp);
      add('spreader', 'rails', prismXZ([[xm, 0], [xm + i(0.8), 0], [xm + sl + i(0.8), sl], [xm + sl, sl]], Math.min(y0, y1), Math.max(y0, y1))); }
    // the top cap at the head: 2 in along the ladder, 14.5 wide, standing the full folded depth; the tray a pocket with a 45° roof
    let capS = Solid.box(xc0, x1, -wTop / 2, wTop / 2, 0, D);
    if (mt.tray) { const tz0 = i(1.5), tz1 = D - i(1.5), dep = i(0.6);
      capS = Solid.subtractAll(capS, [prismXZ([[x1 - dep, tz0], [x1 + i(0.1), tz0], [x1 + i(0.1), tz1 + dep], [x1 - dep, tz1]], -wTop / 2 + i(1.5), wTop / 2 - i(1.5))]); }
    add('cap', 'feet', capS);
    if (mt.feet) for (const sy of [-1, 1]) { const yo = sy * half(x0), yi = sy * (half(x0) - rt - i(0.1));
      add('foot', 'feet', Solid.box(x0, x0 + i(1.0), Math.min(yo, yi) - (sy < 0 ? i(0.1) : 0), Math.max(yo, yi) + (sy > 0 ? i(0.1) : 0), 0, fd + rd)); }
    if (2 * tt > pitch) checks.push({ lvl: 'warn', msg: `Steps ${f2(pitch * k.x * s)} mm apart: too close to read as steps.`, fix: auto ? null : { label: 'Auto count', apply: (v) => { const y = clone(v); y.mount.count = 0; return y; } } });
  }
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  const gl = grewLine(tc); if (gl) checks.push({ lvl: 'info', msg: gl });
  const S = (sol) => sol.map((p) => [p[0] * k.x * s, p[1] * k.y * s, p[2] * k.z * s]);
  const out = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { face: { label: d.kind === 'step' ? 'Lying on its face, treads down' : 'Lying on its face, rungs down', span: 0, fn: (p) => p } };
  const P = (v, ax) => v * k[ax] * s;
  const tiles = [{ k: d.kind === 'step' ? 'Steps' : 'Rungs', v: String(n), s: `every ${f2(P(pitch, 'x'))} mm${auto ? ' (auto)' : ''}` }, { k: 'Length', v: String(+(+mt.lengthFt).toFixed(2)), u: 'ft', s: 'full size' }];
  const dims = xs.length > 1 ? [{ id: 'pitch', name: d.kind === 'step' ? 'Step pitch' : 'Rung pitch', a: [P(xs[0], 'x'), P(-W / 2, 'y') - 2, 0], b: [P(xs[1], 'x'), P(-W / 2, 'y') - 2, 0], n: [0, -1, 0], value: P(xs[1] - xs[0], 'x') }] : [];
  const ftTok = String(+(+mt.lengthFt).toFixed(2)).replace('.', 'p');
  const measured = [L * k.x, W * k.y, D * k.z];
  return { parts: out, orients, thin: [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: `${d.stem}-${ftTok}ft`, details, dims, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'ladder', label: 'Ladder', presets: PRESETS, defaultPreset: 'st6', optional: true, group: 'bed', thickenScope: true, naturalFromOptions: true,
  mountLegend: 'Ladder', moreLegend: 'Ladder: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: (d) => ({ ...colorDefaults(ZONES), c_rails: d.rails }), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['face', 'Lying on its face']], viewYaw: 30,
  axes: () => ({ x: 'X length', y: 'Y width', z: 'Z depth', links: [] }),
  mountDefault: (d) => DEF(d),
  paints: (m) => paintsOf(ZONES, { c_rails: m.data.rails }), // v0.24.0: each preset's own rail colour, fixed
  natural, build,
};

return { MODULE };
})();
