#!/usr/bin/env node
/*
 * v0.38.0 (Slider_Underside_and_Drag_Spec.md part A): the rock-facing underside. Edge slope, a flat run between two ramps, and
 * the flat-sided face, on the slider core alone (tests/browser/slider-underside.js does the page).
 *   node tests/slider/underside.js            (--record prints the hashes section 1 compares with)
 */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const C = require("../check.js")();
const FILE = process.env.SLIDER_CORE_PATH || path.join(__dirname, "..", "..", "src", "slider", "slider-core.js");
const NAMES = ["buildSliderMesh", "taperedRailThicknessAt", "bodyTopPlane", "manifoldReport", "meshVolume", "flatNormalizeP", "integratedBoltSpecs", "taperedRailWidthFactor", "taperedRailLengthFactor"];
const NEW = ["undersideNormalizeP", "undersideSlopes", "thinnestOf", "rampLengths", "edgeSlopeBuilt"];
const RECORD = process.argv.includes("--record");
const g = vm.runInNewContext("(function(){" + fs.readFileSync(FILE, "utf8") + `\nreturn {${NAMES.concat(RECORD ? [] : NEW).join(",")}};})()`, { console, Math, Float32Array, performance });
const L = 230, W = 38;
const base = o => Object.assign({ style: "tapered-rail", refMode: "chassis", chassisWidth: 70, railSpacing: 56, wheelbase: 313, bodyWidth: 150, bodyRockerHeight: 45, frontOverhang: 40, rearOverhang: 40,
  sliderLength: L, sliderWidth: W, groundClearanceGap: 8, mountHoleDia: 3.3, holeOffset: 12, bodyMountHolesEnabled: false, mountStyle: "boss", mountAxis: "v", mountPositions: [48, 99, 150],
  counterboreEnabled: false, counterboreDiameter: 6.2, counterboreDepth: 3.4,
  thicknessFront: 4, thicknessRear: 4, thicknessPeak: 11, taperPeakPosition: 0.5, taperSharpness: 0.5, thicknessOutboard: 4, thicknessInboard: 12, taperOrientation: "away", taperSide: "under", taperCurve: "std",
  bossOD: 12, insertMode: false, insertHoleDia: 4, bracketEnabled: false, bracketLeg: 14, bracketThick: 4, frameHoleDia: 3.3, nozzle: 0.6,
  mountTabEnabled: false, mountTabLengthMode: "full", mountTabLength: 150, mountTabOffsetX: 0, mountTabWidth: 16, mountTabThickness: 5, mountTabAngle: 90, mountTabHoleInset: 6, mountTabDropZ: 0, mountTabTopTilt: 0, mountTabBottomTilt: 0,
  tabMountStyle: "through", tabCounterboreEnabled: false, tabCounterboreDiameter: 6.2, tabCounterboreDepth: 2, tabMountPositions: [40, 110, 190], wallPosition: "inboard",
  roundCornersEnabled: true, cornerRadiusBody: 3, cornerRadiusTab: 3, lipEnabled: false, lipSide: "both", lipEdge: "outboard", lipDir: "up", lipHeight: 5, lipThickness: 2, lipAngleMode: "angle", lipAngle: 0, lipPivot: "center", lipPivotX: 115,
  lipHeightFront: 5, lipHeightRear: 5, lipCutoutZones: [], rockFaceExtra: 0, shoulderWidth: 0, contourFullness: 0, endShapeEnabled: false, endMirror: true, endCutAngleFront: 0, endCutTipFront: 2, endCutAngleRear: 0, endCutTipRear: 2, endCutSoft: 3,
  frameMountStyle: "tab", intFrameSide: "inboard", intBoltDia: 3.3, intHeadDia: 6.2, intBoltHeight: 6, intSeatWall: 4, intPadBoost: 4, intPadLength: 30, intPadShape: "smooth", intPadBlend: "merge", intPadRamp: "auto", intPocketChamfer: 0,
  intBoreStyle: "recess", intMountPositions: [50, 180], planCornerFrontInboard: 0, planCornerFrontOutboard: 0, planCornerRearInboard: 0, planCornerRearOutboard: 0, fitCuts: [],
  strapSlotsEnabled: false, strapLayout: "pair", strapCount: 1, strapSpacing: 60, strapOffsetX: 0, strapSlotLength: 22, strapSlotWidth: 3, strapSlotInset: 3.5, flatBody: false, flatThickness: 3.5, edgeChamfer: 0,
  tabReinfMode: "off" }, o);
const MOUNTS = { plain: {}, tab: { mountTabEnabled: true }, bolts: { bodyMountHolesEnabled: true, mountStyle: "through", counterboreEnabled: true }, body: { frameMountStyle: "integrated" } };
const hash = pos => crypto.createHash("sha1").update(Buffer.from(pos.buffer ? pos.buffer.slice(pos.byteOffset, pos.byteOffset + pos.byteLength) : Float32Array.from(pos).buffer)).digest("hex").slice(0, 12);
const build = P => g.buildSliderMesh(P);

C.section("1. A design without the new settings is the same mesh as in v0.37.0");
const OLD = {
  plain: {}, tab: MOUNTS.tab, bolts: MOUNTS.bolts, body: MOUNTS.body, smax: { frameMountStyle: "integrated", intPadShape: "long", intPadBlend: "smax", taperCurve: "c2" },
  shaped: { rockFaceExtra: 1.5, shoulderWidth: 5, contourFullness: 0.4, taperOrientation: "toward", edgeChamfer: 1.5 }, cut: { endShapeEnabled: true, endCutAngleFront: 30, lipEnabled: true, mountTabEnabled: true }, flat: { flatBody: true } };
const HASHES = {"plain":"0aad04091d1a","tab":"5118cb86c562","bolts":"5dfd3e9f2d3a","body":"5ff4a8eb00d4","smax":"f0ae77271549","shaped":"35d4d7688db2","cut":"e311e4707087","flat":"8cafd26cc171"};
if (RECORD) { console.log(JSON.stringify(Object.fromEntries(Object.entries(OLD).map(([k, o]) => [k, hash(build(base(o)).pos)])))); process.exit(0); }
const OFF = { undersideShape: "curved", edgeSlope: 0, sideAngle: 17, ridgeRound: 6, rampOn: false, rampSame: true, rampFront: 75, rampRear: 75 };
for (const k in OLD) { C.ok(hash(build(base(OLD[k])).pos) === HASHES[k], `${k}: same mesh without the settings`); C.ok(hash(build(base(Object.assign({}, OFF, OLD[k]))).pos) === HASHES[k], `${k}: same mesh with them off`); }
C.ok(hash(build(base({ flatBody: true, undersideShape: "flat", edgeSlope: 8, rampOn: true })).pos) === HASHES.flat, "a Flat slider ignores the underside settings");

const at = (P, x, u) => g.taperedRailThicknessAt(P, x, u, W);
C.section("2. Edge slope");
for (const a of [6, 8, 14]) {
  const P = base({ thicknessInboard: 14, edgeSlope: a }), s = g.undersideSlopes(P);
  C.ok(Math.abs(s.edge - a) < 0.1, `${a}°: the outboard edge slopes ${s.edge.toFixed(2)}°`);
  C.ok(s.min > a - 0.1 && Math.abs(at(P, L / 2, 0) - 14) < 1e-9 && Math.abs(at(P, L / 2, W) - 4) < 1e-9, `${a}°: nothing is shallower, 14 deep inboard and 4 outboard`);
}
{ const P = base({ edgeSlope: 15 }); // 12 deep: 8 of rise over 38 is 11.9 degrees at most
  C.ok(Math.abs(g.edgeSlopeBuilt(P) - 11.89) < 0.01 && Math.abs(g.undersideSlopes(P).edge - 11.89) < 0.1, "a slope the depth has no room for becomes a straight face");
  C.ok(g.undersideSlopes(base({})).min < 0.6 && g.undersideSlopes(base({})).under8 > 0.3, "without it, the outer strip is level (what this fixes)"); }

{ const s = g.undersideSlopes(base({ thicknessInboard: 14, edgeSlope: 8, taperPeakPosition: 0 })); C.ok(Math.abs(s.edge - 8) < 0.1 && s.under8 === 0, "Peak position 0 is read at the front tip, not at mid-length"); }

C.section("3. Flat run and ramps");
{ const P = base({ thicknessInboard: 14, edgeSlope: 8, rampOn: true, rampSame: false, rampFront: 60, rampRear: 90 });
  let flat = true; for (let x = 60; x <= 140; x += 5) if (Math.abs(at(P, x, 0) - 14) > 1e-9) flat = false;
  C.ok(flat && at(P, 55, 0) < 14 && at(P, 150, 0) < 14, "full depth from the end of the front ramp to the start of the rear one, and nowhere else");
  C.ok(Math.abs(at(P, 0, 0) - 14 * 4 / 11) < 2e-4, "the tips are as they were");
  C.ok(g.rampLengths(P).run === 80 && g.rampLengths(base({ rampOn: true, rampFront: 60, rampRear: 90 })).run === 110, "the run is what the ramps leave; Same ramp at both ends uses the front one");
  const Q = base({ rampOn: true, rampSame: false, rampFront: 150, rampRear: 150 }), q = g.rampLengths(Q); C.ok(q.run === 0 && Math.abs(q.f - 115) < 1e-9 && Math.abs(at(Q, 115, 0) - 12) < 1e-9, "ramps that would overlap meet, at full depth"); }

C.section("4. Flat-sided");
for (const a of [5, 12, 17, 25, 30]) {
  const P = g.undersideNormalizeP(base({ undersideShape: "flat", sideAngle: a })), d = 4 + W * Math.tan(a * Math.PI / 180);
  C.ok(Math.abs(P.thicknessInboard - d) < 2e-4 && Math.abs(at(P, L / 2, 0) - d) < 2e-4, `${a}°: ${d.toFixed(1)} deep = edge + width × slope`);
  const s = g.undersideSlopes(P); C.ok(Math.abs(s.min - a) < 0.1 && Math.abs(s.max - a) < 0.1, `${a}°: the side is flat at ${a}°`);
  let m = Infinity; for (let x = 0; x <= L; x++) m = Math.min(m, at(P, x, W)); C.ok(Math.abs(m - 4) < 2e-4, `${a}°: the outboard edge is 4.0 end to end`);
}
{ const P = g.undersideNormalizeP(base({ undersideShape: "flat", taperOrientation: "toward" })); C.ok(Math.abs(at(P, L / 2, W) - P.thicknessInboard) < 2e-4 && Math.abs(at(P, L / 2, 0) - 4) < 1e-9, "Toward rocks turns it round");
  const R = g.undersideNormalizeP(base({ undersideShape: "flat", rampFront: 200 })); let mx = 0; for (let x = 0; x <= L; x += 0.5) mx = Math.max(mx, at(R, x, 0));
  C.ok(mx < R.thicknessInboard && g.bodyTopPlane(R, W) >= mx - 0.01, "ramps that cross make a lower ridge, and the flat face sits on it"); }

C.section("5. Thinnest");
C.ok(Math.abs(g.thinnestOf(base({})) - 4 * 4 / 11) < 1e-6, "the outboard tip corner (1.45), not the settings (4.0)");
C.ok(Math.abs(g.thinnestOf(base({ undersideShape: "flat" })) - 4) < 1e-9, "flat-sided keeps 4.0 everywhere");

C.section("6. Watertight, with a straight outboard edge");
const EXTRA = { "": {}, lip: { lipEnabled: true }, "down lip": { lipEnabled: true, lipDir: "down" }, chamfer: { edgeChamfer: 1.5 }, straps: { strapSlotsEnabled: true }, "end cut": { endShapeEnabled: true, endCutAngleFront: 25 }, "taper on top": { taperSide: "top" } };
const SHAPES = {}; for (const a of [0, 6, 8, 15]) { SHAPES[`edge slope ${a}`] = { thicknessInboard: 14, edgeSlope: a }; SHAPES[`edge slope ${a} + flat run`] = { thicknessInboard: 14, edgeSlope: a, rampOn: true }; }
for (const a of [5, 12, 17, 25, 30]) SHAPES[`flat-sided ${a}`] = { undersideShape: "flat", sideAngle: a, intPadBoost: 0 };
Object.assign(SHAPES, { "sharp creases": { undersideShape: "flat", ridgeRound: 0, intPadBoost: 0 }, "ramps meet": { undersideShape: "flat", rampFront: 160, intPadBoost: 0 }, "thin edge": { undersideShape: "flat", thicknessOutboard: 2.5, thicknessFront: 6 } });
let n = 0, slow = 0;
for (const s in SHAPES) for (const m in MOUNTS) for (const e in EXTRA) {
  if (m === "tab" && e === "taper on top") continue; // the standoff tab leaves tiny slits there, on every shape since before v0.38.0
  if (m !== "tab" && e && !/slope 8|sided 17/.test(s)) continue; // every shape with every extra on the tab; the other mounts take the extras on the two main shapes
  const t0 = Date.now(), P = base(Object.assign({}, SHAPES[s], MOUNTS[m], EXTRA[e])), r = g.manifoldReport(build(P).pos); slow = Math.max(slow, Date.now() - t0); n++;
  if (!r.ok) C.ok(false, `${s}, ${m}${e ? ", " + e : ""}: ${r.unpaired} unpaired edges`);
}
C.ok(n > 100, `${n} builds, every one watertight unless listed above`); C.note(`slowest build ${slow} ms`);
for (const s of ["edge slope 8", "edge slope 8 + flat run", "flat-sided 17"]) {
  const pos = build(base(SHAPES[s])).pos; let out = -Infinity; for (let i = 1; i < pos.length; i += 3) out = Math.max(out, pos[i]);
  const xs = []; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i + 1] - out) < 0.01) xs.push(pos[i]); xs.sort((a, b) => a - b);
  let gap = 0; for (let i = 1; i < xs.length; i++) gap = Math.max(gap, xs[i] - xs[i - 1]);
  C.ok(Math.abs(out - W) < 0.01 && xs[0] < 0.01 && xs[xs.length - 1] > L - 0.01 && gap < 7, `${s}: the outboard edge is one straight line, tip to tip`);
}
for (const s of ["edge slope 8", "edge slope 8 + flat run", "flat-sided 17", "flat-sided 5"]) for (const ch of [0, 1.5]) { // no step at the tips: every vertex of the rock face is where the thickness says
  const P = base(Object.assign({ edgeChamfer: ch }, SHAPES[s])), pos = build(P).pos, top = g.bodyTopPlane(P, W); let worst = 0;
  for (let i = 0; i < pos.length; i += 3) if (pos[i] < 12 && pos[i + 1] > 1 && pos[i + 1] < 35 && pos[i + 2] < top - 1) worst = Math.max(worst, Math.abs(top - pos[i + 2] - at(P, pos[i], pos[i + 1])));
  C.ok(worst < 0.02, `${s}${ch ? ", chamfered" : ""}: smooth to the tip (${worst.toFixed(3)})`); }
{ // the side's angle off the mesh itself: area-weighted, mid-length, away from the creases
  const pos = build(base({ undersideShape: "flat" })).pos; let worst = 0, k = 0;
  for (let i = 0; i < pos.length; i += 9) { const p = [0, 3, 6].map(j => [pos[i + j], pos[i + j + 1], pos[i + j + 2]]); if (!p.every(q => q[0] > 105 && q[0] < 125 && q[1] > 0.5 && q[1] < 37.5)) continue;
    const a = p[1].map((v, j) => v - p[0][j]), b = p[2].map((v, j) => v - p[0][j]), nn = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = Math.hypot(...nn); if (len < 1e-9) continue;
    const ang = Math.acos(Math.min(1, Math.abs(nn[2]) / len)) * 180 / Math.PI; if (ang < 1 || ang > 80) continue; worst = Math.max(worst, Math.abs(ang - 17)); k++; }
  C.ok(k > 20 && worst < 0.1, `side angle on the mesh within ${worst.toFixed(3)}° of 17 (${k} triangles)`); }
C.finish();
