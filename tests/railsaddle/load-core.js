/* v0.19.0: loads the Body mounts tab's rail saddle core in one Node vm context, the way build.js puts it in the page: the app's
   names.js (fnv1a, canonicalJSON) and zip.js, then src/railsaddle/railsaddle-core.js (the Body Mount Generator v0.5.0's core,
   verbatim). The standalone's tests/load-core.js, with the app's paths. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..", "..");
const HERE = __dirname;
function loadCore() {
  const ctx = { console, Math, JSON, Date, Map, Set, Float32Array, Uint8Array, ArrayBuffer, DataView, TextEncoder, atob: s => Buffer.from(s, "base64").toString("binary"), escape, decodeURIComponent, isFinite, Number, String, Object, Array };
  vm.createContext(ctx);
  const src = ["src/shell/names.js", "src/shell/zip.js", "src/railsaddle/railsaddle-core.js"].map(f => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
  const names = ["buildAssembly", "buildFromConfig", "paramsFromConfig", "normalizeConfig", "typedConfig", "mountTagOf", "tagState", "fileStem", "designEnvelope", "designFileText", "parseDesign", "validateDesign", "freshConfig", "PRESETS", "BM_DEFAULTS", "BM_UI_DEFAULTS", "BM_KEYS", "CTL", "CONTROL_SCHEMA", "buildSTLBuffer", "makeZip", "signedVolume", "bboxOf", "rsPartCache", "buildRailSaddleCore", "MATERIALS", "looksLikeBodyMount", "rsDerive"];
  vm.runInContext(src + "\n;globalThis.__X={" + names.join(",") + "};", ctx);
  return ctx.__X;
}
/* same digest as the standalone's tools/make-golden.py computes in its oracle page */
function digest(pos) {
  const b = new Uint8Array(pos.buffer, pos.byteOffset, pos.byteLength);
  let h1 = 0x811c9dc5, h2 = 0x01234567;
  for (let i = 0; i < b.length; i++) { h1 ^= b[i]; h1 = Math.imul(h1, 0x01000193) >>> 0; h2 = (Math.imul(h2 ^ b[i], 0x5bd1e995) + i) >>> 0; }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}
/* digest of the mesh rounded to 0.00001 mm: Node's and Chromium's Math.sin/cos differ in the last bits
   (seen as 1e-14 mm noise on a few vertices), so Node compares this; the browser test compares the exact bytes. */
function qdigest(pos) {
  const q = new Int32Array(pos.length); for (let i = 0; i < q.length; i++) q[i] = Math.round(pos[i] * 1e5);
  const b = new Uint8Array(q.buffer); let g1 = 0x811c9dc5;
  for (let i = 0; i < b.length; i++) { g1 ^= b[i]; g1 = Math.imul(g1, 0x01000193) >>> 0; }
  return g1.toString(16).padStart(8, "0");
}
module.exports = { loadCore, digest, qdigest, ROOT, HERE };
