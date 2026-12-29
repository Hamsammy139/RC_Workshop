"use strict";
// v0.60.0: the toolboxes (crossbox, low side, underbody) with the flatbed deck's surfaces.
//  1. the presets are the boxes the Flatbed tab's "+ Add" buttons put on a bed, and come out that size at 1/10
//  2. every preset, surface, front and hollow setting builds closed at the size typed, at four scales
//  3. typed sizes 0.2× to 5× and random options build closed with no thrown errors; what doesn't fit is left out, with a note
//  4. the details stay in printed mm at every scale; the planks are their own paint
//  5. hollow: the wall, the lid's fit, two bodies, and both fit the plate
//  6. nothing needs supports: a face that hangs flat is a ledge at most 1.2 mm deep (the lid seam, the door panels, the lid's edge)
//  7. names round-trip; no deny-listed words
const fs = require("fs"), path = require("path");
const { build, recipeOf } = require("./common.js"), { unsupported, hits, box } = require("./cargo.js");
const { scanText } = require("../../../tools/publish-check.js"), N = require("../../../src/shell/names.js");
const ROOT = path.join(__dirname, "..", "..", "..");
const rnd = (seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296)(20261227), pick = a => a[Math.floor(rnd() * a.length)];

module.exports = T => {
  const A = T.A, AS = A["assemble.js"], M = A["modules/index.js"].MODULES.toolbox, PS = Object.keys(M.presets);
  const bd = (p, mount, print, size) => { const r = recipeOf(A, "toolbox", p, Object.assign({ scale: 10 }, print), size, size ? false : undefined); Object.assign(r.toolbox.mount, mount || {}); return build(A, r); };
  const wt = m => m.metrics.watertight && !m.checks.some(c => /open edges/.test(c.msg)), part = (m, id) => m.parts.find(q => q.id === id);
  const near = (a, b, e = 0.02) => Math.abs(a - b) <= e;

  // 1. against the Flatbed tab's own "+ Add" boxes
  const ui = fs.readFileSync(path.join(ROOT, "src", "flatbed", "flatbed-ui.js"), "utf8");
  for (const p of PS) { const q = ui.match(new RegExp(`boxes\\.push\\(\\{ type: '${p}', x: null, len: (\\d+), h: (\\d+), w: (\\w+)`)), d = M.presets[p].data;
    const [len, dep] = p === "crossbox" ? [d.w, d.l] : [d.l, d.w]; // a crossbox's length runs along the truck on the flatbed, across it here
    T.ok(q && +q[1] * 10 === len && +q[2] * 10 === d.h && (q[3] === "null" || +q[3] * 10 === dep), `1: ${p}: the flatbed's box × 10 (${q ? q.slice(1).join(", ") : "not found"})`); }

  // 2. every setting
  { let n = 0, good = 0;
    for (const p of PS) for (const surface of ["diamond", "planks", "smooth"]) for (const front of ["latches", "doors", "plain"]) for (const hollow of [false, true]) for (const scale of [8, 10, 12, 24]) {
      const m = bd(p, { surface, front, hollow }, { scale }), d = M.presets[p].data, B = box(m.parts.filter(q => ["box", "lid", "planks"].includes(q.id)).map(q => q.mesh)); n++;
      if (wt(m) && [d.l, d.w, d.h].every((v, k) => near(B.size[k], v / scale)) && (surface !== "diamond" || part(m, "diamond")) && (surface !== "planks" || part(m, "planks"))) good++;
      else T.ok(false, `2: ${p} ${surface} ${front} ${hollow ? "hollow " : ""}1/${scale}: ${wt(m)} ${B.size.map(v => v.toFixed(2))}`); }
    T.ok(good === n, `2: ${good}/${n} builds closed, at the size × the scale`); }

  // 3. typed sizes and random options
  { let n = 0, good = 0;
    for (let i = 0; i < (T.quick ? 60 : 200); i++) { const p = pick(PS), d = M.presets[p].data, f = () => pick([0.02, 0.1, 0.2, 0.5, 1, 2, 5]);
      const o = { surface: pick(["diamond", "planks", "smooth"]), front: pick(["latches", "doors", "plain"]), hollow: rnd() < 0.5, hinge: rnd() < 0.5, diaPitch: 1.5 + rnd() * 6.5, diaH: 0.2 + rnd() * 0.8, plankW: 4 + rnd() * 16, grooveW: 0.3 + rnd() * 1.7, grooveD: 0.2 + rnd() * 0.6, wall: 0.4 + rnd() * 4.6, lidFit: rnd() };
      const size = { x: d.l * f(), y: d.w * f(), z: d.h * f() }; n++;
      try { const m = bd(p, o, { scale: pick([8, 10, 24]), thicken: rnd() < 0.5 }, size); if (wt(m)) good++; else T.ok(false, `3: ${p} ${JSON.stringify([o, size])}: open`); } catch (e) { T.ok(false, `3: ${p} ${JSON.stringify([o, size])}: ${e.message}`); } }
    T.ok(good === n, `3: ${good}/${n} random boxes build closed`);
    const s = bd("lowside", { hinge: true, hollow: true }, null, { x: 40, y: 20, z: 40 });
    T.ok(s.checks.some(c => /^Left out, .*door panels, hinge, diamond plate/.test(c.msg)) && s.checks.some(c => /Too small to be hollow/.test(c.msg)), "3: a tiny box says what it leaves out"); }

  // 4. printed mm at every scale
  { const proud = sc => box([part(bd("crossbox", null, { scale: sc }), "diamond").mesh]).size[2]; // sunk 0.05 mm into the lid
    T.ok(near(proud(10), 0.45) && near(proud(24), 0.45), "4: the diamonds stand 0.4 mm proud at 1/10 and 1/24");
    const m = bd("crossbox", { surface: "planks" }), pm = AS.paintMeshes(m).map(q => q.label);
    T.ok(pm.includes("Wood planks") && pm.includes("Box") && m.tiles.some(t => /^4 boards, 10\.00/.test(t.s || "")), `4: four 10 mm boards, their own paint (${pm.join(", ")})`);
    const g = hits(part(m, "planks").mesh, "x", 5, 33.8); T.ok(g.length >= 2, "4: the boards reach the ends"); }

  // 5. hollow
  for (const p of PS) { const m = bd(p, { hollow: true, front: "plain" }), b = part(m, "box").mesh, h = hits(b, "x", 0, 8), plug = part(m, "plug").mesh, fp = m.print.fp, bed = m.print.bed;
    const open = h[2] - h[1], gap = (open - box([plug]).size[0]) / 2;
    T.ok(h.length === 4 && near(h[1] - h[0], 1.6) && near(gap, 0.2) && AS.bodyMeshes(m).length === 2, `5: ${p}: wall ${(h[1] - h[0]).toFixed(2)}, lid clearance ${gap.toFixed(2)}, box and lid`);
    T.ok(fp[0] <= bed[0] && fp[1] <= bed[1], `5: ${p}: both on the plate (${fp.map(v => v.toFixed(0)).join(" × ")})`); }
  for (const wall of [0.8, 1, 1.6, 3]) { const m = bd("crossbox", { hollow: true, wall }), hg = box([part(m, "hinge").mesh]), pl = box([part(m, "plug").mesh]);
    T.ok(hg.mn[1] > pl.mx[1] + 0.2 && hg.mx[1] > 20.8, `5: a ${wall} mm wall: the hinge stays clear of the lid's plug (${hg.mn[1].toFixed(2)} past ${pl.mx[1].toFixed(2)})`); }
  { const m = bd("crossbox", null, null, { x: 16800, y: 4000, z: 3400 }); T.ok(wt(m) && m.metrics.tris < 60000 && m.checks.some(c => /^Diamonds spaced/.test(c.msg)), `3: a 1.7 m box still builds (${m.metrics.tris} triangles), its diamonds spread out`); }
  for (const grooveD of [0.2, 0.4, 0.8]) { const z = [...new Set(Array.from(part(bd("lowside", { surface: "planks", grooveD }), "planks").mesh.pos).filter((_, k) => k % 3 === 2).map(v => +v.toFixed(3)))].sort((a, b) => b - a); T.ok(near(z[0] - z[1], grooveD, 0.002), `4: a ${grooveD} mm groove is that deep (${(z[0] - z[1]).toFixed(3)})`); }
  T.ok(bd("crossbox", { hollow: true, wall: 0.5 }).checks.some(c => c.lvl === "bad" && /Hollow wall/.test(c.msg) && c.fix), "5: a thin wall fails, with a fix");

  // 6. no supports
  const LEDGE = [[0, 0]].concat(...[0.6, 1.2].map(r => [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [r, -r], [-r, r], [-r, -r]]));
  for (const p of PS) for (const o of [{}, { surface: "planks" }, { hollow: true, hinge: true }, { front: "latches", hollow: true }, { hollow: true, hinge: true, wall: 0.8 }, { hollow: true, wall: 3, lidFit: 1 }, { front: "doors", hinge: true }]) { const m = bd(p, o);
    const bad = ["main", "lid"].flatMap(g => unsupported({ parts: m.print.shells.filter(q => q.group === g && q.id !== "diamond") }, null, LEDGE)); // the diamonds only face up
    T.ok(!bad.length, `6: ${p} ${JSON.stringify(o)}: no supports${bad.length ? ": " + bad.slice(0, 3).join(" ") : ""}`); }

  // 7. names and words
  { const words = [M.label, M.mountLegend, M.moreLegend], want = { crossbox: "toolbox-crossbox-diamond-1to10.stl", lowside: "toolbox-low-side-diamond-1to10.stl", underbody: "toolbox-underbody-1to10.stl" };
    for (const p of PS) { const m = bd(p), fn = AS.fileName(m), r = N.parseExportName(N.accessoryName({ atag: "A1b2c3d", stem: fn })); words.push(fn, M.presets[p].label, ...m.checks.map(c => c.msg), ...m.tiles.map(t => `${t.k} ${t.v} ${t.s || ""}`));
      T.ok(fn === want[p] && r.ok && r.kind === "acc" && /Scale: 1\/10/.test(N.describeTokens(r).map(x => x.join(": ")).join(" | ")), `7: ${fn} reads back`); }
    T.ok(AS.fileName(bd("crossbox", { surface: "planks", hollow: true })) === "toolbox-crossbox-planks-hollow-1to10.stl", "7: the surface and hollow are in the name");
    for (const row of [...M.mountRows, ...M.moreRows]) words.push(row.label, row.tip || "", ...(row.options || []).map(o => o[1]));
    const h = scanText(words.join(" | ") + fs.readFileSync(path.join(ROOT, "src", "accessory", "modules", "toolbox.js"), "utf8")).map(x => x.word); T.ok(!h.length, `7: no deny-listed words ${h.join(", ")}`); }
};
