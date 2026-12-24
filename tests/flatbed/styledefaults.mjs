// v0.36.1 (Flatbed_Body_Defaults_and_Standoff_Spec.md): the Service body, Skirted hauler, Stake body and Landscape dump cards give
// the owner's saved designs; Flatbed and Open deck are as before; a typed rear overhang stays. Run: node tests/flatbed/styledefaults.mjs
import fs from 'fs';
import { buildModel } from '../../src/flatbed/assemble.js';
import { defaultRecipe, normalizeRecipe, applyStyle, applyChassis, STYLES, STYLE_PRESETS, STYLE_OVERHANGS } from '../../src/flatbed/kernel.js';
import { setId } from '../../src/flatbed/export.js';
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
const flat = (o, p = '', out = {}) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object' && !Array.isArray(v)) flat(v, p + k + '.', out); else out[p + k] = JSON.stringify(v); return out; };
const diff = (a, b) => { const x = flat(a), y = flat(b); return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => x[k] !== y[k]).map((k) => `${k} ${x[k]} vs ${y[k]}`); };
const card = (s, r = defaultRecipe()) => applyStyle(r, s).recipe;

// 1. A card on a fresh design = its saved file
const saved = JSON.parse(fs.readFileSync(new URL('./fixtures/style-defaults.json', import.meta.url), 'utf8'));
ok(Object.keys(saved).sort().join() === 'dump,service,skirted,stake', 'four saved designs');
for (const [s, f] of Object.entries(saved)) {
  const r = card(s);
  if (s === 'stake') { ok(r.stakeBody.sides === 'one' && setId(r) === 'FBa90kkk', `stake: one-piece sides (${setId(r)})`); r.stakeBody.sides = 'sections'; } // v0.37.0: the one setting that differs from the saved file
  const d = diff(r, normalizeRecipe(f.design)), m = buildModel(r, { clearance: true });
  ok(d.length === 0, `${s}: the card gives the saved design (${d.join('; ')})`);
  ok(setId(r) === f.tag, `${s}: tag ${setId(r)} = the file's ${f.tag}`);
  ok(m.parts.length > 0 && m.parts.every((p) => p.watertight), `${s}: every part closed`);
  ok(m.checks.every((c) => c.level === 'ok' || c.level === 'info'), `${s}: no warnings (${m.checks.filter((c) => c.level !== 'ok' && c.level !== 'info').map((c) => c.id).join()})`);
}

// 2. Flatbed and Open deck: as in v0.36.0
ok(diff(card('flatbed'), defaultRecipe()).length === 0, 'flatbed: the fresh design');
{ const r = card('open'); ok(r.deck.rearOH === 40 && r.clr.flatHeight === 'clear' && r.ladder.on === false && setId(r) === 'FB055bz9', `open: 40 mm, clears the tires, the same tag (${setId(r)})`); }

// 3. The overhang: moved between the cards' own values, never when it was typed or came with a build
ok(STYLES.every((s) => STYLE_OVERHANGS.includes(STYLE_PRESETS[s]['deck.rearOH'] ?? defaultRecipe().deck.rearOH)), 'every card\'s overhang is in STYLE_OVERHANGS');
for (const a of STYLES) for (const b of STYLES) {
  ok(diff(card(b, card(a)), card(b)).length === 0, `${a} then ${b} = ${b} (${diff(card(b, card(a)), card(b)).join('; ')})`);
  const r = card(a); r.deck.rearOH = 60; ok(card(b, r).deck.rearOH === 60, `${a} then ${b}: a typed 60 mm stays`);
}
{ const r = defaultRecipe(); applyChassis(r, 'fp71l', { build: true }); ok(r.deck.rearOH === 90 && card('stake', r).deck.rearOH === 90, 'the long tab-frame build keeps its 90 mm'); }
{ const r = defaultRecipe(); ok(applyStyle(r, 'stake').recipe.veh.wb === r.veh.wb && diff({ v: r.veh, r: r.rail, c: r.cab, m: r.mnt, p: r.print }, ((q) => ({ v: q.veh, r: q.rail, c: q.cab, m: q.mnt, p: q.print }))(card('stake', r))).length === 0, 'vehicle, rails, cab, mounts and print settings are untouched'); }

console.log(`styledefaults: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
