"use strict";
// v0.72.0 (Window_Netting_Accessory_Spec.md): window netting.
//  1. every preset builds closed, flat on the plate, at the length and height typed and the thickness of its layers
//  2. random options and sizes build closed, with the volume the openings leave, nothing hanging, no slot under the limit
//  3. the strand and the opening measure what the boxes say, and 0 means the mesh's own
//  4. the sheet's shapes; the edge band is solid
//  5. every check fires and its fix works; junk in a design file is held to the ranges
//  6. the scale changes nothing; names read back
const { build, recipeOf, meshFp } = require("./common.js"), { hits, box } = require("./cargo.js"), N = require("../../../src/shell/names.js");
const rnd = (seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)(20270101), pick = a => a[Math.floor(rnd() * a.length)];
module.exports = T => {
  const A = T.A, AS = A["assemble.js"], M = A["modules/index.js"].MODULES.netting, PS = Object.keys(M.presets), { meshProps } = A["csg.js"];
  const bd = (p, mount, size, print) => { const r = recipeOf(A, "netting", p, print || {}, size && { ...size, z: 1 }); Object.assign(r.netting.mount, mount || {}); return build(A, r); };
  const near = (a, b, e = 0.01) => Math.abs(a - b) <= e, base = m => m.parts.find(q => q.id === "net").mesh, lv = (m, l) => m.checks.filter(c => c.lvl === l);
  const vol = m => { const n = m.mod.net, v = meshProps(base(m)).volume; return near(v, (1 - n.see) * n.area * n.T, 2e-3 * v); };
  const through = (m, x, y) => m.parts.every(q => !hits(q.mesh, "z", x + 1.3e-4, y + 0.7e-4).length);
  // 1
  const H = { webbing: 0.6, cargo: 0.6 };
  for (const p of PS) { const m = bd(p), B = box(m.parts.map(q => q.mesh)), P = box(m.print.shells.map(q => q.mesh));
    T.ok(m.metrics.watertight && near(B.size[0], 150) && near(B.size[1], 100) && near(B.size[2], H[p] || 0.4) && near(P.mn[2], 0) && vol(m), `1: ${p}: closed, ${B.size.map(v => v.toFixed(2)).join(" × ")}`);
    T.ok(!lv(m, "bad").length && !lv(m, "warn").length && m.mod.net.open > 50, `1: ${p}: ${m.mod.net.open} openings, no warnings`); }
  // 2
  { let n = 0, good = 0; const R = Object.fromEntries([...M.mountRows, ...M.moreRows].map(r => [r.k.slice(6), r])), cap = { strand: 4, open: 10, layers: 5 };
    for (let i = 0; i < (T.quick ? 60 : 250); i++) { const o = {}; n++;
      for (const [k, r] of Object.entries(R)) if (rnd() < 0.6) o[k] = r.options ? pick(r.options)[0] : r.type === "bool" ? rnd() < 0.5 : r.type === "int" ? Math.round(r.min + rnd() * ((cap[k] || r.max) - r.min)) : +(r.min + rnd() * ((cap[k] || r.max) - r.min)).toFixed(2);
      if (o.open && o.open < 1) o.open = 1; const size = { x: +(12 + rnd() * 190).toFixed(1), y: +(12 + rnd() * 110).toFixed(1) }, p = pick(PS);
      try { const m = bd(p, o, size), B = box(m.parts.map(q => q.mesh)), up = m.parts.filter(q => q.id === "weave").every(q => near(box([q.mesh]).mn[2], m.mod.net.T - 0.02));
        if (m.metrics.watertight && near(B.size[0], size.x) && near(B.size[1], size.y) && vol(m) && up) good++; else T.ok(false, `2: ${p} ${JSON.stringify([o, size])}: closed ${m.metrics.watertight}, ${B.size}`); } catch (e) { T.ok(false, `2: ${JSON.stringify([o, size])}: ${e.message}`); } }
    T.ok(good === n, `2: ${good}/${n} random sheets build closed, at the size typed`);
    for (const z of [{ x: 1, y: 1 }, { x: 5, y: 60 }, { x: 600, y: 400 }, { x: 900, y: 3 }]) for (const p of ["webbing", "round"]) T.ok(bd(p, null, z).metrics.watertight, `2: ${p} ${z.x} × ${z.y}`); }
  // the raised weave lies on the sheet everywhere
  for (const p of ["webbing", "cargo"]) { const m = bd(p), W = m.parts.find(q => q.id === "weave").mesh; let off = 0; for (let t = 0; t < W.idx.length; t += 3) { const c = [0, 1].map(k => (W.pos[W.idx[t] * 3 + k] + W.pos[W.idx[t + 1] * 3 + k] + W.pos[W.idx[t + 2] * 3 + k]) / 3 + (k ? 1.7e-4 : 2.9e-4)), a = (x, y) => hits(base(m), "z", x, y).length; if (hits(W, "z", c[0], c[1]).length && !a(c[0], c[1])) off++; }
    T.ok(!off, `2: ${p}: every raised strip lies on the sheet (${off} off it)`); }
  // 3: runs of solid and open along a line through the middle of the sheet
  const runs = (m, dx, dy, x0, y0, len) => { const out = []; let cur = null, n = 0; for (let t = -len / 2; t < len / 2; t += 0.02) { const s = !through(m, x0 + dx * t, y0 + dy * t); if (s !== cur) { if (cur !== null) out.push([cur, n * 0.02]); cur = s; n = 0; } n++; } return out.slice(1); };
  const clear = m => Math.max(...runs(m, 1, 0, 0, 0.77, 40).concat(runs(m, 1, 0, 0, 2.31, 40), runs(m, 1, 0, 0, 3.9, 40)).filter(r => !r[0]).map(r => r[1]));
  { const m = bd("webbing", { strand: 3, open: 5 }, { x: 60, y: 45 }), g = clear(m); T.ok(near(g, 5, 0.05), `3: a 5 mm opening measures ${g.toFixed(2)}`);
    const c = bd("chain", { strand: 1, open: 4 }, { x: 60, y: 45 }), q = Math.SQRT1_2; let best = 0; for (let y = -3; y < 3; y += 0.35) best = Math.max(best, ...runs(c, q, q, 0, y, 30).filter(r => !r[0]).map(r => r[1])); T.ok(near(best, 4, 0.06), `3: chain link, 4 mm between strands: ${best.toFixed(2)}`);
    const a = bd("webbing"), b = bd("webbing", { strand: 2.5, open: 4 }); T.ok(meshFp(base(a)) === meshFp(base(b)), "3: 0 is the mesh's own size"); T.ok(near(m.metrics.thin[1], 3), "3: the thinnest feature is the strand"); }
  // 4
  { const t = bd("chain", { outline: "tri", tip: 0 }, { x: 60, y: 45 }), p = bd("chain", { outline: "para", lean: 20 }, { x: 70, y: 45 }), n = bd("chain", { outline: "para", lean: -20 }, { x: 70, y: 45 });
    T.ok(near(t.mod.net.area, 1350) && near(p.mod.net.area, 2250) && near(n.mod.net.area, 2250), "4: the shapes' areas");
    T.ok(through(t, 20, 15) && !through(t, -29, -21) && through(p, -34, 21) && !through(p, 34, 21.9) && through(n, 34, 21) && !through(n, -34, 21.9), "4: the corners are where they should be");
    const e = bd("fine", { edge: 6 }, { x: 60, y: 45 }); let hole = 0; for (let x = -29.9; x < 30; x += 0.3) for (const y of [-22, -18, 18, 22]) if (through(e, x, y)) hole++; T.ok(!hole, "4: a 6 mm edge band is solid"); }
  // 5
  for (const [o, z, l, re, fixed] of [[{ open: 1, strand: 0.8 }, null, "bad", /too many/, 0], [{ open: 30, edge: 7 }, { x: 20, y: 20 }, "bad", /No opening fits/, 0], [{ strand: 0.3 }, { x: 40, y: 40 }, "bad", /nozzle/, 1], [{ strand: 0.5 }, { x: 40, y: 40 }, "warn", /two lines/, 1], [{ open: 1.2 }, { x: 40, y: 40 }, "warn", /strings/, 1], [{ layers: 6 }, null, "info", /stiffer/, 0]]) {
    const m = bd("webbing", o, z), c = m.checks.find(q => q.lvl === l && re.test(q.msg)); T.ok(c && m.metrics.watertight, `5: ${JSON.stringify(o)}: ${l}`);
    if (fixed && c) { const v = c.fix.apply({ mount: { ...m.recipe.netting.mount }, print: m.recipe.print }); T.ok(!bd("webbing", v.mount, z).checks.some(q => re.test(q.msg)), `5: its button clears it`); } }
  for (const pr of [{ nozzle: 1 }, { minWall: 1.2 }]) { const m = bd("chain", null, { x: 40, y: 40 }, pr), c = m.checks.filter(q => /^Strand/.test(q.msg)), v = c[0].fix.apply({ mount: { ...m.recipe.netting.mount }, print: m.recipe.print }); T.ok(c.length === 1 && !lv(bd("chain", v.mount, { x: 40, y: 40 }, pr), "bad").concat(lv(bd("chain", v.mount, { x: 40, y: 40 }, pr), "warn")).length, `5: ${JSON.stringify(pr)}: one message, and its button clears it`); }
  { const t = Date.now(), m = bd("fine", null, { x: 3000, y: 8 }); T.ok(m.metrics.watertight && Date.now() - t < 4000, `5: a 3 m strip builds in ${Date.now() - t} ms`); }
  for (const o of [{ mesh: "constructor", outline: "toString", strand: "a", open: null, layers: 1e9, edge: -5, angle: 0 }, { layerH: -1, lean: 1e9, tip: -50 }]) T.ok(bd("webbing", o).metrics.watertight, `5: ${JSON.stringify(o)}`);
  // 6
  for (const p of ["webbing", "round"]) T.ok(meshFp(bd(p).print) === meshFp(bd(p, null, null, { scale: 24 }).print), `6: ${p}: the scale changes nothing`);
  for (const [o, want] of [[{}, "window-net-square-150x100.stl"], [{ mesh: "round", outline: "para" }, "window-net-round-holes-150x100-parallelogram.stl"], [{ mesh: "triangle", outline: "tri" }, "window-net-triangles-150x100-triangle.stl"]]) { const f = AS.fileName(bd("webbing", o)), said = N.describeTokens(N.parseExportName(N.accessoryName({ atag: "A1b2c3d", stem: f }))).map(x => x.join(": ")).join(" | "); T.ok(f === want && /mesh, 150 × 100 mm/.test(said) && /mesh, 150 × 100 mm/.test(N.describeTokens(N.parseExportName(N.accessoryName({ atag: "A1b2c3d", stem: f.replace(".stl", ".3mf") }))).map(x => x.join(": ")).join(" | ")) && /fit a window/.test(said), `6: ${f}: ${said}`); }
};
