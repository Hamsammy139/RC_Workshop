/* Loads the bumper modules headless (Node vm): the current port (src/skid/skid-core.js → SkidApp.core → src/bumper/*) and,
   as the oracle, the frozen standalone RC Skid Plate Designer v0.5.0 (its CORE-BEGIN … CORE-END block). */
"use strict";
const fs = require("fs"), vm = require("vm"), path = require("path");
const { kernelText } = require("../../tools/kernel-libs.js"); // v0.28.0 (R2)
const { soScopeText } = require("../../tools/standoff-so.js"); // v0.28.0 (R1): "standoff.js" = the Standoff core wrapped as SO, as build.js does
const ROOT = path.join(__dirname, "..", "..");
const NAMES = ["BUMPER_BARS_DEFAULT", "parseBars", "fmtBar", "barsSetCount", "barsSpread", "editBar", "bumperEarD", "bumperModel", "buildBumperMesh", "barLength", "barSO",
  "barsBuild", "barsLayout", "screwSuggest", "bumperChecks", "bumperRelevance", "roundPoly", "slotPts", "holePolyOf", "holeLand", "prismMesh", "outlineEntities",
  "holeEntities", "dxfText", "svgText", "SO", "meshStats", "manifoldCheck", "M3_LEN"];
const exportsOf = extra => "\n;this.B={" + NAMES.concat(extra || []).map(n => `${n}:(typeof ${n}!=='undefined'?${n}:undefined)`).join(",") + "};";
const SKID_CORE_EXPORTS = ["meshModel", "orient", "polyArea", "circlePts", "windingAt", "segDist", "segSegDist", "polySelfIntersects", "dedupePts", "meshStats", "manifoldCheck"];
const STYLE_NAMES = ["bsCoveredHoles", "bsInPoly", "bsHookOff", "bfGap", "bfPlateMaxX", "BS_DEFAULTS", "BS_KEYS", "BS_QUICK", "bsBarsText", "bsCoreP", "bsModel", "bsMountMesh", "bsAnchors", "bsUses", "bsBuild", "bsMountChecks", "bsLowest", "bsRelevance", "barLength", "BS_LEGACY_SETS", "BF_DEFAULTS", "BF_KEYS", "BF_STYLES", "bfSpec", "bfPose", "bfResolve", "bfSection", "bfBodyTris", "bfOverhang", "bfSoupStats", "bfGuardPieces", "poseOf", "soupOf",
  "bsRailOn", "bsRailXs", "bsRailHoles", "bsWrapHoles", "bsSlotRoom", "bsSlotX", "bsRailChecks", "bsBoltOf", "BS_BOLTS", "bfPlate", "bfRRect", "bfTrisPos", "BF_PLATE_SCALES", "segDist", "BW_DEFAULTS", "BW_KEYS", "BW_SIZES", "BW_HOLES", "bwOn", "bwPlace"]; // v0.5.5
const ANGLE_NAMES = ["BA_DEFAULTS", "BA_KEYS", "baPlan", "baSlope", "baByHand", "baFromHand", "baUnused", "baFineOn", "baLand", "baGap", "baHolePoly", "baSpine", "baPrism", "baDxf", "baSvg", "baChecks", "baResult", "baTokens", "baBoreToken", "baRise", "baRot", "baEndGap", "bsFix"]; // v0.42.0
const REAR_NAMES = ["BP_REAR", "BR_DEFAULTS", "BR_PART_KEYS", "BR_STYLES", "BR_LIGHTS", "BR_RECV", "BR_TEX", "departureAngle", "brDeparture", "brHull", "brSweepTris", "brDiamonds", "brSpec",
  "brPreferBottom", "brFaceHi", "brHitch", "brPlateZ", "brBody", "brRelevance", "brKeepChecks", "brProfile", "brKeepBoxes", "bfSpecEnd", "bfBlank", "bfFrontX", "bfStations", "bfInside", "bfGuard"]; // v0.6.0
// files: names in src/bumper/, or absolute paths (e.g. a frozen copy of an older bumper-body.js / bumper-styles.js)
function loadCurrent(files, end) { // v0.6.0: end "rear" loads the Rear bumper tab's copy (BP_END = "rear")
  const sk = {}; vm.createContext(sk);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "src", "skid", "skid-core.js"), "utf8") + "\n;this.C={" + SKID_CORE_EXPORTS.join(",") + "};", sk);
  const ctx = { SkidApp: { core: sk.C }, console }; ctx.self = ctx; ctx.__ACC = {}; vm.createContext(ctx);
  ["earcut.js", "csg.js", "shapes.js"].forEach(f => vm.runInContext(kernelText(f), ctx, { filename: f })); // the shared CSG kernel
  const list = files || ["deps.js", "plate2d.js", "standoff.js", "bumper-core.js", "bumper-winch.js", "bumper-body.js", "bumper-rear.js", "bumper-angle.js", "bumper-styles.js"];
  const src = list.map(f => f === "standoff.js" ? soScopeText() : fs.readFileSync(path.isAbsolute(f) ? f : path.join(ROOT, "src", "bumper", f), "utf8")).join("\n");
  const rear = list.some(f => /bumper-rear\.js$/.test(f)) ? REAR_NAMES : [];
  vm.runInContext((end ? `const BP_END = "${end}";\n` : "") + src + exportsOf(["BP_DEFAULTS"].concat(list.some(f => /bumper-styles\.js$/.test(f)) ? STYLE_NAMES : [], list.some(f => /bumper-angle\.js$/.test(f)) ? ANGLE_NAMES : [], rear)), ctx);
  return ctx.B;
}
const ORACLE = path.join(ROOT, "oracles", "skid_plate_designer_v0.5.0_frozen-2026-11-11.html");
function loadOracle() {
  const html = fs.readFileSync(ORACLE, "utf8"), ctx = { console }; vm.createContext(ctx);
  vm.runInContext(html.slice(html.indexOf("/*CORE-BEGIN*/"), html.indexOf("/*CORE-END*/")) + exportsOf(["DEFAULTS"]), ctx);
  return ctx.B;
}
module.exports = { loadCurrent, loadOracle, ORACLE, ROOT };
