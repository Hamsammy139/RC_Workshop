"use strict";
// v0.11.0: the gate dome (Accessories → Gate dome), from the reference course gate domes
//  1. the smooth and geodesic presets rebuild the reference smooth and geodesic domes exactly (the same vertex set,
//     the same triangle count); the swirl at Detail Fine has the original's facet count, height and volume (within 0.3 %)
//  2. every style × hole × hollow × three sizes is closed, the right height, never past its base, no errors
//  3. course gear: the scale never changes it, its file name has no scale
//  4. older recipes are untouched: a recipe without the gate dome normalises without a gate block (so its tag and 3MF stay)
const crypto = require("crypto"), fs = require("fs"), path = require("path");
const { build, recipeOf, stripRetired } = require("./common.js");
// gate-domes.json: the three reference domes fingerprinted with vertexSet() below (tests/accessory/fixtures/make-gate-fixture.js)
const ORIG = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "fixtures", "gate-domes.json"), "utf8"));
const f3 = v => { const t = Math.fround(v).toFixed(3); return t === "-0.000" ? "0.000" : t; };
function vertexSet(m) { const s = new Set(); for (let i = 0; i < m.pos.length; i += 3) s.add(`${f3(m.pos[i])},${f3(m.pos[i + 1])},${f3(m.pos[i + 2])}`);
  const a = [...s].sort((p, q) => { const P = p.split(",").map(Number), Q = q.split(",").map(Number); return P[0] - Q[0] || P[1] - Q[1] || P[2] - Q[2]; }); return { n: a.length, sha: crypto.createHash("sha1").update(a.join(";")).digest("hex") }; }
const gate = (A, preset, mount, size, print) => { const r = recipeOf(A, "gate", preset, print, size); if (mount) Object.assign(r.gate.mount, mount); return build(A, r); };
module.exports = T => {
  const A = T.A, R = A["recipe.js"], AS = A["assemble.js"];
  // 1. the reference domes
  for (const k of ["smooth", "geodesic"]) {
    const m = gate(A, k), vs = vertexSet(m.print), o = ORIG[k];
    T.ok(m.print.idx.length / 3 === o.tris && vs.n === o.verts && vs.sha === o.vertexSetSha1, `${k}: the same vertices and triangles as ${o.file} (${vs.n} / ${o.verts}, ${m.print.idx.length / 3} / ${o.tris})`);
  }
  { const m = gate(A, "swirl", { detail: "fine" }), o = ORIG.swirl, v = m.metrics.volume * 1000;
    T.ok(m.print.idx.length / 3 === o.tris && Math.abs(m.metrics.size[2] - o.height) < 1e-3 && Math.abs(v - o.volume) / o.volume < 0.003,
      `swirl (Fine): ${m.print.idx.length / 3} triangles, ${m.metrics.size[2].toFixed(2)} high, ${v.toFixed(0)} mm³ (${o.file}: ${o.tris}, ${o.height}, ${o.volume.toFixed(0)})`); }
  // 2. the options at three sizes
  let n = 0, good = 0;
  for (const k of ["smooth", "geodesic", "swirl"]) for (const opt of [{}, { hole: true }, { hollow: true }, { hole: true, hollow: true }]) for (const f of T.quick ? [1] : [0.5, 1, 1.6]) {
    const nat = R.naturalSize("gate", k), size = { x: nat.x * f, y: nat.y * f, z: nat.z * f }, m = gate(A, k, opt, size); n++;
    const bad = m.checks.filter(c => c.lvl === "bad"), bb = m.print.pos.reduce((a, v, i) => (i % 3 === 2 ? [Math.min(a[0], v), Math.max(a[1], v)] : a), [Infinity, -Infinity]);
    if (m.metrics.watertight && !bad.length && Math.abs(bb[0]) < 1e-9 && bb[1] <= size.z + 0.006 && m.metrics.volume > 0) good++; // sizes are stored to 0.01
    else T.ok(false, `${k} ${JSON.stringify(opt)} ${f}×: closed ${m.metrics.watertight}, errors ${bad.map(c => c.msg).join(" / ")}, z ${bb.join("…")}`);
  }
  T.ok(good === n, `${good}/${n} gate domes closed, on the bed, no errors (every style, hole, hollow, size)`);
  { const m = gate(A, "smooth", { hole: true, hollow: true }); T.ok(m.metrics.span < 1e-9 && m.checks.some(c => /post/.test(c.msg)), "hole + hollow: a ring round a post, nothing to bridge"); }
  { const m = gate(A, "geodesic", { freq: 10 }); T.ok(m.metrics.watertight && m.print.idx.length / 3 === 1000 + 50, `geodesic frequency 10: ${m.print.idx.length / 3} triangles (1000 faces + 50 in the base)`); }
  { const lo = gate(A, "swirl", { ridgeH: 0.2 }), mid = gate(A, "swirl"), hi = gate(A, "swirl", { ridgeH: 3, ridges: 8, twist: 90, hand: "ccw" });
    T.ok(lo.metrics.watertight && hi.metrics.watertight && lo.metrics.volume < mid.metrics.volume && mid.metrics.volume < hi.metrics.volume, `swirl: taller ridges add plastic (${[lo, mid, hi].map(m => m.metrics.volume.toFixed(2)).join(" < ")} cm³), any count, twist and hand closed`); }
  // 3. course gear: no scale
  { const a = gate(A, "smooth", null, null, { scale: 8 }), b = gate(A, "smooth", null, null, { scale: 24 });
    T.ok(a.metrics.size.join() === b.metrics.size.join() && Math.abs(a.metrics.size[0] - 63.5) < 1e-6, `the scale leaves it alone (${a.metrics.size.map(v => v.toFixed(2)).join(" × ")} at 1/8 and 1/24)`);
    T.ok(AS.fileName(a) === "gate-dome-smooth-63.50x31.75.stl", `file name has no scale: ${AS.fileName(a)}`); }
  // 4. older recipes keep their JSON
  { const old = { v: 3, module: "block", units: "in", print: { scale: 12 }, block: { preset: "s8", size: { x: 396.88, y: 193.68, z: 193.68 }, lock: true } };
    const r = R.normalizeRecipe(old); T.ok(!("gate" in r) && JSON.stringify(r) === JSON.stringify(stripRetired(T.O["recipe.js"].normalizeRecipe(old))), "a recipe without the gate dome normalises exactly as v0.7.0's (no gate block)");
    const g = R.normalizeRecipe(Object.assign({}, old, { module: "gate" })); T.ok(g.gate && g.gate.preset === "smooth", "showing the gate dome adds its block");
    const back = R.normalizeRecipe(Object.assign({}, g, { module: "block" })); T.ok(!("gate" in back), "back on another item, a default gate block is dropped again");
    const kept = R.normalizeRecipe(Object.assign({}, g, { module: "block", gate: Object.assign({}, g.gate, { preset: "swirl" }) })); T.ok(kept.gate && kept.gate.preset === "swirl", "a changed gate block is kept"); }
};
