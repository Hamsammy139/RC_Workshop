#!/usr/bin/env node
/*
 * v0.40.0 (Slider_Underside_and_Drag_Spec.md part C): pockets in the slider's flat face, on the slider core alone (tests/browser/slider-relief.js does the page).
 *   node tests/slider/relief.js
 */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto");
const C = require("../check.js")(); C.near = (a, b, t, m) => C.ok(Math.abs(a - b) <= t, `${m} (${a.toFixed(1)}, want ${b.toFixed(1)})`);
const FILE = process.env.SLIDER_CORE_PATH || path.join(__dirname, "..", "..", "src", "slider", "slider-core.js");
const NAMES = ["buildSliderMesh", "taperedRailThicknessAt", "bodyTopPlane", "manifoldReport", "meshVolume", "flatNormalizeP", "integratedBoltSpecs", "taperedRailWidthFactor", "taperedRailLengthFactor", "undersideNormalizeP", "pocketWeight", "pocketNumbers", "printsFlatDown"];
const g = vm.runInNewContext("(function(){" + fs.readFileSync(FILE, "utf8") + `\nreturn {${NAMES.join(",")}};})()`, { console, Math, Float32Array, performance });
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

const S14 = { edgeSlope: 8, thicknessInboard: 14 };
const SHAPES = { curved: Object.assign({ edgeChamfer: 1.5 }, S14), "extra smooth": Object.assign({ taperCurve: "c2" }, S14), "old shape": {}, "flat run": Object.assign({ rampOn: true, rampSame: true, rampFront: 75 }, S14),
  "flat-sided": { undersideShape: "flat", sideAngle: 17, ridgeRound: 6, rampFront: 75, rampSame: true, rampRear: 75, intPadBoost: 0 }, "flat slider": { flatBody: true, flatThickness: 8 }, "taper on top": Object.assign({ taperSide: "top" }, S14),
  lip: Object.assign({ lipEnabled: true }, S14), "edge cuts": Object.assign({ fitCuts: [{ edge: "outboard", shape: "arc", type: "through", start: 80, end: 150, depth: 8, radius: 3 }, { edge: "inboard", shape: "notch", type: "relief", start: 100, end: 120, depth: 9, radius: 2, reliefDepth: 3 }], planCornerFrontOutboard: 8 }, S14) };
MOUNTS.straps = { strapSlotsEnabled: true };
const ON = { pocketsOn: true };
/* the rock face stays as it is (smooth, so the truck slides off): the lowest and highest v on a grid of (x, u), but not on a screw hole's rim */
const faces = pos => { const lo = new Map(), hi = new Map(); for (let t = 0; t < pos.length; t += 9) { const [ax, au, av, bx, bu, bv, cx, cu, cv] = pos.subarray(t, t + 9), d = (bx - ax) * (cu - au) - (cx - ax) * (bu - au); if (Math.abs(d) < 1e-9) continue;
  for (let i = Math.ceil((Math.min(ax, bx, cx) - 0.37) / 2); i * 2 + 0.37 <= Math.max(ax, bx, cx); i++) for (let j = Math.ceil(Math.min(au, bu, cu) - 0.41); j + 0.41 <= Math.max(au, bu, cu); j++) { const x = i * 2 + 0.37, u = j + 0.41, s = ((x - ax) * (cu - au) - (cx - ax) * (u - au)) / d, q = ((bx - ax) * (u - au) - (x - ax) * (bu - au)) / d; if (s < -1e-9 || q < -1e-9 || s + q > 1 + 1e-9) continue;
    const v = av + s * (bv - av) + q * (cv - av), k = i + "," + j; if (!(lo.get(k) < v)) lo.set(k, v); if (!(hi.get(k) > v)) hi.set(k, v); } } return [lo, hi]; };
const rockDiff = (a, b, holes) => { const A = faces(a), B = faces(b); return Math.min(...[0, 1].map(s => { let w = 0; for (const [k, v] of A[s]) if (!holes.some(h => Math.hypot(+k.split(",")[0] * 2 + 0.37 - h, +k.split(",")[1] + 0.41 - 12) < 2.5)) w = Math.max(w, Math.abs(v - B[s].get(k))); return w; })); };

C.section("1. Off is the same mesh; the settings alone change nothing");
for (const [n, m] of Object.entries(MOUNTS)) { const P = base(Object.assign({}, S14, m)), a = hash(build(P).pos), b = hash(build(Object.assign({}, P, { pocketsOn: false, pocketSkin: 2, pocketRib: 5, pocketBorder: 9, pocketCell: 50, pocketInfill: 90 })).pos); C.ok(a === b, `${n}: ${a}`); }

C.section("2. Every shape on every mount: watertight, and the layout keeps its distances");
for (const [sn, sh] of Object.entries(SHAPES)) for (const [mn, m] of Object.entries(MOUNTS)) {
  if (sn === "taper on top" && mn === "tab") continue; // open edges there since before v0.37.0, with or without these
  const P = base(Object.assign({}, sh, m)), a = build(P), b = build(Object.assign({}, P, ON)), r = g.manifoldReport(b.pos);
  C.ok(r.ok && !r.degenerate, `${sn}, ${mn}: ${r.unpaired} open edges, ${r.degenerate} empty triangles; ${b.cells.length} pockets`);
  C.ok(b.cells.length > 0, `${sn}, ${mn}: has pockets`);
  const flat = g.printsFlatDown(P), N = g.pocketNumbers(P), bad = [];
  for (const c of b.cells) { const len = c.x1 - c.x0, wid = c.u1 - c.u0;
    if ((flat ? wid : len) > 14.001 || (flat ? len : wid) > N.cell + 0.001) bad.push(`size ${len.toFixed(1)} × ${wid.toFixed(1)}`);
    if (c.x0 < N.border - 1e-6 || c.x1 > L - N.border + 1e-6 || c.u0 < N.border - 1e-6 || c.u1 > W - N.border + 1e-6) bad.push("border");
    let t = Infinity; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) t = Math.min(t, thickness(P, c.x0 + len * i / 12, c.u0 + wid * j / 12)); if (t - c.deep < N.skin - 0.08) bad.push(`skin ${(t - c.deep).toFixed(2)}`);
    for (const d of b.cells) if (d !== c && c.x0 < d.x1 + N.rib - 1e-6 && d.x0 < c.x1 + N.rib - 1e-6 && c.u0 < d.u1 + N.rib - 1e-6 && d.u0 < c.u1 + N.rib - 1e-6) bad.push("rib");
    if (mn === "body" || mn === "bolts") for (const x of mn === "body" ? P.intMountPositions : P.mountPositions) { const rr = 3.1 + N.rib - 0.01, du = mn === "body" ? 0 : Math.max(c.u0 - 12, 12 - c.u1, 0); if (Math.hypot(Math.max(c.x0 - x, x - c.x1, 0), du) < rr * (mn === "body" ? 1 : 0.99) && du < rr) bad.push(`bolt at ${x}`); } }
  C.ok(!bad.length, `${sn}, ${mn}: skin, rib, border, size and bolts kept${bad.length ? ": " + bad.slice(0, 3).join("; ") : ""}`);
  const rd = rockDiff(a.pos, b.pos, mn === "bolts" ? P.mountPositions : []); C.ok(rd <= 0.05, `${sn}, ${mn}: the rock face stays as it was (${rd.toFixed(3)} mm at most)`);
}
function thickness(P, x, u) { const Q = Object.assign({}, P); if (Q.flatBody) g.flatNormalizeP(Q); else if (Q.undersideShape === "flat") g.undersideNormalizeP(Q); return g.taperedRailThicknessAt(Q, x, u, W); }

C.section("3. What is cut out is what was laid out");
for (const [sn, m] of [["curved", {}], ["flat slider", {}], ["flat-sided", MOUNTS.tab], ["curved", MOUNTS.body]]) { const P = base(Object.assign({}, SHAPES[sn], m)), v0 = g.meshVolume(build(P).pos), b = build(Object.assign({}, P, { pocketsOn: true })), dv = v0 - g.meshVolume(b.pos);
  const want = b.cells.reduce((s, c) => { const r = Math.min(2, (c.x1 - c.x0) / 3, (c.u1 - c.u0) / 3); return s + ((c.x1 - c.x0) * (c.u1 - c.u0) - (4 - Math.PI) * r * r) * c.deep; }, 0); C.ok(Math.abs(dv / want - 1) < 0.01, `${sn}: ${dv.toFixed(0)} mm³ out, ${want.toFixed(0)} laid out`); }
C.ok(!build(base({ thicknessInboard: 4.5, thicknessPeak: 4.5, pocketsOn: true })).cells.length, "a thin slider gets no pockets");

C.section("3b. From the code review");
/* the material left along v at (x, u), from the mesh: every crossing of the line through it */
const cross = (pos, x, u) => { const z = []; for (let i = 0; i < pos.length; i += 9) { const [ax, au, av, bx, bu, bv, cx, cu, cv] = pos.subarray(i, i + 9), d = (bx - ax) * (cu - au) - (cx - ax) * (bu - au); if (Math.abs(d) < 1e-9) continue;
  const s = ((x - ax) * (cu - au) - (cx - ax) * (u - au)) / d, t = ((bx - ax) * (u - au) - (x - ax) * (bu - au)) / d; if (s >= 0 && t >= 0 && s + t <= 1) z.push(av + s * (bv - av) + t * (cv - av)); } return z.sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 1e-4); };
const wood = z => { let t = 0; for (let i = 0; i + 1 < z.length; i += 2) t += z[i + 1] - z[i]; return t; };
const skinOf = b => { let m = Infinity; for (const c of b.cells) for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) m = Math.min(m, wood(cross(b.pos, c.x0 + 0.71 + (c.x1 - c.x0 - 1.42) * i / 6, c.u0 + 0.713 + (c.u1 - c.u0 - 1.426) * j / 6))); return m; };
for (const [n, o] of Object.entries({ "side-axis holes": { mountAxis: "u", bodyMountHolesEnabled: true, mountStyle: "through" }, "a counterbore by the end": { bodyMountHolesEnabled: true, mountStyle: "through", counterboreEnabled: true, mountPositions: [3.5, 99, 150] } })) {
  const P = base(Object.assign({}, S14, o)), a = build(P), b = build(Object.assign({}, P, ON)), x = P.mountPositions; C.ok(g.manifoldReport(b.pos).ok || !g.manifoldReport(a.pos).ok, `${n}: watertight`); C.ok(x.every(q => cross(a.pos, q, 12).length === 0 && cross(b.pos, q, 12).length === 0), `${n}: every hole still goes through`); }
for (const r of [0.3, 2]) { const b = build(base({ flatBody: true, flatThickness: 9, pocketsOn: true, fitCuts: [{ edge: "inboard", shape: "notch", type: "through", start: 100, end: 130.5, depth: 14, radius: r }] })); C.ok(b.cells.every(c => c.u0 >= 20 - 1e-6 || c.x1 <= 94.001 || c.x0 >= 136.4), `a notch keeps the border on its end walls too (radius ${r})`); }
for (const [n, o, min] of [["round ends", { flatThickness: 10, cornerRadiusBody: 15 }, 3], ["a wide chamfer", { flatThickness: 10, edgeChamfer: 5, pocketBorder: 3, pocketSkin: 2, roundCornersEnabled: false }, 2]]) { const b = build(base(Object.assign({ flatBody: true, pocketsOn: true }, o))), m = skinOf(b); C.ok(b.cells.length && m >= min - 0.02 && g.manifoldReport(b.pos).ok, `${n}: ${m.toFixed(2)} mm of skin on the mesh (${min} asked), ${b.cells.length} pockets, watertight`); }
{ const up = base(Object.assign({}, SHAPES["taper on top"], { lipEnabled: true, pocketsOn: true })); C.ok(!g.printsFlatDown(up) && build(up).cells.every(c => c.x1 - c.x0 <= 14.001), "an up lip on the flat face: the file lies on its side, so the short side runs along x"); }
for (const w of [66, 86, 120, 160]) for (const o of [{ lipEnabled: true, lipDir: "down" }, { pocketCell: 8 }]) { const b = build(base(Object.assign({ flatBody: true, flatThickness: 10, sliderWidth: w, pocketsOn: true }, o))); C.ok(b.cells.length > 20, `${w} wide: ${b.cells.length} pockets`); }

C.section("4. The plastic estimate");
{ const c = [{ x0: 0, x1: 30, u0: 0, u1: 14, deep: 8 }], at = f => g.pocketWeight(c, f, true); const V = 3360, A = 420, wall = 2 * 44 * 8 * 1.2;
  C.near(at(1).saved, V, 1e-6, "solid: all of the pocket is saved"); C.near(at(0).saved, A - wall - A, 1e-6, "hollow: the walls are extra, the floor stands in for the lid it leaves out"); C.near(at(at(0).even).saved, 0, 1e-6, `it breaks even at ${(at(0).even * 100).toFixed(0)} %`); }
{ const N = g.pocketNumbers({ pocketSkin: 0.5, pocketRib: "", pocketCell: 500, pocketInfill: 15 }); C.ok(N.skin === 2 && N.rib === 2.4 && N.cell === 60 && N.infill === 0.15, "the skin is never under 2 mm, a blank box is the default"); }

C.section("5. Designs at random");
{ let seed = 20261224, n = 0; const R = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, pk = a => a[Math.floor(R() * a.length)], bad = [];
  for (; n < 26; n++) { const sn = pk(Object.keys(SHAPES)), mn = pk(Object.keys(MOUNTS)); if (sn === "taper on top" && mn === "tab") continue;
    const lens = sn === "edge cuts" ? [175, 200, 231.5, 260] : [120, 175, 200, 231.5, 260]; // an edge cut that runs past the end leaves open edges with or without these
    const o = { sliderLength: pk(lens), sliderWidth: pk([24, 30, 38.5, 45, 52]), intMountPositions: pk([[50, 180], [40, 110], [33.3, 97.7]]), pocketSkin: pk([2, 3, 3.5]), pocketRib: pk([1.6, 2.4, 3]), pocketBorder: pk([4, 6, 7.5]), pocketCell: pk([15, 30, 45]) };
    const r = g.manifoldReport(build(base(Object.assign({}, SHAPES[sn], MOUNTS[mn], o, ON))).pos); if (!r.ok) bad.push(sn + "/" + mn + " " + JSON.stringify(o)); }
  // four that left a hairline while this was being built
  for (const [sn, mn, o] of [["flat-sided", "body", { sliderLength: 175, sliderWidth: 24, pocketRib: 1.6, pocketCell: 15 }], ["flat slider", "body", { sliderLength: 200, sliderWidth: 45, pocketSkin: 2, pocketRib: 1.6 }], ["flat slider", "straps", { sliderLength: 231.5, sliderWidth: 45, taperPeakPosition: 0.4 }], ["flat-sided", "body", { sliderLength: 260, sliderWidth: 52, pocketSkin: 3.5, pocketBorder: 4, pocketCell: 15 }]]) {
    const r = g.manifoldReport(build(base(Object.assign({}, SHAPES[sn], MOUNTS[mn], o, ON))).pos); if (!r.ok) bad.push(sn + "/" + mn); }
  C.ok(!bad.length, `30 designs, ${bad.length} not watertight ${bad.slice(0, 2)}`); }
C.finish();
