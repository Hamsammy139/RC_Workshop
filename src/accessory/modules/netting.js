// ---- modules/netting.js ----
self.__ACC['modules/netting.js'] = (function () {
'use strict';
// modules/netting.js — v0.72.0 (Window_Netting_Accessory_Spec.md): thin window netting to trim and glue inside a body, in printed mm
// (no scale). A flat base a few layers thick with the openings cut through it, an edge band, and, on square and diamond meshes, an
// optional over-under weave one layer high. Every strand lies on the bed or on the base, so nothing bridges.
// Frame: the sheet's middle at x = y = 0, length X, height Y, the underside at z = 0.
const { clone, f2 } = self.__ACC['kernel.js'];
const { sel, mlen, int, num, bool } = self.__ACC['fields.js'];
const { Solid } = self.__ACC['csg.js'];
const { prismXY, many, colorDefaults, paintsOf } = self.__ACC['modules/gearkit.js'];

const ZONES = [['net', 'Netting', 'dark']];
const net = (l, h, mesh, o = {}) => ({ l, h, mesh, strand: 0, open: 0, angle: 90, weave: false, ...o });
const PRESETS = {
  webbing: { label: 'Race webbing 150 × 100', units: 'mm', data: net(150, 100, 'square', { weave: true }) },
  fine: { label: 'Fine mesh 150 × 100', units: 'mm', data: net(150, 100, 'square', { strand: 0.8, open: 2 }) },
  cargo: { label: 'Cargo net 150 × 100', units: 'mm', data: net(150, 100, 'square', { strand: 1.6, open: 10, weave: true }) },
  chain: { label: 'Chain link 150 × 100', units: 'mm', data: net(150, 100, 'diamond') },
  expanded: { label: 'Expanded metal 150 × 100', units: 'mm', data: net(150, 100, 'diamond', { open: 3, angle: 140 }) },
  triangles: { label: 'Triangles 150 × 100', units: 'mm', data: net(150, 100, 'triangle') },
  honeycomb: { label: 'Honeycomb 150 × 100', units: 'mm', data: net(150, 100, 'hex') },
  round: { label: 'Round holes 150 × 100', units: 'mm', data: net(150, 100, 'round') },
};
// each mesh: its word in file names, its own strand and opening (0 = auto)
const MESH = { square: ['square', 2.5, 4], diamond: ['diamond', 0.8, 4.2], triangle: ['triangles', 0.8, 5], hex: ['honeycomb', 0.8, 4.5], round: ['round-holes', 1, 3.5] };
const SHAPE = { rect: '', para: '-parallelogram', tri: '-triangle' };
const DEF = (d) => ({ mesh: d.mesh, outline: 'rect', lean: 25, tip: 50, strand: d.strand, open: d.open, weave: d.weave, angle: d.angle, edge: 2.5, layers: 2, layerH: 0.2 });
const is = (k, ...v) => (c) => v.includes(c.m.mount[k]);
const MOUNT_ROWS = [
  sel('mount.mesh', 'Mesh', [['square', 'Square'], ['diamond', 'Diamond (chain link)'], ['triangle', 'Triangles'], ['hex', 'Honeycomb'], ['round', 'Round holes']], { tip: 'The shape of the openings. Race webbing, fine mesh and cargo net are square; chain link and expanded metal are diamond.' }),
  sel('mount.outline', 'Sheet shape', [['rect', 'Rectangle'], ['para', 'Parallelogram'], ['tri', 'Triangle']], { tip: 'The outline of the whole sheet. Print it a little large and trim it to your window.' }),
  mlen('mount.lean', 'Lean', -150, 150, 1, { show: is('outline', 'para'), tip: 'How far the top edge sits ahead of the bottom edge. A minus leans it the other way. The length includes it.' }),
  num('mount.tip', 'Peak position', '% of length', 0, 100, 5, { show: is('outline', 'tri'), tip: 'Where the top corner sits along the length. 0 or 100 makes a right triangle.' }),
  mlen('mount.strand', 'Strand width (0 = auto)', 0, 8, 0.1, { tip: '0 gives 2.5 mm on a square mesh, 1 mm between round holes and 0.8 mm on the others. Under 0.8 mm a strand is one line wide and tears easily.' }),
  mlen('mount.open', 'Opening (0 = auto)', 0, 30, 0.1, { tip: 'The clear gap between two strands, or the diameter of a round hole. 0 gives the mesh its own size.' }),
  bool('mount.weave', 'Raised weave', { show: is('mesh', 'square', 'diamond'), tip: 'One more layer on top that makes the strands look woven over and under.' }),
];
const MORE_ROWS = [
  num('mount.angle', 'Diamond angle', '°', 30, 150, 5, { show: is('mesh', 'diamond'), tip: '90 is chain link. Less makes tall diamonds, more makes wide ones, like expanded metal.' }),
  mlen('mount.edge', 'Edge band', 0, 15, 0.5, { tip: 'The solid band round the sheet, for glue. It is never narrower than a strand.' }),
  int('mount.layers', 'Layers', 1, 10, { tip: 'Layers in the flat sheet. The raised weave adds one.' }),
  mlen('mount.layerH', 'Layer height', 0.08, 0.4, 0.02, { tip: 'Slice at this height, so the sheet comes out with the layers shown here.' }),
];
const ROWS = Object.fromEntries([...MOUNT_ROWS, ...MORE_ROWS].map((r) => [r.k.slice(6), r]));
// the options, each inside its row's range (a design file can hold anything), auto values filled in
function options(d, mount) {
  const o = Object.assign(DEF(d), mount || {}), dflt = DEF(d);
  for (const [k, r] of Object.entries(ROWS)) if (r.type === 'num' || r.type === 'int') { const v = Number(o[k]); o[k] = Number.isFinite(v) ? Math.max(r.min, Math.min(r.max, r.type === 'int' ? Math.round(v) : v)) : dflt[k]; }
  if (!Object.hasOwn(MESH, o.mesh)) o.mesh = d.mesh; if (!Object.hasOwn(SHAPE, o.outline)) o.outline = 'rect';
  o.strand = o.strand > 0 ? Math.max(0.2, o.strand) : MESH[o.mesh][1]; o.open = o.open > 0 ? Math.max(0.5, o.open) : MESH[o.mesh][2];
  o.weave = !!o.weave && (o.mesh === 'square' || o.mesh === 'diamond'); o.T = o.layers * o.layerH;
  return o;
}
const natural = (d, mount) => { const o = options(d, mount); return [d.l, d.h, o.T + (o.weave ? o.layerH : 0)]; };

// ---------- flat shapes ----------
const area = (l) => { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const ccw = (l) => (area(l) < 0 ? l.slice().reverse() : l);
// half-planes of a convex counter-clockwise loop, moved in by d: [nx, ny, c], inside where n·p >= c
const planes = (l, d = 0) => l.map((p, i) => { const q = l[(i + 1) % l.length], k = Math.hypot(q[0] - p[0], q[1] - p[1]), n = [-(q[1] - p[1]) / k, (q[0] - p[0]) / k]; return [n[0], n[1], n[0] * p[0] + n[1] * p[1] + d]; });
function clip(l, H) { let o = l;
  for (const [a, b, c] of H) { const r = []; for (let i = 0; i < o.length; i++) { const p = o[i], q = o[(i + 1) % o.length], u = a * p[0] + b * p[1] - c, v = a * q[0] + b * q[1] - c;
    if (u >= 0) r.push(p); if ((u > 0 && v < 0) || (u < 0 && v > 0)) { const t = u / (u - v); r.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); } } o = r; if (!o.length) return null; }
  o = o.filter((p, i) => { const q = o[(i + 1) % o.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; }); return o.length >= 3 && area(o) > 1e-6 ? o : null; }
// the narrowest width of a convex loop
const narrow = (l) => Math.min(...planes(l).map(([a, b, c]) => Math.max(...l.map((p) => a * p[0] + b * p[1] - c))));
// A sheet from tiles that fill the outline: each tile { q, h } is a convex loop q with an optional convex opening h inside it. The top
// and bottom are joined tile by tile, so nothing needs a general triangulator; walls go round each opening and along the outline.
function sheet(tiles, H, T) {
  const F = [], up = (l) => l.map((p) => [p[0], p[1], T]), dn = (l) => l.map((p) => [p[0], p[1], 0]).reverse(), face = (l) => { if (area(l) > 1e-9) F.push(up(l), dn(l)); }, wall = (p, q) => F.push([[p[0], p[1], 0], [q[0], q[1], 0], [q[0], q[1], T], [p[0], p[1], T]]);
  const ang = (l) => l.map((p, i) => { const q = l[(i + 1) % l.length]; return Math.atan2(p[0] - q[0], q[1] - p[1]); }), TAU = 2 * Math.PI, on = (p, [a, b, c]) => Math.abs(a * p[0] + b * p[1] - c) < 1e-5;
  for (const { q, h } of tiles) {
    q.forEach((p, i) => { const r = q[(i + 1) % q.length]; if (H.some((e) => on(p, e) && on(r, e))) wall(p, r); });
    if (!h) { face(q); continue; }
    h.forEach((p, i) => wall(h[(i + 1) % h.length], p));
    // both loops' edges in the order of their directions: an edge of one joins to the corner of the other that faces it
    const A = ang(q), B = ang(h), a0 = A[0], rel = (a) => { const v = (((a - a0) % TAU) + TAU) % TAU; return v > TAU - 1e-9 ? 0 : v; }, E = [...A.map((a, i) => [rel(a), 0, i]), ...B.map((a, i) => [rel(a), 1, i])].sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
    let i = 0, j = E.find((e) => e[1])[2]; // the corners reached so far
    for (const [, k, n] of E) { if (k) { j = n; face([h[j], q[i], h[(j + 1) % h.length]]); j = (j + 1) % h.length; } else { i = n; face([q[i], q[(i + 1) % q.length], h[j]]); i = (i + 1) % q.length; } }
  }
  return Solid.fromFaces(F);
}
// ---------- the meshes ----------
const MAX_OPEN = 4000; // more openings than this take too long to build and slice
// The pattern of a mesh over a sheet X × Y (R: half its diagonal): tiles [loop, its opening] that fill the plane, and crossings for the weave.
// (fx, fy) moves the pattern by a share of its repeat.
function pattern(o, X, Y, fx, fy) {
  const w = o.strand, g = o.open, tiles = [], over = [], TAU = 2 * Math.PI, R = Math.hypot(X, Y) / 2;
  const off = (x, y, r) => Math.abs(x) > X / 2 + r || Math.abs(y) > Y / 2 + r; // a cell of radius r about (x, y) that misses the sheet: a long narrow sheet is mostly these

  if (o.mesh === 'triangle') { // three strands meet at every point; the opening is the triangle's height
    const h = g + 1.5 * w, s = (2 * h) / Math.sqrt(3), N = Math.ceil(R / h) + 2, K = Math.ceil(R / s) + 2;
    for (let j = -N; j <= N; j++) { const odd = j & 1 ? s / 2 : 0, y = (j + fy) * h;
      for (let i = -K; i <= K; i++) { const x = (i + fx) * s + odd; if (off(x + s * 0.75, y + h / 2, s)) continue;
        for (const t of [[[x, y], [x + s, y], [x + s / 2, y + h]], [[x + s, y], [x + 1.5 * s, y + h], [x + s / 2, y + h]]]) tiles.push([t, clip(t, planes(t, w / 2))]); } }
  } else if (o.mesh === 'hex' || o.mesh === 'round') { // staggered rows of six-sided cells
    const p = g + w, r = p / Math.sqrt(3), q = 1.5 * r, N = Math.ceil(R / q) + 2, K = Math.ceil(R / p) + 2;
    const ring = (n, k, x, y) => Array.from({ length: n }, (_, a) => [x + k * Math.cos((TAU * (a + 0.5)) / n), y + k * Math.sin((TAU * (a + 0.5)) / n)]);
    for (let j = -N; j <= N; j++) for (let i = -K; i <= K; i++) { const x = (i + fx + (j & 1 ? 0.5 : 0)) * p, y = (j + fy) * q; if (off(x, y, r)) continue;
      tiles.push([ring(6, r, x, y), o.mesh === 'hex' ? ring(6, g / Math.sqrt(3), x, y) : ring(20, g / 2, x, y)]); }
  } else { // two directions a and b, an angle t apart; the opening is the clear gap between parallel strands
    const t = ((o.mesh === 'square' ? 90 : o.angle) * Math.PI) / 180, t0 = o.mesh === 'square' ? 0 : Math.PI / 2 - t / 2, p = (g + w) / Math.sin(t), k = w / 2 / (g + w), N = Math.ceil(R / (g + w)) + 2;
    const a = [Math.cos(t0) * p, Math.sin(t0) * p], b = [Math.cos(t0 + t) * p, Math.sin(t0 + t) * p], at = (i, j) => [(i + fx) * a[0] + (j + fy) * b[0], (i + fx) * a[1] + (j + fy) * b[1]];
    const e = 1 - k - 0.4 / (g + w); // a raised strip stops 0.4 mm short of the next strand that lies over it
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
      if (off(...at(i + 0.5, j + 0.5), 2 * p)) continue;
      tiles.push([[at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], [at(i + k, j + k), at(i + 1 - k, j + k), at(i + 1 - k, j + 1 - k), at(i + k, j + 1 - k)]]);
      if (o.weave && e > k) over.push((i + j) & 1 ? [at(i - e, j - k), at(i + e, j - k), at(i + e, j + k), at(i - e, j + k)] : [at(i - k, j - e), at(i + k, j - e), at(i + k, j + e), at(i - k, j + e)]); }
  }
  return { tiles, over };
}
// about how much sheet one opening takes, for the count before anything is built
const cellArea = (o) => { const p = o.open + o.strand; return o.mesh === 'triangle' ? (o.open + 1.5 * o.strand) ** 2 / Math.sqrt(3) : o.mesh === 'square' ? p * p : o.mesh === 'diamond' ? (p * p) / Math.sin((o.angle * Math.PI) / 180) : (p * p * Math.sqrt(3)) / 2; };

function build(m) {
  const d = m.data, o = options(d, m.mount), n0 = natural(d, m.mount), { x: X, y: Y } = m.size || { x: d.l, y: d.h }, checks = [], w = o.strand, pr = m.print;
  const lean = Math.max(-0.9 * X, Math.min(0.9 * X, o.lean)), L = Math.abs(lean);
  const out = ccw((o.outline === 'tri' ? [[0, 0], [X, 0], [(X * o.tip) / 100, Y]] : o.outline === 'para' ? (lean >= 0 ? [[0, 0], [X - L, 0], [X, Y], [L, Y]] : [[L, 0], [X, 0], [X - L, Y], [0, Y]]) : [[0, 0], [X, 0], [X, Y], [0, Y]]).map(([x, y]) => [x - X / 2, y - Y / 2]));
  const outer = planes(out), inner = planes(out, Math.max(o.edge, w)), count = area(out) / cellArea(o), many0 = count > MAX_OPEN;
  // an opening the edge band cuts down to a slot is left solid: a test print showed those slots as the untidy part of the sheet
  const least = Math.max(0.8, 0.4 * o.open), cut = (l) => { const c = clip(l, inner); return c && narrow(c) >= Math.min(least, 0.9 * o.open) ? c : null; };
  // of four ways to lay the pattern on the sheet, the one that lets the most through
  let best = null;
  if (!many0) for (const [fx, fy] of [[0, 0], [0.5, 0.5], [0.5, 0], [0, 0.5]]) { const P = pattern(o, X, Y, fx, fy), holes = P.tiles.map(([, h]) => cut(h)), A = holes.reduce((s, h) => s + (h ? area(h) : 0), 0); if (!best || A > best.A * 1.001) best = { P, holes, A }; }
  const tiles = best ? best.P.tiles.map(([t], i) => ({ q: clip(t, outer), h: best.holes[i] })).filter((t) => t.q) : [{ q: out, h: null }], open = tiles.filter((t) => t.h).length;
  const raised = best ? best.P.over.map((l) => clip(ccw(l), inner)).filter((l) => l && narrow(l) >= Math.min(0.4, w / 2)) : [];
  const parts = [{ id: 'net', paint: 'net', solid: sheet(tiles, outer, o.T), group: 'main', merge: 'shell', body: 'body' }];
  if (raised.length) parts.push({ id: 'weave', paint: 'net', solid: many(raised.map((l) => prismXY(l, o.T - 0.02, o.T + o.layerH))), group: 'main', merge: 'shell', body: 'body' });
  const H = o.T + (raised.length ? o.layerH : 0), nl = o.layers + (raised.length ? 1 : 0), see = best ? best.A / area(out) : 0;

  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  const fit = Math.max(0.8, pr.nozzle, pr.minWall), wide = fix(`${+fit.toFixed(2)} mm`, (y) => { y.mount.strand = fit; });
  if (many0) checks.push({ lvl: 'bad', msg: `About ${Math.round(count)} openings: too many to build. Use bigger openings or a smaller sheet.` });
  else if (!open) checks.push({ lvl: 'bad', msg: 'No opening fits inside the edge band. Use a bigger sheet, smaller openings or a narrower band.' });
  if (w < pr.nozzle - 1e-9) checks.push({ lvl: 'bad', msg: `Strand ${f2(w)} mm: thinner than the ${pr.nozzle} mm nozzle, the slicer will drop it.`, fix: wide });
  else if (w < fit - 1e-9) checks.push({ lvl: 'warn', msg: `Strand ${f2(w)} mm: under two lines wide, so it tears easily.`, fix: wide });
  if (o.open < 1.5 - 1e-9) checks.push({ lvl: 'warn', msg: `Openings ${f2(o.open)} mm: this small, they may fill with strings.`, fix: fix('2 mm', (y) => { y.mount.open = 2; }) });
  if (H > 1 + 1e-9) checks.push({ lvl: 'info', msg: `${f2(H)} mm thick: stiffer than netting.` });
  if (!many0) checks.push({ lvl: 'info', msg: `Slice at ${f2(o.layerH)} mm layers to get the ${nl} layer${nl > 1 ? 's' : ''} shown here.` });
  const tiles9 = [{ k: 'Openings', v: String(open), s: `${f2(o.open)} mm ${o.mesh === 'round' ? 'across' : 'clear'}` }, { k: 'See-through', v: String(Math.round(see * 100)), u: '%', s: 'of the whole sheet' }, { k: 'Thickness', v: f2(H), u: 'mm', s: `${nl} layer${nl > 1 ? 's' : ''} of ${f2(o.layerH)}` }];
  const s9 = `${+X.toFixed(1)}x${+Y.toFixed(1)}`, measured = [X, Y, H];
  return { parts, orients: { flat: { label: 'Flat on the bed', span: 0, fn: (p) => p } }, thin: w >= fit - 1e-9 ? [['Strand', w]] : [], thick: [], checks, tiles: tiles9, natural: n0, measured, real: measured,
    title: `${ROWS.mesh.options.find(([k]) => k === o.mesh)[1]} netting ${+X.toFixed(1)} × ${+Y.toFixed(1)}`, fileStem: `window-net-${MESH[o.mesh][0]}-${s9}${SHAPE[o.outline]}`, details: [], dims: [], net: { open, see, area: area(out), T: o.T, out, inner }, info: (id) => id };
}

const MODULE = {
  key: 'netting', label: 'Window netting', presets: PRESETS, defaultPreset: 'webbing', optional: true, group: 'bed',
  modelSize: true, // built at the size typed (model mm), no scale: it has to fit a real window
  naturalFromOptions: true,
  ownHeight: true, // the thickness comes from the layers, so there is no Z box and no Keep proportions
  sizeNote: 'The outside of the whole sheet, in mm, whatever the scale. Its thickness comes from the layers below.',
  mountLegend: 'Netting', moreLegend: 'Netting: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults([]),
  orientations: [['flat', 'Flat on the bed']], viewYaw: 0,
  axes: () => ({ x: 'X length', y: 'Y height', z: 'Z thickness', links: [] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES),
  natural, build,
};

return { MODULE };
})();
