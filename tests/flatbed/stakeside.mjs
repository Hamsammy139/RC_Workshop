// v0.37.0 (Stake_Body_One_Piece_Sides_Spec.md): the stake body's one-piece sides: no gap over the wheel, no thin film over the
// tub, no loose bits, one print when it can be; Sections and saved designs as before. Run: node tests/flatbed/stakeside.mjs
import fs from 'fs';
import { buildModel } from '../../src/flatbed/assemble.js';
import { defaultRecipe, normalizeRecipe, applyStyle, applyChassis } from '../../src/flatbed/kernel.js';
import { setId } from '../../src/flatbed/export.js';
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
const saved = JSON.parse(fs.readFileSync(new URL('./fixtures/stake-side-design.json', import.meta.url), 'utf8'));
const put = (r, set) => { for (const [k, v] of Object.entries(set)) { const ks = k.split('.'), last = ks.pop(); ks.reduce((a, q) => a[q], r)[last] = v; } return normalizeRecipe(r); };
const design = (set = {}) => put(JSON.parse(JSON.stringify(saved.design)), set);
const ONE = { 'stakeBody.sides': 'one' };
const build = (r) => buildModel(r, { clearance: false, texture: false });
const sides = (m) => m.parts.filter((p) => p.part.startsWith('stake_'));
const has = (m, id) => m.checks.find((c) => c.id === id);
// the bounding boxes of a mesh's separate bodies
function bodies(m) {
  const id = new Map(), par = [], pts = [], v = [];
  const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  for (let i = 0; i < m.pos.length; i += 3) { const q = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], k = q.map((x) => x.toFixed(3)).join(); if (!id.has(k)) { id.set(k, par.length); par.push(par.length); pts.push(q); } v.push(id.get(k)); }
  for (let i = 0; i < m.idx.length; i += 3) { par[find(v[m.idx[i]])] = find(v[m.idx[i + 1]]); par[find(v[m.idx[i + 1]])] = find(v[m.idx[i + 2]]); }
  return new Set(v.map(find)).size;
}
// how much of a side's slat plane is solid along z at one x (crossings of the outer face's triangles, sampled mid-slat)
function heights(mesh, x, y) {
  const zs = [];
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const t = [0, 1, 2].map((k) => { const j = mesh.idx[i + k] * 3; return [mesh.pos[j], mesh.pos[j + 1], mesh.pos[j + 2]]; });
    const s = (a, b) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]), a = s(t[0], t[1]), b = s(t[1], t[2]), c = s(t[2], t[0]), n = a + b + c;
    if (Math.abs(n) < 1e-9 || !((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0))) continue;
    zs.push((b * t[0][2] + c * t[1][2] + a * t[2][2]) / n);
  }
  zs.sort((p, q) => p - q);
  const out = []; for (let i = 0; i + 1 < zs.length; i += 2) out.push([zs[i], zs[i + 1]]);
  return out;
}

// 1. The saved design: Sections as before
{ const r = design(), m = build(r); ok(r.stakeBody.sides === 'sections' && setId(r) === saved.tag, `an older design opens as Sections with its tag (${setId(r)})`); ok(sides(m).length === 4, `… in four parts (${sides(m).length})`); }

// 2. One piece
{
  const r = design(ONE), m = build(r), q = sides(m); ok(setId(r) !== saved.tag, 'one piece has its own tag');
  ok(q.length === 2 && !has(m, 'split_stake_L') && !has(m, 'stakeOne'), `one part per side (${q.map((p) => p.name)})`);
  for (const p of q) {
    ok(p.watertight && bodies(p.mesh) === 1, `${p.name}: one closed solid`);
    ok(p.printSize[0] <= 252 && p.printSize[0] > 251, `${p.name}: trimmed to the bed (${p.printSize[0].toFixed(2)})`);
    const b = p.props.bbox, s = p.name.endsWith('L') ? 1 : -1, y = s > 0 ? b.mx[1] - 1.013 : b.mn[1] + 1.013; let whole = true, least = 99;
    for (let x = b.mn[0] + 0.317; x < b.mx[0]; x += 0.731) { const h = heights(p.mesh, x, y), top = h[h.length - 1]; if (!top || Math.abs(top[1] - b.mx[2]) > 0.01 || top[1] - top[0] < 4) whole = false; for (const [a, c] of h) if (c < b.mx[2] - 1) least = Math.min(least, c - a); }
    ok(whole, `${p.name}: the top slat runs unbroken end to end`);
    ok(least >= 1.9, `${p.name}: no slat thinner than 2 mm over the tub (${least.toFixed(2)})`);
  }
  const w = build(design({ ...ONE, 'weld.on': true })); ok(sides(w).every((p) => p.watertight && p.weldTris > 0), 'closed with weld beads on');
}

// 3. Too low to pass over the wheel: sections, and the message; its own number is enough
{
  const m = build(design({ ...ONE, 'stakeBody.h': 70 })), c = has(m, 'stakeOne'), need = c && +/height of (\d+) mm/.exec(c.msg)[1];
  ok(c && c.level === 'info' && sides(m).length === 4, '70 mm sides: sections, with the message'); ok(need === 82, `… needs 82 mm (${need})`);
  const n = build(design({ ...ONE, 'stakeBody.h': need })); ok(!has(n, 'stakeOne') && sides(n).length === 2, `… and ${need} mm is one piece`);
}

// 4. Too long for the bed: two halves that meet at a pocket stake
{
  const m = build(design({ ...ONE, 'deck.rearOH': 130 })), q = sides(m).filter((p) => p.part === 'stake_L');
  ok(q.length === 2 && q.every((p) => p.watertight && bodies(p.mesh) === 1), 'a 130 mm overhang: two closed halves');
  const at = q[0].cuts[0].at; ok(m.anchors.pockets.some((p) => p.s > 0 && Math.abs(p.x - at) < 1e-6), `… cut at a pocket stake (${at.toFixed(2)})`);
}

// 5. A stake behind the wheel, and the slats clear of the gate posts
{
  const r = applyStyle(defaultRecipe(), 'stake').recipe; applyChassis(r, '290', {}); const m = build(put(r, { ...ONE, 'deck.rearOH': 100, 'stakeBody.rear': 'gates', 'rack.on': false }));
  const tub = m.anchors.tubs.find((t) => t.side > 0), post = m.parts.find((p) => p.name === 'rear_post_L'), side = sides(m).find((p) => p.part === 'stake_L');
  ok(m.anchors.pockets.some((p) => p.s > 0 && p.x < tub.x0), 'a pocket behind the wheel'); ok(side.props.bbox.mn[0] > post.props.bbox.mx[0], 'the slats stop short of the gate post');
}

// 5b. Edge cases found in review
const card = (wb, set) => { const r = applyStyle(defaultRecipe(), 'stake').recipe; applyChassis(r, wb, {}); return put(r, set); };
const left = (m) => sides(m).filter((p) => p.part === 'stake_L'), len = (m) => left(m)[0].props.bbox.mx[0] - left(m)[0].props.bbox.mn[0];
{ const w = build(design({ ...ONE, 'weld.on': true })); ok(!has(w, 'bedFit_stake_L') && left(w)[0].printSize[0] <= 252, `weld beads don't push a trimmed side off the bed (${left(w)[0].printSize[0].toFixed(1)})`); }
{ const a = build(card('313', { 'clr.tubShape': 'box', 'stakeBody.h': 70 })), b = build(card('313', { 'clr.tubShape': 'box', 'stakeBody.h': 80 })); ok(has(a, 'stakeOne') && !has(b, 'stakeOne') && len(b) > 200, `low sides on a box tub: the message, or a side over the wheel (${len(b).toFixed(1)})`); }
{ const m = build(card('313', { 'deck.rearOH': 130, 'print.printer': 'S1' })), q = left(m), at = q[0].cuts[0].at, pk = m.anchors.pockets.filter((p) => p.s > 0); ok(q.length === 2 && q.every((p) => bodies(p.mesh) === 1) && pk.some((p) => p.x < at) && pk.some((p) => p.x > at), 'no pocket in reach: cut at a stake on the tub, each half with its own pocket'); }
for (const [wb, oh, pitch, rear] of [['330', 95, 30, 'none'], ['330', 94, 30, 'gates'], ['313', 121, 25, 'none']]) {
  const m = build(card(wb, { 'deck.rearOH': oh, 'frm.xmemPitch': pitch, 'deck.cornerR': 10, 'rack.on': false, 'stakeBody.rear': rear })), x = m.anchors.pockets.filter((p) => p.s > 0).map((p) => p.x).sort((p, q) => p - q), t = m.anchors.tubs.find((q) => q.side > 0);
  ok(x[0] < t.x0 && x.every((v, i) => !i || v - x[i - 1] > 10), `${wb} / ${oh}: one stake behind the wheel, none doubled (${x.map((v) => v.toFixed(1))})`);
}
{
  const m = build(card('313', { 'clr.mode': 'flat', 'deck.rearOH': 100 })), z = m.ctx.zones.find((q) => q.side > 0), p = left(m)[0], y = p.props.bbox.mx[1] - 1.013, low = [];
  for (let x = z.x0 + 1; x < z.x1; x += 3) for (const [a] of heights(p.mesh, x, y)) if (a < z.zTop) low.push(x);
  ok(left(m).length === 1 && len(m) > 220 && !low.length, `a flat deck's wheel cut-out: one side across it, clear of the tire's sweep (${len(m).toFixed(1)}, ${low.length})`);
}

// 6. A sweep: closed, in one body, and on the bed (a side that fell back to Sections is as before)
let n = 0, bad = [];
for (const wb of ['290', '313', '330']) for (const oh of [40, 75, 100, 130]) for (const tub of ['round', 'box']) {
  const printer = n % 2 ? 'S1' : 'P2S', slats = n % 3 + 3, h = n % 4 === 3 ? 60 : null, rear = n % 5 < 2 ? 'gates' : 'none';
  const r = applyStyle(defaultRecipe(), 'stake').recipe; applyChassis(r, wb, {});
  const m = build(put(r, { 'deck.rearOH': oh, 'clr.tubShape': tub, 'print.printer': printer, 'stakeBody.slats': slats, 'stakeBody.h': h, 'stakeBody.rear': rear, 'rack.on': n % 2 === 0 })), low = has(m, 'stakeOne') || has(m, 'stakeLong'); n++;
  for (const p of sides(m)) if (!p.watertight || has(m, 'bedFit_' + p.part) || (!low && bodies(p.mesh) !== 1)) bad.push(`${wb}/${oh}/${tub}/${printer}/${slats}/${h}/${rear} ${p.name}`);
}
ok(!bad.length, `sweep of ${n}: ${bad.join('; ')}`);

console.log(`stakeside: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
