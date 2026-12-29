"use strict";
// v0.65.0 (Roof_Rack_Accessory_Spec.md): the roof rack.
//  1. every preset builds closed, at the length and width typed, with the feet and holes where the spec puts them
//  2. nothing needs supports, and everything lies on the plate and fits a 256 mm bed
//  3. random options and sizes build closed, with no thrown error, supports, or screw that breaks out or meets another
//  4. the screws are stock lengths up to 10 mm; the washer plates stay out of the views; the weight leaves them out
//  5. the height comes from the options, whatever a file says; the scale changes nothing
//  6. every check fires and its fix works
//  7. names round-trip; no deny-listed words
const fs = require("fs"), path = require("path");
const { build, recipeOf, meshFp } = require("./common.js"), { unsupported, hits, box } = require("./cargo.js");
const { scanText } = require("../../../tools/publish-check.js"), N = require("../../../src/shell/names.js");
const ROOT = path.join(__dirname, "..", "..", "..");
const rnd = (seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)(20261229), pick = a => a[Math.floor(rnd() * a.length)];

module.exports = T => {
  const A = T.A, AS = A["assemble.js"], M = A["modules/index.js"].MODULES.roofrack, PS = Object.keys(M.presets);
  const rec = (p, mount, print, size) => { const r = recipeOf(A, "roofrack", p, print || {}, size); Object.assign(r.roofrack.mount, mount || {}); return r; };
  const bd = (...a) => build(A, rec(...a)), near = (a, b, e = 0.02) => Math.abs(a - b) <= e;
  const wt = m => m.metrics.watertight && !m.checks.some(c => /open edges/.test(c.msg)), meshes = (m, f) => m.parts.filter(f).map(q => q.mesh);
  const rack = m => meshes(m, q => q.group === "main"), sides = m => m.parts.filter(q => q.paint === "sides");
  // the part-by-part check on the plate: a hole's rim is within 1.5 mm of its wall
  const hang = m => ["main", "left", "right", "front", "rear"].flatMap(g => unsupported({ parts: m.print.shells.filter(q => q.group === g) }));
  // every foot hole is open to its full depth in the whole rack, whatever crosses it, and the M3 screw doesn't reach its end
  const open = m => { const S = m.mod.screws, o = m.recipe.roofrack.mount, all = rack(m), mx = m.mod.drill.holes; return mx.every(([x, y]) => { const zs = all.map(q => { const h = hits(q, "z", x + 0.01, y + 0.013); return h.length ? h[0] : Infinity; }), foot = Math.min(...zs), lo = Math.min(...m.parts.filter(q => q.id === "foot").flatMap(q => { const b = box([q.mesh]); return b.mn[0] < x && b.mx[0] > x && b.mn[1] < y && b.mx[1] > y ? [b.mn[2]] : []; })); return foot - lo >= S.depth - 0.01 && S.m3 - (o.washers ? o.washerT : 0) - 1 < S.depth; }); };
  // no screw meets another: a side screw (M2, 1.0 radius, 5.5 deep at most) against the foot screws and the ends' screws
  const clash = m => { const S = m.mod.screws, [L, W] = m.mod.drill.outline, out = [], H = m.mod.drill.holes;
    if (!S.nSide) return out; const reach = S.m2 - (m.recipe.roofrack.mount.sideT - 1.2);
    if (reach > 5.5 + 1e-6) out.push(`M2 ${reach.toFixed(2)} into a 5 mm frame`);
    for (const x of S.sx) for (const y of S.sy) if (Math.abs(Math.abs(x) - L / 2) < reach + 1 && Math.abs(Math.abs(y) - W / 2) < reach + 1) out.push(`corner ${x.toFixed(1)},${y.toFixed(1)}`);
    for (const [hx, hy] of H) if (W / 2 - Math.abs(hy) - 1.5 < reach) out.push(`foot ${hx.toFixed(1)}`); return out; };

  // 1 + 2. presets
  const want = { p140: [[112, 109], 4], p110: [[82, 99], 4], p190: [[162, 109], 6], b140: [[104, 101], 4], b190: [[154, 101], 6], c110: [[82, 99], 4] };
  for (const p of PS) { const m = bd(p), d = M.presets[p].data, B = box(meshes(m, q => !q.loose)), H = m.mod.drill.holes, sp = k => Math.max(...H.map(h => h[k])) - Math.min(...H.map(h => h[k]));
    T.ok(wt(m) && near(B.size[0], d.x) && near(B.size[1], d.y) && near(B.mn[2], 0), `1: ${p}: closed, ${B.size.map(v => v.toFixed(1)).join(" × ")}`);
    T.ok(H.length === want[p][1] && near(sp(0), want[p][0][0]) && near(sp(1), want[p][0][1]), `1: ${p}: ${H.length} holes ${sp(0)} × ${sp(1)} apart`);
    const all = rack(m), blind = H.every(([x, y]) => { const h = hits(m.parts.find(q => q.id === "foot" && box([q.mesh]).mn[0] < x && box([q.mesh]).mx[0] > x && box([q.mesh]).mn[1] < y && box([q.mesh]).mx[1] > y).mesh, "z", x + 0.01, y + 0.013); return h.length === 2 && near(h[0], 10) && near(h[1], 14); });
    T.ok(blind && all.length > 8, `1: ${p}: each foot hole is 10 deep and stops 4 below the top`);
    const bad = hang(m), P = box(m.print.shells.map(q => q.mesh)); T.ok(!bad.length, `2: ${p}: no supports ${bad.slice(0, 3).join(" ")}`);
    T.ok(m.print.shells.length && ["main", "left", "right", "front", "rear", "washer0"].every(g => { const s = m.print.shells.filter(q => q.group === g).map(q => q.mesh); return !s.length || near(box(s).mn[2], 0); }) && P.size[0] <= 256 && P.size[1] <= 256, `2: ${p}: flat on the plate, ${P.size.map(v => v.toFixed(0)).join(" × ")}`);
    T.ok(!m.checks.some(c => c.lvl === "bad" || c.lvl === "warn"), `1: ${p}: no warnings ${m.checks.filter(c => c.lvl === "bad" || c.lvl === "warn").map(c => c.msg).join(" ")}`);
    T.ok(!clash(m).length, `1: ${p}: no screw meets another ${clash(m).join("; ")}`); }
  for (const [p, o] of [["c110", {}], ["c110", { footF: 5, footR: 5 }], ["c110", { washers: false }], ["p140", { slatT: 6 }], ["b140", { frameH: 5 }], ["b190", {}]]) T.ok(open(bd(p, o)), `1: ${p} ${JSON.stringify(o)}: the foot holes are open to their full depth`);
  // the pieces on the plate never overlap (the boxes of the groups, 4 apart)
  for (const p of ["b140", "b190", "p190"]) { const m = bd(p), g = [...new Set(m.print.shells.map(q => q.group))].map(k => box(m.print.shells.filter(q => q.group === k).map(q => q.mesh)));
    T.ok(g.every((a, i) => g.every((b, j) => i >= j || [0, 1].some(k => a.mx[k] < b.mn[k] - 3.9 || b.mx[k] < a.mn[k] - 3.9))), `2: ${p}: ${g.length} pieces, 4 mm apart`); }

  // 3. random
  { let n = 0, good = 0; const R = Object.fromEntries([...M.mountRows, ...M.moreRows].map(r => [r.k.slice(6), r]));
    for (let i = 0; i < (T.quick ? 60 : 200); i++) { const o = {}; n++;
      for (const [k, r] of Object.entries(R)) if (rnd() < 0.6) o[k] = r.options ? pick(r.options)[0] : r.type === "bool" ? rnd() < 0.5 : r.type === "int" ? Math.round(r.min + rnd() * (r.max - r.min)) : +(r.min + rnd() * (r.max - r.min)).toFixed(2);
      const size = rnd() < 0.3 ? undefined : { x: Math.round(60 + rnd() * 240), y: Math.round(60 + rnd() * 160) }, tag = JSON.stringify([o, size]);
      try { const p = pick(PS), m = bd(p, o, {}, size && { ...size, z: 1 }), B = box(meshes(m, q => !q.loose)), d = size || M.presets[p].data, bad = hang(m), c = clash(m).concat(open(m) ? [] : ["foot hole blocked"]);
        if (wt(m) && near(B.size[0], d.x) && near(B.size[1], d.y) && !bad.length && !c.length) good++;
        else T.ok(false, `3: ${p} ${tag}: ${wt(m) ? "" : "open "}${B.size.map(v => v.toFixed(1))} ${bad.slice(0, 2).join(" ")} ${c.join("; ")}`); } catch (e) { T.ok(false, `3: ${tag}: ${e.message}`); } }
    T.ok(good === n, `3: ${good}/${n} random racks build closed, the size typed, with no supports`);
    for (const s of [{ x: 5, y: 5 }, { x: 60, y: 60 }, { x: 1500, y: 60 }, { x: 60, y: 900 }]) for (const p of ["p140", "b140", "c110"]) T.ok(wt(bd(p, null, null, { ...s, z: 1 })), `3: ${p} ${s.x} × ${s.y}`);
    for (const o of [{ style: "x", slatW: "a", bars: 1e9, footRows: -3, sideT: null }, { footF: 5, footR: 25 }]) T.ok(wt(bd("p140", o)), `3: ${JSON.stringify(o)}`); }

  // 4. screws, washers, weight
  { const m = bd("b140"), b = m.mod.bom.join(" | "), S = m.mod.screws; T.ok([6, 8, 10].includes(S.m3) && [6, 8, 10].includes(S.m2) && /4 × M3 × 10/.test(b) && /17|18|20 × M2 × 8/.test(b), `4: ${b}`);
    const t = m => +m.tiles.find(x => x.k === "On the roof").v.slice(1); T.ok(t(m) === t(bd("b140", { washers: false })) && Math.abs(t(m) - 80) < 3, `4: ${t(m)} g, the washer plates left out`);
    T.ok(m.parts.filter(q => q.loose).length === 4 && AS.bodyMeshes(m).map(q => q.body).sort().join() === "front,left,rack,rear,right,washers", "4: a body for each piece");
    T.ok(sides(m).length === 4 && sides(bd("b140", { rear: "open" })).length === 3 && near(box(meshes(bd("b140", { rear: "open" }), q => !q.loose)).size[1], 125), "4: an open rear leaves one side off");
    T.ok(near(m.metrics.size[0], 140) && near(m.metrics.size[1], 125) && near(m.metrics.size[2], 29), `4: the Size tile counts the sides (${m.metrics.size.map(v => v.toFixed(1))})`);
    const svg = A["drawing.js"] && A["drawing.js"].drawingSVG ? A["drawing.js"].drawingSVG(m, {}) : null; if (svg) T.ok((svg.match(/<circle[^>]*r="1.6"/g) || []).length === 4 && /DRILL TEMPLATE/.test(svg), "4: the drill template has the four holes"); }

  { const f = bd("b140").parts.find(q => q.id === "front").mesh, h = hits(f, "y", 68, 20); T.ok(h.length === 10 && near(h[1] - h[0], 14) && near(h[9] - h[8], 14) && near(h[3] - h[2], 6), `4: an end panel's corner posts stand on their screws (${h.map(v => v.toFixed(2)).join(" ")})`); } // 6 wide they came out at 1.15 against 1.5

  // 5. height and scale
  { const rc = A["recipe.js"], r = rec("b140", { sideH: 20, footF: 12 }), n = rc.normalizeRecipe(Object.assign(JSON.parse(JSON.stringify(r)), { roofrack: Object.assign(JSON.parse(JSON.stringify(r.roofrack)), { size: { x: 150, y: 120, z: 999 }, lock: true }) }));
    const q = (n.recipe || n).roofrack; T.ok(q.size.z === 38 && q.size.x === 150 && q.lock === false, `5: the height comes from the options (${JSON.stringify(q.size)}, lock ${q.lock})`);
    T.ok(meshFp(bd("b140", null, { scale: 10 }).print) === meshFp(bd("b140", null, { scale: 24 }).print), "5: the scale changes nothing"); }

  // 6. checks
  for (const [re, p, o, s] of [[/^Too small/, "p140", {}, { x: 40, y: 50, z: 1 }], [/^Slats 1.5/, "p140", { slatT: 1.5 }], [/flexes/, "p190", { footRows: 2 }], [/tall may snap/, "b140", { sideH: 25 }]]) {
    const r = rec(p, o, {}, s), c = build(A, r).checks.find(c => re.test(c.msg)), v = c && c.fix && c.fix.apply({ ...r.roofrack, print: r.print });
    const after = v && build(A, { ...r, roofrack: { preset: v.preset, size: v.size, lock: v.lock, mount: v.mount } }); T.ok(after && !after.checks.some(c => re.test(c.msg)), `6: ${re}: ${c ? c.msg : "never fires"}`); }
  T.ok(bd("b190").checks.some(c => /on the roof/.test(c.msg)) && !bd("p140").checks.some(c => /on the roof/.test(c.msg)), "6: over 100 g gets a note");

  // 7. names and words
  { const words = [M.label, M.sizeNote], W = { p140: "roof-platform-140x125.stl", b190: "roof-basket-190x125.stl", c110: "roof-crossbars-110x115.stl" };
    for (const p of PS) { const m = bd(p), fn = AS.fileName(m), r = N.parseExportName(N.accessoryName({ atag: "A1b2c3d", stem: fn })), said = N.describeTokens(r).map(x => x.join(": ")).join(" | ");
      words.push(fn, M.presets[p].label, ...m.checks.map(c => c.msg), ...m.tiles.map(t => `${t.k} ${t.v} ${t.s || ""}`), ...m.mod.bom);
      T.ok((!W[p] || fn === W[p]) && r.ok && r.kind === "acc" && /Scale: none/.test(said) && said.includes(`Roof rack: ${M.presets[p].data.x} × ${M.presets[p].data.y} mm`), `7: ${fn}: ${said}`); }
    const c = AS.fileName(bd("p140", null, { copies: 2 }, { x: 140.5, y: 125, z: 1 })), said = N.describeTokens(N.parseExportName(N.accessoryName({ atag: "A1b2c3d", stem: c }))).map(x => x.join(": ")).join(" | "); T.ok(/140.5 × 125 mm/.test(said) && /Copies: 2/.test(said), `7: ${c}: ${said}`);
    for (const row of [...M.mountRows, ...M.moreRows]) words.push(row.label, row.tip || "", ...(row.options || []).map(o => o[1]));
    const h = scanText(words.join(" | ") + fs.readFileSync(path.join(ROOT, "src", "accessory", "modules", "roofrack.js"), "utf8")).map(x => x.word); T.ok(!h.length, `7: no deny-listed words ${h.join(", ")}`); }
};
