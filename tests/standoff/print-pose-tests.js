#!/usr/bin/env node
/* tests/standoff/print-pose-tests.js — v0.36.0 (Standoff_Prints_On_Its_Side_Spec.md §7): long standoffs are exported on their side.
   The Standoff tab's print-position code (standoff-ui.js) on its real geometry (standoff-core.js), without a page:
   when Auto lays a part down, which face goes down, the flat on round ones, watertight and flat at 0, copies, and standing
   parts exactly as buildMesh() makes them. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm"), ROOT = path.join(__dirname, "..", "..");
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log("  FAIL " + m); } };
const R = p => fs.readFileSync(path.join(ROOT, p), "utf8"), ui = R("src/standoff/standoff-ui.js");
const a = ui.indexOf("const SIDE_LEN="), b = ui.indexOf("/* ---- plan view", a); if (a < 0 || b < 0) throw new Error("print-position code not found in standoff-ui.js");
const C = vm.runInNewContext(`(()=>{${R("src/standoff/standoff-core.js")}\n${ui.slice(a, b)}\nreturn { buildMesh, buildPrint, printPose, computeWallStock, outerMinRadius };})()`, { Math, Float32Array, console });
const D = { interiorMode: "standoff", hasBore: true, boreD: 3.35, boreShape: "round", boreFlatDepth: 0.5, through: true, blindDepth: 10, cbMode: "off", cbR: 3, cbDepth: 2, cbShape: "round", boreChamferMode: "off", boreChamferSize: 0.4,
  shape: "round", outerSize: 8, rectW: 12, rectD: 8, filletOn: false, filletR: 1.2, fluteCount: 8, fluteDepth: 0.6, flatCount: 1, flatDepth: 1.5, knurlCount: 40, knurlDepth: 0.25, odProfileMode: "constant", odStepD1: 10, odStepL1: 8, odStepD2: 6, odTaperD0: 10, odTaperD1: 6,
  outerChamferMode: "off", outerChamferSize: 0.6, length: 20, printPose: "auto", exportMode: "single", qty: 4, gutter: 3, gridColsMode: "auto", gridCols: 4 };
const mk = o => { const P = Object.assign({}, D, o); P.mainR = P.hasBore ? P.boreD / 2 : 0; return P; };
const box = p => { const m = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i++) { const k = i % 3; m[k] = Math.min(m[k], p[i]); m[k + 3] = Math.max(m[k + 3], p[i]); } return m; };
const open = p => { const E = new Map(), k = i => [0, 1, 2].map(j => Math.round(p[i + j] * 1e3)).join(","); for (let i = 0; i < p.length; i += 9) { const v = [k(i), k(i + 3), k(i + 6)]; if (new Set(v).size < 3) continue; for (let j = 0; j < 3; j++) { const [q, r] = [v[j], v[(j + 1) % 3]]; const f = q + "|" + r, g = r + "|" + q; if (E.get(g)) E.set(g, E.get(g) - 1); else E.set(f, (E.get(f) || 0) + 1); } } return [...E.values()].reduce((s, n) => s + n, 0); };
const bed = p => { let s = 0; for (let i = 0; i < p.length; i += 9) if (p[i + 2] === 0 && p[i + 5] === 0 && p[i + 8] === 0) s += Math.abs((p[i + 3] - p[i]) * (p[i + 7] - p[i + 1]) - (p[i + 6] - p[i]) * (p[i + 4] - p[i + 1])) / 2; return s; };
const vol = p => { let s = 0; for (let i = 0; i < p.length; i += 9) s += (p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6])) / 6; return s; };
const same = (x, y) => x.length === y.length && x.every((v, i) => v === y[i]);

console.log("1. When Auto lays a part down");
for (const [n, o, side] of [["fresh page 8 x 20", {}, false], ["8 x 40", { length: 40 }, false], ["8 x 41", { length: 41 }, true], ["hex 8 x 79", { shape: "hex", length: 79, boreD: 2.7 }, true], ["round 8 x 77.5", { length: 77.5, boreD: 2.65 }, true],
  ["40 x 60 spacer", { outerSize: 40, length: 60 }, false], ["fluted 8 x 79", { shape: "fluted", length: 79 }, false], ["knurled 8 x 79", { shape: "knurled", length: 79 }, false], ["stepped, 79", { odProfileMode: "stepped", length: 79 }, false], ["tapered, 79", { odProfileMode: "tapered", length: 79 }, false],
  ["set to Standing, 79", { shape: "hex", length: 79, printPose: "stand" }, false], ["set to On its side, 20", { shape: "hex", printPose: "side" }, true], ["6 with a 3.35 bore, 79", { outerSize: 6, length: 79 }, false], ["8 with a 6 counterbore, 79", { cbMode: "both", length: 79 }, false]]) {
  const P = mk(o), r = C.buildPrint(P), h = box(r.pos)[5];
  ok(r.side === side, `${n}: ${side ? "on its side" : "standing"} (${r.side}, ${r.why})`);
  if (!side) ok(same(r.pos, C.buildMesh(P).pos), `${n}: the same mesh as buildMesh()`); else ok(h < 12, `${n}: ${h.toFixed(1)} mm tall`);
}
ok(C.printPose(mk({ shape: "fluted", length: 79 })).why === "shape" && C.printPose(mk({ outerSize: 6, length: 79 })).why === "thin" && C.printPose(mk({ shape: "hex", length: 79, printPose: "stand" })).why === "asked", "the reason a long part stands is known");

console.log("2. The face it lies on, and the flat on round ones");
const near = (x, y, e) => Math.abs(x - y) <= e;
{ const r = C.buildPrint(mk({ shape: "hex", length: 79, boreD: 2.7 })), b = box(r.pos); ok(near(bed(r.pos), 365, 4) && near(b[5], 8, 0.01) && near(b[3] - b[0], 79, 1e-4), `hex 8 x 79: ${bed(r.pos).toFixed(0)} mm² down, ${b[5].toFixed(2)} tall`); }
for (const [n, o, flat, wall, area] of [["8, 2.65 bore", { length: 77.5, boreD: 2.65 }, 5.5, 1.6, 398], ["8, 3.35 bore", { length: 77.5 }, 4.6, 1.6, 339], ["10, 3.35 bore", { length: 77.5, outerSize: 10 }, 7.1, 1.9, 481]]) {
  const r = C.buildPrint(mk(o)), w = C.computeWallStock(r.Q); ok(near(r.flat, flat, 0.1) && w >= 1.599 && near(w, wall, 0.06) && near(bed(r.pos), area, 16), `round ${n}: ${r.flat.toFixed(2)} flat, ${w.toFixed(2)} wall, ${bed(r.pos).toFixed(0)} mm² down`); }
{ const b = box(C.buildPrint(mk({ shape: "rect", rectW: 8, rectD: 14, length: 90 })).pos), c = box(C.buildPrint(mk({ shape: "rect", rectW: 14, rectD: 8, length: 90 })).pos); ok(near(b[5], 8, 0.01) && near(c[5], 8, 0.01), `rectangle: on its wider face either way round (${b[5].toFixed(2)}, ${c[5].toFixed(2)} tall)`); }
{ const P = mk({ shape: "hex", length: 79, cbMode: "bottom", cbR: 2.4, cbDepth: 5 }), p = C.buildPrint(P).pos; let left = 0, right = 0; for (let i = 0; i < p.length; i += 3) { if (near(p[i], 5, 1e-3)) left++; if (near(p[i], 74, 1e-3)) right++; } ok(left > 0 && !right, "the bottom end is at the left"); }

console.log("3. Random parts: flat at 0, closed, the same volume, never a thin wall from the flat");
{ let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, pick = l => l[Math.floor(rnd() * l.length)]; let n = 0, down = 0, bad = 0;
  while (n < 160) {
    const P = mk({ shape: pick(["round", "round", "hex", "square", "rect", "dflat"]), outerSize: 6 + rnd() * 10, rectW: 6 + rnd() * 12, rectD: 6 + rnd() * 12, boreD: 2 + rnd() * 3, hasBore: rnd() < 0.85, length: 15 + rnd() * 120, flatCount: pick([1, 2]), filletOn: rnd() < 0.4, cbMode: pick(["off", "off", "bottom", "both"]), cbR: 2.8, outerChamferMode: pick(["off", "off", "both"]), exportMode: pick(["single", "array"]), qty: 2 + Math.floor(rnd() * 6), gridColsMode: pick(["auto", "custom"]), gridCols: 1 + Math.floor(rnd() * 4) });
    if (C.computeWallStock(P) < 0.4) continue; n++;
    const r = C.buildPrint(P); if (!r.side) { if (!same(r.pos, C.buildMesh(P).pos)) { bad++; console.log("  standing differs"); } continue; } down++;
    const b = box(r.pos), one = C.buildMesh({ ...r.Q, exportMode: "single" }).pos, k = r.partCount, len = one.length, bx = []; for (let i = 0; i < k; i++) bx.push(box(r.pos.slice(i * len, (i + 1) * len)));
    const apart = bx.every((p, i) => bx.every((q, j) => j <= i || p[0] >= q[3] + P.gutter - 0.01 || q[0] >= p[3] + P.gutter - 0.01 || p[1] >= q[4] + P.gutter - 0.01 || q[1] >= p[4] + P.gutter - 0.01));
    const good = b[2] === 0 && open(r.pos) === 0 && bed(r.pos) > 0.3 * P.length * k && near(vol(r.pos), vol(one) * k, 0.002 * vol(one) * k) && vol(r.pos) > 0 && apart && (r.Q === P || C.computeWallStock(r.Q) >= 1.599 || !P.hasBore);
    if (!good) { bad++; console.log(`  FAIL ${P.shape} ${P.outerSize.toFixed(1)} x ${P.length.toFixed(1)}: z0 ${b[2]}, open ${open(r.pos)}, bed ${bed(r.pos).toFixed(0)}, apart ${apart}`); }
  }
  ok(!bad && down > 40, `${n} random parts, ${down} on their side: ${bad} bad`); }
{ const b = box(C.buildPrint(mk({ shape: "hex", length: 79, exportMode: "array", qty: 4 })).pos); ok(near(b[3] - b[0], 79, 0.01) && near(b[4] - b[1], 46, 0.6), `four 79 mm hexes: ${(b[3] - b[0]).toFixed(0)} x ${(b[4] - b[1]).toFixed(0)} mm`); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
