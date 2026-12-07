// v0.6 (O4): the faster foot snap must pick exactly what the plain search picks. Run: node test/snap.mjs [count]
import * as K from '../../src/flatbed/kernel.js';
import { CAGE_STYLES } from '../../src/flatbed/cage.js';
import fs from 'fs';
const N = +(process.argv[2] || 160);
const link = () => K.normalizeRecipe(K.decodeRecipe(fs.readFileSync(new URL('./fixtures/cage-notch-tower.link.txt', import.meta.url), 'utf8').trim()));
let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
let diff = 0, snapped = 0, tPlain = 0, tFast = 0, worstP = 0, worstF = 0;
for (let i = 0; i < N; i++) {
  const r = rnd() < 0.5 ? link() : K.defaultRecipe();
  if (rnd() < 0.3) K.applyChassis(r, pick(['fp73', 'fp71l']), { bed: rnd() < 0.5 });
  r.clr.mode = pick(['notch', 'tubs', 'flat', 'fenders']); r.clr.overWheelL = pick(['none', 'auto', 'box']);
  r.cage.on = true; r.cage.style = pick(CAGE_STYLES); r.cage.Wf = 120 + Math.round(rnd() * 80); r.cage.Wr = 40 + Math.round(rnd() * 120); r.cage.L = 80 + Math.round(rnd() * 140);
  K.snapFast(false); let t = performance.now(); const a = K.derive(r).cage; const dp = performance.now() - t;
  K.snapFast(true); t = performance.now(); const b = K.derive(r).cage; const df = performance.now() - t;
  tPlain += dp; tFast += df; if (a.snap) { snapped++; worstP = Math.max(worstP, dp); worstF = Math.max(worstF, df); }
  const ja = JSON.stringify([a.p, a.x0, a.snap && a.snap.moves]), jb = JSON.stringify([b.p, b.x0, b.snap && b.snap.moves]);
  if (ja !== jb) { diff++; console.log('DIFF', i); }
}
console.log(`${N} cages, ${snapped} needed a snap; ${diff} differ. derive time plain ${tPlain.toFixed(0)} ms, fast ${tFast.toFixed(0)} ms; worst snap plain ${worstP.toFixed(0)} ms, fast ${worstF.toFixed(0)} ms`);
process.exit(diff ? 1 : 0);
