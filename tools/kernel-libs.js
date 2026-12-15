/* v0.28.0 (Code_Review_and_Simplify spec R2, D3): the shared CSG kernel's earcut.js and csg.js (the accessories, bumpers and
   body mounts use them as self.__ACC['earcut.js'] / ['csg.js']) are made here from the Flatbed's own ES-module copies, instead
   of being second copies kept by hand. kernelText(name) is what build.js inlines and what the headless test loaders run.
   shapes.js has no Flatbed twin and is still read from src/kernel/. */
"use strict";
const fs = require("fs"), path = require("path");
const SRC = path.join(__dirname, "..", "src");
const read = p => fs.readFileSync(path.join(SRC, p), "utf8");
const GEN = { "earcut.js": "flatbed/earcut.js", "csg.js": "flatbed/csg.js" };
const RETURNS = {
  "earcut.js": "return { deviation, flatten, default: earcut };",
  "csg.js": "return { roundRect, polysToMesh, checkWatertight, meshProps, transformMesh, CSG_EPS, Solid, signedArea2, ensureOrient };",
};
const unexport = t => t.replace(/^export default (?=function )/m, "").replace(/^export (?=(const|class|function) )/gm, "").replace(/^export \{[^}]*\};\r?\n/gm, "");
function kernelText(name, readSrc) {
  const r = readSrc || read;
  if (!GEN[name]) return r("kernel/" + name);
  let body = unexport(r(GEN[name]));
  if (name === "csg.js") body = body.replace(/^import earcut from '\.\/earcut\.js';$/m, "const earcut = self.__ACC['earcut.js'].default;");
  if (/^(import|export) /m.test(body)) throw new Error(`kernel-libs: ${GEN[name]} has an import/export this wrapper doesn't handle`);
  return `// ---- ${name} ----\nself.__ACC['${name}'] = (function () {\n'use strict';\n// made by tools/kernel-libs.js from src/${GEN[name]} (v0.28.0: one copy)\n${body.replace(/\s*$/, "\n")}\n${RETURNS[name]}\n})();\n`;
}
const KERNEL_FILES = ["earcut.js", "csg.js", "shapes.js"];
const KERNEL_INPUTS = ["src/flatbed/earcut.js", "src/flatbed/csg.js", "src/kernel", "tools/kernel-libs.js"]; // for tests/run-all.js
module.exports = { kernelText, KERNEL_FILES, KERNEL_INPUTS };
