// Skirt fit: every separate skirt piece must slide up against the deck without touching it, or another skirt piece (v0.54.0).
// Builds the parts in the world frame (before split / print transform) and intersects each skirt piece with the deck.
// node test/skirtfit.mjs [count] [seed]   — the reported recipe, then `count` random skirted builds.
import fs from 'fs';
import { Solid, meshProps } from '../../src/flatbed/csg.js';
import { derive, normalizeRecipe, defaultRecipe, applyStyle } from '../../src/flatbed/kernel.js';
import { MODULES } from '../../src/flatbed/assemble.js';
const CUR = { m: '' };
function makePart(name, init) {
  const p = { name, ops: [], textures: [], group: 'deck', ori: 'up', split: 'none', label: name, ...init };
  p.add = (st, s) => { if (s && !s.empty) p.ops.push({ st, k: 1, kind: 'add', s, mod: CUR.m }); };
  p.sub = (st, s) => { if (s && !s.empty) p.ops.push({ st, k: 2, kind: 'sub', s, mod: CUR.m }); };
  p.texture = () => {};
  return p;
}
function resolve(p) {
  let s = new Solid();
  for (const st of [...new Set(p.ops.map((o) => o.st))].sort((a, b) => a - b)) {
    const a = p.ops.filter((o) => o.st === st && o.k === 1).map((o) => o.s), b = p.ops.filter((o) => o.st === st && o.k === 2).map((o) => o.s);
    if (a.length) s = Solid.unionAll([s, ...a]); if (b.length) s = Solid.subtractAll(s, b);
  }
  return s;
}
export function skirtFit(recipe) {
  const ctx = derive(recipe), parts = new Map(), checks = [];
  const api = { ctx, anchors: {}, features: [], part: (n, i) => { if (!parts.has(n)) parts.set(n, makePart(n, i)); return parts.get(n); }, bom() {}, dim() {}, feature() {}, check: (c) => checks.push(c), seam() {}, noWeld() {} };
  api.part('deck', {});
  for (const m of MODULES) { CUR.m = m.id; if (m.enabled(ctx)) m.build(api); }
  const deck = resolve(parts.get('deck')), out = [];
  for (const p of parts.values()) if (/^skirt_/.test(p.name)) {
    const s = resolve(p), x = s.intersect(deck), v = x.empty ? 0 : meshProps(x.toMesh()).volume;
    const bb = x.empty ? null : x.bbox;
    out.push({ name: p.name, vol: v, bb: bb && [bb.mn, bb.mx].map((q) => q.map((t) => +t.toFixed(2))) });
  }
  const skirts = [...parts.values()].filter((p) => /^skirt_/.test(p.name)).map((p) => [p.name, resolve(p)]);
  skirts.forEach(([a, sa], i) => { for (const [b, sb] of skirts.slice(i + 1)) { const x = sa.intersect(sb), v = x.empty ? 0 : meshProps(x.toMesh()).volume; if (v > 0.01) out.push({ name: `${a} x ${b}`, vol: v, bb: [x.bbox.mn, x.bbox.mx].map((q) => q.map((t) => +t.toFixed(2))) }); } });
  return { out, checks, ctx };
}
if (import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  const rep = normalizeRecipe(JSON.parse(fs.readFileSync(new URL('./fixtures/skirt-step-313.recipe.json', import.meta.url), 'utf8')));
  let bad = 0;
  const show = (tag, r) => { const { out, ctx } = skirtFit(r); for (const o of out) { const b = o.vol > 0.01; bad += b; if (b || tag === 'reported') console.log(`${b ? 'CLASH' : 'ok   '} ${tag} ${o.name} ${o.vol.toFixed(2)} mm³ ${o.bb ? JSON.stringify(o.bb) : ''}  [hang ${(ctx.deck.under - 0.2 - ctx.skirt.zB).toFixed(1)}]`); } };
  show('reported', rep);
  show('taper-313', normalizeRecipe(JSON.parse(fs.readFileSync(new URL('./fixtures/skirt-taper-313.recipe.json', import.meta.url), 'utf8'))));
  const N = +(process.argv[2] || 0); let seed = +(process.argv[3] || 1);
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  for (let i = 0; i < N; i++) {
    let r = applyStyle(defaultRecipe(), pick(['skirted', 'open', 'flatbed'])).recipe;
    r.skirt.on = true;
    r.deck.len = pick([125, 160, 200, 250]); r.deck.rearOH = pick([40, 60, 90]); r.deck.w = pick([null, 135, 150]);
    r.deck.heightMode = pick(['low', 'low', 'clear']); r.clr.mode = pick(['flat', 'notch', 'none']); r.clr.flatHeight = pick(['notch', 'clear']);
    r.deck.detailScale = pick([1, 1.25, 1.5]); r.cab.rockerZ = pick([30, 45, 55]);
    r.skirt.depth = pick([null, 20, 30, 40, 60]); r.skirt.steps = rnd() < 0.8; r.skirt.boxes = pick(['auto', 'off']);
    r.skirt.rearCorners = pick(['wrap', 'lap', 'separate']); r.stakes.pockets = rnd() < 0.5;
    r = normalizeRecipe(r);
    try { show(`#${i}`, r); } catch (e) { console.log(`#${i} build error ${e.message}`); }
  }
  console.log(bad ? `${bad} skirt pieces touch the deck` : 'all skirt pieces clear the deck');
  process.exitCode = bad ? 1 : 0;
}
