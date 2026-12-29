// v0.37.0 (Stake_Body_One_Piece_Sides_Spec.md): the stake body's one-piece sides: no gap over the wheel, no thin film over the
// tub, no loose bits, one print when it can be. v0.43.1: the same for Sections, no bare ends, and the sides screwed to the rear posts.
// v0.44.0: a side is never cut for the bed, the front panel, and the interlocks (section 7), the rear gates (section 8). Run: node tests/flatbed/stakeside.mjs
import fs from 'fs';
import { buildModel } from '../../src/flatbed/assemble.js';
import { defaultRecipe, normalizeRecipe, applyStyle, applyChassis } from '../../src/flatbed/kernel.js';
import { Solid } from '../../src/flatbed/csg.js';
import { meshProps } from '../../src/flatbed/csg.js';
import { setId } from '../../src/flatbed/export.js';
import { hingeR } from '../../src/flatbed/shapes.js';
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
const saved = JSON.parse(fs.readFileSync(new URL('./fixtures/stake-side-design.json', import.meta.url), 'utf8'));
const big = (m, label) => m.checks.find((c) => c.id === 'bedFit' && c.msg.includes(label)); // v0.45.0: one note lists every part larger than the bed
const put = (r, set) => { for (const [k, v] of Object.entries(set)) { const ks = k.split('.'), last = ks.pop(); ks.reduce((a, q) => a[q], r)[last] = v; } return normalizeRecipe(r); };
const design = (set = {}) => put(JSON.parse(JSON.stringify(saved.design)), set);
const ONE = { 'stakeBody.sides': 'one' };
const build = (r) => buildModel(r, { clearance: false, texture: false });
const sides = (m) => m.parts.filter((p) => /^stake_[LR]/.test(p.part));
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

// 1. The saved design: still Sections
{ const r = design(), m = build(r); ok(r.stakeBody.sides === 'sections' && setId(r) === saved.tag, `an older design opens as Sections with its tag (${setId(r)})`); ok(sides(m).length === 4, `… in four parts (${sides(m).length})`); }

// 2. One piece
{
  const r = design(ONE), m = build(r), q = sides(m); ok(setId(r) !== saved.tag, 'one piece has its own tag');
  ok(q.length === 2 && !has(m, 'stakeOne'), `one part per side (${q.map((p) => p.name)})`);
  for (const p of q) {
    ok(p.watertight && bodies(p.mesh) === 1, `${p.name}: one closed solid`);
    ok(p.fits && p.printSize[0] <= 256 && p.printSize[0] > 251, `${p.name}: trimmed to the bed (${p.printSize[0].toFixed(2)})`);
    const b = p.props.bbox, s = p.name.endsWith('L') ? 1 : -1, y = s > 0 ? b.mx[1] - 1.013 : b.mn[1] + 1.013; let whole = true, least = 99;
    for (let x = b.mn[0] + 0.317; x < b.mx[0]; x += 0.731) { if (Math.abs(x - m.anchors.stakeFront.x - 1.25) < 1.3) continue; // (the front panel's screw)
      const h = heights(p.mesh, x, y), top = h[h.length - 1]; if (!top || Math.abs(top[1] - b.mx[2]) > 0.01 || top[1] - top[0] < 4) whole = false; for (const [a, c] of h) if (c < b.mx[2] - 1) least = Math.min(least, c - a); }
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

// 4. Longer than the bed: still one piece, with the note (v0.44.0)
for (const oh of [130, 150]) {
  const m = build(design({ ...ONE, 'deck.rearOH': oh })), q = sides(m), c = big(m, 'Stake side L');
  ok(q.length === 2 && q.every((p) => p.watertight && bodies(p.mesh) === 1 && p.printSize[0] > 256), `a ${oh} mm overhang: one piece a side (${q.map((p) => p.printSize[0].toFixed(0))})`);
  ok(c && c.level === 'info', '… with a note, not an error');
}

// 5. A stake behind the wheel, and the slats clear of the gate posts
{
  const r = applyStyle(defaultRecipe(), 'stake').recipe; applyChassis(r, '290', {}); const m = build(put(r, { ...ONE, 'deck.rearOH': 100, 'stakeBody.rear': 'gates', 'rack.on': false }));
  const tub = m.anchors.tubs.find((t) => t.side > 0), post = m.parts.find((p) => p.name === 'rear_post_L'), side = sides(m).find((p) => p.part === 'stake_L');
  ok(m.anchors.pockets.some((p) => p.s > 0 && p.x < tub.x0), 'a pocket behind the wheel'); ok(Math.abs(side.props.bbox.mn[0] - post.props.bbox.mn[0]) < 0.01, 'v0.43.1: the slats run on over the rear post');
}

// 5b. Edge cases found in review
const card = (wb, set) => { const r = applyStyle(defaultRecipe(), 'stake').recipe; applyChassis(r, wb, {}); return put(r, set); };
const left = (m) => sides(m).filter((p) => p.part === 'stake_L'), len = (m) => left(m)[0].props.bbox.mx[0] - left(m)[0].props.bbox.mn[0];
{ const w = build(design({ ...ONE, 'weld.on': true })); ok(!big(w, 'Stake side L') && left(w)[0].printSize[0] <= 256, `weld beads don't push a trimmed side off the bed (${left(w)[0].printSize[0].toFixed(1)})`); }
{ const a = build(card('313', { 'clr.tubShape': 'box', 'stakeBody.h': 70 })), b = build(card('313', { 'clr.tubShape': 'box', 'stakeBody.h': 90 })); ok(has(a, 'stakeOne') && !has(b, 'stakeOne') && len(b) > 200, `low sides on a box tub: the message, or a side over the wheel (${len(b).toFixed(1)})`); }
{ const m = build(card('313', { 'deck.rearOH': 130, 'print.printer': 'S1' })), q = left(m); ok(q.length === 1 && bodies(q[0].mesh) === 1 && big(m, 'Stake side L'), 'a small bed: the same side, with the note'); }
for (const [wb, oh, pitch, rear] of [['330', 95, 30, 'none'], ['330', 94, 30, 'gates'], ['313', 121, 25, 'none']]) {
  const m = build(card(wb, { 'deck.rearOH': oh, 'frm.xmemPitch': pitch, 'deck.cornerR': 10, 'rack.on': false, 'stakeBody.rear': rear })), x = m.anchors.pockets.filter((p) => p.s > 0).map((p) => p.x).sort((p, q) => p - q), t = m.anchors.tubs.find((q) => q.side > 0);
  ok(x[0] < t.x0 && x.every((v, i) => !i || v - x[i - 1] > 10), `${wb} / ${oh}: one stake behind the wheel, none doubled (${x.map((v) => v.toFixed(1))})`);
}
{
  const m = build(card('313', { 'clr.mode': 'flat', 'deck.rearOH': 100 })), z = m.ctx.zones.find((q) => q.side > 0), p = left(m)[0], y = p.props.bbox.mx[1] - 1.013, low = [];
  for (let x = z.x0 + 1; x < z.x1; x += 3) for (const [a] of heights(p.mesh, x, y)) if (a < z.zTop) low.push(x);
  ok(left(m).length === 1 && len(m) > 220 && !low.length, `a flat deck's wheel cut-out: one side across it, clear of the tire's sweep (${len(m).toFixed(1)}, ${low.length})`);
}

// 5c. v0.43.1: two saved designs whose Sections left loose bits and gaps, and how the sides meet the rear posts
const gates = JSON.parse(fs.readFileSync(new URL('./fixtures/stake-gates-design.json', import.meta.url), 'utf8')).design;
for (const len of [null, 293]) for (const kind of ['sections', 'one']) {
  const m = build(put(JSON.parse(JSON.stringify(gates)), { 'deck.len': len, 'stakeBody.sides': kind })), d = m.ctx.deck, tag = `${len || 'auto'} long, ${kind}`;
  ok(sides(m).every((p) => p.watertight && bodies(p.mesh) === 1), `${tag}: every side is one closed solid`);
  for (const s of ['L', 'R']) {
    const q = sides(m).filter((p) => p.part.startsWith('stake_' + s)).sort((a, b) => a.props.bbox.mn[0] - b.props.bbox.mn[0]), at = (p) => p.props.bbox;
    const holes = q.flatMap((p) => [at(p).mn[0] - (p === q[0] ? d.xR : at(q[q.indexOf(p) - 1]).mx[0])]).concat(d.xF - at(q[q.length - 1]).mx[0]);
    ok(Math.max(...holes) < 1.1, `${tag}: side ${s} runs the length of the deck (${holes.map((v) => v.toFixed(2))})`);
    const post = m.parts.find((p) => p.name === 'rear_post_' + s), y = (mesh, xMax) => { let v = 1e9; for (let i = 0; i < mesh.pos.length; i += 3) if (mesh.pos[i] < xMax && Math.abs(mesh.pos[i] - xMax + 2.5) > 1.5) v = /* (not the tongue) */ Math.min(v, Math.abs(mesh.pos[i + 1])); return v; };
    const gap = y(q[0].mesh, at(post).mx[0]) - Math.max(Math.abs(at(post).mn[1]), Math.abs(at(post).mx[1])); ok(gap > 0.05 && gap < 0.3, `${tag}: the slats lie on post ${s} (${gap.toFixed(2)} apart)`);
  }
  const hs = m.anchors.stakeTies; ok([1, -1].every((s) => hs[s].length === 1 && m.anchors.stakeKeys[s].length >= 1) && m.bom.some((b) => b.size === 'M2' && b.qty === 2 && /rear posts/.test(b.what)), `${tag}: a screw and at least one tongue a side`);
}
{ const m = build(card('313', { 'stakeBody.rear': 'gates', 'deck.rearOH': 60 })); ok(has(m, 'stakeTie_tub') || m.anchors.stakeTies[1].length, 'a post beside the tub: the message'); }
// … and what the review found
{ const m = build(card('313', { 'stakeBody.rear': 'gates', 'rack.on': false, 'deck.rearOH': 85, 'weld.on': true })), post = m.parts.find((p) => p.name === 'rear_post_L').props.bbox, p = left(m)[0].mesh; let hit = 0; for (let i = 0; i < p.pos.length; i += 3) if (p.pos[i] < post.mx[0] && Math.abs(p.pos[i] - post.mx[0] + 2.5) > 1.5 && Math.abs(p.pos[i + 1]) < post.mx[1]) hit++; ok(!hit, `weld beads stay clear of the rear post (${hit})`); }
{ const set = { 'clr.mode': 'flat', 'stakeBody.sides': 'sections', 'rack.on': false, 'deck.len': 259.9 }, a = build(card('313', { ...set, 'stakeBody.rear': 'none' })), b = build(card('313', { ...set, 'stakeBody.rear': 'gates' })), x = (m) => m.anchors.pockets.map((p) => p.x); ok(x(a).length === x(b).length && x(a).every((v, i) => Math.abs(v - x(b)[i]) < 0.1), 'gates leave the deck its pockets'); }
for (const rear of ['gates', 'none']) { const m = build(card('313', { 'stakeBody.sides': 'sections', 'stakeBody.rear': rear, 'rack.on': false, 'deck.rearOH': 100 })), pk = m.anchors.pockets.filter((p) => p.s > 0); ok(left(m).every((p) => (rear === 'gates' && m.anchors.stakeTies[1].length && p === left(m).reduce((a, b) => (a.props.bbox.mn[0] < b.props.bbox.mn[0] ? a : b))) || pk.some((q) => q.x >= p.props.bbox.mn[0] - 0.1 && q.x <= p.props.bbox.mx[0] + 0.1)), `a long section, ${rear}: every piece has a pocket or the post (${left(m).map((p) => p.printSize[0].toFixed(0))})`); }
{ const m = build(card('313', { 'stakeBody.sides': 'sections', 'stakeBody.rear': 'gates', 'stakeBody.slats': 4, 'stakeBody.h': 30, 'rack.on': false, 'deck.rearOH': 100 })), t = m.anchors.tubs.find((q) => q.side > 0); ok(left(m).length === 0 && sides(m).filter((p) => p.name.startsWith('stake_L')).length === 2 && m.anchors.pockets.some((p) => p.s > 0 && p.x < t.x0), 'low sides: the stretch behind the wheel is a section with its own pocket'); }
{ const m = build(card('313', { 'stakeBody.rear': 'gates', 'mnt.fit': 1 })), z = m.anchors.stakeTies[1], p = m.parts.find((q) => q.name === 'rear_post_L'), b = p.props.bbox, xA = (b.mn[0] + b.mx[0]) / 2, rim = {};
  for (let i = 0; i < p.mesh.pos.length; i += 3) if (z.some((v) => Math.abs(Math.hypot(p.mesh.pos[i] - xA, p.mesh.pos[i + 2] - v) - 0.85) < 0.01)) { const y = p.mesh.pos[i + 1].toFixed(2); rim[y] = (rim[y] || 0) + 1; }
  const end = Math.min(...Object.keys(rim).filter((y) => rim[y] >= 16).map(Number)), wall = end - (m.ctx.deck.half - m.ctx.frm.perimT - 0.6 - 5); ok(z.length === 1 && wall > 0.7, `a loose fit still leaves a wall behind the screw (${wall.toFixed(2)})`); }

// 6. A sweep: closed, in one body, and on the bed (Sections too since v0.43.1)
let n = 0, bad = [];
for (const wb of ['290', '313', '330']) for (const oh of [40, 75, 100, 130]) for (const tub of ['round', 'box']) {
  const printer = n % 2 ? 'S1' : 'P2S', slats = n % 3 + 3, h = n % 4 === 3 ? 60 : null, rear = n % 5 < 2 ? 'gates' : 'none';
  const r = applyStyle(defaultRecipe(), 'stake').recipe; applyChassis(r, wb, {});
  const m = build(put(r, { 'deck.rearOH': oh, 'clr.tubShape': tub, 'print.printer': printer, 'stakeBody.slats': slats, 'stakeBody.h': h, 'stakeBody.rear': rear, 'rack.on': n % 2 === 0, 'stakeBody.sides': n % 5 > 2 ? 'sections' : 'one' })); n++;
  for (const p of sides(m)) if (!p.watertight || bodies(p.mesh) !== 1) bad.push(`${wb}/${oh}/${tub}/${printer}/${slats}/${h}/${rear} ${p.name}`);
}
ok(!bad.length, `sweep of ${n}: ${bad.join('; ')}`);

// 7. v0.44.0: the interlocks. Nothing overlaps, a side pushed 1 mm out or along runs into what holds it, and every joint slides on from above
const solid = (p) => { const m = p.plain, at = (i) => [0, 1, 2].map((k) => m.pos[m.idx[i] * 3 + k]), f = []; for (let i = 0; i < m.idx.length; i += 3) f.push([at(i), at(i + 1), at(i + 2)]); return Solid.fromFaces(f); };
const hit = (a, b, d = [0, 0, 0]) => { const s = a.translate(...d).intersect(b); return s.empty ? 0 : meshProps(s.toMesh()).volume; };
for (const [name, set, held] of [['a one-piece side', { 'deck.len': 200 }, true], ['his long deck', { 'deck.len': 293 }, true], ['a tight fit', { 'deck.len': 240, 'mnt.fit': 0.15 }, true], ['a loose fit', { 'deck.len': 240, 'mnt.fit': 0.5 }, true], ['sections', { 'deck.len': 293, 'stakeBody.sides': 'sections' }, true], ['a flat deck', { 'deck.len': 293, 'clr.mode': 'flat' }, true], ['with a rack', { 'rack.on': true }, false], ['front open', { 'stakeBody.front': 'none' }, false]]) {
  const m = build(put(JSON.parse(JSON.stringify(gates)), { 'stakeBody.sides': 'one', ...set })), ps = m.parts.filter((p) => p.group === 'stakes' || p.part === 'deck' || p.part === 'rack'), sol = ps.map(solid), by = (n) => sol[ps.findIndex((p) => p.name === n)], over = [];
  for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { const pr = ps[i].name + ps[j].name; if (/gate_/.test(pr) && /rear_post/.test(pr)) continue; const v = hit(sol[i], sol[j]); if (v > 0.02) over.push(`${ps[i].name} + ${ps[j].name} ${v.toFixed(2)}`); }
  ok(!over.length, `${name}: no parts overlap (${over})`); ok(!!by('stake_front') === held, `${name}: front panel ${held ? 'on' : 'off'}`);
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R', q = ps.filter((p) => p.part.startsWith('stake_' + L)).sort((a, b) => a.props.bbox.mn[0] - b.props.bbox.mn[0]).map((p) => by(p.name)), joints = [['rear post', q[0], by('rear_post_' + L)]];
    if (held) joints.push(['front panel', q[q.length - 1], by('stake_front')]);
    for (const [what, side, other] of joints) {
      for (const [way, d] of [['out', [0, s, 0]], ['forward', [1, 0, 0]], ['back', [-1, 0, 0]]]) ok(hit(side, other, d) > 0.1, `${name}: side ${L} can't move ${way} off the ${what}`);
      const up = what === 'rear post' ? 1 : -1; ok([1, 5, 12, 25, 60].every((z) => hit(side, other, [0, 0, up * z]) < 0.02), `${name}: side ${L} and the ${what} slide together from above`);
    }
  }
  if (held) { const p = ps.find((q) => q.name === 'stake_front'); ok(p.watertight && bodies(p.mesh) === 1 && p.printSize[2] < 7, `${name}: the front panel is one flat solid (${p.printSize.map((v) => v.toFixed(1))})`); }
}
{ const a = put(JSON.parse(JSON.stringify(gates)), {}), b = JSON.parse(JSON.stringify(a)), c = put(JSON.parse(JSON.stringify(gates)), { 'stakeBody.front': 'none' }); delete b.stakeBody.front; ok(setId(a) === setId(b) && setId(c) !== setId(a), 'the front panel keeps the tag, Open has its own'); }
{ const m = build(card('290', { 'rack.on': false, 'stakeBody.rear': 'gates', 'deck.rearOH': 130, 'stakeBody.h': 30, 'clr.tubShape': 'box', 'clr.tubAsBox': true, 'clr.boxLenFwd': 70, 'clr.boxLenAft': 0 })); ok(has(m, 'stakeFront') && !m.parts.some((p) => p.part === 'stake_front'), 'sides only behind the wheel: no front panel at the rear'); }
{ const m = build(put(JSON.parse(JSON.stringify(gates)), { 'stakeBody.sides': 'one', 'rack.on': false, 'deck.len': 257.3, 'print.shrink': 0.5 })), p = left(m)[0], long = p.printSize[0] * 1.005; ok(p.fits === long <= 256 && !!big(m, 'Stake side L') === !p.fits, `shrink counts against the bed (${long.toFixed(1)}, ${p.fits})`); }
{ const m = build(card('313', { 'rack.on': false, 'boxes': [{ type: 'crossbox', x: null, len: 40, h: 34, w: null, side: 'both', door: 'panel', diamond: true, hollow: false, attach: 'integral' }] })); ok(has(m, 'stakeFront') && !m.anchors.stakeFront, 'a crossbox at the front: no panel, and it says why'); }

// 8. v0.48.0: the rear gates: thick, flat on the plate, whole uprights beside the hinge, and they still open
for (const hinge of ['pin', 'screw']) for (const [name, set, T, W] of [['Auto', {}, 4, 5], ['typed', { 'stakeBody.gateT': 6, 'stakeBody.gateW': 8, 'deck.rearOH': 100 }, 6, 8], ['thin', { 'stakeBody.gateT': 2, 'stakeBody.gateW': 3 }, 2, 3], ['thickest', { 'stakeBody.gateT': 8, 'stakeBody.gateW': 15, 'deck.rearOH': 100 }, 8, 15], ['a big detail scale', { 'deck.detailScale': 1.5 }, 6, 7.5], ['a small detail scale', { 'deck.detailScale': 0.6 }, 3, 4]]) {
  const m = build(put(JSON.parse(JSON.stringify(gates)), { 'rack.on': false, 'stakeBody.hinge': hinge, ...set })), ds = m.ctx.deck.ds, rK = hingeR(hinge, ds);
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R', p = m.parts.find((q) => q.name === 'gate_' + L), post = m.parts.find((q) => q.name === 'rear_post_' + L), b = p.props.bbox, pb = post.props.bbox, g = solid(p), xf = b.mx[0], tag = `gate ${L}, ${name}, ${hinge}`;
    const xA = (pb.mn[0] + pb.mx[0]) / 2, yA = (s > 0 ? b.mx[1] : -b.mn[1]) - rK, vol = (x0, x1, y0, y1, z0, z1) => meshProps(g.intersect(Solid.box(x0, x1, Math.min(s * y0, s * y1), Math.max(s * y0, s * y1), z0, z1)).toMesh()).volume, H = b.mx[2] - b.mn[2];
    ok(p.watertight && bodies(p.mesh) === 1, `${tag}: one closed solid`);
    const y1 = yA - rK - 0.35, up = vol(xf - T, xf, y1 - W, y1, b.mn[2], b.mx[2]); ok(Math.abs(up - T * W * H) < 0.5, `${tag}: the hinge upright is ${T} x ${W} from end to end (${up.toFixed(1)} of ${(T * W * H).toFixed(1)})`);
    const film = vol(xf - 0.2, xf, 0, yA + rK, b.mn[2], b.mx[2]), above = vol(xf - 0.4, xf - 0.2, 0, yA + rK, b.mn[2], b.mx[2]); ok(film > 0.2 * 1500 && Math.abs(film - above) < 0.1, `${tag}: flat on the plate, knuckles included (${(film / 0.2).toFixed(0)} mm2)`);
    const o = solid(post), other = solid(m.parts.find((q) => q.name === 'gate_' + (s > 0 ? 'R' : 'L'))), stuck = [];
    for (let a = 0; a <= 100; a += 10) { // swung open to the rear about the pin
      const c = Math.cos(-s * a * Math.PI / 180), n = Math.sin(-s * a * Math.PI / 180), M = p.plain, at = (i) => { const j = M.idx[i] * 3, x = M.pos[j] - xA, y = M.pos[j + 1] - s * yA; return [xA + x * c - y * n, s * yA + x * n + y * c, M.pos[j + 2]]; }, f = [];
      for (let i = 0; i < M.idx.length; i += 3) f.push([at(i), at(i + 1), at(i + 2)]);
      const q = Solid.fromFaces(f); if (hit(q, o) > 0.05 || hit(q, other) > 0.05) stuck.push(a);
    }
    ok(!stuck.length, `${tag}: opens to 100 degrees (${stuck})`);
  }
}
// … clear of the wheel tubs and a bed cage (found in review), with a message when that holds the thickness back
for (const [name, r, note] of [['tubs, Auto', card('313', { 'stakeBody.rear': 'gates' }), null], ['tubs, 8 mm', card('313', { 'stakeBody.rear': 'gates', 'stakeBody.gateT': 8 }), 'info'], ['more overhang, 8 mm', card('313', { 'stakeBody.rear': 'gates', 'stakeBody.gateT': 8, 'deck.rearOH': 100, 'rack.on': false }), null],
  ['box tubs, 8 mm', card('313', { 'stakeBody.rear': 'gates', 'stakeBody.gateT': 8, 'clr.tubShape': 'box' }), undefined], ['a cage, 8 mm', card('313', { 'stakeBody.rear': 'gates', 'stakeBody.gateT': 8, 'deck.rearOH': 100, 'cage.on': true }), undefined], ['a cage, Auto', card('313', { 'stakeBody.rear': 'gates', 'deck.rearOH': 100, 'cage.on': true }), undefined]]) {
  const m = build(r), c = has(m, 'stakeGateRoom'), rest = m.parts.filter((p) => p.part === 'deck' || p.part === 'cage' || /^stake_/.test(p.part)).map((p) => [p.name, solid(p)]), over = [];
  for (const p of m.parts.filter((q) => /^gate_/.test(q.name))) for (const [n, o] of rest) { const v = hit(solid(p), o); if (v > 0.02) over.push(`${p.name}/${n} ${v.toFixed(1)}`); }
  ok(m.parts.some((q) => q.name === 'gate_L') && (!over.length || (c && c.level === 'warn')), `gates, ${name}: nothing stands in them, or it says so (${over})`); if (note !== undefined) ok((c ? c.level : null) === note, `gates, ${name}: message ${note} (${c && c.msg})`);
  if (process.env.SHOW) console.log(name, c && c.msg, over);
}
{ const a = put(JSON.parse(JSON.stringify(gates)), {}), b = JSON.parse(JSON.stringify(a)), c = put(JSON.parse(JSON.stringify(gates)), { 'stakeBody.gateT': 5 }); delete b.stakeBody.gateT; delete b.stakeBody.gateW; ok(setId(a) === setId(b) && setId(c) !== setId(a), 'the gate sizes count in the set ID only when typed'); }

console.log(`stakeside: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
