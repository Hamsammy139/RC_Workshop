#!/usr/bin/env node
/*
 * One-time split (Bumper_Foldin_and_Test_Speedup_Spec.md §8.2): the RC Crawler Accessory Generator v0.7.0 is one bundled
 * HTML file whose modules are still marked inside it ("// ---- name ----", each registering in self.__ACC[...]). This
 * writes every module back out, byte for byte, as its own source file:
 *   src/kernel/   earcut.js csg.js shapes.js          (shared: the accessories and the bumper's new parts use them)
 *   src/accessory/ kernel.js fields.js modules/*.js recipe.js assemble.js export.js drawing.js app.js viewer.js
 * plus src/accessory/accessory-page.html (the standalone page's markup, for reference while building the tab).
 *   node tools/split-accessory.js [oracles/rc_accessory_generator_v0.7.0_frozen-2026-11-11.html]
 */
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const file = process.argv[2] || path.join(ROOT, "oracles", "rc_accessory_generator_v0.7.0_frozen-2026-11-11.html");
const html = fs.readFileSync(file, "utf8");
const s0 = html.indexOf("self.__ACC = self.__ACC || {};"), s1 = html.lastIndexOf("</script>");
const js = html.slice(s0, s1);
const parts = js.split(/^\/\/ ---- (.+?) ----\n/m); // [prelude, name, body, name, body, ...]
const SHARED = new Set(["earcut.js", "csg.js", "shapes.js"]);
let n = 0;
for (let i = 1; i < parts.length; i += 2) {
  const name = parts[i], body = parts[i + 1];
  const out = path.join(ROOT, "src", SHARED.has(name) ? "kernel" : "accessory", name);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `// ---- ${name} ----\n` + body); n++;
}
const page = html.slice(html.indexOf("<body"), html.indexOf("<script>", html.indexOf("<body")));
fs.writeFileSync(path.join(ROOT, "src", "accessory", "accessory-page.html"), page);
const css = html.slice(html.indexOf("<style>") + 7, html.indexOf("</style>"));
fs.writeFileSync(path.join(ROOT, "src", "accessory", "accessory-standalone.css"), css);
console.log(`split ${n} modules from ${path.basename(file)}`);
