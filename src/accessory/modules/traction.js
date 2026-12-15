// ---- modules/traction.js ----
self.__ACC['modules/traction.js'] = (function () {
'use strict';
// modules/traction.js — v0.22.0 of the combined designer (Bed_Gear_Accessories_Spec.md §8): recovery traction boards.
// A flat-bottomed plate with side rails, both sloping down to the ends (ramps), four handle slots, two pin holes on the centreline
// (the mount, B7: Ø 2.2 printed, an M2 screw or a 2 mm pin) and rows of square frustum teeth that follow the ramps. Built at the
// preset's real size, stretched by the typed size ÷ the preset's on each axis (factors exactly 1 at a preset size), then scaled;
// the pin holes stay round at their printed Ø. The teeth are their own closed shells standing on the plate (the slicer joins
// them, the flatbed's weld rule, as every overlapping part here). Stacked pair: a second board under the first, the top one raised
// 0.4 in so both edges show. Frame: length X, width Y, up Z, the flat underside at z = 0.
const { Solid } = self.__ACC['csg.js'];
const { IN, clone, f2 } = self.__ACC['kernel.js'];
const { stadium2 } = self.__ACC['shapes.js'];
const { sel, num, mlen, bool } = self.__ACC['fields.js'];
const G = self.__ACC['modules/gearkit.js'];
const { prismXZ, prismXY, frustum, many, colorDefaults, paintsOf } = G;
const i = (v) => +(v * IN).toFixed(3);
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['board', 'Board', 'orange'], ['teeth', 'Teeth', 'orange']];
const board = (stem, l, w, h) => ({ stem, l: i(l), w: i(w), h: i(h) });
const PRESETS = {
  full: { label: 'Full size', units: 'mm', data: board('traction-boards-45in', 45, 13, 3.5) },
  compact: { label: 'Compact', units: 'mm', data: board('traction-boards-35in', 35, 13, 3.5) },
  mini: { label: 'Mini (side-by-side size)', units: 'mm', data: board('traction-boards-25in', 25, 12.875, 2.625) },
};
const DEF = () => ({ pitch: 2.5, perRow: 5, slots: 4, pins: true, pinD: 2.2, pinAt: 15, pair: false, ramp: 6 });
const MOUNT_ROWS = [
  bool('mount.pins', 'Pin holes (mount)', { tip: 'Two holes through the board on its centreline, at 15 % and 85 % of the length, for an M2 screw or a 2 mm pin into the bed or a carrier.' }),
  mlen('mount.pinD', 'Pin hole Ø', 0.8, 5, 0.1, { show: (c) => c.m.mount.pins, tip: 'The pin holes\' Ø in printed mm (not scaled). 2.2 takes an M2 screw or a 2 mm pin.' }),
  num('mount.pinAt', 'Pin holes from the ends', '% of length', 3, 45, 0.5, { show: (c) => c.m.mount.pins, tip: 'Where the two pin holes sit, measured from each end as a share of the length. 15 % is the usual place.' }),
  bool('mount.pair', 'Stacked pair', { tip: 'Two boards as one piece, the top one raised 0.4 in so the lower one\'s edge shows, as a pair stacks in a carrier.' }),
];
const MORE_ROWS = [
  num('mount.pitch', 'Tooth pitch', 'in (full size)', 1, 6, 0.05, { tip: 'The distance between rows of teeth along the board, at full size (it scales with the board).' }),
  num('mount.perRow', 'Teeth per row', '', 1, 9, 1, { tip: 'How many teeth across a row, between the rails. Every other row is offset by half a space.' }),
  sel('mount.slots', 'Handle slots', [[4, '4 (two each end)'], [0, 'None']], { tip: 'The four carry slots, two at each end.' }),
  num('mount.ramp', 'Ramp length', 'in (full size)', 1, 15, 0.25, { tip: 'How far the plate and rails slope down at each end, at full size.' }),
];
const natural = (d) => [d.l, d.w, d.h];

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const k = { x: m.size ? size.x / r2(n0[0]) : 1, y: m.size ? size.y / r2(n0[1]) : 1, z: m.size ? size.z / r2(n0[2]) : 1 };
  const pr = m.print, mw = pr.minWall, checks = [], parts = [], details = [];
  const L = d.l, W = d.w, H = d.h, pt = i(1.0), rt = i(2.0), endT = i(0.8), rw = i(0.75), ramp = Math.min(mt.ramp * IN, L / 2 - i(0.5));
  const xr = L / 2 - ramp, surf = (x) => { const a = Math.abs(x); return a <= xr ? pt : pt + (endT - pt) * Math.min(1, (a - xr) / ramp); };
  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  // holes: the handle slots and the pin holes (round at their printed Ø after the stretch)
  const slots = +mt.slots === 4 ? [-1, 1].flatMap((sx) => [-1, 1].map((sy) => ({ x: sx * (L / 2 - i(4)), y: sy * i(3), l: i(5), w: i(1.2) }))) : [];
  const pinX = mt.pins ? [-1, 1].map((sx) => sx * (0.5 - mt.pinAt / 100) * L) : [];
  const prx = mt.pinD / 2 / (s * k.x), pry = mt.pinD / 2 / (s * k.y);
  const inSlot = (px) => slots.some((q) => Math.abs(px - q.x) < q.l / 2 + prx && Math.abs(0 - q.y) < q.w / 2 + pry);
  if (pinX.some(inSlot)) checks.push({ lvl: 'bad', msg: 'A pin hole runs into a handle slot.', fix: fix('Move the pin holes', (y) => { y.mount.pinAt = 12; }) });
  const cutters = [
    ...slots.map((q) => prismXY(stadium2(q.l, q.w, 8).map(([u, v]) => [q.x + u, q.y + v]), -1, H + 1)),
    ...pinX.map((x) => { const o = []; for (let q = 0; q < 24; q++) { const a = (2 * Math.PI * q) / 24; o.push([x + prx * Math.cos(a), pry * Math.sin(a)]); } return prismXY(o, -1, H + 1); }),
  ];
  // one board: the plate (side profile with the ramps, the holes cut through), the two rails, the teeth
  function oneBoard(z0, teethOn, tag) {
    const prof = [[-L / 2, 0], [L / 2, 0], [L / 2, endT], [xr, pt], [-xr, pt], [-L / 2, endT]].map(([x, z]) => [x, z + z0]);
    let plate = prismXZ(prof, -W / 2, W / 2); if (cutters.length) plate = Solid.subtractAll(plate, cutters.map((c) => c.translate(0, 0, z0)));
    parts.push({ id: `plate${tag}`, paint: 'board', solid: plate, group: 'main', merge: 'shell', body: 'body' });
    const rprof = [[-L / 2, 0], [L / 2, 0], [L / 2, endT], [xr, rt], [-xr, rt], [-L / 2, endT]].map(([x, z]) => [x, z + z0]);
    for (const sy of [-1, 1]) parts.push({ id: `rail${tag}`, paint: 'board', solid: prismXZ(rprof, sy > 0 ? W / 2 - rw : -W / 2, sy > 0 ? W / 2 : -W / 2 + rw), group: 'main', merge: 'shell', body: 'body' });
    if (!teethOn) return;
    const pitch = mt.pitch * IN, n = Math.max(1, Math.round(mt.perRow)), span = W - 2 * rw, sp = span / n, th = H - pt;
    const tb = i(0.9), tt = i(0.5); // the teeth are not floored (B4 lists the small fittings): the tooth-base check below flags teeth too small to print
    const clear = (x, y) => slots.every((q) => Math.abs(x - q.x) > q.l / 2 + tb / 2 + i(0.4) || Math.abs(y - q.y) > q.w / 2 + tb / 2 + i(0.4))
      && pinX.every((px) => Math.hypot((x - px) / (prx + tb / 2 + i(0.4)), y / (pry + tb / 2 + i(0.4))) > 1);
    const rows = Math.floor((L - tb - i(0.4)) / pitch), teeth = [];
    for (let r = 0; r <= rows; r++) {
      const x = -rows * pitch / 2 + r * pitch; if (Math.abs(x) > L / 2 - tb / 2 - i(0.2)) continue;
      for (let q = 0; q < n + 1; q++) { const y = -span / 2 + sp * (q + (r % 2 ? 0 : 0.5)); if (Math.abs(y) > span / 2 - tb / 2 - 1e-6 || !clear(x, y)) continue;
        const zb = z0 + surf(x) - i(0.06); teeth.push(frustum(x, y, zb, tb, tt, th + i(0.06))); }
    }
    parts.push({ id: `teeth${tag}`, paint: 'teeth', solid: many(teeth), group: 'main', merge: 'shell', body: 'body' });
    return { tb, tt, nTeeth: teeth.length };
  }
  if (mt.pair) oneBoard(0, false, '-lower');
  const T = oneBoard(mt.pair ? i(0.4) : 0, true, '');
  // checks (spec §8.3)
  const baseP = T.tb * Math.min(k.x, k.y) * s;
  if (baseP < 2 * pr.nozzle) checks.push({ lvl: 'warn', msg: `Tooth base ${f2(baseP)} mm: under twice the ${pr.nozzle} mm nozzle, the teeth come out as blobs.`, fix: fix('Fewer, bigger teeth', (y) => { y.mount.perRow = Math.max(1, Math.round(mt.perRow / 2)); y.mount.pitch = mt.pitch * 2; }) });
  if (ramp > L / 3) checks.push({ lvl: 'warn', msg: `Ramps ${f2(mt.ramp)} in long: more than a third of the board at each end.` });
  checks.push({ lvl: 'info', msg: `${T.nTeeth} teeth${mt.pair ? ' on the top board' : ''}; ${slots.length ? '4 handle slots' : 'no handle slots'}${pinX.length ? `, 2 pin holes Ø${f2(mt.pinD)} mm (M2 screw or 2 mm pin)` : ''}.` });
  const S = (sol) => sol.map((p) => [p[0] * k.x * s, p[1] * k.y * s, p[2] * k.z * s]);
  const P = (v, ax) => v * k[ax] * s;
  const out = parts.map((p) => ({ ...p, solid: S(p.solid) }));
  const orients = { flat: { label: 'Flat, teeth up', span: 0, fn: (p) => p } };
  const tiles = [
    { k: 'Teeth', v: String(T.nTeeth), s: `${f2(P(mt.pitch * IN, 'x'))} mm pitch · base ${f2(baseP)} mm` },
    { k: 'Slots', v: slots.length ? `${f2(P(i(5), 'x'))} × ${f2(P(i(1.2), 'y'))}` : 'none', u: slots.length ? 'mm' : '', s: pinX.length ? `pins Ø${f2(mt.pinD)} mm` : 'no pin holes' },
  ];
  const dims = [{ id: 'pitch', name: 'Tooth pitch', a: [0, P(-W / 2, 'y') - 2, P(H, 'z')], b: [P(mt.pitch * IN, 'x'), P(-W / 2, 'y') - 2, P(H, 'z')], n: [0, -1, 0], value: P(mt.pitch * IN, 'x') }];
  if (slots.length) dims.push({ id: 'slot', name: 'Handle slot', a: [P(slots[1].x - i(2.5), 'x'), P(slots[1].y, 'y'), P(pt, 'z') + 0.5], b: [P(slots[1].x + i(2.5), 'x'), P(slots[1].y, 'y'), P(pt, 'z') + 0.5], n: [0, 0, 1], value: P(i(5), 'x') });
  const measured = [L * k.x, W * k.y, (H + (mt.pair ? i(0.4) : 0)) * k.z];
  return { parts: out, orients, thin: [], thick: [], checks, tiles, natural: n0, measured, real: measured, fileStem: `${d.stem}${mt.pair ? '-pair' : ''}`, details, dims, teeth: T, info: (id) => id.replace(/-/g, ' ') };
}

const MODULE = {
  key: 'traction', label: 'Traction boards', presets: PRESETS, defaultPreset: 'full', optional: true, group: 'bed',
  mountLegend: 'Traction boards', moreLegend: 'Traction boards: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults(ZONES), // v0.24.0: colours are fixed; the old keys only count in the tag
  orientations: [['flat', 'Flat, teeth up']], viewYaw: 25,
  axes: () => ({ x: 'X length', y: 'Y width', z: 'Z height', links: [] }),
  mountDefault: () => DEF(),
  paints: () => paintsOf(ZONES), // v0.24.0: each zone's default colour, fixed
  natural, build,
};

return { MODULE };
})();
