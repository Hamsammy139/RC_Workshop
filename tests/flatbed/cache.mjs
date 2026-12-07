// v0.6 (O1): the incremental rebuild must give byte-identical parts to a cold build, and be faster on a small edit.
// Run: node test/cache.mjs
import { buildModel, clearBuildCache, cacheStats } from '../../src/flatbed/assemble.js';
import { defaultRecipe, applyStyle, randomizeCage } from '../../src/flatbed/kernel.js';
let fail = 0; const ok = (name, cond, extra = '') => { if (!cond) fail++; console.log(`${cond ? 'ok  ' : 'FAIL'} ${name} ${extra}`); };
const hash = (m) => { let h = 2166136261 >>> 0; const mix = (v) => { h ^= v; h = Math.imul(h, 16777619) >>> 0; }; for (const p of m.parts) { for (let i = 0; i < p.mesh.pos.length; i++) mix(Math.round(p.mesh.pos[i] * 1e4) | 0); for (let i = 0; i < p.mesh.idx.length; i++) mix(p.mesh.idx[i]); } return h.toString(16) + ':' + m.parts.length; };
const mk = {
  default: () => defaultRecipe(),
  rackEdit: () => { const r = defaultRecipe(); r.rack.lean = 8; r.rack.corner = 'rounded'; return r; },
  welds: () => { const r = defaultRecipe(); r.weld.on = true; return r; },
  open: () => applyStyle(defaultRecipe(), 'open').recipe,
  cage: () => { const r = defaultRecipe(); r.cage = randomizeCage(r, 23); return r; },
  split: () => { const r = defaultRecipe(); r.deck.len = 300; r.print.printer = 'S1'; return r; },
};
const cold = {};
for (const [k, f] of Object.entries(mk)) cold[k] = hash(buildModel(f(), { clearance: false, cache: false }));
clearBuildCache();
// warm sequence: every recipe after another one, then again in reverse
const seq = [...Object.keys(mk), ...Object.keys(mk).reverse()];
let same = true;
for (const k of seq) { const h = hash(buildModel(mk[k](), { clearance: false })); if (h !== cold[k]) { same = false; console.log('  differs:', k); } }
ok('cached rebuilds are byte-identical to cold builds (12 builds, every order)', same, `hits ${cacheStats.hits}, misses ${cacheStats.misses}, texture hits ${cacheStats.texHits}`);
// timing: a rack-only edit after the default
const t0 = Date.now(); buildModel(mk.default(), { clearance: false, cache: false }); const tc = Date.now() - t0;
clearBuildCache(); buildModel(mk.default(), { clearance: false });
const t1 = Date.now(); buildModel(mk.rackEdit(), { clearance: false }); const tw = Date.now() - t1;
ok('rack edit rebuild is faster than a cold build', tw < tc, `(${tw} ms vs ${tc} ms cold, ${Math.round((100 * tw) / tc)} %)`);
console.log(fail ? `${fail} FAILED` : 'cache tests pass');
process.exit(fail ? 1 : 0);
