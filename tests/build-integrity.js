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
// v0.62.0: the page is written without its comments, so the sources are looked for in the full page that build.js makes first;
// the written page must be that one, slimmed, with every script still the same program
const page = fs.readFileSync(process.argv[2] || path.join(ROOT, "dist", "rock_slider_skid_designer.html"), "utf8");
const html = require(path.join(ROOT, "build.js")).fullPage().full;
const top = path.join(ROOT, "rock_slider_skid_designer.html");
let passes = 0, fails = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };

{ const S = require(path.join(ROOT, "tools", "page-slim.js"));
  ok(page === S.slim(html), "the written page is the full page without its comments");
  const d = S.sameCode(html, page); ok(!d, "every script is the same program with its comments out" + (d ? ": " + d : ""));
  // comments, strings, templates, regular expressions and line breaks that end a statement
  for (const [src, want] of [["a\n/* x */b", "a\nb"], ["f(a, /* one */ b) // end", "f(a,b)"], ["let s = `a // no\n   b ${ 1 /* c */ }  \n z`; // q", "let s=`a // no\n   b ${1}  \n z`;"],
    ["x = /\\/\\*/g; y = '/* no */'", "x=/\\/\\*/g;y='/* no */'"], ["function f() { return /*\n*/ 1 }", "function f(){return\n1}"], ["a + +b - -c", "a+ +b- -c"], ["1 .toFixed()", "1 .toFixed()"], ["/*CORE-BEGIN*/\nk", "/*CORE-BEGIN*/\nk"]])
    { const got = S.slimJs(src).trim(); ok(got === want, `slimJs(${JSON.stringify(src)}) gives ${JSON.stringify(got)}`); }
  const kb = t => (t / 1024).toFixed(0) + " KB", sum = re => [...page.matchAll(re)].reduce((a, m) => a + m[0].length, 0);
  console.log(`  page size: ${kb(Buffer.byteLength(page))} (full: ${kb(Buffer.byteLength(html))}); scripts and data ${kb(sum(/<script[\s\S]*?<\/script>/g))}, styles and fonts ${kb(sum(/<style[\s\S]*?<\/style>/g))}`);
  ok(!/fonts\.googleapis\.com[^"]*IBM\+Plex\+Sans/.test(page) && (page.match(/@font-face/g) || []).length === 4, "the app's own fonts are in the page"); }

// every .js under src/ that build.js reads must appear verbatim (CSS is scoped and HTML is ids-prefixed, so those are not compared)
const buildSrc = fs.readFileSync(path.join(ROOT, "build.js"), "utf8");
const inlined = [...new Set([...buildSrc.matchAll(/R\("([^"]+\.js)"\)/g)].map(m => m[1]))];
console.log(`Build integrity: ${inlined.length} inlined scripts`);
for (const rel of inlined) {
  const src = fs.readFileSync(path.join(ROOT, "src", rel), "utf8");
  ok(html.includes(src), `${rel} is in the built page verbatim`);
}
// v0.4 / v0.5: the bumper modules and the accessory modules are read from lists in build.js, not one R() call each
const listed = ["bumper/deps.js", "bumper/plate2d.js", "bumper/bumper-core.js", "bumper/bumper-winch.js", "bumper/bumper-body.js", "bumper/bumper-angle.js", "bumper/bumper-styles.js"]
  .concat(((buildSrc.match(/const ACC_FILES = \[([^\]]+)\]/) || [])[1] || "").split(",").map(x => x.trim().replace(/"/g, "")).filter(Boolean).map(f => "accessory/" + f));
ok(listed.length >= 18, `build.js lists the bumper and accessory modules (${listed.length})`);
for (const rel of listed) {
  let src = fs.readFileSync(path.join(ROOT, "src", rel), "utf8");
  // the one build-time edit: the accessory kernel's app name and version become this app's
  if (rel === "accessory/kernel.js") src = src.replace(/const APP_NAME = "[^"]*";/, 'const APP_NAME = "Ham Sammy\'s RC Workshop";').replace(/const APP_VERSION = '[^']*';/, () => `const APP_VERSION = '${html.match(/APP_VERSION = "([^"]+)"/)[1]}';`);
  ok(html.includes(src), `${rel} is in the built page verbatim${rel === "accessory/kernel.js" ? " (but its app name and version)" : ""}`);
}
// the frozen geometry cores are named explicitly, so a build.js that stopped inlining one is caught too
for (const core of ["skid/skid-core.js", "skid/skid-shell.js", "slider/slider-core.js", "link/link.js", "link/interface.js", "link/match-tab.js", "link/smooth-copy.js", "kernel/shapes.js", "bodymount/bodymount-core.js", "bodymount/bodymount-ui.js", "geometry/geometry-core.js", "gearing/gearing-core.js", "weight/weight-core.js", "bodykit/bodykit-core.js", "bodykit/bodykit-files.js", "railsaddle/railsaddle-core.js", "railsaddle/railsaddle-ui.js"])
  ok(inlined.includes(core), `build.js inlines ${core}`);
// v0.28.0 (R2): the kernel's earcut.js and csg.js are generated from the Flatbed's copies by tools/kernel-libs.js
{ const { kernelText } = require(path.join(ROOT, "tools", "kernel-libs.js")); for (const f of ["earcut.js", "csg.js"]) ok(html.includes(kernelText(f)), `the kernel's ${f} is in the page (generated from src/flatbed/${f})`); }
// v0.28.0 (R1): the bumper's SO.* is the Standoff core wrapped by tools/standoff-so.js, not a second copy
ok(html.includes(require(path.join(ROOT, "tools", "standoff-so.js")).soScopeText()), "the Standoff core is in the page as the bumper's SO.* (generated)");
for (const core of ["bumper/bumper-core.js", "bumper/plate2d.js", "accessory/modules/block.js", "accessory/assemble.js"]) ok(listed.includes(core), `build.js inlines ${core}`);
// v0.18.0: the Flatbed's files are wrapped by build.js (fbWrap, the standalone build.mjs's wrap); each wrapped file is in the page
// verbatim, the kernel apart from its app name and version (as the accessory kernel); and its three bundles are text until booted
{ const B = require(path.join(ROOT, "build.js")), pageVer = html.match(/APP_VERSION = "([^"]+)"/)[1];
  const all = B.FB_CORE.concat(B.FB_WORKER, B.FB_UI);
  ok(all.length >= 30 && all.includes("flatbed-ui.js") && all.includes("kernel.js"), `build.js lists the flatbed's ${all.length} files`);
  for (const f of all) ok(html.includes(B.fbWrap(f, B.fbText(f, pageVer))), `flatbed/${f} is in the built page, wrapped${f === "kernel.js" ? " (but its app name and version)" : ""}`);
  for (const id of ["fb-coreSrc", "fb-workerSrc", "fb-uiSrc"]) ok(html.includes(`<script type="text/plain" id="${id}">`), `${id} is text until the Flatbed tab boots`);
  ok(inlined.includes("flatbed/flatbed-app.js"), "build.js inlines flatbed/flatbed-app.js (FlatbedApp)"); }
if (fs.existsSync(top)) ok(fs.readFileSync(top, "utf8") === page, "the top-level page is the same file as dist/");
const ver = fs.readFileSync(path.join(ROOT, "src", "shell", "version.js"), "utf8").match(/APP_VERSION = "([^"]+)"/)[1];
ok(html.includes(`APP_VERSION = "${ver}"`), `the page carries APP_VERSION ${ver}`);
// v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §10): the retired colour and material tables are gone from the page
for (const [re, what] of [[/\bMATERIALS\b/, "MATERIALS"], [/\bRHO_B\b/, "RHO_B"], [/\bMAT_TAG\b/, "MAT_TAG"], [/SkidApp\.RHO\b|\bconst RHO = \{/, "the skid's RHO"],
  [/const DENSITY=\{/, "the plate's DENSITY table"], [/\bcolorRows\b/, "colorRows"], [/\bmatOpts\b/, "matOpts"], [/PRESETS\.materials/, "PRESETS.materials"], [/'weld\.tint'/, "weld.tint"]])
  ok(!re.test(html), `${what} no longer appears in the built page`);
// v0.32.0 (Printed_Part_Photos_Spec.md §8): every listed photo is in the page, as built; no image in media/ holds metadata
{ const { problems, IMAGE } = require(path.join(ROOT, "tools", "image-meta.js"));
  const B = require(path.join(ROOT, "build.js")), ph = B.photoBlock();
  ok(html.includes(ph.html), `the page carries the photo block as built (${(ph.bytes / 1024).toFixed(0)} KB of photos)`);
  const m = html.match(/<script type="application\/json" id="photoData"[^>]*>([^<]*)<\/script>/), meta = JSON.parse(fs.readFileSync(path.join(ROOT, "media", "photos", "photos.json"), "utf8"));
  ok(m && JSON.parse(m[1]).photos.length === meta.photos.length, `the page has all ${meta.photos.length} photos in photos.json`);
  // v0.62.0: the AVIF check finds what a phone or an editor could leave behind
  { const f = fs.readdirSync(path.join(ROOT, "media", "photos")).find(f => /\.avif$/.test(f)), good = fs.readFileSync(path.join(ROOT, "media", "photos", f)), box = (t, d) => { const h = Buffer.alloc(8); h.writeUInt32BE(8 + d.length, 0); h.write(t, 4, "latin1"); return Buffer.concat([h, Buffer.from(d)]); };
    ok(!problems(good, f).length, "a clean AVIF passes");
    // the same file with bytes added at the end of one box, and the lengths of the boxes around it and the image offset put right
    const IN = { ftyp: [], hdlr: ["meta"], iprp: ["meta"], pixi: ["ipco", "iprp", "meta"] }, at = t => good.indexOf(t, 0, "latin1") - 4, off = good.indexOf("iloc", 0, "latin1") + 4 + 6 + 2 + 2 + 2 + 2;
    const grown = (t, more = Buffer.from("GPS 47.6N 12")) => { const g = Buffer.from(good), end = at(t) + g.readUInt32BE(at(t));
      for (const k of [t, ...IN[t]]) g.writeUInt32BE(g.readUInt32BE(at(k)) + more.length, at(k));
      g.writeUInt32BE(g.readUInt32BE(off) + more.length, off); return Buffer.concat([g.subarray(0, end), more, g.subarray(end)]); };
    const moved = () => { const g = Buffer.from(good); g.writeUInt32BE(8, off); return g; };
    for (const [what, b] of [["a uuid box", Buffer.concat([good, box("uuid", "XMP")])], ["bytes after the end", Buffer.concat([good, Buffer.from("GPS")])], ["hidden image data", Buffer.concat([good, box("mdat", "Exif")])], ["an Exif item", Buffer.from(good.toString("latin1").replace("av01Color", "ExifColor"), "latin1")],
      ["text in the file type box", grown("ftyp")], ["a named handler", grown("hdlr")], ["text beside the properties", grown("iprp", box("uuid", "GPS 47.6"))], ["text in a property", grown("pixi")], ["a moved image offset", moved()]])
      ok(problems(b, f).length > 0, `an AVIF with ${what} is refused (${problems(b, f)[0]})`); }
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  for (const f of walk(path.join(ROOT, "media")).filter(f => IMAGE.test(f))) { const p = problems(fs.readFileSync(f), f); ok(!p.length, `${path.relative(ROOT, f)} holds no metadata${p.length ? " (" + p.join(", ") + ")" : ""}`); } }
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
