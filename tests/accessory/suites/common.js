"use strict";
const { fp } = require("../../golden.js");
const STANDARD = { scale: 12, scaleCustom: 10, orient: "auto", nozzle: 0.4, layer: 0.16, minWall: 0.8, thicken: false, printer: "enc256", copies: 1, gapCopies: 6 };
const build = (X, r) => X["assemble.js"].buildModel(X["recipe.js"].normalizeRecipe(r));
const recipeOf = (X, mod, preset, print, size, lock) => { const R = X["recipe.js"].defaultRecipe(mod); R[mod] = X["recipe.js"].blockDefault(mod, preset); if (print) R.print = Object.assign({}, R.print, print);
  if (size) R[mod].size = size; if (lock !== undefined) R[mod].lock = lock; const P = X["modules/index.js"].MODULES[mod].presets[preset]; if (P.units) R.units = P.units; return R; };
const meshFp = m => fp(m.pos) + "/" + fp(Float64Array.from(m.idx));
const presets = X => { const M = X["modules/index.js"].MODULES, out = []; for (const k of Object.keys(M)) for (const p of Object.keys(M[k].presets)) out.push([k, p]); return out; };
// v0.24.0: a v0.7.0 recipe without the keys the app retired (print.material, the per-item colour keys)
const stripRetired = r => { const o = JSON.parse(JSON.stringify(r)); if (o.print) delete o.print.material;
  for (const v of Object.values(o)) if (v && typeof v === "object" && v.mount) for (const k of Object.keys(v.mount)) if (/^c_|^color$/.test(k)) delete v.mount[k]; return o; };
module.exports = { STANDARD, build, recipeOf, meshFp, presets, fp, stripRetired };
