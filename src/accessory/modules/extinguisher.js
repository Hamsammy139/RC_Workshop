// ---- modules/extinguisher.js ----
self.__ACC['modules/extinguisher.js'] = (function () {
'use strict';
// modules/extinguisher.js — Module 2: portable fire extinguishers (next-steps §4).
// Built at real size (mm) about a vertical axis, then scaled. Mounts are built at MODEL size (they take real screws
// and real cage tubes). Frame: cylinder axis = z, base at z = 0; label and gauge face +X (front), carry handle
// points +Y, hose / outlet on −Y, mount behind on −X.
const { Solid } = self.__ACC['csg.js'];
const { IN, UNITS, SCREWS, fmtU, f2, clone } = self.__ACC['kernel.js'];
const { sel, mlen } = self.__ACC['fields.js'];
const { lathe, ring, domePts, arcPts, rbox, place, scaleSolid, sweepTube, filletPath, torus, stretchSolid } = self.__ACC['shapes.js'];
const i = (v) => +(v * IN).toFixed(3);
const COLORS = { red: '#C62828', valve: '#B9C2C8', black: '#1E2225', white: '#EDEFF0', mount: '#2F353A', brass: '#C9A23E' };
const base = (o) => clone({
  style: 'modern',
  cyl: { d: i(4.25), h: i(16.375), rise: 0.6, base: 'ring', collarD: i(1.6), collarH: i(0.4), label: 'recessed', labelH: 0.5, labelDepth: 0.2, backFlat: true },
  valve: { h: i(2.2), handleL: i(4.2), handleT: i(0.32), handleW: i(0.75), leverGap: i(0.35), leverAng: 8, pin: true, pinD: i(1.0), pinWire: i(0.12), gauge: true, gaugeD: i(1.0) },
  dis: { type: 'hose', hoseD: i(0.5), style: 'relief', hornL: i(12), hornD: i(4.5) },
  mount: { type: 'strap', screw: 'M2', tubeD: 6, fit: 0.25 },
  colors: { body: COLORS.red, valve: COLORS.valve, hose: COLORS.black, label: COLORS.white, mount: COLORS.mount },
  ...o,
});
const deep = (a, b) => { for (const [k, v] of Object.entries(b)) a[k] = v && typeof v === 'object' && !Array.isArray(v) ? deep(a[k] || {}, v) : v; return a; };
const P = (over) => deep(base({}), over);
// Reference sizes from published spec sheets (next-steps §4.1); E5 from one collector listing (estimated)
const PRESETS = {
  e25: { label: '2.5 lb vehicle, dry chemical', units: 'in', data: P({ cyl: { d: i(3.375), h: i(14.75), collarD: i(1.3) }, valve: { h: i(1.8), handleL: i(3.0) }, dis: { type: 'nozzle' } }) },
  e5: { label: '5 lb dry chemical', units: 'in', data: P({}) },
  e10: { label: '10 lb dry chemical', units: 'in', data: P({ cyl: { d: i(5.125), h: i(21), collarD: i(1.8) }, valve: { h: i(2.4), handleL: i(4.5), handleT: i(0.36) }, dis: { hoseD: i(0.6) }, mount: { type: 'hook' } }) },
  co2: { label: '5 lb CO2 with horn', units: 'in', data: P({ cyl: { d: i(5.25), h: i(17), collarD: i(1.8), base: 'skirt', rise: 0.45 }, valve: { h: i(2.5), handleL: i(4.0), gauge: false }, dis: { type: 'horn', hoseD: i(0.6) }, mount: { type: 'hook' }, colors: { valve: COLORS.black } }) },
  pump: { label: 'Vintage brass pump (estimated)', units: 'in', data: P({ style: 'vintage', cyl: { d: i(3.5), h: i(14), label: 'off' }, dis: { type: 'pump' }, mount: { type: 'cradle' }, colors: { body: COLORS.brass, valve: COLORS.brass, hose: COLORS.black } }) },
};

// ---------- layout (real mm) ----------
function layout(m) {
  const c = m.cyl, v = m.valve, R = c.d / 2;
  const rise = c.rise * R, collarR = Math.min(c.collarD / 2, R * 0.8), neckR = collarR * 0.62, neckH = collarR * 0.55;
  const stack = rise + c.collarH + neckH + v.h + v.handleT;
  const bodyH = c.h - stack;
  return { R, rise, collarR, neckR, neckH, bodyH: Math.max(bodyH, 0.3 * c.d), short: bodyH < c.d, minH: stack + c.d };
}

// ---------- build ----------
function buildModern(m, s, lay, W) {
  const c = m.cyl, v = m.valve, dsc = m.dis, R = lay.R, parts = [];
  const add = (id, paint, solid, group = 'main') => parts.push({ id, paint, solid, group, merge: 'shell' });
  const dep = c.labelDepth / s, l0 = lay.bodyH * (0.5 - c.labelH / 2) + 0.05 * lay.bodyH, l1 = l0 + c.labelH * lay.bodyH;
  // body profile
  const f = 0.06 * c.d, pr = [[0, 0]];
  if (c.base === 'ring') pr.push([R - f, 0], ...arcPts(R - f, f, f, -90, 0, 5));
  else if (c.base === 'skirt') pr.push([R * 0.97, 0], [R * 0.97, 0.07 * c.d], [R, 0.075 * c.d]); // base boot, a step in from the wall
  else pr.push([R, 0]);
  if (c.label === 'recessed') pr.push([R, l0], [R - dep, l0 + dep], [R - dep, l1 - dep], [R, l1]);
  pr.push(...domePts(R, lay.bodyH, lay.rise, lay.collarR, 10));
  const zc = lay.bodyH + lay.rise * Math.sin(Math.acos(lay.collarR / R));
  pr.push([lay.collarR, zc + c.collarH], [lay.neckR, zc + c.collarH], [lay.neckR, zc + c.collarH + lay.neckH], [0, zc + c.collarH + lay.neckH]);
  // back flat: everything that reaches the mount side is cut on the same plane, so the body sits on the bed
  const cutAt = -R + Math.max(0.3 / s, 0.06 * R), flat = (sol) => (c.backFlat ? sol.subtract(Solid.box(-R - 5, cutAt, -R - 5, R + 5, -5, lay.bodyH + 5)) : sol);
  const zc0 = lay.bodyH + lay.rise * Math.sin(Math.acos(lay.collarR / R));
  add('cylinder', 'body', c.backFlat ? lathe(pr, 48).subtract(Solid.box(-R - 5, cutAt, -R - 5, R + 5, -5, zc0 + 5)) : lathe(pr, 48));
  if (c.label === 'recessed') add('label', 'label', flat(ring(R - dep - 0.02 / s, R - 0.005 / s, l0 + dep, l1 - dep, 48)));
  if (c.label === 'raised') add('label', 'label', flat(lathe([[R - 0.02 / s, l0], [R, l0], [R + dep, l0 + dep], [R + dep, l1 - dep], [R, l1], [R - 0.02 / s, l1]], 48, { closed: true })));
  // valve block
  const zv = zc + c.collarH + lay.neckH, vw = lay.collarR * 1.5, vd = lay.collarR * 1.7, vh = v.h * 0.62;
  add('valve', 'valve', rbox(vd, vw, vh + lay.neckH * 0.3, Math.min(vw, vh) * 0.18, 3).translate(0, 0, zv + vh / 2 - lay.neckH * 0.15));
  const zOut = zv + vh * 0.4, bossR = Math.max(dsc.hoseD * 0.62, lay.collarR * 0.3);
  add('outlet', 'valve', place(lathe([[0, 0], [bossR, 0], [bossR, vw * 0.5 + bossR], [0, vw * 0.5 + bossR]], 20), [0, -1, 0], [0, -vw * 0.2, zOut]));
  // gauge on the front face
  if (v.gauge && dsc.type !== 'horn') {
    const rg = v.gaugeD / 2, tB = rg * 0.5, fd = Math.min(0.25 / s, tB * 0.4);
    const zg = zv + vh * 0.62, xg = vd / 2 - 0.02 * vd;
    add('gauge', 'valve', place(lathe([[0, 0], [rg, 0], [rg, tB], [rg * 0.78, tB], [rg * 0.78, tB - fd], [0, tB - fd]], 28), [1, 0, 0], [xg, 0, zg]));
    add('gauge-face', 'label', place(lathe([[0, 0], [rg * 0.79, 0], [rg * 0.79, fd + 0.02 / s], [0, fd + 0.02 / s]], 28), [1, 0, 0], [xg + tB - fd - 0.01 / s, 0, zg]));
  }
  // carry handle + lever (plates in the y–z plane, width along x)
  const ht = W(v.handleT, 'Handle / lever'), hw = v.handleW, L = v.handleL;
  const zh = zv + vh * 0.12, drop = Math.tan((5 * Math.PI) / 180) * L;
  const plate = (pts) => Solid.prism(pts, [], -hw / 2, hw / 2, 'x');
  add('handle', 'valve', plate([[0, zh], [L, zh - drop], [L, zh - drop + ht], [0, zh + ht]]));
  const zt = zv + vh - 0.2 * ht, tip = zh - drop + ht + v.leverGap, ang = Math.atan2(tip - zt, L);
  const rise2 = Math.max(ang, (v.leverAng * Math.PI) / 180);
  add('lever', 'valve', plate([[-vw * 0.4, zt], [L * 0.96, zt + Math.tan(rise2) * (L * 0.96 + vw * 0.4)], [L * 0.96, zt + Math.tan(rise2) * (L * 0.96 + vw * 0.4) + ht], [-vw * 0.4, zt + ht]]));
  // pull pin + ring
  if (v.pin) {
    const wire = Math.max(v.pinWire, m.print.minWall / s), yp = vw * 0.5 + 0.12 * L, zp = (zh + ht + zt + Math.tan(rise2) * (yp + vw * 0.4)) / 2, pr2 = Math.max(0.05 * lay.collarR, wire / 2);
    add('pin', 'valve', place(lathe([[0, 0], [pr2, 0], [pr2, hw * 1.5], [0, hw * 1.5]], 12), [1, 0, 0], [-hw * 0.6, yp, zp]));
    const Rr = Math.max(v.pinD / 2 - wire / 2, wire);
    add('pin-ring', 'valve', place(torus(Rr, wire / 2, 28, 8), [1, 0, 0], [hw * 0.9, yp, zp - Rr + wire * 0.3]));
  }
  // discharge
  const yb = -(vw * 0.2 + vw * 0.5 + bossR); // outlet end
  if (dsc.type === 'nozzle') {
    const nl = lay.collarR * 1.3;
    add('nozzle', 'hose', place(lathe([[0, 0], [bossR * 0.95, 0], [bossR * 0.6, nl], [0, nl]], 18), [0, -1, -0.45], [0, yb + bossR * 0.3, zOut]));
  }
  if (dsc.type === 'hose' || dsc.type === 'horn') {
    const hr = W(dsc.hoseD, 'Hose') / 2, free = dsc.type === 'hose' && dsc.style === 'free';
    const yr = -(R + hr * (free ? 1.8 : 0.3)); // relief: 35 % of the hose sinks into the wall
    const zEnd = dsc.type === 'horn' ? zc - 0.1 * R : 0.25 * lay.bodyH;
    const pts = [[0, yb + hr * 0.4, zOut], [0, yr - 0.15 * R, zOut - 0.05 * R], ...(dsc.type === 'hose' ? [[0, yr, lay.bodyH * 0.92]] : []), [0, yr, zEnd]];
    const path = filletPath(pts, 0.35 * R, 6);
    add('hose', 'hose', sweepTube(path, hr, 14));
    if (dsc.type === 'hose') {
      const nl = 0.28 * c.d;
      add('nozzle', 'hose', place(lathe([[0, 0], [hr * 1.15, 0], [hr * 1.15, nl * 0.35], [hr * 0.75, nl], [0, nl]], 18), [0, 0, -1], [0, yr, zEnd + 0.01]));
      add('hose-clip', 'valve', rbox(hr * 3.2, hr * 2 + (free ? hr * 1.6 : 0) + 0.15 * R, hr * 2.2, hr * 0.5, 2).translate(0, -(R + (free ? hr * 0.8 : 0)) + 0.02 * R, lay.bodyH * 0.55));
    } else {
      const hR = dsc.hornD / 2, hL = Math.min(dsc.hornL, zEnd - 0.05 * R), xr = 0, yh = -(R + hR * 0.85), tR = hr * 1.4, md = hR * 0.5;
      // horn: frustum parked beside the cylinder, mouth down, recessed mouth
      add('horn', 'hose', lathe([[0, md], [hR * 0.82, 0], [hR, 0], [tR, hL], [0, hL]], 32).translate(xr, yh, zEnd - hL));
      add('horn-clip', 'valve', Solid.box(-tR * 1.5, tR * 1.5, yh + hR * 0.4, -R * 0.92, zEnd - hL * 0.45 - hr * 1.5, zEnd - hL * 0.45 + hr * 1.5));
      // hose runs from its path end to the horn top
      add('horn-hose', 'hose', sweepTube([[0, yr, zEnd], [0, yh, zEnd - 0.02 * R]], hr, 12));
    }
  }
  return { parts: parts.map((p) => ({ ...p, solid: scaleSolid(p.solid, s) })), zc, zv, vw, vd, vh };
}

function buildVintage(m, s, W) {
  const c = m.cyl, R = c.d / 2, Lb = c.h * 0.8, dE = R * 0.45, parts = [];
  const add = (id, paint, solid) => parts.push({ id, paint, solid, group: 'main', merge: 'shell' });
  const band = (z, w, h) => [[R, z - w], [R + h, z - w + h], [R + h, z + w - h], [R, z + w]];
  const prof = [[0, 0], ...domePts(R, dE, -dE, 0, 8).reverse().slice(1), ...band(Lb * 0.16, R * 0.18, R * 0.05), ...band(Lb * 0.84, R * 0.18, R * 0.05), ...domePts(R, Lb - dE, dE, 0, 8)];
  let body = place(lathe(prof.filter((p, k) => k === 0 || p[1] >= prof[k - 1][1] - 1e-9), 40), [1, 0, 0], [-Lb / 2, 0, R]);
  const cut = Math.max(0.3 / s, 0.06 * R);
  body = body.subtract(Solid.box(-Lb, Lb, -R - 5, R + 5, -5, cut));
  add('body', 'body', body);
  // pump rod + T handle at +X, nozzle at −X
  const rodR = Math.max(R * 0.09, m.print.minWall / s / 2), rodL = c.h * 0.12;
  add('rod', 'valve', place(lathe([[0, 0], [rodR, 0], [rodR, rodL + dE * 0.6], [0, rodL + dE * 0.6]], 14), [1, 0, 0], [Lb / 2 - dE * 0.6, 0, R]));
  const tR = Math.max(R * 0.13, m.print.minWall / s / 2);
  add('t-handle', 'valve', place(lathe([[0, 0], [tR, 0], [tR, c.d * 0.9], [0, c.d * 0.9]], 14), [0, 1, 0], [Lb / 2 + rodL, -c.d * 0.45, R]));
  const nl = c.h * 0.07;
  add('nozzle', 'hose', place(lathe([[0, 0], [R * 0.22, 0], [R * 0.1, nl + dE * 0.5], [0, nl + dE * 0.5]], 16), [-1, 0, 0], [-Lb / 2 + dE * 0.5, 0, R]));
  return { parts: parts.map((p) => ({ ...p, solid: scaleSolid(p.solid, s) })), Lb, tR };
}

// ---------- mounts (model mm) ----------
function buildMount(m, s, lay, B) {
  const mt = m.mount, sc = SCREWS[mt.screw], fit = mt.fit, out = [], notes = {};
  const add = (id, solid) => out.push({ id, paint: 'mount', solid, group: 'mount', merge: 'shell' });
  const hole = (x0, x1, y, z) => [Solid.cylinder('x', [(x0 + x1) / 2, y, z], sc.hole / 2, x1 - x0 + 2, 20), Solid.cylinder('x', [x1 - sc.cb / 2 + 0.5, y, z], sc.head / 2, sc.cb + 1, 24)];
  if (m.style === 'vintage') {
    if (mt.type !== 'cradle') return { parts: out, notes };
    const R = (m.cyl.d / 2) * s, Lb = B.Lb * s, tp = sc.cb + 1.2, w = Math.max(2 * R * 0.9, sc.head + 4);
    let plate = Solid.box(-Lb * 0.42, Lb * 0.42, -w / 2, w / 2, -tp, 0);
    for (const x of [-Lb * 0.12, Lb * 0.12]) plate = plate.subtract(Solid.cylinder('z', [x, 0, -tp / 2], sc.hole / 2, tp + 2, 20)).subtract(Solid.cylinder('z', [x, 0, -sc.cb / 2 + 0.01], sc.head / 2, sc.cb + 0.02, 24));
    add('cradle-plate', plate);
    for (const x of [-Lb * 0.3, Lb * 0.3]) add('saddle', place(ring(R + fit, R + fit + 1.2, -1.5, 1.5, 40, (160 * Math.PI) / 180, (380 * Math.PI) / 180), [1, 0, 0], [x, 0, R]));
    notes.plateW = w; return { parts: out, notes };
  }
  const R = lay.R * s, H = lay.bodyH * s, rIn = R + fit, rOut = rIn + 1.1, sh = Math.max(2.4, 0.06 * H);
  const a0 = (60 * Math.PI) / 180, a1 = (300 * Math.PI) / 180; // straps wrap 240°, open at the front (snap-in)
  const tp = sc.cb + 1.2, xb = -rOut + 0.3; // back plate front face just inside the strap
  const w = Math.max(R * 1.5, sc.head + 4.5);
  notes.plateW = w;
  if (mt.type === 'strap' || mt.type === 'clamp') {
    for (const z of [H * 0.22, H * 0.68]) add('strap', ring(rIn, rOut, z - sh / 2, z + sh / 2, 48, a0, a1));
    add('cradle', Solid.box(xb - tp, R * 0.55, -R * 0.55, R * 0.55, -1.4, 0));
    if (mt.type === 'strap') {
      let plate = Solid.box(xb - tp, xb, -w / 2, w / 2, -1.4, H * 0.8);
      for (const z of [H * 0.45, H * 0.08 + 2]) for (const q of hole(xb - tp, xb, 0, z)) plate = plate.subtract(q);
      add('back-plate', plate);
    } else {
      const spine = Solid.box(xb - 1.6, xb, -w / 2, w / 2, -1.4, H * 0.8);
      add('spine', spine);
      const tr = mt.tubeD / 2 + fit, cw = 1.4, xc = xb - 1.6 - tr - cw + 0.2, zc = tr + cw - 1.4;
      let clamp = place(ring(tr, tr + cw, -w / 2, w / 2, 40), [0, 1, 0], [xc, -w / 2, zc]);
      const tabH = Math.max(sc.head + 1, 4), tabT = 1.6;
      let tabs = Solid.box(xc - 0.5 - tabT, xc + 0.5 + tabT, -w / 2, w / 2, zc + tr, zc + tr + cw + tabH);
      tabs = tabs.subtract(Solid.cylinder('x', [xc, 0, zc + tr + cw + tabH / 2], sc.hole / 2, 10, 20));
      clamp = clamp.union(tabs).subtract(Solid.box(xc - 0.4, xc + 0.4, -w, w, zc, zc + tr + cw + tabH + 1)); // split for the pinch screw
      add('tube-clamp', clamp);
      notes.tube = mt.tubeD;
    }
  } else if (mt.type === 'hook') {
    const zf = (B.zc + m.cyl.collarH) * s, nr = lay.neckR * s + fit, ft = Math.max(1.0, lay.neckH * s * 0.6);
    let fork = Solid.box(xb - tp, nr + 2.2, -(nr + 2), nr + 2, zf, zf + ft);
    fork = fork.subtract(Solid.cylinder('z', [0, 0, zf + ft / 2], nr, ft + 2, 32)).subtract(Solid.box(0, nr + 5, -nr, nr, zf - 1, zf + ft + 1));
    add('hook', fork);
    let plate = Solid.box(xb - tp, xb, -w / 2, w / 2, H * 0.35, zf + ft);
    for (const q of hole(xb - tp, xb, 0, H * 0.35 + (zf - H * 0.35) * 0.45)) plate = plate.subtract(q);
    add('back-plate', plate);
    add('pad', Solid.box(xb - 0.2, -R * 0.94, -w / 2 * 0.6, w / 2 * 0.6, H * 0.35, H * 0.35 + 3));
  }
  return { parts: out, notes };
}

function wallFn(m, s, thick) {
  return (real, label) => { if (m.print.thicken && real * s < m.print.minWall) { thick.push(`${label} ${(real * s).toFixed(2)} → ${m.print.minWall.toFixed(2)} mm`); return m.print.minWall / s; } return real; };
}

const LEN = { cyl: ['d', 'collarD', 'collarH'], valve: ['h', 'handleL', 'handleT', 'handleW', 'leverGap', 'pinD', 'pinWire', 'gaugeD'], dis: ['hoseD', 'hornL', 'hornD'] };
const isVintage = (d) => d.style === 'vintage';
const natural = (d) => (isVintage(d) ? [d.cyl.h, d.cyl.d, d.cyl.d] : [d.cyl.d, d.cyl.d, d.cyl.h]);
// Size (simplify §3.2): the cylinder Ø scales every fitting with it; the overall height is matched exactly and the
// straight body takes up the difference. The vintage pump lies down: X = length, Y = Z = Ø.
function sizedData(d0, size) {
  const n0 = natural(d0), d = clone(d0), v = isVintage(d0);
  const kd = (v ? size.y : size.x) / d0.cyl.d;
  for (const [g, keys] of Object.entries(LEN)) for (const k of keys) d[g][k] *= kd;
  d.cyl.h = v ? size.x : size.z;
  void n0;
  return d;
}
const MOUNT_ROWS = [
  sel('mount.type', 'Mount', (c) => (isVintage(c.m.data) ? [['cradle', 'Horizontal cradle'], ['none', 'None']] : [['strap', 'Strap bracket'], ['hook', 'Wall hook'], ['clamp', 'Cage tube clamp'], ['none', 'None']]), { tip: 'Printed as a separate piece, laid flat beside the extinguisher.' }),
  sel('mount.screw', 'Screws', [['M2', 'M2'], ['M3', 'M3']], { show: (c) => ['strap', 'hook', 'cradle'].includes(c.m.mount.type) }),
  mlen('mount.tubeD', 'Cage tube Ø', 2, 25, 0.1, { show: (c) => c.m.mount.type === 'clamp', tip: 'The model tube on your crawler (brass rod or printed cage), in mm.' }),
  mlen('mount.fit', 'Fit clearance', 0, 0.8, 0.05, { show: (c) => c.m.mount.type !== 'none' }),
];

const MODULE = {
  key: 'extinguisher', label: 'Extinguisher', presets: PRESETS, defaultPreset: 'e25',
  orientations: [['back', 'On its back'], ['upright', 'Upright']],
  viewYaw: 38,
  axes: (d) => (isVintage(d) ? { x: 'X length', y: 'Y Ø', z: 'Z Ø', links: [['y', 'z']] } : { x: 'X Ø (front–back)', y: 'Y Ø (side–side)', z: 'Z overall height', links: [['x', 'y']] }),
  mountRows: MOUNT_ROWS,
  mountDefault: (d) => clone(d.mount),
  natural: (d) => natural(d),
  paints: (m) => { const c = m.data.colors; return { body: { label: 'Body', color: c.body }, valve: { label: 'Valve / handle', color: c.valve }, hose: { label: 'Hose / nozzle', color: c.hose }, label: { label: 'Label / gauge', color: c.label }, mount: { label: 'Mount', color: c.mount } }; },
  build(m0, { s }) {
    const n0 = natural(m0.data), size = m0.size || { x: n0[0], y: n0[1], z: n0[2] };
    const m = { ...sizedData(m0.data, size), mount: { ...m0.data.mount, ...(m0.mount || {}) }, units: m0.units, print: m0.print };
    const u = m.units, Ul = UNITS[u].label, thick = [], W = wallFn(m, s, thick), vintage = m.style === 'vintage';
    const lay = layout(m);
    let B = vintage ? buildVintage(m, s, W) : buildModern(m, s, lay, W);
    if (vintage) { // overall length (nozzle to T-handle) matched exactly: stretch along the body axis
      let a = Infinity, b = -Infinity; for (const p of B.parts) for (const pl of p.solid.polys) for (const q of pl.v) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); }
      const fx = (m.cyl.h * s) / (b - a); B.parts = B.parts.map((p) => ({ ...p, solid: stretchSolid(p.solid, fx, 1, 1) })); B.Lb *= fx;
    }
    if (!vintage) { // match the spec-sheet overall height exactly: everything above the body moves with it
      let top = -Infinity; for (const p of B.parts) for (const pl of p.solid.polys) for (const q of pl.v) top = Math.max(top, q[2]);
      const err = m.cyl.h - top / s;
      if (Math.abs(err) > 0.05 && lay.bodyH + err > 0.3 * m.cyl.d) { lay.bodyH += err; thick.length = 0; B = buildModern(m, s, lay, W); }
    }
    const MT = buildMount(m, s, lay, B);
    const parts = [...B.parts, ...MT.parts];
    const checks = [], add = (lvl, msg, fix, ids) => checks.push({ lvl, msg, fix, parts: ids });
    const fix = (label, f) => ({ label, apply: (x) => { const y = clone(x); f(y); return y; } });
    const thin = [];
    if (!vintage) {
      thin.push(['Handle / lever', W(m.valve.handleT, 'Handle / lever') * s]);
      if (m.dis.type === 'hose' || m.dis.type === 'horn') thin.push(['Hose', W(m.dis.hoseD, 'Hose') * s]);
      if (lay.short) add('bad', `Overall height leaves no room for the cylinder: the valve stack needs at least ${fmtU(lay.minH, u)} ${Ul}.`, fix('Set minimum height', (y) => { y.size = { ...y.size, z: +(lay.minH + 0.5 * IN).toFixed(2) }; }));
    } else thin.push(['Pump rod', Math.max(m.cyl.d / 2 * 0.09, m.print.minWall / s / 2) * 2 * s]);
    if (['strap', 'hook', 'cradle'].includes(m.mount.type) && MT.notes.plateW) {
      const sc = SCREWS[m.mount.screw], wall = (MT.notes.plateW - sc.head) / 2;
      if (wall < 1) add('bad', `${m.mount.screw} counterbore leaves ${wall.toFixed(2)} mm of bracket beside it at this scale.`, m.mount.screw === 'M3' ? fix('Use M2', (y) => { y.mount.screw = 'M2'; }) : null);
      else add('ok', `Bracket takes ${m.mount.screw} screws (${wall.toFixed(1)} mm beside the counterbore).`);
    }
    if (m.mount.type === 'clamp') add('info', `Tube clamp fits a ${m.mount.tubeD} mm tube with ${m.mount.fit} mm clearance; one ${m.mount.screw} pinch screw.`);
    const howTo = { strap: 'the straps snap over the cylinder from the front', clamp: 'the straps snap over the cylinder; the clamp pinches the tube', hook: 'the neck drops into the fork', cradle: 'the body sits in the saddles' }[m.mount.type];
    if (howTo) add('info', `The mount prints as a separate piece: ${howTo}.`);
    if (m.valve.pin && !vintage && m.valve.pinWire * s < m.print.minWall) add('info', `Pull-pin ring wire printed at the ${m.print.minWall} mm min wall (true scale is ${f2(m.valve.pinWire * s)} mm).`);
    // orientation candidates (main group). On its back: −X face down (the back flat). Upright: the handle and lever
    // are cantilevers, so their length is the overhang.
    const Rm = lay.R * s;
    const orients = vintage
      ? { back: { label: 'On its side', span: B.tR * 2 * s, fn: (p) => p } }
      : {
        back: { label: 'On its back', span: m.dis.type === 'horn' ? (m.dis.hornD / 2) * s * 0.6 : 2 * (m.dis.hoseD / 2) * s, fn: (p) => [-p[2], p[1], p[0] + Rm] },
        upright: { label: 'Upright', span: m.valve.handleL * s * 3, fn: (p) => p }, // the handle and lever are cantilevers: they count triple against a bridge
      };
    const groupPrint = { mount: vintage || m.mount.type === 'clamp' ? (p) => p : (p) => [-p[2], p[1], p[0]] }; // the clamp prints upright: ring and shelf on the bed
    const H = vintage ? m.cyl.h : m.cyl.h, D = m.cyl.d;
    const disLabel = { nozzle: 'Short nozzle', hose: `Hose (${m.dis.style})`, horn: 'Hose + horn', pump: 'Pump' }[m.dis.type];
    const tiles = [
      { k: 'Cylinder', v: `${fmtU(D, u, 2)} Ø`, u: Ul, s: vintage ? `${fmtU(B.Lb, u, 1)} ${Ul} body` : `${fmtU(lay.bodyH, u, 1)} ${Ul} straight body` },
      { k: 'Discharge', v: disLabel, cls: 'small', s: m.valve.gauge && !vintage && m.dis.type !== 'horn' ? 'with gauge' : 'no gauge' },
      { k: 'Mount', v: { strap: 'Strap bracket', hook: 'Wall hook', clamp: `Tube clamp ${m.mount.tubeD} mm`, cradle: 'Cradle', none: 'None' }[m.mount.type], cls: 'small', s: m.mount.type !== 'none' && m.mount.type !== 'clamp' ? `${m.mount.screw} screws` : null },
    ];
    const kind = vintage ? 'vintage-pump' : m.dis.type === 'horn' ? 'co2' : 'dry-chem';
    const info = (id) => `${id.replace(/-/g, ' ')} (${(parts.find((p) => p.id === id) || {}).paint || ''})`;
    let top = -Infinity, xmn = Infinity, xmx = -Infinity; for (const p of B.parts) for (const pl of p.solid.polys) for (const q of pl.v) { top = Math.max(top, q[2]); xmn = Math.min(xmn, q[0]); xmx = Math.max(xmx, q[0]); }
    const measured = vintage ? [(xmx - xmn) / s, m.cyl.d, m.cyl.d] : [m.cyl.d, m.cyl.d, top / s];
    return { natural: n0, measured, lay, parts, orients, groupPrint, thin, thick: [...new Set(thick)], checks, tiles, real: [D, D, H], realText: `${fmtU(D, u, 2)} Ø × ${fmtU(H, u, 1)}`, realSub: Ul + (vintage ? ' long' : ' high'), fileStem: `fire-extinguisher-${kind}-${fmtU(D, u, 2)}x${fmtU(H, u, 1)}${u}`, info };
  },
};

return { sizedData, MODULE, buildMount }; // v0.22.0: buildMount is reused by the propane cylinder (Bed_Gear_Accessories_Spec.md B7)
})();

