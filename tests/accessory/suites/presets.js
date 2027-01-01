"use strict";
// every preset builds at its defaults and at the standard crawler print settings, with no errors; names and words are clean
const { STANDARD, build, recipeOf, presets } = require("./common.js");
// v0.15.0: the words come from tools/publish-check.js (hashed, so this file doesn't spell them out)
const { scanText } = require("../../../tools/publish-check.js");
module.exports = T => {
  const A = T.A, M = A["modules/index.js"].MODULES;
  T.ok(presets(A).length === 99, `99 presets: v0.7.0's 34 + the three gate domes + the 22 bed-gear presets + the 23 cargo presets + the 3 toolboxes + the 6 roof racks + the 8 window nets (${presets(A).length})`); // v0.22.0; v0.23.0: + cargo; v0.60.0: + toolboxes
  const words = [];
  presets(A).forEach(([mod, p]) => {
    for (const pr of [null, STANDARD]) {
      const m = build(A, recipeOf(A, mod, p, pr)), bad = m.checks.filter(c => c.lvl === "bad");
      T.ok(!bad.length, `${mod}/${p}${pr ? " (1/12 standard)" : ""}: no errors${bad.length ? " — " + bad.map(c => c.msg).join(" / ") : ""}`);
      const fn = A["assemble.js"].fileName(m); T.ok(/^[a-z0-9.\-]+\.stl$/.test(fn), `${mod}/${p}: file name ${fn}`);
      words.push(fn, ...m.checks.map(c => c.msg), ...m.tiles.map(t => `${t.k} ${t.v} ${t.s || ""}`));
    }
    words.push(M[mod].label, M[mod].presets[p].label);
  });
  const hits = scanText(words.join(" | ")).map(h => h.word);
  T.ok(!hits.length, `no brand words or reference file names in labels, names, checks or tiles${hits.length ? ": " + hits.join(", ") : ""}`);
};
