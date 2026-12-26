#!/usr/bin/env node
/*
 * v0.50.0 (Two_Angle_Cab_Slider_Spec.md): the two-angle edge, Auto lip thickness and the quick build, read from the built mesh.
 *   node tests/slider/two-angle.js
 */
"use strict";
const path = require("path"), fs = require("fs"), C = require("../check.js")();
const src = fs.readFileSync(process.env.SLIDER_CORE_PATH || path.join(__dirname, "..", "..", "src", "slider", "slider-core.js"), "utf8"), g = {};
new Function("m", src + "\nObject.assign(m,{buildSliderMesh,manifoldReport,bodyFootprintAt,flatNormalizeP,twoAngleNormalizeP,rimAutoNormalizeP,lipAutoThickness,strapSlotSpecs,mountTabSpan,tabMountPositionsFor,QUICK_BUILDS,BOTTOMS});")(g);
const Q = g.QUICK_BUILDS.find(b => b.set.twoAngleOn), tan = d => Math.tan(d * Math.PI / 180);
const BASE = { style: "tapered-rail", refMode: "chassis", chassisWidth: 70, railSpacing: 56, wheelbase: 313, bodyWidth: 150, bodyRockerHeight: 45, frontOverhang: 40, rearOverhang: 40, nozzle: 0.6, taperPeakPosition: 0.5, taperSharpness: 0.5,
  taperOrientation: "away", mountPositions: [], lipCutoutZones: [], intMountPositions: [], bossOD: 12, insertHoleDia: 4, bracketLeg: 14, bracketThick: 4, frameHoleDia: 3.3, holeOffset: 12, groundClearanceGap: 8, endCutAngleRear: 0, endCutTipRear: 2 };
const make = o => g.rimAutoNormalizeP(g.twoAngleNormalizeP(g.flatNormalizeP(Object.assign({}, BASE, Q.set, { tabMountPositions: Q.tabMountPositions.slice(), fitCuts: [] }, o))));
const build = o => { const P = make(o), r = g.buildSliderMesh(P); return { P, pos: r.pos, m: g.manifoldReport(r.pos), notes: (r.rimInfo && r.rimInfo.notes) || [] }; };
const edge = (P, x) => { const b = P.edgeBendAt, L = P.sliderLength, r = tan(P.edgeAngleRear), f = tan(P.edgeAngleFront); return P.sliderWidth - (x >= b ? r * (L - x) : r * (L - b) + f * (b - x)); };
const offLine = P => { let e = 0; for (let x = 0; x < P.sliderLength - (P.planCornerRearOutboard || 0) - 0.1; x += 0.5) e = Math.max(e, Math.abs(g.bodyFootprintAt(P, x, P.sliderWidth)[1] - edge(P, x))); return e; };
/* the lowest point of the part under (x, u): what a rock touches */
function under(pos, x, u) { let z = Infinity;
  for (let i = 0; i < pos.length; i += 9) { const [ax, au, av, bx, bu, bv, cx, cu, cv] = pos.subarray(i, i + 9), d = (bu - cu) * (ax - cx) + (cx - bx) * (au - cu); if (Math.abs(d) < 1e-9) continue;
    const s = ((bu - cu) * (x - cx) + (cx - bx) * (u - cu)) / d, t = ((cu - au) * (x - cx) + (ax - cx) * (u - cu)) / d; if (s >= 0 && t >= 0 && s + t <= 1) z = Math.min(z, s * av + t * bv + (1 - s - t) * cv); }
  return z; }

C.section("1. Off changes nothing");
{ const cuts = [{ edge: "outboard", shape: "arc", type: "through", start: 10, end: 40, depth: 5, radius: 2, reliefDepth: 3 }], P = { sliderLength: 200, sliderWidth: 38, fitCuts: cuts, lipEnabled: true, lipThickness: 2, lipHeight: 20, endTabOn: true, endTabOffsetU: 20 }, a = JSON.stringify(P);
  g.rimAutoNormalizeP(g.twoAngleNormalizeP(P)); C.ok(JSON.stringify(P) === a && P.fitCuts === cuts, "a design without the switches is left alone"); }

C.section("2. The quick build");
{ const b = build({}); C.ok(b.m.ok && b.m.unpaired === 0, "closed mesh"); C.ok(offLine(b.P) < 0.01, `the edge is the two straight lines (off by ${offLine(b.P).toFixed(4)} mm)`);
  C.ok(b.P.lipThickness === 2.5, "lip 2.5 mm at 7 high"); C.ok(!b.notes.length, "no notes: " + b.notes.join(" ")); }

C.section("3. The rock face is smooth");
for (const [n, o] of [["quick build", {}], ["pockets in the top", { pocketsOn: true, flatThickness: 8, endCutTipFront: 6, pocketSkin: 3, pocketRib: 2.4, pocketBorder: 6, pocketCell: 30, pocketInfill: 0.15 }]]) { const b = build(o), P = b.P; let hi = 0, step = 0;
  for (let x = 14; x < P.sliderLength - 14; x += 3.7) for (let u = 0.6; u < edge(P, x) - P.edgeChamfer - 0.5; u += 2.9) hi = Math.max(hi, under(b.pos, x, u) - under(b.pos, 60.3, 10.1));
  C.ok(b.m.unpaired === 0 && hi < 0.04, `${n}: level to ${hi.toFixed(3)} mm between the ramps, across the bend and under the screws`);
  for (const [a, z] of [[0.4, 14], [P.sliderLength - 14, P.sliderLength - 0.4]]) for (let x = a, w = null; x <= z; x += 0.4) { const v = under(b.pos, x, 15.03); if (w !== null) step = Math.max(step, Math.abs(v - w)); w = v; }
  C.ok(step < 0.3 && under(b.pos, 0.2, 15.03) - under(b.pos, 60.3, 15.03) > 1.5, `${n}: both ends ramp up, no step (most ${step.toFixed(2)} mm in 0.4)`); }

C.section("4. Length, width and lip height");
{ const a = make({}), l = make({ sliderLength: 175 }), w = make({ sliderWidth: 55 });
  C.ok(offLine(l) < 0.01 && offLine(w) < 0.01, "longer and wider keep both angles"); C.ok(Math.abs(g.bodyFootprintAt(w, 20, 55)[1] - g.bodyFootprintAt(a, 20, a.sliderWidth)[1] - 14) < 0.001, "14 mm wider moves the whole edge 14 mm");
  C.ok([3, 7, 12, 15, 20].map(g.lipAutoThickness).join() === "2.5,2.5,3.5,4.5,5", "Auto thickness " + [3, 7, 12, 15, 20].map(g.lipAutoThickness)); C.ok(make({ lipHeight: 15, lipThicknessAuto: false, lipThickness: 2 }).lipThickness === 2, "a typed thickness holds");
  C.ok(make({ lipAngleMode: "heights", lipHeightFront: 7, lipHeightRear: 20 }).lipThickness === 5, "the taller end counts"); }
for (const w of [41, 34.5, 32]) for (const h of [7, 10, 15, 20]) { const b = build({ lipHeight: h, sliderWidth: w }), P = b.P, zs = []; // a line along the end tab's hole: nothing in its way
  const y = P.endTabOffsetU, v = P.flatThickness + P.endTabHoleHeight; for (let i = 0; i < b.pos.length; i += 9) { const p = b.pos.subarray(i, i + 9), d = (p[4] - p[7]) * (p[2] - p[8]) + (p[8] - p[5]) * (p[1] - p[7]); if (Math.abs(d) < 1e-9) continue;
    const s = ((p[4] - p[7]) * (v - p[8]) + (p[8] - p[5]) * (y + 0.013 - p[7])) / d, t = ((p[7] - p[1]) * (v - p[8]) + (p[2] - p[8]) * (y + 0.013 - p[7])) / d; if (s >= 0 && t >= 0 && s + t <= 1 && Math.min(p[0], p[3], p[6]) > P.sliderLength - 12) zs.push(p[0]); }
  C.ok(b.m.unpaired === 0 && !zs.length && !b.notes.length, `${w} wide, lip ${h}: the end tab's hole is open (${zs.length} faces in the way)${b.notes.join(" ")}`); }

C.section("5. The user's own cuts");
{ const cuts = [{ edge: "outboard", shape: "notch", type: "through", start: 10, end: 40, depth: 5, radius: 2, reliefDepth: 3 }, { edge: "inboard", shape: "notch", type: "through", start: 60, end: 80, depth: 3, radius: 2, reliefDepth: 3 }, { edge: "outboard", shape: "notch", type: "relief", start: 60, end: 90, depth: 6, radius: 2, reliefDepth: 1 }];
  const P = make({ fitCuts: cuts }); C.ok(cuts.length === 3 && P.fitCuts.filter(c => !c.twoAngle).length === 2 && P._twoAngle.cuts === 2, "an outboard Through cut steps aside, the others stay");
  const s = make({ edgeAngleFront: 1 }); C.ok(s.fitCuts.length === 1 && s._twoAngle.front === s._twoAngle.rear, "a front angle under the rear one gives one straight edge");
  C.ok(make({ edgeBendAt: 500 })._twoAngle.bend === 120, "the bend is held 5 mm inside"); C.ok(make({ sliderWidth: 25 })._twoAngle.frontWidth < 18, "the front width is reported"); }

{ const o = { lipEnabled: false, edgeChamfer: 0, endShapeEnabled: false, endWallOn: false, endTabOn: false, flatThickness: 6 }, b = build(Object.assign({ fitCuts: [{ edge: "outboard", shape: "notch", type: "relief", start: 20, end: 45, depth: 7, radius: 1, reliefDepth: 1.5 }] }, o)), e = edge(b.P, 32);
  const top = u => { let z = -Infinity; for (let i = 0; i < b.pos.length; i += 9) { const [ax, au, av, bx, bu, bv, cx, cu, cv] = b.pos.subarray(i, i + 9), d = (bu - cu) * (ax - cx) + (cx - bx) * (au - cu); if (Math.abs(d) < 1e-9) continue; const s = ((bu - cu) * (32.03 - cx) + (cx - bx) * (u - cu)) / d, t = ((cu - au) * (32.03 - cx) + (ax - cx) * (u - cu)) / d; if (s >= 0 && t >= 0 && s + t <= 1) z = Math.max(z, s * av + t * bv + (1 - s - t) * cv); } return z; };
  C.ok(Math.abs(top(e - 0.6) - 4.5) < 0.05 && Math.abs(top(e - 6) - 4.5) < 0.05 && Math.abs(top(e - 8) - 6) < 0.05, `an outboard Relief keeps its 7 mm from the new edge (${[0.6, 6, 8].map(q => top(e - q).toFixed(2))})`); }
{ const P = make({ strapSlotsEnabled: true, strapLayout: "pair", strapCount: 1, strapSlotLength: 22, strapSlotWidth: 3, strapSlotInset: 3.5, strapOffsetX: 0, strapSpacing: 60 }), s = g.strapSlotSpecs(P, P.sliderWidth), o = s[s.length - 1];
  C.ok(Math.abs(edge(P, o.cx - 11) - o.cu - 3.5) < 0.01, "a strap slot keeps its inset from the edge"); }
{ const P = make({ planCornerRearInboard: 9.5 }); C.ok(Math.abs(P.endTabOffsetU - 20.4) < 0.3, "both rear corners round: the tab is centred between them, " + P.endTabOffsetU); }

C.section("6. Any size");
{ let seed = 7, n = 0, open = 0, off = 0; const R = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
  while (n < 80) { const L = R(80, 260), a = R(0, 6), t = R(3.5, 7), o = { sliderLength: L, sliderWidth: R(28, 75), edgeAngleRear: a, edgeAngleFront: R(a, 14), edgeBendAt: R(15, L - 25), lipHeight: R(3, 20), flatThickness: t, endCutTipFront: t / 2, edgeChamfer: R(0, 3), endWallEnd: n % 4 ? "rear" : "front", tabMountPositions: [20, L - 22] };
    if (make(o)._twoAngle.frontWidth < 18) continue; n++; const b = build(o); if (b.m.unpaired) { open++; console.log("  open", JSON.stringify(o)); } off = Math.max(off, offLine(b.P)); }
  C.ok(open === 0, `${n} random sizes, ${open} open`); C.ok(off < 0.01, `the edge stays on its two lines (${off.toFixed(4)} mm)`); }

C.section("7. Inboard cuts keep clear of the frame screws"); // v0.52.0
/* where a line across the slider at (x, v), u from -9 up to hi, passes through the part */
const across = (pos, x, v, hi) => { const us = []; for (let i = 0; i < pos.length; i += 9) { const [ax, au, av, bx, bu, bv, cx, cu, cv] = pos.subarray(i, i + 9), d = (bv - cv) * (ax - cx) + (cx - bx) * (av - cv); if (Math.abs(d) < 1e-9) continue;
    const s = ((bv - cv) * (x - cx) + (cx - bx) * (v - cv)) / d, t = ((cv - av) * (x - cx) + (ax - cx) * (v - cv)) / d; if (s >= 0 && t >= 0 && s + t <= 1) { const u = s * au + t * bu + (1 - s - t) * cu; if (u < hi) us.push(u); } } return us; };
const lo = (P, x) => g.bodyFootprintAt(P, x, P.sliderWidth)[0], inb = (start, end, depth, shape) => ({ edge: "inboard", shape: shape || "arc", type: "through", start, end, depth, radius: 4, reliefDepth: 3 });
{ const b = build({ fitCuts: [inb(20, 115, 8, "notch")] }), P = b.P; // the quick build's screws: 33 and 103, one full-length tab
  C.ok(b.m.unpaired === 0 && lo(P, 33) === 0 && lo(P, 103) === 0 && Math.abs(lo(P, 68) - 8) < 0.01, "a cut across both screws: full depth between them, the edge whole at them");
  const v = P.flatThickness + 6; C.ok(!across(b.pos, 68.13, v, 6).length && across(b.pos, 27.6, v, 6).length > 0 && across(b.pos, 108.4, v, 6).length > 0, "the tab stands beside the screws and not over the cut");
  const free = build({ fitCuts: [inb(20, 115, 8, "notch")].map(c => Object.assign(c, { edge: "outboard" })) }); C.ok(across(free.pos, 68.13, v, 6).length > 0, "an idle cut leaves the tab in one piece"); }
{ const v = o => { const b = build(Object.assign({ mountTabTopTilt: 5, mountTabBottomTilt: 5, tabReinfMode: "off" }, o)), z = []; for (const x of [33, 103]) { let lo = 1e9, hi = -1e9; for (let i = 0; i < b.pos.length; i += 3) if (Math.abs(b.pos[i] - x) < 1.75 && Math.abs(b.pos[i + 1]) < 0.7 && b.pos[i + 2] > 4.5) { lo = Math.min(lo, b.pos[i + 2]); hi = Math.max(hi, b.pos[i + 2]); } z.push(lo + hi); } return z; };
  const a = v({ mountTabThickness: 1.2, tabCounterboreEnabled: false }), b = v({ mountTabThickness: 1.2, tabCounterboreEnabled: false, fitCuts: [inb(45, 90, 6, "notch")] }); C.ok(a.every((q, i) => Math.abs(q - b[i]) < 0.6), `a tilted tab keeps its screw heights when it is cut in two (${a.map(q => q.toFixed(1))} / ${b.map(q => q.toFixed(1))})`);
  const n = build({ tabMountPositions: [], fitCuts: [inb(45, 90, 8, "notch")] }); C.ok(across(n.pos, 20.3, 10, 6).length > 0 && !across(n.pos, 68.1, 10, 6).length, "a tab without holes stays, except over the cut");
  const t = make({ frameMountStyle: "integrated", wallPosition: "outboard", intMountPositions: [43, 82], intHeadDia: 6.2, fitCuts: [inb(20, 115, 8, "notch")] }); C.ok(lo(t, 43) === 0 && lo(t, 82) === 0, "through-body bolts are kept clear whatever the tab's own wall setting says"); }
{ const P = make({ fitCuts: [inb(50, 80, 8)] }), Q = make({ fitCuts: [inb(50, 80, 8)], twoAngleOn: false }); C.ok(Math.abs(lo(P, 65) - 8) < 0.01 && lo(P, 65) === lo(Q, 65), "a cut between the screws is the cut that was typed");
  C.ok(lo(make({ fitCuts: [inb(20, 60, 8, "notch")], twoAngleOn: false }), 33) === 8, "without the two-angle edge a cut runs on as before"); }
{ const P = make({ fitCuts: [inb(20, 115, 8, "notch")] }); P._tabSpan = [40, 85]; C.ok(lo(P, 41) === 0 && lo(P, 62) === 0 && lo(P, 30) > 7.9 && lo(P, 95) > 7.9, "Match skid: the whole tab stays on the edge"); }

C.section("8. Change the bottom only");
const shaped = o => Object.assign({ frameMountStyle: "integrated", intMountPositions: [43, 82] }, g.BOTTOMS[0].set, o);
{ C.ok(g.BOTTOMS.every(b => !Object.keys(b.set).some(k => /^(slider(Length|Width)|twoAngle|edge|lip|end|plan)/.test(k)) && b.set.taperSide === "under"), "neither bottom touches the outline, the lip or the ends, and the flat face stays up");
  const a = build({}), b = build(shaped({})), hi = p => { let z = -1e9; for (let i = 2; i < p.length; i += 3) z = Math.max(z, p[i]); return z; };
  C.ok(b.m.unpaired === 0 && offLine(b.P) < 0.01 && !b.notes.length, "two-angle edge on a shaped bottom, closed"); let e = 0; for (let x = 3; x < 124; x += 5) e = Math.max(e, Math.abs(edge(a.P, x) - edge(b.P, x))); C.ok(e < 1e-9, "same outline");
  C.ok(b.P.lipThickness === a.P.lipThickness && b.P.endTabOffsetU === a.P.endTabOffsetU, "same lip and end tab");
  let step = 0; for (let x = 4, w = null; x < 121; x += 0.5) { if ([43, 82].some(m => Math.abs(x - m) < 6)) { w = null; continue; } const v = under(b.pos, x, 26); if (w !== null) step = Math.max(step, Math.abs(v - w)); w = v; } C.ok(step < 0.35, `the rock face runs on without a step beside the screws' pockets (most ${step.toFixed(2)} mm in 0.5)`);
  const W = g.QUICK_BUILDS.find(q => /wagon/.test(q.name)), c = build(Object.assign({ twoAngleOn: false }, W.set, shaped({ fitCuts: W.fitCuts.slice(), intMountPositions: [44, 83] }))); C.ok(c.m.unpaired === 0 && !c.notes.length, "the wagon slider takes it too"); }
/* sizes whose slanted edge crossed a bolt's bore on a triangle's border: open before v0.52.0 */
for (const o of [{ sliderLength: 198.5, sliderWidth: 36.5, edgeAngleRear: 4.6, edgeAngleFront: 6.4, edgeBendAt: 90.5, edgeChamfer: 2.5, lipHeight: 16, intMountPositions: [40.5, 79] }, { sliderLength: 172.5, sliderWidth: 50.5, edgeAngleRear: 1.7, edgeAngleFront: 5.6, edgeBendAt: 109.5, edgeChamfer: 0, lipHeight: 14.5, intMountPositions: [36.5, 75] },
  { flatBody: true, flatThickness: 4, intMountPositions: [33, 90] }]) { const b = build(shaped(o)); C.ok(b.m.unpaired === 0, `${b.P.sliderLength} x ${b.P.sliderWidth}: closed (${b.m.unpaired} open)`); }

C.section("9. Any size, with inboard cuts");
{ let seed = 91, n = 0, open = 0; const R = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
  for (; n < 36; n++) { const L = R(100, 220), m = R(20, L * 0.4), s = R(5, L - 45), o = { sliderLength: L, sliderWidth: R(36, 60), edgeAngleRear: R(0, 5), edgeAngleFront: R(3, 9), edgeBendAt: R(25, L * 0.7), edgeChamfer: R(0, 3), lipHeight: R(4, 20),
      fitCuts: [inb(s, s + R(12, 60), R(2, 10), ["arc", "notch", "rampIn", "rampOut"][n % 4])] };
    const b = build(n % 2 ? shaped(Object.assign(o, { intMountPositions: [m, m + 38.5] })) : Object.assign(o, { tabMountPositions: [m, m + 38.5], cornerRadiusTab: 3, roundCornersEnabled: n % 3 === 0 }));
    if (b.m.unpaired) { open++; console.log("  open", b.m.unpaired, JSON.stringify(o)); } }
  C.ok(open === 0, `${n} random sizes, ${open} open`); }
C.finish();
