/* v0.28.0 (Code_Review_and_Simplify spec R1, D3): the bumper's crossing bars use the Standoff tab's geometry core as SO.*.
   It used to be a second, hand-kept copy (src/bumper/standoff.js); now build.js and tests/bumper/load.js both wrap
   src/standoff/standoff-core.js here, so the two can't drift apart. The text inside the wrapper is the core minus its header comment. */
"use strict";
const fs = require("fs"), path = require("path");
const CORE = path.join(__dirname, "..", "src", "standoff", "standoff-core.js");
const SO_EXPORTS = "N, TAU, clampNum, partSegs, outerRadiusTheta, outerZProfile, outerMinRadius, outerMaxRadius, outerVolume, boreProfile, boreProfileWithChamfer, boreVolume,\n    analyticVolume, computeWallStock, buildPartTris, trisToFloat32, buildMesh";
function soScopeText(coreText) {
  const t = coreText == null ? fs.readFileSync(CORE, "utf8") : coreText;
  const body = t.replace(/^\/\*[\s\S]*?\*\/\r?\n/, ""); // drop the file's header comment
  return `/* the Standoff tab's geometry core (src/standoff/standoff-core.js) as SO.*, for the bumper's crossing bars */\nconst SO = (function () {\n${body.replace(/\s*$/, "\n")}  return { ${SO_EXPORTS} };\n})();`;
}
module.exports = { soScopeText, CORE };
