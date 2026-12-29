// v0.6.2 extra rail-hole positions on the mount brackets: node test/adjholes.mjs
import fs from 'fs';
import { buildModel } from '../../src/flatbed/assemble.js';
import { normalizeRecipe, derive, toVehicleProfile, fromVehicleProfile } from '../../src/flatbed/kernel.js';
import { defaultRecipe, applyChassis } from './oldmount.mjs'; // v0.56.0: recorded on rail saddles
import { setId } from '../../src/flatbed/export.js';

let bad = 0;
const eq = (name, got, want, tol = 0.05) => { const ok = typeof want === 'number' ? Math.abs(got - want) <= tol : got === want; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${typeof got === 'number' ? got.toFixed(2) : got} (want ${typeof want === 'number' ? want : want})`); };
const reported = () => normalizeRecipe(JSON.parse(fs.readFileSync(new URL('./fixtures/work-flatbed-313-cage.recipe.json', import.meta.url), 'utf8')));
const adj = (o) => ({ mode: 'inline', fwd: 1, aft: 1, pitchX: 5, rows: 2, pitchZ: 5, shims: true, ...o });
const checkIds = (m) => new Set(m.checks.map((c) => c.id));

// 1. off: the default set ID and geometry are unchanged (baseline.mjs covers the meshes)
{ const a = defaultRecipe(), b = defaultRecipe(); b.mnt.adj.fwd = 3; eq('adj off: set ID ignores the (unused) adj block', setId(a) === setId(b) ? 1 : 0, 1, 0); }

// 2. reported truck, in line 2 forward + 2 back at 5 mm: saddle 29.4 long, 5 positions, watertight
{
  const r = reported(); r.mnt.adj = adj({ fwd: 2, aft: 2 }); r.cab.gap = 12;
  const ctx = derive(r);
  eq('in line 2+2 @5: saddle length', ctx.mnt.lenEff, 29.4);
  eq('in line 2+2 @5: positions per rail', ctx.adj.n, 5, 0);
  const m = buildModel(r, { clearance: false }), s1 = m.parts.find((p) => p.name === 'saddle_1');
  eq('in line: saddle_1 watertight', s1 && s1.watertight ? 1 : 0, 1, 0);
  eq('in line: saddle_1 printed length', s1.props.bbox.mx[0] - s1.props.bbox.mn[0], 29.4, 0.1);
  eq('in line: no lift shims', m.parts.some((p) => p.name.startsWith('shim_')) ? 1 : 0, 0, 0);
}
// 3. grid 5 × 2 at 5 mm: cheek bottom at 55 − 5 − 1.7 − 3 = 45.3, one shim part
{
  const r = reported(); r.mnt.adj = adj({ mode: 'grid', fwd: 1, aft: 1, rows: 2 }); const ctx = derive(r);
  eq('grid: cheek bottom z', ctx.mnt.cheekBot, 45.3);
  const m = buildModel(r, { clearance: false });
  eq('grid: shim_1 exists and is watertight', (m.parts.find((p) => p.name === 'shim_1') || {}).watertight ? 1 : 0, 1, 0);
  eq('grid: every part watertight', m.parts.every((p) => p.watertight) ? 1 : 0, 1, 0);
  const r2 = reported(); r2.mnt.adj = adj({ mode: 'grid', shims: false }); const m2 = buildModel(r2, { clearance: false });
  eq('grid without shims: warned, no shim parts', checkIds(m2).has('adjShims') && !m2.parts.some((p) => p.name.startsWith('shim_')) ? 1 : 0, 1, 0);
}
// 4. a back-only pattern adds holes ahead of the nominal one, so the saddle grows forward only
{ const r = reported(); r.mnt.adj = adj({ fwd: 0, aft: 2 }); const c = derive(r).mnt; eq('back only: saddle front', c.x1, 14.7); eq('back only: saddle rear unchanged', c.x0, -7); }
// 5. the cab: 2 forward steps of 5 mm with a 5 mm gap is flagged, 1 isn't
{
  const r = reported(); r.mnt.adj = adj({ fwd: 2, aft: 0 }); eq('2 forward steps, 5 mm gap: adjCab', checkIds(buildModel(r, { clearance: false })).has('adjCab') ? 1 : 0, 1, 0);
  const r1 = reported(); r1.mnt.adj = adj({ fwd: 1, aft: 0 }); eq('1 forward step, 5 mm gap: no adjCab', checkIds(buildModel(r1, { clearance: false })).has('adjCab') ? 1 : 0, 0, 0);
}
// 6. the wheel cut-outs cover every position: the zone grows by the whole range
{
  const r0 = defaultRecipe(), r = defaultRecipe(); r.mnt.adj = adj({ fwd: 1, aft: 2 });
  const z0 = derive(r0).zones[0], z = derive(r).zones[0];
  eq('zone front grows by the back steps (the bed back = the tire forward)', z.x1 - z0.x1, 10, 0.2);
  eq('zone rear grows by the forward step, or stops at the deck end', z.x0 <= z0.x0 - 0.01 || z0.x0 <= derive(r0).deck.xR - 0.5 ? 1 : 0, 1, 0);
  eq('bed → tire metric still uses the nominal position', buildModel(r, { clearance: false }).metrics.wheelPos.tireF, buildModel(r0, { clearance: false }).metrics.wheelPos.tireF, 1e-6);
}
// 7. step below the minimum is raised (hole + 3 lines)
{ const r = reported(); r.mnt.adj = adj({ pitchX: 2 }); const c = derive(r); eq('step raised to 4.6', c.adj.pitchX, 4.6); }
// 8. rail holes: the station goes where a bracket hole lines up, nearest the nominal
{
  const r = reported(); r.rail.holes = [146, 70]; r.mnt.adj = adj({ fwd: 2, aft: 2 }); r.cab.gap = 12; const c = derive(r);
  eq('station 1 sits 1 mm off the nominal (hole at 146, bracket hole 5 mm forward)', c.mnt.stations[0] + c.wb, 141, 1e-6);
  eq('station 1 uses the hole 5 mm ahead of nominal', c.mnt.use[0].dx, 5, 1e-6);
}
// 9. between-rail tabs on the tab frames: grown, watertight, pilots in every position (v0.6.4: cross brace removed)
for (const [pre, style] of [['fp71l', 'inboard'], ['fp73', 'inboard']]) for (const mode of ['inline', 'grid']) {
  const r = defaultRecipe(); applyChassis(r, pre, { bed: true }); r.mnt.style = style; r.mnt.adj = adj({ mode, fwd: 1, aft: 1 }); r.cab.gap = 8;
  const m = buildModel(r, { clearance: false }), t = m.ctx.tab;
  eq(`${pre} ${style} ${mode}: all parts watertight`, m.parts.every((p) => p.watertight) ? 1 : 0, 1, 0);
  eq(`${pre} ${style} ${mode}: no bad check`, m.checks.some((c) => c.level === 'bad' && !/^tabSpan$/.test(c.id)) ? 0 : 1, 1, 0);
  eq(`${pre} tabs ${mode}: blocks hold every pilot`, t.blocks.every((b) => b[1] - b[0] >= 10 + 2.6 + 2.4 - 1e-6) ? 1 : 0, 1, 0);
  if (mode === 'grid') eq(`${pre} ${style} grid: shims`, m.parts.some((p) => p.name === 'shim_1') ? 1 : 0, 1, 0);
}
// 10. the cage foot-site map sees the grown saddle
{
  const r = defaultRecipe(); r.mnt.adj = adj({ fwd: 2, aft: 2 }); r.cab.gap = 12; r.cage.on = true; const c = derive(r), X = c.mnt.stations[0];
  const f = c.cage.map.faults(X + c.mnt.x1 - 1, 0, 3);
  eq('foot over the grown part of a saddle is a fault', f.some((q) => /saddle/.test(q.what || q.msg || '')) ? 1 : 0, 1, 0);
}
// 11. round trips: recipe JSON and the vehicle profile
{
  const r = reported(); r.mnt.adj = adj({ mode: 'grid', fwd: 0, aft: 3, pitchZ: 6 });
  const back = normalizeRecipe(JSON.parse(JSON.stringify(r)));
  eq('recipe JSON keeps adj', JSON.stringify(back.mnt.adj) === JSON.stringify(r.mnt.adj) ? 1 : 0, 1, 0);
  const pf = toVehicleProfile(r, null, null), r2 = fromVehicleProfile(pf, defaultRecipe());
  eq('vehicle profile keeps adj', JSON.stringify(r2.mnt.adj) === JSON.stringify(r.mnt.adj) ? 1 : 0, 1, 0);
}
console.log(bad ? `${bad} adjustable-hole checks FAILED` : 'all adjustable-hole checks pass');
process.exit(bad ? 1 : 0);
