#!/usr/bin/env node
/*
 * One-time source split (Phase 0). Reads the two standalone apps and writes
 * the modular sources under src/. Geometry cores are copied VERBATIM (byte for
 * byte) -- they are never edited by hand except for the documented, default-off
 * Match-skid hook in the slider core (see HANDOFF.md). UI fragments get their
 * DOM ids prefixed (sk- / sl-) here; the hand edits that follow are logged in
 * HANDOFF.md.
 *
 * Usage: node tools/split.js <skid index.html> <slider html>
 * Refuses to overwrite existing src files unless --force is given, because
 * after Phase 0 the src/ files are the source of truth.
 */
const fs = require("fs"), path = require("path");
const args = process.argv.slice(2);
const force = args.includes("--force");
const [SKID, SLIDER] = args.filter(a => !a.startsWith("--"));
const ROOT = path.join(__dirname, "..");
const out = (rel, txt) => {
  const p = path.join(ROOT, rel);
  if (fs.existsSync(p) && !force) { console.log("skip (exists) " + rel); return; }
  fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, txt); console.log("wrote " + rel + " (" + txt.length + " bytes)");
};
const between = (s, a, b, incA, incB) => { const i = s.indexOf(a); if (i < 0) throw new Error("marker not found: " + a.slice(0, 40)); const j = s.indexOf(b, i + a.length); if (j < 0) throw new Error("marker not found: " + b.slice(0, 40)); return s.slice(incA ? i : i + a.length, incB ? j + b.length : j); };

// id prefixing for HTML fragments
function prefixIds(html, pre) {
  return html
    .replace(/(\s(?:id|for|aria-controls|aria-labelledby|aria-describedby)=")([^"]+)"/g, (m, a, v) => a + v.split(/\s+/).map(t => pre + t).join(" ") + '"')
    .replace(/(\shref=")#([^"]+)"/g, (m, a, v) => a + "#" + pre + v + '"');
}

// ---------------- skid ----------------
const sk = fs.readFileSync(SKID, "utf8");
out("src/skid/skid-core.js", between(sk, "/*CORE-BEGIN*/", "/*CORE-END*/", true, true) + "\n");
const skScript = between(sk, "<script>\n\"use strict\";", "</script>", false, false);
out("src/skid/skid-ui.js", skScript.slice(skScript.indexOf("/*CORE-END*/") + "/*CORE-END*/".length));
out("src/skid/skid.css", between(sk, "<style>", "</style>", false, false));
const skBody = between(sk, "<body>", "<script>\n\"use strict\";", false, false);
out("src/skid/skid-body.html", prefixIds(skBody, "sk-"));

// ---------------- slider ----------------
const sl = fs.readFileSync(SLIDER, "utf8");
const three = between(sl, "<script>\n/**\n * @license", "</script>", false, false);
out("src/vendor/three.r128.min.js", "/**\n * @license" + three);
const START = "const TAU=Math.PI*2;", END = "/* ============================================================\n   STL EXPORT (binary)";
out("src/slider/slider-core.js", between(sl, START, END, true, false));
const slScript = sl.slice(sl.indexOf(END));
out("src/slider/slider-ui.js", slScript.slice(0, slScript.lastIndexOf("</script>")));
out("src/slider/slider.css", between(sl, "<style>", "</style>", false, false));
const slBody = between(sl, "</style>", "<script>\n\"use strict\";", false, false);
out("src/slider/slider-body.html", prefixIds(slBody, "sl-"));
