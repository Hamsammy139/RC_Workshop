/* v0.28.0 (Code_Review_and_Simplify spec T8 / D18): one ok / finish for test scripts, so a passing run prints a few lines.
 *
 *   const C = require("../check.js")();          // or require("./check.js")() from tests/
 *   C.section("3. Rear bumper");                 // printed unless QUIET=1
 *   C.ok(cond, "what was checked");               // a FAIL line is always printed
 *   C.note("detail");                            // printed unless QUIET=1
 *   C.finish();                                  // "N passed, M failed" and the exit code
 *
 * tests/run-all.js sets QUIET=1 for every suite it starts (and keeps each suite's whole output in tests/.logs/). Run a script by
 * hand without QUIET for the long form. The "N passed, M failed" line is what run-all.js counts, so keep it.
 */
"use strict";
module.exports = function checker() {
  const QUIET = process.env.QUIET === "1";
  let passes = 0, fails = 0;
  const t0 = Date.now();
  return {
    get passes() { return passes; }, get fails() { return fails; },
    section(t) { if (!QUIET) console.log(t); },
    note(t) { if (!QUIET) console.log("  " + t); },
    ok(c, m) { if (c) passes++; else { fails++; console.log("  FAIL " + m); } return !!c; },
    finish() { console.log(`\n${passes} passed, ${fails} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`); process.exitCode = fails ? 1 : 0; return fails; },
  };
};
