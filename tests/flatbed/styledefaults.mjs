// v0.36.1 (Flatbed_Body_Defaults_and_Standoff_Spec.md): the Service body, Skirted hauler, Stake body and Landscape dump cards give
// the owner's saved designs; Flatbed and Open deck are as before; a typed rear overhang stays. Run: node tests/flatbed/styledefaults.mjs
import fs from 'fs';
import { buildModel } from '../../src/flatbed/assemble.js';
import { defaultRecipe, normalizeRecipe, applyStyle, applyChassis, STYLES, STYLE_CARDS, STYLE_LABELS, styleCard, STYLE_PRESETS, STYLE_OVERHANGS, PRESETS, derive, BED_SIZES, bedSizes, bedSizeOf, applyBedSize } from '../../src/flatbed/kernel.js';
import { meshPieces } from '../../src/flatbed/csg.js';
import { setId } from '../../src/flatbed/export.js';
import { defaultRecipe as saddles } from './oldmount.mjs'; // v0.56.0: the saved files and older tags are on rail saddles
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
const flat = (o, p = '', out = {}) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, p + k + '.', out); else out[p + k] = JSON.stringify(v); return out; };
const diff = (a, b) => { const x = flat(a), y = flat(b); return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => x[k] !== y[k]).map((k) => `${k} ${x[k]} vs ${y[k]}`); };
const card = (s, r = saddles()) => { const q = applyStyle(r, s).recipe; q.dump.hinge = q.stakeBody.hinge = 'pin'; return q; }; // v0.61.0: the saved files hang their doors on filament (the screws: dumpdoor.mjs)

// 1. A card on a fresh design = its saved file
const saved = JSON.parse(fs.readFileSync(new URL('./fixtures/style-defaults.json', import.meta.url), 'utf8'));
ok(Object.keys(saved).sort().join() === 'dump,service,skirted,stake', 'four saved designs');
for (const [s, f] of Object.entries(saved)) {
  const r = card(s === 'dump' ? 'dumpFull' : s); // v0.57.0: the saved dump design is the Dump + toolboxes card
  if (s === 'stake') { ok(r.stakeBody.sides === 'one' && setId(r) === 'FBa90kkk', `stake: one-piece sides (${setId(r)})`); r.stakeBody.sides = 'sections'; } // v0.37.0: the one setting that differs from the saved file
  const d = diff(r, normalizeRecipe(f.design)), m = buildModel(r, { clearance: true });
  ok(d.length === 0, `${s}: the card gives the saved design (${d.join('; ')})`);
  ok(setId(r) === f.tag, `${s}: tag ${setId(r)} = the file's ${f.tag}`);
  ok(m.parts.length > 0 && m.parts.every((p) => p.watertight), `${s}: every part closed`);
  ok(m.checks.every((c) => c.level === 'ok' || c.level === 'info'), `${s}: no warnings (${m.checks.filter((c) => c.level !== 'ok' && c.level !== 'info').map((c) => c.id).join()})`);
}

// 2. Flatbed: as in v0.36.0. Open deck: low since v0.47.0; set back to 'clear' it is v0.36.0's design again
ok(diff(card('flatbed'), saddles()).length === 0 && diff(applyStyle(defaultRecipe(), 'flatbed').recipe, defaultRecipe()).length === 0, 'flatbed: the fresh design');
{ const r = card('open'); ok(r.deck.rearOH === 40 && r.clr.flatHeight === 'notch' && r.ladder.on === false, 'open: 40 mm, low with notched edges');
  r.clr.flatHeight = 'clear'; ok(setId(r) === 'FB055bz9', `open, set to clear the tires: the v0.36.0 tag (${setId(r)})`); }

// 2b. v0.47.0: every card sits on the rails on every chassis preset (and so does the long tab-frame build), the deck stays under
// the top of the tires, and the tire sweep and the parts are clean
for (const [ch, P] of Object.entries(PRESETS.chassis)) for (const s of [...STYLES, ...(P.build ? ['build'] : [])]) {
  let r = defaultRecipe(); applyChassis(r, ch, { build: s === 'build' }); if (s !== 'build') r = card(s, r);
  const c = derive(r), seat = c.mnt.seated ? c.deck.plateT : c.mnt.wall + c.frm.sillH + c.deck.plateT;
  ok(Math.abs(c.deck.topZ - c.rail.top - seat) < 1e-9 && c.deck.topZ < 2 * c.tire.R, `${ch} ${s}: the deck sits on the rails (top ${c.deck.topZ}, rail ${c.rail.top})`);
  if (s === 'open') { const m = buildModel(r, { clearance: true }), t = m.checks.find((k) => k.id === 'tireOk');
    ok(t && t.level === 'ok' && m.parts.every((p) => p.watertight), `${ch} open: the tires clear and every part is closed`);
    ok(m.checks.every((k) => k.level !== 'bad' && (k.level !== 'warn' || k.id === 'skirtLights')), `${ch} open: no other warnings (${m.checks.filter((k) => k.level === 'warn' || k.level === 'bad').map((k) => k.id).join()})`); }
}

// 2c. v0.57.0: Landscape dump starts without the cab shield and toolboxes; Dump + toolboxes has both; the strip knows which card a design is
ok(diff(card('dump'), card('dumpFull')).map((d) => d.split(' ')[0]).sort().join() === 'boxes,dump.shield' && card('dump').dump.shield === false && !card('dump').boxes.length, `the two dump cards differ only in the shield and boxes (${diff(card('dump'), card('dumpFull'))})`);
ok(STYLE_CARDS.every((s) => STYLE_LABELS[s] && styleCard(card(s)) === s) && STYLES.every((s) => STYLE_CARDS.includes(s)), 'each card is marked for its own design');
{ const r = card('dumpFull'); r.boxes = []; ok(styleCard(r) === 'dumpFull', 'with the shield left it is not the plain card, so picking that one takes it off'); r.dump.shield = false; ok(styleCard(r) === 'dump' && styleCard({}) === 'flatbed', 'without both it is Landscape dump'); }
for (const ch of Object.keys(PRESETS.chassis)) {
  const r0 = defaultRecipe(); applyChassis(r0, ch, {}); const m = buildModel(card('dump', r0), { clearance: true }), d = buildModel(card('dumpFull', r0), { clearance: true });
  const names = m.parts.map((p) => p.name), warn = (q) => q.checks.filter((k) => k.level === 'warn' || k.level === 'bad').map((k) => k.id).sort();
  ok(names.includes('door_L') && names.includes('door_R') && !names.some((n) => /shield|^box/.test(n)) && m.parts.every((p) => p.watertight), `${ch} Landscape dump: doors on, no shield or boxes, every part closed (${names})`);
  ok(warn(m).every((k) => warn(d).includes(k)), `${ch} Landscape dump: no warning that Dump + toolboxes doesn't have (${warn(m)})`);
}

// 2d. v0.63.0: the plain decks on every chassis preset: one closed piece, clear of the tires, nothing hung under them
for (const ch of Object.keys(PRESETS.chassis)) for (const s of ['plain', 'plainRack']) {
  const r0 = defaultRecipe(); applyChassis(r0, ch, {}); const m = buildModel(card(s, r0), { clearance: true });
  ok(m.parts.map((p) => p.name).join() === (s === 'plain' ? 'deck' : 'deck,rack') && m.parts.every((p) => p.watertight && meshPieces(p.plain) === 1), `${ch} ${s}: only the deck${s === 'plain' ? '' : ' and the rack'}, each in one closed piece`);
  ok(m.checks.some((k) => k.id === 'tireOk') && m.checks.some((k) => k.id === 'shkOk') && !m.checks.some((k) => k.level === 'warn' || k.level === 'bad'), `${ch} ${s}: clears the tires and the shocks, no warnings (${m.checks.filter((k) => k.level === 'warn' || k.level === 'bad').map((k) => k.id)})`);
}
// what only the plain decks set goes back when another card is picked, unless it was changed by hand
{ const r = card('plain', defaultRecipe()); r.deck.w = 160; r.shk.on = false; const q = card('flatbed', r); ok(q.deck.w === 160 && q.shk.on === false && q.rear.plate === true, 'a typed width stays, the plate comes back');
  const t = defaultRecipe(); t.shk.on = true; t.deck.w = 180; ok(card('open', t).shk.on === true && card('open', t).deck.w === 180, 'another card leaves a width and Shock clearance alone');
  const b = applyBedSize(defaultRecipe(), 'ft7'); ok(card('plain', b).deck.w === b.deck.w, 'a picked bed size stays'); }
{ const t = defaultRecipe(); t.shk.on = true; t.deck.w = 180; t.deck.plateT = 5; const q = card('flatbed', card('plainRack', card('plain', t)));
  ok(q.deck.w === 180 && q.shk.on === true && q.deck.plateT === 5 && q.rack.h === t.rack.h && !q.body.card, 'trying a plain deck and going back brings typed values back');
  const e = card('plain'); e.rear.bumper = 'step'; e.stakes.pockets = true; const v = card('service', e); ok(v.deck.w === 196 && v.shk.on === false && v.frm.perimT === 2 && v.rear.plate === true, 'also after an edit that puts the card out');
  const c = card('plain'); applyChassis(c, 'fp73', {}); ok(c.deck.w === 140 && card('flatbed', c).deck.w === 196, 'the width follows a narrower frame, and still goes back');
  const z = applyBedSize(applyBedSize(card('plain'), 'c130'), 'auto'); ok(z.deck.w === 150 && card('flatbed', z).deck.w === 196, 'Bed size back on Auto gives the plain width');
  ok(normalizeRecipe(card('plain')).body.card.gave['deck.w'] === 150 && !('card' in normalizeRecipe({ body: { card: { gave: 1 } } }).body), 'a saved design keeps what the card replaced; a broken one is dropped');
  const i = card('plain'), j = card('plain'); delete j.body.card; ok(setId(i) === setId(j), 'it is no part of the set ID');
  const d = card('plain'); d.deck.surface = 'diamond'; ok(styleCard(d) === 'flatbed', 'a diamond plate deck is not lit as Plain deck'); }
// 2e. v0.63.0: a deck in two pieces is an error (it was "Ready to print")
{ const r = defaultRecipe(); Object.assign(r.deck, { w: 196 }); r.clr.mode = 'flat'; r.frm.edge.lip = 'on'; r.shk.on = true; const two = buildModel(r, { clearance: true }).checks.find((k) => k.id === 'deckPieces');
  ok(two && two.level === 'bad' && /2 separate pieces/.test(two.msg), 'a full-width shock opening through a notched flat deck: two pieces, an error');
  r.shk.on = false; ok(!buildModel(r, { clearance: true }).checks.some((k) => k.id === 'deckPieces'), 'one piece without the opening'); }

// 3. The overhang: moved between the cards' own values, never when it was typed or came with a build
ok(STYLES.every((s) => STYLE_OVERHANGS.includes(STYLE_PRESETS[s]['deck.rearOH'] ?? defaultRecipe().deck.rearOH)), 'every card\'s overhang is in STYLE_OVERHANGS');
for (const a of STYLE_CARDS) for (const b of STYLE_CARDS) {
  ok(diff(card(b, card(a)), card(b)).length === 0, `${a} then ${b} = ${b} (${diff(card(b, card(a)), card(b)).join('; ')})`);
  const r = card(a); r.deck.rearOH = 60; ok(card(b, r).deck.rearOH === 60, `${a} then ${b}: a typed 60 mm stays`);
}
{ const r = defaultRecipe(); applyChassis(r, 'fp71l', { build: true }); ok(r.deck.rearOH === 90 && card('stake', r).deck.rearOH === 90, 'the long tab-frame build keeps its 90 mm'); }
{ const r = defaultRecipe(); ok(applyStyle(r, 'stake').recipe.veh.wb === r.veh.wb && diff({ v: r.veh, r: r.rail, c: r.cab, m: r.mnt, p: r.print }, ((q) => ({ v: q.veh, r: q.rail, c: q.cab, m: q.mnt, p: q.print }))(card('stake', r))).length === 0, 'vehicle, rails, cab, mounts and print settings are untouched'); }

// 4. v0.47.0 bed sizes: each on every chassis preset sits on the rails, clears the tires by over half the gap, and has no fault
ok(bedSizes(defaultRecipe()).map((b) => `${b.len}x${b.w}`).join() === '160x130,160x157,213x213' && bedSizes(card('service')).map((b) => `${b.len}x${b.w}`).join() === '203x201' && bedSizes(card('dump')).length === 0, 'the sizes each style lists');
for (const ch of Object.keys(PRESETS.chassis)) for (const s of STYLES) { const r0 = defaultRecipe(); applyChassis(r0, ch, {}); const c0 = card(s, r0);
  for (const b of bedSizes(c0)) {
    const r = applyBedSize(JSON.parse(JSON.stringify(c0)), b.id), m = buildModel(r, { clearance: true }), d = m.ctx.deck;
    const bad = m.checks.filter((k) => (k.level === 'bad' || k.level === 'warn') && k.id !== 'skirtLights').map((k) => k.id); // skirtLights: no tail lights in the shallow rear skirt on tab frames (accepted)
    ok(d.len === b.len && d.w === b.w && bedSizeOf(r) === b.id && d.topZ === d.lowTop && m.checks.some((k) => k.id === 'tireOk') && !bad.length && m.parts.every((p) => p.watertight), `${ch} ${s} ${b.label}: on the rails, clean (${bad.join()})`);
    ok(diff(applyBedSize(r, 'auto'), c0).length === 0, `${ch} ${s} ${b.label}: Auto goes back to the card (${diff(r, c0).join('; ')})`);
  } }
{ const r = defaultRecipe(); r.deck.len = 170; ok(bedSizeOf(defaultRecipe()) === 'auto' && bedSizeOf(r) === 'custom', 'fresh = Auto, a typed length = Custom');
  r.veh.scale = 8; ok(bedSizes(r).find((b) => b.id === 'ft7').len === 267 && bedSizes(r)[0].len === 160, 'the 7 ft bed follows the model scale, a crawler bed does not');
  const f = defaultRecipe(); f.deck.w = 213; f.deck.len = 213; applyChassis(f, 'fp73', {}); ok(derive(f).bumperAutoW < 149 && derive(defaultRecipe()).bumperAutoW === 132, 'the Auto bumper narrows only where the tire would hit it'); }
{ const r = card('service'); applyChassis(r, 'fp73', {}); ok(!buildModel(r, { clearance: false }).checks.some((k) => k.id === 'svcSaddle'), 'between-rail tabs: no saddle fault on the service body'); }
// v0.47.0: the raised side rail stops behind the rack's bolt tabs (it used to run through them)
for (const st of ['open', 'skirted']) for (const [rds, attach] of [[1, 'bolts'], [1.5, 'both'], [1, 'pegs']]) {
  const r = card(st); r.rack.detailScale = rds; r.rack.attach = attach; const m = buildModel(r, { clearance: false }), g = m.ctx.rack, d = m.ctx.deck, P = m.parts.find((p) => p.name === 'deck').plain.pos;
  let end = -Infinity; for (let i = 0; i < P.length; i += 3) if (P[i + 2] > d.topZ + 1 && Math.abs(P[i + 1]) > d.half - m.ctx.edge.lipW - 0.1) end = Math.max(end, P[i]);
  const want = g.x0 - 0.5 - (attach === 'pegs' ? 0 : 10 * rds); ok(Math.abs(end - want) < 0.05, `${st}, ${attach}: the side rail ends at ${end.toFixed(1)}, wanted ${want.toFixed(1)}`);
}
// v0.47.0: on between-rail tabs the step bumper's ends rise to deck height; on saddles the step stays low
for (const [ch, want, mk] of [['fp73', 0, defaultRecipe], ['313', 0, defaultRecipe], ['313', -6, saddles]]) {
  const r = mk(); applyChassis(r, ch, {}); const m = buildModel(r, { clearance: false }), d = m.ctx.deck, P = m.parts.find((p) => p.name === 'deck').plain.pos;
  let z = -Infinity; for (let i = 0; i < P.length; i += 3) if (P[i] < d.xR - 5 && Math.abs(P[i + 1]) > 25) z = Math.max(z, P[i + 2]);
  ok(Math.abs(z - d.topZ - want) < 0.05, `${ch}: the bumper's ends are ${(z - d.topZ).toFixed(1)} from the deck top, wanted ${want}`);
}
// v0.47.0: what the bed size list must not do
{ const r = card('skirted'); r.skirt.wMode = 'tires'; r.deck.len = 213; r.deck.w = 213; ok(bedSizeOf(r) === 'custom', 'a deck as wide as the tires is on no size');
  applyBedSize(r, 'ft7'); ok(bedSizeOf(r) === 'ft7' && derive(r).deck.w === 213, 'picking a size makes the deck that wide, also where it covered the tires');
  const c = defaultRecipe(); c.deck.len = 170; c.deck.w = 130; c.stakes.pitch = 40; applyBedSize(c, 'auto'); ok(c.deck.len === null && c.deck.w === 130 && c.stakes.pitch === 40, 'Auto keeps a typed width and stake spacing'); }
// v0.47.0: the bumper's stiffer ends leave every tail light pocket open right through the rear sill
for (const lights of ['5mm2', 'rect17', 'rect22', 'oval']) for (const ch of ['fp71', 'fp73']) for (const w of [130, 196]) {
  const r = defaultRecipe(); applyChassis(r, ch, {}); r.deck.w = w; r.rear.lights = lights; const m = buildModel(r, { clearance: false }), d = m.ctx.deck, { pos: P, idx: I } = m.parts.find((p) => p.name === 'deck').plain;
  const z = d.under + m.ctx.frm.perimH / 2 + 0.013, ys = lights === '5mm2' ? [8, 15] : lights === 'oval' ? [4.3, 12, 20] : lights === 'rect17' ? [5.5, 13, 21.5] : [5.5, 16, 26.5];
  let hits = 0; // a line along x through the pocket, from the rear face to 8 mm in, meets no surface
  for (const off of ys) { const y = d.half - off - 0.017; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const ay = P[a + 1] - y, az = P[a + 2] - z, by = P[b + 1] - y, bz = P[b + 2] - z, cy = P[c + 1] - y, cz = P[c + 2] - z, u = by * cz - cy * bz, v = cy * az - ay * cz, q = ay * bz - by * az, k = u + v + q;
    if (!((u > 0 && v > 0 && q > 0) || (u < 0 && v < 0 && q < 0))) continue; const x = (u * P[a] + v * P[b] + q * P[c]) / k; if (x > d.xR - 0.5 && x < d.xR + 8) hits++; } }
  ok(!hits, `${ch}, ${w} wide, ${lights}: the light pockets go right through (${hits} surfaces in the way)`);
}

console.log(`styledefaults: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
