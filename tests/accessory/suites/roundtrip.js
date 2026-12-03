"use strict";
// recipes: encode → decode → normalise is stable; v1 / v2 load; the standard crawler link builds the standard block
const { build, recipeOf, presets, STANDARD } = require("./common.js");
module.exports = T => {
  const A = T.A, K = A["kernel.js"], R = A["recipe.js"], AS = A["assemble.js"]; let n = 0, good = 0;
  presets(A).forEach(([mod, p]) => { const r = R.normalizeRecipe(recipeOf(A, mod, p, STANDARD)); n++;
    const back = R.normalizeRecipe(K.decodeRecipe(K.encodeRecipe(r))); if (JSON.stringify(back) === JSON.stringify(r)) good++; else T.ok(false, `${mod}/${p}: round trip changed the recipe`); });
  T.ok(good === n, `${good}/${n} recipes survive the link round trip`);
  // the standard crawler link (decision 4): block s8, in, 15⅝ × 7⅝ × 7⅝ in, 1/12, PLA, enc256, 1 copy, 6 mm
  const link = { v: 3, module: "block", units: "in", print: STANDARD, block: { preset: "s8", size: { x: 396.88, y: 193.68, z: 193.68 }, lock: true } };
  const enc = K.encodeRecipe(link), m = build(A, K.decodeRecipe(enc));
  const sz = m.metrics.size.map(v => +v.toFixed(2));
  T.ok(JSON.stringify(sz) === JSON.stringify([33.07, 16.14, 16.14]), `standard link: model ${sz.join(" × ")} mm`);
  T.ok(AS.fileName(m) === "cinder-block-stretcher-8x8x16-1to12.stl", `standard link: ${AS.fileName(m)}`);
  T.ok(JSON.stringify(R.normalizeRecipe(K.decodeRecipe(enc))) === JSON.stringify(R.normalizeRecipe(link)), "standard link: the recipe is kept");
  // v1 (pallet fields at the root) and v2 (full detail per item) open as their preset with a measured size
  const v1 = { v: 1, preset: "na4840", pal: { L: 1219.2, W: 1016, faces: "double" }, top: { t: 15.9 }, bot: { t: 15.9 }, str: { h: 88.9 } };
  const r1 = R.normalizeRecipe(v1); T.ok(R.isOld(v1) && r1.module === "pallet" && Math.abs(r1.pallet.size.x - 1219.2) < 0.01, "v1 pallet link opens as the pallet preset at its size");
  const v2 = { v: 2, module: "extinguisher", units: "in", print: { scale: 10 }, extinguisher: { preset: "e10", cyl: { d: 120, h: 400 } } };
  const r2 = R.normalizeRecipe(v2); T.ok(R.isOld(v2) && r2.module === "extinguisher" && r2.extinguisher.preset === "e10" && build(A, r2).metrics.watertight, "v2 extinguisher link opens as its preset, measured size");
};
