#!/usr/bin/env node
/* tests/foldin/foldin-tests.js — v0.10.0, the Standoff, Links and Plate tabs (the standalone designers folded in); v0.11.0 the Gear tab.
   1. Each tab's geometry (src/<tab>/<tab>-core.js) is its frozen standalone's, character for character (the slice from
      "const TAU" up to the standalone's viewport / app layer, in oracles/*_frozen-2026-11-29.html).
   2. Each tab's UI (src/<tab>/<tab>-ui.js) keeps none of the standalone's page-level code: no address-hash writes, no own
      WebGL, no own tooltips, no document-level ids (everything goes through $, which adds the tab's prefix).
   3. The panels' ids all carry the tab's prefix, and every id the UI asks $ for is in the tab's markup.
   The byte-for-byte geometry runs (Standoff and Links headless here, Plate needs a canvas) are in
   tests/browser/standoff-links-plate-tabs.js. v0.16.0: the Link geometry tab too (its math: tests/geometry/geometry-tests.js;
   its pages: tests/browser/link-geometry-tab.js). v0.18.0: the Flatbed tab (section 5; its parts: tests/flatbed/*.mjs and
   tests/browser/flatbed-tab.js). */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..", "..");
let pass = 0, fail = 0; const t0 = Date.now();
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("  FAIL " + m); } };
const R = p => fs.readFileSync(path.join(ROOT, p), "utf8");
const TABS = [
  { key: "standoff", pre: "so", oracle: "standoff_designer_frozen-2026-11-29.html", a: "const TAU=Math.PI*2;", b: "/* ============================================================\n   VIEWPORT", build: "buildMesh" },
  { key: "links", pre: "lk", oracle: "link_designer_frozen-2026-11-29.html", a: "const TAU = Math.PI * 2;", b: "/* ============================================================\n   APP LAYER", build: "buildLinkMesh" },
  { key: "plate", pre: "pl", oracle: "plate_designer_frozen-2026-11-29.html", a: "const TAU=Math.PI*2;", b: "/* ============================================================\n   VIEWPORT", build: "buildPlate" },
  // v0.11.0: the Gear tab: gear-core.js is the standalone's src/gear-core.js, the whole file (its built page inlines it, unchanged)
  { key: "gear", pre: "gr", oracle: "gear_designer_frozen-2026-11-29.html", a: "const GearCore", b: "\n</script>", build: "buildExternal", whole: true },
  // v0.16.0: the Link geometry tab: the 4-link geometry page's pure part (v2, the fixed page), up to its app layer
  { key: "geometry", pre: "ge", oracle: "link_geometry_frozen-2026-11-30.html", a: "const DEFAULT=", b: "/* ---------- app layer", build: "simulate" }
];
const script = html => { const s = html.indexOf("<script>", html.indexOf('<div id="stage">')) + 8; return html.slice(s, html.lastIndexOf("</script>")); };

console.log("1. The geometry is the standalone's, character for character");
for (const T of TABS) {
  const js = script(R("oracles/" + T.oracle)), core = R(`src/${T.key}/${T.key}-core.js`);
  // whole: the standalone inlines its core file unchanged, so the file is the text of the oracle's first script, start to end
  const body = T.whole ? core : core.slice(core.indexOf(T.a)), slice = T.whole ? js.slice(0, js.indexOf(T.b)).replace(/^\n/, "") : js.slice(js.indexOf(T.a), js.indexOf(T.b));
  ok(slice.length > 5000 && body === slice, `${T.key}: ${T.key}-core.js is the standalone's slice (${body.length} / ${slice.length} chars)`);
  ok(new RegExp("function " + T.build + "\\(").test(body), `${T.key}: it has ${T.build}()`);
}

console.log("2. The UI keeps none of the standalone's page-level code");
for (const T of TABS) {
  const ui = R(`src/${T.key}/${T.key}-ui.js`);
  const code = ui.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  ok(!/location\.(hash|replace)|history\.replaceState/.test(code), `${T.key}: no address-hash writes`);
  ok(!/getContext\(\s*["']webgl|new THREE\.WebGLRenderer|requestAnimationFrame\(\s*loop/.test(code), `${T.key}: no own 3D view`);
  ok(!/qtipPop|localStorage/.test(code), `${T.key}: no own tooltips or storage`);
  ok(!/document\.getElementById\(/.test(code), `${T.key}: every id goes through $ (the tab's prefix)`);
  ok(/foldKit\(\{ key: "/.test(ui) && /function boot\(\w+\)/.test(ui), `${T.key}: boots inside the shell (foldKit, boot(state))`);
  for (const f of ["getState", "designState", "applyState", "files", "bomLines", "exportFile", "testBuild"]) ok(new RegExp("function " + f + "\\(").test(ui), `${T.key}: has ${f}()`);
  ok(/const looksLike\s*=/.test(ui), `${T.key}: has looksLike`);
}

console.log("3. Every id the UI asks for is in the tab's markup, with its prefix");
for (const T of TABS) {
  const html = ["panel", "dock", "hud"].map(p => R(`src/${T.key}/${T.key}-${p}.html`)).join("\n");
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const bad = [...ids].filter(i => !i.startsWith(T.pre + "-"));
  ok(bad.length === 0, `${T.key}: every id starts "${T.pre}-" (${bad.slice(0, 5).join(", ")})`);
  const ui = R(`src/${T.key}/${T.key}-ui.js`);
  const asked = new Set([...ui.matchAll(/\$\(\s*"([A-Za-z0-9_]+)"\s*\)/g)].map(m => m[1]));
  const missing = [...asked].filter(i => !ids.has(T.pre + "-" + i));
  ok(missing.length === 0, `${T.key}: all ${asked.size} ids the UI asks $ for exist (${missing.slice(0, 6).join(", ")})`);
}

console.log("4. The Standoff, Links, Gear and Link geometry cores load headless (Plate draws its text on a canvas: the browser test builds it)");
const load = (code, names) => { const ctx = { Math, Float32Array, Float64Array, Uint8Array, Uint32Array, Int32Array, Map, Set, Object, Array, Number, JSON, isFinite, console }; vm.createContext(ctx); vm.runInContext(code + "\n;this.__X={" + names.join(",") + "};", ctx); return ctx.__X; };
for (const T of TABS.filter(t => t.key !== "plate")) {
  if (T.key === "gear") { let G = null; try { G = load(R("src/gear/gear-core.js"), ["GearCore"]).GearCore; } catch (e) { ok(false, `gear: core loads headless (${e.message})`); continue; }
    const sys = G.toothSystem({ m: 0.8, alpha: 20, beta: 0, ha: 1, hf: 1.25, rho: 0.38 });
    const g = G.buildExternal(sys, { internal: false, z: 11, x: 0.36, b: 8, trunc: 0.12, k: 0, bore: 3.175, boreComp: 0.15, shape: { kind: "round" }, hub: { on: true, D: 6.2, L: 4, screw: 2.2 }, web: { on: false }, j: 0.1, chamB: 0.4, chamT: 0.2, hand: "R", herring: false, slices: 0 }, { tip: 3, fillet: 10, flank: 16, land: 3, seam: 3 });
    ok(G.checkManifold(g.M).ok && g.M.T.length > 3000, `gear: core loads headless and builds the 11T pinion closed (${g.M.T.length / 3} triangles)`); continue; }
  let X = null; try { X = load(R(`src/${T.key}/${T.key}-core.js`), [T.build]); } catch (e) { ok(false, `${T.key}: core loads headless (${e.message})`); continue; }
  ok(typeof X[T.build] === "function", `${T.key}: core loads headless`);
}

/* v0.18.0 (Flatbed_Foldin_Spec.md §5.2): the Flatbed tab. Its src/flatbed/ is the standalone generator's src/ as ES modules,
   so the check is file by file: the frozen v0.6.9 page inlines each file wrapped by its build.mjs, and build.js's fbWrap is
   the same wrap, so every file but the app layer must wrap to a block that is in the frozen page, character for character. */
console.log("5. The Flatbed: every file but its app layer is the frozen v0.6.9 standalone's");
{
  const B = require(path.join(ROOT, "build.js")), FB_ORACLE = "oracles/flatbed_generator_v0.6.9_frozen-2026-12-04.html";
  const page = fs.existsSync(path.join(ROOT, FB_ORACLE)) ? R(FB_ORACLE) : null;
  if (!page) ok(false, "flatbed: the frozen standalone is in oracles/");
  else {
    const files = B.FB_CORE.concat(B.FB_WORKER, B.FB_UI.filter(f => f !== "flatbed-ui.js"));
    // v0.20.0 (Service_Body_Enclosed_Tailgate_Ladder_Spec.md D6): the tailgate and ladder-rack changes are made here, not in the
    // standalone; these files may differ from it, and each edit is marked v0.20.0. Every other file stays the frozen page's.
    const EDITED = { "kernel.js": 3, "export.js": 1, "modules/service.js": 2, "modules/ladder.js": 3 };
    let same = 0; const off = [];
    for (const f of files) { if (EDITED[f]) continue; const w = B.fbWrap(f, R("src/flatbed/" + f)); if (page.includes(w)) same++; else off.push(f); }
    ok(off.length === 0, `flatbed: ${same} / ${files.length - Object.keys(EDITED).length} unedited files wrap to the frozen page's own blocks (${off.join(", ")})`);
    for (const [f, n] of Object.entries(EDITED)) {
      const t = R("src/flatbed/" + f), marks = (t.match(/v0\.20\.0/g) || []).length;
      ok(files.includes(f) && marks >= n, `flatbed: ${f} is edited for v0.20.0 only where marked (${marks} marks)`);
    }
    ok(/export const APP_VERSION = '0\.6\.9';/.test(R("src/flatbed/kernel.js")), "flatbed: the kernel is v0.6.9's");
  }
  // the app layer: the standalone's app.js with the fold-in edits only
  const ui = R("src/flatbed/flatbed-ui.js"), code = ui.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  ok(!/location\.hash|history\.replaceState\(null, '', link\);\s*\(navigator/.test(code.replace(/function copyLink\(\)[\s\S]*?\n\}/, "")), "flatbed: no address-hash reads or writes (outside the unused copyLink)");
  ok(!/localStorage/.test(code), "flatbed: no browser storage of its own (the standalone's last design is read through K.store, D10)");
  ok(!/qtipPop|fonts\.googleapis/.test(code), "flatbed: no own tooltips or fonts");
  ok(!/document\.getElementById\(|document\.querySelector\(/.test(code.replace(/\(id\) => document\.getElementById\('fb-' \+ id\)/, "")), "flatbed: every id goes through $ / $$ (the tab's prefix)");
  ok(/const K = foldKit\(\{ key: 'flatbed'/.test(ui) && /function boot\(st\)/.test(ui) && !/^boot\(\);/m.test(ui), "flatbed: boots inside the shell (foldKit, boot(state), no self-start)");
  for (const f of ["getState", "designState", "applyState", "files", "bomLines", "exportFile", "busy", "shown"]) ok(new RegExp("function " + f + "\\(").test(ui), `flatbed: has ${f}()`);
  ok(/export const FB_UI = \{/.test(ui), "flatbed: the app layer exports FB_UI for FlatbedApp");
  const edits = (ui.match(/v0\.18\.0/g) || []).length; ok(edits >= 40, `flatbed: the fold-in edits are marked v0.18.0 (${edits})`);
  // ids: every #id the app layer asks for is in the tab's markup (or made by the app layer with its fb- prefix)
  const html = ["panel", "dock", "hud"].map(p => R(`src/flatbed/flatbed-${p}.html`)).join("\n");
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]).concat([...ui.matchAll(/id: '(fb-[\w-]+)'/g)].map(m => m[1])));
  ok([...html.matchAll(/\bid="([^"]+)"/g)].every(m => m[1].startsWith("fb-")), "flatbed: every id in its markup starts fb-");
  const asked = new Set([...ui.matchAll(/\$\$?\('#([A-Za-z_][\w-]*)/g)].map(m => m[1]).filter(i => !/^(fs-|ly-)$/.test(i)));
  const missing = [...asked].filter(i => !ids.has("fb-" + i) && !/^(fs-|ly-|exportDirLbl|coreSrc|workerSrc)/.test(i)); // the two script tags are build.js's (fb-coreSrc, fb-workerSrc)
  ok(missing.length === 0, `flatbed: all ${asked.size} ids it asks for exist (${missing.slice(0, 8).join(", ")})`);
  // D4: the shared kernel's csg.js is an older copy of the flatbed's; they differ only by the PDF's hole labels (F2)
  const norm = t => t.split("\n").map(l => l.replace(/^export (?=(const|class|function|\{))/, "").trimEnd())
    .filter(l => l && !/^\/\/ ---- csg\.js|^self\.__ACC|^'use strict';|^\}\)\(\);|^return \{ roundRect|Copied unchanged from apps\/flatbed|^import earcut|^const earcut = self|^export \{ signedArea2|^\(function \(\) \{$/.test(l));
  const a = norm(R("src/kernel/csg.js")), b = norm(R("src/flatbed/csg.js"));
  const onlyA = a.filter(l => !b.includes(l)), onlyB = b.filter(l => !a.includes(l));
  const okA = onlyA.every(l => /Solid\.prism\(ring\(r\), \[\], -h \/ 2, h \/ 2, axis\);$|return s\.translate\(c\[0\], c\[1\], c\[2\]\);$/.test(l.trim()));
  const okB = onlyB.every(l => /\.translate\(c\[0\], c\[1\], c\[2\]\);$|s\.cyl = |^\s*return s;$|v0\.6\.4|tag\(info\)|^\{ signedArea2, ensureOrient \};$/.test(l));
  ok(okA && okB && onlyB.length <= 6, `flatbed: its csg.js differs from the shared kernel's only by the hole labels for the PDF (${onlyA.length} / ${onlyB.length} lines)`);
}

console.log("6. v0.19.0: the Body mounts tab's Rail saddle / Tie-brace panes (the Body Mount Generator v0.5.0)");
{ const html = R("oracles/body_mount_generator_v0.5.0_frozen-2026-12-04.html"), core = R("src/railsaddle/railsaddle-core.js"), ui = R("src/railsaddle/railsaddle-ui.js");
  const at = html.indexOf(core);
  ok(core.length > 50000 && at > 0, `railsaddle-core.js is the generator's bodymount-core.js, character for character (${core.length} chars)`);
  // the generator's UI: what its page's BodyMountApp wrapper holds after the core, up to its exports
  const gui = at > 0 ? html.slice(at + core.length + 1, html.indexOf("\nreturn {\n  core: { buildAssembly", at)) : "";
  ok(gui.length > 60000 && /^\/\* =+\n   src\/bodymount\/bodymount-ui\.js/.test(gui), `the generator's UI found in its page (${gui.length} chars)`);
  const orig = new Set(gui.split("\n")), body = ui.slice(0, ui.indexOf("v0.19.0 FOLD-IN")), head = body.indexOf("};\n", body.indexOf("const HOST = {")) + 3;
  const unmarked = body.slice(head).split("\n").filter(l => l.trim() && !orig.has(l) && !/v0\.19\.0/.test(l));
  ok(head > 3 && unmarked.length === 0, `railsaddle-ui.js is the generator's UI but for lines marked "v0.19.0" (${unmarked.length} unmarked: ${unmarked.slice(0, 2).join(" | ")})`);
  const kept = gui.split("\n").filter(l => l.trim()), have = new Set(ui.split("\n")), lost = kept.filter(l => !have.has(l));
  ok(lost.length <= 50, `it keeps the generator's UI (the replaced lines: its files, its own wiring for the page, boot, the converter): ${kept.length - lost.length} / ${kept.length} lines as they are`);
  const code = ui.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  ok(!/location\.(hash|replace)|history\.replaceState/.test(code), "rail saddle: no address-hash writes");
  ok(!/getContext\(\s*["']webgl|new THREE\.WebGLRenderer|Viewer\./.test(code), "rail saddle: no own 3D view");
  ok(!/qtipPop|localStorage/.test(code), "rail saddle: no own tooltips or storage");
  ok(!/document\.getElementById\(/.test(code), "rail saddle: every id goes through $ (rs-)");
  ok(/const PFX = "rs-";/.test(ui) && !/"bm-/.test(code), "rail saddle: its own prefix, rs- (the Body mount tab has bm-)");
  ok(/foldKit\(\{ key: "railSaddle"/.test(ui) && /function boot\(\w+\)/.test(ui) && /const looksLike\s*=/.test(ui), "rail saddle: boots inside the shell (foldKit, boot(state), looksLike)");
  const mk = ["panel", "dock", "hud"].map(p => R(`src/railsaddle/railsaddle-${p}.html`)).join("\n");
  const ids = new Set([...mk.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  ok([...ids].every(i => i.startsWith("rs-")), "rail saddle: every id in its markup starts rs-");
  // the panel is built from the generator's schema: every $() id is in the markup or one the schema / the fold-in makes
  const X = (() => { const ctx = { Math, JSON, Map, Set, Float32Array, Uint8Array, ArrayBuffer, DataView, TextEncoder, console, atob: s => Buffer.from(s, "base64").toString("binary"), escape, decodeURIComponent, isFinite }; vm.createContext(ctx);
    vm.runInContext(R("src/shell/names.js") + "\n" + core + "\n;this.__X={CTL,CONTROL_SCHEMA};", ctx); return ctx.__X; })();
  const made = new Set(Object.keys(X.CTL).concat(X.CONTROL_SCHEMA.map(f => f.fs)));
  const asked = new Set([...ui.matchAll(/\$\(\s*"([A-Za-z0-9_]+)"\s*\)/g)].map(m => m[1]));
  const MADE_BY_UI = /^(app$|rsStep$|row_|mw|rsLink|rsKeep|rsLR|rsCopy|rsSwap|rsMeasureBtn|rsStackRead|rsSlotRead|rsLocks|matNote|magnetPreset|mirrorX|cv|useSkidRails|samePostHead|conv|rsHoleList_msg|tag|fileNames)/;
  const missing = [...asked].filter(i => !ids.has("rs-" + i) && !made.has(i) && !MADE_BY_UI.test(i));
  ok(missing.length === 0, `rail saddle: all ${asked.size} ids the UI asks $ for exist (${missing.slice(0, 6).join(", ")})`);
}

console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
