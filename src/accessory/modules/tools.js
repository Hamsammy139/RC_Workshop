// ---- modules/tools.js ----
self.__ACC['modules/tools.js'] = (function () {
'use strict';
// modules/tools.js — shovels and axes (simplify §5). Built at real size, then scaled.
// Frame ("lying on the bench"): the handle runs along +X from the grip end at x = 0, the blade or head width is
// along Y, Z is up. Size: X = overall length, Y = blade / head width (the head's extent across the handle for axes),
// Z = thickness as it lies. Keep proportions scales everything; with it off, X changes the handle only and Y / Z
// stretch the tool across and through.
const { Solid } = self.__ACC['csg.js'];
const { IN, UNITS, fmtU, f2, clone } = self.__ACC['kernel.js'];
const { lathe, loft, place, scaleSolid, sweepTube, filletPath, plateGrid, sweepOval, stretchSolid, partsBox } = self.__ACC['shapes.js'];
const i = (v) => +(v * IN).toFixed(3);
const WOOD = '#B88A55', STEEL = '#7E8A93';
const shovel = (o) => ({ tool: 'shovel', point: 'round', grip: 'plain', handleL: i(48), handleD: i(1.25), bladeW: i(8.75), bladeL: i(11), gauge: i(0.075), dish: i(1.25), lift: 20, frogL: i(6), frogW: i(2.5), stepW: i(0.75), gripW: i(5), gripL: i(5.5), gripD: i(1.0), ...o });
const axe = (o) => ({ tool: 'axe', handleL: i(36), headL: i(6.75), edge: i(4.75), headH: i(2.5), eyeT: i(1.25), edgeT: i(0.12), poll: i(1.5), handleW: i(1.375), handleT: i(0.875), curve: i(0.6), ...o });
// Sources (simplify §5.1, §5.3): 59 in round point with 48 in handle, 8¾ × 11 in blade, 14 ga; 3.5 lb felling axe on a
// 36 in handle with a ≈4¾ in edge; class ranges for head length / handle length. "(est.)" = not from a listing.
const PRESETS = {
  shovelRP: { label: 'Long-handle round point shovel', units: 'in', data: shovel({}) },
  shovelD: { label: 'D-handle round point shovel (est.)', units: 'in', data: shovel({ grip: 'D', handleL: i(28), bladeW: i(8.5) }) },
  shovelSq: { label: 'Square point shovel (est.)', units: 'in', data: shovel({ point: 'square', bladeW: i(9.5), bladeL: i(11.5), dish: i(0.75) }) },
  axeFell: { label: 'Felling axe, 3.5 lb, 36 in', units: 'in', data: axe({}) },
  axeShort: { label: 'Short axe, 3.5 lb, 26 in', units: 'in', data: axe({ handleL: i(26), curve: i(0.3) }) },
  hatchet: { label: 'Hatchet, 14 in (est.)', units: 'in', data: axe({ handleL: i(14), headL: i(5), edge: i(3.5), headH: i(2.0), eyeT: i(1.0), poll: i(1.1), handleW: i(1.15), handleT: i(0.75), curve: i(0.2) }) },
};

// ---------- shovel ----------
function buildShovel(d, s, mw, extra = 0, fz = 1) {
  const P = [], add = (id, paint, solid) => P.push({ id, paint, solid });
  const rH = d.handleD / 2, Lh = d.handleL + extra, zc = rH;
  add('handle', 'wood', place(lathe([[0, 0], [rH * 0.92, 0], [rH, rH * 0.6], [rH, Lh], [0, Lh]], 18), [1, 0, 0], [0, 0, zc]));
  if (d.grip === 'D') {
    const gr = Math.max(d.gripD / 2, mw / 2), w = d.gripW / 2, L = d.gripL;
    const path = filletPath([[rH, 0, zc], [-L * 0.25, -w, zc], [-L, -w, zc], [-L, w, zc], [-L * 0.25, w, zc]], L * 0.2, 6);
    add('d-grip', 'wood', sweepTube([...path, [rH, 0, zc]], gr, 12, { closed: true }));
  }
  // frog / socket: circle over the handle end → flat ellipse where the blade starts
  const n = 20, circ = [], ell = [];
  for (let k = 0; k < n; k++) { const a = (2 * Math.PI * k) / n; circ.push([rH * 1.15 * Math.cos(a), rH * 1.15 * Math.sin(a)]); ell.push([(d.frogW / 2) * Math.cos(a), rH * 0.55 * Math.sin(a)]); }
  add('frog', 'steel', place(loft(circ, ell, 0, d.frogL), [1, 0, 0], [Lh - d.frogL, 0, zc]));
  // blade: dished plate, lifted, starting at the handle end
  const t = Math.max(d.gauge, mw / fz), W = d.bladeW, Lb = d.bladeL, dish = d.dish, lift = (d.lift * Math.PI) / 180;
  const nu = 18, nv = 12;
  const hw = (v) => (d.point === 'round' ? (v <= 0.42 ? W / 2 : (W / 2) * Math.sqrt(Math.max(0.004, 1 - ((v - 0.42) / 0.58) ** 2))) : (W / 2) * (0.96 + 0.04 * v));
  const local = (i2, j, up) => { const v = i2 / nu, u = -1 + (2 * j) / nv; return [v * Lb, u * hw(v), dish * u * u + (up ? t : 0) - t / 2]; };
  const xf = (p) => [Lh + p[0] * Math.cos(lift) - p[2] * Math.sin(lift), p[1], zc + p[0] * Math.sin(lift) + p[2] * Math.cos(lift)];
  add('blade', 'steel', plateGrid(nu, nv, (a, b) => xf(local(a, b, true)), (a, b) => xf(local(a, b, false))));
  // foot steps: flat ledges along the top edge either side of the frog
  for (const sgn of [1, -1]) {
    const y0 = sgn * d.frogW * 0.55, y1 = sgn * (W / 2 - t * 0.2), x1 = d.stepW;
    const pts = [[0, y0], [x1, y0], [x1, y1], [0, y1]];
    const face = (z) => pts.map(([x, y]) => xf([x, y, z]));
    add('step', 'steel', solidFromBox(face(dish - t / 2), face(dish + t * 1.6)));
  }
  return { parts: P, t, rH, Lh };
}
// closed hexahedron from two 4-point faces (bottom, top), any winding
function solidFromBox(bot, top) {
  const f = [[bot[0], bot[3], bot[2], bot[1]], [top[0], top[1], top[2], top[3]]];
  for (let k = 0; k < 4; k++) { const k1 = (k + 1) % 4; f.push([bot[k], bot[k1], top[k1], top[k]]); }
  return fixOrient(f);
}
function fixOrient(f) {
  let v = 0; for (const q of f) for (let i2 = 1; i2 + 1 < q.length; i2++) { const a = q[0], b = q[i2], c = q[i2 + 1]; v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
  if (v < 0) for (const q of f) q.reverse();
  const tri = []; for (const q of f) tri.push([q[0], q[1], q[2]], [q[0], q[2], q[3]]);
  return Solid.fromFaces(tri);
}

// ---------- axe ----------
function buildAxe(d, s, mw, extra = 0, fz = 1) {
  const P = [], add = (id, paint, solid) => P.push({ id, paint, solid });
  const Lh = d.handleL + extra, flat = 0.3 / s / fz; // flat bottom so head and handle sit on the bed
  // handle: oval section on a gentle S, knob swell at the grip end, bottom flattened
  const path = [], N = 28; for (let k = 0; k <= N; k++) { const x = (Lh * k) / N; path.push([x, d.curve * Math.sin((2 * Math.PI * x) / Lh) * 0.6 * (1 - x / Lh), d.handleT / 2 - flat]); }
  const swell = (k) => 1 + 0.22 * Math.max(0, 1 - k / (N * 0.08));
  add('handle', 'wood', sweepOval(path, (k) => (d.handleW / 2) * swell(k), (k) => (Math.max(d.handleT, mw / fz) / 2) * swell(k), 16, 0));
  // head: tapered plate (flat bottom), poll behind the handle, bit toward +Y with a curved edge
  const H = d.headH, xc = Lh - 0.45 * H, yE = path[N][1], tE = Math.max(d.edgeT, mw / fz), nu = 20, nv = 10;
  const hq = (p) => { // half-height (along the handle) from poll (p = 0) to edge (p = 1)
    const pts = [[0, 0.5 * H], [0.3, 0.5 * H], [0.55, 0.38 * H], [0.8, 0.42 * d.edge], [1, d.edge / 2]];
    for (let k = 1; k < pts.length; k++) if (p <= pts[k][0]) { const [a0, v0] = pts[k - 1], [a1, v1] = pts[k]; return v0 + ((v1 - v0) * (p - a0)) / (a1 - a0); }
    return d.edge / 2;
  };
  const T = (p) => (p < 0.38 ? d.eyeT : d.eyeT + ((tE - d.eyeT) * (p - 0.38)) / 0.62);
  const pt = (a, b, up, bump = 0) => { const p = a / nu, u = -1 + (2 * b) / nv, y = yE - d.poll + p * d.headL + 0.07 * d.headL * p ** 6 * (1 - u * u); return [xc + u * hq(p), y, up ? Math.max(T(p), mw / fz) + bump : 0]; };
  add('head', 'steel', plateGrid(nu, nv, (a, b) => pt(a, b, true), (a, b) => pt(a, b, false)));
  // polished edge band: a thin shell over the last 10 % of the bit
  const e0 = Math.round(nu * 0.88), sub = (a) => e0 + ((nu - e0) * a) / 8;
  add('edge', 'edge', plateGrid(8, nv, (a, b) => { const q = pt(sub(a), b, true, 0.02 / s / fz); return q; }, (a, b) => { const q = pt(sub(a), b, false); return [q[0], q[1], q[2] + 0.01 / s]; }));
  return { parts: P, Lh };
}

const isAxe = (d) => d.tool === 'axe';
const MODULE = {
  key: 'tools', label: 'Tools', presets: PRESETS, defaultPreset: 'shovelRP',
  orientations: [['upright', 'Upright (grip end down)'], ['flat', 'Flat']],
  viewYaw: 55,
  axes: (d) => ({ x: 'X overall length', y: isAxe(d) ? 'Y head (edge to poll)' : 'Y blade width', z: 'Z thickness (as it lies)', links: [], handleOnly: true }),
  paints: () => ({ steel: { label: 'Blade / head', color: STEEL }, wood: { label: 'Handle', color: WOOD }, edge: { label: 'Polished edge', color: '#D8DDE0' } }),
  build(m, { s }) {
    const d0 = m.data, u = m.units, Ul = UNITS[u].label, mwReal = m.print.minWall / s;
    const make = (d, extra, fz) => (isAxe(d) ? buildAxe(d, s, mwReal, extra, fz) : buildShovel(d, s, mwReal, extra, fz));
    // natural size at the preset's proportions
    let B = make(d0, 0, 1), bb = partsBox(B.parts), n0 = bb.size.slice();
    const yOf = (parts) => partsBox(parts.filter((p) => p.paint !== 'wood')).size[1];
    n0[1] = isAxe(d0) ? bb.size[1] : yOf(B.parts);
    const size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
    let d = d0, fy = size.y / n0[1], fz = size.z / n0[2];
    if (m.lock) { // proportional: every length scales together
      const k = size.x / n0[0]; d = clone(d0); for (const key of Object.keys(d)) if (typeof d[key] === 'number' && key !== 'lift') d[key] *= k;
      fy /= k; fz /= k; B = make(d, 0, fz);
    } else B = make(d, size.x - n0[0], fz); // handle-only length change
    let parts = B.parts.map((p) => ({ ...p, solid: stretchSolid(p.solid, 1, fy, fz) }));
    // exact fit: residual stretch from the measured box (min-wall clamps can move the box a hair)
    const bb1 = partsBox(parts), got = [bb1.size[0], isAxe(d) ? bb1.size[1] : yOf(parts), bb1.size[2]];
    const r = [size.x / got[0], size.y / got[1], size.z / got[2]];
    parts = parts.map((p) => ({ ...p, solid: scaleSolid(stretchSolid(p.solid, r[0], r[1], r[2], [bb1.mn[0], 0, 0]), s), group: 'main', merge: 'shell' }));
    const bb2 = partsBox(parts);
    const measured = [bb2.size[0] / s, (isAxe(d) ? bb2.size[1] : yOf(parts)) / s, bb2.size[2] / s];
    // orientations: shovels stand on the grip end (blade leans 20°, dish in the bed plane); axes lie flat
    const orients = isAxe(d)
      ? { flat: { label: 'Flat', span: 0, fn: (p) => p } }
      : { upright: { label: 'Upright (grip end down)', span: d.stepW * s * fy, fn: (p) => [-p[2], p[1], p[0]] }, flat: { label: 'Flat', span: d.bladeL * s * 2, fn: (p) => p } };
    const thin = isAxe(d)
      ? [['Handle', Math.max(d.handleT, mwReal / fz) * s * fz], ['Bit edge', Math.max(d.edgeT, mwReal / fz) * s * fz]]
      : [['Handle', d.handleD * s * Math.min(fy, fz)], ['Blade', B.t * s * fz]];
    const checks = [];
    const tiny = isAxe(d) ? d.edgeT * s * fz : d.gauge * s * fz;
    if (tiny < m.print.minWall) checks.push({ lvl: 'info', msg: `${isAxe(d) ? 'Bit edge' : 'Blade'} printed at the ${m.print.minWall} mm min wall (true scale is ${f2(tiny)} mm).` });
    if (!isAxe(d)) checks.push({ lvl: 'info', msg: 'Stands on the grip end: a tall, thin print. Use a brim (or a mouse ear) so it stays put.' });
    const tiles = [
      { k: 'Tool', v: PRESETS[m.preset] ? PRESETS[m.preset].label.split(',')[0].replace(' (est.)', '') : (isAxe(d) ? 'Axe' : 'Shovel'), cls: 'small' },
      { k: 'Handle', v: fmtU(B.Lh * r[0], u, 1), u: Ul, s: isAxe(d) ? 'curved, oval' : d.grip === 'D' ? 'with D-grip' : 'straight' },
      { k: isAxe(d) ? 'Bit' : 'Blade', v: isAxe(d) ? `${fmtU(d.edge * fy * r[1], u, 2)}` : `${fmtU(d.bladeW * fy * r[1], u, 2)} × ${fmtU(d.bladeL, u, 1)}`, u: Ul, s: isAxe(d) ? 'cutting edge' : `${d.point} point` },
    ];
    return { parts, orients, thin, thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: `${isAxe(d) ? 'axe' : 'shovel'}-${fmtU(size.x, u, 0)}${u}`, info: (id) => id.replace(/-/g, ' ') };
  },
};

return { MODULE };
})();

