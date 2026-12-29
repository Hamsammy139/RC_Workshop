// v0.36.0 (Headache_Rack_Prints_Flat_Spec.md §5): the headache rack prints with every bar on the bed, leaning or not.
// Each build's rack is put in its print position and every flat underside above 0.45 mm is measured; only the roofs of the
// known holes and the pegs may start up there. Also: the deck and a rack built into the deck are what v0.35.1 made
// (fixtures/rack-v0.35.1.json, written by that version's code). Run: node tests/flatbed/rackflat.mjs
import fs from 'fs';
import { buildModel, toPrintFrame } from '../../src/flatbed/assemble.js';
import { normalizeRecipe, decodeRecipe } from '../../src/flatbed/kernel.js';
import { defaultRecipe } from './oldmount.mjs'; // v0.56.0: recorded on rail saddles
import { bomText } from '../../src/flatbed/export.js';
let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL ' + msg); } };
const FIX = new URL('./fixtures/rack-v0.35.1.json', import.meta.url), WRITE = process.argv[2] === 'write';
function hashMesh(m) { let h = 2166136261 >>> 0; const mix = (v) => { h ^= v; h = Math.imul(h, 16777619) >>> 0; };
  for (let i = 0; i < m.pos.length; i++) mix(Math.round(m.pos[i] * 1000) | 0); for (let i = 0; i < m.idx.length; i++) mix(m.idx[i]); return h.toString(16) + ':' + m.idx.length / 3; }
const build = (r) => buildModel(r, { clearance: false, fullWelds: true });
const mk = (rack, more) => { const r = defaultRecipe(); Object.assign(r.rack, rack); if (more) more(r); return normalizeRecipe(r); };
const link = () => normalizeRecipe(decodeRecipe(fs.readFileSync(new URL('./fixtures/work-flatbed-313.link.txt', import.meta.url), 'utf8').trim()));

// flat undersides of a mesh in its print position: facets facing down within 25° of level, above the first layers, grouped by height
function floating(part, h0 = 0.45) {
  const m = toPrintFrame(part.mesh, part.ori); let zMin = Infinity; for (let i = 2; i < m.pos.length; i += 3) zMin = Math.min(zMin, m.pos[i]);
  const out = []; let bed = 0;
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => m.idx[i + k] * 3).map((o) => [m.pos[o], m.pos[o + 1], m.pos[o + 2]]);
    const u = b.map((v, k) => v - a[k]), v = c.map((q, k) => q - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...n); if (L < 1e-9) continue;
    if (n[2] / L > -0.906) continue;
    const z = Math.max(a[2], b[2], c[2]) - zMin;
    if (z <= h0) bed += L / 2; else out.push({ area: L / 2, z, y: [Math.min(a[1], b[1], c[1]), Math.max(a[1], b[1], c[1])], x: [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0])] });
  }
  return { bed, out, area: out.reduce((s, t) => s + t.area, 0) };
}
// The widest single underside: a bar, plate or pod off the bed is long; a hole's roof or a peg is at most a few mm across
const widest = (f) => f.out.reduce((s, t) => Math.max(s, Math.min(1e3, Math.max(t.y[1] - t.y[0], t.x[1] - t.x[0]))), 0);

const STYLES = ['slats', 'ladder', 'window', 'mesh', 'solid', 'bands'], LEANS = [0, 6, 12, 20], cases = {};
for (const style of STYLES) for (const lean of LEANS) cases[`${style} lean ${lean}`] = mk({ style, lean });
for (const corner of ['angled', 'rounded']) for (const lean of [0, 12]) for (const style of ['slats', 'mesh', 'bands']) cases[`${style} ${corner} lean ${lean}`] = mk({ style, corner, lean });
const FILLS = ['solid', 'mesh', 'perforated', 'slots', 'slats', 'louver', 'open'];
for (const fill of FILLS) cases[`band ${fill}`] = mk({ style: 'bands' }, (r) => { (r.rack.bands || []).forEach((b) => { b.fill = fill; }); });
for (const lights of ['round2', 'oval2']) cases[`${lights} lights`] = mk({ lights });
for (const attach of ['bolts', 'pegs', 'hidden']) for (const lean of [0, 12]) cases[`${attach} lean ${lean}`] = mk({ attach, lean });
for (const lean of [0, 12]) cases[`insert lean ${lean}`] = mk({ attach: 'hidden', hiddenFix: 'insert', lean });
for (const d of [6, 16]) cases[`${d} deep lean 12`] = mk({ d, lean: 12 });
for (const [d, post, lean] of [[4, 15, 20], [4, 20, 15], [6, 20, 20], [4, 6, 20]]) cases[`${d} deep, ${post} post, lean ${lean}`] = mk({ d, post, lean });
cases.default = defaultRecipe(); cases['work-flatbed-313'] = link();

// 1. The deck, and a rack built into it, as v0.35.1 made them
const same = {
  bolts: mk({}), hiddenPeg: mk({ attach: 'hidden', hiddenDowel: true }), pegs: mk({ attach: 'pegs' }), hiddenLean: mk({ attach: 'hidden', lean: 12 }), 'work-flatbed-313': link(),
  ...Object.fromEntries(['slats', 'mesh', 'bands', 'window'].map((style) => [`built in ${style}`, mk({ style, print: 'integral' })])), 'built in lean 12': mk({ print: 'integral', lean: 12 }), 'built in lights': mk({ print: 'integral', lights: 'round' }),
};
const hashes = Object.fromEntries(Object.entries(same).map(([k, r]) => [k, Object.fromEntries(build(r).parts.filter((p) => !/^rack/.test(p.name)).map((p) => [p.name, hashMesh(p.mesh)]))]));
if (WRITE) { fs.writeFileSync(FIX, JSON.stringify(hashes, null, 1)); console.log('written'); process.exit(0); }
const old = JSON.parse(fs.readFileSync(FIX, 'utf8'));
for (const k of Object.keys(same)) { const d = [...new Set([...Object.keys(old[k]), ...Object.keys(hashes[k])])].filter((n) => old[k][n] !== hashes[k][n]); ok(!d.length, `${k}: every part but the separate rack is v0.35.1's (${d.join(', ')})`); }

// 2. Every bar on the bed
const HOLE = 9, SMALL = 25; // the widest known hole roof or peg (mm), and the most their undersides add up to (mm²)
for (const [k, r] of Object.entries(cases)) {
  const m = build(r), p = m.parts.find((q) => /^rack/.test(q.name)); if (!p) { ok(false, `${k}: has a rack`); continue; }
  const lean = +r.rack.lean || 0, heel = r.rack.d * (1 - Math.cos((lean * Math.PI) / 180)); // the foot's front stops at the deck's front, so its lowest edge is this far off the bed
  const f = floating(p, Math.max(0.45, heel + 0.05)), z = p.printSize[2];
  ok(widest(f) <= HOLE && f.area <= SMALL, `${k}: nothing but hole roofs and pegs starts above the bed (${f.area.toFixed(0)} mm² off it, widest ${widest(f).toFixed(1)} mm)`);
  ok(heel < 1.01, `${k}: the foot's edge is ${heel.toFixed(2)} mm off the bed`);
  ok(p.watertight && z < r.rack.d + 18, `${k}: closed, and ${z.toFixed(1)} mm tall as printed`);
  ok(p.ori === (lean ? `faceDown:${lean}` : 'faceDown'), `${k}: its orientation is ${p.ori}`);
}

// 3. The words: the orientation, the thin foot and the built-in rack
{
  const lines = bomText(build(mk({ lean: 12 })), 'Fxxxxxx'); ok(/faceDown, tilted 12°/.test(lines) && !/faceDown:12/.test(lines), 'BOM: "faceDown, tilted 12°"');
  const wall = (o) => build(mk({ attach: 'hidden', ...o }, (r) => { r.deck.plateT = 3.5; })).checks.find((c) => c.id === 'hiddenWall');
  const w20 = wall({ lean: 20 }), w8 = wall({ lean: 20, d: 8 }), w0 = wall({ lean: 0 });
  ok(w20 && w20.level === 'warn' && /deeper rack, less lean or bolt tabs/.test(w20.msg), `20° lean: thin foot in front of the hidden bolt (${w20 && w20.msg})`);
  ok(w8 && /breaks through/.test(w8.msg), `20° lean, 8 deep: the hole breaks through (${w8 && w8.msg})`);
  ok(!w0 || w0.level !== 'warn', 'upright: no thin-foot warning');
  const c = (o) => build(mk(o)).checks.some((q) => q.id === 'rackBridges');
  ok(c({ print: 'integral' }) && !c({ print: 'integral', style: 'solid' }) && !c({ print: 'integral', style: 'ladder' }) && !c({}), 'a rack built into the deck says its bars print as bridges');
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
