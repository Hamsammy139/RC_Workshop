#!/usr/bin/env node
/*
 * Build integrity (test-speedup spec T6): the built page must carry every source file the build inlines, byte for byte.
 * build.js only concatenates (each app core is wrapped in an IIFE, never edited), so this replaces running the whole
 * skid suite a second time on the built HTML; the release tier still does that once.
 *   node tests/build-integrity.js [path/to/built.html]
 */
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const html = fs.readFileSync(process.argv[2] || path.join(ROOT, "dist", "rock_slider_skid_designer.html"), "utf8");
const top = path.join(ROOT, "rock_slider_skid_designer.html");
let passes = 0, fails = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

// every .js under src/ that build.js reads must appear verbatim (CSS is scoped and HTML is ids-prefixed, so those are not compared)
const buildSrc = fs.readFileSync(path.join(ROOT, "build.js"), "utf8");
const inlined = [...new Set([...buildSrc.matchAll(/R\("([^"]+\.js)"\)/g)].map(m => m[1]))];
console.log(`Build integrity: ${inlined.length} inlined scripts`);
for (const rel of inlined) {
  const src = fs.readFileSync(path.join(ROOT, "src", rel), "utf8");
  ok(html.includes(src), `${rel} is in the built page verbatim`);
}
// v0.4 / v0.5: the bumper modules and the accessory modules are read from lists in build.js, not one R() call each
const listed = ["bumper/deps.js", "bumper/plate2d.js", "bumper/standoff.js", "bumper/bumper-core.js", "bumper/bumper-body.js", "bumper/bumper-styles.js"]
  .concat(((buildSrc.match(/const ACC_FILES = \[([^\]]+)\]/) || [])[1] || "").split(",").map(x => x.trim().replace(/"/g, "")).filter(Boolean).map(f => "accessory/" + f));
ok(listed.length >= 18, `build.js lists the bumper and accessory modules (${listed.length})`);
for (const rel of listed) {
  let src = fs.readFileSync(path.join(ROOT, "src", rel), "utf8");
  // the one build-time edit: the accessory kernel's app name and version become this app's
  if (rel === "accessory/kernel.js") src = src.replace(/const APP_NAME = "[^"]*";/, 'const APP_NAME = "Ham Sammy\'s RC Workshop";').replace(/const APP_VERSION = '[^']*';/, () => `const APP_VERSION = '${html.match(/APP_VERSION = "([^"]+)"/)[1]}';`);
  ok(html.includes(src), `${rel} is in the built page verbatim${rel === "accessory/kernel.js" ? " (but its app name and version)" : ""}`);
}
// the frozen geometry cores are named explicitly, so a build.js that stopped inlining one is caught too
for (const core of ["skid/skid-core.js", "slider/slider-core.js", "link/link.js", "link/interface.js", "link/match-tab.js", "link/smooth-copy.js", "kernel/csg.js", "kernel/shapes.js", "kernel/earcut.js", "bodymount/bodymount-core.js", "bodymount/bodymount-ui.js", "geometry/geometry-core.js"])
  ok(inlined.includes(core), `build.js inlines ${core}`);
for (const core of ["bumper/bumper-core.js", "bumper/plate2d.js", "bumper/standoff.js", "accessory/modules/block.js", "accessory/assemble.js"]) ok(listed.includes(core), `build.js inlines ${core}`);
if (fs.existsSync(top)) ok(fs.readFileSync(top, "utf8") === html, "the top-level page is the same file as dist/");
const ver = fs.readFileSync(path.join(ROOT, "src", "shell", "version.js"), "utf8").match(/APP_VERSION = "([^"]+)"/)[1];
ok(html.includes(`APP_VERSION = "${ver}"`), `the page carries APP_VERSION ${ver}`);
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
