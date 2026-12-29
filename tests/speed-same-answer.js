#!/usr/bin/env node
/*
 * v0.62.0 (App_Size_and_Smoothness_Spec.md S2, S3, S5): the faster checks give the answers of the plain ones they replaced.
 * Each plain version is written out here; both run on random meshes: whole, with holes, doubled faces, slivers and shared corners.
 *   node tests/speed-same-answer.js
 */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const src = f => fs.readFileSync(path.join(__dirname, "..", "src", f), "utf8");
let passes = 0, fails = 0; const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const cut = (text, name) => { const i = text.indexOf("function " + name + "("); let d = 0, j = text.indexOf("{", i); for (;; j++) { if (text[j] === "{") d++; else if (text[j] === "}" && !--d) break; } return text.slice(i, j + 1); };

// S3: the slider's watertight check
const fast = vm.runInNewContext("(" + cut(src("slider/slider-core.js"), "manifoldReport") + ")");
function plain(pos) {
  const q = 1e-4, key = i => Math.round(pos[i] / q) + "," + Math.round(pos[i + 1] / q) + "," + Math.round(pos[i + 2] / q), edges = new Map(); let tris = 0, degenerate = 0;
  for (let i = 0; i < pos.length; i += 9) { const k = [key(i), key(i + 3), key(i + 6)]; if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) { degenerate++; continue; } tris++;
    for (let e = 0; e < 3; e++) { const d = k[e] + "|" + k[(e + 1) % 3]; edges.set(d, (edges.get(d) || 0) + 1); } }
  let unpaired = 0, dup = 0; for (const [d, c] of edges) { if (c > 1) dup++; const [a, b] = d.split("|"); if ((edges.get(b + "|" + a) || 0) !== c) unpaired++; }
  return { tris, degenerate, unpaired, dup, ok: unpaired === 0 && dup === 0 };
}
function mesh(n, r) { // a closed bumpy ball around the origin, then damage by r
  const P = [], at = (i, j) => { const a = i / n * Math.PI, b = (j % n) / n * 2 * Math.PI, R = 20 + 3 * Math.sin(5 * a) * Math.cos(3 * b); return i === 0 ? [0, 0, R] : i === n ? [0, 0, -R] : [R * Math.sin(a) * Math.cos(b), R * Math.sin(a) * Math.sin(b), R * Math.cos(a)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1); P.push([a, b, c]); P.push([a, c, d]); }
  let T = P.filter(() => rnd() >= r.hole); if (r.dup) T = T.concat(T.filter(() => rnd() < r.dup));
  return Float32Array.from(T.flat(2).map(v => v + (r.jit ? (rnd() - 0.5) * r.jit : 0)));
}
const CASES = [{ hole: 0 }, { hole: 0.02 }, { hole: 0, dup: 0.02 }, { hole: 0.01, dup: 0.01, jit: 1e-4 }, { hole: 0, jit: 3e-5 }];
for (const n of [6, 17, 40]) CASES.forEach((r, i) => { const m = mesh(n, r), a = JSON.stringify(fast(m)), b = JSON.stringify(plain(m)); ok(a === b, `watertight check, ${n} rows, case ${i}: ${a} for ${b}`); });
ok(JSON.stringify(fast(mesh(12, { hole: 0.1 }))) !== JSON.stringify(plain(mesh(12, { hole: 0 }))), "the watertight cases tell a holed mesh from a whole one");

// S2: the rear bumper's departure angle
const rear = src("bumper/bumper-rear.js"), ctx = vm.createContext({}); vm.runInContext(cut(rear, "departureAngle") + "\n" + cut(rear, "brDeparture") + "\nthis.one = departureAngle; this.all = brDeparture;", ctx);
for (let k = 0; k < 40; k++) {
  const reach = 20 + rnd() * 80, zSlot = 0, groundZ = 30 + rnd() * 60 - (k % 8 === 0 ? 60 : 0), tire = 90 + rnd() * 50, R = tire / 2, zg = zSlot - groundZ;
  const meshes = [0, 1, 2].map(p => ({ part: "p" + p, pos: Float32Array.from({ length: 900 }, (_, i) => i % 3 === 0 ? rnd() * 120 - 40 : i % 3 === 1 ? rnd() * 80 : rnd() * 50 - 12) }));
  let best = { deg: Infinity, part: null, x: 0, z: 0 };
  meshes.forEach(m => { for (let i = 0; i < m.pos.length; i += 3) { const a = reach + m.pos[i], h = m.pos[i + 2] - zg; if (a <= 0) continue; const d = ctx.one(a, h, R); if (d < best.deg - 1e-9) best = { deg: d, part: m.part, x: m.pos[i], z: m.pos[i + 2] }; } });
  const got = ctx.all(meshes, reach, zSlot, groundZ, tire);
  ok(got.deg === (best.part ? best.deg : 90) && got.part === best.part && got.x === best.x && got.z === best.z, `departure angle, case ${k}: ${got.deg} ${got.part} for ${best.deg} ${best.part}`);
}

// S5: the support check, against itself with its corners grouped by text
const now = src("shell/supports.js"), i0 = now.indexOf("    { let cap = 1;"), i1 = now.indexOf("    const isDown", i0);
ok(i0 > 0 && i1 > i0, "the support check's corner grouping is where this test looks for it");
const old = now.slice(0, i0) + '    { const ids = new Map(); for (let i = 0; i < n * 3; i++) { const o = i * 3, k = Math.round(tri[o] * 200) + "," + Math.round(tri[o + 1] * 200) + "," + Math.round(tri[o + 2] * 200); let v = ids.get(k); if (v === undefined) ids.set(k, v = ids.size); V[i] = v; } }\n' + now.slice(i1);
const load = t => { const m = { exports: {} }; new Function("module", t)(m); return m.exports; }, A = load(now), B = load(old);
function box(x0, y0, z0, x1, y1, z1) { const v = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]; return [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]].flatMap(f => f.flatMap(i => v[i])); }
let found = 0;
for (let k = 0; k < 30; k++) { const T = box(0, 0, 0, 20, 20, 5); for (let q = 0; q < 1 + k % 4; q++) { const x = rnd() * 40, y = rnd() * 40, z = rnd() * 20; T.push(...box(x, y, z, x + 5 + rnd() * 30, y + 5 + rnd() * 30, z + 4)); }
  const a = A.find(Float64Array.from(T)), b = B.find(Float64Array.from(T)); found += a.length; ok(JSON.stringify(a) === JSON.stringify(b), `support check, case ${k}`); }
ok(found > 10, `the support cases find overhangs (${found})`);
console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
