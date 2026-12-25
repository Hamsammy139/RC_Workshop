#!/usr/bin/env node
/*
 * Lip, end wall and end tab over a Relief cut (v0.46.0): the pocket used to open under their foot, so they hung in the air.
 * Reads the built mesh: the line through the part at (x, u) must meet one unbroken run of material.
 *   node tests/slider/lip-relief.js
 */
"use strict";
const path = require("path"), fs = require("fs"), C = require("../check.js")();
const src = fs.readFileSync(process.env.SLIDER_CORE_PATH || path.join(__dirname, "..", "..", "src", "slider", "slider-core.js"), "utf8"), g = {};
new Function("m", src + "\nObject.assign(m,{buildSliderMesh,manifoldReport,bodyFootprintAt});")(g);

const BASE = { style: "tapered-rail", sliderLength: 230, sliderWidth: 38, mountHoleDia: 3.3, holeOffset: 12, bodyMountHolesEnabled: false, mountStyle: "boss", mountAxis: "v", mountPositions: [], bossOD: 12, frameHoleDia: 3.3,
  thicknessFront: 4, thicknessRear: 4, thicknessPeak: 11, taperPeakPosition: 0.5, taperSharpness: 0.5, thicknessOutboard: 4, thicknessInboard: 14, taperOrientation: "away", taperSide: "under", taperCurve: "std",
  mountTabEnabled: false, frameMountStyle: "tab", roundCornersEnabled: true, cornerRadiusBody: 3, rockFaceExtra: 0, shoulderWidth: 0, contourFullness: 0,
  lipEnabled: true, lipSide: "both", lipEdge: "outboard", lipDir: "up", lipHeight: 5, lipThickness: 2, lipAngleMode: "angle", lipAngle: 0, lipPivot: "center", lipCutoutZones: [], nozzle: 0.6, fitCuts: [] };
const FLAT = { flatBody: true, flatThickness: 6 };
const cut = (o) => ({ fitCuts: [Object.assign({ edge: "outboard", shape: "notch", type: "relief", start: 60, end: 170, depth: 11, radius: 2, reliefDepth: 2 }, o)] });
const build = (...o) => { const P = Object.assign({}, BASE, ...o); const r = g.buildSliderMesh(P); r.lipInfo = r.lipInfo || { gap: 0, run: 0 }; return { P, r }; };
/* the separate runs of material along v at (x, u), overlapping solids merged */
function runs(pos, x, u) {
  const z = [];
  for (let i = 0; i < pos.length; i += 9) {
    const [ax, au, av, bx, bu, bv, cx, cu, cv] = pos.subarray(i, i + 9), d = (bx - ax) * (cu - au) - (cx - ax) * (bu - au); if (Math.abs(d) < 1e-9) continue;
    const s = ((x - ax) * (cu - au) - (cx - ax) * (u - au)) / d, t = ((bx - ax) * (u - au) - (x - ax) * (bu - au)) / d;
    if (s >= 0 && t >= 0 && s + t <= 1) z.push([av + s * (bv - av) + t * (cv - av), d > 0 ? -1 : 1]);
  }
  z.sort((a, b) => a[0] - b[0]);
  const out = []; let n = 0, from = null;
  for (const [v, w] of z) { const was = n; n += w; if (was === 0) from = v; else if (n === 0) { if (out.length && from - out[out.length - 1][1] < 1e-4) out[out.length - 1][1] = v; else out.push([from, v]); } }
  return out;
}
const lipU = (P, x) => { const [lo, hi] = g.bodyFootprintAt(P, x, P.sliderWidth); return P.lipEdge === "inboard" ? lo + 0.913 : hi - 0.913; };
/* how many of the stations along the lip have a gap under it, and how tall the shortest column is */
function along(b, n) { let loose = 0, low = Infinity; for (let i = 0; i < (n || 60); i++) { const x = 1.37 + (b.P.sliderLength - 2.7) * i / (n || 60), r = runs(b.r.pos, x, lipU(b.P, x)); if (r.length !== 1) loose++; low = Math.min(low, r.reduce((s, q) => s + q[1] - q[0], 0)); } return { loose, low }; }

C.section("1. Without a Relief cut nothing changes");
for (const [n, o] of [["plain", {}], ["through cut", cut({ type: "through" })], ["flat", FLAT], ["end wall", { endWallOn: true, endWallEnd: "rear" }]]) { const b = build(o); C.ok(along(b).loose === 0 && (!b.r.lipInfo || b.r.lipInfo.gap === 0), `${n}: the lip stands on the slider`); }

C.section("2. The lip reaches the pocket's floor");
for (const shape of ["arc", "notch", "rampIn", "rampOut"]) for (const [bn, body] of [["flat", FLAT], ["curved", { thicknessOutboard: 8, thicknessFront: 8, thicknessRear: 8 }]]) for (const lipDir of ["up", "down"]) for (const taperSide of ["under", "top"]) for (const edge of ["outboard", "inboard"]) {
  const S = { sliderLength: 120, taperSide }, c = cut({ shape, edge, start: 35, end: 85, reliefDepth: 3 }), b = build(body, S, { lipDir, lipEdge: edge }, c), a = along(b, 25), m = g.manifoldReport(b.r.pos), was = g.manifoldReport(build(body, S, { lipEnabled: false }, c).r.pos);
  C.ok(a.loose === 0 && b.r.lipInfo.gap === 0 && m.unpaired <= was.unpaired, `${shape}, ${bn}, lip ${lipDir}, ${edge}, taper ${taperSide}: ${a.loose} loose, ${b.r.lipInfo.gap.toFixed(1)} left out, ${m.unpaired} open edges (${was.unpaired} without the lip)`);
}
{ const b = build(FLAT, cut({ start: 0, end: 230 })), a = along(b); C.ok(a.loose === 0 && a.low > 8 && b.r.lipInfo.gap === 0, `a relief along the whole edge: the lip is one piece with the slider (${a.low.toFixed(2)} tall)`); }

C.section("3. No floor: the lip is left out there");
{ const b = build(FLAT, cut({ reliefDepth: 5.2 })), r = runs(b.r.pos, 115, lipU(b.P, 115)); C.ok(along(b).loose === 0 && Math.abs(b.r.lipInfo.gap - 110) < 1.5 && r.length === 1 && r[0][1] - r[0][0] < 1, `0.8 mm of floor: ${b.r.lipInfo.gap.toFixed(1)} mm left out`); }
{ const b = build(FLAT, cut({ reliefDepth: 5 })); C.ok(b.r.lipInfo.gap === 0 && along(b).loose === 0, "1 mm of floor holds it"); }
{ const b = build(FLAT, cut({ start: 0, end: 230, reliefDepth: 9 })); C.ok(Math.abs(b.r.lipInfo.gap - b.r.lipInfo.run) < 1e-6 && b.r.lipInfo.run > 229, "cut right through along the whole edge: no lip at all"); }

C.section("4. End wall and end tab");
const wall = (b, x) => { let loose = 0; for (let i = 0; i < 30; i++) if (runs(b.r.pos, x, 1.03 + 36 * i / 30).length !== 1) loose++; return loose; };
for (const lipDir of ["up", "down"]) for (const lipEnabled of [true, false]) for (const depth of [11, 38]) for (const end of ["front", "rear"]) {
  const c = end === "front" ? { start: 0, end: 40 } : { start: 190, end: 230 }, b = build(FLAT, { lipDir, lipEnabled, endWallOn: true, endWallEnd: end, endWallThickness: 2.5 }, cut(Object.assign({ depth, reliefDepth: 3 }, c)));
  const x = end === "front" ? 1.21 : 228.79; C.ok(wall(b, x) === 0 && !b.r.rimInfo.wallGap, `${end} wall, lip ${lipEnabled ? lipDir : "off"}, relief ${depth} deep into the width: ${wall(b, x)} of 30 loose`); }
{ const b = build(FLAT, { lipEnabled: false, endWallOn: true, endWallEnd: "front" }, cut({ start: 0, end: 40, depth: 38, reliefDepth: 5.5 })); C.ok(b.r.rimInfo.wallGap && b.r.rimInfo.wallGap.built === 0, "no floor across the width: the end wall is left out"); }
{ const b = build(FLAT, { lipEnabled: false, endTabOn: true, endWallOn: false, endWallEnd: "rear", endTabOffsetU: 26 }, cut({ start: 190, end: 230, depth: 20, reliefDepth: 3 })), L = b.r.rimInfo.endTab;
  C.ok(runs(b.r.pos, 227.3, L.uc + 3).length === 1, "an end tab without a wall reaches the floor"); }

C.section("5. From the code review");
const W = { endWallOn: true, endWallEnd: "rear", endWallThickness: 2.5 }, T = { endTabOn: true, endTabOffsetU: 26 }, end = (o) => cut(Object.assign({ start: 190, end: 230, depth: 20, reliefDepth: 3 }, o));
for (const lipDir of ["up", "down"]) { const b = build(FLAT, W, T, { lipDir }, end()), u = b.r.rimInfo.endTab.uc + 3; C.ok([225.7, 227.1, 229.3].every(x => runs(b.r.pos, x, u).length === 1), `lip ${lipDir}: an end tab on an end wall reaches the floor too`); }
{ const b = build(FLAT, W, T, { lipEnabled: false }, end({ depth: 38, reliefDepth: 5.5 })); C.ok(b.r.rimInfo.tabLeftOut && b.r.rimInfo.wallGap.built === 0, "no floor: the end tab goes with its wall"); }
{ const c = cut({ depth: 15, radius: 4, type: "through" }); c.fitCuts.push({ edge: "inboard", shape: "notch", type: "relief", start: 80, end: 150, depth: 24, radius: 2, reliefDepth: 3 }); const b = build(FLAT, c); C.ok(along(b).loose === 0, "a relief from the other edge under a lip moved in by a through cut"); }
{ const b = build(FLAT, W, { lipEnabled: false, cornerRadiusBody: 6 }, end({ start: 180, depth: 38 })); C.ok(!b.r.rimInfo.wallGap, "a rounded end is not counted twice: the wall stays"); }
{ const b = build(FLAT, W, { lipEnabled: false }, end({ shape: "arc", start: 200, end: 226, depth: 30 })); C.ok([20, 25].every(u => runs(b.r.pos, 228.8, u).length === 1), "a deep arc is wider than its ends"); }
{ const b = build(FLAT, W, { lipEnabled: false }, end({ depth: 37, reliefDepth: 7 })); C.ok(b.r.rimInfo.wallGap && b.r.rimInfo.wallGap.built === 0, "a wall held by the last millimetre is left out"); }
{ const b = build(FLAT, W, { lipEnabled: false }, end({ depth: 20, reliefDepth: 7 })), q = b.r.rimInfo.wallGap; C.ok(q && Math.abs(q.built - 18) < 2, `half a wall over half a floor (${q && q.built.toFixed(1)} of 38)`); }
{ const b = build(FLAT, W, end({ depth: 1.5, reliefDepth: 5.5 })); C.ok(wall(b, 228.79) === 0, "a narrow relief under the lip"); }
{ const P = Object.assign({}, FLAT, { lipDir: "down" }), a = build(P), b = build(P, cut({ start: 100, end: 130, reliefDepth: 0.5 })); const low = (q, x) => runs(q.r.pos, x, lipU(q.P, x))[0][0];
  C.ok([0.4, 3.1, 60, 115, 226].every(x => Math.abs(low(a, x) - low(b, x)) < 0.02), "a small relief leaves the lip's own edge where it was"); }
C.finish();
