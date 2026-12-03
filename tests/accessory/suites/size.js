"use strict";
// the size sweep for the four items whose rules did not change: identical to v0.7.0 at every size
const { build, recipeOf, meshFp } = require("./common.js");
module.exports = T => {
  const A = T.A, O = T.O, M = A["modules/index.js"].MODULES, R = A["recipe.js"]; let n = 0, same = 0;
  for (const mod of ["pallet", "extinguisher", "gascan", "tools"]) for (const p of Object.keys(M[mod].presets)) {
    const nat = R.naturalSize(mod, p), cases = [];
    (T.quick ? [0.5, 2] : [0.5, 0.75, 1.5, 2]).forEach(f => cases.push([{ x: nat.x * f, y: nat.y * f, z: nat.z * f }, true]));
    if (!T.quick) ["x", "y", "z"].forEach(a => cases.push([Object.assign({}, nat, { [a]: nat[a] * 1.5 }), false]));
    cases.forEach(([size, lock]) => { n++; const a = build(A, recipeOf(A, mod, p, { scale: 12 }, size, lock)), b = build(O, recipeOf(O, mod, p, { scale: 12 }, size, lock));
      if (meshFp(a.print) === meshFp(b.print)) same++; else T.ok(false, `${mod}/${p} at ${JSON.stringify(size)}: differs from v0.7.0`); });
  }
  T.ok(same === n, `${same}/${n} sized builds identical (pallet, extinguisher, gas can, tools)`);
};
