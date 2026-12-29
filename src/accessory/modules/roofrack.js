// ---- modules/roofrack.js ----
self.__ACC['modules/roofrack.js'] = (function () {
'use strict';
// modules/roofrack.js — v0.65.0 of the combined designer (Roof_Rack_Accessory_Spec.md): a roof rack, sized in printed mm to fit the
// body it goes on (no scale). Three styles on one frame: a flat platform, a basket (the platform with flat side panels screwed on)
// and crossbars. Frame: X along the truck (front +X), Y across, z = 0 at the lower pair of feet, the top face at zT.
//  · the rack prints upside down in one piece: frame, slats, ribs and feet all reach the top face, so nothing starts in mid-air
//  · the basket's sides are parts of their own, printed flat: a post printed standing up breaks along its layers in a rollover
//  · the sizes and thicknesses come from an estimate of the whole truck resting on one point of the rack (spec §6)
const { Solid } = self.__ACC['csg.js'];
const { clone, f2 } = self.__ACC['kernel.js'];
const { sel, mlen, int, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { prismXZ, prismYZ, colorDefaults, paintsOf } = G;

const FW = 5, RIB = 4, RIB_GAP = 42;          // the frame's width, the ribs' width and the most they stand apart
const FT = 12, FOOT_Y = 8;                    // the feet are 12 x 12; their screw sits 8 in from the frame's outer edge
const POST = 6, POST_GAP = 35, RAIL = 4;      // a side panel's posts and top rail
const SCREW_Z = 2.3, HEAD = 1.2, CORNER = 11; // the side screws: below the frame's top, the head's recess, the ends' outer screws in from the corner
const MIN = 60, E = 0.02, ROOF = 1;           // the smallest rack, the overlap between touching shells, a body's thickness (for the screw length)
const ZONES = [['rack', 'Rack', 'dark'], ['sides', 'Sides', 'grey'], ['washers', 'Washer plates', 'white']];
const item = (stem, style, x, y) => ({ stem, style, x, y });
const PRESETS = {
  p140: { label: 'Flat platform 140 × 125 (four-door)', units: 'mm', data: item('roof-platform', 'platform', 140, 125) },
  p110: { label: 'Flat platform 110 × 115 (short cab)', units: 'mm', data: item('roof-platform', 'platform', 110, 115) },
  p190: { label: 'Flat platform 190 × 125 (wagon)', units: 'mm', data: item('roof-platform', 'platform', 190, 125) },
  b140: { label: 'Basket 140 × 125 (four-door)', units: 'mm', data: item('roof-basket', 'basket', 140, 125) },
  b190: { label: 'Basket 190 × 125 (wagon)', units: 'mm', data: item('roof-basket', 'basket', 190, 125) },
  c110: { label: 'Crossbars 110 × 115 (short cab)', units: 'mm', data: item('roof-crossbars', 'bars', 110, 115) },
};
const STEM = { platform: 'roof-platform', basket: 'roof-basket', bars: 'roof-crossbars' };
const DEF = (d) => ({ style: d.style, footF: 8, footR: 8, sideH: 15, rear: 'closed', washers: true, frameH: 6, slatW: 0, slatGap: 0, slatT: 2.5, bars: 3, barW: 8, sideT: 4, footIn: 14, footRows: 0, footBore: 2.7, washerD: 14, washerT: 2 });
const is = (...styles) => (c) => styles.includes(c.m.mount.style);
const MOUNT_ROWS = [
  sel('mount.style', 'Style', [['platform', 'Flat platform'], ['basket', 'Basket'], ['bars', 'Crossbars']], { tip: 'Flat platform: slats across a low frame. Basket: the platform with raised sides, printed flat and screwed on. Crossbars: two rails and a few bars, the lightest.' }),
  mlen('mount.footF', 'Front foot height', 5, 25, 0.1, { tip: 'From the roof to the underside of the frame at the front feet. Set the front and rear apart for a roof that slopes; the feet are cut to the slope.' }),
  mlen('mount.footR', 'Rear foot height', 5, 25, 0.1, { tip: 'The same at the rear feet. If the middle of the roof is domed, leave at least 4 mm between it and the slats.' }),
  mlen('mount.sideH', 'Side height', 8, 30, 0.5, { show: is('basket'), tip: 'How far the sides stand above the slats. 15 mm is a 6 in basket at 1/10.' }),
  sel('mount.rear', 'Rear side', [['closed', 'Closed'], ['open', 'Open']], { show: is('basket'), tip: 'Open leaves the rear panel off, so a ladder or lumber can slide in from behind.' }),
  bool('mount.washers', 'Washer plates', { tip: 'Discs for the inside of the body, one under each foot screw, so the screws don\'t pull through the roof.' }),
];
const MORE_ROWS = [
  mlen('mount.frameH', 'Frame depth', 5, 12, 0.1, { tip: 'The height of the frame, ribs and crossbars. It carries the truck in a rollover.' }),
  mlen('mount.slatW', 'Slat width (0 = auto)', 0, 40, 0.5, { show: is('platform', 'basket'), tip: '0 gives 10 mm on a platform and 8 mm in a basket.' }),
  mlen('mount.slatGap', 'Slat gap (0 = auto)', 0, 40, 0.5, { show: is('platform', 'basket'), tip: '0 aims for 8 mm on a platform and 12 mm in a basket. The gaps are evened out to fit a whole number of slats.' }),
  mlen('mount.slatT', 'Slat thickness', 1.2, 6, 0.1, { show: is('platform', 'basket') }),
  int('mount.bars', 'Number of bars', 2, 8, { show: is('bars') }),
  mlen('mount.barW', 'Bar width', 4, 20, 0.5, { show: is('bars') }),
  mlen('mount.sideT', 'Side thickness', 3, 6, 0.1, { show: is('basket'), tip: 'The side panels\' thickness. The panels stand outside the frame, inside the length and width you typed.' }),
  mlen('mount.footIn', 'Feet in from the ends', 12, 60, 0.5, { tip: 'From each end of the frame to the middle of its feet. It moves the holes in the roof.' }),
  int('mount.footRows', 'Feet per side (0 = auto)', 0, 8, { tip: '0 gives two feet a side, or more when they would stand over 125 mm apart.' }),
  mlen('mount.footBore', 'Foot screw hole', 2, 3.5, 0.05, { tip: 'The M3 screws cut their own thread in it.' }),
  mlen('mount.washerD', 'Washer plate Ø', 8, 30, 0.5, { show: (c) => !!c.m.mount.washers }),
  mlen('mount.washerT', 'Washer plate thickness', 1, 4, 0.1, { show: (c) => !!c.m.mount.washers }),
];
const ROWS = Object.fromEntries([...MOUNT_ROWS, ...MORE_ROWS].map((r) => [r.k.slice(6), r]));
// the options, each inside its row's range (a design file can hold anything), auto values filled in
function options(d, mount) {
  const o = Object.assign(DEF(d), mount || {}), dflt = DEF(d);
  for (const [k, r] of Object.entries(ROWS)) if (r.type === 'num' || r.type === 'int') { const v = Number(o[k]); o[k] = Number.isFinite(v) ? Math.max(r.min, Math.min(r.max, r.type === 'int' ? Math.round(v) : v)) : dflt[k]; }
  if (!STEM[o.style]) o.style = d.style;
  const bk = o.style === 'basket'; o.slatW = o.slatW > 0 ? Math.max(2, o.slatW) : bk ? 8 : 10; o.slatGap = o.slatGap > 0 ? Math.max(1, o.slatGap) : bk ? 12 : 8; o.slatT = Math.min(o.slatT, o.frameH);
  return o;
}
const natural = (d, mount) => { const o = options(d, mount); return [d.x, d.y, Math.max(o.footF, o.footR) + o.frameH + (o.style === 'basket' ? o.sideH : 0)]; };
// n points spread evenly from a to b
const spread = (a, b, n) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
const pick = (max) => [6, 8, 10].filter((l) => l <= max + 1e-9).pop() || 6; // the longest stock screw that fits

function build(m) {
  const d = m.data, o = options(d, m.mount), n0 = natural(d, m.mount), size = m.size || { x: n0[0], y: n0[1] };
  const bk = o.style === 'basket', bars = o.style === 'bars', X = Math.max(MIN, size.x), Y = Math.max(MIN, size.y), tp = bk ? o.sideT : 0;
  const L = X - 2 * tp, W = Y - 2 * tp, H = o.frameH, zT = Math.max(o.footF, o.footR) + H, z0 = zT - H, iW = W - 2 * FW, iL = L - 2 * FW;
  const parts = [], checks = [], add = (id, solid, bx) => parts.push({ id, paint: 'rack', solid, group: 'main', merge: 'shell', body: 'rack', bx }), slab = (id, ...b) => add(id, Solid.box(...b), b);
  const mm = (a, b) => [Math.min(a, b), Math.max(a, b)], bore = (axis, c, r, len) => Solid.cylinder(axis, c, r, len, 24);

  // where the side panels' screws go into the frame (M2, one at each post)
  const nPost = (len) => Math.max(2, Math.ceil((len - POST) / POST_GAP) + 1), posts = (len) => spread(-len / 2 + POST / 2, len / 2 - POST / 2, nPost(len));
  const zs = zT - SCREW_Z, sx = posts(L), sy = posts(W).map((y, i, a) => (i === 0 ? -W / 2 + CORNER : i === a.length - 1 ? W / 2 - CORNER : y)); // at the corners the ends' screws would meet the sides'
  const sideBore = (x, s) => bore('y', [x, s * (W / 2 - FW / 2), zs], 0.85, FW + 2), endBore = (y, s) => bore('x', [s * (L / 2 - FW / 2), y, zs], 0.85, FW + 2);

  // the frame, and the slats on their ribs or the crossbars
  for (const s of [-1, 1]) { const [y0, y1] = mm(s * W / 2, s * (W / 2 - FW)), b = Solid.box(-L / 2, L / 2, y0, y1, z0, zT); add('frame', bk ? Solid.subtractAll(b, sx.map((x) => sideBore(x, s))) : b); }
  if (!bars) for (const s of [-1, 1]) { const [x0, x1] = mm(s * L / 2, s * (L / 2 - FW)), b = Solid.box(x0, x1, -iW / 2 - E, iW / 2 + E, z0, zT); add('frame', bk && (s > 0 || o.rear === 'closed') ? Solid.subtractAll(b, sy.map((y) => endBore(y, s))) : b); }
  const fi = Math.min(o.footIn, L / 2 - FT), xEnd = L / 2 - fi; let n, gap;
  if (bars) { n = Math.min(o.bars, Math.max(2, Math.floor((2 * xEnd) / (o.barW + 2)) + 1)); gap = (2 * xEnd) / (n - 1) - o.barW;
    for (const x of spread(-xEnd, xEnd, n)) slab('bar', x - o.barW / 2, x + o.barW / 2, -iW / 2 - E, iW / 2 + E, z0, zT); }
  else { const w = Math.min(o.slatW, iL - 2); n = Math.max(1, Math.min(200, Math.round((iL - o.slatGap) / (w + o.slatGap)))); while (n > 1 && iL - n * w < n + 1) n--; gap = (iL - n * w) / (n + 1);
    for (let i = 0; i < n; i++) { const x = -iL / 2 + gap + i * (w + gap); slab('slat', x, x + w, -iW / 2 - E, iW / 2 + E, zT - o.slatT, zT); }
    const nr = Math.max(1, Math.ceil(iW / RIB_GAP) - 1); for (let k = 1; k <= nr; k++) { const y = -W / 2 + (W * k) / (nr + 1); slab('rib', -iL / 2 - E, iL / 2 + E, y - RIB / 2, y + RIB / 2, z0, zT); } }

  // the feet: columns from the top face down to the roof, their undersides on one slope from the front height to the rear's
  const auto = Math.max(2, Math.ceil((2 * xEnd) / 125 - 1e-9) + 1), rows = Math.min(o.footRows >= 2 ? o.footRows : auto, Math.max(2, Math.floor((2 * xEnd) / FT) + 1)), fx = spread(-xEnd, xEnd, rows);
  const nMain = parts.length, zf = (x) => z0 - (o.footR + ((o.footF - o.footR) * (x + xEnd)) / (2 * xEnd)), holes = [], bores = []; let depth = Infinity, low = 0;
  for (const x of fx) for (const s of [-1, 1]) { const y = s * (W / 2 - FOOT_Y), [y0, y1] = mm(s * W / 2, s * (W / 2 - FT)), zb = zf(x), a = x - FT / 2, b = x + FT / 2, top = Math.min(zT - 2, zb + 10);
    bores.push({ x, y, r: o.footBore / 2, bot: zb - 5, top });
    const cuts = [bore('z', [x, y, (zb - 5 + top) / 2], o.footBore / 2, top - zb + 5)]; if (bk) for (const px of sx) if (Math.abs(px - x) < FT / 2 + 1) cuts.push(sideBore(px, s));
    add('foot', Solid.subtractAll(prismXZ([[a, zf(a)], [b, zf(b)], [b, zT], [a, zT]], y0, y1), cuts));
    holes.push([x, y]); depth = Math.min(depth, top - zb); low = Math.min(low, zf(a), zf(b)); }

  // a bar or a thick slat over a foot reaches into its screw hole: cut the hole through that shell too
  for (const p of parts.slice(0, nMain)) { const c = bores.filter((b) => p.id !== 'frame' && p.bx && b.x + b.r > p.bx[0] && b.x - b.r < p.bx[1] && b.y + b.r > p.bx[2] && b.y - b.r < p.bx[3] && b.top > p.bx[4]);
    if (c.length) p.solid = Solid.subtractAll(p.solid, c.map((b) => bore('z', [b.x, b.y, (b.bot + b.top) / 2], b.r, b.top - b.bot))); delete p.bx; }

  // the basket's sides: flat panels outside the frame, a strip over its edge, posts and a top rail; the heads sit in the outer face
  const groupPrint = {}, side = (id, axis, s, fn) => {
    const along = axis === 'x', len = along ? L : W, half = len / 2 + (along ? tp : -0.15), off = (along ? W : L) / 2, [a0, a1] = mm(s * off, s * (off + tp)), top = zT + o.sideH;
    const at = posts(len).map((u, i, a) => (i === 0 ? -half + POST / 2 : i === a.length - 1 ? half - POST / 2 : u)), ew = along ? POST : CORNER + 3, // an end panel's corner has nothing behind it, so its post is wide enough to stand on the outer screw
      wins = at.slice(0, -1).map((u, i) => [i ? u + POST / 2 : ew - half, i < at.length - 2 ? at[i + 1] - POST / 2 : half - ew]).map(([p, q]) => [[p, zT], [q, zT], [q, top - RAIL], [p, top - RAIL]]);
    const out = [[-half, z0], [half, z0], [half, top], [-half, top]], hole = (u, v, r, l) => (along ? bore('y', [u, v, zs], r, l) : bore('x', [v, u, zs], r, l));
    const body = along ? prismXZ(out, a0, a1, wins) : prismYZ(out, a0, a1, wins);
    parts.push({ id, paint: 'sides', group: id, merge: 'shell', body: id, solid: Solid.subtractAll(body, (along ? sx : sy).flatMap((u) => [hole(u, (a0 + a1) / 2, 1.1, tp + 2), hole(u, s > 0 ? a1 : a0, 2.2, 2 * HEAD)])) });
    groupPrint[id] = fn; };
  if (bk) { side('left', 'x', 1, (p) => [p[0], -p[2], p[1]]); side('right', 'x', -1, (p) => [p[0], p[2], -p[1]]); // each lies on its inner face
    side('front', 'y', 1, (p) => [p[1], p[2], p[0]]); if (o.rear === 'closed') side('rear', 'y', -1, (p) => [p[1], -p[2], -p[0]]); }
  const nSide = bk ? 2 * sx.length + (o.rear === 'closed' ? 2 : 1) * sy.length : 0;

  // the washer plates: loose parts, shown on the plate only
  if (o.washers) holes.forEach(([x, y], i) => parts.push({ id: 'washer', paint: 'washers', group: 'washer' + i, merge: 'shell', body: 'washers', loose: true,
    solid: Solid.subtractAll(bore('z', [x, y, -10], o.washerD / 2, o.washerT), [bore('z', [x, y, -10], 1.7, o.washerT + 2)]) }));

  // checks
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  if (size.x < MIN - 1e-9 || size.y < MIN - 1e-9) checks.push({ lvl: 'bad', msg: `Too small for four feet: it is built at least ${MIN} mm long and wide.`, fix: fix(`Set to ${MIN} mm`, (y) => { y.size.x = Math.max(MIN, y.size.x); y.size.y = Math.max(MIN, y.size.y); }) });
  if (!bars && o.slatT < 2 - 1e-9) checks.push({ lvl: 'warn', msg: `Slats ${f2(o.slatT)} mm thick: they may break in a rollover.`, fix: fix('2.5 mm', (y) => { y.mount.slatT = 2.5; }) });
  if (rows < auto) checks.push({ lvl: 'warn', msg: `Feet ${f2((2 * xEnd) / (rows - 1))} mm apart: the frame flexes between them.`, fix: fix('Auto feet', (y) => { y.mount.footRows = 0; }) });
  if (bk && o.sideH > 20 + 1e-9) checks.push({ lvl: 'warn', msg: `Sides ${f2(o.sideH)} mm tall may snap in a rollover.`, fix: fix('15 mm', (y) => { y.mount.sideH = 15; }) });
  checks.push({ lvl: 'info', msg: 'Measure your roof first, and try the rack on it before you drill.' });

  const m3 = pick((o.washers ? o.washerT : 0) + ROOF + depth - 0.3), m2 = pick(tp - HEAD + FW + 0.5), hx = 2 * xEnd, hy = W - 2 * FOOT_Y;
  const holeText = `${holes.length} holes${rows > 2 ? `, ${rows} a side` : ''}`;
  const tiles = [{ k: 'Roof holes', v: `${f2(hx)} × ${f2(hy)}`, u: 'mm', s: holeText },
    { k: bars ? 'Bars' : 'Slats', v: String(n), s: `${f2(gap)} mm gaps` }];
  const y9 = -W / 2 - 1, dims = [{ id: 'holeX', name: 'Roof holes, length', a: [-xEnd, y9, low], b: [xEnd, y9, low], n: [0, 1, 0], value: hx }, { id: 'holeY', name: 'Roof holes, width', a: [L / 2 + 1, -hy / 2, low], b: [L / 2 + 1, hy / 2, low], n: [1, 0, 0], value: hy }];
  const measured = [X, Y, zT - low + (bk ? o.sideH : 0)];
  const bom = [`${holes.length} × M3 × ${m3} screws from inside the body, one per foot${o.washers ? ', each through a washer plate' : ''}; drill the roof 3.2 mm, ${f2(hx)} × ${f2(hy)} mm apart`];
  if (bk) bom.push(`${nSide} × M2 × ${m2} screws for the sides, from the outside`);
  return { parts, orients: { face: { label: 'Upside down on its top face', span: 0, fn: (p) => [p[0], -p[1], -p[2]] } }, groupPrint, packRows: true,
    sizeGroups: ['main', 'left', 'right', 'front', 'rear'], weigh: { tile: 'On the roof', groups: ['main', 'left', 'right', 'front', 'rear'], rho: 1.27, over: 100 },
    drill: { d: 3.2, holes, outline: [L, W] }, thin: bars ? [['Frame', FW]] : [['Slat', o.slatT]], thick: [], checks, tiles, natural: n0, measured, real: measured,
    title: `${bk ? 'Basket' : bars ? 'Crossbars' : 'Flat platform'} ${+X.toFixed(1)} × ${+Y.toFixed(1)}`, fileStem: `${STEM[o.style]}-${+X.toFixed(1)}x${+Y.toFixed(1)}`, details: [], dims, bom, screws: { m3, m2, depth, nSide, sx, sy }, info: (id) => id };
}

const MODULE = {
  key: 'roofrack', label: 'Roof rack', presets: PRESETS, defaultPreset: 'p140', optional: true, group: 'bed',
  modelSize: true,       // built at the size typed (model mm), no scale: it has to fit a real body
  naturalFromOptions: true,
  ownHeight: true,       // the height comes from the options, so there is no Z box and no Keep proportions
  sizeNote: 'Length and width are the outside of the whole rack, in mm, whatever the scale. Its height comes from the options below.',
  mountLegend: 'Roof rack', moreLegend: 'Roof rack: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults([]),
  orientations: [['face', 'Upside down on its top face']], viewYaw: 30,
  axes: () => ({ x: 'X length', y: 'Y width', z: 'Z height', links: [] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES),
  natural, build,
};

return { MODULE };
})();
