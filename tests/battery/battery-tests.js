#!/usr/bin/env node
/* tests/battery/battery-tests.js — v0.9.0, the Battery tray tab's geometry (src/battery/battery-core.js).
   The core is the standalone RC Battery Tray generator's, verbatim: every case is built through this file and through the
   frozen standalone (oracles/battery_tray_designer_frozen-2026-11-29.html) and must give the same bytes. Then: every piece
   is a closed shell (each edge used once each way), the volume is positive, the checks' inputs behave, a lid is built only
   with walls, and the presets and quick builds build.   --quick: fewer random cases. */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..", "..");
const quick = process.argv.includes("--quick");
let pass = 0, fail = 0; const t0 = Date.now();
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("  FAIL " + m); } };
const section = t => console.log(t);
const NAMES = ["buildTrayMesh", "footprint", "mountHolePositions", "bottomSlotRects", "BATTERY_PRESETS", "QUICK_BUILDS", "MATERIALS", "meshVolume", "ov"];
function load(code) { const ctx = { Math, Float32Array, Set, Object, Array, Number, JSON, isFinite, console }; vm.createContext(ctx);
  vm.runInContext(code + "\n;this.B={" + NAMES.join(",") + "};", ctx); return ctx.B; }
const html = fs.readFileSync(path.join(ROOT, "oracles", "battery_tray_designer_frozen-2026-11-29.html"), "utf8");
const a = html.indexOf("const TAU=Math.PI*2;"), b = html.indexOf("/* ============================================================\n   STL EXPORT (binary)");
const O = load(html.slice(a, b)), C = load(fs.readFileSync(path.join(ROOT, "src", "battery", "battery-core.js"), "utf8"));
const DEF = { battLength: 139, battWidth: 47, battHeight: 25, clearance: 1.5, saddleOn: false, dividerGap: 4, railSpacing: 56, holeCount: 4, holeDia: 3.2, holeInset: 6, holeAxis: "x", riser: 3,
  holeOffX: 0, holeOffY: 0, strapStyle: "velcro", strapSlotWidth: 22, strapSlotCount: 2, strapSlotPosition: "sides", bottomStrapOn: false, bottomStrapX: false, bottomStrapY: false,
  bottomSlotWidth: 20, bottomSlotLength: 7, bottomSlotInset: 8, wallHeight: 18, wallThickness: 2.4, floorThickness: 2.4, chamferOn: true, chamferSize: 2.5, material: "petg", nozzle: 0.4, filamentPrice: 24 };
const bytes = x => Buffer.from(x.buffer, x.byteOffset, x.byteLength);
const same = (x, y) => (!x && !y) || (x && y && x.length === y.length && bytes(x).equals(bytes(y)));
function closed(pos) { // every directed edge has its reverse (closed shells, overlapping is fine)
  const k = (i) => `${pos[i].toFixed(5)},${pos[i + 1].toFixed(5)},${pos[i + 2].toFixed(5)}`, m = new Map();
  for (let t = 0; t < pos.length; t += 9) { const v = [k(t), k(t + 3), k(t + 6)];
    for (let e = 0; e < 3; e++) { const f = v[e] + ">" + v[(e + 1) % 3]; m.set(f, (m.get(f) || 0) + 1); } }
  let bad = 0; for (const [f, n] of m) { const [p, q] = f.split(">"); if ((m.get(q + ">" + p) || 0) !== n) bad++; } return bad; }
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const R = rng(20261129), U = (lo, hi) => +(lo + (hi - lo) * R()).toFixed(2), pick = a => a[Math.floor(R() * a.length)];
const cmp = (P, label) => { const x = O.buildTrayMesh(P), y = C.buildTrayMesh(P);
  const eq = same(x.pos, y.pos) && same(x.lidPos, y.lidPos) && JSON.stringify(x.holePts) === JSON.stringify(y.holePts) && x.clampedByFit === y.clampedByFit && x.holeEdgeClearMin === y.holeEdgeClearMin && x.bottomSlotClearMin === y.bottomSlotClearMin;
  if (!eq) ok(false, `${label}: differs from the standalone`); return { eq, y }; };

section("1. The port is the standalone, byte for byte");
{ const r = cmp(DEF, "defaults"); ok(r.eq, "defaults: same bytes as the standalone");
  ok(r.y.pos.length > 0 && C.meshVolume(r.y.pos) > 1000, `defaults: a tray (${r.y.pos.length / 9} triangles, ${(C.meshVolume(r.y.pos) / 1000).toFixed(1)} cm³)`);
  ok(closed(r.y.pos) === 0, "defaults: every piece is a closed shell");
  let n = 0; C.QUICK_BUILDS.forEach(q => { const P = Object.assign({}, DEF, q.set), x = cmp(P, q.name); if (x.eq && closed(x.y.pos) === 0 && (!x.y.lidPos || closed(x.y.lidPos) === 0)) n++; });
  ok(n === C.QUICK_BUILDS.length, `${n}/${C.QUICK_BUILDS.length} quick builds: same bytes, closed`);
  let m = 0, k = 0; C.BATTERY_PRESETS.forEach(p => { if (!p.set) return; k++; if (cmp(Object.assign({}, DEF, p.set), p.label).eq) m++; });
  ok(m === k, `${m}/${k} battery presets: same bytes`); }

section(`2. Random trays (${quick ? 80 : 500}) against the standalone; closed shells`);
{ let n = 0, eq = 0, cl = 0;
  for (let i = 0; i < (quick ? 80 : 500); i++) {
    const P = Object.assign({}, DEF, { battLength: U(40, 200), battWidth: U(20, 90), battHeight: U(8, 60), clearance: U(0.5, 3), saddleOn: R() < 0.3, dividerGap: U(2, 10),
      railSpacing: U(10, 90), holeCount: pick([2, 3, 4, 5, 6]), holeDia: U(2, 5), holeInset: U(0.5, 20), holeAxis: pick(["x", "y"]), riser: U(0, 15), holeOffX: pick([0, 0, U(-20, 20)]), holeOffY: pick([0, 0, U(-10, 10)]),
      strapStyle: pick(["velcro", "ziptie", "lid", "open"]), strapSlotWidth: U(10, 30), strapSlotCount: pick([1, 2, 3, 4]), strapSlotPosition: pick(["sides", "front-rear"]),
      bottomStrapOn: R() < 0.5, bottomStrapX: R() < 0.5, bottomStrapY: R() < 0.5, bottomSlotWidth: U(8, 30), bottomSlotLength: U(4, 20), bottomSlotInset: U(3, 25),
      wallHeight: pick([0, U(4, 45)]), wallThickness: U(1.5, 6), floorThickness: U(1.5, 6), chamferOn: R() < 0.7, chamferSize: U(1, 8), nozzle: pick([0.4, 0.6, 0.8]) });
    if (P.saddleOn && P.dividerGap >= P.battWidth - 4) continue; n++;
    const r = cmp(P, `random ${i}`); if (r.eq) eq++; if (closed(r.y.pos) === 0 && (!r.y.lidPos || !r.y.lidPos.length || closed(r.y.lidPos) === 0)) cl++; }
  ok(eq === n, `${eq}/${n} random trays: same bytes as the standalone`);
  ok(cl === n, `${cl}/${n} random trays: closed shells (tray and lid)`); }

section("3. Behaviour the tab relies on");
{ const flat = C.buildTrayMesh(Object.assign({}, DEF, { wallHeight: 0, strapStyle: "lid" }));
  ok(!flat.wallsOn && !(flat.lidPos && flat.lidPos.length), "Wall height 0: no walls and no lid");
  const lid = C.buildTrayMesh(Object.assign({}, DEF, { strapStyle: "lid", wallHeight: 30 }));
  ok(lid.lidPos && lid.lidPos.length > 0, "Lid & latch with walls: a lid");
  let zmin = Infinity; for (let i = 2; i < lid.lidPos.length; i += 3) zmin = Math.min(zmin, lid.lidPos[i]);
  ok(zmin < lid.wallZtop && zmin > lid.zFloorTop, "the lid's skirt reaches down inside the walls");
  const two = C.buildTrayMesh(Object.assign({}, DEF, { holeCount: 2 })), six = C.buildTrayMesh(Object.assign({}, DEF, { holeCount: 6 }));
  ok(two.holePts.length === 2 && six.holePts.length === 6, "2 and 6 mount holes");
  const wide = C.buildTrayMesh(Object.assign({}, DEF, { railSpacing: 120 })); ok(wide.clampedByFit, "a rail spacing wider than the tray is pulled in and flagged");
  const off = C.buildTrayMesh(Object.assign({}, DEF, { holeOffX: 200 })); ok(off.clampedByOffset, "an offset off the tray is clamped and flagged");
  const bs = C.buildTrayMesh(Object.assign({}, DEF, { bottomStrapOn: true, bottomStrapX: true, bottomStrapY: true }));
  ok(bs.bottomSlots.length === 4 && C.meshVolume(bs.pos) < C.meshVolume(C.buildTrayMesh(DEF).pos), "bottom strap holes: 4 slots through the floor");
  const sd = C.buildTrayMesh(Object.assign({}, DEF, { saddleOn: true })); ok(C.meshVolume(sd.pos) > C.meshVolume(C.buildTrayMesh(DEF).pos), "the saddle divider adds a wall");
  const fp = C.footprint(DEF); ok(Math.abs(fp.floorL - (139 + 3 + 4.8)) < 1e-9 && Math.abs(fp.floorW - (47 + 3 + 4.8)) < 1e-9, "the floor is the pack + clearance + walls"); }

console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
