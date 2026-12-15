"use strict";
// the fold-in builds what v0.7.0 builds: every preset at its own size, at the standalone defaults and the standard crawler settings
const { STANDARD, build, recipeOf, meshFp, presets } = require("./common.js");
function unzipStored(u8) { const out = {}, dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let o = 0;
  while (o + 30 <= u8.length && dv.getUint32(o, true) === 0x04034b50) { const n = dv.getUint16(o + 26, true), x = dv.getUint16(o + 28, true), sz = dv.getUint32(o + 18, true);
    const name = Buffer.from(u8.slice(o + 30, o + 30 + n)).toString(); out[name] = Buffer.from(u8.slice(o + 30 + n + x, o + 30 + n + x + sz)).toString("latin1"); o += 30 + n + x + sz; } return out; }
module.exports = T => {
  const A = T.A, O = T.O; let n = 0, same = 0, stl = 0, mf = 0;
  const inOracle = O["modules/index.js"].MODULES; // v0.11.0: the gate dome is new (its own suite checks it)
  presets(A).filter(([mod]) => inOracle[mod]).forEach(([mod, p]) => [null, STANDARD].forEach(pr => {
    const a = build(A, recipeOf(A, mod, p, pr)), b = build(O, recipeOf(O, mod, p, pr)); n++;
    if (meshFp(a.print) === meshFp(b.print) && JSON.stringify(a.checks.map(c => [c.lvl, c.msg])) === JSON.stringify(b.checks.map(c => [c.lvl, c.msg])) && JSON.stringify(a.tiles).replace(/ · same proportions as the preset/g, "") === JSON.stringify(b.tiles.filter(t => t.k !== "Filament"))) same++; // §8.4: the Cores tile adds that note; v0.24.0: the Filament tile is gone
    else T.ok(false, `${mod}/${p}${pr ? " standard" : ""}: differs from v0.7.0`);
    const sa = A["export.js"].stlBinary(a.print, "x"), sb = O["export.js"].stlBinary(b.print, "x");
    if (Buffer.compare(Buffer.from(sa.slice(80)), Buffer.from(sb.slice(80))) === 0) stl++; else T.ok(false, `${mod}/${p}: STL bytes differ`);
    const pm = (X, m) => X["assemble.js"].paintMeshes(m).map(q => ({ name: q.label, mesh: q.mesh, color: q.color }));
    const za = unzipStored(A["export.js"].make3MF(pm(A, a), a.recipe, "t")), zb = unzipStored(O["export.js"].make3MF(pm(O, b), b.recipe, "t"));
    const norm = z => Object.fromEntries(Object.entries(z).map(([k, v]) => [k, v.replace(/<metadata name="Application">[^<]*<\/metadata>/, "")]));
    // v0.24.0: the embedded recipe drops print.material and the accessory colour keys; compare it with v0.7.0's recipe loaded by today's app
    const RJ = "Metadata/rc-accessory-recipe.json"; if (zb[RJ]) zb[RJ] = JSON.stringify(A["recipe.js"].normalizeRecipe(JSON.parse(zb[RJ])), null, 1);
    if (JSON.stringify(norm(za)) === JSON.stringify(norm(zb))) mf++; else T.ok(false, `${mod}/${p}: 3MF differs`);
  }));
  T.ok(same === n, `${same}/${n} preset builds identical to v0.7.0 (mesh, checks, tiles)`);
  T.ok(stl === n, `${stl}/${n} STL bodies identical (apart from the 80-byte header)`);
  T.ok(mf === n, `${mf}/${n} 3MF packages identical (apart from the application name)`);
};
