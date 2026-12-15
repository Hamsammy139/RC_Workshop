// ---- modules/cooler.js ----
self.__ACC['modules/cooler.js'] = (function () {
'use strict';
// modules/cooler.js — v0.22.0 of the combined designer (Bed_Gear_Accessories_Spec.md §3): a roto-molded chest cooler.
// Built at the preset's real size (mm), stretched by the typed size ÷ the preset's size on each axis (the block's featuresFor rule,
// so every factor is exactly 1 at a preset size), then scaled. Raised details (latches, handles, hinge, drain, keepers) are never
// thinner than the min wall once printed (spec B4). Hollow (B5): the body is a cup and the lid lifts off on a plug lip; the wall and
// the fit are printed mm, not scaled. Frame: length along X, width (front −Y to back +Y) along Y, height Z, base at z = 0.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { sweepTube, filletPath } = self.__ACC['shapes.js'];
const { sel, num, mlen, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { rr, loftZ, cup, prismYZ, prismXZ, rod, colorDefaults, paintsOf, floorT } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['body', 'Body', 'white'], ['lid', 'Lid', 'white'], ['trim', 'Latches, handles and drain', 'dark'], ['feet', 'Feet and wheels', 'black']];
const chest = (stem, l, w, h, wheeled) => ({ stem, l: i(l), w: i(w), h: i(h), wheeled: !!wheeled });
const PRESETS = {
  qt20: { label: '20 qt roto-molded chest', units: 'mm', data: chest('cooler-20qt', 20.25, 14.5, 14.25) },
  qt45: { label: '45 qt roto-molded chest', units: 'mm', data: chest('cooler-45qt', 25.6, 15.9, 15.5) },
  qt65: { label: '65 qt roto-molded chest', units: 'mm', data: chest('cooler-65qt', 30.8, 17.3, 16.0) },
  qt45w: { label: '45 qt wheeled', units: 'mm', data: chest('cooler-45qt-wheeled', 29.66, 20.0, 19.25, true) },
};
const DEF = (d) => ({ handles: 'rope', latches: 2, lidPct: 22, taper: 0.5, corner: 1.5, hinge: true, drain: true, feet: true, tieDown: false, wheels: !!d.wheeled, hollow: false, wall: 1.2, lidFit: 0.2 });
const hollowOn = (c) => !!c.m.mount.hollow;
const MOUNT_ROWS = [
  sel('mount.handles', 'Handles', [['rope', 'Rope'], ['molded', 'Molded'], ['none', 'None']], { tip: 'Rope: two posts and a cord with a grip at each end. Molded: a recessed slot to lift by. None: plain ends.' }),
  sel('mount.latches', 'Latches', [[2, '2 (front)'], [0, 'None']], { tip: 'Two rubber T-latches on the front, hanging from the lid onto keeper bumps on the body.' }),
  bool('mount.wheels', 'Wheels and pull handle', { tip: 'Two wheels set into wells at one end, a pull handle folded on the lid and two feet under the other end. On for the wheeled preset.' }),
  bool('mount.hollow', 'Hollow with lift-off lid', { tip: 'The body prints as an open box and the lid as its own part, with a plug lip that drops into the opening. The hinge and latches are decoration. Split STLs gives the body and the lid.' }),
];
const MORE_ROWS = [
  num('mount.lidPct', 'Lid height', '% of H', 10, 50, 0.5, { tip: 'The lid as a share of the overall height. Real chests are about 22 %.' }),
  num('mount.taper', 'Taper per side', 'in (full size)', 0, 3, 0.05, { tip: 'How much narrower each side is at the base than at the top, at full size (it scales with the cooler). Real 45 qt chests are about 1 in longer at the top than at the base: 0.5 in a side.' }),
  num('mount.corner', 'Corner radius', 'in (full size)', 0.1, 5, 0.05, { tip: 'The radius of the four upright corners, at full size (it scales with the cooler).' }),
  bool('mount.hinge', 'Hinge', { tip: 'A three-knuckle hinge barrel along the back at the parting line.' }),
  bool('mount.drain', 'Drain plug', { tip: 'A round drain plug low on the front left.' }),
  bool('mount.feet', 'Feet', { tip: 'Four rubber pads under the corners; the body sits on them.' }),
  bool('mount.tieDown', 'Tie-down slots', { tip: 'Two slots on each long side near the base, for a strap to hold the cooler in the bed.' }),
  mlen('mount.wall', 'Wall (hollow)', 0.4, 5, 0.05, { show: hollowOn, tip: 'The hollow body\'s wall and floor, in printed mm (not scaled). 1.2 mm is three lines at a 0.4 nozzle.' }),
  mlen('mount.lidFit', 'Lid fit clearance (hollow)', 0, 1, 0.05, { show: hollowOn, tip: 'The gap round the lid\'s plug lip in the opening, in printed mm. 0.2 is a snug lift-off fit; add 0.1 if it binds.' }),
];

const natural = (d) => [d.l, d.w, d.h];

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const k = { x: m.size ? size.x / r2(n0[0]) : 1, y: m.size ? size.y / r2(n0[1]) : 1, z: m.size ? size.z / r2(n0[2]) : 1 };
  const pr = m.print, mw = pr.minWall, floored = new Set(), details = [];
  const fl = (t, ax, label) => { const v = floorT(t, k[ax], s, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v * k[ax] * s]); return v; };
  const L = d.l, W = d.w, H = d.h, checks = [], parts = [];
  const add = (id, paint, solid, o = {}) => solid && parts.push({ id, paint, solid, group: o.group || 'main', merge: 'shell', body: o.body || 'body' });
  // the frame: feet, parting line, overhang, groove, taper
  const hollow = !!mt.hollow, wheels = !!mt.wheels;
  const zf = mt.feet || wheels ? i(0.3) : 0, lidH = (H * mt.lidPct) / 100, zp = H - lidH, g = i(0.15), ov = i(0.25), er = i(0.4);
  const t = Math.max(0, mt.taper * IN), cr = Math.max(0.1, mt.corner * IN);
  const Lt = L - 2 * ov, Wt = W - 2 * ov, Lb = Math.max(Lt * 0.3, Lt - 2 * t), Wb = Math.max(Wt * 0.3, Wt - 2 * t), zt = zp - g;
  const half = (z, top, bot) => (bot + (top - bot) * Math.max(0, Math.min(1, (z - zf) / Math.max(1e-6, zt - zf)))) / 2; // the body's half size at z
  const hx = (z) => half(z, Lt, Lb), hy = (z) => half(z, Wt, Wb);
  // walls (printed mm → real, per axis; Thicken raises them to the min wall)
  const wallP = pr.thicken ? Math.max(mt.wall, mw) : mt.wall, wx = wallP / (s * k.x), wy = wallP / (s * k.y), wz = wallP / (s * k.z);
  const bodyLoops = [rr(Lb - 2 * er, Wb - 2 * er, cr - er), rr(Lb, Wb, cr), rr(Lt, Wt, cr), rr(Lt - 2 * g, Wt - 2 * g, cr - g), rr(Lt - 2 * g, Wt - 2 * g, cr - g)];
  const bodyZs = [zf, zf + er, zt, zt, zp];
  let body;
  if (hollow) {
    const zfl = zf + Math.max(wz, er), inAt = (z) => rr(2 * hx(z) - 2 * wx, 2 * hy(z) - 2 * wy, cr - Math.min(wx, wy));
    body = cup(bodyLoops, bodyZs, [inAt(zfl), rr(Lt - 2 * g - 2 * wx, Wt - 2 * g - 2 * wy, cr - g - Math.min(wx, wy))], [zfl, zp]);
  } else body = loftZ(bodyLoops, bodyZs);
  // recesses cut from the body (molded handles, tie-down slots, wheel wells): in a hollow body only as deep as the wall allows
  const cut = [], recessMax = hollow ? (wallP - mw) / s : Infinity; let shallow = false;
  const depthX = (dReal) => { const dd = Math.min(dReal, recessMax / k.x); if (dd < dReal - 1e-9) shallow = true; return dd; };
  const depthY = (dReal) => { const dd = Math.min(dReal, recessMax / k.y); if (dd < dReal - 1e-9) shallow = true; return dd; };
  const zc = zp - i(2.2); // handle height
  if (mt.handles === 'molded') for (const sx of [-1, 1]) {
    const dep = depthX(i(0.8)); if (dep < 0.01) continue;
    const xf = sx * hx(zc), xin = xf - sx * dep, xo = xf + sx * i(1), h2 = i(0.6);
    const pts = [[xin, zc - h2], [xo, zc - h2], [xo, zc + h2], [xf, zc + h2], [xin, zc + h2 - dep]];
    cut.push(prismXZ(sx > 0 ? pts : pts, -i(2.5), i(2.5)));
  }
  if (mt.tieDown) for (const sy of [-1, 1]) for (const x of [-L / 4, L / 4]) {
    const dep = depthY(i(0.54)); if (dep < 0.01) continue; // a 45° roof over a 0.6 in slot: at most 0.54 in deep
    const z0 = zf + i(0.5), yf = sy * hy(z0 + i(0.3)), yin = yf - sy * dep, yo = yf + sy * i(1), h = i(0.6);
    cut.push(prismYZ([[yin, z0], [yo, z0], [yo, z0 + h], [yf, z0 + h], [yin, z0 + h - dep]], x - i(0.75), x + i(0.75)));
  }
  const wr = i(2.5), ww = i(1.5), xw = Lb / 2 - i(2.6);
  if (wheels && !hollow) for (const sy of [-1, 1]) { // wells open to the side and the end, their roofs at 45° (no bridge over the wheel)
    const u0 = Wb / 2 - ww - i(0.1), u1 = W / 2 + i(1), uf = Wb / 2, zr = 2 * wr + i(0.2), Y = (u) => sy * u;
    cut.push(prismYZ([[Y(u0), zf - i(1)], [Y(u1), zf - i(1)], [Y(u1), zr - (u1 - uf)], [Y(uf), zr], [Y(u0), zr + (uf - u0)]], xw - wr - i(0.2), xw + wr + i(2))); }
  if (cut.length) body = Solid.subtractAll(body, cut);
  if (shallow) checks.push({ lvl: 'info', msg: `Hollow: the ${mt.handles === 'molded' ? 'molded handles' : 'recesses'}${mt.tieDown && mt.handles === 'molded' ? ' and tie-down slots' : mt.tieDown ? '' : ''} are only as deep as the wall allows, so they don't cut through.` });
  add('body', 'body', body);
  // lid: from the groove's inset outline out 45° to the overhang, up to a beveled top
  const lidLoops = [rr(Lt - 2 * g, Wt - 2 * g, cr - g), rr(L, W, cr + ov), rr(L, W, cr + ov), rr(L - 2 * er, W - 2 * er, cr + ov - er)];
  const lidZs = [zp, zp + ov + g, H - er, H];
  add('lid', 'lid', loftZ(lidLoops, lidZs), { group: hollow ? 'lid' : 'main', body: hollow ? 'lid' : 'body' });
  if (hollow) { // plug lip: inside the opening at the fit clearance, 1.5 mm deep (printed)
    const pd = 1.5 / (s * k.z), cx = (wallP + mt.lidFit) / (s * k.x), cy = (wallP + mt.lidFit) / (s * k.y);
    const pw = Lt - 2 * g - 2 * cx, ph = Wt - 2 * g - 2 * cy;
    if (pw > 0.5 && ph > 0.5) add('plug', 'lid', loftZ([rr(pw, ph, Math.max(0.01, cr - g - cx)), rr(pw, ph, Math.max(0.01, cr - g - cx))], [zp - pd, zp + 0.01]), { group: 'lid', body: 'lid' });
  }
  // hinge: three knuckles along the back at the parting line (octagons: 45° undersides)
  if (mt.hinge) { // hollow: with the lid (it lifts off with it)
    const r = Math.max(fl(i(0.3), 'y', 'Hinge'), fl(i(0.3), 'z', 'Hinge')), span = 0.8 * L, gap = i(0.3), kl = (span - 2 * gap) / 3;
    const ks = []; for (let q = 0; q < 3; q++) { const x0 = -span / 2 + q * (kl + gap); ks.push(rod('x', [x0 + kl / 2, W / 2 - r * 0.4 + (hollow ? i(0.06) : 0), zp], r, kl)); }
    add('hinge', 'trim', G.many(ks), { group: hollow ? 'lid' : 'main', body: hollow ? 'lid' : 'body' });
  }
  // latches: a plate hanging from the lid onto the body, its back filled to the body face, its underside at 45°; a keeper bump below
  if (+mt.latches === 2) for (const x of [-L / 4, L / 4]) { // hollow: the latch sits on the body, below the parting line
    const tl = fl(i(0.4), 'y', 'Latch'), top = hollow ? zt - 0.01 : zp + ov + g, bot = top - i(2.5) + (hollow ? ov + g : 0), yf = -W / 2 - tl, e = i(0.05);
    const yb = -hy(bot) + e, back = hollow ? [[-hy(top) + e, top]] : [[-W / 2 + e, top], [-W / 2 + ov + g + e, zp], [-W / 2 + ov + g + e, zt], [-hy(zt) + e, zt]];
    add('latch', 'trim', prismYZ([[yb, bot - (yb - yf)], [yf, bot], [yf, top], ...back], x - i(1.0), x + i(1.0)));
    const kp = fl(i(0.3), 'y', 'Latch keeper'), kh = i(0.3), kz = bot - (yb - yf) - i(0.15), kin = -hy(kz - kh - kp) + e, ko = -hy(kz) - kp;
    add('keeper', 'trim', prismYZ([[kin, kz - kh - (kin - ko)], [ko, kz - kh], [ko, kz], [-hy(kz) + e, kz]], x - i(0.6), x + i(0.6)));
  }
  // handles at both ends
  if (mt.handles === 'rope') for (const sx of [-1, 1]) { // posts on the end face, the cord hanging between them against the face, a grip at its foot
    const pd = fl(i(0.8), 'x', 'Rope handle post'), ps = i(0.8), e = i(0.05), face = (z) => sx * (hx(z) - e), py = i(2.4);
    for (const sy of [-1, 1]) { const y = sy * py, xf = face(zc), x1 = xf + sx * pd;
      add('handle-post', 'trim', prismXZ([[xf, zc - ps / 2 - pd], [x1, zc - ps / 2], [x1, zc + ps / 2], [xf, zc + ps / 2]], y - ps / 2, y + ps / 2)); }
    const cr2 = Math.max(fl(i(0.175), 'x', 'Rope'), fl(i(0.175), 'z', 'Rope')), arc = [];
    for (let q = 0; q <= 16; q++) { const a = Math.PI + (Math.PI * q) / 16, z = zc + py * Math.sin(a); arc.push([face(z) + sx * cr2, py * Math.cos(a), z]); }
    add('rope', 'trim', sweepTube(arc, cr2, 8));
    const gr = Math.max(fl(i(0.5), 'x', 'Rope grip'), fl(i(0.5), 'z', 'Rope grip'));
    add('grip', 'trim', rod('y', [face(zc - py) + sx * gr, 0, zc - py], gr, i(4)));
  }
  if (mt.drain) { const pr0 = fl(i(0.3), 'y', 'Drain plug'), zd = zf + i(1.4), yf = -hy(zd);
    add('drain', 'trim', rod('y', [-L / 2 + i(3), yf - pr0 / 2 + i(0.1), zd], i(0.5), pr0 + i(0.2))); }
  // feet (four, or two at the far end on the wheeled chest) and the wheels
  if (zf > 0) for (const sx of wheels ? [-1] : [-1, 1]) for (const sy of [-1, 1]) {
    const x = sx * (Lb / 2 - er - i(1.2)), y = sy * (Wb / 2 - er - i(1.2));
    add('foot', 'feet', Solid.box(x - i(1), x + i(1), y - i(1), y + i(1), 0, zf + i(0.05)));
  }
  if (wheels) {
    const wc = wr * Math.cos(Math.PI / 8); // the octagon's flat face on the ground
    for (const sy of [-1, 1]) { add('wheel', 'feet', rod('y', [xw, sy * (Wb / 2 - ww / 2), wc], wr, ww));
      if (!hollow) add('axle', 'feet', rod('y', [xw, sy * (Wb / 2 - ww - i(0.3)), wc], i(0.4), i(0.8))); }
    const pr2 = Math.max(fl(i(0.3), 'z', 'Pull handle'), fl(i(0.3), 'y', 'Pull handle')), x0 = L / 2 - i(1), y0 = -W / 2 + i(1), x1 = x0 - 0.6 * L, y1 = y0 + i(2);
    add('pull-handle', 'trim', sweepTube(filletPath([[x0, y0, H], [x1, y0, H], [x1, y1, H], [x0, y1, H]], i(0.6), 4), pr2, 8));
  }
  // checks (spec §3.6)
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  if (lidH * k.z * s < 2) checks.push({ lvl: 'warn', msg: `Lid ${f2(lidH * k.z * s)} mm tall: under 2 mm, it is hard to see and to lift.`, fix: fix('Lid 22 %', (y) => { y.mount.lidPct = 22; }) });
  if (hollow && wallP < mw - 1e-9) checks.push({ lvl: 'bad', msg: `Hollow wall ${f2(wallP)} mm: under the ${mw} mm min wall.`, fix: fix('Thicken', (y) => { y.print.thicken = true; }) });
  if (t > Wt / 4) checks.push({ lvl: 'warn', msg: `Taper ${f2(mt.taper)} in a side: more than a quarter of the width.`, fix: fix('Default taper', (y) => { y.mount.taper = 0.5; }) });
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  if (hollow) checks.push({ lvl: 'info', msg: `Hollow: ${f2(wallP)} mm wall, the lid lifts off on a plug lip at ${f2(mt.lidFit)} mm clearance. The body prints open side up, the lid top up; the hinge and latches are decoration.` });
  // scale to print: stretch by the size factors, then the scale
  const S = (sol) => sol.map((p) => [p[0] * k.x * s, p[1] * k.y * s, p[2] * k.z * s]);
  const out = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { upright: { label: 'Standing on its feet', span: 0, fn: (p) => p } };
  const P = (v, ax) => v * k[ax] * s;
  const tiles = [
    { k: 'Lid', v: f2(P(lidH, 'z')), u: 'mm', s: `${f2(mt.lidPct)} % of the height${hollow ? ' · lifts off' : ''}` },
    { k: 'Handles', v: { rope: 'Rope', molded: 'Molded', none: 'None' }[mt.handles], s: +mt.latches === 2 ? '2 latches' : 'no latches' },
    ...(hollow ? [{ k: 'Wall', v: f2(wallP), u: 'mm', s: `lid fit ${f2(mt.lidFit)} mm` }] : []),
  ];
  const dims = [{ id: 'lid', name: 'Lid height', a: [P(L / 2, 'x') + 1, P(-W / 2, 'y'), P(zp, 'z')], b: [P(L / 2, 'x') + 1, P(-W / 2, 'y'), P(H, 'z')], n: [1, 0, 0], value: P(lidH, 'z') }];
  if (hollow) dims.push({ id: 'wall', name: 'Hollow wall', a: [P(-Lt / 2 + g, 'x'), 0, P(zp, 'z')], b: [P(-Lt / 2 + g, 'x') + wallP, 0, P(zp, 'z')], n: [0, 0, 1], value: wallP });
  const stem = `${d.stem}${hollow ? '-hollow' : ''}${wheels && !d.wheeled ? '-wheels' : ''}`;
  const measured = [L * k.x, W * k.y, H * k.z];
  return { parts: out, orients, thin: hollow ? [['Hollow wall', wallP]] : [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: stem, details, dims, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'cooler', label: 'Cooler', presets: PRESETS, defaultPreset: 'qt45', optional: true, group: 'bed',
  mountLegend: 'Cooler', moreLegend: 'Cooler: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['upright', 'Standing on its feet']], viewYaw: 30,
  axes: () => ({ x: 'X length', y: 'Y width', z: 'Z height', links: [] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE };
})();
