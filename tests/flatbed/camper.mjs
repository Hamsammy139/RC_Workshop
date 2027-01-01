// v0.73.0 (Cabover_Camper_Spec.md): the cab-over camper: closed single parts that don't run into each other on every frame preset
// and at the ends of every setting, clear of the tires, a door that opens, screws you can reach. Run: node tests/flatbed/camper.mjs [part of a name]
import { buildModel } from '../../src/flatbed/assemble.js';
import { PRESETS, defaultRecipe, normalizeRecipe, applyStyle, applyChassis, styleCard } from '../../src/flatbed/kernel.js';
import { meshPieces } from '../../src/flatbed/csg.js';
import { setId } from '../../src/flatbed/export.js';
let pass = 0, fail = 0; const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
const put = (r, set) => { for (const [k, v] of Object.entries(set)) { const ks = k.split('.'), last = ks.pop(); ks.reduce((a, q) => a[q], r)[last] = v; } return normalizeRecipe(r); };
const card = (wb = '313', set = {}, style = 'camper') => { const r = defaultRecipe(); applyChassis(r, wb, { bed: true }); return put(applyStyle(r, style).recipe, set); };
// is a point inside a mesh? (crossings above it, over the triangles whose footprint holds it, from a 4 mm grid)
function inside(m) {
  const g = new Map(), p = m.pos, C = 4;
  for (let i = 0; i < m.idx.length; i += 3) { const t = [m.idx[i] * 3, m.idx[i + 1] * 3, m.idx[i + 2] * 3], lo = [0, 1].map((k) => Math.floor(Math.min(...t.map((a) => p[a + k])) / C)), hi = [0, 1].map((k) => Math.floor(Math.max(...t.map((a) => p[a + k])) / C));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) { const k = x * 10000 + y; if (!g.has(k)) g.set(k, []); g.get(k).push(t); } }
  return ([x, y, z]) => { let n = 0; for (const [a, b, c] of g.get(Math.floor(x / C) * 10000 + Math.floor(y / C)) || []) {
    const D = (p[b + 1] - p[c + 1]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 1] - p[c + 1]); if (Math.abs(D) < 1e-12) continue;
    const l = ((p[b + 1] - p[c + 1]) * (x - p[c]) + (p[c] - p[b]) * (y - p[c + 1])) / D, m2 = ((p[c + 1] - p[a + 1]) * (x - p[c]) + (p[a] - p[c]) * (y - p[c + 1])) / D;
    if (l >= 0 && m2 >= 0 && l + m2 <= 1 && l * p[a + 2] + m2 * p[b + 2] + (1 - l - m2) * p[c + 2] > z) n++; } return n % 2 === 1; };
}
function overlaps(m) { // points spread through the box two parts share
  const out = [], made = new Map(), of = (p) => { if (!made.has(p)) made.set(p, inside(p.plain)); return made.get(p); };
  m.parts.forEach((a, i) => { if (!/^camper_/.test(a.name)) return; m.parts.forEach((b, j) => { if (a === b || (/^camper_/.test(b.name) && j < i)) return;
    const A = a.props.bbox, B = b.props.bbox, lo = [0, 1, 2].map((k) => Math.max(A.mn[k], B.mn[k])), hi = [0, 1, 2].map((k) => Math.min(A.mx[k], B.mx[k])); if (lo.some((v, k) => v >= hi[k] - 0.02)) return;
    let n = 0; for (let k = 0; k < 6000; k++) { const P = lo.map((v, q) => v + ((k * [0.7548776662, 0.569840291, 0.3819660113][q] + 0.137) % 1) * (hi[q] - v)); if (of(a)(P) && of(b)(P)) n++; }
    if (n) out.push(`${a.name} and ${b.name} (${n})`); }); });
  return out;
}
const names = ['camper_body', 'camper_door', 'camper_roof', 'camper_bunk'];
const setups = [...Object.keys(PRESETS).map((k) => [`frame ${k}`, k, {}]),
  ['square tubs', '313', { 'clr.tubShape': 'box' }], ['flat deck', '313', { 'clr.mode': 'flat' }], ['notch', '313', { 'clr.mode': 'notch' }], ['fenders', '313', { 'clr.mode': 'fenders' }], ['shock openings', '313', { 'shk.on': true }],
  ['short overhang', '313', { 'deck.rearOH': 40 }], ['tubs touching the rear wall', '313', { 'deck.rearOH': 66 }], ['no overhang, square tubs', '313', { 'deck.rearOH': 0, 'clr.tubShape': 'box' }], ['long', '313', { 'deck.rearOH': 130 }], ['narrow', '313', { 'deck.w': 140 }], ['wide', '313', { 'deck.w': 240 }],
  ['small detail', '313', { 'deck.detailScale': 0.5 }], ['big detail', '313', { 'deck.detailScale': 2 }], ['high deck', '313', { 'deck.heightMode': 'clear', 'clr.mode': 'notch' }], ['front supports cleared', '313', { 'frm.clear.on': true }],
  ['smooth thin walls, open windows', '313', { 'camper.rib': 0, 'camper.wall': 0.8, 'camper.slats': 'open' }], ['thick walls, deep siding', '313', { 'camper.rib': 2, 'camper.wall': 3, 'camper.pitch': 4 }], ['coarse siding', '313', { 'camper.rib': 2, 'camper.pitch': 20 }],
  ['small bunk', '313', { 'camper.bunkL': 40, 'camper.bunkH': 35 }], ['big bunk', '313', { 'camper.bunkL': 220, 'camper.bunkH': 120, 'camper.roofGap': 30 }], ['low long bunk, whole floor', '313', { 'camper.bunkL': 200, 'camper.bunkH': 40, 'camper.floorOpen': false }], ['tall short bunk', '313', { 'camper.bunkL': 45, 'camper.bunkH': 110 }],
  ['no bunk', '313', { 'camper.over': false }], ['mid 50s cab', '313', { 'cab.preset': 'mid50s' }], ['late 80s cab', '313', { 'cab.preset': 'late80s' }], ['welds', '313', { 'weld.on': true }],
  ['frame saddles', '313', { 'mnt.style': 'saddle' }], ['frame saddles, longest frame', Object.keys(PRESETS).pop(), { 'mnt.style': 'saddle' }], ['posts', '313', { 'mnt.style': 'posts' }], ['magnets', '313', { 'mnt.style': 'magnets' }], ['small bump', '313', { 'veh.bump': 0 }], ['bump 4', '313', { 'veh.bump': 4 }],
  ['shock openings, 160 x 130', '313', { 'shk.on': true, 'deck.len': 160, 'deck.w': 130 }], ['shock openings, 160 x 157', '313', { 'shk.on': true, 'deck.len': 160, 'deck.w': 157 }], ['long front supports cleared', '313', { 'frm.clear.on': true, 'frm.clear.len': 300 }],
  ['no over-wheel box, square tubs', '313', { 'clr.tubShape': 'box', 'clr.overWheelL': 'none' }], ['pockets, rub rail, hooks', '313', { 'stakes.pockets': true, 'stakes.rubRail': true, 'stakes.tiedowns': 'hooks' }], ['gooseneck, underbody boxes', '313', { 'rear.gooseneck': 'ball', boxes: [{ type: 'underbody', x: null, len: 40, h: 18, w: 22, side: 'both', door: 'panel', diamond: true, hollow: false, attach: 'integral' }] }]];
const want = process.argv[2];
for (const [name, wb, set] of setups) {
  if (want && !name.includes(want)) continue;
  const m = buildModel(card(wb, set), { texture: false }), got = m.parts.filter((p) => /^camper_/.test(p.name)), bad = m.checks.filter((c) => c.level === 'bad');
  ok(names.every((n) => got.some((p) => p.name === n) || (n === 'camper_bunk' && set['camper.over'] === false) || (n === 'camper_door' && m.checks.some((c) => c.id === 'camperDoor'))), `${name}: all its parts are there (${got.map((p) => p.name)})`);
  ok(m.parts.every((p) => p.watertight), `${name}: every part is closed (${m.parts.filter((p) => !p.watertight).map((p) => p.name)})`);
  for (const p of got) ok(meshPieces(p.plain) === 1, `${name}: ${p.name} is one piece (${meshPieces(p.plain)})`);
  if (!/ x 1[35]/.test(name)) /* those two: the tab says the shocks don't fit */ ok(!bad.length, `${name}: nothing wrong (${bad.map((c) => c.msg)})`);
  const dk = inside(m.parts.find((p) => p.name === 'deck').plain), hd = m.holes.filter((h) => h.name === 'camper hold-down');
  ok(hd.length === 4 || m.checks.some((c) => c.id === 'camperHold'), `${name}: four deck screws, or a message (${hd.length})`);
  ok(hd.every((h) => [[2.4, 0.3], [-2.4, 0.3], [0.3, 2.4], [0.3, -2.4]].every(([a, b]) => dk([h.c[0] + a, h.c[1] + b, m.ctx.deck.topZ - 1.5]))), `${name}: every deck screw has deck around it`);
  const o = overlaps(m); ok(!o.length, `${name}: no part runs into another (${o})`);
}
if (!want) {
  const m = buildModel(card(), { texture: false }), part = (n) => m.parts.find((p) => p.name === n), body = part('camper_body'), inBody = inside(body.plain), holes = (n) => m.holes.filter((h) => h.name === n);
  // the door swings open to the rear about its screws, and lifts off
  const pin = m.holes.find((h) => h.part === 'camper_body' && h.name === 'door hinge screw'), D = part('camper_door').plain, pts = [];
  for (let i = 0; i < D.idx.length; i += 3) { const v = [0, 1, 2].map((k) => D.idx[i + k] * 3), c = [0, 1, 2].map((k) => (D.pos[v[0] + k] + D.pos[v[1] + k] + D.pos[v[2] + k]) / 3); pts.push(c, ...v.map((a) => [0, 1, 2].map((k) => D.pos[a + k] * 0.98 + c[k] * 0.02))); }
  const stuck = []; for (let a = 0; a <= 110; a += 10) { const c = Math.cos(-a * Math.PI / 180), s = Math.sin(-a * Math.PI / 180); if (pts.some(([x, y, z]) => { const dx = x - pin.c[0], dy = y - pin.c[1]; const q = [pin.c[0] + dx * c - dy * s, pin.c[1] + dx * s + dy * c, z]; return inBody(q) && inBody([q[0] + 0.007, q[1] + 0.011, z]); /* twice: one ray can graze an edge */ })) stuck.push(a); }
  ok(!stuck.length, `the door opens to 110 degrees (${stuck})`);
  // a driver reaches every screw: a 6 mm shaft above its head, with the roof (and bunk) off
  ok(holes('camper hold-down').length === 4 && holes('bunk screw').length === 4 && holes('roof screw').length === 6, 'four screws to the deck, four to the bunk, six in the roof');
  const ring = (f) => [0, 1, 2, 3, 4, 5, 6, 7].map((k) => f(3 * Math.cos(k * Math.PI / 4), 3 * Math.sin(k * Math.PI / 4)));
  for (const h of holes('camper hold-down')) ok(!ring((a, b) => [a, b]).some(([a, b]) => { for (let z = m.ctx.deck.topZ + 4.3; z < body.props.bbox.mx[2]; z += 2) if (inBody([h.c[0] + a, h.c[1] + b, z])) return true; return false; }), `a driver reaches the deck screw at ${h.c}`);
  for (const h of holes('bunk screw')) { ok(!ring((a, b) => [a, b]).some(([a, b]) => { for (let x = m.ctx.deck.xF - 3.5; x > m.ctx.deck.xF - 100; x -= 1) if (inBody([x, h.c[1] + a, h.c[2] + b])) return true; return false; }), `a driver reaches the bunk screw at ${h.c}`);
    ok(inBody([m.ctx.deck.xF - 2.9, h.c[1] + 2.4, h.c[2]]), `the wall is 3 mm thick at the bunk screw at ${h.c}`); }
  const inRoof = inside(part('camper_roof').plain); ok(!ring((a, b) => [a * 0.7, b * 0.7]).some(([a, b]) => [0.3, 0.8, 1.4].some((z) => inRoof([pin.c[0] + a, pin.c[1] + b, part('camper_roof').props.bbox.mn[2] + z]))), 'a driver reaches the door hinge screw past the roof');
  // what the tab says
  const lv = (set, id, wb) => { const c = buildModel(card(wb, set), { texture: false }).checks.find((q) => q.id === id); return c && c.level; }, fixed = (set, id) => { const r = card('313', set), c = buildModel(r, { texture: false }).checks.find((q) => q.id === id); return c && c.fix && !buildModel(put(r, c.fix.set), { texture: false }).checks.some((q) => q.level === 'bad'); };
  const box = (type) => ({ boxes: [{ type, x: null, len: 40, h: 18, w: null, side: 'both', door: 'panel', diamond: true, hollow: false, attach: 'integral' }] });
  for (const [id, set] of [['camperClash_boxes', box('crossbox')], ['camperClash_boxes', box('lowside')], ['camperClash_sides', { 'stakes.pockets': true, 'stakes.sides': 'stake' }], ['camperClash_lip', { 'frm.edge.lip': 'on' }]]) ok(lv(set, id) === 'bad' && fixed(set, id), `${id}: says so, and the button fixes it`);
  ok(lv({ 'frm.clear.on': true }, 'camperShort') === 'info', 'shorter screws where the front supports are cleared away');
  ok(lv({}, 'camperWeight') === 'info' && lv({}, 'camperRoof') === 'ok' && lv({ 'camper.roofGap': 2 }, 'camperRoof') === 'warn', 'weight and the gap over the cab roof');
  ok(fixed({ 'clr.mode': 'none' }, 'tireHit'), 'no wheel openings: the tires hit it, and the button fixes that');
  for (const k of ['rack', 'cage', 'ladder']) ok(lv({ [k + '.on']: true }, 'camperClash_' + k) === 'bad' && fixed({ [k + '.on']: true }, 'camperClash_' + k), `${k}: says it stands where the camper goes, and the button turns it off`);
  // older designs keep their tags; only a camper counts its settings
  const a = card('313', {}, 'dump'), b = JSON.parse(JSON.stringify(a)); delete b.camper; const c = card('313', { 'camper.bunkH': 90 }, 'dump');
  ok(setId(a) === setId(b) && setId(a) === setId(c) && setId(card()) !== setId(card('313', { 'camper.bunkH': 90 })), "the camper's settings count in the set ID on a camper only");
  ok(styleCard(card()) === 'camper' && setId(normalizeRecipe(JSON.parse(JSON.stringify(card())))) === setId(card()), 'its card, and a saved design opens the same');
}
console.log(`camper: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
