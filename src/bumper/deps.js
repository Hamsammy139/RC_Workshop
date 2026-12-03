/* ============================================================================
   src/bumper/deps.js — what the ported bumper core needs from the skid core, taken from SkidApp.core
   (the same functions the standalone app shared in one scope; skid-core.js itself is not touched).
   ========================================================================== */
const { meshModel, orient, polyArea, circlePts, windingAt, segDist, segSegDist, polySelfIntersects, dedupePts, meshStats, manifoldCheck } = SkidApp.core;
const f2 = v => (+v).toFixed(2), fT = v => String(+(+v).toFixed(2));
const M3_LEN = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 35, 40, 45, 50, 55, 60]; // v0.5.0's screw stock (a prefix of the link's STOCK_LEN)
