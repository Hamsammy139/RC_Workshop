// ---- modules/gate.js ----
self.__ACC['modules/gate.js'] = (function () {
'use strict';
// modules/gate.js — v0.11.0 of the combined designer: crawling-course gate domes (the reference course gate domes: a smooth,
// a geodesic and a swirl dome, each 2.5 in across and 1.25 in high, solid, flat base). Course gear, not a scale model of a
// real item: the dome is built at the size typed, in model millimetres, whatever the scale (MODULE.modelSize).
// The defaults rebuild the three reference domes:
//   smooth   — a half sphere, 240 around × 90 up (1° rows), a fan to a centre point underneath;
//   geodesic — the top half of a frequency-6 icosphere (5-fold axis up, so the equator is a row of 30 vertices), 390 faces;
//   swirl    — the half sphere with 12 raised ridges (half-sine, 42.5 % of the pitch, 1.6 mm high) that twist 2.5° clockwise
//              per degree up (225° over the dome), fade in over the first 2 mm and out from 63 % to 88 % of the way up.
//              Detail Fine is the original's 480 × 160 facets; Standard (the default, for a quick preview) is half that each way.
// Options: the ridges (count, height, width, twist, hand), the geodesic frequency, a flag-pole hole in the top, a hollow
// underneath (a 45° cone, so it prints with no supports, to fill with weight) and the colour.
// Frame: Ø along X and Y, height Z, base at z = 0. Built face by face (no booleans) except the geodesic's hole / hollow.
const { Solid } = self.__ACC['csg.js'];
const { clone, f2 } = self.__ACC['kernel.js'];
const { solidFromFaces, lathe } = self.__ACC['shapes.js'];
const { sel, int, num, mlen, bool } = self.__ACC['fields.js'];
const TAU = Math.PI * 2, D2R = Math.PI / 180;
const IN = 25.4;

const COLORS = { orange: ['Safety orange', '#F26B1D'], red: ['Red', '#D23A2E'], blue: ['Blue', '#2E6FD2'], yellow: ['Yellow', '#F2C21D'], green: ['Green', '#3FA34D'], white: ['White', '#E8E8E4'], black: ['Black', '#2A2A2A'] };
const BASE = { ridges: 12, ridgeH: 1.6, ridgeW: 42.5, twist: 225, hand: 'cw', freq: 6, detail: 'std', hole: false, holeD: 3.2, holeDepth: 15, hollow: false, wall: 3, color: 'orange' };
const dome = (style, label, extra = {}) => ({ label, units: 'mm', data: { style, d: 2.5 * IN, h: 1.25 * IN, mount: Object.assign({}, BASE, extra) } });
const PRESETS = {
  smooth: dome('smooth', 'Smooth dome (2.5 in Ø)'),
  geodesic: dome('geodesic', 'Geodesic dome (2.5 in Ø, frequency 6)'),
  swirl: dome('swirl', 'Swirl dome (2.5 in Ø, 12 ridges)'),
};
const isStyle = (s) => (c) => c.m.data.style === s;
const MOUNT_ROWS = [
  int('mount.ridges', 'Ridges', 3, 36, { show: isStyle('swirl'), tip: 'How many raised ridges spiral up the dome. The original swirl dome has 12.' }),
  mlen('mount.ridgeH', 'Ridge height', 0.2, 5, 0.1, { show: isStyle('swirl'), tip: 'How far each ridge stands proud of the dome, in mm. The original is 1.6.' }),
  num('mount.ridgeW', 'Ridge width', '%', 10, 90, 0.5, { show: isStyle('swirl'), tip: 'How much of the space from one ridge to the next each ridge takes. The original is 42.5 %.' }),
  num('mount.twist', 'Twist', '°', 0, 720, 5, { show: isStyle('swirl'), tip: 'How far the ridges turn around the dome from the base to where they fade out at the top. The original turns 225°.' }),
  sel('mount.hand', 'Twist direction', [['cw', 'Clockwise (seen from above)'], ['ccw', 'Counter-clockwise']], { show: isStyle('swirl'), tip: 'Which way the ridges turn as they climb. The original turns clockwise seen from above.' }),
  sel('mount.freq', 'Frequency', [[2, '2 (40 faces)'], [4, '4 (160 faces)'], [6, '6 (360 faces)'], [8, '8 (640 faces)'], [10, '10 (1000 faces)'], [12, '12 (1440 faces)']], { show: isStyle('geodesic'), tip: 'How finely the icosahedron is divided: more faces is rounder. Even frequencies only, so the base is a clean row of vertices. The original is 6.' }),
  sel('mount.detail', 'Detail', [['std', 'Standard'], ['fine', 'Fine (as the original swirl)']], { show: (c) => c.m.data.style !== 'geodesic', tip: 'Standard: 240 facets around. Fine: 480 around and twice the rows, as the original swirl dome (a bigger file, a slower preview).' }),
  bool('mount.hole', 'Flag-pole hole', { tip: 'A blind hole in the top for a gate flag, a skewer or a wire pole.' }),
  mlen('mount.holeD', 'Hole Ø', 1, 10, 0.1, { show: (c) => c.m.mount.hole, tip: 'Hole diameter in mm. 3.2 takes a 3 mm rod or a bamboo skewer; add 0.2 to 0.3 for a loose fit.' }),
  mlen('mount.holeDepth', 'Hole depth', 2, 60, 0.5, { show: (c) => c.m.mount.hole, tip: 'How deep the hole goes from the top, in mm.' }),
  bool('mount.hollow', 'Hollow underneath', { tip: 'A cone-shaped hollow in the base (45°, so it prints with no supports). Fill it with sand, BBs or a washer stack so the gate stays put, or leave it empty to save plastic.' }),
  mlen('mount.wall', 'Wall', 1, 15, 0.1, { show: (c) => c.m.mount.hollow, tip: 'Plastic left between the hollow and the outside, in mm (measured across, at the base).' }),
  sel('mount.color', 'Colour', Object.entries(COLORS).map(([k, v]) => [k, v[0]]), { tip: 'The colour in the preview and the 3MF. Gates usually come in pairs of one colour, or red and blue for the two sides.' }),
];

// ---------- the lat-long dome (smooth, swirl): faces built directly ----------
// a, c: radius across and height. disp(el, az, z): how far a point stands out along the sphere's radius.
function latLong(a, c, nAz, nEl, disp, o) {
  const faces = [], hole = o.hole, hollow = o.hollow;
  const eTop = hole ? Math.acos(Math.min(0.999, hole.r / a)) : Math.PI / 2;
  const rows = hole ? Math.max(2, Math.ceil(nEl * eTop / (Math.PI / 2))) : nEl;
  const P = (el, az) => { const ce = Math.cos(el), se = Math.sin(el), ca = Math.cos(az), sa = Math.sin(az), z = c * se, d = disp(el, az, z);
    return [a * ce * ca + d * ce * ca, a * ce * sa + d * ce * sa, z + d * se]; };
  const azOf = (k) => (TAU * k) / nAz;
  const R = []; // ring 0 at the base (el 0) … ring `rows` at eTop (a ring for the hole, the pole otherwise)
  for (let i = 0; i <= rows; i++) {
    const el = (eTop * i) / rows;
    if (!hole && i === rows) { R.push(null); break; }
    const ring = []; for (let k = 0; k < nAz; k++) ring.push(P(el, azOf(k))); R.push(ring);
  }
  const top = [0, 0, c];
  for (let i = 0; i < rows; i++) {
    const A = R[i], B = R[i + 1];
    for (let k = 0; k < nAz; k++) { const k1 = (k + 1) % nAz;
      if (B) faces.push([A[k], A[k1], B[k1]], [A[k], B[k1], B[k]]); else faces.push([A[k], A[k1], top]); }
  }
  if (hole) { // straight down from the last ring, a floor at the bottom
    const T = R[rows], Bt = T.map((p) => [p[0], p[1], p[2] - hole.depth]);
    const floorZ = Bt.reduce((s, p) => s + p[2], 0) / nAz, cen = [0, 0, floorZ];
    for (let k = 0; k < nAz; k++) { const k1 = (k + 1) % nAz; faces.push([T[k], T[k1], Bt[k1]], [T[k], Bt[k1], Bt[k]], [Bt[k], Bt[k1], cen]); }
  }
  const base = R[0];
  if (!hollow) { const cen = [0, 0, 0]; for (let k = 0; k < nAz; k++) { const k1 = (k + 1) % nAz; faces.push([base[k1], base[k], cen]); } }
  else { // an annulus to the cone's foot, the cone, then its flat top (truncated), its apex, or (round a pole hole) a post down to the base
    const ri = hollow.ri, zc = hollow.zc, rp = hollow.rp, rt = rp > 0 ? rp : Math.max(0, ri - zc);
    const ringAt = (r, z) => { const o = []; for (let k = 0; k < nAz; k++) { const az = azOf(k); o.push([r * Math.cos(az), r * Math.sin(az), z]); } return o; };
    const foot = ringAt(ri, 0), head = ringAt(rt, zc), post = rp > 0 ? ringAt(rp, 0) : null;
    const apex = [0, 0, zc], cen0 = [0, 0, 0];
    for (let k = 0; k < nAz; k++) { const k1 = (k + 1) % nAz;
      faces.push([base[k1], base[k], foot[k]], [base[k1], foot[k], foot[k1]]);
      if (rt > 1e-6) faces.push([foot[k1], foot[k], head[k]], [foot[k1], head[k], head[k1]]);
      if (post) faces.push([head[k1], head[k], post[k]], [head[k1], post[k], post[k1]], [post[k1], post[k], cen0]);
      else if (rt > 1e-6) faces.push([head[k1], head[k], apex]);
      else faces.push([foot[k1], foot[k], apex]); }
  }
  return faces;
}

// ---------- the geodesic dome: the top half of an icosphere ----------
function icoHalf(f) {
  const t = (1 + Math.sqrt(5)) / 2, nz = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(nz);
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  // turn vertex 0 to +z (a 5-fold axis up), then spin it so the dome sits the same way every time
  const a = V[0], ax = nz([a[1], -a[0], 0]), ang = Math.acos(a[2]);
  const rot = (v) => { const c = Math.cos(ang), s = Math.sin(ang), d = ax[0] * v[0] + ax[1] * v[1] + ax[2] * v[2], cr = [ax[1] * v[2] - ax[2] * v[1], ax[2] * v[0] - ax[0] * v[2], ax[0] * v[1] - ax[1] * v[0]];
    return [0, 1, 2].map((i) => v[i] * c + cr[i] * s + ax[i] * d * (1 - c)); };
  V = V.map(rot);
  { // spin about z so the upper pentagon sits at 36° + k·72° (as the reference dome)
    const az = Math.atan2(V[1][1], V[1][0]), step = TAU / 5, want = 36 * D2R, sp = want - az - step * Math.round((want - az) / step), c0 = Math.cos(sp), s0 = Math.sin(sp);
    V = V.map((v) => [c0 * v[0] - s0 * v[1], s0 * v[0] + c0 * v[1], v[2]]);
  }
  const tris = [];
  for (const [i, j, k] of F) {
    const A = V[i], B = V[j], C = V[k], Q = (p, q) => nz([0, 1, 2].map((m) => A[m] + ((B[m] - A[m]) * p) / f + ((C[m] - A[m]) * q) / f));
    for (let p = 0; p < f; p++) for (let q = 0; p + q < f; q++) { tris.push([Q(p, q), Q(p + 1, q), Q(p, q + 1)]); if (p + q < f - 1) tris.push([Q(p + 1, q), Q(p + 1, q + 1), Q(p, q + 1)]); }
  }
  const snap = (v) => (Math.abs(v[2]) < 1e-9 ? [v[0], v[1], 0] : v);
  return tris.map((tr) => tr.map(snap)).filter((tr) => tr.every((v) => v[2] >= -1e-9));
}
function geodesic(a, c, f) {
  const up = icoHalf(f), faces = up.map((tr) => tr.map((v) => [a * v[0], a * v[1], c * v[2]]));
  // the base: the equator's vertices in order, fanned to a centre point
  const seen = new Map(); for (const tr of faces) for (const v of tr) if (Math.abs(v[2]) < 1e-9) seen.set(Math.atan2(v[1], v[0]).toFixed(9), v);
  const rim = [...seen.entries()].sort((p, q) => +p[0] - +q[0]).map((e) => e[1]), cen = [0, 0, 0];
  for (let k = 0; k < rim.length; k++) faces.push([rim[(k + 1) % rim.length], rim[k], cen]);
  return { faces, rimN: rim.length };
}

// the swirl's ridges: phase along the pitch, a half-sine bump, faded in over the first 2 mm and out near the top
function swirlDisp(o, c) {
  const n = Math.max(1, Math.round(o.ridges)), pitch = TAU / n, w = Math.min(0.95, Math.max(0.05, o.ridgeW / 100)), h = o.ridgeH;
  const perEl = (o.twist / 90) * (o.hand === 'ccw' ? 1 : -1); // degrees of turn per degree up
  const fadeIn = Math.min(2, c * 0.1);
  return (el, az, z) => {
    const t = el / (Math.PI / 2), ft = Math.min(1, Math.max(0, (0.88 - t) / 0.25)), fb = fadeIn > 0 ? Math.min(1, Math.max(0, z / fadeIn)) : 1;
    if (ft <= 0 || fb <= 0) return 0;
    let ph = (az - perEl * el) / pitch; ph -= Math.floor(ph);
    return ph < w ? h * ft * fb * Math.sin((Math.PI * ph) / w) : 0;
  };
}

function natural(d) { return [d.d, d.d, d.h]; }

const MODULE = {
  key: 'gate', label: 'Gate dome', presets: PRESETS, defaultPreset: 'smooth',
  modelSize: true, // course gear: built at the size typed (model mm), the scale is not applied
  optional: true, // its block is kept in a recipe only while it is the item shown or it differs from the default, so older recipes keep their tags
  mountLegend: 'Dome',
  orientations: [['upright', 'Base down']],
  viewYaw: 30,
  axes: () => ({ x: 'X Ø', y: 'Y Ø', z: 'Z height', links: [['x', 'y']] }),
  mountRows: MOUNT_ROWS,
  mountDefault: (d) => clone(d.mount),
  paints: (m) => ({ dome: { label: 'Dome', color: (COLORS[m.mount && m.mount.color] || COLORS.orange)[1] } }),
  natural: (d) => natural(d),
  build(m) {
    const d = m.data, o = Object.assign({}, BASE, m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
    const a = size.x / 2, c = size.z, checks = [], thin = [], fine = o.detail === 'fine';
    // the hole and the hollow, held where they fit
    let hole = null, hollow = null;
    if (o.hole) {
      const r = Math.min(o.holeD / 2, a * 0.4), depth = Math.min(o.holeDepth, c - 1.2);
      if (r < o.holeD / 2 - 1e-9) checks.push({ lvl: 'warn', msg: `Flag-pole hole held to Ø${f2(2 * r)} mm: wider would cut away the top of the dome.` });
      if (depth < o.holeDepth - 1e-9) checks.push({ lvl: 'warn', msg: `Flag-pole hole held to ${f2(depth)} mm deep, to leave a 1.2 mm floor.` });
      hole = { r, depth };
    }
    if (o.hollow) {
      // a 45° cone up from the base; round a pole hole it becomes a ring, with a post (the hole + the wall) down the middle
      const ri = a - o.wall, rp = hole ? hole.r + o.wall : 0, topZ = c - o.wall;
      const zc = rp ? ri - rp : Math.min(ri, topZ), rt = rp || Math.max(0, ri - zc);
      if (ri < 2 || zc < 1) checks.push({ lvl: 'warn', msg: `No room for a hollow with a ${f2(o.wall)} mm wall${hole ? ' round the flag-pole hole' : ''}: printed solid.` });
      else {
        hollow = { ri, zc, rp };
        // thinnest wall: across, from the cone to the dome, at every height up the cone, and above its top
        let mn = Infinity; for (let i = 0; i <= 60; i++) { const z = (zc * i) / 60, rd = a * Math.sqrt(Math.max(0, 1 - (z / c) ** 2)), rcz = Math.max(rt, ri - z); mn = Math.min(mn, rd - rcz); }
        mn = Math.min(mn, c * Math.sqrt(Math.max(0, 1 - (rt / a) ** 2)) - zc);
        thin.push(['Hollow wall', mn]);
        const vol = ((Math.PI / 3) * zc * (ri * ri + ri * rt + rt * rt) - (rp ? Math.PI * rp * rp * zc : 0)) / 1000;
        checks.push({ lvl: 'info', msg: `Hollow: a 45° cone ${f2(2 * ri)} mm across and ${f2(zc)} mm high (${vol.toFixed(1)} cm³ to fill with weight)${rp ? `, round a Ø${f2(2 * rp)} post that holds the flag-pole hole` : rt > 0.01 ? `, its flat top ${f2(2 * rt)} mm across` : ''}.` });
      }
    }
    if (hole) thin.push(['Hole floor', Math.min(c * Math.sin(Math.acos(Math.min(0.999, hole.r / a))) - hole.depth, 99)]);
    let solid, label, tris;
    if (d.style === 'geodesic') {
      const f = Math.max(2, 2 * Math.round(Number(o.freq) / 2));
      const g = geodesic(a, c, f); solid = solidFromFaces(g.faces);
      const cut = [];
      if (hole) cut.push(Solid.cylinder('z', [0, 0, c - hole.depth / 2 + 1], hole.r, hole.depth + 2, 32));
      if (hollow) { const rp = hollow.rp, rt = rp || Math.max(0, hollow.ri - hollow.zc);
        cut.push(rp ? lathe([[rp, -1], [hollow.ri + 1, -1], [hollow.ri, 0], [rp, hollow.zc]], 48, { closed: true })
          : lathe(rt > 1e-6 ? [[0, -1], [hollow.ri + 1, -1], [hollow.ri, 0], [rt, hollow.zc], [0, hollow.zc]] : [[0, -1], [hollow.ri + 1, -1], [hollow.ri, 0], [0, hollow.zc]], 48)); }
      if (cut.length) solid = Solid.subtractAll(solid, cut);
      label = `Geodesic f${f}`; tris = g.faces.length;
      if (hole) checks.push({ lvl: 'info', msg: 'The flag-pole hole is cut through the geodesic faces at the top.' });
    } else {
      const swirl = d.style === 'swirl', nAz = fine ? 480 : 240, nEl = swirl ? (fine ? 160 : 80) : 90;
      const disp = swirl ? swirlDisp(o, c) : () => 0;
      const faces = latLong(a, c, nAz, nEl, disp, { hole, hollow });
      solid = solidFromFaces(faces); tris = faces.length;
      label = swirl ? `Swirl ${Math.round(o.ridges)}` : 'Smooth';
      if (swirl && o.ridgeH > a * 0.2) checks.push({ lvl: 'warn', msg: `Ridges ${f2(o.ridgeH)} mm high on a ${f2(2 * a)} mm dome: their undersides overhang a lot near the base.` });
    }
    if (c > a * 1.5) checks.push({ lvl: 'info', msg: `A tall dome (${f2(c)} mm high on ${f2(2 * a)} mm across): its lower sides lean in, so it still prints with no supports.` });
    const parts = [{ id: 'dome', paint: 'dome', solid, group: 'main', merge: 'shell' }];
    const span = hollow && !hollow.rp && hollow.ri - hollow.zc > 0.01 ? 2 * (hollow.ri - hollow.zc) : 0; // a flat top bridges; a ring round the post doesn't
    const orients = { upright: { label: 'Base down', span, fn: (p) => p } };
    const tiles = [
      { k: 'Dome', v: label, s: d.style === 'swirl' ? `${f2(o.ridgeH)} mm ridges, ${Math.round(o.twist)}° ${o.hand === 'ccw' ? 'counter-clockwise' : 'clockwise'}` : d.style === 'geodesic' ? `${tris} faces with the base` : 'half sphere' },
      { k: 'Base Ø', v: f2(2 * a), u: 'mm', s: `${f2(2 * a / IN)} in` },
      { k: 'Height', v: f2(c), u: 'mm', s: `${f2(c / IN)} in${hole ? ` · Ø${f2(2 * hole.r)} pole hole ${f2(hole.depth)} deep` : ''}` },
    ];
    const measured = [2 * a + (d.style === 'swirl' ? 2 * o.ridgeH : 0), 2 * a + (d.style === 'swirl' ? 2 * o.ridgeH : 0), c];
    const stem = `gate-dome-${d.style}-${f2(2 * a)}x${f2(c)}${hole ? `-pole${f2(2 * hole.r)}` : ''}${hollow ? '-hollow' : ''}`;
    return { parts, orients, thin, thick: [], checks, tiles, natural: n0, measured, real: [2 * a, 2 * a, c], realText: `${f2(2 * a)} Ø × ${f2(c)}`, realSub: 'mm, model size (no scale)', fileStem: stem, info: () => 'gate dome' };
  },
};

return { MODULE, COLORS, icoHalf };
})();
