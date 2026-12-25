// v0.45.0: no part is ever cut to fit the printer's bed; the slicer does that. Run: node tests/flatbed/nosplit.mjs
import { buildModel } from '../../src/flatbed/assemble.js';
import { defaultRecipe, applyStyle, randomizeCage, normalizeRecipe } from '../../src/flatbed/kernel.js';
import { setId, printItems, layoutPlates, bomText } from '../../src/flatbed/export.js';
import { buildReport } from '../../src/flatbed/report.js';
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
const build = (r) => buildModel(r, { clearance: false, texture: false });
const hash = (m) => { let h = 2166136261 >>> 0; const mix = (v) => { h ^= v; h = Math.imul(h, 16777619) >>> 0; }; for (const v of m.pos) mix(Math.round(v * 1000) | 0); for (const v of m.idx) mix(v); return h; };
const meshes = (m) => m.parts.map((p) => p.name + ':' + hash(p.mesh)).join();
const custom = (r, x) => { Object.assign(r.print, { printer: 'custom', bedX: x, bedY: x, bedZ: x }); return r; };
const copy = (r) => JSON.parse(JSON.stringify(r));

// 1. Every body style on a long deck: the bed changes nothing but the note, and nothing holds the export back
for (const style of ['flatbed', 'service', 'skirted', 'open', 'dump', 'stake']) {
  const r = applyStyle(defaultRecipe(), style).recipe; r.deck.len = 330;
  if (style === 'flatbed') { r.ladder.on = true; r.cage = randomizeCage(r, 7); r.cage.print = 'splitLR'; }
  const small = build(custom(copy(r), 100)), big = build(custom(copy(r), 600)), note = small.checks.filter((c) => c.id === 'bedFit');
  ok(meshes(small) === meshes(big), `${style}: the same parts on a 100 and a 600 bed`);
  ok(!small.parts.some((p) => /_\d+of\d+$/.test(p.name)), `${style}: no part in pieces (${small.parts.map((p) => p.name).join(', ')})`);
  ok(small.parts.every((p) => p.watertight), `${style}: every part closed`);
  ok(!small.checks.some((c) => c.level === 'bad'), `${style}: a small bed blocks nothing (${small.checks.filter((c) => c.level === 'bad').map((c) => c.id).join(', ')})`);
  ok(note.length === 1 && note[0].level === 'info' && /Deck \(\d+ × \d+ × \d+\)/.test(note[0].msg), `${style}: one plain note names the deck`);
  ok(!big.checks.some((c) => c.id === 'bedFit'), `${style}: no note when everything fits`);
}

// 2. The rear skirt wraps its corners whatever the bed (it used to fall back to a lap joint on a small one)
{ const r = applyStyle(defaultRecipe(), 'skirted').recipe, m = build(custom(r, 150)); ok(!m.checks.some((c) => c.id === 'skirtWrapLap'), 'skirted: corners stay wrapped on a small bed'); }

// 3. Older designs: the retired settings load, keep the set ID they had, and change no part
{ const r = defaultRecipe(); r.deck.len = 330; const want = meshes(build(r)), id = setId(r);
  ok(r.print.split === 'auto' && r.print.joint === 'pins', 'the defaults keep the retired keys, so set IDs stay');
  for (const [split, joint] of [['auto', 'pins'], ['auto', 'butt'], ['off', 'pins']]) { const q = normalizeRecipe({ ...copy(r), print: { ...r.print, split, joint } }); ok(meshes(build(q)) === want, `split ${split}, joint ${joint}: the same parts`); if (split === 'auto' && joint === 'pins') ok(setId(q) === id, 'the set ID is unchanged'); }
  const m = build(r); ok(!m.holes.some((h) => h.type === 'dowel') && !/dowel/i.test(bomText(m, id, '')) && !buildReport(m, r, { setId: id }).fit.some((q) => /split/i.test(q.k)), 'no split dowels in the holes, the BOM or the build sheet'); }

// 4. The 3MF's plates: a part larger than the bed gets one to itself, and no two parts share a spot
{ const r = applyStyle(defaultRecipe(), 'dump').recipe; r.deck.len = 330; const m = build(r), bed = m.ctx.bed, items = printItems(m), plates = layoutPlates(items, bed);
  ok(plates.reduce((n, p) => n + p.items.length, 0) === items.length, 'every part is on a plate');
  const huge = plates.filter((p) => p.items.some((i) => !i.item.part.fits && (i.w > bed[0] || i.h > bed[1])));
  ok(huge.length >= 1 && huge.every((p) => p.items.length === 1 && p.w >= p.items[0].w && p.h >= p.items[0].h), 'an oversize part is alone, on a plate as large as it is');
  const at = []; let left = 0; for (const p of plates) { for (const i of p.items) at.push([left + i.x, left + i.x + i.w, i.y, i.y + i.h]); left += p.w + 20; }
  ok(!at.some((a, i) => at.some((b, k) => k > i && a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3])), 'no overlaps across plates'); }

// … also one that only the shrink compensation pushes past the bed
{ const r = defaultRecipe(), len = build(r).parts.find((p) => p.name === 'deck').printSize[0]; custom(r, Math.ceil(len)); r.print.shrink = 2; const m = build(r), dk = m.parts.find((p) => p.name === 'deck');
  const pl = layoutPlates(printItems(m), m.ctx.bed).find((p) => p.items.some((i) => i.item.part === dk));
  ok(!dk.fits && dk.printSize[0] <= m.ctx.bed[0] && pl.items.length === 1, `shrink counts: a ${len.toFixed(1)} deck on a ${m.ctx.bed[0]} bed is alone on its plate`); }

console.log(`nosplit: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
