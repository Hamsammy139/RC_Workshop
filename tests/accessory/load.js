/* Loads the accessory generator's pure modules headless (Node vm): the current sources (src/kernel + src/accessory) or the frozen
   standalone v0.7.0 (oracles/…). viewer.js, drawing.js and app.js need a page and are not loaded. Returns the __ACC registry. */
"use strict";
const fs = require("fs"), vm = require("vm"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const ORDER = ["earcut.js", "csg.js", "kernel.js", "fields.js", "shapes.js", "modules/pallet.js", "modules/extinguisher.js", "modules/gascan.js", "modules/block.js", "modules/tools.js", "modules/gate.js", "modules/gearkit.js", "modules/cooler.js", "modules/ammocan.js", "modules/drum.js", "modules/propane.js", "modules/traction.js", "modules/sparetire.js", "modules/tote.js", "modules/crate.js", "modules/bucket.js", "modules/waterjug.js", "modules/lumber.js", "modules/ladder.js", "modules/haybale.js", "modules/firewood.js", "modules/cone.js", "modules/toolbox.js", "modules/roofrack.js", "modules/netting.js", "modules/index.js", "recipe.js", "assemble.js", "export.js"];
const SHARED = new Set(["earcut.js", "csg.js", "shapes.js"]);
const ORACLE = path.join(ROOT, "oracles", "rc_accessory_generator_v0.7.0_frozen-2026-11-11.html");
function run(sources) {
  const ctx = { console, TextEncoder, TextDecoder, btoa: s => Buffer.from(s, "latin1").toString("base64"), atob: s => Buffer.from(s, "base64").toString("latin1") };
  ctx.self = ctx; ctx.__ACC = {}; vm.createContext(ctx);
  sources.forEach(([name, src]) => vm.runInContext(src, ctx, { filename: name }));
  return ctx.__ACC;
}
// v0.13.0: export.js writes through the page's one STL / ZIP writer, src/shell/zip.js, loaded first
// v0.28.0 (R2): the shared kernel files come from tools/kernel-libs.js (earcut.js / csg.js are made from the Flatbed's copies)
const { kernelText } = require(path.join(ROOT, "tools", "kernel-libs.js"));
function loadCurrent() { return run([["zip.js", fs.readFileSync(path.join(ROOT, "src", "shell", "zip.js"), "utf8")]].concat(ORDER.filter(n => SHARED.has(n) || fs.existsSync(path.join(ROOT, "src", "accessory", n))).map(n => [n, SHARED.has(n) ? kernelText(n) : fs.readFileSync(path.join(ROOT, "src", "accessory", n), "utf8")]))); }
function loadOracle() {
  const html = fs.readFileSync(ORACLE, "utf8"), js = html.slice(html.indexOf("self.__ACC = self.__ACC || {};"), html.lastIndexOf("</script>"));
  const parts = js.split(/^\/\/ ---- (.+?) ----\n/m), map = {};
  for (let i = 1; i < parts.length; i += 2) map[parts[i]] = parts[i + 1];
  return run(ORDER.filter(n => map[n]).map(n => [n, map[n]])); // v0.22.0: the bed-gear modules are not in the oracle
}
module.exports = { loadCurrent, loadOracle, ORDER, ROOT, ORACLE };
