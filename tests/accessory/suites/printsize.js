"use strict";
// v0.11.1: sizes in printed millimetres (Accessory_Printed_Size_Spec.md). The panel shows printed = real × scale and stores a typed
// printed size as printed ÷ scale (D7), so the recipe format, the modules and the tags are unchanged. This suite checks the pure side:
//  1. at every preset's own size, at six scales, the build, the file name and the normalised recipe are v0.7.0's (the oracle)
//  2. a printed size typed (through setSize with printed ÷ scale) builds to that size (block: its bounding box = the typed mm)
//  3. keepPrintedSizes: a scale change keeps a changed size's printed mm, leaves a preset size and the gate dome alone
//  4. no limits: 0.2× and 5× of every preset build without throwing; block presets stay closed; no "at its limit" line;
//     clampSize keeps any positive size, floors at 0.01 real mm, and falls back to the preset for 0 / negative / NaN
//  5. older recipes (inside the old limits) normalise exactly as v0.7.0 normalised them
//  6. names: a changed size adds -<x>x<y>x<z>mm after the scale; names.js reads it back
const path = require("path");
const { build, recipeOf, meshFp, presets, stripRetired } = require("./common.js");
module.exports = T => {
  const A = T.A, O = T.O, R = A["recipe.js"], RO = O["recipe.js"], AS = A["assemble.js"], M = A["modules/index.js"].MODULES, K = A["kernel.js"];
  const AX = ["x", "y", "z"], old = presets(O); // the oracle's items: pallet, extinguisher, gas can, block, tools

  // 1. preset sizes at six scales: same mesh and file name as v0.7.0
  { let n = 0, same = 0;
    const scales = T.quick ? [{ scale: 12 }, { scale: "custom", scaleCustom: 14.5 }] : [{ scale: 8 }, { scale: 10 }, { scale: 12 }, { scale: 18 }, { scale: 24 }, { scale: "custom", scaleCustom: 14.5 }];
    for (const [mod, p] of old) for (const sc of scales) {
      n++; const a = build(A, recipeOf(A, mod, p, sc)), b = build(O, recipeOf(O, mod, p, sc));
      const ok = meshFp(a.print) === meshFp(b.print) && AS.fileName(a, "stl") === O["assemble.js"].fileName(b, "stl");
      if (ok) same++; else T.ok(false, `${mod}/${p} at ${JSON.stringify(sc)}: differs from v0.7.0 (${AS.fileName(a, "stl")})`);
    }
    T.ok(same === n, `${same}/${n} preset builds at six scales: v0.7.0's mesh and file name`); }

  // 2. a typed printed size
  for (const sc of [12, 10, 24]) {
    const s = 1 / sc; let r = R.normalizeRecipe(recipeOf(A, "block", "s8", { scale: sc }));
    r = R.normalizeRecipe(R.setSize(r, "block", "x", 40 / s));
    const m = AS.buildModel(r), k = 40 / (R.naturalSize("block", "s8").x * s);
    T.ok(Math.abs(r.block.size.x * s - 40) < 0.01 && Math.abs(m.metrics.size[0] - 40) < 0.02, `block at 1/${sc}: X typed 40 mm → stored ${r.block.size.x} real, prints ${m.metrics.size[0].toFixed(3)} long`);
    T.ok(AX.every((a, i) => Math.abs(m.metrics.size[i] - R.naturalSize("block", "s8")[a] * s * k) < 0.02), `block at 1/${sc}: Keep proportions scaled Y and Z by the same factor (${m.metrics.size.map(v => v.toFixed(2)).join(" × ")})`);
  }
  { let r = R.normalizeRecipe(recipeOf(A, "block", "s8", { scale: 12 })); r.block.lock = false; r = R.normalizeRecipe(R.setSize(r, "block", "z", 25 * 12));
    const m = AS.buildModel(r), n = R.naturalSize("block", "s8");
    T.ok(Math.abs(m.metrics.size[2] - 25) < 0.02 && Math.abs(m.metrics.size[0] - n.x / 12) < 0.02, `block, Keep proportions off: Z typed 25 → ${m.metrics.size[2].toFixed(2)} high, X stays ${m.metrics.size[0].toFixed(2)}`); }
  { const r0 = R.normalizeRecipe(recipeOf(A, "extinguisher", Object.keys(M.extinguisher.presets)[0], { scale: 12 })), ax = R.axesOf("extinguisher", r0.extinguisher.preset);
    const pair = (ax.links || [])[0];
    if (pair) { const r1 = r0; r1.extinguisher.lock = false; const r = R.normalizeRecipe(R.setSize(r1, "extinguisher", pair[0], 30 * 12));
      T.ok(Math.abs(r.extinguisher.size[pair[0]] / 12 - 30) < 0.01 && r.extinguisher.size[pair[0]] === r.extinguisher.size[pair[1]], `extinguisher: linked axes ${pair.join("/")} stay equal at a typed 30 mm`); }
    else T.ok(true, "extinguisher: first preset has no linked axes"); }

  // 3. keepPrintedSizes
  { const base = R.normalizeRecipe(recipeOf(A, "block", "s8", { scale: 12 }));
    const typed = R.normalizeRecipe(R.setSize(base, "block", "x", 40 * 12)), printed0 = AX.map(a => typed.block.size[a] / 12);
    for (const to of [10, 8, 24, "custom"]) {
      const R1 = JSON.parse(JSON.stringify(typed)); R1.print.scale = to; if (to === "custom") R1.print.scaleCustom = 14.5;
      const { R: out, kept } = R.keepPrintedSizes(typed, R1), s1 = K.scaleFactor(out.print), n = R.normalizeRecipe(out);
      const p1 = AX.map(a => n.block.size[a] * s1), m = AS.buildModel(n);
      T.ok(kept.includes("block") && AX.every((a, i) => Math.abs(p1[i] - printed0[i]) < 0.01) && Math.abs(m.metrics.size[0] - 40) < 0.02,
        `scale 1/12 → ${to === "custom" ? "1/14.5" : "1/" + to}: the typed block keeps ${p1.map(v => v.toFixed(2)).join(" × ")} mm (prints ${m.metrics.size[0].toFixed(2)} long)`);
      const nonBlock = Object.keys(M).filter(k => k !== "block" && !M[k].modelSize && n[k]);
      T.ok(nonBlock.every(k => JSON.stringify(n[k]) === JSON.stringify(typed[k])) && !kept.some(k => k !== "block"), `scale → ${to}: items at their preset size are not rewritten (${nonBlock.join(", ")})`);
    }
    const back = (() => { const R1 = JSON.parse(JSON.stringify(typed)); R1.print.scale = 10; const a = R.normalizeRecipe(R.keepPrintedSizes(typed, R1).R); const R2 = JSON.parse(JSON.stringify(a)); R2.print.scale = 12; return R.normalizeRecipe(R.keepPrintedSizes(a, R2).R); })();
    T.ok(AX.every(a => Math.abs(back.block.size[a] / 12 - printed0[AX.indexOf(a)]) < 0.01), `1/12 → 1/10 → 1/12: still ${AX.map(a => (back.block.size[a] / 12).toFixed(2)).join(" × ")} mm`);
    const R1 = JSON.parse(JSON.stringify(base)); R1.print.scale = 10; const r = R.keepPrintedSizes(base, R1);
    T.ok(r.kept.length === 0 && JSON.stringify(R.normalizeRecipe(r.R)) === JSON.stringify(R.normalizeRecipe(R1)), "every item at its preset size: a scale change rewrites nothing (the recipe is the plain scale change)");
    const R2 = JSON.parse(JSON.stringify(typed)); R2.print.scaleCustom = 30; const r2 = R.keepPrintedSizes(typed, R2);
    T.ok(r2.kept.length === 0, "a custom scale typed while the scale is not Custom changes nothing");
    // the gate dome (course gear): never rewritten
    const g = R.normalizeRecipe(recipeOf(A, "gate", "smooth", { scale: 12 }, { x: 80, y: 80, z: 40 })); g.module = "gate";
    const G1 = JSON.parse(JSON.stringify(g)); G1.print.scale = 24; const rg = R.keepPrintedSizes(g, G1);
    T.ok(!rg.kept.includes("gate") && JSON.stringify(rg.R.gate) === JSON.stringify(g.gate), "gate dome: a scale change never touches it");
  }

  // 4. no limits
  { let n = 0, good = 0, closed = 0, blocks = 0, limitLine = 0;
    for (const [mod, p] of presets(A)) for (const f of T.quick ? [0.2, 5] : [0.2, 0.35, 3, 5]) {
      const nat = R.naturalSize(mod, p), size = Object.fromEntries(AX.map(a => [a, nat[a] * f])); n++;
      let m = null; try { m = build(A, recipeOf(A, mod, p, { scale: 12 }, size)); good++; } catch (e) { T.ok(false, `${mod}/${p} at ${f}×: threw ${e.message}`); continue; }
      const r = R.normalizeRecipe(recipeOf(A, mod, p, { scale: 12 }, size));
      if (!AX.filter(a => a !== "z" || !M.MODULES[mod].ownHeight).every(a => Math.abs(r[mod].size[a] - Math.max(0.01, Math.round(size[a] * 100) / 100)) < 1e-9)) T.ok(false, `${mod}/${p} at ${f}×: the size was clamped (${JSON.stringify(r[mod].size)})`);
      if (mod === "block") { blocks++; if (m.metrics.watertight) closed++; else T.ok(false, `block/${p} at ${f}×: open edges`); }
      if (m.checks.some(c => /at its limit/.test(c.msg))) limitLine++;
    }
    T.ok(good === n, `${good}/${n} builds at 0.2× – 5× the preset (every item) without an error`);
    T.ok(closed === blocks, `${closed}/${blocks} block builds at 0.2× – 5× closed`);
    T.ok(limitLine === 0, `no "at its limit" line at any size (${limitLine})`);
    const nat = R.naturalSize("block", "s8"), c = R.clampSize("block", "s8", { x: 0, y: -5, z: NaN }), c2 = R.clampSize("block", "s8", { x: 0.001, y: 1e5, z: 3 });
    T.ok(c.x === nat.x && c.y === nat.y && c.z === nat.z, "clampSize: 0, negative and NaN fall back to the preset size");
    T.ok(c2.x === 0.01 && c2.y === 1e5 && c2.z === 3, `clampSize: tiny sizes floor at 0.01 real mm, large ones are kept (${JSON.stringify(c2)})`);
    const big = R.normalizeRecipe(R.setSize(R.normalizeRecipe(recipeOf(A, "block", "s8", { scale: 12 })), "block", "x", nat.x * 6));
    T.ok(Math.abs(big.block.size.x - nat.x * 6) < 0.01 && Math.abs(big.block.size.y - nat.y * 6) < 0.01, "setSize with Keep proportions: 6× is kept on every axis (no factor limit)");
  }

  // 5. older recipes inside the old limits normalise as v0.7.0 did
  { let n = 0, same = 0; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [mod, p] of old) for (let i = 0; i < (T.quick ? 1 : 3); i++) {
      const nat = R.naturalSize(mod, p), f = 0.5 + 1.5 * rnd(), lock = rnd() < 0.5, size = Object.fromEntries(AX.map(a => [a, nat[a] * (lock ? f : 0.5 + 1.5 * rnd())]));
      const ra = R.normalizeRecipe(recipeOf(A, mod, p, { scale: 12 }, size, lock)), rb = RO.normalizeRecipe(recipeOf(O, mod, p, { scale: 12 }, size, lock)); n++;
      if (JSON.stringify(ra) === JSON.stringify(stripRetired(rb))) same++; else T.ok(false, `${mod}/${p}: normalised recipe differs from v0.7.0`);
    }
    T.ok(same === n, `${same}/${n} older recipes normalise byte for byte as v0.7.0`); }

  // 6. names
  { const N = require(path.join(__dirname, "..", "..", "..", "src", "shell", "names.js"));
    const base = R.normalizeRecipe(recipeOf(A, "block", "s8", { scale: 12 })), typed = R.normalizeRecipe(R.setSize(base, "block", "x", 40 * 12));
    const f0 = AS.fileName(AS.buildModel(base), "stl"), f1 = AS.fileName(AS.buildModel(typed), "stl");
    T.ok(f0 === "cinder-block-stretcher-8x8x16-1to12.stl", `preset size: ${f0}`);
    T.ok(/-1to12-40x19\.5x19\.5mm\.stl$/.test(f1), `typed size: ${f1}`);
    const c3 = JSON.parse(JSON.stringify(typed)); c3.print.copies = 3; const f3 = AS.fileName(AS.buildModel(R.normalizeRecipe(c3)), "stl");
    T.ok(/-1to12-40x19\.5x19\.5mm-x3\.stl$/.test(f3), `typed size, 3 copies: ${f3}`);
    const nm = N.accessoryName({ atag: "A123abc", stem: f3 }), lines = N.describeTokens(N.parseExportName(nm)).map(l => l.join(": ")).join(" | ");
    T.ok(/Printed size: 40 × 19\.5 × 19\.5 mm/.test(lines) && /Scale: 1\/12/.test(lines) && /Copies: 3/.test(lines), `names.js reads ${nm}: ${lines}`);
    const l0 = N.describeTokens(N.parseExportName(N.accessoryName({ atag: "A123abc", stem: f0 }))).map(l => l.join(": ")).join(" | ");
    T.ok(/Printed size: the preset's size at that scale/.test(l0) && /Accessory: cinder block stretcher 8x8x16/.test(l0), `names.js reads the preset-size name: ${l0}`);
    const gt = AS.fileName(build(A, recipeOf(A, "gate", "smooth", null, { x: 80, y: 80, z: 40 })), "stl");
    T.ok(!/mm\.stl$/.test(gt) && !/1to/.test(gt), `gate dome: its own stem carries the size, no extra token (${gt})`);
  }
};
