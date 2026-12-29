// Mesh fingerprints for a fixed set of recipes. `node test/baseline.mjs write` saves them to
// test/fixtures/baseline.json; `node test/baseline.mjs` compares the current build against it.
// Used to prove that old recipes rebuild identically after a change.
// v0.36.0: the nine separate headache racks re-recorded (Headache_Rack_Prints_Flat_Spec.md H1); every other part is as before.
import fs from 'fs';
import { buildModel } from '../../src/flatbed/assemble.js';
import { normalizeRecipe, decodeRecipe } from '../../src/flatbed/kernel.js';
import { defaultRecipe } from './oldmount.mjs'; // v0.56.0: recorded on rail saddles
const FIX = new URL('./fixtures/baseline.json', import.meta.url);
function hashMesh(m) {
  let h = 2166136261 >>> 0;
  const mix = (v) => { h ^= v; h = Math.imul(h, 16777619) >>> 0; };
  for (let i = 0; i < m.pos.length; i++) mix(Math.round(m.pos[i] * 1000) | 0);
  for (let i = 0; i < m.idx.length; i++) mix(m.idx[i]);
  return h.toString(16) + ':' + m.idx.length / 3;
}
export function recipes() {
  const out = {};
  out.default = defaultRecipe();
  const r1 = defaultRecipe(); r1.deck.len = 250; out.deck250 = r1;
  const r2 = defaultRecipe(); r2.clr.mode = 'notch'; r2.deck.surface = 'planks'; r2.rack.style = 'window'; out.notchPlanks = r2;
  const r3 = defaultRecipe(); r3.clr.mode = 'tubs'; r3.clr.tubShape = 'round'; r3.rack.style = 'mesh'; r3.rack.topBar = '5mm4'; out.roundMesh = r3;
  const r4 = defaultRecipe(); r4.deck.heightMode = 'clear'; r4.clr.mode = 'none'; r4.rack.attach = 'pegs'; out.clearPegs = r4;
  const r5 = defaultRecipe(); r5.clr.mode = 'fenders'; r5.boxes.push({ type: 'underbody', x: null, len: 40, h: 22, w: null, side: 'both', door: 'panel', diamond: false, hollow: false, attach: 'separate' }); r5.print.printer = 'S1'; out.fendersS1 = r5;
  const r6 = defaultRecipe(); delete r6.clr.boxLenFwd; delete r6.clr.boxLenAft; r6.clr.boxLen = 40; /* as a v0.1 recipe stores it */ r6.rack.print = 'integral'; r6.rack.style = 'ladder'; out.boxLen40 = r6;
  // v0.4 (recorded after the rear-skirt change): the attached skirted design link, and welds on the default flatbed
  const link = fs.readFileSync(new URL('./fixtures/work-flatbed-313.link.txt', import.meta.url), 'utf8').trim();
  out.skirtedLink = normalizeRecipe(decodeRecipe(link));
  const r7 = defaultRecipe(); r7.weld.on = true; out.weldsDefault = r7;
  const r8 = normalizeRecipe(decodeRecipe(link)); r8.weld.on = true; r8.weld.look = 'First try'; r8.weld.skill = 0.1; r8.weld.pattern = 'stackedTacks'; out.weldsFirstTry = r8;
  return out;
}
const cur = {};
for (const [k, r] of Object.entries(recipes())) {
  const m = buildModel(r, { clearance: false, fullWelds: true });
  cur[k] = Object.fromEntries(m.parts.map((p) => [p.name, hashMesh(p.mesh)]));
}
if (process.argv[2] === 'write') { fs.writeFileSync(FIX, JSON.stringify(cur, null, 1)); console.log('baseline written', Object.keys(cur).length, 'recipes'); }
else {
  const base = JSON.parse(fs.readFileSync(FIX, 'utf8')); let bad = 0;
  for (const k of Object.keys(base)) {
    const a = base[k], b = cur[k] || {};
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const p of keys) if (a[p] !== b[p]) { bad++; console.log(`DIFF ${k}/${p}: ${a[p]} → ${b[p]}`); }
  }
  console.log(bad ? `${bad} part(s) changed` : 'all baseline recipes rebuild identically');
  process.exit(bad ? 1 : 0);
}
