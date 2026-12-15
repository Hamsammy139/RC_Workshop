// ---- modules/waterjug.js ----
self.__ACC['modules/waterjug.js'] = (function () {
'use strict';
// modules/waterjug.js — v0.23.0 of the combined designer (Cargo_and_Course_Accessories_Spec.md §6): 5-gallon water containers.
//  · square jug: a rounded box with 45° shoulders and an inset foot, a moulded grip (a slot through the back top corner under a
//    diagonal bar, its roof the bar's 45° underside), a ribbed screw cap on the front top corner and a hideaway spigot, low on the front
//  · round jug: a drinks-cooler jug, a turned body with a lid band and flat seat lid, two moulded side handles and a spigot
//  · round bottle: a turned bottle, two grip rings, a shoulder at 45°, the neck and cap
// Solid (C7: no hollow version). Built at the preset's real size, stretched by the typed size ÷ the preset's, then scaled.
// The square jug's top recess (spec §6.2) is left out: the cap and the grip take the top. Frame: X length, Y width (front −Y), Z up.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { lathe } = self.__ACC['shapes.js'];
const { sel, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { rr, loftZ, prismXY, prismXZ, prismYZ, rod, colorDefaults, paintsOf, floorT, thickenCtx, minFeature, grewLine } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;
const TAU = Math.PI * 2;

const ZONES = [['jug', 'Jug', 'blue'], ['cap', 'Cap and spout', 'white'], ['lid', 'Lid (round jug)', 'white']];
const PRESETS = {
  square: { label: '5 gal square jug', units: 'mm', data: { stem: 'water-jug-5gal-square', kind: 'square', l: i(11.6), w: i(9.1), h: i(15.4) } },
  round: { label: '5 gal round jug (spigot)', units: 'mm', data: { stem: 'water-jug-5gal-round', kind: 'round', d: i(13), h: i(19.5) } },
  bottle: { label: '5 gal round bottle', units: 'mm', data: { stem: 'water-bottle-5gal', kind: 'bottle', d: i(10.75), h: i(19.5) } },
};
const DEF = () => ({ spout: 'out', grip: true, detail: 'std', thickenScope: 'walls' });
const MOUNT_ROWS = [
  sel('mount.spout', 'Spout', [['out', 'Out'], ['stowed', 'Stowed']], { show: (c) => c.m.data.kind !== 'bottle', tip: 'The spigot on the front: out and ready, or stowed (a flush cap).' }),
  bool('mount.grip', 'Grip slot', { show: (c) => c.m.data.kind === 'square', tip: 'The moulded hand slot through the back top corner, under a diagonal bar.' }),
];
const MORE_ROWS = [
  sel('mount.detail', 'Detail', [['std', 'Standard (96 around)'], ['fine', 'Fine (192 around)']], { show: (c) => c.m.data.kind !== 'square', tip: 'How many facets round the round jug or the bottle.' }),
];
const natural = (d) => (d.kind === 'square' ? [d.l, d.w, d.h] : [d.d, d.d, d.h]);

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const round = d.kind !== 'square', kx = m.size ? size.x / r2(n0[0]) : 1, ky = round ? kx : m.size ? size.y / r2(n0[1]) : 1, kz = m.size ? size.z / r2(n0[2]) : 1;
  const k = { x: kx, y: ky, z: kz };
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [], checks = [], parts = [], tc = thickenCtx(m, mt, k, s);
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const add = (id, paint, solid) => solid && parts.push({ id, paint, solid, group: 'main', merge: 'shell', body: 'body' });
  const N = mt.detail === 'fine' ? 192 : 96, H = d.h, out = mt.spout === 'out';
  // a ribbed screw cap standing on z0: a star outline (ribs 0.06 in proud) pushed up h
  const cap = (x, y, z0, r, h) => { const rib = minFeature(i(0.06), 'proud', tc, 'x', 'Cap ribs'), n = 32, pts = [];
    for (let q = 0; q < n; q++) { const a = (TAU * q) / n, rr0 = q % 2 ? r : r - rib; pts.push([x + rr0 * Math.cos(a), y + rr0 * Math.sin(a)]); }
    return prismXY(pts, z0 - i(0.05), z0 + h); };
  // the spigot on the front face (y = yf): a plug with a lever on top (Out) or a flush cap (Stowed); octagons, so 45° undersides
  const spigot = (x, z, yf) => { const r = i(0.7);
    if (!out) { add('spout', 'cap', rod('y', [x, yf - i(0.05), z], r, i(0.2))); return; }
    add('spout', 'cap', rod('y', [x, yf - i(0.25) + i(0.05), z], r, i(0.5) + i(0.1)));
    const lt = fl(i(0.4), 'z', 'Spigot lever'), y0 = yf - i(0.5), zt = z + r * Math.cos(Math.PI / 8);
    add('spout', 'cap', prismYZ([[y0 - i(0.05), zt - i(0.05)], [y0 + i(0.4), zt - i(0.05)], [y0 + i(0.4), zt + lt], [y0 - i(0.05) - lt, zt + lt]], x - i(0.6), x + i(0.6))); };
  let tiles = [];
  if (d.kind === 'square') {
    const L = d.l, W = d.w, cr = i(1.2), sh = i(1.5), ft = i(0.3), fIn = i(0.5);
    // the body: an inset foot flaring at 45° to the full box, the top shoulder chamfered at 45°
    const loops = [rr(L - 2 * fIn, W - 2 * fIn, Math.max(i(0.1), cr - fIn)), rr(L - 2 * fIn, W - 2 * fIn, Math.max(i(0.1), cr - fIn)), rr(L, W, cr), rr(L, W, cr), rr(L - 2 * sh, W - 2 * sh, Math.max(i(0.1), cr - sh))];
    let body = loftZ(loops, [0, ft, ft + fIn, H - sh, H]);
    let slotOk = true;
    if (mt.grip) { // the slot: between two planes parallel to the back shoulder, the bar 0.6 thick above it, 1.2 thick, 4.5 long
      const c = W / 2 + H - sh, bar = fl(i(0.6), 'z', 'Grip bar') * Math.SQRT2, t = i(1.2) * Math.SQRT2, lo = c - bar - t, hi = c - bar;
      if (i(1.2) * s * kz < 1) slotOk = false;
      else { const big = i(4); // a band between the planes y + z = lo and y + z = hi, from above the top to behind the back
        const band = [[lo - (H + big), H + big], [hi - (H + big), H + big], [W / 2 + big, hi - W / 2 - big], [W / 2 + big, lo - W / 2 - big]];
        body = Solid.subtractAll(body, [prismYZ(band, -i(2.25), i(2.25))]); }
    }
    add('jug', 'jug', body);
    // the cap on the front top corner, the spigot low on the front
    add('cap', 'cap', cap(-L / 2 + i(2.6), -W / 2 + sh + i(1.375) + i(0.2), H, i(1.375), fl(i(0.6), 'z', 'Cap')));
    spigot(L / 4, ft + fIn + i(1.0), -W / 2);
    if (!slotOk && mt.grip) checks.push({ lvl: 'info', msg: 'Grip slot left out: under 1 mm tall at this size.' });
    tiles = [{ k: 'Jug', v: 'Square', s: `${mt.grip && slotOk ? 'grip slot' : 'no grip slot'} · spout ${out ? 'out' : 'stowed'}` }];
  } else if (d.kind === 'round') {
    const R = d.d / 2, ch = i(0.3), band = minFeature(i(0.1), 'proud', tc, 'x', 'Lid band'), zl0 = H - i(2.5);
    add('jug', 'jug', lathe([[0, 0], [R - ch, 0], [R, ch], [R, zl0], [0, zl0]], N));
    add('lid', 'lid', lathe([[0, zl0 - i(0.05)], [R - i(0.02), zl0 - i(0.05)], [R + band, zl0 + band], [R + band, H - i(0.2)], [R - i(0.1), H], [0, H]], N));
    // two moulded side handles on ±X: blocks 3 wide, 2 tall, out to 14.5 across, their undersides 45°, a finger slot down through each
    const hp = i(0.75), z0 = H - i(5.5), z1 = H - i(3.5);
    for (const sx of [1, -1]) { const X = (v) => sx * v, x0 = R - i(0.4), x1 = R + hp;
      let h = prismXZ([[X(x0), z0 - (x1 - x0)], [X(x1), z0], [X(x1), z1], [X(x0), z1]], -i(1.5), i(1.5));
      const sw = minFeature(i(0.35), 'width', tc, 'x', 'Handle slot'), sxm = X(R + hp / 2 + i(0.03));
      h = Solid.subtractAll(h, [Solid.box(sxm - sw / 2, sxm + sw / 2, -i(0.9), i(0.9), z0 - i(2), z1 + i(1))]);
      add('handle', 'jug', h); }
    spigot(0, i(1.8), -R + i(0.05));
    tiles = [{ k: 'Jug', v: 'Round', s: `handles · spout ${out ? 'out' : 'stowed'}` }];
  } else {
    const R = d.d / 2, rn = i(1.1), rc = i(1.2), capH = i(0.9), ch = i(0.3), zn1 = H - capH, zn0 = zn1 - i(1.6), zs = zn0 - i(2.4); // the shoulder faces up: any curve prints
    const gp = minFeature(i(0.15), 'proud', tc, 'x', 'Grip rings'), prof = [[0, 0], [R - ch, 0], [R, ch]];
    for (const f of [1 / 3, 2 / 3]) { const z = H * f; if (z + i(0.5) < zs) prof.push([R, z - gp], [R + gp, z], [R + gp, z + i(0.3)], [R, z + i(0.3) + gp]); }
    prof.push([R, zs]); for (let q = 1; q < 8; q++) { const a = (Math.PI / 2) * (q / 8); prof.push([rn + (R - rn) * Math.cos(a), zs + (zn0 - zs) * Math.sin(a)]); }
    prof.push([rn, zn0], [rn, zn1 + i(0.05)], [0, zn1 + i(0.05)]);
    add('jug', 'jug', lathe(prof, N));
    add('cap', 'cap', lathe([[0, zn1], [rn - i(0.02), zn1], [rc, zn1 + (rc - rn)], [rc, H - i(0.08)], [rc - i(0.08), H], [0, H]], Math.min(N, 64)));
    tiles = [{ k: 'Bottle', v: 'Round', s: 'two grip rings' }];
  }
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  const gl = grewLine(tc); if (gl) checks.push({ lvl: 'info', msg: gl });
  const S = (sol) => sol.map((p) => [p[0] * kx * s, p[1] * ky * s, p[2] * kz * s]);
  const res = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { upright: { label: 'Standing on its base', span: 0, fn: (p) => p } };
  const P = (v, ax) => v * k[ax] * s;
  const dims = d.kind === 'square' ? [{ id: 'shoulder', name: 'Shoulder', a: [P(d.l / 2, 'x') + 1, P(-d.w / 2, 'y'), P(H - i(1.5), 'z')], b: [P(d.l / 2, 'x') + 1, P(-d.w / 2, 'y'), P(H, 'z')], n: [1, 0, 0], value: P(i(1.5), 'z') }] : [];
  const measured = d.kind === 'square' ? [d.l * kx, d.w * ky, H * kz] : [d.d * kx, d.d * kx, H * kz];
  return { parts: res, orients, thin: [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: d.stem, details, dims, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'waterjug', label: 'Water jug', presets: PRESETS, defaultPreset: 'square', optional: true, group: 'bed', thickenScope: true,
  mountLegend: 'Water jug', moreLegend: 'Water jug: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['upright', 'Standing on its base']], viewYaw: 30,
  axes: (d) => (d.kind === 'square' ? { x: 'X length', y: 'Y width', z: 'Z height', links: [] } : { x: 'X Ø', y: 'Y Ø', z: 'Z height', links: [['x', 'y']] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE };
})();
