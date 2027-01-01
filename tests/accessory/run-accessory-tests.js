#!/usr/bin/env node
/* The Accessories tab's suites (Bumper_Foldin_and_Test_Speedup_Spec.md §8.6), rebuilt for the fold-in: the v0.7.0 suites' files
   were not in the workspace, so each is rewritten from the build notes, and the byte-identity suite against the frozen v0.7.0
   oracle stands in for its golden suite.
     shapes · presets (+ brand words) · identity (34 presets vs v0.7.0) · size (sweep, other items) · block (scaling) ·
     watertight · roundtrip
   node tests/accessory/run-accessory-tests.js [--quick] [--only=block,identity] */
"use strict";
const { loadCurrent, loadOracle } = require("./load.js");
const quick = process.argv.includes("--quick"), only = (process.argv.find(a => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const SUITES = ["shapes", "presets", "identity", "size", "block", "watertight", "roundtrip", "gate", "printsize", "bedgear", "cargo", "toolbox", "roofrack", "netting"]; // v0.72.0: + netting // v0.60.0: + toolbox // v0.23.0: + cargo // v0.11.0: + gate (the gate dome); v0.11.1: + printsize; v0.22.0: + bedgear
const t0 = Date.now(), A = loadCurrent(), O = loadOracle();
let pass = 0, fail = 0; const fails = [];
const T = { ok(c, msg) { if (c) pass++; else { fail++; fails.push(msg); console.log("  FAIL " + msg); } }, quick, A, O };
for (const s of SUITES) {
  if (only.length && !only.includes(s)) continue;
  const t1 = Date.now(); console.log(`${s}`);
  try { require(`./suites/${s}.js`)(T); } catch (e) { T.ok(false, `${s} threw: ${e.stack}`); }
  console.log(`  (${((Date.now() - t1) / 1000).toFixed(1)} s)`);
}
console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
if (fail) { console.log(fails.slice(0, 40).map(f => "  " + f).join("\n")); process.exit(1); }
