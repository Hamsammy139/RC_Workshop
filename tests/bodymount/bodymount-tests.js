#!/usr/bin/env node
/*
 * Body mount core tests (v0.8.0, Body_Mount_Spec.md §9.3). Headless: the shared CSG kernel + bodymount-core.js + names.js.
 *   node tests/bodymount/bodymount-tests.js
 */
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, "..", "..");
globalThis.self = globalThis; self.__ACC = {};
const { kernelText, KERNEL_FILES } = require(path.join(ROOT, "tools", "kernel-libs.js")); // v0.28.0 (R2)
for (const f of KERNEL_FILES) vm.runInThisContext(kernelText(f), { filename: f });
for (const f of ["src/bodymount/bodymount-core.js", "src/shell/names.js"])
  vm.runInThisContext(fs.readFileSync(path.join(ROOT, f), "utf8"), { filename: f });
const B = self.__BM, { polysToMesh, meshProps } = self.__ACC["csg.js"];
let pass = 0, fail = 0; const sec = t => console.log("\n" + t);
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("  FAIL " + m); } };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const props = s => { const m = polysToMesh(s.polys); return Object.assign(meshProps(m), { watertight: m.watertight, open: m.openEdges }); };
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648, between = (a, b) => a + (b - a) * rnd();

sec("§1 the 60 mm post against its measurements (measured: bbox 11.78 × 61.848 × 11.8, volume 1310.2 mm³, 13 holes)");
{ const r = B.buildPost(B.POST_DEFAULTS), p = props(r.solid), sz = p.bbox.mx.map((v, i) => v - p.bbox.mn[i]);
  ok(p.watertight, "watertight");
  ok(near(sz[2], 61.848, 0.01), `overall ${sz[2].toFixed(3)} = 61.848 ± 0.01`);
  ok(near(sz[0], 11.8, 0.03) && near(sz[1], 11.8, 0.03), `collar Ø ${sz[0].toFixed(3)} × ${sz[1].toFixed(3)} ≈ 11.8`);
  ok(Math.abs(p.volume / 1310.2 - 1) < 0.01, `volume ${p.volume.toFixed(1)} within 1 % of 1310.2`);
  // the original's hole centres, from its bottom end (y + 38.85): 2.35, 6.225 … 48.85
  const orig = [-36.5, -32.625, -28.75, -24.875, -21, -17.125, -13.25, -9.375, -5.5, -1.625, 2.25, 6.125, 10].map(y => +(y + 38.85).toFixed(3));
  ok(r.holes.length === 13 && r.holes.every((z, i) => near(z, orig[i], 1e-3)), `hole centres = the original's (${r.holes.join(", ")})`);
  ok(near(r.P.postLen + r.P.collarT + r.P.pinLen + 1, 59.85) && near(B.postOverall(r.P), 61.85), "collar 50.85–53.85, pin to 58.85, dome to 61.85"); }

sec("§2 re-length keeps the head and the hole spacing from the collar");
{ const base = B.buildPost(B.POST_DEFAULTS);
  for (const ov of [41.85, 51.85, 66, 81.85, 101.85, 121.85, 160]) {
    const P = B.withOverall(B.POST_DEFAULTS, ov), r = B.buildPost(P), p = props(r.solid);
    ok(p.watertight, `${ov}: watertight`); ok(near(p.bbox.mx[2] - p.bbox.mn[2], ov, 0.01), `${ov}: overall ${(p.bbox.mx[2] - p.bbox.mn[2]).toFixed(3)}`);
    const fromCollar = r.holes.map(z => +(P.postLen - z).toFixed(4)).reverse(), base0 = base.holes.map(z => +(base.P.postLen - z).toFixed(4)).reverse();
    ok(fromCollar.slice(0, Math.min(fromCollar.length, base0.length)).every((d, i) => near(d, base0[i], 1e-6)), `${ov}: holes the same distance from the collar`);
    const want = Math.floor((P.postLen - P.holeTopGap - P.holeEndMin) / P.holePitch + 1e-9) + 1;
    ok(r.holes.length === want, `${ov}: ${r.holes.length} holes (${want} fit)`);
    ok(r.holes[0] >= P.holeEndMin - 1e-9, `${ov}: the last hole ≥ ${P.holeEndMin} from the end`);
  } }

sec("§3 presets: nominal + 1.85, 40 to 120");
{ const ps = Object.values(B.POST_PRESETS); ok(ps.length === 9, "9 presets");
  ps.forEach(p => ok(near(p.overall - Math.round(p.overall - 1.85), 1.85, 1e-9), `${p.label}`));
  ok(Object.values(B.POST_PRESETS).some(p => p.overall === 61.85 && /original/.test(p.label)), "60 is the original"); }

sec("§4 block: size, watertight, bore and holes");
{ const r = B.buildMount({}), p = props(r.solid), sz = p.bbox.mx.map((v, i) => v - p.bbox.mn[i]);
  ok(p.watertight, "watertight"); ok(near(sz[0], 12, 1e-6) && near(sz[1], 16, 1e-6) && near(sz[2], 6.5, 1e-6), `12 × 16 × 6.5 (${sz.map(v => v.toFixed(3)).join(" × ")})`);
  const plain = props(B.buildMount({ boreD: 0.01, boreCh: 0, baseN: 0, side: "right", sideMode: "tap" }).solid);
  ok(p.volume < plain.volume - Math.PI * 9 * 6.5 * 0.95, "the bore takes its volume out");
  ok(r.info.checks.length === 0, "the defaults have no checks: " + JSON.stringify(r.info.checks)); }

sec("§5 base-hole depth against the bore (the asked-for 8 mm)");
{ const M = Object.assign({}, B.MOUNT_DEFAULTS), d0 = B.deepestBase(M, 0);
  // the hole's inner edge (x = 3 − 1.25) meets the bore's circle at y = 10 − √(9 − 1.75²)
  ok(near(d0, 10 - Math.sqrt(9 - 1.75 * 1.75), 1e-9), `breaks through at ${d0.toFixed(3)} (exact)`);
  const c8 = B.buildMount({ baseDepth: 8 }).info.checks; ok(c8.some(c => c.lvl === "bad" && c.fix === "deepest" && /break into the post bore by 0\.44/.test(c.t)), "8 deep: bad, breaks in by 0.44, fix offered");
  const cDeep = B.buildMount({ baseDepth: Math.floor(B.deepestBase(M) * 10) / 10 }).info.checks; ok(!cDeep.length, "Deepest that fits: no check");
  ok(B.buildMount({ baseDepth: 7.2 }).info.checks.some(c => c.lvl === "warn"), "7.2 deep: warns (under 0.8 left)");
  ok(B.deepestBase(Object.assign({}, M, { baseS: 12 }), 0) === Infinity || B.deepestBase(Object.assign({}, M, { baseS: 12 }), 0) > 9, "holes outside the bore's span: no bore limit");
  ok(near(B.deepestBase(Object.assign({}, M, { baseN: 1 }), 0), 7), "one centre hole: stops at the bore (7)"); }

sec("§6 screws");
{ const s = B.screws(B.MOUNT_DEFAULTS, B.POST_DEFAULTS, 2);
  ok(s.side.stock === 8, `side M3 × ${s.side.stock} (max ${s.side.max})`); ok(s.base.stock === 8, `base M3 × ${s.base.stock} through a 2 mm tab (reach ${s.base.L})`);
  ok(B.screws(B.MOUNT_DEFAULTS, B.POST_DEFAULTS, 3.5).base.stock === 8 && B.screws(Object.assign({}, B.MOUNT_DEFAULTS, { baseDepth: 4 }), B.POST_DEFAULTS, 1).base.stock === 4, "base length follows the tab and the depth");
  ok(s.side.max < B.MOUNT_DEFAULTS.W / 2 + B.POST_DEFAULTS.postD / 2, "the side screw stops inside the post"); }

sec("§7 fit: collar height per hole");
{ const P = B.POST_DEFAULTS, M = B.MOUNT_DEFAULTS;
  const f0 = B.fitInfo(P, M, 0); ok(!f0.usable.includes(0) && f0.k === 1, "hole 1 puts the collar in the block: not usable, shown in hole 2");
  for (let k = 1; k < 13; k++) { const f = B.fitInfo(P, M, k); ok(near(f.collar, 2 + k * 3.875 - 3.25, 1e-9), `hole ${k + 1}: collar ${f.collar}`); }
  const f3 = B.fitInfo(P, M, 3); ok(near(f3.zOffset + (P.postLen - P.holeTopGap - 3 * P.holePitch), M.T / 2, 1e-9), "Fitted: the hole sits on the side screw");
  ok(near(f3.range[1] - f3.range[0], 11 * 3.875, 1e-9), "range = 11 steps"); }

sec("§8 watertight sweep (random posts and blocks)");
{ let bad = 0, n = 0;
  for (let i = 0; i < 24; i++) {
    const P = Object.assign({}, B.POST_DEFAULTS, { postD: between(4, 8), holeD: between(1.5, 3.2), holePitch: between(3.4, 6), collarD: between(9, 16), collarT: between(1.5, 4), pinD: between(4, 7), pinLen: between(3, 8), domeH: between(1, 3.5), clipD: rnd() < 0.2 ? 0 : between(1, 2), clipZ: between(1.5, 3) });
    P.holeD = Math.min(P.holeD, P.postD - 1.6, P.holePitch - 1); const ov = between(35, 130);
    const r = B.buildPost(B.withOverall(P, ov)), p = props(r.solid); n++; if (!p.watertight) { bad++; console.log("   open post", JSON.stringify(P), ov); }
  }
  for (let i = 0; i < 30; i++) {
    const W = between(9, 20), M = { W, L: W / 2 + between(6, 14), T: between(4, 10), boreD: between(3, W - 3), boreCh: rnd() < 0.3 ? 0 : between(0.2, 0.6), edgeCh: rnd() < 0.3 ? 0 : between(0.1, 0.5),
      side: ["right", "left", "both"][i % 3], sideMode: ["tap", "insert", "clear"][i % 3], baseN: [0, 1, 2][i % 3], baseS: between(4, W - 4), baseDepth: between(2, 6), baseMode: ["tap", "clear", "insert"][(i + 1) % 3] };
    const r = B.buildMount(M), p = props(r.solid); n++; if (!p.watertight) { bad++; console.log("   open block", JSON.stringify(M)); }
  }
  ok(bad === 0, `${n - bad} / ${n} watertight`);
  const xy = props(B.buildPost(Object.assign({}, B.POST_DEFAULTS, { holeAxis: "xy" })).solid); ok(xy.watertight, "two rows of holes: watertight"); }

sec("§9 checks fire");
{ const pc = P => B.buildPost(Object.assign({}, B.POST_DEFAULTS, P)).info.checks.map(c => c.lvl + ":" + c.t).join(" | ");
  ok(/bad:Cross holes only/.test(pc({ holePitch: 3.2 })), "holes too close");
  ok(/warn:Shaft wall/.test(pc({ holeD: 4 })), "thin shaft wall");
  ok(/warn:Clip hole too close/.test(pc({ clipZ: 0.6 })), "clip hole at the collar");
  ok(/warn:Clip hole runs into the dome/.test(pc({ clipZ: 7 })), "clip hole in the dome");
  ok(/bad:Shaft too short/.test(pc({ postLen: 3 })), "no holes");
  ok(/info:.*tall on a/.test(pc({ postLen: 100 })), "tall post: print note");
  const mc = M => B.buildMount(M).info.checks.map(c => c.lvl + ":" + c.t).join(" | ");
  ok(/tight/.test(mc({ boreD: 5.65 })), "tight bore"); ok(/loose/.test(mc({ boreD: 6.5 })), "loose bore");
  ok(/from the side face/.test(mc({ baseS: 8.5, baseDepth: 5 })), "base hole near the side face");
  ok(/apart/.test(mc({ baseS: 3.5, baseDepth: 5 })), "base holes close together"); }

sec("§10 names");
{ const P = B.POST_DEFAULTS, M = B.MOUNT_DEFAULTS, nm = `M0acb79_${B.mountName(M)}.stl`, np = `M0acb79_${B.postName(B.withOverall(P, 101.85))}.stl`;
  ok(nm === "M0acb79_bodymount_12x16x6.5_b6_ssrtap_2xtaps6.stl", nm); ok(np === "M0acb79_bodypost_101.85_d5.59_23x2.8p3.875_c11.8.stl", np);
  const rm = parseExportName(nm), rp = parseExportName(np);
  ok(rm.ok && rm.kind === "bodymount" && rm.tokens.mtag === "M0acb79", "block name parses");
  ok(rp.ok && rp.kind === "bodypost", "post name parses");
  const dm = describeTokens(rm).map(r => r.join(": ")).join(" | "), dp = describeTokens(rp).map(r => r.join(": ")).join(" | ");
  ok(/Block: 12 × 16 × 6.5 mm/.test(dm) && /Base holes: 2 × M3 tap, 6 apart/.test(dm) && /Side screw: right, tap/.test(dm), dm);
  ok(/Overall: 101.85 mm/.test(dp) && /23 × Ø2.8, 3.875 pitch/.test(dp), dp);
  ok(NAME_CHARS.test(nm.replace(/\.stl$/, "")) && NAME_CHARS.test(np.replace(/\.stl$/, "")), "legal characters"); }

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
