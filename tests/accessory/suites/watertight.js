"use strict";
// every preset closed at half, own and double size
const { build, recipeOf, presets } = require("./common.js");
module.exports = T => {
  const A = T.A, R = A["recipe.js"]; let n = 0, good = 0;
  presets(A).forEach(([mod, p]) => (T.quick ? [1] : [0.5, 1, 2]).forEach(f => { const nat = R.naturalSize(mod, p), m = build(A, recipeOf(A, mod, p, { scale: 12 }, { x: nat.x * f, y: nat.y * f, z: nat.z * f }, true)); n++;
    if (m.metrics.watertight && !m.checks.some(c => /open edges/.test(c.msg))) good++; else T.ok(false, `${mod}/${p} ${f}×: open edges`); }));
  T.ok(good === n, `${good}/${n} builds watertight`);
};
