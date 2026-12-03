#!/usr/bin/env node
/*
 * Pulls the pure, DOM-free geometry/data block straight out of
 * tapered_rail_slider_designer.html (App2, forked from the main
 * rockslider_designer.html -- see app2-tapered-rail-frame-tab-spec.md)
 * and writes it to geometry-core.js as a plain CommonJS module.
 *
 * Why regenerate instead of hand-maintaining a frozen copy: the whole
 * point of this harness is to test the ACTUAL shipped file, not a
 * snapshot that silently drifts from it the next time someone edits
 * the HTML. run-tests.js calls this before every run, so
 * geometry-core.js always reflects whatever is currently in
 * tapered_rail_slider_designer.html — but it's also a real file you can
 * open, diff, or require() directly.
 *
 * Extraction strategy: the HTML script itself demarcates the pure
 * section with a comment ("GEOMETRY CORE ... no DOM access below this
 * block until the UI-WIRING marker further down") starting right after
 * `const TAU=...`, and pure data (MATERIALS/STYLES/QUICK_BUILDS/etc.)
 * continues through to the "STL EXPORT (binary)" section, which is the
 * first thing after it that touches document/DOM. So: start at
 * `const TAU=Math.PI*2;` and cut right before the STL EXPORT comment
 * block. This is a content-anchored slice (not fixed line numbers), so
 * it survives unrelated edits elsewhere in the file.
 */
const fs = require("fs");
const path = require("path");

// Combined app (Phase 0): the core now lives in src/slider/slider-core.js. Set
// SLIDER_CORE_PATH to test another file (e.g. the built dist HTML or the frozen
// oracle in oracles/).
const HTML_PATH = process.env.SLIDER_CORE_PATH || path.join(__dirname, "..", "..", "src", "slider", "slider-core.js");
const OUT_PATH = path.join(__dirname, "geometry-core.js");

const START_MARKER = "const TAU=Math.PI*2;";
const END_MARKER = "/* ============================================================\n   STL EXPORT (binary)";

// Every top-level function/const identifier in the pure block that the
// test harness (or a future test) might need. Kept explicit rather than
// auto-detected so a rename in the HTML fails loudly here (module.exports
// below will throw ReferenceError) instead of silently exporting nothing.
const EXPORT_NAMES = [
  // end shape + per-bolt heights
  "sminQ","endCutTipMin","endCutFront","endCutRear","endCutActive","endCutHeightAt","endCutReach","endCutReachFor","endCutBreakpoints",
  "mountEntry","integratedMountEntries","tabMountEntriesFor","manifoldReport",
  // primitives / polygon utils
  "circlePts", "polyArea", "ensureCCW", "triangulate", "thickenOpen",
  "teardropProfile", "point3", "loftAxis", "annularPrism",
  // per-style cross sections
  "PLATE_STYLES", "plateCenterline",
  "easeSharp", "taperedRailLengthFactor", "taperedRailWidthFactor",
  "taperedRailThicknessAt", "taperedRailProfileAt", "inboardTopAt",
  "crossSectionPolygons",
  // Smooth Arch + counterbore
  "archBump", "archThicknessAt", "archCrownFactor", "archTopAt",
  "smoothArchProfileAt", "ARCH_CROWN_EDGE_FRAC",
  "clipVHalf", "stitchStep", "extractPivot", "dedupCyclic", "clipPolygonStep", "notchPolygon", "annularCap", "counterboreCut", "SCREW_PRESETS",
  // mounts / stations / assembly
  "evenMountPositions", "scaleAbout", "clamp", "verticalSpanAt", "bbox2",
  "insertTVertex", "clipPolygonHalf", "throughHoleCut", "buildStations",
  "mountTabSpan", "tabMountPositionsFor", "buildMountTab", "buildSliderMesh",
  "translateV", "buildTabDropBridge", "mountTabEdgeProfile", "MOUNT_TAB_MIN_EXTENT",
  // rock-slider-enhancements.md: rounded corners (Enh. 1) + lip (Enh. 2)
  "cornerInset", "cornerBreakpoints", "resolveCornerRadii", "applyBodyCornerFillet",
  "applyTabCornerFillet", "buildLip","lipLine","lipPivotXFor","LIP_H_MIN","LIP_H_MAX","LIP_ANGLE_MAX",
  // integrated through-body frame mount + battery strap slots
  "csgPoly", "csgSubtract", "csgUnion", "cutterCylinderU", "cutterCylinderV", "cutterPrismV",
  "stadiumFootprint", "integratedMountActive", "integratedMountPositions", "integratedBoltSpecs",
  "strapSlotSpecs", "integratedPadFactor", "padShapeFactor", "padBreakpoints", "normFitCut", "fitCutsFor", "fitCutDepthAt", "planCornerRadii", "planShapingActive", "bodyFootprintAt", "fitBreakpoints", "fitReliefCutters", "repairAndTriangulate", "manifoldReport", "buildCutBody", "stitchCracks", "convexCutter", "clipOutsideConvex", "heightfieldIndex", "clipHeightfieldBack",
  // world-space / export helpers
  "mapToWorld", "mirrorY", "mirrorU", "concatTris", "meshVolume",
  // reference data (quick-build presets, materials) -- STYLES was removed
  // from App2: only the Tapered Boat Rail style exists, so there is no
  // style-selector array to export.
  "MATERIALS", "MAT_BASE", "VEHICLE_PRESETS", "QUICK_BUILDS",
  // frame hardware patterns (fixed, measured chassis hole patterns)
  "RAIL_PATTERNS", "RAIL_PATTERN_SETS", "RAIL_ROLE_LABEL", "railPatternById", "railPatternOf",
  "railPatternHoleSet", "railPatternEntries", "railPatternTopRef", "railPatternActive", "railPatternNormalizeP",
  "railPatternSpan", "railPatternAnchorEff", "railPatternMinLength", "railPatternToX",
  "bodyFlipped", "bodyTopPlane", "flipPolyV",
  "bodyTopAtX", "railPatternTabOn", "railPatternHoleHeights", "railPatternBodySpecs",
  "railPatternHoleFit", "railPatternSinkFit",
  "railPatternBodyFit",
  // v0.3.0: flat slider, end wall / end tab, tab reinforcement
  "flatNormalizeP", "riseV", "buildEndWall", "endTabLayout", "buildEndTab", "buildEndFeatures",
  "tabReinfParams", "tabOverlapFor", "planGussetXs", "buildTabReinforcement", "rimReinfXRange", "reinfFarEdgeU", "RIM_REINF_CLEAR",
  // v0.3.4: smooth through-body (C2 curve, long pad envelope, pocket flare)
  "smootherstep", "easeCurve", "longPadEnvelope", "longPadRampLen", "cutterFrustumU",
  "TAU",
];

function extract() {
  const html = fs.readFileSync(HTML_PATH, "utf8");

  const startIdx = html.indexOf(START_MARKER);
  if (startIdx === -1) {
    throw new Error(
      `extract-geometry-core: start marker not found in ${HTML_PATH} — ` +
      `the geometry-core block may have been renamed/moved. Update START_MARKER.`
    );
  }
  let endIdx = html.indexOf(END_MARKER, startIdx);
  // src/slider/slider-core.js is exactly the core: it ends where the marker would start
  if (endIdx === -1 && /slider-core\.js$/.test(HTML_PATH)) endIdx = html.length;
  if (endIdx === -1) {
    throw new Error(
      `extract-geometry-core: end marker (STL EXPORT section) not found after ` +
      `the start marker — update END_MARKER.`
    );
  }

  const body = html.slice(startIdx, endIdx).trimEnd();

  const banner =
    "// AUTO-GENERATED by extract-geometry-core.js — do not hand-edit.\n" +
    "// This is the pure geometry/data slice of rockslider_designer.html,\n" +
    "// re-extracted from that file every time run-tests.js runs, so it can\n" +
    "// never silently drift out of sync with the shipped app.\n" +
    '"use strict";\n\n';

  const footer =
    "\n\nmodule.exports = {\n" +
    EXPORT_NAMES.map((n) => `  ${n}`).join(",\n") +
    "\n};\n";

  const out = banner + body + footer;
  fs.writeFileSync(OUT_PATH, out, "utf8");
  return OUT_PATH;
}

if (require.main === module) {
  const p = extract();
  console.log("wrote " + p);
}

module.exports = { extract, HTML_PATH, OUT_PATH, EXPORT_NAMES };
