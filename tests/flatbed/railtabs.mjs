// v0.56.0: between-rail tabs are the fresh mount on every style and frame, the frame rails run on through the step bumper, and
// designs saved before keep their mount, their bumper and their set ID. Run: node tests/flatbed/railtabs.mjs
import { buildModel } from '../../src/flatbed/assemble.js';
import { setId } from '../../src/flatbed/export.js';
import * as K from '../../src/flatbed/kernel.js';
import { railStopX } from '../../src/flatbed/shapes.js';
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
const clone = (r) => JSON.parse(JSON.stringify(r)), build = (r) => buildModel(r, { clearance: true });
const fresh = (ch = '313', style = 'flatbed') => { const r = K.defaultRecipe(); K.applyChassis(r, ch, {}); return K.applyStyle(r, style).recipe; };

// does a mesh have anything inside a box? (each triangle clipped to it)
function clip(P, ax, v, sg) { const o = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], da = sg * (a[ax] - v), db = sg * (b[ax] - v); if (da <= 0) o.push(a); if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); o.push(a.map((q, k) => q + t * (b[k] - q))); } } return o; }
function inBox(m, box) {
  for (let i = 0; i < m.idx.length; i += 3) { let P = [0, 1, 2].map((k) => [0, 1, 2].map((a) => m.pos[3 * m.idx[i + k] + a]));
    for (let a = 0; a < 3 && P.length > 2; a++) { P = clip(P, a, box[2 * a], -1); if (P.length > 2) P = clip(P, a, box[2 * a + 1], 1); }
    if (P.length > 2) return true; }
  return false;
}
// v0.58.0: both rails, run on 40 mm past the deck's rear, or to where a rear skirt stops them (the rear wall is closed there, with a note)
const freeTo = (m) => railStopX(m.ctx) ?? m.ctx.deck.xR - 40;
const inRails = (m, from = m.ctx.deck.xR - 40) => { const R = m.ctx.rail, d = m.ctx.deck, e = 0.05; return m.parts.filter((p) => [1, -1].some((s) => { const y = [s * (R.inside / 2 + e), s * (R.outside / 2 - e)].sort((a, b) => a - b); return inBox(p.mesh, [from, d.xF + 5, ...y, R.bot, R.top - e]); })).map((p) => p.name); };
const bodies = (M) => { const key = new Map(), p = [], id = (i) => { const k = [0, 1, 2].map((a) => Math.round(M.pos[3 * i + a] * 1e3)).join(); if (!key.has(k)) { key.set(k, p.length); p.push(p.length); } return key.get(k); }, f = (i) => { while (p[i] !== i) i = p[i] = p[p[i]]; return i; };
  for (let i = 0; i < M.idx.length; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => id(M.idx[i + k])); p[f(a)] = f(b); p[f(b)] = f(c); } return new Set(p.map((_, i) => f(i))).size; };

// 1. every style on every frame: tabs, low on the rails, whole parts, no new warnings, and nothing in the way of the rails.
// A skirted body's rear skirt closes off the space behind the deck (as on saddles), so there the rails are clear up to it
for (const ch of Object.keys(K.PRESETS.chassis)) for (const st of K.STYLE_CARDS) {
  const r = fresh(ch, st), m = build(r), n = `${ch} ${st}`, d = m.ctx.deck, deck = m.parts.find((p) => p.name === 'deck');
  ok(r.mnt.style === 'inboard' && m.ctx.tab.holes.length === 2 && !m.parts.some((p) => /saddle/.test(p.name)), `${n}: on between-rail tabs`);
  ok(Math.abs(d.topZ - m.ctx.rail.top - d.plateT) < 1e-9, `${n}: the plate lies on the rails`);
  ok(m.parts.every((p) => p.watertight), `${n}: every part closed`);
  const bad = m.checks.filter((k) => (k.level === 'warn' || k.level === 'bad') && k.id !== 'skirtLights').map((k) => k.id); // skirtLights: a rear skirt this shallow has no room for them
  ok(!bad.length, `${n}: no warnings (${bad.join()})`);
  const hit = inRails(m, freeTo(m)); ok(!hit.length, `${n}: the rails run clear (${hit.join()})`);
  ok((railStopX(m.ctx) != null) === m.parts.some((p) => p.name === 'skirt_rear') && (railStopX(m.ctx) != null) === m.checks.some((k) => k.id === 'railEnd'), `${n}: only a rear skirt stops them, and a note says where`);
  const off = clone(r); off.tab.through = false; ok(bodies(deck.mesh) === bodies(build(off).parts.find((p) => p.name === 'deck').mesh), `${n}: the slots leave no loose piece`);
}
// 2. the tab pattern the simple bed's separate tabs share: M3, 45 mm apart, 6.4 mm below the rail top
{ const t = build(fresh()).ctx.tab; ok(t.pitch === 45 && t.count === 2 && t.drop === 6.4 && t.pilot === 2.6, 'the hole pattern'); }

// 3. the slots: on by default, off gives a whole bumper; with welds the beads stop at the slots
{ const r = fresh(), off = clone(r); off.tab.through = false; const m = build(off);
  ok(inRails(m).join() === 'deck,plate_bracket' && inRails(build(r)).length === 0, 'off: the bumper crosses the rails; on: it lets them by');
  for (const w of [null, 60, 90]) { const q = clone(r); q.weld.on = true; q.rear.bumperW = w; const b = build(q); ok(inRails(b).length === 0 && b.parts.every((p) => p.watertight), `welds, bumper ${w ?? 'auto'}: the beads stay out of the slots`); }
}

// 4. older designs: the mount, the bumper and the set ID stay
{ const r = fresh(); r.mnt.style = 'saddle'; delete r.tab.through; const n = K.normalizeRecipe(clone(r));
  ok(n.mnt.style === 'saddle' && n.tab.through === false && setId(n) === 'FBhzoyz4' && setId(r) === 'FBhzoyz4', `a saved flatbed on saddles stays on them, with its tag (${setId(n)})`);
  delete r.mnt.style; ok(K.normalizeRecipe(r).mnt.style === 'saddle' && K.normalizeRecipe({}).mnt.style === 'saddle', 'a design with no mount saved was on saddles');
  const t = fresh('fp73'); delete t.tab.through; const q = K.normalizeRecipe(clone(t)); ok(q.mnt.style === 'inboard' && q.tab.through === false && setId(q) === setId(t) && inRails(build(q)).join() === 'deck,plate_bracket', 'a saved design on tabs keeps its whole bumper');
  ok(setId(fresh('fp73')) !== setId(t), 'the slots count in the tag');
  t.mnt.style = 'saddle'; const u = clone(t); u.tab.through = true; ok(setId(u) === setId(t), 'but not on another mount');
  const f = fresh(); ok(setId(K.normalizeRecipe(clone(f))) === setId(f) && setId(K.normalizeRecipe(K.decodeRecipe(K.encodeRecipe(f)))) === setId(f), 'a fresh design saves and opens the same');
  const s = K.applyStyle(K.normalizeRecipe({}), 'dump').recipe; ok(s.mnt.style === 'saddle', 'a style card leaves the mount alone'); }

// 5. a frame's own rail reliefs don't follow the bed to another frame; typed ones do
{ const r = fresh('fp73'); ok(r.tab.reliefs.length === 2, 'the 73 frame has its reliefs'); K.applyChassis(r, '313', {}); ok(r.mnt.style === 'inboard' && r.tab.reliefs.length === 0, 'back on the 313 they are gone');
  r.tab.reliefs = [[1, 9]]; K.applyChassis(r, '324', {}); ok(r.tab.reliefs.length === 1, 'typed ones stay'); }

// 6. found in review: the tube bumper, a wide plate, the default tab-frame build, the retired cross brace, underbody boxes and the cage's foot map
const hits = (a, b) => { const A = a.mesh, bb = b.props.bbox; return inBox(A, [bb.mn[0] + 0.05, bb.mx[0] - 0.05, bb.mn[1] + 0.05, bb.mx[1] - 0.05, bb.mn[2] + 0.05, bb.mx[2] - 0.05]); };
for (const ch of ['313', 'fp73']) for (const w of [null, 60, 88, 110]) for (const on of [true, false]) {
  const r = fresh(ch); r.rear.bumper = 'tube'; r.rear.bumperW = w; r.weld.on = true; r.tab.through = on; const m = build(r), dk = m.parts.find((p) => p.name === 'deck');
  if (on) ok(!inRails(m).length, `${ch}, tube ${w ?? 'auto'}: the rails run clear`);
  const base = clone(r); base.rear.bumper = 'none'; base.weld.on = r.weld.on = false;
  const n1 = bodies(build(r).parts.find((p) => p.name === 'deck').mesh), n0 = bodies(build(base).parts.find((p) => p.name === 'deck').mesh);
  ok(dk.watertight && n1 === n0, `${ch}, tube ${w ?? 'auto'}, ${on ? 'slots' : 'whole'}: no loose piece (${n1}, ${n0})`);
}
{ const r = fresh(); r.rear.plateW = 75; const m = build(r), c = m.checks.find((k) => k.id === 'plateRail'); ok(!!c && inRails(m).join() === 'plate_bracket', 'a plate too wide for the gap says so');
  r.rear.plateW = c.fix.set['rear.plateW']; const m2 = build(r); ok(!m2.checks.some((k) => k.id === 'plateRail') && !inRails(m2).length, `its fix (${r.rear.plateW} mm) clears the rails`); }
for (const ch of ['fp71', 'fp71l', 'fp71s']) { const r = K.defaultRecipe(); K.applyChassis(r, ch, { build: true }); ok(r.tab.through === true && !inRails(build(r), freeTo(build(r))).length, `${ch}: its default build lets the rails by`); }
ok(K.normalizeRecipe({ mnt: { style: 'brace' } }).tab.through === false, 'a retired cross-brace design keeps its whole bumper');
for (const topZ of [null, 75, 90]) { const r = fresh('313', 'dumpFull'); if (topZ) { r.deck.heightMode = 'manual'; r.deck.topZ = topZ; } r.boxes = [{ ...r.boxes.find((b) => b.type === 'underbody'), x: 130 }];
  const m = build(r), dk = m.parts.find((p) => p.name === 'deck'), bx = m.parts.filter((p) => /^box/.test(p.name)); ok(bx.length === 2 && bx.every((b) => !hits(dk, b)), `underbody boxes beside the locators, deck top ${topZ ?? 'low'}`); }
for (const [ds, on] of [[1, true], [1.25, true], [1.25, false]]) { const r = fresh(); r.deck.detailScale = ds; r.tab.through = on; const m = build(r), b = m.parts.find((p) => p.name === 'plate_bracket').props.bbox, s = K.plateSpan(m.ctx); ok(Math.abs(b.mn[1] - s.y0) < 0.01 && Math.abs(b.mx[1] - s.y1) < 0.01, `the foot map knows where the plate is (detail ${ds}, ${on})`); }

console.log(`railtabs: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
