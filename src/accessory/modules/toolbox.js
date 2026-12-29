// ---- modules/toolbox.js ----
self.__ACC['modules/toolbox.js'] = (function () {
'use strict';
// modules/toolbox.js — v0.60.0: the Flatbed tab's toolboxes (crossbox, low side, underbody) as parts of their own, with the Flatbed
// deck's surfaces on top: diamond plate, wood planks or smooth.
// The presets are the boxes "+ Add" puts on a fresh flatbed, × 10 (the flatbed is modelled at 1/10), so at 1/10 they come out the same
// size. As on the flatbed, every detail is in printed mm, whatever the scale: a lid seam 3 mm below the top, door panels 0.5 mm deep,
// diamond plate at a 3 mm pitch. A box too small for a detail goes without it, and a note says so.
// Hollow: an open box and a lift-off lid on a plug lip, its lower edge at 45°. Every part prints as it stands, with no supports.
// Frame: length along X, depth along Y (the front at −Y), height Z, base at z = 0.
const { Solid } = self.__ACC['csg.js'];
const { clone, f2 } = self.__ACC['kernel.js'];
const { solidFromFaces } = self.__ACC['shapes.js'];
const { sel, mlen, bool } = self.__ACC['fields.js'];
const { loftZ, cup, prismYZ, ngon, many, colorDefaults, paintsOf } = self.__ACC['modules/gearkit.js'];
const r2 = (v) => Math.round(v * 100) / 100;

const ZONES = [['box', 'Box', 'silver'], ['wood', 'Wood planks', 'wood'], ['hw', 'Latches, handles and hinge', 'dark']];
const box = (stem, l, w, h, front, surface, hinge) => ({ stem, l, w, h, front, surface, hinge });
const PRESETS = {
  crossbox: { label: 'Crossbox (behind the cab)', units: 'mm', data: box('toolbox-crossbox', 1680, 400, 340, 'latches', 'diamond', true) },
  lowside: { label: 'Low-side box', units: 'mm', data: box('toolbox-low-side', 500, 220, 180, 'doors', 'diamond', false) },
  underbody: { label: 'Underbody box', units: 'mm', data: box('toolbox-underbody', 500, 510, 220, 'doors', 'smooth', false) },
};
const DEF = (d) => ({ surface: d.surface, front: d.front, hollow: false, hinge: d.hinge, diaPitch: 3, diaH: 0.4, plankW: 10, grooveW: 0.6, grooveD: 0.4, wall: 1.6, lidFit: 0.2 });
const is = (k, v) => (c) => c.m.mount[k] === v;
const hollowOn = (c) => !!c.m.mount.hollow;
const MOUNT_ROWS = [
  sel('mount.surface', 'Top surface', [['diamond', 'Diamond plate'], ['planks', 'Wood planks'], ['smooth', 'Smooth']], { tip: 'The same surfaces as the flatbed\'s deck. The planks are their own color in the 3MF.' }),
  sel('mount.front', 'Front', [['latches', 'Latches'], ['doors', 'Door panels'], ['plain', 'Plain']], { tip: 'One latch or door, or two on a box over 60 mm long.' }),
  bool('mount.hollow', 'Hollow with lift-off lid', { tip: 'The box prints open and the lid as its own part, with a plug lip that drops into the opening. Split STLs gives the box and the lid.' }),
];
const MORE_ROWS = [
  bool('mount.hinge', 'Hinge', { tip: 'A three-knuckle hinge along the back, under the lid.' }),
  mlen('mount.diaPitch', 'Diamond pitch', 1.5, 8, 0.1, { show: is('surface', 'diamond'), tip: 'The spacing of the raised diamonds, in printed mm.' }),
  mlen('mount.diaH', 'Diamond height', 0.2, 1, 0.05, { show: is('surface', 'diamond') }),
  mlen('mount.plankW', 'Plank width', 4, 20, 0.5, { show: is('surface', 'planks'), tip: 'About this wide: the planks share the depth of the box evenly.' }),
  mlen('mount.grooveW', 'Groove width', 0.3, 2, 0.1, { show: is('surface', 'planks') }),
  mlen('mount.grooveD', 'Groove depth', 0.2, 0.8, 0.1, { show: is('surface', 'planks') }),
  mlen('mount.wall', 'Wall (hollow)', 0.4, 3, 0.05, { show: hollowOn, tip: 'The wall and floor, in printed mm (not scaled).' }),
  mlen('mount.lidFit', 'Lid fit clearance (hollow)', 0, 1, 0.05, { show: hollowOn, tip: 'The gap round the lid\'s plug lip in the opening, in printed mm.' }),
];
const natural = (d) => [d.l, d.w, d.h];
const rect = (x, y) => [[-x / 2, -y / 2], [x / 2, -y / 2], [x / 2, y / 2], [-x / 2, y / 2]];

const MAX_DIAMONDS = 4000; // a huge box gets a wider pitch, so it still builds at once
// raised lozenges, one to a square cell, alternating direction: the flatbed's diamondPlate() pattern (texture.js), sunk 0.05 mm
function diamonds(X, Y, z, pitch, h) {
  const nx = Math.floor((X - 1.2) / pitch), ny = Math.floor((Y - 1.2) / pitch), a = (pitch * 0.55) / Math.SQRT2, b = (pitch * 0.16) / Math.SQRT2, out = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const x = (i + 0.5 - nx / 2) * pitch, y = (j + 0.5 - ny / 2) * pitch, [p, q] = (i + j) % 2 ? [b, a] : [a, b];
    const L = [[x - p, y - p], [x + q, y - q], [x + p, y + p], [x - q, y + q]], at = (zz) => L.map(([u, v]) => [u, v, zz]), B = at(z - 0.05), T = at(z + h);
    out.push(B.slice().reverse(), T);
    for (let k = 0; k < 4; k++) out.push([B[k], B[(k + 1) % 4], T[(k + 1) % 4], T[k]]);
  }
  return out.length ? solidFromFaces(out) : null; // apart from each other, so each stays its own closed shell
}
// boards along X, from z0 to z1, with grooves between them and staggered butt joints as on the flatbed's deck
function boards(X, Y, z0, z1, width, gw, gd) {
  const n = Math.max(1, Math.round(Y / width)), w = Y / n, cuts = [];
  if (w < 2 * gw) return { solid: Solid.box(-X / 2, X / 2, -Y / 2, Y / 2, z0, z1), n: 1 };
  for (let k = 1; k < n; k++) { const y = -Y / 2 + k * w; cuts.push(Solid.box(-X / 2 - 1, X / 2 + 1, y - gw / 2, y + gw / 2, z1 - gd, z1 + 1)); }
  if (X > 60) for (let k = 0; k < n; k++) { const x = X * (k % 2 ? -0.12 : 0.16), a = -Y / 2 + k * w; // joints from groove to groove; at the edges they run out
    cuts.push(Solid.box(x - gw / 2, x + gw / 2, k ? a : a - 1, k < n - 1 ? a + w : a + w + 1, z1 - gd, z1 + 1)); }
  const slab = Solid.box(-X / 2, X / 2, -Y / 2, Y / 2, z0, z1);
  return { solid: cuts.length ? slab.subtract(Solid.unionAll(cuts)) : slab, n };
}

function build(m, { s }) {
  const d = m.data, mt = Object.assign(DEF(d), m.mount || {}), n0 = natural(d), size = m.size || { x: n0[0], y: n0[1], z: n0[2] };
  const X = size.x * s, Y = size.y * s, Z = size.z * s, pr = m.print, mw = pr.minWall, checks = [], parts = [], left = [];
  const add = (id, paint, solid, o = {}) => solid && parts.push({ id, paint, solid, group: o.group || 'main', merge: 'shell', body: o.body || 'body' });
  const wall = pr.thicken ? Math.max(mt.wall, mw) : mt.wall, planks = mt.surface === 'planks';
  // the lid's edge chamfer: at least enough that the lid hangs no more than 1.15 mm flat past its plug lip as it prints
  const ch = Math.max(Math.min(0.8, wall / 2), wall + mt.lidFit - 1.15), ts = mt.grooveD + 0.6, lidT = Math.max(2, ch + ts); // the boards, the lid
  const hollow = !!mt.hollow && X > 2 * wall + 3 && Y > 2 * wall + 3 && Z - lidT > wall + 2.5;
  if (mt.hollow && !hollow) checks.push({ lvl: 'warn', msg: 'Too small to be hollow with this wall: built solid.' });
  const H = hollow ? Z - lidT : Z, yf = -Y / 2; // the top of the box itself; the front
  const seam = !hollow && Z > 8 && X > 4 && Y > 4, tb = planks ? Math.min(ts, Z / 2) : 0, topZ = Z - (planks ? tb - 0.01 : 0);
  // the box, less its lid seam and door panels
  let body = hollow ? cup([rect(X, Y), rect(X, Y)], [0, H], [rect(X - 2 * wall, Y - 2 * wall), rect(X - 2 * wall, Y - 2 * wall)], [wall, H]) : Solid.box(-X / 2, X / 2, yf, -yf, 0, topZ);
  const cuts = [], n = X > 60 ? 2 : 1, seg = X / n, mids = [...Array(n).keys()].map((k) => -X / 2 + (k + 0.5) * seg);
  if (seam) cuts.push(Solid.box(-X, X, -Y, Y, Z - 3.4, Z - 2.6).subtract(Solid.box(-X / 2 + 0.5, X / 2 - 0.5, yf + 0.5, -yf - 0.5, Z - 4, Z - 2)));
  if (mt.front === 'doors') {
    const z0 = 2.5, z1 = H - (seam ? 5 : 2.5), half = seg / 2 - 2.5, dep = hollow ? Math.min(0.5, Math.max(0, wall - mw)) : 0.5;
    if (z1 - z0 > 5 && half >= 2 && Y > 4) for (const x of mids) {
      if (dep > 0.01) cuts.push(Solid.box(x - half, x + half, yf - 1, yf + dep, z0, z1));
      const w = Math.min(3, half - 0.5), hz = z1 - 3, yi = yf + dep + 0.1, yo = yf - 0.9; // a pull bar, its underside at 45°
      add('handle', 'hw', prismYZ([[yi, hz - 0.8 - (yi - yo)], [yo, hz - 0.8], [yo, hz + 0.8], [yi, hz + 0.8]], x - w, x + w));
    } else left.push('door panels');
  } else if (mt.front === 'latches') {
    if (H > 8 && seg > 5 && Y > 4) for (const x of mids) add('latch', 'hw', prismYZ([[yf + 0.6, H - 7.5], [yf - 0.9, H - 6], [yf - 0.9, H - 2], [yf + 0.6, H - 2]], x - 2, x + 2));
    else left.push('latches');
  }
  if (cuts.length) body = Solid.subtractAll(body, cuts);
  add('box', 'box', body);
  if (mt.hinge) { // on the box, below the lid when it lifts off
    const kl = (0.8 * X - 2) / 3, z = hollow ? H - 1.3 : Z - 3;
    // an octagon 1 mm proud of the back; in a hollow box it stops inside the wall, clear of the lid's plug lip
    const inner = hollow ? Math.min(1.3, wall * 0.6) : 1.3, sec = ngon(1.2, 8, Y / 2 - 0.2, z).map(([y, q]) => [Math.max(y, Y / 2 - inner), q]);
    if (kl > 2 && z > 4 && Y > 4) add('hinge', 'hw', many([-1, 0, 1].map((k) => prismYZ(sec, (k - 0.5) * kl + k, (k + 0.5) * kl + k))));
    else left.push('hinge');
  }
  const L = hollow ? { group: 'lid', body: 'lid' } : {};
  if (hollow) {
    const px = X - 2 * (wall + mt.lidFit), py = Y - 2 * (wall + mt.lidFit), e = rect(X - 2 * ch, Y - 2 * ch);
    add('lid', 'box', loftZ([e, rect(X, Y), rect(X, Y)], [H, H + ch, topZ]), L);
    if (px > 0.5 && py > 0.5) add('plug', 'box', loftZ([rect(px, py), rect(px, py)], [H - 1.5, H + 0.01]), L);
  }
  let nb = 0, pitch = mt.diaPitch;
  if (planks) { const b = boards(X, Y, Z - tb, Z, mt.plankW, mt.grooveW, Math.min(mt.grooveD, Math.max(tb / 2, tb - 0.6))); nb = b.n; add('planks', 'wood', b.solid, L); }
  else if (mt.surface === 'diamond') {
    pitch = Math.max(pitch, Math.sqrt((X * Y) / MAX_DIAMONDS));
    const D = diamonds(X, Y, Z, pitch, mt.diaH); if (D) add('diamond', 'box', D, L); else left.push('diamond plate'); }

  const fix = (label, f) => ({ label, apply: (v) => { const y = clone(v); f(y); return y; } });
  if (hollow && wall < mw - 1e-9) checks.push({ lvl: 'bad', msg: `Hollow wall ${f2(wall)} mm: under the ${mw} mm min wall.`, fix: fix('Thicken', (y) => { y.print.thicken = true; }) });
  if (left.length) checks.push({ lvl: 'info', msg: `Left out, the box is too small for them: ${left.join(', ')}.` });
  if (pitch > mt.diaPitch + 1e-9) checks.push({ lvl: 'info', msg: `Diamonds spaced ${f2(pitch)} mm apart: a finer pitch would be too many on a box this size.` });
  if (hollow) checks.push({ lvl: 'info', msg: `Hollow: ${f2(wall)} mm wall, the lid lifts off on a plug lip at ${f2(mt.lidFit)} mm clearance.` });
  const top = { diamond: ['Diamond plate', `${f2(pitch)} mm pitch, ${f2(mt.diaH)} mm high`], planks: ['Wood planks', `${nb} board${nb > 1 ? 's' : ''}, ${f2(Y / Math.max(1, nb))} mm wide`], smooth: ['Smooth', 'plain top'] }[mt.surface];
  const tiles = [{ k: 'Top', v: top[0], s: top[1] }, { k: 'Front', v: { latches: 'Latches', doors: 'Door panels', plain: 'Plain' }[mt.front], s: mt.hinge ? 'hinge at the back' : 'no hinge' },
    ...(hollow ? [{ k: 'Wall', v: f2(wall), u: 'mm', s: `lid fit ${f2(mt.lidFit)} mm` }] : [])];
  const dims = hollow ? [{ id: 'lid', name: 'Lid thickness', a: [X / 2 + 1, yf, H], b: [X / 2 + 1, yf, Z], n: [1, 0, 0], value: Z - H }] : [];
  const measured = [size.x, size.y, size.z];
  // a hollow box and its lid lie side by side along X: turned when that is the shorter way, so a crossbox and its lid fit a common bed
  const turn = hollow && X > Y ? (p) => [-p[1], p[0], p[2]] : (p) => p;
  return { parts, orients: { upright: { label: 'Standing on its base', span: 0, fn: turn } }, groupPrint: { lid: turn }, thin: hollow ? [['Hollow wall', wall]] : [], thick: [], checks, tiles, natural: n0, measured, real: measured,
    fileStem: `${d.stem}${mt.surface === 'smooth' ? '' : '-' + mt.surface}${hollow ? '-hollow' : ''}`, details: [], dims, info: (id) => id };
}

const MODULE = {
  key: 'toolbox', label: 'Toolbox', presets: PRESETS, defaultPreset: 'crossbox', optional: true, group: 'bed',
  mountLegend: 'Toolbox', moreLegend: 'Toolbox: more', mountRows: MOUNT_ROWS, moreRows: MORE_ROWS, legacyMount: () => colorDefaults([]),
  orientations: [['upright', 'Standing on its base']], viewYaw: 30,
  axes: () => ({ x: 'X length', y: 'Y depth', z: 'Z height', links: [] }),
  mountDefault: (d) => DEF(d),
  paints: () => paintsOf(ZONES),
  natural, build,
};

return { MODULE };
})();
