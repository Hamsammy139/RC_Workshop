// v0.61.0: the screw hinges of the dump body's rear doors and the stake body's gates: the screws fit, bite and can be reached, and the
// doors turn and lift off. Run: node tests/flatbed/doorscrews.mjs
import { buildModel } from '../../src/flatbed/assemble.js';
import { defaultRecipe, normalizeRecipe, applyStyle, applyChassis } from '../../src/flatbed/kernel.js';
import { Solid, meshProps } from '../../src/flatbed/csg.js';
import { setId } from '../../src/flatbed/export.js';
import { hingeR } from '../../src/flatbed/shapes.js';
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
const put = (r, set) => { for (const [k, v] of Object.entries(set)) { const ks = k.split('.'), last = ks.pop(); ks.reduce((a, q) => a[q], r)[last] = v; } return normalizeRecipe(r); };
const card = (wb, set = {}) => { const r = applyStyle(defaultRecipe(), 'dump').recipe; applyChassis(r, wb, {}); return put(r, set); };
const faces = (m, at) => { const f = []; for (let i = 0; i < m.idx.length; i += 3) f.push([at(m.idx[i]), at(m.idx[i + 1]), at(m.idx[i + 2])]); return Solid.fromFaces(f); };
const solid = (p) => { const m = p.plain; return faces(m, (j) => [0, 1, 2].map((k) => m.pos[j * 3 + k])); };
const hit = (a, b) => { const s = a.intersect(b); return s.empty ? 0 : meshProps(s.toMesh()).volume; };
function bodies(m) {
  const id = new Map(), par = [], v = [], find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  for (let i = 0; i < m.pos.length; i += 3) { const k = [0, 1, 2].map((q) => m.pos[i + q].toFixed(3)).join(); if (!id.has(k)) { id.set(k, par.length); par.push(par.length); } v.push(id.get(k)); }
  for (let i = 0; i < m.idx.length; i += 3) { par[find(v[m.idx[i]])] = find(v[m.idx[i + 1]]); par[find(v[m.idx[i + 1]])] = find(v[m.idx[i + 2]]); }
  return new Set(v.map(find)).size;
}
for (const [style, leaf, post, key] of [['dump', 'door_', () => 'dump_body', 'dump.hinge'], ['stake', 'gate_', (L) => 'rear_post_' + L, 'stakeBody.hinge']]) {
  const fresh = (set = {}) => put(applyStyle(defaultRecipe(), style).recipe, set), get = (r) => key.split('.').reduce((a, q) => a[q], r);
  ok(get(fresh()) === 'screw', `${style}: the card starts on M2 screws`);
  { const old = JSON.parse(JSON.stringify(fresh())); delete old[key.split('.')[0]].hinge; ok(get(normalizeRecipe(old)) === 'pin' && setId(old) === setId(normalizeRecipe(old)) && setId(old) !== setId(fresh()), `${style}: a design saved before keeps its filament pins and its tag`);
    ok(get(applyStyle(old, style).recipe) === 'screw', `${style}: picking the card again gives the screws`); }
  for (const [hinge, size, head, headH, set] of [['screw', 'M2', 3.8, 2, {}], ['screw25', 'M2.5', 4.5, 2.5, {}], ['screw', 'M2', 3.8, 2, { 'deck.detailScale': 1.5 }], ['screw', 'M2', 3.8, 2, { 'deck.detailScale': 0.6 }],
    ...(style === 'dump' ? [62, 65, 66, 68].flatMap((oh) => ['round', 'box'].map((t) => ['screw', 'M2', 3.8, 2, { 'deck.rearOH': oh, 'clr.tubShape': t }])) : [])]) { // short overhangs: the tub stands under or just ahead of the hinge
    const m = buildModel(fresh({ ...set, [key]: hinge }), { clearance: true, texture: false }), rK = hingeR(hinge, m.ctx.deck.ds), tag0 = `${style} ${size}${Object.keys(set).length ? ' ' + JSON.stringify(set) : ''}`;
    const b = m.bom.find((q) => q.kind === 'screw' && /hinges/.test(q.what)); ok(b && b.qty === 4 && b.size === size && b.len === 10 && !m.bom.some((q) => /filament/.test(q.size || '')), `${tag0}: 4 screws ${size} x 10 and no filament on the parts list`);
    for (const s of [1, -1]) {
      const L = s > 0 ? 'L' : 'R', p = m.parts.find((q) => q.name === leaf + L), o = m.parts.find((q) => q.name === post(L)), g = solid(p), bb = p.props.bbox, tag = `${tag0} ${L}`;
      ok(p.watertight && o.watertight && bodies(p.mesh) === 1 && bodies(o.mesh) === 1, `${tag}: door and post are closed, each one solid`);
      const yA = (s > 0 ? bb.mx[1] : bb.mn[1]) - s * rK, xA = style === 'dump' ? bb.mx[0] - rK : (o.props.bbox.mn[0] + o.props.bbox.mx[0]) / 2;
      const near = Solid.box(xA - 9, xA + 9, yA - 9, yA + 9, bb.mn[2] - 90, bb.mx[2] + 90), h = solid(o).intersect(near), gn = g.intersect(near); // only what is around the hinge
      const rod = (d, z0, z1) => Solid.cylinder('z', [xA, yA, (z0 + z1) / 2], d / 2, z1 - z0, 32), z = (k, solidOf) => { const out = []; for (let q = bb.mn[2] - 2; q < bb.mx[2] + 1; q += 0.25) out.push([q, hit(solidOf, rod(rK * 1.9, q, q + 0.25)) > 0.4 * Math.PI * (rK * 0.95) ** 2 * 0.25]); return out; };
      const spans = (so) => { const r = []; let a = null; for (const [q, on] of z(0, so)) { if (on && a == null) a = q; if (!on && a != null) { r.push([a, q]); a = null; } } if (a != null) r.push([a, bb.mx[2]]); return r; };
      const P = spans(h), D = spans(gn); ok(P.length === 2 && D.length === 2 && P[0][1] <= D[0][0] + 0.3 && D[0][1] < P[1][0] && P[1][1] <= D[1][0] + 0.3, `${tag}: post, door, post, door from the bottom up (${JSON.stringify([P, D])})`); if (P.length !== 2 || D.length !== 2) continue;
      const zl = P[0][0], zt = D[1][1], low = rod(size === 'M2' ? 2 : 2.5, zl, zl + 10), up = rod(size === 'M2' ? 2 : 2.5, zt - 10, zt);
      ok(hit(gn, low) < 0.01 && hit(gn, up) < 0.01, `${tag}: the door turns freely on both screws`);
      const bite = (q, a, c2) => hit(h, Solid.cylinder('z', [xA, yA, (a + c2) / 2], size === 'M2' ? 1 : 1.25, c2 - a, 32)); ok(bite(low, P[0][0] + 0.5, P[0][1] - 0.5) > 1.5 && zl + 10 - P[0][1] > 3 && P[1][1] - (zt - 10) > 4.5 && zt - 10 > P[1][0] - 0.1, `${tag}: both screws bite in the post: ${(P[0][1] - zl).toFixed(1)} and ${(P[1][1] - zt + 10).toFixed(1)} mm, pivot ${(zl + 10 - P[0][1]).toFixed(1)} mm`);
      ok(bb.mx[2] - zt > headH + 0.1 && hit(gn, rod(head, zt + 0.3, zt + 80)) < 0.01 && hit(h, rod(head, zt + 0.3, zt + 80)) < 0.01, `${tag}: the upper head sits below the door's top edge, and a driver reaches it`);
      ok(hit(h, rod(head, zl - 60, zl - 0.3)) < 0.01 && hit(gn, rod(head, zl - 60, zl)) < 0.01, `${tag}: a driver reaches the lower screw before the deck is on`);
      if (style === 'dump') { const xR = xA + rK + 0.35, w = (q) => hit(h, Solid.box(xR + 0.4, xR + 3.4, Math.min(yA - s * 1.9, yA + s * 0.7), Math.max(yA - s * 1.9, yA + s * 0.7), q, q + 1)); ok(w(P[0][0] + 1) > 7 && w(P[1][0] + 1) > 7, `${tag}: both knuckles stand on a whole post (${w(P[0][0] + 1).toFixed(1)}, ${w(P[1][0] + 1).toFixed(1)} mm2)`); }
      const move = (dx, dz) => faces(p.plain, (j) => [p.plain.pos[j * 3] + dx, p.plain.pos[j * 3 + 1], p.plain.pos[j * 3 + 2] + dz]), lift = zl + 10 - P[0][1] + 0.3, stuck = [], fixed = m.parts.filter((q) => q !== p && !/^(gate|door)_/.test(q.name)).map((q) => solid(q)).concat(low);
      for (const [dx, dz] of [[0, lift / 2], [0, lift], [-1, lift], [-3, lift], [-6, lift], [-20, lift]]) { const q = move(dx, dz); if (fixed.some((f2) => hit(q, f2) > 0.05)) stuck.push(`${dx}/${dz.toFixed(1)}`); }
      ok(!stuck.length, `${tag}: without the upper screw the door lifts ${lift.toFixed(1)} mm and comes off to the rear (${stuck})`);
    }
  }
}
{ const r = put(applyStyle(defaultRecipe(), 'dump').recipe, { 'clr.overWheelLink': false, 'clr.overWheelL': 'box', 'clr.overWheelR': 'none', 'deck.rearOH': 60, 'clr.tubShape': 'box' }), seen = new Set(); // each door by its own tub
  for (let h = 100; h < 125; h += 1) { r.dump.sideH = h; const m = buildModel(r, { clearance: false, texture: false }), n = m.parts.filter((p) => /^door_/.test(p.name)).length, q = m.bom.filter((b) => /hinge/.test(b.what)), k = q.reduce((a, b) => a + (b.kind === 'screw' ? b.qty / 2 : b.qty), 0); if (n) seen.add(q.map((b) => b.len || 'pin').join()); ok(k === n, `two different sides, ${h} high: hinges listed for ${k} of ${n} doors`); }
  ok([...seen].some((q) => q.includes(',')), `two different sides: a parts list with two kinds of hinge comes up (${[...seen].join(' / ')})`); }
{ const size = (m) => m.bom.filter((q) => /hinge/.test(q.what)).map((q) => q.size + (q.len || '')).join(), low = (style, set) => buildModel(put(applyStyle(defaultRecipe(), style).recipe, set), { clearance: false, texture: false });
  const a = size(low('dump', { 'dump.sideH': 40 })), b = size(low('dump', { 'dump.sideH': 32 })), c = low('stake', { 'stakeBody.h': 26 });
  ok(a === 'M210' && b === 'M28' && /filament/.test(size(c)) && c.checks.some((q) => q.id === 'hingeShort'), `low sides: M2 x 10, then M2 x 8, then the filament with a message (${a} / ${b} / ${size(c)})`); }
console.log(`doorscrews: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
