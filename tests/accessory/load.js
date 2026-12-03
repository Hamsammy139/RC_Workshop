/* Loads the accessory generator's pure modules headless (Node vm): the current sources (src/kernel + src/accessory) or the frozen
   standalone v0.7.0 (oracles/…). viewer.js, drawing.js and app.js need a page and are not loaded. Returns the __ACC registry. */
"use strict";
const fs = require("fs"), vm = require("vm"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const ORDER = ["earcut.js", "csg.js", "kernel.js", "fields.js", "shapes.js", "modules/pallet.js", "modules/extinguisher.js", "modules/gascan.js", "modules/block.js", "modules/tools.js", "modules/gate.js", "modules/index.js", "recipe.js", "assemble.js", "export.js"];
const SHARED = new Set(["earcut.js", "csg.js", "shapes.js"]);
const ORACLE = path.join(ROOT, "oracles", "rc_accessory_generator_v0.7.0_frozen-2026-11-11.html");
function run(sources) {
  const ctx = { console, TextEncoder, TextDecoder, btoa: s => Buffer.from(s, "latin1").toString("base64"), atob: s => Buffer.from(s, "base64").toString("latin1") };
  ctx.self = ctx; ctx.__ACC = {}; vm.createContext(ctx);
  sources.forEach(([name, src]) => vm.runInContext(src, ctx, { filename: name }));
  return ctx.__ACC;
}
// v0.13.0: export.js writes through the page's one STL / ZIP writer, src/shell/zip.js, loaded first
function loadCurrent() { return run([["zip.js", fs.readFileSync(path.join(ROOT, "src", "shell", "zip.js"), "utf8")]].concat(ORDER.map(n => [n, fs.readFileSync(path.join(ROOT, "src", SHARED.has(n) ? "kernel" : "accessory", n), "utf8")]))); }
function loadOracle() {
  const html = fs.readFileSync(ORACLE, "utf8"), js = html.slice(html.indexOf("self.__ACC = self.__ACC || {};"), html.lastIndexOf("</script>"));
  const parts = js.split(/^\/\/ ---- (.+?) ----\n/m), map = {};
  for (let i = 1; i < parts.length; i += 2) map[parts[i]] = parts[i + 1];
  return run(ORDER.map(n => [n, map[n]]));
}
module.exports = { loadCurrent, loadOracle, ORDER, ROOT, ORACLE };
