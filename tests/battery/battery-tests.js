#!/usr/bin/env node
/* tests/battery/battery-tests.js — v0.9.0, the Battery tray tab's geometry (src/battery/battery-core.js).
   The core is the standalone RC Battery Tray generator's, verbatim: every case is built through this file and through the
   frozen standalone (oracles/battery_tray_designer_frozen-2026-11-29.html) and must give the same bytes. Then: every piece
   is a closed shell (each edge used once each way), the volume is positive, the checks' inputs behave, a lid is built only
   with walls, and the presets and quick builds build.   --quick: fewer random cases.
   v0.26.0: section 4, the Floor mount holes switch and the Wall mount holes (not in the standalone: checked on their own). */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..", "..");
const quick = process.argv.includes("--quick");
let pass = 0, fail = 0; const t0 = Date.now();
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("  FAIL " + m); } };
const section = t => console.log(t);
const NAMES = ["buildTrayMesh", "footprint", "mountHolePositions", "bottomSlotRects", "BATTERY_PRESETS", "QUICK_BUILDS", "meshVolume", "ov"];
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
{ const r = cmp(DEF, "defaults"); ok(r.eq, "defaults: same bytes as the standalone"); // DEF keeps material / filamentPrice: a legacy file
  { const { material, filamentPrice, ...bare } = DEF; ok(same(C.buildTrayMesh(bare).pos, C.buildTrayMesh(DEF).pos), "saved without material (v0.24.0): the same tray"); }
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

section("4. v0.26.0: floor holes off, wall mount holes");
{ // a ray along a bore: does it hit any triangle? (Möller–Trumbore)
  const hits = (pos, o, d) => { let n = 0; for (let i = 0; i < pos.length; i += 9) {
    const a = [pos[i], pos[i + 1], pos[i + 2]], e1 = [pos[i + 3] - a[0], pos[i + 4] - a[1], pos[i + 5] - a[2]], e2 = [pos[i + 6] - a[0], pos[i + 7] - a[1], pos[i + 8] - a[2]];
    const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]; if (Math.abs(det) < 1e-12) continue;
    const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / det; if (v < 0 || u + v > 1) continue;
    if ((e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det > 0) n++; } return n; };
  const W = (o) => Object.assign({}, DEF, { wallHoleDia: 3.2, wallHoleCountX: 2, wallHoleSpacingX: 40, wallHoleOffX: 0, wallHoleHeightX: 9, wallHoleCountY: 2, wallHoleSpacingY: 25, wallHoleOffY: 0, wallHoleHeightY: 9 }, o);
  // the new keys at their "off" values: the standalone's bytes
  ok(same(C.buildTrayMesh(Object.assign({}, DEF, { floorHolesOn: true, wallHolesX: "off", wallHolesY: "off" })).pos, O.buildTrayMesh(DEF).pos), "the new keys at off: the standalone's bytes");
  const nf = C.buildTrayMesh(Object.assign({}, DEF, { floorHolesOn: false }));
  let zmin = Infinity; for (let i = 2; i < nf.pos.length; i += 3) zmin = Math.min(zmin, nf.pos[i]);
  ok(nf.holePts.length === 0 && Math.abs(zmin) < 1e-9 && Math.abs(nf.zFloorTop - DEF.floorThickness) < 1e-9 && closed(nf.pos) === 0 && !nf.clampedByFit && nf.holeEdgeClearMin === null, "floor holes off: no holes or bosses, the floor on the bed, closed");
  { const h = C.buildTrayMesh(DEF).holePts[0]; ok(hits(C.buildTrayMesh(DEF).pos, [h[0], h[1], -5], [0, 0, 1]) === 0 && hits(nf.pos, [h[0], h[1], -5], [0, 0, 1]) === 2, "floor holes off: the floor is solid where a hole was"); }
  const nfb = C.buildTrayMesh(Object.assign({}, DEF, { floorHolesOn: false, bottomStrapOn: true, bottomStrapX: true, bottomStrapY: true }));
  ok(nfb.bottomSlots.length === 4 && closed(nfb.pos) === 0, "floor holes off: the bottom strap slots still cut the floor");
  // wall holes: closed shells, bores open, the right count
  let good = 0, tot = 0;
  for (const o of [{ wallHolesX: "both" }, { wallHolesX: "y0", wallHoleCountX: 1 }, { wallHolesY: "both" }, { wallHolesY: "x1", wallHoleCountY: 3, wallHoleSpacingY: 12, strapSlotPosition: "front-rear" },
    { wallHolesX: "both", wallHolesY: "both", wallHoleDia: 8, wallHoleHeightX: 10, wallHoleHeightY: 10, wallHeight: 30, strapStyle: "open" }, { wallHolesX: "y1", wallHoleCountX: 4, wallHoleSpacingX: 25, strapStyle: "lid", wallHeight: 30, floorHolesOn: false }]) {
    tot++; const P = W(o), b = C.buildTrayMesh(P), M = b.wallHoles; let open = true, n = 0;
    for (const g of ["X", "Y"]) if (M[g]) for (const sd of M[g].sides) for (const a of M[g].along) { n++;
      const t = g === "X" ? (sd === "y0" ? P.wallThickness / 2 : b.floorW - P.wallThickness / 2) : (sd === "x0" ? P.wallThickness / 2 : b.floorL - P.wallThickness / 2);
      for (const [da, dz] of [[0, 0], [0.9 * M.r, 0], [-0.9 * M.r, 0], [0, 0.9 * M.r], [0, -0.9 * M.r]]) { // a short ray through just this wall
        const o3 = g === "X" ? [a + da, t - P.wallThickness, M[g].z + dz] : [t - P.wallThickness, a + da, M[g].z + dz], d = g === "X" ? [0, 1, 0] : [1, 0, 0];
        const far = g === "X" ? [o3[0], o3[1] + 2 * P.wallThickness, o3[2]] : [o3[0] + 2 * P.wallThickness, o3[1], o3[2]];
        if (hits(b.pos, o3, d) !== hits(b.pos, far, d)) open = false; } }
    const sideN = (g) => M[g] ? M[g].sides.length * M[g].n : 0;
    if (closed(b.pos) === 0 && open && n === M.count && n === sideN("X") + sideN("Y") && n > 0) good++; else console.log("  wall-hole case", JSON.stringify(o), "closed", closed(b.pos), "open", open, "n", n, M.count); }
  ok(good === tot, `${good}/${tot} wall-hole trays: closed shells, every bore open through its wall`);
  const solid = C.buildTrayMesh(W({ wallHolesX: "both" })), plain = C.buildTrayMesh(DEF);
  { // meshVolume adds overlaps twice: each ring overlaps the cells round its square by (π − 2)·rW²·t, and each bore takes π·r²·t
    const r = 1.6, rW = solid.wallHoles.rW, wt = DEF.wallThickness, want = 4 * (Math.PI * r * r - (Math.PI - 2) * rW * rW) * wt, lost = C.meshVolume(plain.pos) - C.meshVolume(solid.pos);
    ok(Math.abs(lost - want) < 3, `4 bores through the X walls: volume ${lost.toFixed(1)} mm³ lower (expected ${want.toFixed(1)}, overlaps counted)`); }
  ok(C.buildTrayMesh(W({ wallHolesX: "both", wallHeight: 0 })).wallHoles.count === 0, "Wall height 0: no wall holes");
  // the placement rules
  const kinds = o => new Set(C.buildTrayMesh(W(o)).wallHoles.issues.filter(i => i.clear < 1.2).map(i => i.kind));
  ok(kinds({ wallHolesX: "both", wallHoleHeightX: 2 }).has("floor"), "too low: floor");
  ok(kinds({ wallHolesX: "both", wallHoleHeightX: 17 }).has("top"), "too high: top");
  ok(kinds({ wallHolesX: "both", wallHoleSpacingX: 140 }).has("corner"), "too wide: corner");
  ok(kinds({ wallHolesX: "both", wallHoleSpacingX: 4 }).has("hole"), "too close: hole");
  ok(kinds({ wallHolesX: "both", wallHoleSpacingX: 100, strapSlotPosition: "front-rear" }).has("slot"), "on a strap slot: slot");
  ok(kinds({ wallHolesY: "both", wallHoleCountY: 1, wallHoleHeightY: 14, saddleOn: true, strapSlotPosition: "front-rear" }).has("divider"), "on the saddle divider: divider");
  ok(kinds({ wallHolesX: "both" }).size === 0, "the default X wall holes: clear");
  // random wall-hole trays: closed
  let rc = 0, rn = 0;
  for (let i = 0; i < (quick ? 30 : 150); i++) {
    const P = W({ battLength: U(40, 200), battWidth: U(20, 90), wallHeight: U(6, 45), wallThickness: U(1.5, 6), saddleOn: R() < 0.3, dividerGap: U(2, 8), strapStyle: pick(["velcro", "ziptie", "lid", "open"]), strapSlotPosition: pick(["sides", "front-rear"]), strapSlotCount: pick([1, 2, 3]),
      floorHolesOn: R() < 0.7, wallHolesX: pick(["off", "both", "y0", "y1"]), wallHolesY: pick(["off", "both", "x0", "x1"]), wallHoleCountX: pick([1, 2, 3, 4]), wallHoleCountY: pick([1, 2, 3, 4]),
      wallHoleSpacingX: U(4, 80), wallHoleSpacingY: U(4, 40), wallHoleOffX: U(-30, 30), wallHoleOffY: U(-10, 10), wallHoleHeightX: U(2, 20), wallHoleHeightY: U(2, 20), wallHoleDia: U(1.5, 8) });
    if (P.saddleOn && P.dividerGap >= P.battWidth - 4) continue; rn++;
    const b = C.buildTrayMesh(P); if (closed(b.pos) === 0 && (!b.lidPos || !b.lidPos.length || closed(b.lidPos) === 0)) rc++; }
  ok(rc === rn, `${rc}/${rn} random wall-hole trays: closed shells`); }

console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
