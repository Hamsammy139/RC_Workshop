// v0.20.0 (Service_Body_Enclosed_Tailgate_Ladder_Spec.md §3.4, §3.5, §5): the tailgate's height and thickness and the ladder
// rack's rear crossbar. Run: node tests/flatbed/svcgate.mjs
import fs from 'fs';
import { buildModel } from '../../src/flatbed/assemble.js';
import { applyStyle, normalizeRecipe } from '../../src/flatbed/kernel.js';
import { defaultRecipe } from './oldmount.mjs'; // v0.56.0: recorded on rail saddles
import { setId } from '../../src/flatbed/export.js';
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
function hashMesh(m) { let h = 2166136261 >>> 0; const mix = (v) => { h ^= v; h = Math.imul(h, 16777619) >>> 0; };
  for (let i = 0; i < m.pos.length; i++) mix(Math.round(m.pos[i] * 1000) | 0); for (let i = 0; i < m.idx.length; i++) mix(m.idx[i]); return h.toString(16) + ':' + m.idx.length / 3; }
const build = (r) => buildModel(r, { clearance: false, fullWelds: true });
const part = (m, n) => m.parts.find((p) => p.name === n);
// v0.36.1: the Service body card starts at 75 mm with no ladder rack; the recorded v0.19.0 design had 40 and the rack
const svc = () => { const r = applyStyle(defaultRecipe(), 'service').recipe; r.deck.rearOH = 40; r.ladder.on = true; return r; };
const R = {
  service: svc,
  serviceOverCab: () => { const r = svc(); r.ladder.overCab = true; r.deck.surface = 'planks'; return r; },
  serviceNoGate: () => { const r = svc(); r.svc.tailgate = false; r.deck.detailScale = 1; return r; },
  serviceDs15: () => { const r = svc(); r.deck.detailScale = 1.5; r.deck.rearOH = 120; return r; },
  flatbedLadder: () => { const r = defaultRecipe(); r.ladder.on = true; return r; },
};

// 1. Same as v0.19.0: every part but the ladder rack's (v0.36.0: and the headache rack, whose bars moved to its front face; rackflat.mjs checks it), the set IDs, the checks
const old = JSON.parse(fs.readFileSync(new URL('./fixtures/service-ladder-v0.19.0.json', import.meta.url), 'utf8')).recipes;
for (const [k, mk] of Object.entries(R)) {
  const r = mk(), m = build(r), o = old[k];
  ok(setId(r) === o.id, `${k}: set ID ${setId(r)} = v0.19.0's ${o.id}`);
  const cur = Object.fromEntries(m.parts.map((p) => [p.name, hashMesh(p.mesh)]));
  const isLadder = (n) => n.startsWith('ladder');
  const diff = [...new Set([...Object.keys(o.parts), ...Object.keys(cur)])].filter((n) => !isLadder(n) && n !== 'rack' && o.parts[n] !== cur[n]);
  ok(diff.length === 0, `${k}: every part but the ladder rack's and the headache rack as v0.19.0 (${diff.join(', ')})`);
  ok(!cur.ladder_bar, `${k}: no separate rear bar with the default (fixed) crossbar`);
  const ids = (l) => l.filter((id) => !/^(split_|bedFit)/.test(id)).sort().join(','); // v0.45.0: nothing is split, so those notes are gone
  ok(ids(m.checks.map((c) => c.id)) === ids(o.checks.split(',')), `${k}: the same checks as v0.19.0`);
  ok(m.parts.every((p) => p.watertight && p.props.volume > 0), `${k}: every part closed`);
}

// 2. The rear crossbar: between the rails, level with them (spec §3.5)
for (const k of ['service', 'flatbedLadder', 'serviceDs15']) {
  const mk = R[k], variant = (bar) => { const r = mk(); r.ladder.rearBar = bar; return build(r); };
  const mF = variant('fixed'), mN = variant('none'), mR = variant('removable');
  const lad = (m) => m.parts.filter((p) => p.name.startsWith('ladder') && p.name !== 'ladder_bar');
  const bb = (ps) => ps.reduce((a, p) => { const b = p.props.bbox; for (let i = 0; i < 3; i++) { a.mn[i] = Math.min(a.mn[i], b.mn[i]); a.mx[i] = Math.max(a.mx[i], b.mx[i]); } return a; }, { mn: [1e9, 1e9, 1e9], mx: [-1e9, -1e9, -1e9] });
  const feat = (m) => m.features.find((f) => f.name === 'ladder rack');
  const bF = bb(lad(mF)), bN = bb(lad(mN));
  for (let i = 0; i < 3; i++) ok(near(bF.mn[i], bN.mn[i], 1e-6) && near(bF.mx[i], bN.mx[i], 1e-6), `${k}: the fixed bar stays inside the rails' outline (axis ${'xyz'[i]})`);
  const zT = bN.mx[2];
  const f = feat(mN), fb = f && f.bb;
  ok(fb && near(fb[5], zT, 1e-6), `${k}: the rack's feature box stops at the rail tops`);
  const vF = lad(mF).reduce((s, p) => s + p.props.volume, 0), vN = lad(mN).reduce((s, p) => s + p.props.volume, 0);
  ok(vF > vN, `${k}: the fixed bar adds volume to the rack (${(vF - vN).toFixed(1)} mm³)`);
  ok(!part(mF, 'ladder_bar') && !part(mN, 'ladder_bar'), `${k}: fixed and none have no separate bar`);
  ok(mN.checks.some((c) => c.id === 'ladderNoRear') && !mF.checks.some((c) => c.id === 'ladderNoRear'), `${k}: "no rear crossbar" says so only for None`);
  { const welded = (bar) => { const r = mk(); r.ladder.rearBar = bar; r.weld.on = true; return build(r).seams.filter((s) => /^ladder\.bar/.test(s.id)).length; };
    ok(welded('fixed') === welded('none') + 2, `${k}: the fixed bar is welded to both rails`); }
  const bar = part(mR, 'ladder_bar');
  ok(!!bar, `${k}: removable gives its own rear bar`);
  if (bar) {
    const b = bar.props.bbox, rk = bb(lad(mR));
    ok(b.mx[2] <= zT + 1e-6, `${k}: the removable bar is no higher than the rails (${(b.mx[2] - zT).toFixed(3)})`);
    ok(b.mn[1] > rk.mn[1] && b.mx[1] < rk.mx[1], `${k}: the removable bar ends inside the rails (it doesn't lie across them)`);
    ok(near(b.mn[0], bN.mn[0], 1e-6), `${k}: the removable bar sits at the rails' rear end`);
    ok(bar.watertight && bar.props.volume > 0 && lad(mR).every((p) => p.watertight), `${k}: the removable bar and the slotted rack are closed`);
    ok(lad(mR).reduce((s, p) => s + p.props.volume, 0) < vN, `${k}: the rails have slots for the bar`);
  }
  for (const m of [mF, mN, mR]) ok(m.parts.every((p) => p.watertight), `${k}: every part closed (${m === mF ? 'fixed' : m === mN ? 'none' : 'removable'})`);
}

// 3. The tailgate's height and thickness (spec §3.4)
{
  const r0 = svc(), m0 = build(r0), g0 = m0.ctx.svc.gate, gate0 = part(m0, 'tailgate'), floor = m0.ctx.deck.topZ;
  ok(!g0.typed && near(gate0.props.bbox.mx[2] - floor, g0.autoTop, 1e-6), `Auto: the gate's top is ${g0.autoTop.toFixed(2)} above the floor`);
  for (const H of [12, 20, g0.room - 0.5, g0.room + 10]) {
    const r = svc(); r.svc.gateH = +H.toFixed(1); const m = build(r), g = m.ctx.svc.gate, p = part(m, 'tailgate');
    ok(near(p.props.bbox.mx[2] - floor, +H.toFixed(1), 1e-6), `typed ${H.toFixed(1)}: the gate's top is ${(p.props.bbox.mx[2] - floor).toFixed(3)} above the floor`);
    ok(p.watertight && p.props.volume > 0, `typed ${H.toFixed(1)}: the gate is closed`);
    ok(m.checks.some((c) => c.id === 'svcGateOver') === (+H.toFixed(1) > g.room + 0.05), `typed ${H.toFixed(1)}: "above the compartment tops" only when it is`);
    ok(setId(r) !== setId(r0), `typed ${H.toFixed(1)}: a new set ID`);
  }
  { const r = svc(); r.svc.gateH = 1; const g = build(r).ctx.svc.gate; ok(near(g.top, g.min) && g.min >= 4 && g.min >= g.base + 2 - 1e-9, `typed 1: held to the minimum ${g.min}`); }
  { const r = svc(); r.svc.gateH = 999; const m = build(r), g = m.ctx.svc.gate; ok(near(g.top, g.room + 20) && m.checks.some((c) => c.id === 'svcGateClamp'), `typed 999: held to 20 above the tops (${g.max.toFixed(1)}), with a note`); }
  { const r = svc(); r.svc.gateH = g0.room + 10; const m = build(r), c = m.checks.find((q) => q.id === 'svcGateOver');
    ok(c && c.fix && near(c.fix.set['svc.gateH'], +(g0.room - 0.5).toFixed(1)), 'the "above the tops" fix makes it flush');
    if (c) { const r2 = svc(); r2.svc.gateH = c.fix.set['svc.gateH']; ok(!build(r2).checks.some((q) => q.id === 'svcGateOver'), 'after the fix, no "above the tops"'); } }
  // thickness
  { const r = svc(); r.svc.gateT = 3; const m = build(r), p = part(m, 'tailgate'), g = m.ctx.svc.gate;
    ok(near(g.T, 3) && p.props.volume > gate0.props.volume, 'typed thickness 3: a thicker gate'); ok(p.watertight, 'thickness 3: closed'); }
  { const r = svc(); r.svc.gateT = 9; const m = build(r), g = m.ctx.svc.gate; ok(g.T <= 2 * g.rK - 0.4 + 1e-9 && m.checks.some((c) => c.id === 'svcGateTClamp'), `thickness 9: held to ${g.T.toFixed(2)} (inside the knuckles)`); }
  { const r = svc(); r.svc.gateH = +(g0.room - 0.5).toFixed(1); r.deck.detailScale = 1; const m = build(r), c = m.checks.find((q) => q.id === 'svcGateThin');
    ok(!!c && c.fix && c.fix.set['svc.gateT'] > m.ctx.svc.gate.T, 'a tall, thin gate gets "Thicken to …"');
    if (c) { const r2 = JSON.parse(JSON.stringify(r)); r2.svc.gateT = c.fix.set['svc.gateT']; ok(!build(r2).checks.some((q) => q.id === 'svcGateThin'), 'after Thicken, no "may flex"'); } }
  { const r = svc(); r.svc.gateH = g0.room + 15; r.deck.detailScale = 0.8; const m = build(r), c = m.checks.find((q) => q.id === 'svcGateThin'), g = m.ctx.svc.gate;
    ok(!!c && c.fix && c.fix.set['svc.gateT'] <= g.tMax + 1e-9 && /hinge allows/.test(c.msg), 'past what the hinge allows: thicken to the most it takes, and say so'); }
  ok(!m0.checks.some((c) => /^svcGate/.test(c.id)), 'Auto: no tailgate notes');
  // recipes without the new keys open at their defaults
  const bare = svc(); delete bare.svc.gateH; delete bare.svc.gateT; delete bare.ladder.rearBar;
  const n = normalizeRecipe(JSON.parse(JSON.stringify(bare)));
  ok(n.svc.gateH === null && n.svc.gateT === null && n.ladder.rearBar === 'fixed', 'an older recipe opens with Auto gate and the fixed crossbar');
  ok(setId(n) === setId(r0), 'and keeps its set ID');
}

// 4. Random service bodies: every rear-bar choice and gate height builds closed
{
  let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const N = +(process.argv[2] || 12);
  for (let i = 0; i < N; i++) {
    const r = svc();
    r.veh.wb = 280 + Math.round(rnd() * 60); r.deck.w = 170 + Math.round(rnd() * 50); r.deck.rearOH = 30 + Math.round(rnd() * 90); r.deck.detailScale = 0.7 + Math.round(rnd() * 16) * 0.05;
    r.ladder.rearBar = ['fixed', 'removable', 'none'][i % 3]; r.ladder.overCab = rnd() < 0.3; if (rnd() < 0.3) r.ladder.tube = 2.4 + Math.round(rnd() * 50) / 10;
    if (rnd() < 0.7) r.svc.gateH = 6 + Math.round(rnd() * 600) / 10; if (rnd() < 0.4) r.svc.gateT = 1.2 + Math.round(rnd() * 30) / 10;
    let m; try { m = build(r); } catch (e) { ok(false, `#${i}: build threw ${e.message}`); continue; }
    const bad = m.parts.filter((p) => !p.watertight || p.props.volume <= 0).map((p) => p.name);
    ok(bad.length === 0, `#${i} (${r.ladder.rearBar}, gate ${r.svc.gateH ?? 'auto'} × ${r.svc.gateT ?? 'auto'}): every part closed (${bad.join(', ')})`);
  }
}
console.log(`svcgate: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
