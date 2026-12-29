// v0.49.0: the dump body's rear doors: thick, flat on the plate, one solid, and they still open. Run: node tests/flatbed/dumpdoor.mjs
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
for (const hinge of ['screw', 'pin']) // v0.61.0: on screws, and on the filament pin as before
// note: true = the doors start above the wheel tubs and say so
for (const [name, wb, set, T, note] of [['Auto', '313', {}, 4, false], ['typed', '313', { 'dump.doorT': 6 }, 6, false], ['thin', '313', { 'dump.doorT': 2 }, 2, false], ['thickest', '313', { 'dump.doorT': 8 }, 8, false],
  ['a big detail scale', '313', { 'deck.detailScale': 1.5 }, 6, false], ['a small detail scale', '313', { 'deck.detailScale': 0.6 }, 3, false], ['another chassis', 'fp73', {}, 4, undefined],
  ['a short overhang', '313', { 'deck.rearOH': 54 }, 4, true], ['a short overhang, box tubs', '313', { 'deck.rearOH': 54, 'clr.tubShape': 'box' }, 4, true], ['tubs just touching the doors', '313', { 'deck.rearOH': 68, 'clr.tubShape': 'box' }, 4, undefined], ['thick, box tubs', '313', { 'deck.rearOH': 62, 'clr.tubShape': 'box', 'dump.doorT': 8 }, 8, true],
  ['thick, round fenders', '313', { 'clr.mode': 'fenders', 'deck.rearOH': 62, 'dump.doorT': 8 }, 8, true], ['thin, detail scale 2', '313', { 'deck.detailScale': 2, 'dump.doorT': 2 }, 2, false]]) {
  const m = buildModel(card(wb, { 'dump.hinge': hinge, ...set }), { clearance: false, texture: false }), rK = hingeR(hinge, m.ctx.deck.ds), c = m.checks.find((q) => q.id === 'dumpDoorTub');
  if (note !== undefined) ok(!!c === note, `${name}: ${note ? 'says' : "doesn't say"} the doors start above the tubs (${c && c.msg})`);
  // (at detail scale 2 the receiver tube is tall enough to stand in the doors, as it did before v0.49.0)
  const others = m.parts.map((p) => [p.name, solid(p)]);
  for (const s of [1, -1]) {
    const L = s > 0 ? 'L' : 'R', p = m.parts.find((q) => q.name === 'door_' + L), tag = `door ${L}, ${name}, ${hinge}`; if (!p) { ok(false, `${tag}: there is a door`); continue; }
    const b = p.props.bbox, g = solid(p), xf = b.mx[0], xA = xf - rK, yA = (s > 0 ? b.mx[1] : -b.mn[1]) - rK;
    const vol = (x0, x1, y0, y1, z0, z1) => hit(g, Solid.box(x0, x1, Math.min(s * y0, s * y1), Math.max(s * y0, s * y1), z0, z1));
    ok(p.watertight && bodies(p.mesh) === 1, `${tag}: one closed solid (${bodies(p.mesh)})`);
    const y0 = yA / 2, zT = b.mx[2] - 12, t = vol(xf - T - 0.01, xf, y0, y0 + 1, zT, zT + 1); ok(Math.abs(t - T) < 0.05 && vol(xf - T - 9, xf - T - 0.01, y0, y0 + 1, zT, zT + 1) < 0.01, `${tag}: ${T} mm thick (${t.toFixed(2)})`);
    const film = vol(xf - 0.2, xf, 0, yA + rK, b.mn[2], b.mx[2]) / 0.2, area = (yA - rK - 0.65) * (b.mx[2] - b.mn[2]), away = vol(xf - 0.9, xf - 0.7, 0, yA - rK - 0.35, b.mn[2], b.mx[2]) / 0.2;
    ok(film > area * (note === false ? 1 : 0.85) - 1 && Math.abs(away - area) < 1, `${tag}: flat on the plate, no bite deeper than 0.7 mm (${film.toFixed(0)} and ${away.toFixed(0)} of ${area.toFixed(0)} mm2)`);
    const stuck = [], M = p.plain, top = set['clr.mode'] ? 100 : 120; // a thick door meets a round fender past that
    for (let a = 0; a <= top; a += 10) { // swung open to the rear about the pin
      const co = Math.cos(-s * a * Math.PI / 180), n = Math.sin(-s * a * Math.PI / 180), q = faces(M, (j) => { const x = M.pos[j * 3] - xA, y = M.pos[j * 3 + 1] - s * yA; return [xA + x * co - y * n, s * yA + x * n + y * co, M.pos[j * 3 + 2]]; });
      for (const [n2, o] of others) if (n2 !== p.name && !(set['deck.detailScale'] === 2 && n2 === 'deck') && hit(q, o) > 0.05) stuck.push(`${a} ${n2}`);
    }
    ok(!stuck.length, `${tag}: opens to ${top} degrees (${stuck})`);
  }
}
{ const a = card('313'), b = JSON.parse(JSON.stringify(a)), c = card('313', { 'dump.doorT': 5 }); delete b.dump.doorT; ok(setId(a) === setId(b) && setId(c) !== setId(a), 'the door thickness counts in the set ID only when typed'); }

console.log(`dumpdoor: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
