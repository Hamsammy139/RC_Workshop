#!/usr/bin/env node
/* tests/foldin/foldin-tests.js — v0.10.0, the Standoff, Links and Plate tabs (the standalone designers folded in); v0.11.0 the Gear tab.
   1. Each tab's geometry (src/<tab>/<tab>-core.js) is its frozen standalone's, character for character (the slice from
      "const TAU" up to the standalone's viewport / app layer, in oracles/*_frozen-2026-11-29.html).
   2. Each tab's UI (src/<tab>/<tab>-ui.js) keeps none of the standalone's page-level code: no address-hash writes, no own
      WebGL, no own tooltips, no document-level ids (everything goes through $, which adds the tab's prefix).
   3. The panels' ids all carry the tab's prefix, and every id the UI asks $ for is in the tab's markup.
   The byte-for-byte geometry runs (Standoff and Links headless here, Plate needs a canvas) are in
   tests/browser/standoff-links-plate-tabs.js. v0.16.0: the Link geometry tab too (its math: tests/geometry/geometry-tests.js;
   its pages: tests/browser/link-geometry-tab.js). */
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

console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
