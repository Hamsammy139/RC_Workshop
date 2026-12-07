// v0.6.2 cage-joint gate: node test/joints.mjs [seeds per style per setup, default 40]
// Runs test/jointaudit.mjs for every style on the reported recipe, Tab frame 73 · 317.5 and Tab frame 71 · 322, then checks:
// no floating ends, no near-misses, no randomizer fallbacks; thin wedges only on warren on the tab-frame 73 deck (warned).
import fs from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { normalizeRecipe, derive, cageIssues, defaultRecipe, applyChassis, randomizeCage } from '../../src/flatbed/kernel.js';
import { buildModel } from '../../src/flatbed/assemble.js';

const N = +(process.argv[2] || 40), here = fileURLToPath(new URL('.', import.meta.url)); // a path with spaces (%20) works too
let bad = 0;
const eq = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); };
const setups = [`${here}fixtures/work-flatbed-313-cage.recipe.json`, 'preset:fp73', 'preset:fp71l'];
for (const st of ['chase', 'tower', 'warren', 'double', 'fender', 'tripod', 'sport']) {
  for (const src of setups) {
    const out = execFileSync(process.execPath, [`${here}jointaudit.mjs`, src, '1', String(N), st], { encoding: 'utf8', env: { ...process.env, BRIEF: '' }, maxBuffer: 1 << 24 });
    const per = JSON.parse((out.match(/PERSTYLE (.*)/) || [, '{}'])[1]), fb = +((out.match(/FALLBACK\s+(\d+)/) || [, 0])[1]);
    const k = (id) => per[`${st}:${id}`] || 0, tag = `${st} on ${src.replace(/.*\//, '')}`;
    eq(`${tag}: no floating ends`, k('FLOAT') === 0, `${k('FLOAT')}`);
    eq(`${tag}: no near-misses`, k('GRAZE') + k('SLIVER_GAP') === 0, `${k('GRAZE')} / ${k('SLIVER_GAP')}`);
    eq(`${tag}: no randomizer fallbacks`, fb === 0, `${fb}`);
    eq(`${tag}: thin wedges only where expected`, k('NODE_ANGLE') === 0 || (st === 'warren' && src === 'preset:fp73'), `${k('NODE_ANGLE')}`);
    eq(`${tag}: crowded joints rare`, k('CROWD') <= Math.ceil(N * 0.02), `${k('CROWD')}`);
  }
}
// the reported cage (seed 13883): clean under the new checks, and the label is the tube top
{
  const r = normalizeRecipe(JSON.parse(fs.readFileSync(`${here}fixtures/work-flatbed-313-cage.recipe.json`, 'utf8')));
  const ids = cageIssues(derive(r)).map((q) => q.id);
  eq('reported cage: no cageEndGap / cageNode / cageNearMiss / cageCrowd', !ids.some((i) => ['cageEndGap', 'cageNode', 'cageNearMiss', 'cageCrowd'].includes(i)), ids.join(','));
  const m = buildModel(r, { clearance: false }), cg = m.ctx.cage; let hMax = -Infinity; for (const t of cg.G.tubes) for (const q of t.pts) hMax = Math.max(hMax, q[2] + t.od / 2);
  const dim = (m.dims || []).find((d) => d.id === 'cageH');
  eq('cageH label is the tube top', !dim || dim.label === `cage top ${hMax.toFixed(0)}`, dim ? dim.label : 'no dim list');
}
// spines land on the hoop tops
for (const [style, extra] of [['tripod', {}], ['double', { roof: 'spine' }]]) for (let s = 1; s <= 10; s++) {
  const r = defaultRecipe(); applyChassis(r, 'fp71l', { bed: true }); r.cage.on = true; r.cage.style = style; r.cage.locks = ['style', 'bracing']; Object.assign(r.cage, extra);
  r.cage = randomizeCage(r, s * 17); if (r.cage.style !== style) continue;
  const G = derive(r).cage.G, sp = G.tubes.find((t) => t.id === 'spine'); if (!sp) continue;
  const near = (e) => Math.min(...G.tubes.filter((t) => t !== sp).flatMap((t) => t.pts.slice(1).map((b, i) => { const a = t.pts[i], ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2 || 1, u = Math.max(0, Math.min(1, ((e[0] - a[0]) * ab[0] + (e[1] - a[1]) * ab[1] + (e[2] - a[2]) * ab[2]) / L2)); return Math.hypot(e[0] - a[0] - ab[0] * u, e[1] - a[1] - ab[1] * u, e[2] - a[2] - ab[2] * u); })));
  const ends = style === 'tripod' ? [sp.pts[0]] : [sp.pts[0], sp.pts[sp.pts.length - 1]];
  eq(`${style} seed ${s * 17}: spine ends on the hoop top`, ends.every((e) => near(e) <= 0.25), ends.map((e) => near(e).toFixed(2)).join(' / '));
}
console.log(bad ? `${bad} joint checks FAILED` : 'all joint checks pass');
process.exit(bad ? 1 : 0);
