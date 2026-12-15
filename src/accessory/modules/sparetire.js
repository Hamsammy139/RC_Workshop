// ---- modules/sparetire.js ----
self.__ACC['modules/sparetire.js'] = (function () {
'use strict';
// modules/sparetire.js — v0.22.0 of the combined designer (Bed_Gear_Accessories_Spec.md §7): a spare tire on its wheel.
// Course-gear sizing, like the gate dome (B3): built at the size typed, in model mm, whatever the scale, so it matches the truck's
// real tires; a fresh one opens at the truck's tire Ø (Shell.truck().tireD once Truck numbers is built, 120 until then).
// The tire is one turned profile with the tread as a displacement on it (B9: staggered blocks, one closed mesh, no booleans), its
// back flat at z = 0 so it prints on it. The wheel is its own closed body (B6): a barrel at the bead seat less the fit, a front
// flange, a dished face, the wheel style's details, the hub's lug nuts and cap, and an M3 self-tap hole in its back (the mount, B7).
// Two parts (default): the tire and the wheel print side by side (split STLs: …-tire, …-wheel); one part: the tire hole meets the
// barrel and the two print as one. Frame: the axle on Z, the back at z = 0, the front (wheel face) up.
const { Solid } = self.__ACC['csg.js'];
const { clone, f2 } = self.__ACC['kernel.js'];
const { lathe } = self.__ACC['shapes.js'];
const { sel, int, num, mlen, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { turn, prismXY, ngon, hexHead, many, colorDefaults, paintsOf } = G;
const TAU = Math.PI * 2;
const BEAD19 = 48.3; // a 1.9 in wheel's bead seat (48.26 mm)
const truckTireD = () => { try { return typeof Shell !== 'undefined' && Shell.truck ? +Shell.truck().tireD || 120 : 120; } catch (_) { return 120; } };

const ZONES = [['tire', 'Tire', 'black'], ['wheel', 'Wheel', 'silver'], ['hw', 'Bolt heads and nuts', 'dark']];
const PRESETS = {
  truck: { label: 'Truck tire (120 × 45)', units: 'mm', data: { d: 120, w: 45, bead: BEAD19 } },
  c1: { label: 'Class 1 1.9 × 4.19 in', units: 'mm', data: { d: 106.4, w: 38, bead: BEAD19 } },
  c475: { label: '1.9 × 4.75 in', units: 'mm', data: { d: 120.7, w: 45, bead: BEAD19 } },
};
const DEF = (d) => ({ bead: d.bead, style: 'beadlock', lugs: 20, rows: 2, depth: 2.5, nuts: 5, flatBack: true, twoPart: true, fit: 'press', screwHole: true, holeD: 2.75, holeDepth: 8 });
const MOUNT_ROWS = [
  { type: 'action', label: 'Use the truck', tip: "Sets the tire's Ø to the truck's tire Ø and keeps the width.", apply: (v) => { const D = truckTireD(); v.size = Object.assign({}, v.size, { x: D, y: D }); return v; }, msg: () => `Set the tire Ø to the truck's (${truckTireD()} mm).` },
  mlen('mount.bead', 'Wheel (bead seat) Ø', 20, 120, 0.1, { tip: 'The wheel\'s bead seat Ø in mm: 48.3 is a 1.9 in wheel, 55.9 a 2.2 in.' }),
  sel('mount.style', 'Wheel style', [['beadlock', 'Beadlock'], ['steel', 'Steel'], ['plain', 'Plain']], { tip: 'Beadlock: a ring of 12 bolt heads round the flange. Steel: six round recesses in the face. Plain: a bare dished face.' }),
  bool('mount.twoPart', 'Two parts: tire + wheel', { tip: 'The tire and the wheel are separate bodies, side by side on the plate, so you can print the tire in TPU and the wheel in PLA. Split STLs gives one file each.' }),
  sel('mount.fit', 'Fit', [['press', 'Press (TPU tire)'], ['glue', 'Glue']], { show: (c) => c.m.mount.twoPart, tip: 'Press: the tire\'s hole is 0.4 mm smaller than the wheel\'s barrel, for a TPU tire stretched on. Glue: 0.2 mm larger.' }),
  bool('mount.screwHole', 'Back screw hole (mount)', { tip: 'A self-tapping hole in the back of the wheel, for an M3 screw through the bed or a carrier.' }),
  mlen('mount.holeD', 'Screw hole Ø', 1, 5, 0.05, { show: (c) => c.m.mount.screwHole, tip: '2.75 is an M3 self-tapping pilot.' }),
  mlen('mount.holeDepth', 'Screw hole depth', 2, 40, 0.5, { show: (c) => c.m.mount.screwHole, tip: 'How deep the hole goes into the wheel from its back, in mm.' }),
];
const MORE_ROWS = [
  int('mount.lugs', 'Lugs around', 8, 40, { tip: 'Tread blocks round the tire in each row.' }),
  int('mount.rows', 'Lug rows', 1, 3, { tip: 'Rows of blocks across the tread, each offset by half a block from the next. The front row wraps over the shoulder.' }),
  mlen('mount.depth', 'Lug depth', 0.4, 8, 0.1, { tip: 'How far the blocks stand out of the tread, in mm.' }),
  sel('mount.nuts', 'Lug nuts', [[5, '5'], [6, '6'], [8, '8']], { tip: 'The hub\'s lug nuts.' }),
  bool('mount.flatBack', 'Flat back', { tip: 'The back sidewall is flat, so the tire prints lying on it with no supports. It faces the bed or the carrier anyway.' }),
];
const natural = (d) => [d.d, d.d, d.w];

function build(m) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const pr = m.print, mw = pr.minWall, checks = [], parts = [], details = [], floored = new Set();
  const fl = (t, label) => { const v = Math.max(t, mw); if (v > t + 1e-9) floored.add(label); details.push([label, v]); return v; };
  const D = size.x, Wd = size.z, Ro = D / 2, two = !!mt.twoPart;
  const fit = two ? (mt.fit === 'glue' ? 0.2 : -0.4) : -0.2; // tire hole Ø − barrel Ø (one part: they overlap and join)
  const bead = mt.bead, rB = (bead - (two ? (mt.fit === 'glue' ? 0.2 : -0.4) : 0)) / 2, ri = rB + fit / 2; // barrel = bead seat less the fit; tire hole = barrel + fit
  // the beadlock's ring and bolts stand on the flange's face; the face sits low enough that the bolt tops meet the tire's front
  const bl = mt.style === 'beadlock', rt = bl ? fl(0.4, 'Beadlock ring') : 0, bd = bl ? fl(1.6, 'Beadlock bolt') : 0, bh = bl ? Math.max(fl(0.8, 'Beadlock bolt'), rt + 0.4) : 0;
  const rf = rB + 1.5, rd0 = rB - 1.5, zF = Wd - (bl ? bh : 0.8), sec = Ro - ri;
  const dp = Math.min(Math.max(0.2, mt.depth), sec * 0.6), Rb0 = Ro - dp, Wf = Wd - dp;
  const rs = Math.max(0.5, Math.min(0.25 * Wd, (Rb0 - rf - 1) / 2, (Wf - 1) / 2)), c = mt.flatBack ? Math.min(rs * 0.5, Wf / 4) : rs;
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  // ---- the tire: the profile counter-clockwise in (r, z), each point tagged with its tread row (−1 = no lugs)
  const P = [], tag = [], push = (r, z, t = -1) => { P.push([r, z]); tag.push(t); };
  const nRows = Math.max(1, Math.round(mt.rows)), z0t = c, z1t = Wf - rs, rowOf = (z) => Math.min(nRows - 1, Math.floor(((z - z0t) / Math.max(1e-6, z1t - z0t)) * nRows));
  push(ri, 0); push(Rb0 - c, 0);
  if (mt.flatBack) push(Rb0, c, 0);
  else for (let q = 1; q <= 6; q++) { const a = -Math.PI / 2 + (Math.PI / 2) * (q / 6); push(Rb0 - c + c * Math.cos(a), c + c * Math.sin(a), q === 6 ? 0 : -1); }
  const nT = Math.max(4, Math.ceil((z1t - z0t) / 0.9));
  for (let q = 1; q <= nT; q++) { const z = z0t + ((z1t - z0t) * q) / nT; push(Rb0, z, rowOf(z - 1e-9)); }
  for (let q = 1; q <= 8; q++) { const a = (Math.PI / 2) * (q / 8); push(Rb0 - rs + rs * Math.cos(a), z1t + rs * Math.sin(a), nRows - 1); }
  const wrap = Math.max(0, Math.min(6, Rb0 - rs - rf - 2)), nw = Math.ceil(wrap); // the front row's lugs wrap 6 mm down the front sidewall
  for (let q = 1; q <= nw; q++) push(Rb0 - rs - (wrap * q) / nw, Wf, q < nw ? nRows - 1 : -1);
  const rn = rf + (two ? 0.2 : 0), zN = Wd - 3;
  push(rn, Wf); push(rn, zN); push(ri, zN);
  const lugs = Math.max(4, Math.round(mt.lugs)), K = Math.max(10, 10 * Math.floor(480 / (10 * lugs))), nAz = lugs * K;
  const on = (az, row) => { let ph = (az * lugs) / TAU + 0.5 * row + 1e-6; ph -= Math.floor(ph); return ph <= 0.6 + 1e-6; }; // 40 % void
  const tire = turn(P, nAz, (idx, az) => (tag[idx] >= 0 && on(az, tag[idx]) ? dp : 0), { closed: true });
  parts.push({ id: 'tire', paint: 'tire', solid: tire, group: 'main', merge: 'shell', body: two ? 'tire' : 'body' });
  // ---- the wheel: barrel, front flange, dished face; the screw hole in its back
  let hd = mt.screwHole ? mt.holeDepth : 0; const centre = zF - 3 - 1, deepest = Math.max(0, centre - 1);
  if (mt.screwHole && hd > deepest) { checks.push({ lvl: 'bad', msg: `Screw hole ${f2(hd)} mm deep: deeper than the wheel's ${f2(centre)} mm centre.`, fix: fix('Deepest that fits', (y) => { y.mount.holeDepth = Math.floor(deepest * 2) / 2; }) }); hd = deepest; }
  const rh = mt.holeD / 2, wp = [];
  if (mt.screwHole && hd > 0.2) wp.push([0, 1 + hd], [rh, 1 + hd], [rh, 1]); else wp.push([0, 1]);
  wp.push([rB, 1], [rB, zN], [rf, zN], [rf, zF], [rd0, zF], [rd0 - 3, zF - 3], [0, zF - 3]);
  let wheel = lathe(wp, 96);
  const zDish = zF - 3, wg = two ? { group: 'wheel', body: 'wheel' } : { group: 'main', body: 'body' };
  if (mt.style === 'steel') { const rr0 = 0.35 * bead; wheel = Solid.subtractAll(wheel, [0, 1, 2, 3, 4, 5].map((q) => { const a = (TAU * q) / 6 + Math.PI / 6; return prismXY(ngon(2.5, 24, rr0 * Math.cos(a), rr0 * Math.sin(a)), zDish - 1.5, zDish + 1); })); }
  parts.push({ id: 'wheel', paint: 'wheel', solid: wheel, merge: 'shell', ...wg });
  const hw = [];
  if (mt.style === 'beadlock') {
    parts.push({ id: 'beadlock-ring', paint: 'wheel', solid: lathe([[rd0 + 0.3, zF - 0.01], [rf - 0.2, zF - 0.01], [rf - 0.2, zF + rt], [rd0 + 0.3, zF + rt]], 96, { closed: true }), merge: 'shell', ...wg });
    const rc = (rd0 + 0.3 + rf - 0.2) / 2;
    for (let q = 0; q < 12; q++) { const a = (TAU * q) / 12; hw.push(prismXY(ngon(bd / 2, 12, rc * Math.cos(a), rc * Math.sin(a)), zF - 0.01, zF + bh)); }
  }
  const nn = +mt.nuts, rl = 0.225 * bead, nh = fl(1.5, 'Lug nut'), af = 2.5;
  for (let q = 0; q < nn; q++) { const a = (TAU * q) / nn; hw.push(hexHead(rl * Math.cos(a), rl * Math.sin(a), zDish - 0.01, af, nh)); }
  hw.push(prismXY(ngon(4, 32), zDish - 0.01, zDish + fl(1.5, 'Centre cap')));
  parts.push({ id: 'hub', paint: 'hw', solid: many(hw), merge: 'shell', ...wg });
  // ---- checks (spec §7.4)
  const tD = truckTireD();
  if (bead + 8 >= D) checks.push({ lvl: 'bad', msg: `Wheel Ø ${f2(bead)} + 8 ≥ the tire's ${f2(D)} mm: the sidewall is under 4 mm.`, fix: fix('Wheel 1.9 in', (y) => { y.mount.bead = BEAD19; }) });
  if (mt.depth > sec / 3) checks.push({ lvl: 'warn', msg: `Lugs ${f2(mt.depth)} mm deep: more than a third of the ${f2(sec)} mm section.`, fix: fix('Default depth', (y) => { y.mount.depth = 2.5; }) });
  if (Wd > D) checks.push({ lvl: 'warn', msg: `Width ${f2(Wd)} mm is more than the Ø (${f2(D)} mm).` });
  if (Math.abs(D - tD) > 0.05) checks.push({ lvl: 'info', msg: `Tire Ø ${+D.toFixed(2)} here; the truck is ${+tD.toFixed(2)}. Use the truck.`, fix: { label: 'Use the truck', apply: (v) => { const y = clone(v); y.size = Object.assign({}, y.size, { x: tD, y: tD }); return y; } } });
  if (!mt.flatBack) checks.push({ lvl: 'info', msg: 'With a rounded back the tire needs supports under its back shoulder (or print it on a raft).' });
  if (two) checks.push({ lvl: 'info', msg: `Two parts: the tire's hole is ${f2(Math.abs(fit))} mm ${fit < 0 ? 'smaller' : 'larger'} than the wheel's Ø${f2(2 * rB)} barrel (${mt.fit === 'glue' ? 'glue it on' : 'press a TPU tire on'}).` });
  if (floored.size) checks.push({ lvl: 'info', msg: `Details are at least ${mw} mm thick so they print (${[...floored].join(', ').toLowerCase()}).` });
  const orients = { back: { label: 'On its flat back', span: 0, fn: (p) => p } };
  const tiles = [
    { k: 'Tire', v: `${f2(D)} × ${f2(Wd)}`, u: 'mm', s: `section ${f2(sec)} mm · ${lugs} × ${nRows} lugs ${f2(dp)} deep` },
    { k: 'Wheel', v: f2(bead), u: 'mm', s: `${{ beadlock: 'beadlock', steel: 'steel', plain: 'plain' }[mt.style]} · ${two ? (mt.fit === 'glue' ? 'glue fit' : 'press fit') : 'one part'}` },
  ];
  const dims = [
    { id: 'wheel', name: 'Wheel Ø', a: [-bead / 2, 0, Wd + 1], b: [bead / 2, 0, Wd + 1], n: [0, -1, 0], value: bead },
    { id: 'section', name: 'Section height', a: [ri, 0, -1], b: [Ro, 0, -1], n: [0, 0, -1], value: sec },
  ];
  const stem = `spare-tire-${D.toFixed(2)}x${Wd.toFixed(2)}`;
  const bom = mt.screwHole ? [`Mount: one M3 self-tapping screw into the Ø${f2(mt.holeD)} hole in the wheel's back (${f2(Math.min(mt.holeDepth, deepest))} deep).`] : [];
  return { parts, orients, thin: [], thick: [], checks, tiles, natural: n0, measured: [D, D, Wd], real: [D, D, Wd], realText: `${f2(D)} Ø × ${f2(Wd)}`, realSub: 'mm, model size (no scale)', fileStem: stem, details, dims, bom, fit: { tireHoleD: 2 * ri, barrelD: 2 * rB, gap: 2 * ri - 2 * rB }, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'sparetire', label: 'Spare tire', presets: PRESETS, defaultPreset: 'truck', optional: true, group: 'bed',
  modelSize: true, // course-gear sizing: built at the size typed (model mm), the scale is not applied (spec B3)
  mountLegend: 'Spare tire', moreLegend: 'Spare tire: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['back', 'On its flat back']], viewYaw: 30,
  axes: () => ({ x: 'X Ø', y: 'Y Ø', z: 'Z width', links: [['x', 'y']] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build, truckTireD,
};

return { MODULE, truckTireD };
})();
