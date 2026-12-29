#!/usr/bin/env node
/* v0.66.0 (Gearing_Weight_Tip_Spec.md): the Gearing and Weight & tip tabs' math against the spec's tables, against kit gearing
   charts (Manuals_Findings_and_Improvements_Spec.md section 7), and against independent checks. */
"use strict";
const C = require("../check.js")(), ok = C.ok, G = require("../../src/gearing/gearing-core.js"), W = require("../../src/weight/weight-core.js");
const near = (a, b, t, m) => ok(typeof a === "number" && Math.abs(a - b) <= t, `${m}: ${a} (expected ${b} ± ${t})`);
const setup = { kv: 1800, volts: 11.1, pinion: 14, spur: 56, trans: 2.6, axle: 2.92, portal: 1, tire: 120, newTire: 132, module: 0.8 };

C.section("1. Gearing: the spec's example");
{ const r = G.calc(setup), o = z => r.options.find(x => x.pinion === z);
  near(r.now.fd, 30.37, 0.005, "final drive"); near(r.now.motorRpm, 19980, 1e-6, "motor rpm"); near(r.now.wheelRpm, 658, 0.5, "wheel rpm");
  near(r.now.kmh, 14.88, 0.005, "km/h"); near(r.now.mph, 9.25, 0.005, "mph"); near(r.now.rollout, 12.41, 0.005, "rollout");
  near(r.speed, 0.10, 0.0005, "new tire speed"); near(r.force, -0.091, 0.0005, "new tire push"); near(r.ideal, 12.7, 0.05, "ideal pinion");
  near(o(13).kmh, 15.20, 0.005, "13T km/h"); near(o(13).speed, 0.021, 0.0005, "13T change"); near(o(12).kmh, 14.03, 0.005, "12T km/h"); near(o(12).speed, -0.057, 0.0005, "12T change");
  ok(o(12).beside && o(13).beside && !o(11).beside && !o(14).beside && r.best === 13, "12T and 13T sit either side; 13T is closest");
  near(o(13).centre, -0.4, 1e-9, "13T centre distance at module 0.8"); near(o(14).force, r.force, 1e-12, "keeping the pinion is the plain tire swap");
  r.options.forEach(x => near((1 + x.speed) * (1 + x.force), 1, 1e-12, `${x.pinion}T speed × push`));
  const p = G.calc(Object.assign({}, setup, { portal: 1.4 })); near(p.now.fd, 42.52, 0.005, "portal final drive"); near(p.now.kmh, 10.63, 0.005, "portal km/h"); }
{ const same = G.calc(Object.assign({}, setup, { newTire: 120 })); ok(same.ideal === 14 && same.best === 14 && same.options.filter(x => x.beside).length === 1, "the same tire keeps the same pinion");
  const tiny = G.calc(Object.assign({}, setup, { pinion: 1, newTire: 500 })); ok(tiny.options.every(x => x.pinion >= 1 && isFinite(x.kmh)) && tiny.options.length, "a tiny pinion never gives 0 teeth");
  near(G.run(Object.assign({}, setup, { pinion: 13 }), 120).fd / G.run(setup, 120).fd, 14 / 13, 1e-12, "14T to 13T raises the final drive by 14/13"); }

C.section("2. Gearing: kit charts");
for (const [kit, spur, pinion, inner, want, tol] of [["G rear", 56, 14, 16.5, 66.0, 0.05], ["H rear", 52, 15, 11.8, 40.9, 0.05], ["H front", 52, 15, 11.1, 38.3, 0.3], ["J rear", 56, 13, 11.8, 50.8, 0.05], ["J front", 56, 13, 11.1, 47.6, 0.3], ["K rear", 52, 15, 19.66, 68.2, 0.05], ["K front", 52, 15, 13.42, 46.5, 0.05]])
  near(G.finalDrive({ spur, pinion, trans: inner, axle: 1, portal: 1 }), want, tol, "kit " + kit);
near(W.overdrive(13.42, 19.66), 0.465, 0.0005, "kit K overdrive (its manual adds and prints 37%)"); near(W.overdrive(24, 33), 0.375, 1e-9, "kit L overdrive (its manual prints 32%)");

C.section("3. Ratios as typed, and bad gearing inputs");
{ near(G.ratio("43/13"), 43 / 13, 1e-12, "43/13"); near(G.ratio(" 38 : 13 "), 38 / 13, 1e-12, "38 : 13"); near(G.ratio("2,6"), 2.6, 1e-12, "2,6"); near(G.ratio(2.92), 2.92, 0, "a number");
  for (const t of ["", null, undefined, "0", "-2", "a", "1/0", "0/5", "1/2/3", "1e3", "Infinity", NaN, 0, "<b>"]) ok(G.ratio(t) === null, `"${t}" isn't a ratio`);
  ok(G.problems(setup).length === 0, "the example is fine");
  for (const k of Object.keys(setup)) for (const v of [0, -1, null, NaN, undefined, "x"]) ok(G.problems(Object.assign({}, setup, { [k]: v })).map(p => p[0]).join() === k, `${k} = ${v} is named`);
  ok(G.problems(Object.assign({}, setup, { pinion: 13.5 }))[0][0] === "pinion" && G.problems(Object.assign({}, setup, { spur: 55.2 }))[0][0] === "spur", "teeth are whole");
  ok(G.calc(Object.assign({}, setup, { kv: null })) === null, "no KV: no result"); const h = G.calc(Object.assign({}, setup, { newTire: 0 })); ok(h && h.now && !h.options, "no new tire: today's gearing still shows");
  const m = G.calc(Object.assign({}, setup, { module: null })); ok(m.best === 13 && m.options.every(x => x.centre === null), "no module: the pinions still show, without gear centres");
  const all = o => JSON.stringify(o, (k, v) => typeof v === "number" && !isFinite(v) ? "BAD" : v), wild = { kv: 1e6, volts: 1e6, pinion: 2000, spur: 1, trans: 0.001, axle: 0.001, portal: 0.001, tire: 1e6, newTire: 0.001, module: 1e6 };
  ok(G.calc(wild) && !/BAD/.test(all(G.calc(wild))), "the widest inputs stay finite"); }

C.section("4. Weight & tip: the spec's example");
const truck = { fl: 1050, fr: 1030, rl: 820, rr: 810, target: 0.58, wb: 318, track: 210, cgBy: "tilt", tilt: 56, tire: 120, newTire: 132, climb: 65 };
{ const r = W.calc(truck), b = r.bias, s = x => r.slopes.find(y => y.slope === x);
  ok(b.total === 3710, "total 3710"); near(b.frontShare, 0.561, 0.0005, "front"); near(b.leftShare, 0.504, 0.0005, "left"); near(b.cross, 0.501, 0.0005, "cross");
  ok(b.add.end === "front", "add at the front"); near(b.add.g, 171, 0.5, "add"); near(b.add.left, 86, 0.5, "left part"); near(b.add.right, 85, 0.5, "right part");
  near(r.now.h, 70.8, 0.05, "CG height"); near(r.now.side, 56, 1e-9, "the side tip is the tilt angle"); near(r.now.back, 68.3, 0.05, "back"); near(r.now.fwd, 63.1, 0.05, "forward");
  near(s(45).g, 1.07, 0.005, "loop-out at 45"); near(s(55).g, 0.62, 0.005, "loop-out at 55");
  near(r.swap.side, 53.8, 0.05, "new tire side"); near(r.swap.back, 66.7, 0.05, "new tire back"); near(r.swap.fwd, 61.2, 0.05, "new tire forward"); near(r.tallest, 144.6, 0.05, "tallest tire");
  // independent: adding the weight gives the target; the tallest tire tips at the target; loop-out from the moment balance
  near((b.front + b.add.g) / (b.total + b.add.g), 0.58, 1e-12, "the added weight gives 58 %");
  near(W.calc(Object.assign({}, truck, { newTire: r.tallest })).swap.back, 65, 1e-9, "the tallest tire tips back at 65");
  for (const y of r.slopes) { const q = y.slope * Math.PI / 180; near(y.g, (r.a * Math.cos(q) - r.now.h * Math.sin(q)) / r.now.h, 1e-9, `loop-out at ${y.slope} by moments`); }
  const over = W.bias(truck, 0.5); ok(over.add.end === "rear", "over the target: add at the rear"); near(over.front / (over.total + over.add.g), 0.5, 1e-12, "…and it gives 50 %"); near(over.add.left / over.add.right, 820 / 810, 1e-12, "…split like that axle");
  const on = W.bias({ fl: 60, fr: 60, rl: 40, rr: 40 }, 0.6); ok(on.add.end === null && on.add.g === 0, "on target: nothing to add");
  near(W.cgFromTilt(255, 56), 86, 0.05, "the outside width would read 86");
  const typed = W.calc(Object.assign({}, truck, { cgBy: "typed", cgH: 80, tilt: null })); ok(typed.now.h === 80 && W.problems(Object.assign({}, truck, { cgBy: "typed", cgH: 80, tilt: null })).length === 0, "a typed height needs no tilt test");
  ok(W.calc(Object.assign({}, truck, { cgBy: "typed", cgH: 5, newTire: 100 })).swap === null, "a tire that would put the CG in the ground gives no angles");
  ok(W.loopOut(50, 60) < 0, "past the tip angle the number goes below 0"); }

C.section("5. Overdrive, and bad inputs");
{ const st = 38 / 13, f = 36 / 14, r = 43 / 13; near(st / f - 1, 0.137, 0.0005, "front set alone"); near(r / st - 1, 0.132, 0.0005, "rear set alone"); near(W.overdrive(f, r), 0.286, 0.0005, "together");
  near(W.compound(st / f - 1, r / st - 1), W.overdrive(f, r), 1e-12, "compounding the two gives the same");
  ok(W.problems(truck).length === 0, "the example is fine");
  for (const k of ["fl", "fr", "rl", "rr", "target", "wb", "track", "tilt", "tire", "newTire", "climb"]) for (const v of [0, -5, null, NaN, undefined, "x"]) ok(W.problems(Object.assign({}, truck, { [k]: v })).map(p => p[0]).join() === k, `${k} = ${v} is named`);
  for (const [k, v] of [["target", 1], ["tilt", 19.9], ["tilt", 80.1], ["climb", 90]]) ok(W.problems(Object.assign({}, truck, { [k]: v })).length === 1, `${k} = ${v} is out of range`);
  ok(W.calc(Object.assign({}, truck, { fl: 0 })) === null, "no weight: no result"); const h = W.calc(Object.assign({}, truck, { tilt: null })); ok(h && h.bias && !h.now, "no tilt test: the balance still shows");
  for (const k of ["newTire", "climb", "tire"]) { const p = W.calc(Object.assign({}, truck, { [k]: null })); ok(Math.abs(p.now.h - 70.8) < 0.05 && p.now.back > 68 && (k === "climb" ? p.swap && !p.tallestKnown : !p.swap) && p.slopes.every(x => isFinite(x.g)), `no ${k}: the CG and the angles still show`); }
  near(W.odCalc({ odBy: "ratio", fdF: f, fdR: r }), 0.286, 0.0005, "the card, by ratio"); near(W.odCalc({ odBy: "pct", odF: 13.7, odR: 13.2 }), 0.287, 0.0005, "the card, by percent"); near(W.odCalc({ odBy: "pct", odF: 0, odR: 0 }), 0, 1e-12, "0 % and 0 %");
  ok(W.odCalc({ odBy: "ratio", fdF: null, fdR: r }) === null && W.odCalc({ odBy: "pct", odF: -100, odR: null }) === null && W.odProblems({ odBy: "pct", odF: NaN, odR: 5 })[0][0] === "odF", "a bad entry is named"); }
C.finish();
