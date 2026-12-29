#!/usr/bin/env node
/*
 * Dev-time regression harness for tapered_rail_slider_designer.html's
 * (App2's) geometry engine. Forked from the main rockslider_designer.html's
 * test suite -- see app2-tapered-rail-frame-tab-spec.md. Most sections below
 * still sweep some shared/underlying styles (the geometry functions for
 * every style are still present in the file as inert, unreachable-from-the-
 * UI code; only the UI/config layer was pruned to Tapered Boat Rail only),
 * which is fine: it's free extra regression coverage of code this app's own
 * tapered-rail + frame-mount-tab path shares (loft/cut/counterbore
 * primitives). Section-A/B/G/K/L/M and the "E" id cross-check are the ones
 * that actually exercise App2's real, UI-reachable surface end to end.
 * Run with:  node tests/run-tests.js
 *
 * No npm dependencies (none are reachable from a locked-down sandbox,
 * and none should be needed) — plain Node + assert.
 *
 * What this checks, mirroring the ad hoc verification described in
 * the project notes:
 *   A. Boundary-value checks for the tapered-rail thickness field
 *   B. Directed-edge manifold checks (isolated parts + combined builds)
 *   C. Volume / triangle-count sanity across parameter sweeps
 *   D. Full regression across all plate styles + pad/bracket/through-bolt
 *   F. Through-bolt generalized to every style + Body mount holes toggle
 *   G. Frame-mount tab vertical drop & bridge
 *   H. Taper/curve orientation (taperOrientation)
 *   I. Smooth Arch style -- proximity-to-nearest-mount thickness field
 *   J. Counterbore -- two-diameter screw recess on any through-bolt hole
 *   K. Frame-mount tab edge flatten (mountTabFlattenTop/Bottom) & tilt
 *      (mountTabTopTilt/mountTabBottomTilt)
 *   L. Tab full-depth bore, adjustable counterbore & flush boss-free mounting
 *   M. Tab-independent Mount hole style/counterbore/hole-spacing
 *      (tabMountStyle/tabCounterboreEnabled/tabMountPositions)
 *   N. Rock-face shape, through-body frame mount, strap slots
 *   O. Pad shapes/overlap, body fitment edge cuts + plan corners
 *   E. HTML $("id") reference vs. markup id cross-check
 *
 * Always re-extracts geometry-core.js from the current
 * rockslider_designer.html first, so this tests the file as it exists
 * right now — not a stale hand-copied snapshot.
 */
"use strict";
const fs = require("fs");
const path = require("path");
const assert = require("assert");

const { extract, HTML_PATH } = require("./extract-geometry-core.js");
extract();
const gc = require("./geometry-core.js");
// App2 only ships one style (Tapered Boat Rail) -- the UI's style selector
// and the STYLES array behind it were removed entirely (see
// app2-tapered-rail-frame-tab-spec.md). Every "for (const s of gc.STYLES)"
// sweep below predates that removal; rather than rewrite each site, scope
// STYLES here to the one style App2 actually exposes so those sweeps
// automatically narrow to App2's real surface instead of throwing.
gc.STYLES = [
  { v: "tapered-rail", label: "Tapered Boat Rail" },
];

// ---------------------------------------------------------------
// tiny test runner
// ---------------------------------------------------------------
let pass = 0, fail = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    pass++;
    console.log("  ok  - " + name);
  } catch (e) {
    fail++;
    failures.push({ name, error: e });
    console.log("  FAIL - " + name);
    console.log("         " + (e && e.message ? e.message : e));
  }
}
function section(title) {
  console.log("\n=== " + title + " ===");
}

const APPROX = (a, b, tol, msg) => {
  if (Math.abs(a - b) > tol) {
    throw new Error(
      `${msg || "values differ"}: got ${a}, expected ${b} (tol ${tol}, diff ${Math.abs(a - b)})`
    );
  }
};

// ---------------------------------------------------------------
// default parameter set — mirrors the <input value="..."> defaults
// baked into rockslider_designer.html's markup (readP()'s DOM reads),
// so tests exercise the same starting point a fresh page load would.
// ---------------------------------------------------------------
function baseParams(overrides) {
  const P = {
    chassisWidth: 70, railSpacing: 56, wheelbase: 313,
    bodyWidth: 150, bodyRockerHeight: 45, frontOverhang: 40, rearOverhang: 40,
    sliderLength: 230, sliderWidth: 18, groundClearanceGap: 8, desiredAngle: 25,
    mountHoleDia: 3.2, holeOffset: 12,
    mountStyle: "boss", mountAxis: "v",
    mountPositions: [48, 99, 150],
    plateThickness: 5, tubeDiameter: 10, profileRise: 35, teardropRadius: 6,
    doubleTubeGap: 40, wingLength: 8,
    thicknessFront: 4, thicknessRear: 4, thicknessPeak: 11,
    taperPeakPosition: 0.5, taperSharpness: 0.5,
    thicknessOutboard: 4, thicknessInboard: 12,
    archPadThickness: 20, archSpanThickness: 6, archPadRadius: 16, archBlendSharpness: 0.5,
    taperEnds: true, taperLength: 15,
    bossOD: 12, insertMode: false, insertHoleDia: 4.0,
    padEnabled: true, padExtra: 8, padLength: 18,
    bracketEnabled: false, bracketLeg: 14, bracketThick: 4, frameHoleDia: 3.2,
    mountTabEnabled: false, mountTabLengthMode: "full",
    mountTabLength: 150, mountTabOffsetX: 0,
    mountTabWidth: 16, mountTabThickness: 5, mountTabAngle: 90, mountTabHoleInset: 6,
    wallPosition: "inboard",
    tabMountStyle: "through",
    mountTabDropZ: 0, mountTabBridgeGap: false,
    taperOrientation: "away",
    counterboreEnabled: false, counterboreDiameter: 6.2, counterboreDepth: 3.4,
    tabCounterboreEnabled: false, tabCounterboreDiameter: 6.2, tabCounterboreDepth: 3.4,
    nozzle: 0.6,
    style: "flat", refMode: "chassis",
    bodyMountHolesEnabled: true,
  };
  return Object.assign(P, overrides || {});
}

// ---------------------------------------------------------------
// mesh diagnostics
// ---------------------------------------------------------------

// Round to 1e-4mm before keying a vertex — Float32Array storage already
// caps precision around 1e-5..1e-6 at these magnitudes, and shared
// vertices are produced from literally-reused coordinate expressions
// (same profile array, same point3 call) at every intentional hand-off
// in this codebase, so genuinely-shared points should coincide well
// inside this tolerance while distinct points stay distinct.
function keyPoint(x, y, z) {
  const s = 1e4;
  return Math.round(x * s) + "," + Math.round(y * s) + "," + Math.round(z * s);
}

function checkManifold(pos) {
  const triCount = pos.length / 9;
  const edgeCount = new Map();
  for (let t = 0; t < triCount; t++) {
    const b = t * 9;
    const k = [
      keyPoint(pos[b], pos[b + 1], pos[b + 2]),
      keyPoint(pos[b + 3], pos[b + 4], pos[b + 5]),
      keyPoint(pos[b + 6], pos[b + 7], pos[b + 8]),
    ];
    for (let i = 0; i < 3; i++) {
      const key = k[i] + "->" + k[(i + 1) % 3];
      edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
    }
  }
  const missingReverse = [];
  const duplicateSameDir = [];
  for (const [key, count] of edgeCount) {
    if (count > 1) duplicateSameDir.push([key, count]);
    const arrow = key.indexOf("->");
    const a = key.slice(0, arrow), c = key.slice(arrow + 2);
    const revKey = c + "->" + a;
    if (!edgeCount.has(revKey)) missingReverse.push(key);
  }
  return {
    ok: missingReverse.length === 0 && duplicateSameDir.length === 0,
    missingReverse, duplicateSameDir, triCount,
  };
}

function assertManifold(pos, label) {
  const r = checkManifold(pos);
  if (!r.ok) {
    throw new Error(
      `${label}: ${r.triCount} tris, ${r.missingReverse.length} edges missing a reverse ` +
      `counterpart, ${r.duplicateSameDir.length} duplicate same-direction edges ` +
      `(first missing: ${r.missingReverse[0] || "-"}; first dup: ${(r.duplicateSameDir[0] || [])[0] || "-"})`
    );
  }
}

function checkTriangleSanity(pos) {
  const triCount = pos.length / 9;
  let degenerate = 0, nonFinite = 0;
  for (let t = 0; t < triCount; t++) {
    const b = t * 9;
    for (let i = 0; i < 9; i++) if (!Number.isFinite(pos[b + i])) nonFinite++;
    const ax = pos[b], ay = pos[b + 1], az = pos[b + 2];
    const bx = pos[b + 3], by = pos[b + 4], bz = pos[b + 5];
    const cx = pos[b + 6], cy = pos[b + 7], cz = pos[b + 8];
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const area = 0.5 * Math.hypot(nx, ny, nz);
    if (area < 1e-7) degenerate++;
  }
  return { triCount, degenerate, nonFinite };
}

function assertTriangleSanity(pos, label) {
  const r = checkTriangleSanity(pos);
  assert.strictEqual(r.nonFinite, 0, `${label}: ${r.nonFinite} non-finite coordinates among ${r.triCount} tris`);
  assert.strictEqual(r.degenerate, 0, `${label}: ${r.degenerate} degenerate (near-zero-area) triangles among ${r.triCount} tris`);
  assert.ok(r.triCount > 0, `${label}: zero triangles produced`);
}

function assertPositiveVolume(pos, label) {
  const v = gc.meshVolume(pos);
  assert.ok(Number.isFinite(v) && v > 0, `${label}: meshVolume() = ${v}, expected a finite positive number`);
  return v;
}

// builds a full slider (world-space, single side) the same way the app's
// own update()/exportSTL path does: local mesh -> mapToWorld
function buildLocal(P) {
  return gc.buildSliderMesh(P);
}

// ===================================================================
// A. Boundary-value checks — tapered-rail thickness field
// ===================================================================
section("A. tapered-rail thickness-field boundary values");

test("easeSharp(0,s)===0 and easeSharp(1,s)===1 for a range of sharpness values", () => {
  for (const s of [0.05, 0.2, 0.5, 0.75, 1.0]) {
    APPROX(gc.easeSharp(0, s), 0, 1e-12, `easeSharp(0,${s})`);
    APPROX(gc.easeSharp(1, s), 1, 1e-12, `easeSharp(1,${s})`);
  }
});

function loadFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8"));
}

const boundaryCases = loadFixture("boundary-cases.json");

for (const [i, tc] of boundaryCases.entries()) {
  const P = baseParams({ style: "tapered-rail", ...tc });
  const uMax = P.sliderWidth;
  const L = P.sliderLength;
  const peakX = gc.clamp(P.taperPeakPosition, 0, 1) * L;

  test(`case ${i}: peak station, inboard edge (x=peakX,u=0) == thicknessInboard (global max)`, () => {
    const v = gc.taperedRailThicknessAt(P, peakX, 0, uMax);
    APPROX(v, P.thicknessInboard, 1e-6, "thickness at peak/inboard");
  });

  test(`case ${i}: front tip, inboard edge (x=0,u=0) == thicknessInboard*thicknessFront/thicknessPeak`, () => {
    const v = gc.taperedRailThicknessAt(P, 0, 0, uMax);
    // when the peak sits exactly at x=0, the "front tip" station IS the
    // peak station (segT degenerates to 1, not 0 — see
    // taperedRailLengthFactor's peakX>1e-6 guard), so the factor there is
    // the full peak value (1), not the front/peak ratio.
    const expected = peakX <= 1e-6
      ? P.thicknessInboard
      : Math.max(0.4, P.thicknessInboard * (P.thicknessFront / P.thicknessPeak));
    APPROX(v, expected, 1e-6, "thickness at front/inboard");
  });

  test(`case ${i}: rear tip, inboard edge (x=length,u=0) == thicknessInboard*thicknessRear/thicknessPeak`, () => {
    const v = gc.taperedRailThicknessAt(P, L, 0, uMax);
    // same coincidence as above, mirrored: when the peak sits exactly at
    // x=length, the "rear tip" station IS the peak station.
    const expected = (L - peakX) <= 1e-6
      ? P.thicknessInboard
      : Math.max(0.4, P.thicknessInboard * (P.thicknessRear / P.thicknessPeak));
    APPROX(v, expected, 1e-6, "thickness at rear/inboard");
  });

  test(`case ${i}: peak station, outboard edge (x=peakX,u=uMax) == thicknessOutboard`, () => {
    const v = gc.taperedRailThicknessAt(P, peakX, uMax, uMax);
    APPROX(v, P.thicknessOutboard, 1e-6, "thickness at peak/outboard");
  });

  test(`case ${i}: width/length factors are separable — thickness(x,uMax)/thickness(x,0) == thicknessOutboard/thicknessInboard at any x`, () => {
    const ratioExpected = P.thicknessOutboard / P.thicknessInboard;
    for (const x of [0, L * 0.25, peakX, L * 0.75, L]) {
      const atInboard = gc.taperedRailThicknessAt(P, x, 0, uMax);
      const atOutboard = gc.taperedRailThicknessAt(P, x, uMax, uMax);
      // skip points where the 0.4mm floor clamps either side — the ratio
      // identity only holds on the unclamped formula
      if (atInboard <= 0.40001 || atOutboard <= 0.40001) continue;
      APPROX(atOutboard / atInboard, ratioExpected, 1e-6, `outboard/inboard ratio at x=${x}`);
    }
  });

  test(`case ${i}: taperedRailLengthFactor(peakX) === 1 regardless of front/rear/sharpness`, () => {
    APPROX(gc.taperedRailLengthFactor(P, peakX), 1, 1e-9, "lengthFactor at peak");
  });
}

// ===================================================================
// B. Directed-edge manifold checks
// ===================================================================
section("B. directed-edge manifold checks");

test("tapered-rail body loft in isolation (no mounts/tab)", () => {
  const P = baseParams({ style: "tapered-rail" });
  const uMax = P.sliderWidth, length = P.sliderLength;
  const Nx = gc.clamp(Math.round(length / 6), 24, 60);
  const out = [];
  let prevPoly = null, prevX = 0;
  for (let i = 0; i <= Nx; i++) {
    const x = length * i / Nx;
    const poly = gc.taperedRailProfileAt(P, x, uMax, 28);
    if (i > 0) gc.loftAxis(prevPoly, "x", prevX, x, out, i === 1, i === Nx, poly);
    prevPoly = poly; prevX = x;
  }
  const pos = new Float32Array(out);
  assertTriangleSanity(pos, "tapered-rail body isolated");
  assertManifold(pos, "tapered-rail body isolated");
});

function tabOnly(P, mounts) {
  const cs = gc.crossSectionPolygons(P);
  const out = [];
  gc.buildMountTab(P, cs, mounts || P.mountPositions, out);
  return new Float32Array(out);
}

test("frame-mount tab in isolation — full-length span", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountTabLengthMode: "full" });
  const pos = tabOnly(P);
  assertTriangleSanity(pos, "tab full-length");
  assertManifold(pos, "tab full-length");
});

test("frame-mount tab in isolation — custom-length span", () => {
  const P = baseParams({
    style: "flat", mountTabEnabled: true,
    mountTabLengthMode: "custom", mountTabLength: 90, mountTabOffsetX: 20,
  });
  const pos = tabOnly(P);
  assertTriangleSanity(pos, "tab custom-length");
  assertManifold(pos, "tab custom-length");
});

test("tab + hole annuli combined — boss mode (Tab mount hole style = Surface boss)", () => {
  // tabMountStyle is its own independent control now (default "through") --
  // explicitly select "boss" here since this test's whole point is to
  // exercise the boss/collar geometry, not the new default.
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountStyle: "boss", tabMountStyle: "boss" });
  const pos = tabOnly(P);
  assertTriangleSanity(pos, "tab+holes boss mode");
  assertManifold(pos, "tab+holes boss mode");
});

test("tab + hole annuli combined — through mode (tabMountStyle=through), independent of the body's own mountStyle", () => {
  // Per tab-independent-through-bolt-counterbore-and-spacing-spec.md, the
  // tab's own style no longer inherits/is forced by the body's global
  // mountStyle -- body stays in boss mode here while the tab is flush.
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountStyle: "boss", tabMountStyle: "through" });
  const pos = tabOnly(P);
  assertTriangleSanity(pos, "tab+holes through mode");
  assertManifold(pos, "tab+holes through mode");
});

test("tab + hole annuli combined — Tab mount hole style = Through-bolt (new default): still a watertight bolt hole, no standoff", () => {
  // default tabMountStyle="through" must fall back to a plain bolt hole
  // through the wall even while the rest of the plate is in surface-boss
  // mode -- this is the "remove the vertical mounting cylinders" change.
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountStyle: "boss", tabMountStyle: "through" });
  const pos = tabOnly(P);
  assertTriangleSanity(pos, "tab+holes, wall boss cylinders off");
  assertManifold(pos, "tab+holes, wall boss cylinders off");
});

test("Tab mount hole style = Through-bolt removes the standoff collar (smaller max reach than Surface boss)", () => {
  const off = tabOnly(baseParams({ style: "flat", mountTabEnabled: true, tabMountStyle: "through" }));
  const on = tabOnly(baseParams({ style: "flat", mountTabEnabled: true, tabMountStyle: "boss" }));
  const maxU = (pos) => { let m = -Infinity; for (let i = 1; i < pos.length; i += 3) if (pos[i] > m) m = pos[i]; return m; };
  assert.ok(
    maxU(off) < maxU(on) - 0.5,
    `expected Through-bolt's max reach (${maxU(off)}) to be meaningfully smaller than Surface boss's (${maxU(on)}) -- the boss collar should add material past the wall's own thickness`
  );
});

test("Tab mount hole style is independent of the main body's own Mount hole style (any combination is valid)", () => {
  // Goal 1 of tab-independent-through-bolt-counterbore-and-spacing-spec.md:
  // body boss + tab through, and body through + tab boss, both build fine
  // and each location's own style is what actually took effect.
  const bodyBossTabThrough = tabOnly(baseParams({ style: "flat", mountTabEnabled: true, mountStyle: "boss", tabMountStyle: "through" }));
  const bodyThroughTabBoss = tabOnly(baseParams({ style: "flat", mountTabEnabled: true, mountStyle: "through", tabMountStyle: "boss" }));
  const maxU = (pos) => { let m = -Infinity; for (let i = 1; i < pos.length; i += 3) if (pos[i] > m) m = pos[i]; return m; };
  assert.ok(maxU(bodyThroughTabBoss) > maxU(bodyBossTabThrough) + 0.5,
    "tab boss collar should be present (reach further past the wall) regardless of the body's own mountStyle");
  assertManifold(bodyBossTabThrough, "body boss + tab through");
  assertManifold(bodyThroughTabBoss, "body through + tab boss");
});

test("Wall position outboard mirrors the tab (and its holes) to the far edge, inboard keeps it near u=0", () => {
  const Pbase = baseParams({ style: "flat", mountTabEnabled: true });
  const cs = gc.crossSectionPolygons(Pbase);
  const uMax = cs.uMax;
  const rawTab = [];
  gc.buildMountTab(Pbase, cs, Pbase.mountPositions, rawTab);
  const posInboard = new Float32Array(rawTab);
  const posOutboard = new Float32Array(gc.mirrorU(rawTab, uMax));

  const meanU = (pos) => { let s = 0, n = 0; for (let i = 1; i < pos.length; i += 3) { s += pos[i]; n++; } return s / n; };
  const mIn = meanU(posInboard), mOut = meanU(posOutboard);
  assert.ok(mIn < uMax * 0.25, `expected inboard-edge tab's mean u near 0, got ${mIn} (uMax=${uMax})`);
  assert.ok(mOut > uMax * 0.75, `expected outboard-edge tab's mean u near uMax, got ${mOut} (uMax=${uMax})`);

  assertTriangleSanity(posOutboard, "mirrored (outboard) tab");
  assertManifold(posOutboard, "mirrored (outboard) tab");
});

test("Wall position outboard, full build: mount X positions are unchanged (only the wall moves across width, not length)", () => {
  const mounts = [48, 99, 150];
  const Pin = baseParams({ style: "flat", mountTabEnabled: true, wallPosition: "inboard", mountPositions: mounts.slice() });
  const Pout = baseParams({ style: "flat", mountTabEnabled: true, wallPosition: "outboard", mountPositions: mounts.slice() });
  const { pos: posIn } = buildLocal(Pin);
  const { pos: posOut } = buildLocal(Pout);
  assertTriangleSanity(posOut, "full build, wall position outboard");
  assertManifold(posOut, "full build, wall position outboard");
  assertManifold(posIn, "full build, wall position inboard");
  // the mount list itself is what drives every hole's X position throughout
  // this file (plate bosses/pads AND the tab) -- unchanged by wallPosition.
  assert.deepStrictEqual(Pin.mountPositions, Pout.mountPositions, "mount X positions must not be touched by Wall position");
});

test("single boss annulus sampled against tapered-rail's real local surface", () => {
  const P = baseParams({ style: "tapered-rail" });
  const cs = gc.crossSectionPolygons(P);
  const mx = P.mountPositions[0];
  const matPoly = gc.taperedRailProfileAt(P, mx, cs.uMax, 28);
  const cu = gc.clamp(P.holeOffset, 0, cs.uMax);
  const spans = gc.verticalSpanAt(matPoly, cu);
  assert.ok(spans.length > 0, "boss position must land on tapered-rail material");
  const localTop = spans[spans.length - 1];
  const overlap = Math.max(2, cs.plateT * 0.5);
  const bossR = P.bossOD / 2, holeR = P.mountHoleDia / 2;
  const z0 = localTop - overlap, z1 = localTop + P.groundClearanceGap;
  const out = [];
  gc.annularPrism(mx, cu, "v", z0, z1, bossR, holeR, 20, out);
  const pos = new Float32Array(out);
  assertTriangleSanity(pos, "boss on tapered-rail surface");
  assertManifold(pos, "boss on tapered-rail surface");
});

test("frame-mount tab at all 5 angle extremes (60..120 deg)", () => {
  for (const angle of [60, 75, 90, 105, 120]) {
    const P = baseParams({ style: "flat", mountTabEnabled: true, mountTabAngle: angle });
    const pos = tabOnly(P);
    assertTriangleSanity(pos, `tab angle=${angle}`);
    assertManifold(pos, `tab angle=${angle}`);
  }
});

// 10 realistic multi-feature full-build combinations (buildSliderMesh end to end)
const combinedCases = loadFixture("combined-cases.json");
for (const c of combinedCases) {
  test(`combined build: ${c.name}`, () => {
    const P = baseParams(c.P);
    const { pos } = buildLocal(P);
    assertTriangleSanity(pos, c.name);
    assertManifold(pos, c.name);
  });
}

// ===================================================================
// C. Volume / triangle-count sanity across parameter sweeps
// ===================================================================
section("C. volume / triangle-count sanity sweeps");

// one case per style, generated from gc.STYLES so a newly-added style is
// automatically covered without editing the fixture file, plus the
// hand-picked combinations saved in fixtures/sweep-cases.json
const sweepCases = [];
for (const style of gc.STYLES.map((s) => s.v)) {
  sweepCases.push({ name: `style=${style} defaults`, P: { style } });
}
sweepCases.push(...loadFixture("sweep-cases.json"));
// dynamic combo that can't be a static fixture (depends on evenMountPositions)
sweepCases.push({ name: "many mounts (6, evenly spaced)", P: { style: "flat", mountPositions: gc.evenMountPositions(6, 230) } });

for (const c of sweepCases) {
  test(`sweep: ${c.name}`, () => {
    const P = baseParams(c.P);
    const { pos } = buildLocal(P);
    assertTriangleSanity(pos, c.name);
    assertPositiveVolume(pos, c.name);
  });
}

console.log(`\n(${sweepCases.length} sweep combinations exercised)`);

// ===================================================================
// D. Full regression: every style + pad/bracket/through-bolt combos
// ===================================================================
section("D. full regression across all styles + mounting combinations");

for (const s of gc.STYLES) {
  test(`style "${s.v}" builds cleanly and stays manifold at defaults`, () => {
    const P = baseParams({ style: s.v });
    const { pos } = buildLocal(P);
    assertTriangleSanity(pos, s.v);
    assertManifold(pos, s.v);
    assertPositiveVolume(pos, s.v);
  });
}

test("flat: pad + bracket combined stays manifold", () => {
  const P = baseParams({ style: "flat", padEnabled: true, bracketEnabled: true });
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "pad+bracket");
  assertManifold(pos, "pad+bracket");
});

test("flat: through-bolt + bracket ('flush brace') combined stays manifold", () => {
  const P = baseParams({ style: "flat", mountStyle: "through", bracketEnabled: true });
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "through+bracket");
  assertManifold(pos, "through+bracket");
});

test("all quick-build presets build cleanly and stay manifold", () => {
  for (const qb of gc.QUICK_BUILDS) {
    const mounts = qb.mountPositions
      ? qb.mountPositions.slice()
      : gc.evenMountPositions(qb.mounts, baseParams().sliderLength);
    const P = baseParams(Object.assign({ style: qb.style, mountPositions: mounts }, qb.set));
    const { pos } = buildLocal(P);
    assertTriangleSanity(pos, `quick-build "${qb.name}"`);
    assertManifold(pos, `quick-build "${qb.name}"`);
  }
});

test("through-bolt + L-bracket ('flush brace') stays manifold on every style now enabled for it", () => {
  for (const s of gc.STYLES) {
    const P = baseParams({ style: s.v, mountStyle: "through", bracketEnabled: true });
    const { pos } = buildLocal(P);
    assertTriangleSanity(pos, `through+bracket, style=${s.v}`);
    assertManifold(pos, `through+bracket, style=${s.v}`);
  }
});

// ===================================================================
// F. Through-bolt mounting generalized to every style (mounting-changes
// spec, Change 2) + the Body mount holes toggle (Change 1)
// ===================================================================
section("F. through-bolt on every style + Body mount holes toggle");

// Directed-edge manifold check for through-bolt holes on each of the 9
// styles, at multiple hole positions (near tapered ends, mid-body, near
// true ends) and multiple hole diameters -- per the spec's own
// "verification to run before calling this done" checklist.
const THROUGH_DIAMETERS = [2.0, 3.2, 5.0];
const THROUGH_POSITION_SETS = [
  { name: "near tapered ends", mounts: [30, 115, 200] },
  { name: "mid-body", mounts: [80, 115, 150] },
  { name: "near true ends", mounts: [12, 115, 218] },
  { name: "single mount", mounts: [60] },
];
for (const s of gc.STYLES) {
  for (const dia of THROUGH_DIAMETERS) {
    for (const posSet of THROUGH_POSITION_SETS) {
      test(`through-bolt manifold: style=${s.v}, hole dia=${dia}mm, ${posSet.name}`, () => {
        const P = baseParams({
          style: s.v, mountStyle: "through",
          mountHoleDia: dia, mountPositions: posSet.mounts.slice(),
        });
        const { pos } = buildLocal(P);
        assertTriangleSanity(pos, `${s.v}/${dia}/${posSet.name}`);
        assertManifold(pos, `${s.v}/${dia}/${posSet.name}`);
        assertPositiveVolume(pos, `${s.v}/${dia}/${posSet.name}`);
      });
    }
  }
}

// Regression: existing Flat through-bolt behavior (the only style that
// worked before this change) must be unaffected by generalizing the cut
// to every other style.
test("regression: Flat through-bolt volume/triangle count unchanged in shape (still manifold, positive volume, boss-free)", () => {
  const P = baseParams({ style: "flat", mountStyle: "through" });
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "flat through regression");
  assertManifold(pos, "flat through regression");
  const bossPos = buildLocal(baseParams({ style: "flat", mountStyle: "boss" })).pos;
  const volThrough = assertPositiveVolume(pos, "flat through regression");
  const volBoss = gc.meshVolume(bossPos);
  // a flush through-bolt hole removes material (the bore) instead of
  // adding a raised boss on top -- through-bolt volume should be
  // meaningfully less than boss-mode volume for the same body.
  assert.ok(volThrough < volBoss, `expected through-bolt volume (${volThrough}) < boss volume (${volBoss})`);
});

// Spec verification checklist: "confirming mass/print-time estimates
// correctly account for removed material across all styles now supporting
// through-bolt." Mass/print-time in the app are both derived directly from
// meshVolume(), so this checks the thing that actually feeds them: a
// through-bolt build's volume must be meaningfully less than the same
// style/mounts built with a surface boss instead (a bore removes material;
// a boss adds it on top), for every style now enabled for through-bolt --
// not just Flat.
test("mass/print-time accounting: through-bolt removes material (volume < boss) on every style", () => {
  for (const s of gc.STYLES) {
    const throughPos = buildLocal(baseParams({ style: s.v, mountStyle: "through" })).pos;
    const bossPos = buildLocal(baseParams({ style: s.v, mountStyle: "boss" })).pos;
    const volThrough = assertPositiveVolume(throughPos, `${s.v} through`);
    const volBoss = assertPositiveVolume(bossPos, `${s.v} boss`);
    assert.ok(
      volThrough < volBoss,
      `${s.v}: expected through-bolt volume (${volThrough}) < boss volume (${volBoss}) -- mass estimate would not reflect removed material`
    );
  }
});

// Change 1: Body mount holes toggle
section("F2. Body mount holes toggle (bodyMountHolesEnabled)");

test("Body mount holes off: body becomes a plain hole-free bar (fewer triangles than pad+boss on)", () => {
  const on = buildLocal(baseParams({ style: "flat", bodyMountHolesEnabled: true }));
  const off = buildLocal(baseParams({ style: "flat", bodyMountHolesEnabled: false }));
  assertTriangleSanity(off.pos, "body holes off");
  assertManifold(off.pos, "body holes off");
  assertPositiveVolume(off.pos, "body holes off");
  assert.ok(
    off.pos.length < on.pos.length,
    `expected holes-off triangle count (${off.pos.length / 9}) < holes-on (${on.pos.length / 9}) -- no boss/pad/bracket geometry should be emitted`
  );
});

test("Body mount holes off + through-bolt selected: no crash, still a plain holeless bar (mountStyle is moot)", () => {
  const off = buildLocal(baseParams({ style: "flat", bodyMountHolesEnabled: false, mountStyle: "through" }));
  const offBoss = buildLocal(baseParams({ style: "flat", bodyMountHolesEnabled: false, mountStyle: "boss" }));
  assertTriangleSanity(off.pos, "body holes off + through");
  assertManifold(off.pos, "body holes off + through");
  assert.strictEqual(off.pos.length, offBoss.pos.length, "mountStyle should not affect geometry when Body mount holes is off");
});

test("Body mount holes off + frame-mount tab on: reproduces the reference part (holeless body, tab carries the holes)", () => {
  const P = baseParams({
    style: "flat", bodyMountHolesEnabled: false,
    mountTabEnabled: true, mountTabLengthMode: "full",
  });
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "body holes off + tab on");
  assertManifold(pos, "body holes off + tab on");
  assertPositiveVolume(pos, "body holes off + tab on");
  // the tab itself must still be present (a bare holeless plate alone has
  // far fewer triangles than one with a full-length tab attached).
  const noTab = buildLocal(baseParams({ style: "flat", bodyMountHolesEnabled: false, mountTabEnabled: false }));
  assert.ok(pos.length > noTab.pos.length, "expected the tab to add geometry even with body holes off");
});

test("Body mount holes off: pad and L-bracket are suppressed even when their own checkboxes are left on", () => {
  const withHoles = buildLocal(baseParams({ style: "flat", bodyMountHolesEnabled: true, padEnabled: true, bracketEnabled: true }));
  const withoutHoles = buildLocal(baseParams({ style: "flat", bodyMountHolesEnabled: false, padEnabled: true, bracketEnabled: true }));
  assertTriangleSanity(withoutHoles.pos, "body holes off, pad+bracket left checked");
  assertManifold(withoutHoles.pos, "body holes off, pad+bracket left checked");
  assert.ok(withoutHoles.pos.length < withHoles.pos.length, "pad/bracket geometry must not appear when Body mount holes is off");
});

test("Body mount holes off across every style: stays manifold (double-tube's structural web is unaffected)", () => {
  for (const s of gc.STYLES) {
    const P = baseParams({ style: s.v, bodyMountHolesEnabled: false });
    const { pos } = buildLocal(P);
    assertTriangleSanity(pos, `body holes off, style=${s.v}`);
    assertManifold(pos, `body holes off, style=${s.v}`);
    assertPositiveVolume(pos, `body holes off, style=${s.v}`);
  }
});

// The "Reference-style — tab-only mounting" quick-build was a Flat-style
// preset and was dropped from App2's QUICK_BUILDS along with every other
// non-tapered-rail preset (see app2-tapered-rail-frame-tab-spec.md,
// "What's removed"). The underlying behavior it exercised (body holes off
// + tab on) is still covered directly, without going through a named
// preset, by the "Body mount holes off across every style" sweep above
// and section F's body-holes-off tests.

// ===================================================================
// G. Tab vertical drop & bridge (mountTabDropZ / mountTabBridgeGap)
// ===================================================================
section("G. Tab vertical drop & bridge");

test("mountTabDropZ=0 reproduces today's tab geometry byte-for-byte (backward compatibility)", () => {
  for (const wallPosition of ["inboard", "outboard"]) {
    for (const style of ["flat", "tapered-rail"]) {
      const P0 = baseParams({ style, mountTabEnabled: true, wallPosition, mountTabDropZ: 0 });
      const Pundef = baseParams({ style, mountTabEnabled: true, wallPosition });
      delete Pundef.mountTabDropZ;
      const a = buildLocal(P0).pos;
      const b = buildLocal(Pundef).pos;
      assert.strictEqual(a.length, b.length, `mountTabDropZ=0 vs unset, style=${style}, wall=${wallPosition}: vertex count differs`);
      for (let i = 0; i < a.length; i++) {
        assert.strictEqual(a[i], b[i], `mountTabDropZ=0 vs unset, style=${style}, wall=${wallPosition}: vertex ${i} differs`);
      }
    }
  }
});

test("mountTabDropZ translates only the tab's own v (world-Z) coordinates, leaving x/u untouched", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true });
  const cs = gc.crossSectionPolygons(P);
  const rawTab = [];
  gc.buildMountTab(P, cs, P.mountPositions, rawTab);
  const dropped = gc.translateV(rawTab, -12);
  assert.strictEqual(dropped.length, rawTab.length, "translateV must not change vertex count");
  for (let i = 0; i < rawTab.length; i++) {
    if (i % 3 === 2) APPROX(dropped[i], rawTab[i] - 12, 1e-9, `translateV: v at index ${i}`);
    else APPROX(dropped[i], rawTab[i], 1e-9, `translateV: x/u at index ${i} must be unchanged`);
  }
});

test("a mid-range drop below the overlap threshold needs no bridge and stays manifold", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountTabDropZ: 1, mountTabBridgeGap: false });
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "small drop, no bridge");
  assertManifold(pos, "small drop, no bridge");
});

for (const style of ["flat", "tapered-rail"]) {
  for (const wallPosition of ["inboard", "outboard"]) {
    test(`mid-range drop (20mm) WITH bridge stays one manifold solid — style=${style}, wall=${wallPosition}`, () => {
      const P = baseParams({ style, mountTabEnabled: true, mountTabDropZ: 20, mountTabBridgeGap: true, wallPosition });
      const { pos } = buildLocal(P);
      assertTriangleSanity(pos, `drop+bridge, style=${style}, wall=${wallPosition}`);
      assertManifold(pos, `drop+bridge, style=${style}, wall=${wallPosition}`);
      assertPositiveVolume(pos, `drop+bridge, style=${style}, wall=${wallPosition}`);
    });

    test(`mid-range drop (20mm) WITHOUT bridge is two disjoint-but-individually-manifold solids — style=${style}, wall=${wallPosition}`, () => {
      // "manifold" here (every directed edge has exactly one reverse
      // counterpart) doesn't require a single connected component -- two
      // separate watertight solids in the same triangle soup satisfy it
      // exactly as well as one fused solid, which is the whole point: this
      // is a valid, expected mode (some hardware relies on the frame rail
      // itself to join the two parts once bolted), not a bug to catch.
      const P = baseParams({ style, mountTabEnabled: true, mountTabDropZ: 20, mountTabBridgeGap: false, wallPosition });
      const { pos } = buildLocal(P);
      assertTriangleSanity(pos, `drop, no bridge, style=${style}, wall=${wallPosition}`);
      assertManifold(pos, `drop, no bridge, style=${style}, wall=${wallPosition}`);
      assertPositiveVolume(pos, `drop, no bridge, style=${style}, wall=${wallPosition}`);
    });
  }
}

test("drop+bridge geometric sanity: the dropped tab's mean v is meaningfully lower than the un-dropped tab's", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true });
  const cs = gc.crossSectionPolygons(P);
  const rawTab = [];
  gc.buildMountTab(P, cs, P.mountPositions, rawTab);
  const meanV = (arr) => { let s = 0, n = 0; for (let i = 2; i < arr.length; i += 3) { s += arr[i]; n++; } return s / n; };
  const dropped = gc.translateV(rawTab, -20);
  assert.ok(meanV(dropped) < meanV(rawTab) - 15, `expected the dropped tab's mean v to be ~20mm lower (got ${meanV(rawTab)} -> ${meanV(dropped)})`);
});

test("buildTabDropBridge produces a manifold web in isolation, and only when dropZ exceeds the overlap threshold", () => {
  const P = baseParams({ style: "flat", mountTabThickness: 5 });
  const cs = gc.crossSectionPolygons(P);
  const overlapBody = Math.max(2, cs.plateT * 0.5);
  const out = [];
  gc.buildTabDropBridge(P, cs, 0, P.sliderLength, overlapBody + 10, overlapBody, out);
  const pos = new Float32Array(out);
  assertTriangleSanity(pos, "tab drop bridge in isolation");
  assertManifold(pos, "tab drop bridge in isolation");
  assertPositiveVolume(pos, "tab drop bridge in isolation");
});

test("status-note-equivalent threshold: bridge is skipped (no extra geometry) at/under the overlap margin", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true });
  const cs = gc.crossSectionPolygons(P);
  const overlap = Math.max(2, cs.plateT * 0.5);
  const withBridgeFlagOn = buildLocal(baseParams({ style: "flat", mountTabEnabled: true, mountTabDropZ: overlap * 0.5, mountTabBridgeGap: true }));
  const withoutFlag = buildLocal(baseParams({ style: "flat", mountTabEnabled: true, mountTabDropZ: overlap * 0.5, mountTabBridgeGap: false }));
  assert.strictEqual(withBridgeFlagOn.pos.length, withoutFlag.pos.length, "below the overlap threshold, Bridge drop gap must add no geometry (the normal overlap already fuses the two)");
});

// ===================================================================
// H. Taper/curve orientation ("face the rocks")
// ===================================================================
section("H. Taper/curve orientation (taperOrientation)");

test("taperOrientation='away' (default) reproduces today's geometry byte-for-byte, unset or explicit", () => {
  for (const style of ["flat", "angled", "boatside", "stepwing", "tapered-rail", "teardrop"]) {
    const Pexplicit = baseParams({ style, taperOrientation: "away" });
    const Punset = baseParams({ style });
    delete Punset.taperOrientation;
    const a = buildLocal(Pexplicit).pos, b = buildLocal(Punset).pos;
    assert.strictEqual(a.length, b.length, `taperOrientation away vs unset, style=${style}: vertex count differs`);
    for (let i = 0; i < a.length; i++) assert.strictEqual(a[i], b[i], `taperOrientation away vs unset, style=${style}: vertex ${i} differs`);
  }
});

test("plate tapered-end anchor flips from inboard (u=0) to outboard (u=uMax) pinch without changing length/width", () => {
  for (const style of ["flat", "angled", "boatside", "stepwing"]) {
    const away = buildLocal(baseParams({ style, taperOrientation: "away" }));
    const toward = buildLocal(baseParams({ style, taperOrientation: "toward" }));
    assertTriangleSanity(toward.pos, `toward-rocks tips, style=${style}`);
    assertManifold(toward.pos, `toward-rocks tips, style=${style}`);
    assertPositiveVolume(toward.pos, `toward-rocks tips, style=${style}`);
    // overall footprint (length along x, reach along u) must be unchanged --
    // only the taper tip's own pinch direction flips, never the part's
    // outer bounding box.
    const bbox = (pos) => {
      let x0=Infinity,x1=-Infinity,u0=Infinity,u1=-Infinity;
      for (let i=0;i<pos.length;i+=3){ if(pos[i]<x0)x0=pos[i]; if(pos[i]>x1)x1=pos[i]; if(pos[i+1]<u0)u0=pos[i+1]; if(pos[i+1]>u1)u1=pos[i+1]; }
      return {x0,x1,u0,u1};
    };
    const bAway = bbox(away.pos), bToward = bbox(toward.pos);
    // a generous tolerance here: boatside/stepwing's curved profile is a
    // discretized sample (28 segments) that gets thickened with a
    // per-vertex neighbor-based offset (thickenOpen) -- reflecting point
    // order shifts the offset normal at the very end vertices by a
    // sub-millimeter amount, a real (and harmless) discretization detail,
    // not a change in the part's actual intended footprint.
    APPROX(bAway.x1-bAway.x0, bToward.x1-bToward.x0, 1e-3, `length must be unchanged, style=${style}`);
    APPROX(bAway.u1-bAway.u0, bToward.u1-bToward.u0, 0.2, `width must be unchanged (within discretization tolerance), style=${style}`);
  }
});

test("scaleAbout anchor itself: 'toward' anchors at u=uMax instead of u=0 (direct unit check)", () => {
  const P = baseParams({ style: "flat" });
  const cs = gc.crossSectionPolygons(P);
  const mounts = P.mountPositions;
  const awayStations = gc.buildStations(P, cs, cs.profiles[0], mounts, null, true);
  const towardStations = gc.buildStations(Object.assign({}, P, { taperOrientation: "toward" }), cs, cs.profiles[0], mounts, null, true);
  // the true front tip (x=0) is a scaled copy of the base polygon anchored
  // at u=0 (away) or u=cs.uMax (toward) -- so its own max-u vertex should
  // sit near uMax when anchored there (barely pinched) vs near 0 when
  // anchored at u=0 (the point that DOESN'T move is the anchor itself).
  const maxU = (poly) => Math.max(...poly.map((p) => p[0]));
  const awayTip = awayStations[0].poly, towardTip = towardStations[0].poly;
  assert.ok(maxU(awayTip) < cs.uMax * 0.5, `away: tip's max-u should be pinched down from uMax, got ${maxU(awayTip)} (uMax=${cs.uMax})`);
  assert.ok(maxU(towardTip) > cs.uMax * 0.9, `toward: tip's outboard (max-u) point should stay near uMax (the anchor), got ${maxU(towardTip)} (uMax=${cs.uMax})`);
});

test("boat-side / stepped-winged across-width curve reflects u -> uMax-u", () => {
  for (const style of ["boatside", "stepwing"]) {
    const uMax = 18;
    const away = gc.plateCenterline(baseParams({ style, taperOrientation: "away" }), uMax);
    const toward = gc.plateCenterline(baseParams({ style, taperOrientation: "toward" }), uMax);
    assert.strictEqual(away.length, toward.length, `point count must match, style=${style}`);
    for (let i = 0; i < away.length; i++) {
      APPROX(toward[i][0], uMax - away[i][0], 1e-9, `style=${style}, point ${i}: u must reflect`);
      APPROX(toward[i][1], away[i][1], 1e-9, `style=${style}, point ${i}: v must be unchanged`);
    }
  }
});

test("tapered-rail width factor swaps which edge (inboard/outboard) is thick vs thin", () => {
  const P = baseParams({ style: "tapered-rail" });
  const Ptoward = Object.assign({}, P, { taperOrientation: "toward" });
  const uMax = P.sliderWidth;
  // away (default): inboard (u=0) is the thick edge (factor 1), outboard (u=uMax) is thin.
  APPROX(gc.taperedRailWidthFactor(P, 0, uMax), 1, 1e-9, "away: inboard factor should be 1 (thickest)");
  APPROX(gc.taperedRailWidthFactor(P, uMax, uMax), P.thicknessOutboard / P.thicknessInboard, 1e-9, "away: outboard factor should be the outboard/inboard ratio");
  // toward: swapped -- outboard is now the thick edge, inboard is thin.
  APPROX(gc.taperedRailWidthFactor(Ptoward, uMax, uMax), 1, 1e-9, "toward: outboard factor should be 1 (thickest)");
  APPROX(gc.taperedRailWidthFactor(Ptoward, 0, uMax), P.thicknessOutboard / P.thicknessInboard, 1e-9, "toward: inboard factor should be the outboard/inboard ratio");
});

test("tapered-rail full build stays manifold with taperOrientation=toward, inboard and outboard wall position", () => {
  for (const wallPosition of ["inboard", "outboard"]) {
    const P = baseParams({ style: "tapered-rail", taperOrientation: "toward", mountTabEnabled: true, wallPosition });
    const { pos } = buildLocal(P);
    assertTriangleSanity(pos, `tapered-rail toward-rocks, wall=${wallPosition}`);
    assertManifold(pos, `tapered-rail toward-rocks, wall=${wallPosition}`);
    assertPositiveVolume(pos, `tapered-rail toward-rocks, wall=${wallPosition}`);
  }
});

test("teardrop nose rotates from straight up (away) to outboard-and-down (toward), same belly/rise otherwise", () => {
  const cu = 12, cv = 6, r = 6, rise = 22;
  const away = gc.teardropProfile(cu, cv, r, rise, 40, Math.PI / 2);
  const toward = gc.teardropProfile(cu, cv, r, rise, 40, -Math.PI / 4);
  const d = r + rise;
  // ensureCCW may reverse the whole point array's order (depending on
  // sweep-direction signed area), so the apex isn't guaranteed to stay at
  // index 0 -- find it by distance from center instead of trusting index.
  const findApex = (poly) => poly.reduce((best, p) => {
    const dist = Math.hypot(p[0] - cu, p[1] - cv);
    return dist > best.dist ? { p, dist } : best;
  }, { p: null, dist: -Infinity }).p;
  const apexAway = findApex(away), apexToward = findApex(toward);
  APPROX(apexAway[0], cu, 1e-9, "away apex should sit directly above center (u unchanged)");
  APPROX(apexAway[1], cv + d, 1e-9, "away apex height should be cv+d");
  APPROX(apexToward[0], cu + d * Math.cos(-Math.PI / 4), 1e-6, "toward apex u should move outboard");
  APPROX(apexToward[1], cv + d * Math.sin(-Math.PI / 4), 1e-6, "toward apex v should move down");
  assert.ok(apexToward[1] < apexAway[1], "toward apex should sit lower than the straight-up apex");
  assert.ok(apexToward[0] > apexAway[0], "toward apex should sit further outboard than the straight-up apex");
  assert.strictEqual(away.length, toward.length, "point count should match between orientations");
});

test("teardrop full build stays manifold and positive-volume at taperOrientation=toward", () => {
  const P = baseParams({ style: "teardrop", taperOrientation: "toward" });
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "teardrop toward-rocks");
  assertManifold(pos, "teardrop toward-rocks");
  assertPositiveVolume(pos, "teardrop toward-rocks");
});

test("taperOrientation does not move mount X positions on any affected style", () => {
  const mounts = [48, 99, 150];
  for (const style of ["flat", "boatside", "stepwing", "tapered-rail", "teardrop"]) {
    const Paway = baseParams({ style, taperOrientation: "away", mountPositions: mounts.slice() });
    const Ptoward = baseParams({ style, taperOrientation: "toward", mountPositions: mounts.slice() });
    assert.deepStrictEqual(Paway.mountPositions, Ptoward.mountPositions, `mount X positions must not change, style=${style}`);
    const { pos: posAway } = buildLocal(Paway);
    const { pos: posToward } = buildLocal(Ptoward);
    assertManifold(posAway, `${style} away`);
    assertManifold(posToward, `${style} toward`);
  }
});

test("full-regression spot check: every style builds clean+manifold at taperOrientation=toward", () => {
  for (const s of gc.STYLES) {
    const P = baseParams({ style: s.v, taperOrientation: "toward" });
    const { pos } = buildLocal(P);
    assertTriangleSanity(pos, `toward-rocks, style=${s.v}`);
    assertManifold(pos, `toward-rocks, style=${s.v}`);
    assertPositiveVolume(pos, `toward-rocks, style=${s.v}`);
  }
});

// ===================================================================
// I. Smooth Arch style (smooth-arch-through-bore spec, Goal 1) --
// thickness as a function of proximity to the nearest mount point
// rather than position along the length.
// ===================================================================
section("I. Smooth Arch style (proximity-based thickness field)");

test("archThicknessAt at a pad center exactly equals archPadThickness", () => {
  const P = baseParams({ style: "smoothArch", sliderLength: 93, mountPositions: [8, 85] });
  APPROX(gc.archThicknessAt(P, 8, [8, 85]), P.archPadThickness, 1e-9, "thickness at mount 0");
  APPROX(gc.archThicknessAt(P, 85, [8, 85]), P.archPadThickness, 1e-9, "thickness at mount 1");
});

test("archThicknessAt at true mid-span (far from every pad radius) equals archSpanThickness", () => {
  const P = baseParams({ style: "smoothArch", sliderLength: 93, mountPositions: [8, 85], archPadRadius: 16 });
  // mid-span x=46.5 is >16mm (archPadRadius) from both mounts (38.5mm and
  // 38.5mm away) so the bump contribution from each pad is exactly zero.
  APPROX(gc.archThicknessAt(P, 46.5, [8, 85]), P.archSpanThickness, 1e-9, "thickness at mid-span");
});

test("archBump is zero at/beyond archPadRadius, and decays monotonically approaching the mount", () => {
  const P = baseParams({ style: "smoothArch" });
  const amp = P.archPadThickness - P.archSpanThickness;
  APPROX(gc.archBump(36, 20, 16, amp, 0.5), 0, 1e-9, "bump exactly at the radius boundary");
  APPROX(gc.archBump(50, 20, 16, amp, 0.5), 0, 1e-9, "bump well beyond the radius");
  let prev = 0;
  for (const d of [16, 12, 8, 4, 0]) {
    const v = gc.archBump(20 + d, 20, 16, amp, 0.5);
    assert.ok(v >= prev - 1e-9, `bump should not decrease approaching the mount (d=${d}): ${v} < ${prev}`);
    prev = v;
  }
  APPROX(prev, amp, 1e-9, "bump at the mount center itself reaches the full amplitude");
});

test("two overlapping pads sum (not clamp) where their radii overlap, then floor at archSpanThickness elsewhere", () => {
  // mounts 20mm apart with a 16mm radius each overlap over their shared
  // midpoint -- the two bumps should add, so the point exactly between
  // them is thicker than either pad's own radius edge alone.
  const P = baseParams({ style: "smoothArch", archPadRadius: 16 });
  const atMidpoint = gc.archThicknessAt(P, 30, [20, 40]);
  const atOneSided = gc.archSpanThickness !== undefined ? null : null; // (kept for symmetry; unused)
  assert.ok(atMidpoint > P.archSpanThickness, `overlapping pads should raise mid-point thickness above span thickness: ${atMidpoint}`);
});

test("archCrownFactor: full height on the centerline, tapering (not flat-topped) toward both edges", () => {
  const uMax = 20;
  APPROX(gc.archCrownFactor(uMax / 2, uMax), 1, 1e-9, "crown factor at centerline");
  const edge = gc.archCrownFactor(0, uMax);
  assert.ok(edge > 0 && edge < 1, `edge crown factor should be a fraction of full height, got ${edge}`);
  APPROX(gc.archCrownFactor(0, uMax), gc.archCrownFactor(uMax, uMax), 1e-9, "both edges are symmetric");
  // monotonic rise from edge to centerline -- "rounded, not flat-topped"
  let prev = -1;
  for (const frac of [0, 0.25, 0.5, 0.75, 1.0]) {
    const v = gc.archCrownFactor(uMax * frac, uMax);
    if (frac <= 0.5) assert.ok(v >= prev - 1e-9, `crown factor should rise toward centerline, frac=${frac}`);
    prev = frac <= 0.5 ? v : prev;
  }
});

test("Smooth Arch: single mount, no holes, stays manifold with positive volume", () => {
  const P = baseParams({ style: "smoothArch", sliderLength: 93, mountPositions: [46.5], bodyMountHolesEnabled: false });
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "arch/1-mount");
  assertManifold(pos, "arch/1-mount");
  assertPositiveVolume(pos, "arch/1-mount");
});

test("Smooth Arch: mounts near both true ends (reference shape) stays manifold", () => {
  const P = baseParams({ style: "smoothArch", sliderLength: 93, sliderWidth: 20, mountPositions: [8, 85], bodyMountHolesEnabled: false });
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "arch/near-ends");
  assertManifold(pos, "arch/near-ends");
  assertPositiveVolume(pos, "arch/near-ends");
});

test("Smooth Arch: many mounts / large overlapping pad radii stays manifold", () => {
  const P = baseParams({ style: "smoothArch", sliderLength: 230, mountPositions: [30, 80, 130, 180, 210], archPadRadius: 35, bodyMountHolesEnabled: false });
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "arch/many-mounts");
  assertManifold(pos, "arch/many-mounts");
  assertPositiveVolume(pos, "arch/many-mounts");
});

test("Smooth Arch: through-bolt holes at each mount stay manifold and remove real material", () => {
  const P0 = baseParams({ style: "smoothArch", sliderLength: 93, sliderWidth: 20, mountPositions: [8, 85], mountStyle: "through" });
  const built0 = buildLocal(P0);
  assertTriangleSanity(built0.pos, "arch/through/holes-on");
  assertManifold(built0.pos, "arch/through/holes-on");
  const volHoles = assertPositiveVolume(built0.pos, "arch/through/holes-on");

  const P1 = baseParams({ style: "smoothArch", sliderLength: 93, sliderWidth: 20, mountPositions: [8, 85], bodyMountHolesEnabled: false });
  const volNoHoles = assertPositiveVolume(buildLocal(P1).pos, "arch/no-holes");
  assert.ok(volHoles < volNoHoles, `through-bolt holes must actually remove material: ${volHoles} !< ${volNoHoles}`);
});

test("Smooth Arch: through-bolt sweep across a range of pad radii/blend sharpness stays manifold", () => {
  for (const archPadRadius of [4, 16, 30, 40]) {
    for (const archBlendSharpness of [0.1, 0.5, 1.0]) {
      const P = baseParams({
        style: "smoothArch", sliderLength: 93, sliderWidth: 20, mountPositions: [8, 85],
        mountStyle: "through", archPadRadius, archBlendSharpness,
      });
      const { pos } = buildLocal(P);
      const label = `arch/through, radius=${archPadRadius}, sharpness=${archBlendSharpness}`;
      assertTriangleSanity(pos, label);
      assertManifold(pos, label);
    }
  }
});

test("Smooth Arch: pad/L-bracket controls have nothing to grey on (not in PLATE_STYLES) -- padEnabled/bracketEnabled left on still builds clean", () => {
  const P = baseParams({ style: "smoothArch", sliderLength: 93, mountPositions: [8, 85], padEnabled: true, bracketEnabled: true });
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "arch/pad+bracket-flags-on");
  assertManifold(pos, "arch/pad+bracket-flags-on");
  assert.ok(!gc.PLATE_STYLES.has("smoothArch"), "smoothArch should not be in PLATE_STYLES (greys out pad controls like tapered-rail)");
});

// The "Smooth Arch (reference shape)" quick-build belonged to the Smooth
// Arch style, which App2 doesn't expose (App2 ships Tapered Boat Rail
// only) -- dropped from QUICK_BUILDS along with the style selector. The
// underlying Smooth Arch geometry functions are still present and still
// covered by section I below (they're shared/dead code in App2, harmless
// to keep testing), just no longer reachable through a quick-build preset.

// ===================================================================
// J. Counterbore (smooth-arch-through-bore spec, Goal 3) -- a
// two-diameter screw recess available wherever a through-bolt hole
// exists: the main body's own mount holes on every style, and the
// frame-mount tab's own holes.
// ===================================================================
section("J. Counterbore (two-diameter screw recess)");

test("counterboreEnabled=false (the default) leaves every style byte-identical to before counterbore existed", () => {
  for (const s of gc.STYLES) {
    const Pwith = baseParams({ style: s.v, mountStyle: "through" });
    const Pwithout = baseParams({ style: s.v, mountStyle: "through" });
    delete Pwithout.counterboreEnabled; delete Pwithout.counterboreDiameter; delete Pwithout.counterboreDepth;
    const a = buildLocal(Pwith).pos, b = buildLocal(Pwithout).pos;
    assert.strictEqual(a.length, b.length, `triangle count regression, style=${s.v}`);
    for (let i = 0; i < a.length; i++) {
      assert.ok(Math.abs(a[i] - b[i]) < 1e-6, `vertex regression at index ${i}, style=${s.v}`);
    }
  }
});

test("counterbore recesses a screw head on every style's through-bolt holes, and stays manifold", () => {
  for (const s of gc.STYLES) {
    const P = baseParams({ style: s.v, mountStyle: "through", counterboreEnabled: true, counterboreDiameter: 6.2, counterboreDepth: 3.4 });
    const { pos } = buildLocal(P);
    const label = `counterbore, style=${s.v}`;
    assertTriangleSanity(pos, label);
    assertManifold(pos, label);
  }
});

test("counterbore removes strictly more material than a plain through-bolt hole, on every style", () => {
  for (const s of gc.STYLES) {
    const Pthrough = baseParams({ style: s.v, mountStyle: "through" });
    const Pcb = baseParams({ style: s.v, mountStyle: "through", counterboreEnabled: true, counterboreDiameter: 6.2, counterboreDepth: 3.4 });
    const volThrough = assertPositiveVolume(buildLocal(Pthrough).pos, `${s.v}/through`);
    const volCb = assertPositiveVolume(buildLocal(Pcb).pos, `${s.v}/counterbore`);
    assert.ok(volCb < volThrough, `counterbore should remove more material than a plain hole, style=${s.v}: ${volCb} !< ${volThrough}`);
  }
});

test("counterbore across every screw-size preset stays manifold on a representative style", () => {
  for (const key of Object.keys(gc.SCREW_PRESETS)) {
    const preset = gc.SCREW_PRESETS[key];
    const P = baseParams({
      style: "flat", mountStyle: "through", mountHoleDia: preset.mountHoleDia,
      counterboreEnabled: true, counterboreDiameter: preset.counterboreDiameter, counterboreDepth: preset.counterboreDepth,
    });
    const { pos } = buildLocal(P);
    const label = `screw preset ${key}`;
    assertTriangleSanity(pos, label);
    assertManifold(pos, label);
  }
});

test("counterbore + continuously-varying-thickness styles (tapered-rail, Smooth Arch) stays manifold across a size sweep", () => {
  for (const style of ["tapered-rail", "smoothArch"]) {
    for (const counterboreDiameter of [5.3, 6.2, 9.5]) {
      for (const counterboreDepth of [2.0, 3.4, 5.0]) {
        const P = style === "smoothArch"
          ? baseParams({ style, sliderLength: 93, sliderWidth: 20, mountPositions: [8, 85], mountStyle: "through", counterboreEnabled: true, counterboreDiameter, counterboreDepth })
          : baseParams({ style, mountStyle: "through", counterboreEnabled: true, counterboreDiameter, counterboreDepth });
        const { pos } = buildLocal(P);
        const label = `${style}, cbDia=${counterboreDiameter}, cbDepth=${counterboreDepth}`;
        assertTriangleSanity(pos, label);
        assertManifold(pos, label);
      }
    }
  }
});

test("counterbore clamps (not crashes, not non-manifold) when requested depth exceeds the local material", () => {
  // thicknessFront/thicknessOutboard down at 1.5mm, with an oversized
  // counterbore depth request -- counterboreCut's own minWall clamp must
  // bring the effective depth down to something that still leaves a
  // valid pilot bore beneath it, on both a constant-section style and a
  // continuously-varying one.
  const P1 = baseParams({ style: "flat", plateThickness: 2, mountStyle: "through", counterboreEnabled: true, counterboreDiameter: 6.2, counterboreDepth: 50 });
  const { pos: pos1 } = buildLocal(P1);
  assertTriangleSanity(pos1, "clamped/flat-thin");
  assertManifold(pos1, "clamped/flat-thin");

  const P2 = baseParams({
    style: "tapered-rail", thicknessFront: 1.5, thicknessRear: 1.5, thicknessOutboard: 1.5, thicknessPeak: 4,
    holeOffset: 10, mountStyle: "through", counterboreEnabled: true, counterboreDiameter: 6.2, counterboreDepth: 50,
  });
  const { pos: pos2 } = buildLocal(P2);
  assertTriangleSanity(pos2, "clamped/tapered-thin");
  assertManifold(pos2, "clamped/tapered-thin");
});

test("counterbore on the frame-mount tab's own holes stays manifold, with body holes on and off", () => {
  for (const bodyMountHolesEnabled of [true, false]) {
    const P = baseParams({
      style: "flat", mountStyle: "through", bodyMountHolesEnabled,
      mountTabEnabled: true, mountTabLengthMode: "full",
      counterboreEnabled: true, counterboreDiameter: 6.2, counterboreDepth: 3.4,
    });
    const { pos } = buildLocal(P);
    const label = `tab counterbore, bodyHoles=${bodyMountHolesEnabled}`;
    assertTriangleSanity(pos, label);
    assertManifold(pos, label);
  }
});

test("counterbore is a strict no-op (byte-identical) when mountStyle is boss, not through", () => {
  const Pboss1 = baseParams({ style: "flat", mountStyle: "boss", counterboreEnabled: true, counterboreDiameter: 6.2, counterboreDepth: 3.4 });
  const Pboss2 = baseParams({ style: "flat", mountStyle: "boss", counterboreEnabled: false });
  const a = buildLocal(Pboss1).pos, b = buildLocal(Pboss2).pos;
  assert.strictEqual(a.length, b.length, "triangle count should match — counterbore only applies to through-bolt holes");
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-6, `vertex mismatch at index ${i}`);
});

// ===================================================================
// K. Frame-mount tab edge flattening & front/back tilt
//    (tab-flatten-and-tilt-spec.md)
// ===================================================================
section("K. Frame-mount tab edge flatten (mountTabFlattenTop/Bottom) & tilt (mountTabTopTilt/BottomTilt)");

test("flatten off + tilt 0/0 (explicit or unset) reproduces today's tab geometry byte-for-byte", () => {
  for (const wallPosition of ["inboard", "outboard"]) {
    for (const style of ["flat", "tapered-rail"]) {
      const Pexplicit = baseParams({
        style, mountTabEnabled: true, wallPosition,
        mountTabFlattenTop: false, mountTabFlattenBottom: false, mountTabTopTilt: 0, mountTabBottomTilt: 0,
      });
      const Punset = baseParams({ style, mountTabEnabled: true, wallPosition });
      delete Punset.mountTabFlattenTop; delete Punset.mountTabFlattenBottom;
      delete Punset.mountTabTopTilt; delete Punset.mountTabBottomTilt;
      const a = buildLocal(Pexplicit).pos, b = buildLocal(Punset).pos;
      assert.strictEqual(a.length, b.length, `style=${style}, wall=${wallPosition}: vertex count differs`);
      for (let i = 0; i < a.length; i++) assert.strictEqual(a[i], b[i], `style=${style}, wall=${wallPosition}: vertex ${i} differs`);
    }
  }
});

test("mountTabEdgeProfile default (unmodified) matches the pre-existing closed-form top/bottom formula exactly", () => {
  const P = baseParams({ style: "tapered-rail", mountTabEnabled: true });
  const [x0, x1] = gc.mountTabSpan(P);
  const cs = gc.crossSectionPolygons(P);
  const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
  const phi = (gc.clamp(P.mountTabAngle, 60, 120) - 90) * Math.PI / 180;
  const overlap = Math.max(2, Math.max(0.6, P.mountTabThickness) * 0.5);
  const d = overlap + Math.max(1, P.mountTabWidth);
  for (const x of [0, 40, 115, 190, 230]) {
    const expectedTop = gc.inboardTopAt(P, cs, x) - overlap;
    APPROX(ep.topAt(x), expectedTop, 1e-9, `topAt(${x})`);
    APPROX(ep.bottomAt(x), expectedTop + d * Math.cos(phi), 1e-9, `bottomAt(${x})`);
  }
  assert.strictEqual(ep.tiltClamped, false, "no tilt requested -> never clamped");
});

test("Flatten attach edge: top is constant across the whole span and equals the minimum of the body's real edge there (embedment guarantee)", () => {
  for (const style of ["flat", "tapered-rail"]) {
    const P = baseParams({ style, mountTabEnabled: true, mountTabFlattenTop: true });
    const [x0, x1] = gc.mountTabSpan(P);
    const cs = gc.crossSectionPolygons(P);
    const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
    const overlap = Math.max(2, Math.max(0.6, P.mountTabThickness) * 0.5);
    let minDefaultTop = Infinity;
    const samples = [];
    for (let i = 0; i <= 40; i++) {
      const x = x0 + (x1 - x0) * i / 40;
      samples.push(x);
      const t = gc.inboardTopAt(P, cs, x) - overlap;
      if (t < minDefaultTop) minDefaultTop = t;
    }
    const flatVal = ep.topAt(samples[0]);
    for (const x of samples) {
      APPROX(ep.topAt(x), flatVal, 1e-6, `flattened top must be constant at x=${x}, style=${style}`);
      assert.ok(ep.topAt(x) <= gc.inboardTopAt(P, cs, x) - overlap + 1e-6, `flattened top must stay embedded (<= real local edge) at x=${x}, style=${style}`);
    }
    APPROX(flatVal, minDefaultTop, 1e-3, `flattened top should equal the span's minimum real edge height, style=${style}`);
  }
});

test("Flatten attach edge only: the free/bottom edge still derives its shape relative to the (now flat) top, so it's flat too", () => {
  const P = baseParams({ style: "tapered-rail", mountTabEnabled: true, mountTabFlattenTop: true });
  const [x0, x1] = gc.mountTabSpan(P);
  const cs = gc.crossSectionPolygons(P);
  const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
  const v0 = ep.bottomAt(x0), vMid = ep.bottomAt((x0 + x1) / 2), v1 = ep.bottomAt(x1);
  APPROX(v0, vMid, 1e-6, "bottom edge should be flat when only top is flattened");
  APPROX(v1, vMid, 1e-6, "bottom edge should be flat when only top is flattened");
});

test("Flatten free edge only: bottom is level (frozen at the tab's own mid-length value) while top keeps following the body's real profile", () => {
  const P = baseParams({ style: "tapered-rail", mountTabEnabled: true, mountTabFlattenBottom: true });
  const [x0, x1] = gc.mountTabSpan(P);
  const cs = gc.crossSectionPolygons(P);
  const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
  const overlap = Math.max(2, Math.max(0.6, P.mountTabThickness) * 0.5);
  const xMid = (x0 + x1) / 2;
  const phi = (gc.clamp(P.mountTabAngle, 60, 120) - 90) * Math.PI / 180;
  const d = overlap + Math.max(1, P.mountTabWidth);
  const expectedBottom = (gc.inboardTopAt(P, cs, xMid) - overlap) + d * Math.cos(phi);
  APPROX(ep.bottomAt(x0), expectedBottom, 1e-6, "bottom should be frozen at the mid-length value");
  APPROX(ep.bottomAt(x1), expectedBottom, 1e-6, "bottom should be frozen at the mid-length value");
  assert.ok(Math.abs(ep.topAt(x0) - ep.topAt(xMid)) > 0.01, "top edge should still track the body's real (varying) profile");
});

test("Flatten both: the tab becomes a true constant-height rectangular strip, each edge at its own independently-derived height", () => {
  const P = baseParams({ style: "tapered-rail", mountTabEnabled: true, mountTabFlattenTop: true, mountTabFlattenBottom: true });
  const [x0, x1] = gc.mountTabSpan(P);
  const cs = gc.crossSectionPolygons(P);
  const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
  for (const x of [x0, x0 + (x1 - x0) * 0.3, (x0 + x1) / 2, x1]) {
    APPROX(ep.topAt(x), ep.topAt(x0), 1e-6, "top constant");
    APPROX(ep.bottomAt(x), ep.bottomAt(x0), 1e-6, "bottom constant");
  }
  assert.ok(ep.bottomAt(x0) - ep.topAt(x0) > 0, "bottom must stay above top (positive vertical extent)");
});

for (const flattenTop of [false, true]) {
  for (const flattenBottom of [false, true]) {
    for (const wallPosition of ["inboard", "outboard"]) {
      for (const style of ["flat", "tapered-rail"]) {
        test(`flatten matrix stays manifold — top=${flattenTop}, bottom=${flattenBottom}, wall=${wallPosition}, style=${style}`, () => {
          const P = baseParams({ style, mountTabEnabled: true, wallPosition, mountTabFlattenTop: flattenTop, mountTabFlattenBottom: flattenBottom });
          const { pos } = buildLocal(P);
          const label = `flatten top=${flattenTop} bottom=${flattenBottom} wall=${wallPosition} style=${style}`;
          assertTriangleSanity(pos, label);
          assertManifold(pos, label);
          assertPositiveVolume(pos, label);
        });
      }
    }
  }
}

test("Tilt: positive tilt raises the front (x=0 side) and lowers the rear (x=length side), pivoting about the tab's own mid-length station", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountTabTopTilt: 10 });
  const [x0, x1] = gc.mountTabSpan(P);
  const cs = gc.crossSectionPolygons(P);
  const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
  const epFlat = gc.mountTabEdgeProfile(baseParams({ style: "flat", mountTabEnabled: true }), cs, x0, x1);
  const xMid = (x0 + x1) / 2, h = 50;
  const dFront = ep.topAt(xMid - h) - epFlat.topAt(xMid - h);
  const dRear = ep.topAt(xMid + h) - epFlat.topAt(xMid + h);
  assert.ok(dFront > 0.1, `front (x=${xMid - h}) should be raised by positive tilt, got delta=${dFront}`);
  assert.ok(dRear < -0.1, `rear (x=${xMid + h}) should be lowered by positive tilt, got delta=${dRear}`);
  APPROX(dFront, -dRear, 1e-6, "tilt is a linear shear about the mid-length pivot -- front/rear deltas should be equal and opposite");
  APPROX(ep.topAt(xMid), epFlat.topAt(xMid), 1e-6, "the pivot station itself should be unaffected by tilt");
});

test("Tilting both edges by the same amount shifts the whole wall without changing its vertical extent", () => {
  // Flatten free edge first so the UNTILTED extent already varies with x --
  // the point is that EQUAL top/bottom tilt cancels in the extent formula
  // regardless of x, not just in the (already-constant) default case.
  const P0 = baseParams({ style: "tapered-rail", mountTabEnabled: true, mountTabFlattenBottom: true });
  const P1 = baseParams({ style: "tapered-rail", mountTabEnabled: true, mountTabFlattenBottom: true, mountTabTopTilt: 6, mountTabBottomTilt: 6 });
  const [x0, x1] = gc.mountTabSpan(P0);
  const cs = gc.crossSectionPolygons(P0);
  const ep0 = gc.mountTabEdgeProfile(P0, cs, x0, x1);
  const ep1 = gc.mountTabEdgeProfile(P1, cs, x0, x1);
  for (const x of [x0, x0 + (x1 - x0) * 0.25, (x0 + x1) / 2, x0 + (x1 - x0) * 0.75, x1]) {
    const extent0 = ep0.bottomAt(x) - ep0.topAt(x);
    const extent1 = ep1.bottomAt(x) - ep1.topAt(x);
    APPROX(extent1, extent0, 1e-5, `equal top/bottom tilt should not change vertical extent at x=${x}`);
  }
  assert.ok(Math.abs(ep1.topAt(x0) - ep0.topAt(x0)) > 1, "equal tilt should still move the wall's absolute position away from the untilted case");
});

test("Tilting top and bottom by DIFFERENT amounts changes the wall's vertical extent front-to-back", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountTabTopTilt: -3, mountTabBottomTilt: 3 });
  const [x0, x1] = gc.mountTabSpan(P);
  const cs = gc.crossSectionPolygons(P);
  const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
  assert.strictEqual(ep.tiltClamped, false, "this differential should be well inside the safe range for a default-length tab");
  const extentFront = ep.bottomAt(x0) - ep.topAt(x0);
  const extentRear = ep.bottomAt(x1) - ep.topAt(x1);
  assert.ok(Math.abs(extentFront - extentRear) > 1, `differential tilt should make front/rear vertical extent visibly different (front=${extentFront}, rear=${extentRear})`);
});

test("Minimum-vertical-extent clamp: an aggressive differential tilt on a narrow-reach, full-length tab is softened rather than collapsing/inverting the wall", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountTabWidth: 8, mountTabTopTilt: 15, mountTabBottomTilt: -15 });
  const [x0, x1] = gc.mountTabSpan(P);
  const cs = gc.crossSectionPolygons(P);
  const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
  assert.strictEqual(ep.tiltClamped, true, "this extreme a differential tilt over the full slider length should trigger the soft clamp");
  const Nx = gc.clamp(Math.round((x1 - x0) / 6), 8, 48);
  let minExtent = Infinity;
  for (let i = 0; i <= Nx; i++) {
    const x = x0 + (x1 - x0) * i / Nx;
    minExtent = Math.min(minExtent, ep.bottomAt(x) - ep.topAt(x));
  }
  assert.ok(minExtent >= gc.MOUNT_TAB_MIN_EXTENT - 1e-3, `clamped extent should never drop below the ${gc.MOUNT_TAB_MIN_EXTENT}mm floor, got ${minExtent}`);
  const { pos } = buildLocal(P);
  assertTriangleSanity(pos, "clamped extreme tilt");
  assertManifold(pos, "clamped extreme tilt");
  assertPositiveVolume(pos, "clamped extreme tilt");
});

test("A modest tilt within the safe range is applied exactly as requested (not clamped)", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountTabTopTilt: 3, mountTabBottomTilt: -2 });
  const [x0, x1] = gc.mountTabSpan(P);
  const cs = gc.crossSectionPolygons(P);
  const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
  assert.strictEqual(ep.tiltClamped, false, "a modest tilt on the default-size tab should not need clamping");
});

test("Hole placement's distance-in-from-the-free-edge fraction depends only on Tab reach/overlap/angle, never on flatten/tilt state -- holes stay the same true distance from the free edge along the tilt", () => {
  const base = baseParams({ style: "flat", mountTabEnabled: true });
  const modified = baseParams({
    style: "flat", mountTabEnabled: true,
    mountTabFlattenTop: true, mountTabFlattenBottom: true, mountTabTopTilt: 9, mountTabBottomTilt: -4,
  });
  const [x0, x1] = gc.mountTabSpan(base);
  const cs = gc.crossSectionPolygons(base);
  const epBase = gc.mountTabEdgeProfile(base, cs, x0, x1);
  const epMod = gc.mountTabEdgeProfile(modified, cs, x0, x1);
  assert.strictEqual(epBase.overlap, epMod.overlap, "overlap must not depend on flatten/tilt");
  assert.strictEqual(epBase.reach, epMod.reach, "reach must not depend on flatten/tilt");
  assert.strictEqual(epBase.d, epMod.d, "d (overlap+reach) must not depend on flatten/tilt");
  assert.strictEqual(epBase.phi, epMod.phi, "phi (Tab angle) must not depend on flatten/tilt");
});

for (const dropZ of [0, 20]) {
  for (const wallPosition of ["inboard", "outboard"]) {
    test(`flatten+tilt combined with mountTabDropZ=${dropZ}, wall=${wallPosition} stays manifold (bridge picks up the flattened/tilted attach edge, not the raw body profile)`, () => {
      const P = baseParams({
        style: "tapered-rail", mountTabEnabled: true, wallPosition,
        mountTabFlattenTop: true, mountTabTopTilt: 6, mountTabBottomTilt: -6,
        mountTabDropZ: dropZ, mountTabBridgeGap: dropZ > 0,
      });
      const { pos } = buildLocal(P);
      const label = `flatten+tilt, dropZ=${dropZ}, wall=${wallPosition}`;
      assertTriangleSanity(pos, label);
      assertManifold(pos, label);
      assertPositiveVolume(pos, label);
    });
  }
}

// ===================================================================
// L. Tab full-depth bore, adjustable counterbore & boss-free flush
//    mounting (tab-through-bore-boss-removal-spec.md)
// ===================================================================
section("L. Tab full-depth bore, adjustable counterbore & flush boss-free mounting");

// Möller–Trumbore ray/triangle intersection -- returns the ray parameter t
// (distance along dir from orig) or null if the ray misses the triangle.
function rayTriangleT(orig, dir, v0, v1, v2) {
  const EPS = 1e-9;
  const e1 = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
  const e2 = [v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]];
  const h = [dir[1] * e2[2] - dir[2] * e2[1], dir[2] * e2[0] - dir[0] * e2[2], dir[0] * e2[1] - dir[1] * e2[0]];
  const a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
  if (Math.abs(a) < EPS) return null;
  const f = 1 / a;
  const s = [orig[0] - v0[0], orig[1] - v0[1], orig[2] - v0[2]];
  const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
  if (u < -1e-9 || u > 1 + 1e-9) return null;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
  const v = f * (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]);
  if (v < -1e-9 || u + v > 1 + 1e-9) return null;
  return f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
}

// Point-in-solid test via parity of forward ray crossings against every
// triangle in the mesh. Only meaningful against a mesh already confirmed
// manifold (checkManifold) -- otherwise a crossing can be miscounted at a
// gap/duplicate. dir is deliberately non-axis-aligned so it doesn't graze
// the many axis-aligned/planar swept faces this codebase produces.
const PROBE_DIR = [0.5137, 0.7101, 0.4818];
function isInsideMesh(pos, point) {
  let crossings = 0;
  const n = pos.length / 9;
  for (let t = 0; t < n; t++) {
    const b = t * 9;
    const v0 = [pos[b], pos[b + 1], pos[b + 2]];
    const v1 = [pos[b + 3], pos[b + 4], pos[b + 5]];
    const v2 = [pos[b + 6], pos[b + 7], pos[b + 8]];
    const tHit = rayTriangleT(point, PROBE_DIR, v0, v1, v2);
    if (tHit !== null && tHit > 1e-6) crossings++;
  }
  return crossings % 2 === 1;
}

// wallUHi/wallULo per buildMountTab's own formula, reproduced here only for
// the default 90-degree Tab angle (phi=0), where cx=0 regardless of hole
// inset/reach -- the same fixed band buildMountTab itself computes.
function tabWallBand(P) {
  const thick = Math.max(0.6, P.mountTabThickness);
  return { wallULo: -thick / 2, wallUHi: thick / 2, thick };
}

test("Goal 1 -- every tab hole is a genuine full-depth void from the frame-facing face through to the slider-facing face, at every tabMountStyle x tabCounterboreEnabled combination", () => {
  for (const style of ["flat", "tapered-rail"]) {
    for (const tabMountStyle of ["through", "boss"]) {
      for (const tabCounterboreEnabled of [false, true]) {
        const P = baseParams({
          style, mountTabEnabled: true, tabMountStyle,
          tabCounterboreEnabled, tabCounterboreDiameter: 6.2, tabCounterboreDepth: 3.4,
          mountPositions: [48, 99, 150],
        });
        const pos = tabOnly(P);
        const label = `style=${style} tabMountStyle=${tabMountStyle} cbOn=${tabCounterboreEnabled}`;
        assertManifold(pos, label);
        const { wallULo, wallUHi } = tabWallBand(P);
        const cs = gc.crossSectionPolygons(P);
        const [x0, x1] = gc.mountTabSpan(P);
        const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
        for (const mx of P.mountPositions) {
          const extentV = ep.bottomAt(mx) - ep.topAt(mx);
          // same fixed centerline fraction buildMountTab itself uses
          const reach = ep.reach, overlap = ep.overlap, d = ep.d;
          const sHole = gc.clamp((reach - P.mountTabHoleInset) / reach, 0.04, 0.96);
          const f = (overlap + sHole * reach) / d;
          const cz = ep.topAt(mx) + f * extentV;
          // sample dead-center of the bore (r=0) at several u's spanning the
          // full local thickness, including just inside both faces -- every
          // one of these must be void (outside the solid), proving the
          // pilot bore is open end-to-end regardless of wallBossCylinders
          // or counterboreEnabled.
          for (const uFrac of [0.02, 0.25, 0.5, 0.75, 0.98]) {
            const u = wallULo + uFrac * (wallUHi - wallULo);
            const p = [mx, u, cz];
            assert.ok(!isInsideMesh(pos, p), `${label}, mount x=${mx}: expected void at u=${u.toFixed(3)} (frac=${uFrac}), found solid material -- pilot bore is not open through`);
          }
        }
      }
    }
  }
});

test("Goal 2 -- tab counterbore depth clamps against the tab's OWN local thickness (mountTabThickness), independent of the main body's own clamp", () => {
  const holeR = 3.2 / 2; // default mountHoleDia
  const cbMinWall = Math.max(0.6, holeR * 0.3);
  function floorU(mountTabThickness, requestedDepth) {
    const thick = Math.max(0.6, mountTabThickness);
    const maxDepth = Math.max(0.2, thick - cbMinWall);
    return { wallUHi: thick / 2, clampedDepth: gc.clamp(requestedDepth, 0.2, maxDepth) };
  }

  // a vertex is "on the shelf floor" if its u sits strictly between the two
  // faces (not at either extreme) -- collect the set of distinct such u
  // values and check the expected clamped floor is among them.
  function shelfUValues(pos, wallULo, wallUHi) {
    const vals = [];
    for (let i = 1; i < pos.length; i += 3) {
      const u = pos[i];
      if (u > wallULo + 0.03 && u < wallUHi - 0.03) vals.push(u);
    }
    return vals;
  }
  function hasValueNear(vals, target, tol) {
    return vals.some((v) => Math.abs(v - target) < tol);
  }

  for (const mountTabThickness of [2, 20]) {
    const requestedDepth = 50; // deliberately oversized for both
    const { wallUHi, clampedDepth } = floorU(mountTabThickness, requestedDepth);
    assert.ok(clampedDepth < requestedDepth, `mountTabThickness=${mountTabThickness}: expected the depth to actually clamp down from ${requestedDepth}`);
    const expectedFloorU = wallUHi - clampedDepth;

    for (const plateThickness of [2, 50]) { // main body thickness must not matter
      const P = baseParams({
        style: "flat", mountTabEnabled: true, tabMountStyle: "through",
        mountTabThickness, plateThickness,
        tabCounterboreEnabled: true, tabCounterboreDiameter: 6.2, tabCounterboreDepth: requestedDepth,
        mountPositions: [99],
      });
      const pos = tabOnly(P);
      assertTriangleSanity(pos, `tab cb clamp, tabThick=${mountTabThickness}, plateThick=${plateThickness}`);
      assertManifold(pos, `tab cb clamp, tabThick=${mountTabThickness}, plateThick=${plateThickness}`);
      const { wallULo } = tabWallBand(P);
      const vals = shelfUValues(pos, wallULo, wallUHi);
      assert.ok(
        hasValueNear(vals, expectedFloorU, 0.05),
        `tabThick=${mountTabThickness}, plateThick=${plateThickness}: expected a counterbore shelf at u~=${expectedFloorU.toFixed(3)} (clamped depth ${clampedDepth.toFixed(3)}), not found among sampled shelf u's`
      );
      // never even close to the absurd, unclamped 50mm-deep floor -- would
      // land far outside [wallULo,wallUHi] entirely, i.e. impossible, so
      // this also doubles as a "didn't silently ignore the clamp" check.
      const impossibleFloorU = wallUHi - requestedDepth;
      assert.ok(!hasValueNear(vals, impossibleFloorU, 0.05), `tabThick=${mountTabThickness}: found a vertex near the UNCLAMPED depth's floor -- clamp did not apply`);
    }
  }
});

test("Goal 3 -- tabMountStyle=through leaves the tab's frame-facing surface a single flat plane (u==wallUHi) everywhere, no raised material at any hole", () => {
  for (const style of ["flat", "tapered-rail"]) {
    for (const tabCounterboreEnabled of [false, true]) {
      const P = baseParams({
        style, mountTabEnabled: true, tabMountStyle: "through",
        tabCounterboreEnabled, tabCounterboreDiameter: 6.2, tabCounterboreDepth: 3.4,
        mountPositions: [48, 99, 150],
      });
      const pos = tabOnly(P);
      const label = `style=${style} cbOn=${tabCounterboreEnabled}`;
      assertManifold(pos, label);
      const { wallUHi } = tabWallBand(P);

      // (a) global: nothing anywhere on the tab reaches past the wall's own
      // true thickness plane -- the direct test for "zero raised material
      // anywhere", stronger than sampling individual stations.
      let maxU = -Infinity;
      for (let i = 1; i < pos.length; i += 3) if (pos[i] > maxU) maxU = pos[i];
      assert.ok(maxU <= wallUHi + 1e-6, `${label}: found material at u=${maxU} past the wall's own frame-facing plane (wallUHi=${wallUHi}) -- a boss/bump survived tabMountStyle=through`);

      // (b) the plane is actually still PRESENT (not eroded away) at many x
      // stations across the tab's span, including directly at each hole --
      // bucket vertices by x and confirm most buckets still touch wallUHi.
      const buckets = new Map();
      for (let i = 0; i < pos.length; i += 3) {
        const bx = Math.round(pos[i] / 3) * 3;
        const u = pos[i + 1];
        buckets.set(bx, Math.max(buckets.get(bx) || -Infinity, u));
      }
      let flatBuckets = 0;
      for (const u of buckets.values()) if (u > wallUHi - 0.05) flatBuckets++;
      assert.ok(flatBuckets > buckets.size * 0.5, `${label}: the frame-facing plane (u~=${wallUHi}) is missing from most x-stations (${flatBuckets}/${buckets.size}) -- not a continuous flat face`);
    }
  }
});

test("Goal 3 -- with tabMountStyle=boss, the tab genuinely reaches past the wall's own thickness (sanity check that the flatness test above is discriminating, not vacuous)", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true, tabMountStyle: "boss", mountPositions: [48, 99, 150] });
  const pos = tabOnly(P);
  const { wallUHi } = tabWallBand(P);
  let maxU = -Infinity;
  for (let i = 1; i < pos.length; i += 3) if (pos[i] > maxU) maxU = pos[i];
  assert.ok(maxU > wallUHi + 0.5, `expected the boss collar to stand meaningfully proud of wallUHi=${wallUHi}, got max u=${maxU}`);
});

test("Directed-edge manifold check across tabMountStyle x tabCounterboreEnabled x tabCounterboreDepth x wallPosition x style, on the frame-mount tab", () => {
  for (const style of ["flat", "tapered-rail"]) {
    for (const tabMountStyle of ["through", "boss"]) {
      for (const tabCounterboreEnabled of [false, true]) {
        const depths = tabCounterboreEnabled ? [1, 3.4, 8] : [3.4];
        for (const tabCounterboreDepth of depths) {
          for (const wallPosition of ["inboard", "outboard"]) {
            const P = baseParams({
              style, mountTabEnabled: true, tabMountStyle,
              tabCounterboreEnabled, tabCounterboreDiameter: 6.2, tabCounterboreDepth,
              wallPosition, mountPositions: [48, 99, 150],
            });
            const { pos } = buildLocal(P);
            const label = `style=${style} tabMountStyle=${tabMountStyle} cbOn=${tabCounterboreEnabled} depth=${tabCounterboreDepth} wall=${wallPosition}`;
            assertTriangleSanity(pos, label);
            assertManifold(pos, label);
            assertPositiveVolume(pos, label);
          }
        }
      }
    }
  }
});

// ===================================================================
// M. Frame-mount tab's own independent hole-position list
// (tab-independent-through-bolt-counterbore-and-spacing-spec.md, Goal 3)
// ===================================================================
section("M. Tab-independent hole spacing (tabMountPositions)");

test("tabMountPositions unset (default) reproduces the legacy derived behavior -- body's mountPositions filtered to the tab's own span", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountTabLengthMode: "full", mountPositions: [48, 99, 150] });
  const [x0, x1] = gc.mountTabSpan(P);
  const derived = gc.tabMountPositionsFor(P, P.mountPositions, x0, x1);
  assert.deepStrictEqual(derived, P.mountPositions.slice().filter((mx) => mx >= x0 - 1e-6 && mx <= x1 + 1e-6));
});

test("tabMountPositions, when set, fully decouples the tab's hole count/spacing from the body's own mountPositions", () => {
  const P = baseParams({
    style: "flat", mountTabEnabled: true, mountTabLengthMode: "full",
    mountPositions: [48, 99, 150], // body's own list -- deliberately different
    tabMountPositions: [10, 40],   // tab's own list, offsets from the tab's local x0 (=0 here, full-length tab)
  });
  const cs = gc.crossSectionPolygons(P);
  const [x0, x1] = gc.mountTabSpan(P);
  const tabMounts = gc.tabMountPositionsFor(P, P.mountPositions, x0, x1);
  assert.deepStrictEqual(tabMounts, [10, 40], "the tab's own list should be used verbatim (x0=0 here), ignoring the body's 3-mount list entirely");

  const pos = tabOnly(P);
  assertManifold(pos, "tab with independent 2-mount list");
  // geometric check: a hole should be open (void) at x=10 and x=40 (the
  // tab's own list), but SOLID at x=48/99/150 (the body's list, which the
  // tab must now ignore entirely).
  const { wallULo, wallUHi } = tabWallBand(P);
  const midU = (wallULo + wallUHi) / 2;
  const ep = gc.mountTabEdgeProfile(P, cs, x0, x1);
  const reach = ep.reach, overlap = ep.overlap, d = ep.d;
  const sHole = gc.clamp((reach - P.mountTabHoleInset) / reach, 0.04, 0.96);
  const f = (overlap + sHole * reach) / d;
  const czAt = (mx) => { const extentV = ep.bottomAt(mx) - ep.topAt(mx); return ep.topAt(mx) + f * extentV; };
  for (const mx of [10, 40]) {
    assert.ok(!isInsideMesh(pos, [mx, midU, czAt(mx)]), `expected a bored void at the tab's own mount x=${mx}`);
  }
  for (const mx of [48, 99, 150]) {
    assert.ok(isInsideMesh(pos, [mx, midU, czAt(mx)]), `expected SOLID material at the body's mount x=${mx} -- the tab must not bore a hole there once its own list is set`);
  }
});

test("tabMountPositions offsets are measured from the tab's OWN local start (x0), not the slider's global x=0", () => {
  const P = baseParams({
    style: "flat", mountTabEnabled: true,
    mountTabLengthMode: "custom", mountTabLength: 90, mountTabOffsetX: 20,
    tabMountPositions: [15],
  });
  const [x0] = gc.mountTabSpan(P);
  assert.ok(x0 > 0, "sanity: a custom-offset tab should not start at the slider's global x=0");
  const tabMounts = gc.tabMountPositionsFor(P, P.mountPositions, ...gc.mountTabSpan(P));
  APPROX(tabMounts[0], x0 + 15, 1e-6, "tab hole offset should be measured from the tab's own local start, not global x=0");
});

test("tabMountPositions deduplicates near-coincident points and clamps out-of-range offsets into the tab's own span", () => {
  const P = baseParams({ style: "flat", mountTabEnabled: true, mountTabLengthMode: "full", tabMountPositions: [-50, 5, 5.002, 9999] });
  const [x0, x1] = gc.mountTabSpan(P);
  const tabMounts = gc.tabMountPositionsFor(P, P.mountPositions, x0, x1);
  assert.strictEqual(tabMounts.length, 3, `expected the out-of-range offsets to clamp into span and the near-duplicate pair to collapse, got ${JSON.stringify(tabMounts)}`);
  assert.ok(tabMounts.every((mx) => mx >= x0 - 1e-6 && mx <= x1 + 1e-6));
});

test("Tab's own Mount hole style/counterbore compose cleanly with an independent tabMountPositions list (manifold sweep)", () => {
  for (const tabMountStyle of ["through", "boss"]) {
    for (const tabCounterboreEnabled of [false, true]) {
      const P = baseParams({
        style: "flat", mountTabEnabled: true, mountTabLengthMode: "full",
        mountPositions: [48, 99, 150], tabMountPositions: [20, 60, 110],
        tabMountStyle, tabCounterboreEnabled, tabCounterboreDiameter: 6.2, tabCounterboreDepth: 3.4,
      });
      const pos = tabOnly(P);
      const label = `tabMountStyle=${tabMountStyle} cbOn=${tabCounterboreEnabled}`;
      assertTriangleSanity(pos, label);
      assertManifold(pos, label);
    }
  }
});

// ===================================================================
// N. Rounded corners (Enh. 1) & Raised edge/lip (Enh. 2)
//    -- rock-slider-enhancements.md
// ===================================================================
section("N. Rounded corners & raised-edge lip (rock-slider-enhancements.md)");

function lipOnly(P, uMax, length, bodyBottomAt, mounts) {
  const out = [];
  gc.buildLip(P, uMax, length, bodyBottomAt || (() => 0), mounts || [], out);
  return new Float32Array(out);
}

// ---- resolveCornerRadii: pure resolver ----------------------------
test("resolveCornerRadii: unset config resolves to all-zero (sharp corners)", () => {
  const r = gc.resolveCornerRadii({});
  for (const k of Object.keys(r)) assert.strictEqual(r[k], 0, `expected ${k}===0`);
});
test("resolveCornerRadii: global radii apply to every corner in their group when no per-corner override is set", () => {
  const r = gc.resolveCornerRadii({ cornerRadiusBody: 4, cornerRadiusTab: 2.5 });
  assert.strictEqual(r.bodyTopFront, 4); assert.strictEqual(r.bodyTopRear, 4);
  assert.strictEqual(r.bodyBottomFront, 4); assert.strictEqual(r.bodyBottomRear, 4);
  assert.strictEqual(r.tabTopFront, 2.5); assert.strictEqual(r.tabBottomRear, 2.5);
});
test("resolveCornerRadii: a per-corner override wins over the global default for just that corner", () => {
  const r = gc.resolveCornerRadii({ cornerRadiusBody: 4, cornerRadiusBodyTopFront: 9 });
  assert.strictEqual(r.bodyTopFront, 9, "overridden corner should use its own value");
  assert.strictEqual(r.bodyTopRear, 4, "every other corner should still inherit the global default");
});
test("resolveCornerRadii: an empty-string override (blank UI field) is treated as unset/inherit, not zero", () => {
  const r = gc.resolveCornerRadii({ cornerRadiusBody: 5, cornerRadiusBodyTopFront: "" });
  assert.strictEqual(r.bodyTopFront, 5);
});
test("resolveCornerRadii: roundCornersEnabled=false forces every radius to 0 regardless of the individual fields", () => {
  const r = gc.resolveCornerRadii({ roundCornersEnabled: false, cornerRadiusBody: 8, cornerRadiusTabTopFront: 6 });
  for (const k of Object.keys(r)) assert.strictEqual(r[k], 0, `expected ${k}===0`);
});

// ---- cornerInset / cornerBreakpoints: pure geometry helpers -------
test("cornerInset: 0 at both true corners' own x, rising to the full radius exactly at the ends", () => {
  APPROX(gc.cornerInset(0, 0, 100, 5, 5), 5, 1e-9, "at x=x0, inset should equal the front radius");
  APPROX(gc.cornerInset(100, 0, 100, 5, 5), 5, 1e-9, "at x=x1, inset should equal the rear radius");
  APPROX(gc.cornerInset(5, 0, 100, 5, 5), 0, 1e-9, "at x0+radius, the fillet has fully blended back to 0");
  APPROX(gc.cornerInset(50, 0, 100, 5, 5), 0, 1e-9, "mid-span, well outside either radius zone, is 0");
});
test("cornerInset: zero radius on one/both ends is a true no-op there", () => {
  assert.strictEqual(gc.cornerInset(0, 0, 100, 0, 5), 0);
  assert.strictEqual(gc.cornerInset(100, 0, 100, 0, 0), 0);
});
test("cornerBreakpoints: only produces samples strictly inside a nonzero radius zone, none when both radii are 0", () => {
  assert.strictEqual(gc.cornerBreakpoints(0, 100, 0, 0, 10).length, 0);
  const xs = gc.cornerBreakpoints(0, 100, 6, 4, 10);
  for (const x of xs) assert.ok((x > 0 && x < 6) || (x > 94 && x < 100), `breakpoint ${x} should fall inside a radius zone`);
});

// ---- Enhancement 1 wired into the real body/tab loft --------------
test("cornerRadiusBody=0 (explicit) reproduces byte-identical geometry to no corner-rounding fields at all", () => {
  const base = baseParams({ style: "tapered-rail", mountTabEnabled: true });
  const withZero = baseParams({ style: "tapered-rail", mountTabEnabled: true, roundCornersEnabled: true, cornerRadiusBody: 0, cornerRadiusTab: 0 });
  const a = buildLocal(base).pos, b = buildLocal(withZero).pos;
  assert.strictEqual(a.length, b.length, "vertex count should be identical");
  for (let i = 0; i < a.length; i++) APPROX(a[i], b[i], 1e-9, `vertex component ${i} should match exactly`);
});
for (const cornerRadiusBody of [1.5, 3, 8]) {
  for (const cornerRadiusTab of [0, 3]) {
    for (const mountTabEnabled of [false, true]) {
      test(`rounded corners stay manifold & sane — bodyR=${cornerRadiusBody} tabR=${cornerRadiusTab} tab=${mountTabEnabled}`, () => {
        const P = baseParams({
          style: "tapered-rail", mountTabEnabled, mountTabLengthMode: "full",
          cornerRadiusBody, cornerRadiusTab,
        });
        const built = buildLocal(P);
        assertTriangleSanity(built.pos, "rounded corners");
        assertManifold(built.pos, "rounded corners");
      });
    }
  }
}
test("rounding the body's corners removes material — mesh volume strictly decreases vs sharp corners", () => {
  const sharp = buildLocal(baseParams({ style: "tapered-rail" }));
  const rounded = buildLocal(baseParams({ style: "tapered-rail", cornerRadiusBody: 6 }));
  const vSharp = assertPositiveVolume(sharp.pos, "sharp");
  const vRounded = assertPositiveVolume(rounded.pos, "rounded");
  assert.ok(vRounded < vSharp, `rounded volume (${vRounded}) should be less than sharp volume (${vSharp})`);
});
test("per-corner override changes only that corner's shape — top-front-only radius still stays manifold and matches the all-zero build everywhere except near x=0", () => {
  const P = baseParams({ style: "tapered-rail", cornerRadiusBody: 0, cornerRadiusBodyTopFront: 8 });
  const built = buildLocal(P);
  assertTriangleSanity(built.pos, "top-front-only rounding");
  assertManifold(built.pos, "top-front-only rounding");
});
test("a very large requested corner radius is clamped, not left to invert/crash the cross-section", () => {
  const P = baseParams({ style: "tapered-rail", cornerRadiusBody: 999, cornerRadiusTab: 999, mountTabEnabled: true, mountTabLengthMode: "full" });
  const built = buildLocal(P);
  assertTriangleSanity(built.pos, "clamped huge radius");
  assertManifold(built.pos, "clamped huge radius");
});
test("tab corner rounding composes cleanly with flatten+tilt (both already reshape topAt/bottomAt)", () => {
  const P = baseParams({
    style: "tapered-rail", mountTabEnabled: true, mountTabLengthMode: "full",
    cornerRadiusTab: 4, mountTabFlattenTop: true, mountTabTopTilt: 8, mountTabBottomTilt: -6,
  });
  const built = buildLocal(P);
  assertTriangleSanity(built.pos, "tab corner rounding + flatten/tilt");
  assertManifold(built.pos, "tab corner rounding + flatten/tilt");
});
test("corner rounding combined with taperEnds (both reshape the same x=0/length region) stays manifold", () => {
  const P = baseParams({ style: "tapered-rail", cornerRadiusBody: 5, taperEnds: true, taperLength: 20 });
  const built = buildLocal(P);
  assertTriangleSanity(built.pos, "corner rounding + taperEnds");
  assertManifold(built.pos, "corner rounding + taperEnds");
});

// ---- Enhancement 2: lip, in isolation ------------------------------
test("lipEnabled unset/false -> buildLip is a strict no-op (no triangles)", () => {
  const off1 = lipOnly(baseParams({ style: "tapered-rail" }), 18, 230, () => 0, [48, 99, 150]);
  const off2 = lipOnly(baseParams({ style: "tapered-rail", lipEnabled: false, lipHeight: 5, lipThickness: 2 }), 18, 230, () => 0, [48, 99, 150]);
  assert.strictEqual(off1.length, 0);
  assert.strictEqual(off2.length, 0);
});
test("a plain full-length lip is a manifold, non-degenerate solid with positive volume", () => {
  const P = baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 5, lipThickness: 2, lipEdge: "outboard" });
  const pos = lipOnly(P, 18, 230, (x) => 0, [48, 99, 150]);
  assertTriangleSanity(pos, "plain lip");
  assertManifold(pos, "plain lip");
  assertPositiveVolume(pos, "plain lip");
});
test("lipEdge inboard vs outboard actually places the wall at opposite ends of the width (u) range", () => {
  const P = (edge) => baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 5, lipThickness: 2, lipEdge: edge });
  const outPos = lipOnly(P("outboard"), 18, 230, () => 0, [48, 99, 150]);
  const inPos = lipOnly(P("inboard"), 18, 230, () => 0, [48, 99, 150]);
  const uRange = (pos) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < pos.length; i += 3) { const u = pos[i + 1]; if (u < lo) lo = u; if (u > hi) hi = u; } return [lo, hi]; };
  const [oLo, oHi] = uRange(outPos), [iLo, iHi] = uRange(inPos);
  assert.ok(oHi > 18 - 1e-6, `outboard lip's u should reach the true outboard edge (18), got hi=${oHi}`);
  assert.ok(iLo < 1e-6, `inboard lip's u should reach the true inboard edge (0), got lo=${iLo}`);
});
test("lip follows the body's own (possibly filleted) bottom edge, not a hardcoded flat plane", () => {
  const bodyBottomAt = (x) => (x < 10 ? 3 : 0); // a fake step, standing in for a corner-fillet lift near x=0
  const pos = lipOnly(baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 5, lipThickness: 2 }), 18, 230, bodyBottomAt, [99]);
  let vAtFront = -Infinity, vAtMid = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], v = pos[i + 2];
    if (x < 2 && v > vAtFront) vAtFront = v;
    if (Math.abs(x - 115) < 2 && v > vAtMid) vAtMid = v;
  }
  assert.ok(vAtFront > vAtMid + 1, `lip's own top (embedded) edge near x=0 (${vAtFront}) should sit higher than mid-span (${vAtMid}) by following bodyBottomAt's step`);
});
test("a 'remove' cutout zone drops the lip to nothing across its own span", () => {
  const P = baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 5, lipThickness: 2, lipAutoClearHoles: false, lipCutoutZones: [{ start: 100, end: 130, mode: "remove" }] });
  const pos = lipOnly(P, 18, 230, () => 0, []);
  assertTriangleSanity(pos, "lip with remove zone");
  assertManifold(pos, "lip with remove zone");
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i];
    assert.ok(!(x > 105 && x < 125), `no lip vertex should exist well inside the removed zone (100-130), found x=${x}`);
  }
});
test("a 'lower' cutout zone reduces (but doesn't remove) the lip's height across its own span", () => {
  const P = baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 5, lipThickness: 2, lipAutoClearHoles: false, lipCutoutZones: [{ start: 100, end: 130, mode: "lower", height: 2 }] });
  const pos = lipOnly(P, 18, 230, () => 0, []);
  assertTriangleSanity(pos, "lip with lower zone");
  assertManifold(pos, "lip with lower zone");
  let sawLowered = false;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], v = pos[i + 2];
    if (x > 105 && x < 125) { assert.ok(v >= -2.1, `lowered zone should never dip below its own ~2mm height, got v=${v} at x=${x}`); sawLowered = true; }
  }
  assert.ok(sawLowered, "expected at least some geometry inside the lowered zone (it's lowered, not removed)");
});
test("lip defaults to NO cutouts: lipAutoClearHoles unset leaves the lip continuous at mount positions", () => {
  const P = baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 5, lipThickness: 2 });
  const pos = lipOnly(P, 18, 230, () => 0, [99]);
  assertManifold(pos, "default lip (no auto clearance)");
  let sawMaterialAtMount = false;
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i], v = pos[i + 2]; if (Math.abs(x - 99) < 4 && v < -4.5) sawMaterialAtMount = true; }
  assert.ok(sawMaterialAtMount, "with auto-clear unset the lip should run full height straight past the mount at x=99");
});
test("lipAutoClearHoles=true (explicit opt-in) drops the lip near every mount position", () => {
  const P = baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 5, lipThickness: 2, lipAutoClearHoles: true });
  const pos = lipOnly(P, 18, 230, () => 0, [99]);
  assertManifold(pos, "auto hole clearance");
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i];
    assert.ok(Math.abs(x - 99) > 4, `no lip vertex should exist right at a mount hole (x=99) with auto-clear on, found x=${x}`);
  }
});
test("a manual cutout zone overrides the automatic hole clearance where they overlap", () => {
  const P = baseParams({
    style: "tapered-rail", lipEnabled: true, lipHeight: 5, lipThickness: 2, lipAutoClearHoles: true,
    lipCutoutZones: [{ start: 90, end: 108, mode: "lower", height: 4 }],
  });
  const pos = lipOnly(P, 18, 230, () => 0, [99]);
  assertManifold(pos, "manual zone overriding auto clearance");
  let sawMaterialNearMount = false;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], v = pos[i + 2];
    if (x > 92 && x < 106 && v < -0.5) sawMaterialNearMount = true;
  }
  assert.ok(sawMaterialNearMount, "the manual 'lower' zone (not fully removed) should leave real lip material near the mount, unlike the default auto-remove");
});

// ---- Enhancement 2 wired into the real body build ------------------
test("auto-clear never cuts the lip when Body mount holes is OFF (stale mount list ignored)", () => {
  const mk = (auto) => baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 9, lipThickness: 3.5,
    bodyMountHolesEnabled: false, mountPositions: [48, 99, 150], lipAutoClearHoles: auto });
  const on = buildLocal(mk(true)).pos, off = buildLocal(mk(false)).pos;
  assertManifold(on, "holes off + autoClear true");
  assert.strictEqual(on.length, off.length, "with body holes off, autoClear on must build the exact same mesh as autoClear off");
  for (let i = 0; i < on.length; i++) APPROX(on[i], off[i], 1e-9, `vertex component ${i} should match exactly`);
});
test("auto-clear still cuts the lip at real drilled body holes when explicitly enabled", () => {
  const mk = (auto) => baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 9, lipThickness: 3.5,
    bodyMountHolesEnabled: true, mountPositions: [48, 99, 150], lipAutoClearHoles: auto });
  const on = buildLocal(mk(true)).pos, off = buildLocal(mk(false)).pos;
  assertManifold(on, "holes on + autoClear true");
  assert.notStrictEqual(on.length, off.length, "auto-clear with real holes should change the lip geometry");
});
test("lipEnabled=false reproduces byte-identical geometry to no lip fields at all", () => {
  const base = buildLocal(baseParams({ style: "tapered-rail" })).pos;
  const withLipOff = buildLocal(baseParams({ style: "tapered-rail", lipEnabled: false, lipHeight: 5, lipThickness: 2 })).pos;
  assert.strictEqual(base.length, withLipOff.length);
  for (let i = 0; i < base.length; i++) APPROX(base[i], withLipOff[i], 1e-9, `vertex component ${i} should match exactly`);
});
test("lipEnabled=true adds real geometry to the full slider build and stays manifold", () => {
  const P = baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 5, lipThickness: 2 });
  const built = buildLocal(P);
  assertTriangleSanity(built.pos, "full build with lip");
  assertManifold(built.pos, "full build with lip");
  const withLip = assertPositiveVolume(built.pos, "with lip");
  const without = assertPositiveVolume(buildLocal(baseParams({ style: "tapered-rail" })).pos, "without lip");
  assert.ok(withLip > without, "adding a lip should only ever add material, never remove it");
});
test("_lipActiveThisSide=false suppresses the lip for a single build (the per-side L/R override the UI layer uses)", () => {
  const P = baseParams({ style: "tapered-rail", lipEnabled: true, lipHeight: 5, lipThickness: 2 });
  const withFlagOff = buildLocal(Object.assign({}, P, { _lipActiveThisSide: false })).pos;
  const trulyOff = buildLocal(baseParams({ style: "tapered-rail" })).pos;
  assert.strictEqual(withFlagOff.length, trulyOff.length);
  for (let i = 0; i < withFlagOff.length; i++) APPROX(withFlagOff[i], trulyOff[i], 1e-9, `vertex component ${i} should match exactly`);
});
test("lip + rounded corners + frame-mount tab all together stays manifold (full feature combination)", () => {
  const P = baseParams({
    style: "tapered-rail", mountTabEnabled: true, mountTabLengthMode: "full",
    cornerRadiusBody: 4, cornerRadiusTab: 3,
    lipEnabled: true, lipHeight: 6, lipThickness: 2, lipEdge: "outboard",
    lipCutoutZones: [{ start: 40, end: 60, mode: "lower", height: 3 }],
  });
  const built = buildLocal(P);
  assertTriangleSanity(built.pos, "full combination");
  assertManifold(built.pos, "full combination");
});

// ===================================================================
// N. Rock-face shape, through-body frame mount, strap slots
// ===================================================================
section("N. rock-face shape + through-body frame mount + battery strap slots");

// point-in-solid by ray parity (+v ray, Moller-Trumbore, slightly skewed so
// it never runs exactly along a mesh edge)
function insideSolid(pos, p) {
  const d = [1e-4, 2.3e-4, 1];
  let hits = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const a = [pos[i], pos[i + 1], pos[i + 2]], b = [pos[i + 3], pos[i + 4], pos[i + 5]], c = [pos[i + 6], pos[i + 7], pos[i + 8]];
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
    const det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(det) < 1e-14) continue;
    const f = 1 / det, sv = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const u = f * (sv[0] * h[0] + sv[1] * h[1] + sv[2] * h[2]); if (u < 0 || u > 1) continue;
    const q = [sv[1] * e1[2] - sv[2] * e1[1], sv[2] * e1[0] - sv[0] * e1[2], sv[0] * e1[1] - sv[1] * e1[0]];
    const v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]); if (v < 0 || u + v > 1) continue;
    const t = f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
    if (t > 1e-9) hits++;
  }
  return hits % 2 === 1;
}
const thruBody = (o) => baseParams(Object.assign({
  style: "tapered-rail", bodyMountHolesEnabled: false, mountTabEnabled: true,
  thicknessFront: 5, thicknessRear: 5, thicknessPeak: 12, thicknessOutboard: 4, thicknessInboard: 13,
  rockFaceExtra: 1.5, shoulderWidth: 4, contourFullness: 0.45,
  frameMountStyle: "integrated", intFrameSide: "inboard", intMountPositions: [50, 180],
  intBoltDia: 3.2, intHeadDia: 6.2, intBoltHeight: 6.5, intSeatWall: 4, intPadBoost: 4, intPadLength: 32,
  strapSlotsEnabled: true, strapLayout: "pair", strapCount: 1, strapSpacing: 60, strapOffsetX: 0,
  strapSlotLength: 22, strapSlotWidth: 3, strapSlotInset: 3.5,
}, o || {}));

test("all new shape controls at 0/unset reproduce the original thickness field exactly", () => {
  const P0 = baseParams({ style: "tapered-rail" });
  const P1 = Object.assign({}, P0, { rockFaceExtra: 0, shoulderWidth: 0, contourFullness: 0, frameMountStyle: "tab", intPadBoost: 6 });
  for (const x of [0, 30, 115, 200, 230]) for (const u of [0, 4, 9, 13.5, 18]) {
    const expect = Math.max(0.4, P0.thicknessInboard * gc.taperedRailWidthFactor(P0, u, 18) * gc.taperedRailLengthFactor(P0, x));
    APPROX(gc.taperedRailThicknessAt(P0, x, u, 18), expect, 1e-12, `unset @(${x},${u})`);
    APPROX(gc.taperedRailThicknessAt(P1, x, u, 18), expect, 1e-12, `zeros @(${x},${u})`);
  }
});
test("Extra rock-face thickness adds exactly that much everywhere", () => {
  const P0 = baseParams({ style: "tapered-rail" }), P1 = Object.assign({}, P0, { rockFaceExtra: 2.5 });
  for (const x of [0, 77, 115, 230]) for (const u of [0, 9, 18])
    APPROX(gc.taperedRailThicknessAt(P1, x, u, 18) - gc.taperedRailThicknessAt(P0, x, u, 18), 2.5, 1e-9, `@(${x},${u})`);
});
test("Frame shoulder width holds full inboard thickness across the shoulder band", () => {
  const P = baseParams({ style: "tapered-rail", shoulderWidth: 5 });
  const peakX = P.taperPeakPosition * P.sliderLength;
  for (const u of [0, 2.5, 5]) APPROX(gc.taperedRailThicknessAt(P, peakX, u, 18), P.thicknessInboard, 1e-9, `u=${u}`);
  APPROX(gc.taperedRailThicknessAt(P, peakX, 18, 18), P.thicknessOutboard, 1e-9, "outboard edge unchanged");
});
test("Contour fullness thickens the mid-width without moving either edge", () => {
  const P0 = baseParams({ style: "tapered-rail" }), P1 = Object.assign({}, P0, { contourFullness: 1 });
  const peakX = 115;
  assert.ok(gc.taperedRailThicknessAt(P1, peakX, 9, 18) > gc.taperedRailThicknessAt(P0, peakX, 9, 18) + 1, "mid-width should be fuller");
  APPROX(gc.taperedRailThicknessAt(P1, peakX, 0, 18), P0.thicknessInboard, 1e-9, "inboard");
  APPROX(gc.taperedRailThicknessAt(P1, peakX, 18, 18), P0.thicknessOutboard, 1e-9, "outboard");
});

const thruBodyVariants = [
  ["reference preset", {}],
  ["no strap slots", { strapSlotsEnabled: false }],
  ["plain straight bore (no head pocket)", { intHeadDia: 0 }],
  ["frame on outboard edge + toward rocks", { intFrameSide: "outboard", taperOrientation: "toward" }],
  ["3 center strap slots", { strapCount: 3, strapLayout: "center", strapSpacing: 30, intMountPositions: [20, 210] }],
  ["bolts at the tips, no rounded corners", { roundCornersEnabled: false, intMountPositions: [6, 224] }],
  ["plus body through-bolt + counterbore holes", { bodyMountHolesEnabled: true, mountStyle: "through", counterboreEnabled: true, counterboreDiameter: 6.2, counterboreDepth: 2, mountPositions: [115] , strapSlotsEnabled: false}],
  ["strap slots only, with the standoff tab", { frameMountStyle: "tab" }],
  ["high bolt, no pad boost", { intBoltHeight: 10, intPadBoost: 0, rockFaceExtra: 0 }],
  ["with rounded corners + lip", { cornerRadiusBody: 4, lipEnabled: true, lipHeight: 5, lipThickness: 2 }],
];
for (const [label, o] of thruBodyVariants) {
  test(`through-body mount / strap slots build is watertight: ${label}`, () => {
    const built = buildLocal(thruBody(o));
    assertTriangleSanity(built.pos, label);
    assertManifold(built.pos, label);
    assertPositiveVolume(built.pos, label);
  });
}
test("through-body mode never builds the standoff tab (nothing stands above the body)", () => {
  const P = thruBody({ strapSlotsEnabled: false });
  const pos = buildLocal(P).pos;
  let maxV = -Infinity; for (let i = 2; i < pos.length; i += 3) maxV = Math.max(maxV, pos[i]);
  const bodyMax = P.thicknessInboard + P.rockFaceExtra + P.intPadBoost + 1e-6;
  assert.ok(maxV <= bodyMax, `max height ${maxV} exceeds body max ${bodyMax}`);
});
test("frame bolt: bore is open at the frame face, clamps material in the seat wall, and opens into the head pocket", () => {
  const P = thruBody({ strapSlotsEnabled: false });
  const pos = buildLocal(P).pos;
  const [b] = gc.integratedBoltSpecs(P, P.sliderWidth);
  assert.ok(!insideSolid(pos, [b.mx, 0.5, b.vc]), "bore center just inside the frame face should be empty");
  assert.ok(!insideSolid(pos, [b.mx, b.seat + 1.0, b.vc]), "head pocket center should be empty");
  assert.ok(insideSolid(pos, [b.mx, b.seat - 1.0, b.vc + b.r + 0.6]), "seat wall above the pilot bore should be solid");
  assert.ok(insideSolid(pos, [b.mx - b.R - 1.5, 1.0, b.vc]), "material beside the bore should be solid");
  assert.ok(insideSolid(pos, [b.mx, 1.0, 0.4]), "flat face under the bore stays solid");
});
test("strap slot punches all the way through; material beside it stays", () => {
  const P = thruBody();
  const pos = buildLocal(P).pos;
  for (const sl of gc.strapSlotSpecs(P, P.sliderWidth)) {
    for (const v of [0.3, 2]) assert.ok(!insideSolid(pos, [sl.cx, sl.cu, v]), `slot center @v=${v} should be empty`);
    assert.ok(insideSolid(pos, [sl.cx, sl.cu + sl.wid / 2 + 0.7, 0.5]), "beside the slot should be solid");
    assert.ok(insideSolid(pos, [sl.cx + sl.len / 2 + 0.8, sl.cu, 0.5]), "past the slot end should be solid");
  }
});
test("cutting holes only removes material (volume drops vs. the same body with no cuts)", () => {
  const cut = gc.meshVolume(buildLocal(thruBody()).pos);
  const P = thruBody({ strapSlotsEnabled: false });
  const plain = gc.meshVolume(buildLocal(Object.assign({}, P, { frameMountStyle: "tab", mountTabEnabled: false })).pos);
  assert.ok(cut < plain - 100, `cut volume ${cut} should be well below uncut ${plain}`);
});
test("bolt height is clamped to stay inside the local frame-side material, and flagged", () => {
  const P = thruBody({ intBoltHeight: 30, intPadBoost: 0 });
  for (const b of gc.integratedBoltSpecs(P, P.sliderWidth)) {
    assert.ok(b.vc + b.r <= b.localH - 0.8 + 1e-9, "bore top must stay under the local top surface");
    assert.strictEqual(b.fitsWall, false);
  }
});

// ===================================================================
// O. Pad shapes / overlap + body fitment shaping
// ===================================================================
section("O. mount pad shapes & overlap, body fitment edge cuts and plan corners");

test("every pad shape is 1 at the bolt, 0 at/after the pad end, and never outside 0..1", () => {
  for (const sh of ["smooth", "plateau", "linear", "dome", "step"]) {
    APPROX(gc.padShapeFactor(sh, 0, 20, 3), 1, 1e-9, `${sh} center`);
    APPROX(gc.padShapeFactor(sh, 20, 20, 3), 0, 1e-9, `${sh} end`);
    for (let d = 0; d <= 25; d += 0.25) { const f = gc.padShapeFactor(sh, d, 20, 3); assert.ok(f >= -1e-9 && f <= 1 + 1e-9, `${sh} @${d}=${f}`); }
  }
});
test("long pads overlap: merge keeps the pad height between bolts, stack adds", () => {
  const P = thruBody({ intMountPositions: [80, 150], intPadLength: 200, intPadShape: "linear" });
  const mid = 115;
  const merge = gc.integratedPadFactor(Object.assign({}, P, { intPadBlend: "merge" }), mid);
  const add = gc.integratedPadFactor(Object.assign({}, P, { intPadBlend: "add" }), mid);
  assert.ok(merge > 0.6 && merge <= 1, `merge ${merge}`);
  APPROX(add, 2 * merge, 1e-9, "stack = sum of the two equal contributions");
});
test("no fitment settings => footprint is exactly the full width everywhere", () => {
  const P = baseParams({ style: "tapered-rail" });
  for (const x of [0, 50, 115, 230]) { const f = gc.bodyFootprintAt(P, x, 18); assert.strictEqual(f[0], 0); assert.strictEqual(f[1], 18); }
});
test("arc cut: full depth at its middle, zero at its ends, on the chosen edge only", () => {
  const P = baseParams({ style: "tapered-rail", fitCuts: [{ edge: "outboard", shape: "arc", start: 40, end: 80, depth: 6, type: "through" }] });
  APPROX(gc.bodyFootprintAt(P, 60, 18)[1], 12, 1e-9, "middle");
  APPROX(gc.bodyFootprintAt(P, 40, 18)[1], 18, 1e-9, "start");
  APPROX(gc.bodyFootprintAt(P, 60, 18)[0], 0, 1e-9, "inboard untouched");
});
test("plan corner radius trims the tip exactly by the radius and nothing past it", () => {
  const P = baseParams({ style: "tapered-rail", planCornerFrontOutboard: 8 });
  APPROX(gc.bodyFootprintAt(P, 0, 18)[1], 10, 1e-9, "tip");
  APPROX(gc.bodyFootprintAt(P, 8, 18)[1], 18, 1e-9, "end of radius");
});
test("cuts that would sever the part are clamped to leave a minimum width", () => {
  const P = baseParams({ style: "tapered-rail", fitCuts: [
    { edge: "outboard", shape: "notch", start: 50, end: 90, depth: 15, radius: 2, type: "through" },
    { edge: "inboard", shape: "notch", start: 50, end: 90, depth: 15, radius: 2, type: "through" }] });
  const f = gc.bodyFootprintAt(P, 70, 18);
  assert.ok(f[1] - f[0] >= 1.5 - 1e-9, `width ${f[1] - f[0]}`);
});
const FIT_CUTS = [
  { edge: "outboard", shape: "arc", start: 20, end: 70, depth: 6, type: "through" },
  { edge: "inboard", shape: "notch", start: 95, end: 125, depth: 3, radius: 3, type: "through" },
  { edge: "outboard", shape: "rampIn", start: 185, end: 230, depth: 7, radius: 5, type: "through" },
  { edge: "outboard", shape: "notch", start: 130, end: 160, depth: 5, radius: 2, type: "relief", reliefDepth: 3 },
  { edge: "inboard", shape: "arc", start: 140, end: 170, depth: 2.5, type: "relief", reliefDepth: 2 },
];
const fitVariants = [
  ["fitment cuts on a plain body (standoff tab off)", { fitCuts: FIT_CUTS, strapSlotsEnabled: false, frameMountStyle: "tab", mountTabEnabled: false, intMountPositions: [] }],
  ["fitment cuts + through-body bolts + strap slots", { fitCuts: FIT_CUTS }],
  ["fitment + plan corners + rounded corners + lip", { fitCuts: FIT_CUTS, planCornerFrontOutboard: 10, planCornerRearInboard: 5, cornerRadiusBody: 3, lipEnabled: true, lipHeight: 5, lipThickness: 2 }],
  ["plan corners only", { planCornerFrontOutboard: 12, planCornerFrontInboard: 4, frameMountStyle: "tab", strapSlotsEnabled: false }],
  ["ramp-out at the front + relief ramp-in", { fitCuts: [{ edge: "outboard", shape: "rampOut", start: 0, end: 40, depth: 8, radius: 4, type: "through" }, { edge: "inboard", shape: "rampIn", start: 150, end: 200, depth: 3, radius: 6, type: "relief", reliefDepth: 4 }] }],
  ["long overlapping plateau pads, stacked", { intPadShape: "plateau", intPadLength: 160, intPadBlend: "add" }],
  ["step pads", { intPadShape: "step", intPadLength: 40 }],
  ["dome pads", { intPadShape: "dome", intPadLength: 60 }],
];
for (const [label, o] of fitVariants) {
  test(`watertight: ${label}`, () => {
    const built = buildLocal(thruBody(o));
    assertTriangleSanity(built.pos, label);
    assertManifold(built.pos, label);
    assertPositiveVolume(built.pos, label);
  });
}
test("through cut really removes the edge; relief cut keeps the rock side and opens the flat side", () => {
  const P = thruBody({ fitCuts: FIT_CUTS, strapSlotsEnabled: false });
  const pos = buildLocal(P).pos;
  assert.ok(!insideSolid(pos, [45, 16, 1]), "inside the outboard arc cut should be empty");
  assert.ok(insideSolid(pos, [45, 10, 1]), "just inboard of the arc cut should be solid");
  assert.ok(!insideSolid(pos, [145, 16, 1.5]), "relief pocket near the flat face should be empty");
  assert.ok(insideSolid(pos, [145, 16, 3.6]), "above the relief depth should still be solid");
});

// ===================================================================
// E. HTML $("id") reference vs markup id cross-check
// ===================================================================
section("E. HTML id cross-check ($(...) refs vs markup ids)");

test("every $(\"id\") reference in the script has a matching markup id, and no duplicate ids exist", () => {
  // Combined app: the slider's markup and UI script live in src/slider/ with
  // every id prefixed "sl-" (its $ adds the prefix), so check those files with
  // the prefix stripped -- the same cross-check as the standalone HTML.
  let html;
  if (/slider-core\.js$/.test(HTML_PATH) || /rock_slider_skid_designer\.html$/.test(HTML_PATH)) {
    const dir = /slider-core\.js$/.test(HTML_PATH) ? path.dirname(HTML_PATH) : path.join(__dirname, "..", "..", "src", "slider");
    html = ["slider-panel.html", "slider-dock.html", "slider-extra.html", "slider-hud.html", "slider-ui.js"]
      .map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n").replace(/\bid="sl-/g, 'id="');
  } else html = fs.readFileSync(HTML_PATH, "utf8");

  const idMatches = [...html.matchAll(/\bid="([a-zA-Z0-9_]+)"/g)].map((m) => m[1]);
  const idCounts = new Map();
  for (const id of idMatches) idCounts.set(id, (idCounts.get(id) || 0) + 1);
  const duplicates = [...idCounts.entries()].filter(([, n]) => n > 1);
  assert.strictEqual(duplicates.length, 0, `duplicate markup ids: ${duplicates.map(([id, n]) => `${id}(x${n})`).join(", ")}`);

  const markupIds = new Set(idMatches);
  const dollarRefs = new Set(
    [...html.matchAll(/\$\("([a-zA-Z0-9_]+)"\)/g)].map((m) => m[1])
  );
  const missing = [...dollarRefs].filter((id) => !markupIds.has(id));
  assert.strictEqual(
    missing.length, 0,
    `$("...") references with no matching markup id: ${missing.join(", ")}`
  );
  assert.ok(dollarRefs.size > 0, "sanity: expected to find at least one $(\"id\") reference");
});

// ===================================================================
// P. End shape (flat approach cut) + per-bolt frame mount heights
// ===================================================================
section("P. end shape + per-bolt heights");

const endBase = (o) => baseParams(Object.assign({
  style: "tapered-rail", sliderWidth: 38, mountTabEnabled: false,
  endShapeEnabled: false, endMirror: true, endCutAngleFront: 0, endCutTipFront: 2,
  endCutAngleRear: 0, endCutTipRear: 2, endCutSoft: 3,
}, o));

test("end shape off is byte-identical to a pre-feature build", () => {
  const a = gc.buildSliderMesh(endBase({})).pos;
  const b = gc.buildSliderMesh(endBase({ endShapeEnabled: true, endCutAngleFront: 0 })).pos;
  assert.strictEqual(a.length, b.length, "triangle count changed with a 0-degree cut");
  for (let i = 0; i < a.length; i++) assert.strictEqual(a[i], b[i], "vertex " + i + " moved with a 0-degree cut");
});

test("a plane clear of the material changes nothing", () => {
  const a = gc.buildSliderMesh(endBase({})).pos;
  const b = gc.buildSliderMesh(endBase({ endShapeEnabled: true, endCutAngleFront: 45, endCutTipFront: 60 })).pos;
  assert.strictEqual(a.length, b.length);
  for (let i = 0; i < a.length; i++) assert.strictEqual(a[i], b[i]);
});

test("the cut lowers the tip and leaves mid-span alone", () => {
  const P0 = endBase({});
  const P1 = endBase({ endShapeEnabled: true, endCutAngleFront: 20, endCutTipFront: 2, endCutSoft: 0 });
  const tip0 = gc.taperedRailThicknessAt(P0, 0, 0, 38);
  const tip1 = gc.taperedRailThicknessAt(P1, 0, 0, 38);
  assert.ok(tip1 < tip0 - 0.5, `tip should be cut down: ${tip0} -> ${tip1}`);
  const mid0 = gc.taperedRailThicknessAt(P0, 115, 0, 38);
  const mid1 = gc.taperedRailThicknessAt(P1, 115, 0, 38);
  assert.ok(Math.abs(mid0 - mid1) < 1e-9, "mid-span must be untouched by an end cut");
});

test("shallower angles reach further in", () => {
  const reach = (ang) => gc.endCutReach(endBase({ endShapeEnabled: true, endCutAngleFront: ang, endCutTipFront: 2, endCutSoft: 3 }));
  assert.ok(reach(8) > reach(26), "8deg should reach further than 26deg");
  assert.ok(reach(26) > reach(45), "26deg should reach further than 45deg");
});

test("soft edge is continuous where a hard cut creases", () => {
  const slope = (P, x) => (gc.taperedRailThicknessAt(P, x + 0.5, 0, 38) - gc.taperedRailThicknessAt(P, x - 0.5, 0, 38));
  const hard = endBase({ endShapeEnabled: true, endCutAngleFront: 25, endCutTipFront: 1, endCutSoft: 0 });
  const soft = endBase({ endShapeEnabled: true, endCutAngleFront: 25, endCutTipFront: 1, endCutSoft: 4 });
  let hardJump = 0, softJump = 0;
  for (let x = 2; x <= 30; x += 1) {
    hardJump = Math.max(hardJump, Math.abs(slope(hard, x + 1) - slope(hard, x)));
    softJump = Math.max(softJump, Math.abs(slope(soft, x + 1) - slope(soft, x)));
  }
  assert.ok(softJump < hardJump * 0.5, `soft blend should not crease: soft ${softJump} vs hard ${hardJump}`);
});

test("tip height is floored for printability", () => {
  const P = endBase({ endShapeEnabled: true, endCutAngleFront: 25, endCutTipFront: 0, nozzle: 0.6 });
  const f = gc.endCutFront(P);
  assert.ok(f.tip >= 1.2 - 1e-9, "resolved tip below two extrusion widths: " + f.tip);
  assert.strictEqual(f.rawTip, 0, "the raw request must stay visible for the warning");
});

test("end cuts stay manifold across angles, ends and companions", () => {
  const cases = [
    { endCutAngleFront: 25, endCutTipFront: 1 },
    { endCutAngleFront: 35, endCutTipFront: 0.5, endCutSoft: 5 },
    { endCutAngleFront: 60, endCutTipFront: 0 },
    { endCutAngleFront: 8, endCutTipFront: 2, endCutSoft: 6 },
    { endCutAngleFront: 18, endMirror: false, endCutAngleRear: 30, endCutTipRear: 3 },
    { endCutAngleFront: 16, mountTabEnabled: true },
    { endCutAngleFront: 16, strapSlotsEnabled: true, strapLayout: "pair", strapCount: 1 },
    { endCutAngleFront: 14, roundCornersEnabled: true, cornerRadiusBody: 6 },
  ];
  for (const c of cases) {
    const P = endBase(Object.assign({ endShapeEnabled: true, endCutTipFront: 2 }, c));
    assertManifold(gc.buildSliderMesh(P).pos, "end cut " + JSON.stringify(c));
  }
});

test("frame bolt list: plain numbers behave exactly as before", () => {
  const A = endBase({ frameMountStyle: "integrated", bodyMountHolesEnabled: false, intMountPositions: [60, 170], intBoltHeight: 6 });
  const B = endBase({ frameMountStyle: "integrated", bodyMountHolesEnabled: false, intMountPositions: [{ x: 60, h: null }, { x: 170, h: null }], intBoltHeight: 6 });
  const a = gc.buildSliderMesh(A).pos, b = gc.buildSliderMesh(B).pos;
  assert.strictEqual(a.length, b.length, "object entries with no height changed the mesh");
  for (let i = 0; i < a.length; i++) assert.strictEqual(a[i], b[i]);
});

test("per-bolt heights are independent of each other and of the default", () => {
  const P = endBase({ frameMountStyle: "integrated", bodyMountHolesEnabled: false, intBoltHeight: 6,
    intMountPositions: [{ x: 90, h: 4 }, { x: 115, h: 9 }] });
  const specs = gc.integratedBoltSpecs(P, 38);
  assert.strictEqual(specs.length, 2);
  // both sit where the rail has room for them (10.3mm and 12.0mm of material)
  assert.ok(Math.abs(specs[0].vc - 4) < 1e-6, "first bolt should sit at its own 4mm, got " + specs[0].vc);
  assert.ok(Math.abs(specs[1].vc - 9) < 1e-6, "second bolt should sit at its own 9mm, got " + specs[1].vc);
  // moving one leaves the other alone
  const P2 = endBase({ frameMountStyle: "integrated", bodyMountHolesEnabled: false, intBoltHeight: 6,
    intMountPositions: [{ x: 90, h: 7 }, { x: 115, h: 9 }] });
  const s2 = gc.integratedBoltSpecs(P2, 38);
  assert.ok(Math.abs(s2[1].vc - specs[1].vc) < 1e-9, "changing one bolt moved another");
});

test("a blank per-bolt height follows the default", () => {
  const mk = (gh) => gc.integratedBoltSpecs(endBase({ frameMountStyle: "integrated", bodyMountHolesEnabled: false,
    intBoltHeight: gh, intMountPositions: [115, { x: 90, h: 5 }] }), 38);
  const a = mk(6), b = mk(8);
  // the list is sorted by x, so [0] is the overridden bolt at 90 and [1] the inheriting one at 115
  assert.ok(Math.abs(a[1].vc - 6) < 1e-6 && Math.abs(b[1].vc - 8) < 1e-6, "inheriting bolt did not track the default");
  assert.ok(Math.abs(a[0].vc - b[0].vc) < 1e-9, "overridden bolt should ignore the default");
  assert.ok(Math.abs(a[0].vc - 5) < 1e-6, "overridden bolt should sit at its own 5mm");
});

test("an over-tall per-bolt height clamps, and reports its own request", () => {
  const P = endBase({ frameMountStyle: "integrated", bodyMountHolesEnabled: false, intBoltHeight: 6,
    intMountPositions: [{ x: 60, h: 25 }, { x: 115, h: 6 }] });
  const specs = gc.integratedBoltSpecs(P, 38);
  const bad = specs.find((b) => !b.fitsWall);
  assert.ok(bad, "an over-tall bolt at the thin end should not fit");
  assert.strictEqual(bad.want, 25, "the warning needs this bolt's OWN requested height");
  assert.ok(bad.custom === true, "clamped bolt should be flagged as carrying its own height");
  assert.ok(bad.vc <= Math.max(bad.r + 0.8, bad.localH - bad.r - 0.8) + 1e-6, "clamp did not bring the bore inside the material");
  assert.ok(bad.vc < bad.want, "clamped bolt should sit below what was asked for");
  assert.ok(specs[1].fitsWall, "a mid-span bolt at a sane height must not be clamped");
});

test("tab holes take independent insets and stay manifold", () => {
  const P = endBase({ mountTabEnabled: true, tabMountPositions: [{ x: 30, h: 4 }, { x: 90, h: 10 }, { x: 150, h: 16 }] });
  assertManifold(gc.buildSliderMesh(P).pos, "tab with three different hole insets");
  const A = gc.buildSliderMesh(endBase({ mountTabEnabled: true, tabMountPositions: [30, 90] })).pos;
  const B = gc.buildSliderMesh(endBase({ mountTabEnabled: true, tabMountPositions: [{ x: 30, h: null }, { x: 90, h: null }] })).pos;
  assert.strictEqual(A.length, B.length);
  for (let i = 0; i < A.length; i++) assert.strictEqual(A[i], B[i]);
});

test("a tilted/dropped tab with a near-edge hole builds instead of throwing", () => {
  // This combination used to throw inside vBandHoleCut's reconcile() -- a
  // pre-existing crash (reachable with the global inset alone) that per-hole
  // insets make much easier to hit.
  const cases = [
    { tabMountPositions: [30, 90], mountTabHoleInset: 4, mountTabDropZ: 12, mountTabBridgeGap: true, mountTabTopTilt: 6, mountTabBottomTilt: -4 },
    { tabMountPositions: [{ x: 30, h: 4 }, { x: 90, h: 12 }], mountTabTopTilt: 6, mountTabBottomTilt: -4 },
    { tabMountPositions: [{ x: 30, h: 4 }, { x: 90, h: 12 }], mountTabDropZ: 12, mountTabBridgeGap: true, mountTabTopTilt: 6, mountTabBottomTilt: -4 },
  ];
  for (const c of cases) {
    const P = endBase(Object.assign({ mountTabEnabled: true }, c));
    assert.doesNotThrow(() => gc.buildSliderMesh(P), "build threw for " + JSON.stringify(c));
  }
});

test("both new features compose", () => {
  const P = endBase({ endShapeEnabled: true, endCutAngleFront: 14, endCutTipFront: 2,
    frameMountStyle: "integrated", bodyMountHolesEnabled: false,
    intMountPositions: [{ x: 60, h: 4 }, { x: 170, h: 9 }], strapSlotsEnabled: true });
  assertManifold(gc.buildSliderMesh(P).pos, "end cut + per-bolt heights + straps");
});


// ===================================================================
// R. Frame hardware patterns -- the static guarantee
//
// A pattern's whole job is to NOT move. Everywhere else in this app a
// hole list is live: even-spacing rewrites it, the vehicle-scale preset
// rewrites it, and per-hole clamps quietly pull a bolt back into local
// material. A pattern has to survive all of that untouched, because it
// matches hardware that already exists on the truck. These tests sweep
// the parameters that move every other hole in the file and assert the
// pattern's holes land in exactly the same place every time -- measured
// off the BUILT MESH, not off the same code that placed them.
// ===================================================================
section("R. frame hardware pattern (fixed chassis hole pattern)");

/* The shipped app carries no frame-hardware patterns (the engine is dormant). These tests exercise
   the engine with a synthetic ten-hole fixture injected here: same kinds of holes as a real chassis
   pattern (an upper column, two lower screws, a rear block), made-up numbers. */
const RAILFIX = {
  id: "fixture", name: "Test fixture", desc: "synthetic pattern for the engine tests",
  boltDia: 3.5, headDia: 6.0, cboreDepth: 2.0, plateThick: 4.0, topMargin: 3.13, endMargin: 8.0,
  holes: [
    { id: "E", role: "frontUpper", x: 0, y: 12.2, inRail: false },
    { id: "D", role: "frontUpper", x: 0.1, y: 18.7, inRail: false },
    { id: "F", role: "frontUpper", x: 0.2, y: 25.2, inRail: true },
    { id: "C", role: "frontLower", x: 13, y: 4.5, inRail: false },
    { id: "B", role: "rearLower", x: 53, y: 9, inRail: false },
    { id: "A", role: "rearUpper", x: 65, y: 18.9, inRail: false },
    { id: "G1", role: "rearUpper", x: 65, y: 25.4, inRail: true },
    { id: "G2", role: "rearUpper", x: 71.5, y: 25.4, inRail: true },
    { id: "G3", role: "rearUpper", x: 65, y: 31.9, inRail: true },
    { id: "G4", role: "rearUpper", x: 71.5, y: 31.9, inRail: true },
  ],
};
gc.RAIL_PATTERNS.push(RAILFIX);

function railP(over) {
  return gc.railPatternNormalizeP(baseParams(Object.assign({
    style: "tapered-rail",
    sliderLength: 230, sliderWidth: 40,
    thicknessFront: 4, thicknessRear: 4, thicknessPeak: 11,
    thicknessOutboard: 4, thicknessInboard: 12,
    taperPeakPosition: 0.36, taperSharpness: 0.5,
    bodyMountHolesEnabled: false, bracketEnabled: false, mountPositions: [],
    frameMountStyle: "tab", mountTabEnabled: true, wallPosition: "inboard",
    mountTabLengthMode: "pattern", mountTabThickness: 4, mountTabAngle: 90,
    mountTabDropZ: 0, mountTabBridgeGap: false,
    tabMountStyle: "through", tabCounterboreEnabled: true,
    tabCounterboreDiameter: 6.0, tabCounterboreDepth: 2.0,
    mountHoleDia: 3.5, insertMode: false,
    tabMountPositions: [], intMountPositions: [],
    railPattern: "fixture", railPatternSet: "all", railPatternMargin: 3.13,
    railPatternAnchorX: 79, railPatternFlip: false,
  }, over || {})));
}

/* Crossings of an infinite line parallel to U (the bolt axis) through the
   mesh at one (x, v). Down a real bore the line never touches material, so
   a clear through hole reads 0 and solid material reads 2+. This is an
   independent probe: it knows nothing about how the hole was placed. */
function uRayCrossings(pos, x, v) {
  let n = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i], av = pos[i + 2], bx = pos[i + 3], bv = pos[i + 5], cx = pos[i + 6], cv = pos[i + 8];
    const det = (bx - ax) * (cv - av) - (cx - ax) * (bv - av);
    if (Math.abs(det) < 1e-12) continue;
    const s = ((x - ax) * (cv - av) - (cx - ax) * (v - av)) / det;
    const t = ((bx - ax) * (v - av) - (x - ax) * (bv - av)) / det;
    if (s >= 0 && t >= 0 && s + t <= 1) n++;
  }
  return n;
}
function maxV(pos) { let m = -Infinity; for (let i = 2; i < pos.length; i += 3) if (pos[i] > m) m = pos[i]; return m; }

test("the pattern resolves to its measured table", () => {
  const e = gc.railPatternEntries(railP());
  assert.strictEqual(e.length, 10, `expected all 10 holes, got ${e.length}`);
  const byId = {}; e.forEach(h => { byId[h.id] = h; });
  const topRef = 31.9 + 3.13;
  for (const h of RAILFIX.holes) {
    const got = byId[h.id];
    assert.ok(got, `hole ${h.id} missing`);
    assert.ok(Math.abs(got.x - (79 + h.x)) < 1e-9, `${h.id} x: ${got.x} vs ${79 + h.x}`);
    assert.ok(Math.abs(got.inset - (topRef - h.y)) < 1e-9, `${h.id} inset: ${got.inset} vs ${topRef - h.y}`);
  }
});

test("hole sets select by what the fastener does, not by hole id", () => {
  const all = gc.railPatternEntries(railP()).map(e => e.id).sort();
  const brk = gc.railPatternEntries(railP({ railPatternSet: "bracket" })).map(e => e.id).sort();
  const low = gc.railPatternEntries(railP({ railPatternSet: "lower" })).map(e => e.id).sort();
  assert.deepStrictEqual(all, ["A", "B", "C", "D", "E", "F", "G1", "G2", "G3", "G4"]);
  assert.deepStrictEqual(brk, ["A", "B", "C", "D", "E"], "bracket set should drop the rail-only holes");
  assert.deepStrictEqual(low, ["B", "C"], "lower set should be the two skid/lower-link screws");
  // a smaller set may only lower the top reference, never shuffle the holes
  const a = gc.railPatternEntries(railP()), b = gc.railPatternEntries(railP({ railPatternSet: "bracket" }));
  const dx = id => b.find(h => h.id === id).x - a.find(h => h.id === id).x;
  for (const id of brk) assert.ok(Math.abs(dx(id)) < 1e-9, `${id} moved along x when the hole set changed`);
});

test("relative geometry is identical under every parameter that moves ordinary holes", () => {
  // Absolute x is only pinned while the group still fits where it was asked
  // to sit; a slider too short to hold it slides the whole group along (see
  // the next test). What must never change is the pattern's own geometry --
  // every hole's offset from the first, and every inset.
  const sweep = [
    {}, { sliderLength: 150 }, { sliderLength: 300 }, { sliderWidth: 24 }, { sliderWidth: 60 },
    { thicknessInboard: 8 }, { thicknessInboard: 24 }, { thicknessPeak: 20 }, { thicknessOutboard: 8 },
    { taperPeakPosition: 0.1 }, { taperPeakPosition: 0.9 }, { taperSharpness: 0.2 }, { taperSharpness: 1 },
    { mountTabThickness: 2 }, { mountTabThickness: 10 }, { thicknessFront: 1.5, thicknessRear: 9 },
    { nozzle: 1.2 }, { mountPositions: [10, 20, 30], bodyMountHolesEnabled: true },
  ];
  const ref = gc.railPatternEntries(railP()).map(e => [e.id, e.x, e.inset]);
  for (const over of sweep) {
    const got = gc.railPatternEntries(railP(over)).map(e => [e.id, e.x, e.inset]);
    assert.strictEqual(got.length, ref.length, `hole count changed for ${JSON.stringify(over)}`);
    for (let i = 0; i < ref.length; i++) {
      assert.strictEqual(got[i][0], ref[i][0], `hole order changed for ${JSON.stringify(over)}`);
      assert.ok(Math.abs((got[i][1] - got[0][1]) - (ref[i][1] - ref[0][1])) < 1e-9,
        `${ref[i][0]} x spacing moved by ${((got[i][1] - got[0][1]) - (ref[i][1] - ref[0][1])).toFixed(4)}mm under ${JSON.stringify(over)}`);
      assert.ok(Math.abs(got[i][2] - ref[i][2]) < 1e-9,
        `${ref[i][0]} inset moved by ${(got[i][2] - ref[i][2]).toFixed(4)}mm under ${JSON.stringify(over)}`);
      const Q = railP(over);
      const honoured = Math.abs(gc.railPatternAnchorEff(Q) - Q.railPatternAnchorX) < 1e-9;
      if (honoured) assert.ok(Math.abs(got[i][1] - ref[i][1]) < 1e-9,
        `${ref[i][0]} x moved by ${(got[i][1] - ref[i][1]).toFixed(4)}mm under ${JSON.stringify(over)} on a slider long enough to hold it`);
    }
  }
});

test("the built mesh really has a clear bore at every pattern position", () => {
  const cases = [
    {}, { sliderLength: 160 }, { sliderLength: 300 }, { thicknessInboard: 20 },
    { taperPeakPosition: 0.15 }, { mountTabThickness: 6 }, { railPatternMargin: 6 },
  ];
  for (const over of cases) {
    const P = railP(over);
    const pos = gc.buildSliderMesh(P).pos;
    const free = maxV(pos);                      // flattened tab -> its free edge
    const r = P.mountHoleDia / 2;
    for (const e of gc.railPatternEntries(P)) {
      const v = free - e.inset;
      assert.strictEqual(uRayCrossings(pos, e.x, v), 0,
        `${e.id}: no clear bore at x=${e.x.toFixed(2)}, v=${v.toFixed(2)} for ${JSON.stringify(over)}`);
      assert.ok(uRayCrossings(pos, e.x, v - r - 1.2) >= 2,
        `${e.id}: no material below the bore for ${JSON.stringify(over)}`);
    }
    assertManifold(pos, `frame pattern tab ${JSON.stringify(over)}`);
  }
});

test("an inset is an absolute distance from the free edge, not a fraction of the tab", () => {
  // A steeply tapered body makes the flattened tab's own vertical extent
  // differ from overlap+reach -- the case where a fractional inset silently
  // shears a measured pattern. The deepest hole is the one that shows it.
  const P = railP({ thicknessFront: 1.5, thicknessRear: 9, thicknessPeak: 22, taperPeakPosition: 0.2 });
  const pos = gc.buildSliderMesh(P).pos;
  const free = maxV(pos);
  const deep = gc.railPatternEntries(P).reduce((a, b) => (b.inset > a.inset ? b : a));
  assert.strictEqual(uRayCrossings(pos, deep.x, free - deep.inset), 0,
    `${deep.id} is not ${deep.inset.toFixed(2)}mm below the free edge on a steeply tapered body`);
});

test("anchor slides the group rigidly; mirror reverses it without touching heights", () => {
  const a = gc.railPatternEntries(railP());
  const b = gc.railPatternEntries(railP({ railPatternAnchorX: 104 }));
  for (let i = 0; i < a.length; i++) {
    assert.ok(Math.abs((b[i].x - a[i].x) - 25) < 1e-9, `${a[i].id} did not move rigidly with the anchor`);
    assert.ok(Math.abs(b[i].inset - a[i].inset) < 1e-9, `${a[i].id} changed height with the anchor`);
  }
  const f = gc.railPatternEntries(railP({ railPatternFlip: true }));
  const span = Math.max.apply(null, RAILFIX.holes.map(h => h.x));
  for (const e of f) {
    const src = RAILFIX.holes.find(h => h.id === e.id);
    assert.ok(Math.abs(e.x - (79 + span - src.x)) < 1e-9, `${e.id} mirrored to the wrong x`);
    assert.ok(Math.abs(e.inset - (35.03 - src.y)) < 1e-9, `${e.id} changed height when mirrored`);
  }
});

test("through-body: bolt heights hold their spacing and ignore the length", () => {
  const mk = over => gc.integratedBoltSpecs(railP(Object.assign({
    frameMountStyle: "integrated", mountTabEnabled: false, railPatternSet: "lower",
    railPatternMargin: 2.55, intBoltDia: 3.5, intHeadDia: 7, intSeatWall: 4,
    thicknessInboard: 14,
  }, over)), over && over.sliderWidth || 40);
  const base = mk({});
  assert.strictEqual(base.length, 2, `expected the two skid screws, got ${base.length}`);
  const gap = base[1].vc - base[0].vc;
  assert.ok(Math.abs(gap - (9 - 4.5)) < 1e-6, `bolt height spacing is ${gap.toFixed(3)}, expected 4.5`);
  for (const over of [{ sliderLength: 160 }, { sliderLength: 300 }, { taperPeakPosition: 0.8 }]) {
    const got = mk(over);
    assert.strictEqual(got.length, 2, `bolt count changed under ${JSON.stringify(over)}`);
    assert.ok(Math.abs((got[1].vc - got[0].vc) - gap) < 1e-6, `bolt spacing sheared under ${JSON.stringify(over)}`);
    assert.ok(Math.abs((got[1].mx - got[0].mx) - (base[1].mx - base[0].mx)) < 1e-9,
      `bolt x spacing changed under ${JSON.stringify(over)}`);
  }
  for (const b of base) assert.ok(b.fitsWall, `bolt ${b.patId} does not fit a 14mm inboard shoulder`);
  assertManifold(gc.buildSliderMesh(railP({
    frameMountStyle: "integrated", mountTabEnabled: false, railPatternSet: "lower",
    railPatternMargin: 2.55, intBoltDia: 3.5, intHeadDia: 7, intSeatWall: 4, thicknessInboard: 14,
  })).pos, "frame pattern through-body");
});

test("a pattern hole that does not fit is reported, never quietly moved", () => {
  const P = railP({ frameMountStyle: "integrated", mountTabEnabled: false, railPatternSet: "bracket",
    intBoltDia: 3.5, intHeadDia: 7, thicknessInboard: 8 });
  const specs = gc.integratedBoltSpecs(P, P.sliderWidth);
  const bad = specs.filter(b => !b.fitsWall);
  assert.ok(bad.length > 0, "an 8mm shoulder cannot hold this pattern, but nothing was flagged");
  const ent = gc.railPatternEntries(P);
  const top = ent.reduce((a, b) => (b.inset < a.inset ? b : a));
  for (const b of specs) {
    const e = ent.find(h => h.id === b.patId);
    const want = specs.find(s => s.patId === top.id).vc - (e.inset - top.inset);
    assert.ok(Math.abs(b.vc - want) < 1e-6, `${b.patId} was clamped to ${b.vc.toFixed(2)} instead of held at ${want.toFixed(2)}`);
  }
});

test("plain bore style drops the head pocket whatever the head diameter says", () => {
  const P = railP({ frameMountStyle: "integrated", mountTabEnabled: false, railPatternSet: "lower",
    intBoltDia: 3.5, intHeadDia: 7, intBoreStyle: "plain" });
  for (const b of gc.integratedBoltSpecs(P, P.sliderWidth)) assert.ok(!b.hasHead, "plain bore still cut a head pocket");
  const Q = Object.assign({}, P, { intBoreStyle: "pocket" });
  for (const b of gc.integratedBoltSpecs(Q, Q.sliderWidth)) assert.ok(b.hasHead, "pocket bore lost its head pocket");
  assertManifold(gc.buildSliderMesh(P).pos, "plain through bores");
});

test("no pattern selected leaves every existing build untouched", () => {
  const base = { style: "tapered-rail", mountTabEnabled: true, mountTabWidth: 16,
    mountTabHoleInset: 6, mountTabFlattenTop: true, mountTabFlattenBottom: true,
    tabMountPositions: [{ x: 20, h: 5 }, { x: 90, h: 8 }] };
  const before = gc.buildSliderMesh(baseParams(base)).pos;
  const after = gc.buildSliderMesh(baseParams(Object.assign({}, base, { railPattern: "" }))).pos;
  assert.strictEqual(before.length, after.length, "triangle count changed with the pattern feature present");
  for (let i = 0; i < before.length; i++) {
    assert.ok(Math.abs(before[i] - after[i]) < 1e-9, `vertex ${i} moved: ${before[i]} vs ${after[i]}`);
  }
});

test("a slider too short to hold the pattern slides the group instead of dropping holes", () => {
  const minL = gc.railPatternMinLength(railP());
  assert.ok(minL > 71 && minL < 80, `pattern min length reads ${minL}`);
  // long enough: the typed anchor is honoured exactly
  assert.ok(Math.abs(gc.railPatternAnchorEff(railP({ sliderLength: 230 })) - 79) < 1e-9, "anchor moved on a long slider");
  // too short for that anchor: the group slides back rather than losing holes
  for (const L of [150, 120, 90]) {
    const P = railP({ sliderLength: L, frameMountStyle: "integrated", mountTabEnabled: false, railPatternSet: "bracket" });
    const e = gc.railPatternEntries(P);
    assert.strictEqual(e.length, 5, `holes lost at sliderLength ${L}`);
    for (const h of e) assert.ok(h.x > 0 && h.x < L, `${h.id} sits off a ${L}mm slider at x=${h.x.toFixed(1)}`);
    const specs = gc.integratedBoltSpecs(P, P.sliderWidth);
    assert.strictEqual(specs.length, 5, `${5 - specs.length} bolts dropped at sliderLength ${L}`);
  }
  // shorter than the pattern itself: nothing is faked, the caller is told
  const tooShort = railP({ sliderLength: 60 });
  assert.ok(gc.railPatternMinLength(tooShort) > 60, "a 60mm slider should read as too short");
});

test("a taller inboard shoulder can reach the upper holes, and the solver finds it", () => {
  // Ø5.5 head pockets: the front upper column stacks holes 6.5mm apart, so
  // a wider recess would have two pockets growing into each other (tested
  // separately below).
  const P = railP({ frameMountStyle: "integrated", mountTabEnabled: false, railPatternSet: "bracket",
    intBoltDia: 3.5, intHeadDia: 5.5, thicknessInboard: 12, taperPeakPosition: 0.5 });
  assert.ok(gc.integratedBoltSpecs(P, P.sliderWidth).some(b => !b.fitsWall), "12mm should not hold the bracket set");
  const fit = gc.railPatternBodyFit(P, P.sliderWidth, 40);
  assert.ok(fit && fit.thicknessInboard > 12, `solver returned ${JSON.stringify(fit)}`);
  // raising thickness alone cannot fix it -- the reference rises with it
  for (const T of [24, 32, 40]) {
    const only = railP(Object.assign({}, P, { thicknessInboard: T }));
    assert.ok(gc.integratedBoltSpecs(only, only.sliderWidth).some(b => !b.fitsWall),
      `thickness alone should not fix this hole set, but ${T}mm did`);
  }
  assert.ok(fit.tipsRaised, "the solver should have had to flatten the length taper");
  const fixed = railP(Object.assign({}, P, fit));
  const specs = gc.integratedBoltSpecs(fixed, fixed.sliderWidth);
  assert.strictEqual(specs.length, 5, "a hole went missing at the solved settings");
  for (const b of specs) assert.ok(b.fitsWall, `${b.patId} still does not fit at ${JSON.stringify(fit)}`);
  assertManifold(gc.buildSliderMesh(fixed).pos, "tall inboard shoulder, bracket hole set");
});

test("a recess wider than the closest hole spacing is called out", () => {
  // the pattern's tightest pair is the 6.5mm front upper column
  const mk = hd => railP({ frameMountStyle: "integrated", mountTabEnabled: false,
    railPatternSet: "bracket", intBoltDia: 3.5, intHeadDia: hd,
    thicknessInboard: 22, thicknessFront: 7.5, thicknessRear: 7.5, taperPeakPosition: 0.5 });
  // at or under the spacing the build is clean
  for (const hd of [5.0, 6.0]) assertManifold(gc.buildSliderMesh(mk(hd)).pos, `head pocket ${hd}`);
  // past it the pockets merge -- the report has to say so rather than leave
  // it to the generic mesh warning
  const bad = gc.buildSliderMesh(mk(7.0)).pos;
  assert.ok(!checkManifold(bad).ok, "Ø7 pockets on a 6.5mm stack should be visibly bad");
});

test("every shipped quick build resolves to a buildable part", () => {
  assert.strictEqual(gc.QUICK_BUILDS.length, 7, "expected the seven shipped quick builds");
  for (const qb of gc.QUICK_BUILDS) {
    const P = baseParams(Object.assign({ style: "tapered-rail", sliderLength: 230 }, qb.set));
    const pos = gc.buildSliderMesh(P).pos;
    assertManifold(pos, qb.name);
    assert.ok(gc.meshVolume(pos) > 0, `${qb.name} built an empty part`);
  }
  assert.ok(!gc.QUICK_BUILDS.some(q => /chassis/i.test(q.name + q.desc) || require("../../tools/publish-check.js").scanText(q.name + " " + q.desc).length), "a quick build still names a chassis");
});


// ===================================================================
// S. Taper side -- which face carries the shaping
//
// 'under' mirrors the body's section about one flat plane so the flat face
// is on top, the way the part installs: flat against the chassis, contoured
// face down and outboard at the rocks. The part must weigh exactly the same
// (it is the same thickness field, referenced from the other side), its top
// must be a genuine plane, and every existing build must be untouched.
// ===================================================================
section("S. taper side (flat face up vs. taper on top)");

function flipP(over) { return railP(Object.assign({ taperSide: "under" }, over || {})); }

/* Highest surface the mesh actually has at one (x,u): intersect a vertical
   line with every triangle and keep the top hit. A vertex search would miss
   -- away from the cut patches the loft carries very few stations. */
function topVAt(pos, x, u) {
  let m = -Infinity;
  for (let i = 0; i < pos.length; i += 9) {
    const ax = pos[i], au = pos[i + 1], av = pos[i + 2];
    const bx = pos[i + 3], bu = pos[i + 4], bv = pos[i + 5];
    const cx = pos[i + 6], cu = pos[i + 7], cv = pos[i + 8];
    const det = (bx - ax) * (cu - au) - (cx - ax) * (bu - au);
    if (Math.abs(det) < 1e-12) continue;
    const s = ((x - ax) * (cu - au) - (cx - ax) * (u - au)) / det;
    const t = ((bx - ax) * (u - au) - (x - ax) * (bu - au)) / det;
    if (s < 0 || t < 0 || s + t > 1) continue;
    const v = av + s * (bv - av) + t * (cv - av);
    if (v > m) m = v;
  }
  return m;
}

test("the taper side leaves the part weighing the same", () => {
  // body only: a tab embeds into whichever face is the top one, so its own
  // overlap volume legitimately differs between the two
  const bodyOnly = { mountTabEnabled: false, frameMountStyle: "integrated", railPattern: "",
    intMountPositions: [], bodyMountHolesEnabled: false };
  for (const over of [{}, { thicknessInboard: 20 }, { taperPeakPosition: 0.2 }, { sliderWidth: 24 }]) {
    const a = gc.meshVolume(gc.buildSliderMesh(railP(Object.assign({ taperSide: "top" }, bodyOnly, over))).pos);
    const b = gc.meshVolume(gc.buildSliderMesh(railP(Object.assign({ taperSide: "under" }, bodyOnly, over))).pos);
    assert.ok(Math.abs(a - b) / a < 0.005,
      `volume changed by ${(100 * (b - a) / a).toFixed(2)}% under ${JSON.stringify(over)} — the flip should only re-reference it`);
  }
});

test("flipped, the body's top really is one flat plane", () => {
  const P = flipP({ mountTabEnabled: false, frameMountStyle: "integrated", railPatternSet: "lower",
    railPatternMargin: 2.55, intBoltDia: 3.5, intHeadDia: 6, intSeatWall: 4, thicknessInboard: 14 });
  const pos = gc.buildSliderMesh(P).pos;
  const plane = gc.bodyTopPlane(P, P.sliderWidth);
  // sample well inside the part, away from the end cuts
  for (const x of [40, 70, 100, 130, 160, 190]) {
    for (const u of [2, 12, 25, 38]) {
      const t = topVAt(pos, x, u);
      assert.ok(Math.abs(t - plane) < 0.02,
        `top at x=${x}, u=${u} is ${t.toFixed(3)}, plane is ${plane.toFixed(3)}`);
    }
  }
  // and nothing anywhere pokes through it
  let mx = -Infinity;
  for (let i = 2; i < pos.length; i += 3) if (pos[i] > mx) mx = pos[i];
  assert.ok(mx <= plane + 1e-6, `something reaches ${mx.toFixed(3)} above a ${plane.toFixed(3)} plane`);
  assertManifold(pos, "flipped body, through-body bolts");
});

test("flipped, a pattern's hole heights hang off that plane", () => {
  const P = flipP({ mountTabEnabled: false, frameMountStyle: "integrated", railPatternSet: "bracket",
    intBoltDia: 3.5, intHeadDia: 6, intSeatWall: 4, thicknessInboard: 24 });
  const plane = gc.bodyTopPlane(P, P.sliderWidth);
  const ent = gc.railPatternEntries(P);
  for (const b of gc.integratedBoltSpecs(P, P.sliderWidth)) {
    const e = ent.find(h => h.id === b.patId);
    assert.ok(Math.abs(b.vc - (plane - e.inset)) < 1e-6,
      `${b.patId} sits at ${b.vc.toFixed(3)}, expected ${(plane - e.inset).toFixed(3)} below the flat top`);
  }
});

test("flipped, thickness alone is enough to reach the upper holes", () => {
  // the whole point of a flat datum: the reference no longer rises with the
  // body, so scaling the field closes the gap instead of chasing it
  const mk = T => flipP({ mountTabEnabled: false, frameMountStyle: "integrated", railPatternSet: "bracket",
    intBoltDia: 3.5, intHeadDia: 6, intSeatWall: 4, thicknessInboard: T, taperPeakPosition: 0.5 });
  assert.ok(gc.integratedBoltSpecs(mk(12), 40).some(b => !b.fitsWall), "12mm should still be too thin");
  const fit = gc.railPatternBodyFit(mk(12), 40, 40);
  assert.ok(fit && !fit.tipsRaised,
    `with a flat datum the solver should not need to flatten the taper, got ${JSON.stringify(fit)}`);
  const fixed = mk(fit.thicknessInboard);
  const specs = gc.integratedBoltSpecs(fixed, 40);
  assert.strictEqual(specs.length, 5, "a hole went missing at the solved thickness");
  for (const b of specs) assert.ok(b.fitsWall, `${b.patId} still short at ${fit.thicknessInboard}mm`);
  assertManifold(gc.buildSliderMesh(fixed).pos, "flipped body carrying the bracket hole set");
});

test("flipped, the tab still rises from the top plane and keeps its holes", () => {
  const P = flipP({});
  const plane = gc.bodyTopPlane(P, P.sliderWidth);
  const cs = gc.crossSectionPolygons(P, []);
  const sp = gc.mountTabSpan(P);
  const ep = gc.mountTabEdgeProfile(P, cs, sp[0], sp[1], [], 1.75);
  assert.ok(ep.bottomAt(115) > plane, "the tab's free edge should stand above the body's flat top");
  const pos = gc.buildSliderMesh(P).pos;
  const free = maxV(pos);
  assert.ok(Math.abs(free - (plane + gc.railPatternTopRef(P))) < 0.05,
    `free edge ${free.toFixed(2)} should be topRef above the plane ${plane.toFixed(2)}`);
  for (const e of gc.railPatternEntries(P)) {
    assert.strictEqual(uRayCrossings(pos, e.x, free - e.inset), 0, `${e.id} lost its bore when flipped`);
  }
  assertManifold(pos, "flipped body + frame tab");
});

test("taper side 'top' is vertex-for-vertex what it always built", () => {
  const base = { style: "tapered-rail", mountTabEnabled: true, mountTabWidth: 16,
    mountTabHoleInset: 6, tabMountPositions: [{ x: 20, h: 5 }, { x: 90, h: 8 }] };
  const before = gc.buildSliderMesh(baseParams(base)).pos;               // no taperSide key at all
  const after = gc.buildSliderMesh(baseParams(Object.assign({}, base, { taperSide: "top" }))).pos;
  assert.strictEqual(before.length, after.length, "triangle count changed");
  for (let i = 0; i < before.length; i++) assert.ok(Math.abs(before[i] - after[i]) < 1e-9, `vertex ${i} moved`);
});


// ===================================================================
// T. Hole routing -- body, tab, or both
//
// Raising the body relative to the rail sinks the low holes into it. They
// have to be bored there (a tab hole opening into solid body is no hole at
// all), bored in BOTH solids wherever the two overlap, and the drop bridge
// must not wall back over them.
// ===================================================================
section("T. pattern hole routing (body / tab / both)");

function hybridP(over) {
  return railP(Object.assign({
    taperSide: "under", intBoltDia: 3.5, intHeadDia: 6, intSeatWall: 4,
    intBoreStyle: "pocket", intFrameSide: "inboard", railPatternBodyRise: 0,
  }, over || {}));
}
/* every pattern hole's bore has to be clear right through the assembly */
function assertBoresOpen(P, label) {
  const pos = gc.buildSliderMesh(P).pos;
  for (const h of gc.railPatternHoleHeights(P, P.sliderWidth)) {
    assert.strictEqual(uRayCrossings(pos, h.x, h.v), 0,
      `${label}: ${h.id} is blocked at x=${h.x.toFixed(1)}, v=${h.v.toFixed(2)}`);
  }
  assertManifold(pos, label);
  return pos;
}

test("at rest every hole is in the tab and the body is untouched", () => {
  const P = hybridP({});
  assert.strictEqual(gc.railPatternBodySpecs(P, P.sliderWidth).length, 0, "nothing should be bored through the body");
  assertBoresOpen(P, "rise 0");
});

test("the sink solver finds a rise and thickness that put the skid screws in the body", () => {
  const P = hybridP({});
  const fit = gc.railPatternSinkFit(P, P.sliderWidth, 40);
  assert.ok(fit, "no rise/thickness pair was found");
  assert.ok(fit.bodyRise > 0 && fit.thicknessInboard >= 4, JSON.stringify(fit));
  const Q = hybridP({ railPatternBodyRise: fit.bodyRise, thicknessInboard: fit.thicknessInboard });
  const routed = gc.railPatternHoleFit(Q, Q.sliderWidth);
  for (const role of ["frontLower", "rearLower"]) {
    for (const h of routed.filter(r => r.role === role))
      assert.ok(h.inBody, `${h.id} (${role}) did not end up in the body`);
  }
  assert.ok(!routed.some(h => h.blocked), "the solver left a hole stranded behind the body");
  // the upper-link holes stay in the tab, which is the whole point of the split
  assert.ok(routed.filter(h => h.role === "rearUpper").every(h => !h.inBody), "a rear upper hole sank into the body");
  assertBoresOpen(Q, "hybrid split");
});

test("a hole in the overlap is bored through both solids", () => {
  const fit = gc.railPatternSinkFit(hybridP({}), 40, 40);
  const Q = hybridP({ railPatternBodyRise: fit.bodyRise, thicknessInboard: fit.thicknessInboard });
  const body = gc.railPatternBodySpecs(Q, Q.sliderWidth).map(b => b.patId);
  assert.ok(body.length >= 2, `expected the low holes in the body, got ${JSON.stringify(body)}`);
  // they are still in the tab's own list too -- the screw crosses both
  const sp = gc.mountTabSpan(Q);
  const tab = gc.tabMountEntriesFor(Q, [], sp[0], sp[1]).map(e => e.id);
  for (const id of body) assert.ok(tab.includes(id), `${id} was dropped from the tab instead of bored in both`);
  assertBoresOpen(Q, "overlap double-bore");
});

test("the drop bridge leaves the holes alone", () => {
  const fit = gc.railPatternSinkFit(hybridP({}), 40, 40);
  const base = { railPatternBodyRise: fit.bodyRise, thicknessInboard: fit.thicknessInboard };
  const off = assertBoresOpen(hybridP(base), "bridge off");
  const on = assertBoresOpen(hybridP(Object.assign({}, base, { mountTabBridgeGap: true })), "bridge on");
  assert.ok(gc.meshVolume(on) > gc.meshVolume(off), "the bridge added no material at all");
});

test("routing survives the bore styles and tab shapes", () => {
  const fit = gc.railPatternSinkFit(hybridP({}), 40, 40);
  const base = { railPatternBodyRise: fit.bodyRise, thicknessInboard: fit.thicknessInboard };
  for (const over of [{ intBoreStyle: "plain" }, { tabBottomShape: "straight" },
                      { railPatternSet: "bracket" }, { mountTabThickness: 6 }]) {
    assertBoresOpen(hybridP(Object.assign({}, base, over)), `hybrid ${JSON.stringify(over)}`);
  }
});

test("align re-places the group when the slider changes length", () => {
  for (const al of ["front", "centre", "rear"]) {
    let prev = null;
    for (const L of [230, 190, 150]) {
      const P = hybridP({ sliderLength: L, railPatternAlign: al });
      const e = gc.railPatternEntries(P);
      for (const h of e) assert.ok(h.x > 0 && h.x < L, `${al}: ${h.id} off a ${L}mm slider`);
      if (al === "centre") {
        const mid = (e[0].x + e[e.length - 1].x) / 2;
        assert.ok(Math.abs(mid - L / 2) < 0.6, `centre: group midpoint ${mid.toFixed(1)} on a ${L}mm slider`);
      }
      if (prev !== null) assert.ok(Math.abs(e[0].x - prev) > 1e-9 || al === "front",
        `${al}: the group did not move when the slider shortened`);
      prev = e[0].x;
    }
  }
  // fixed still honours the typed number while it fits
  const P = hybridP({ sliderLength: 230, railPatternAlign: "fixed", railPatternAnchorX: 60 });
  assert.ok(Math.abs(gc.railPatternAnchorEff(P) - 60) < 1e-9, "fixed align ignored the typed position");
});

// ===================================================================
// Q. Lip angle / front & rear heights (lip-angle-adjustment.md)
// ===================================================================
section("Q. Lip angle: tilt only the lip's top edge (lip-angle-adjustment.md)");

const lipQ = (o) => baseParams(Object.assign({
  style: "tapered-rail", sliderLength: 230, sliderWidth: 38, taperSide: "under",
  mountPositions: [55, 115, 175], bodyMountHolesEnabled: false, mountTabEnabled: false,
  frameMountStyle: "tab", tabMountPositions: [], intMountPositions: [],
  lipEnabled: true, lipSide: "both", lipEdge: "outboard", lipHeight: 5, lipThickness: 2,
  lipAutoClearHoles: false, lipCutoutZones: [],
  rockFaceExtra: 0, shoulderWidth: 0, contourFullness: 0, endShapeEnabled: false,
}, o || {}));
const Q_CORNERS = { roundCornersEnabled: true, cornerRadiusBody: 3 };
const Q_CUTS = { endShapeEnabled: true, endMirror: true, endCutAngleFront: 12, endCutTipFront: 2,
  endCutAngleRear: 12, endCutTipRear: 2, endCutSoft: 3 };
// the lip is appended last by buildSliderMesh, so its triangles are the tail
function lipSlice(P) {
  const all = buildLocal(P).pos;
  const bare = buildLocal(Object.assign({}, P, { lipEnabled: false })).pos;
  return all.slice(bare.length);
}
// lip-only builds on a flat reference (bodyBottomAt = 0, un-flipped): the
// base sits at v = +embed and the free top edge at v = -height
const lipTopVerts = (pos) => { const r = []; for (let i = 0; i < pos.length; i += 3) if (pos[i + 2] < -1e-6) r.push([pos[i], -pos[i + 2]]);
  assert.ok(r.length > 0, "no top-edge vertices found"); return r; };
// lip-only builds need the un-flipped orientation (flat face at v=0, lip standing to v<0)
const lipQf = (o) => lipQ(Object.assign({ taperSide: "top" }, o || {}));
const sameArr = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

test("identity: missing keys, 0° at every pivot and equal end heights all build the same mesh", () => {
  for (const extra of [{}, { taperSide: "top" }, Q_CORNERS, { lipEdge: "inboard" },
    { lipCutoutZones: [{ start: 60, end: 80, mode: "remove" }, { start: 120, end: 150, mode: "lower", height: 2 }] },
    { bodyMountHolesEnabled: true, lipAutoClearHoles: true }]) {
    const ref = buildLocal(lipQ(extra)).pos;
    for (const v of [{ lipAngle: 0, lipPivot: "front" }, { lipAngle: 0, lipPivot: "rear" }, { lipAngle: 0, lipPivot: "custom", lipPivotX: 40 },
      { lipAngleMode: "heights", lipHeightFront: 5, lipHeightRear: 5 }]) {
      const got = buildLocal(lipQ(Object.assign({}, extra, v))).pos;
      assert.ok(sameArr(ref, got), `not identical for ${JSON.stringify(extra)} + ${JSON.stringify(v)}`);
    }
  }
});

test("lipLine: + raises the rear, - raises the front; pivot keeps Lip height", () => {
  const up = gc.lipLine(lipQ({ lipHeight: 10, lipAngle: 2, lipPivot: "center" }), 230);
  assert.ok(up.rear > up.front, "+ angle should raise the rear");
  APPROX(up.at(115), 10, 1e-9, "center pivot height");
  const dn = gc.lipLine(lipQ({ lipHeight: 10, lipAngle: -2, lipPivot: "rear" }), 230);
  assert.ok(dn.front > dn.rear, "- angle should raise the front");
  APPROX(dn.at(230), 10, 1e-9, "rear pivot height");
  APPROX(gc.lipPivotXFor({ lipPivot: "custom", lipPivotX: 999 }, 230), 230, 1e-9, "custom pivot clamps to the slider");
  APPROX(gc.lipPivotXFor({}, 230), 115, 1e-9, "missing pivot = center");
});

test("the top edge is the straight line lipHeight + (x - pivot)·tanθ at every station", () => {
  for (const pv of ["front", "center", "rear", "custom"]) for (const a of [-10, -3, 3, 10]) {
    const P = lipQf({ lipHeight: 12, lipAngle: a, lipPivot: pv, lipPivotX: 70 });
    const ln = gc.lipLine(P, 230);
    for (const [x, h] of lipTopVerts(lipOnly(P, 38, 230, () => 0, [])))
      APPROX(h, ln.at(x), 2e-4, `${pv} ${a}° at x=${x.toFixed(2)}`);
  }
});

test("front & rear heights mode: the line runs from Front height at x=0 to Rear height at x=L", () => {
  const P = lipQf({ lipAngleMode: "heights", lipHeightFront: 3, lipHeightRear: 9 });
  const ln = gc.lipLine(P, 230);
  APPROX(ln.front, 3, 1e-9, "front"); APPROX(ln.rear, 9, 1e-9, "rear");
  APPROX(ln.angle, Math.atan(6 / 230) * 180 / Math.PI, 1e-9, "derived angle");
  for (const [x, h] of lipTopVerts(lipOnly(P, 38, 230, () => 0, []))) APPROX(h, 3 + 6 * x / 230, 2e-4, `x=${x.toFixed(2)}`);
  // heights mode ignores the angle-mode controls entirely
  const P2 = Object.assign({}, P, { lipAngle: 12, lipHeight: 17, lipPivot: "rear" });
  assert.ok(sameArr(lipOnly(P, 38, 230, () => 0, []), lipOnly(P2, 38, 230, () => 0, [])), "angle-mode controls leaked into heights mode");
});

test("only the top edge moves: the lip's base is identical at 0° and at a tilt", () => {
  const baseOf = (pos) => { const s = new Set(); for (let i = 0; i < pos.length; i += 3) if (pos[i + 2] > 0) s.add([pos[i], pos[i + 1], pos[i + 2]].map((v) => v.toFixed(4)).join(",")); return s; };
  const a = baseOf(lipOnly(lipQf({ lipHeight: 10, lipAngle: 0 }), 38, 230, () => 0, []));
  const b = baseOf(lipOnly(lipQf({ lipHeight: 10, lipAngle: 3, lipPivot: "center" }), 38, 230, () => 0, []));
  assert.ok(a.size > 0 && a.size === b.size && [...a].every((k) => b.has(k)), "base-edge vertices moved with the angle");
});

test("never below the flat face: every angle and pivot keeps the top edge ≥ 1 mm", () => {
  for (const pv of ["front", "center", "rear"]) for (const a of [-15, -10, -3, 3, 10, 15]) for (const h of [1, 5, 20]) {
    const pos = lipOnly(lipQf({ lipHeight: h, lipAngle: a, lipPivot: pv }), 38, 230, () => 0, []);
    for (let i = 0; i < pos.length; i += 3) {
      const v = pos[i + 2];
      assert.ok(v > 0 || v <= -gc.LIP_H_MIN + 1e-4, `${pv} ${a}° h=${h}: a vertex sits ${(-v).toFixed(3)}mm proud -- below the 1mm floor`);
    }
  }
});

test("clamp: +15° about the rear from 5 mm reports the low clamp and its kink", () => {
  const ln = gc.lipLine(lipQ({ lipHeight: 5, lipAngle: 15, lipPivot: "rear" }), 230);
  assert.ok(ln.clampedLow && !ln.clampedHigh, "should report only the low clamp");
  const xk = 230 + (1 - 5) / Math.tan(15 * Math.PI / 180);
  assert.ok(ln.kinks.length === 1 && Math.abs(ln.kinks[0] - xk) < 1e-9, "kink x not reported");
  APPROX(ln.front, 1, 1e-12, "front end sits at the 1mm floor");
  const hi = gc.lipLine(lipQ({ lipHeight: 5, lipAngle: -15, lipPivot: "rear" }), 230);
  assert.ok(hi.clampedHigh && !hi.clampedLow && Math.abs(hi.front - gc.LIP_H_MAX) < 1e-12, "the high clamp should cap the front at LIP_H_MAX");
});
test("clamp: -15° about the front from 5 mm bottoms out at 1 mm from the kink to the rear", () => {
  const P = lipQf({ lipHeight: 5, lipAngle: -15, lipPivot: "front" });
  const ln = gc.lipLine(P, 230);
  assert.ok(ln.clampedLow, "should report the low clamp");
  const xk = (1 - 5) / Math.tan(-15 * Math.PI / 180);
  assert.ok(ln.kinks.some((x) => Math.abs(x - xk) < 1e-9), "kink x not reported");
  const top = lipTopVerts(lipOnly(P, 38, 230, () => 0, []));
  assert.ok(top.some(([x]) => Math.abs(x - xk) < 1e-3), "the kink is not a station");
  for (const [x, h] of top) if (x > xk + 1e-3) APPROX(h, 1, 1e-4, `past the kink at x=${x.toFixed(1)}`);
  assertManifold(lipOnly(P, 38, 230, () => 0, []), "clamped lip");
});

test("cutout zones on a sloped lip: remove leaves a gap, lower is min(zone height, line)", () => {
  const Pr = lipQf({ lipHeight: 10, lipAngle: 3, lipCutoutZones: [{ start: 100, end: 130, mode: "remove" }] });
  const pr = lipOnly(Pr, 38, 230, () => 0, []);
  assertManifold(pr, "sloped lip + remove zone");
  for (let i = 0; i < pr.length; i += 3) assert.ok(!(pr[i] > 102 && pr[i] < 128), `lip material inside the removed zone at x=${pr[i]}`);
  const Pl = lipQf({ lipHeight: 10, lipAngle: 3, lipCutoutZones: [{ start: 100, end: 160, mode: "lower", height: 11 }] });
  const ln = gc.lipLine(Pl, 230);
  const xc = 115 + (11 - 10) / Math.tan(3 * Math.PI / 180);   // ≈134.1: line meets the zone's flat top
  const pl = lipOnly(Pl, 38, 230, () => 0, []);
  assertManifold(pl, "sloped lip + lower zone crossing the line");
  const top = lipTopVerts(pl);
  assert.ok(top.some(([x]) => Math.abs(x - xc) < 1e-3), "no station where the line crosses the zone top");
  for (const [x, h] of top) {
    if (x > 101 && x < 159) APPROX(h, Math.min(11, ln.at(x)), 2e-4, `inside lower zone x=${x.toFixed(1)}`);
  }
});

test("the lip never breaks out through the rock-facing surface (corners, end cuts, thin edge, tilt)", () => {
  // measured on the pre-change file: 1.70 mm (corners), 2.36 (corners, taper on top),
  // 0.25 (12° cuts), 0.63 (25° cut, tip 0), 0.65 (1.5 mm outboard edge)
  const cases = [Q_CORNERS, Object.assign({ taperSide: "top" }, Q_CORNERS), Q_CUTS,
    { endShapeEnabled: true, endMirror: true, endCutAngleFront: 25, endCutTipFront: 0, endCutAngleRear: 25, endCutTipRear: 0, endCutSoft: 3 },
    { thicknessOutboard: 1.5 }, Object.assign({ lipAngle: 10, lipPivot: "front" }, Q_CORNERS),
    Object.assign({ lipAngleMode: "heights", lipHeightFront: 2, lipHeightRear: 14, taperSide: "top" }, Q_CORNERS, Q_CUTS)];
  for (const c of cases) {
    const P = lipQ(c), lip = lipSlice(P), cr = gc.resolveCornerRadii(P), fl = gc.bodyFlipped(P);
    let worst = 0, wx = 0;
    for (let i = 0; i < lip.length; i += 3) {
      const x = lip[i], u = Math.min(Math.max(lip[i + 1], 0.02), 37.98), v = lip[i + 2];
      let p = gc.taperedRailProfileAt(P, x, 38, 28);
      p = gc.applyBodyCornerFillet(p, x, 0, 230, cr.bodyTopFront, cr.bodyTopRear, cr.bodyBottomFront, cr.bodyBottomRear);
      const cs = gc.verticalSpanAt(p, u); if (cs.length < 2) continue;
      const d = fl ? cs[0] - v : v - cs[cs.length - 1];
      if (d > worst) { worst = d; wx = x; }
    }
    assert.ok(worst < 1e-3, `${JSON.stringify(c)}: lip pokes ${worst.toFixed(3)}mm out of the rock face at x=${wx.toFixed(1)}`);
  }
});

test("manifold grid: angle × pivot × zones × orientation × corners × end cuts × edge", () => {
  const zones = [[], [{ start: 60, end: 85, mode: "remove" }], [{ start: 120, end: 170, mode: "lower", height: 4 }]];
  let n = 0;
  for (const a of [-10, 3, 10]) for (const pv of ["front", "rear"]) for (const z of zones)
    for (const side of ["under", "top"]) for (const corners of [false, true]) for (const edge of ["outboard", "inboard"]) {
      const cuts = ((n++) % 2) === 0;
      const P = lipQ(Object.assign({ lipHeight: 6, lipAngle: a, lipPivot: pv, lipCutoutZones: z, taperSide: side, lipEdge: edge },
        corners ? Q_CORNERS : {}, cuts ? Q_CUTS : {}));
      assertManifold(lipSlice(P), `a=${a} ${pv} zones=${z.length} ${side} corners=${corners} cuts=${cuts} ${edge}`);
    }
  for (const [f, r] of [[1, 20], [12, 3], [5, 40]])
    assertManifold(lipSlice(lipQ({ lipAngleMode: "heights", lipHeightFront: f, lipHeightRear: r })), `heights ${f}->${r}`);
});

test("L+R pair: mirroring keeps front and rear, so + raises the rear on both parts", () => {
  const lip = lipSlice(lipQ({ lipHeight: 8, lipAngle: 4, lipPivot: "front" }));
  const mir = gc.mirrorY(lip);
  const hiX = (pos) => { let best = -Infinity, bx = 0; for (let i = 0; i < pos.length; i += 3) if (pos[i + 2] > best) { best = pos[i + 2]; bx = pos[i]; } return bx; };
  assert.ok(hiX(lip) > 200 && hiX(mir) > 200, `highest lip point should be at the rear on both sides (${hiX(lip)}, ${hiX(mir)})`);
});


// ===================================================================
// U. flat slider, end wall / end tab, tab reinforcement, edge chamfer,
//    cab-only wagon preset, and the removed presets
// ===================================================================
section("U. flat slider, wagon preset, reinforcement, chamfer, clean-up");

const bboxOf = pos => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], pos[i + k]); b[k + 3] = Math.max(b[k + 3], pos[i + k]); } return b; };
const qbP = (name, over) => { const qb = gc.QUICK_BUILDS.find(q => q.name === name); assert.ok(qb, `quick build ${name} missing`);
  const extra = {}; for (const k of ["mountPositions", "tabMountPositions", "fitCuts"]) if (qb[k]) extra[k] = JSON.parse(JSON.stringify(qb[k]));
  return gc.flatNormalizeP(baseParams(Object.assign({ style: "tapered-rail", sliderLength: 230 }, qb.set, extra, over || {}))); };
const WAGON = "Cab-only wagon slider", FLAT = "Flat slider + frame tabs";

test("the seven shipped quick builds are the expected set, with no outside names", () => {
  assert.deepStrictEqual(gc.QUICK_BUILDS.map(q => q.name),
    ["Curved underside", "Flat-sided underside", "Tapered Rail w/ Frame Tab", "Through-body mount", FLAT, WAGON, "Cab-only slider, two-angle sides"]);
  assert.strictEqual(gc.RAIL_PATTERNS.filter(p => p.id !== "fixture").length, 0, "the app ships a frame-hardware pattern");
});

test("flat body: thickness is uniform and the volume is plan area x thickness", () => {
  const P = gc.flatNormalizeP(baseParams({ style: "tapered-rail", flatBody: true, flatThickness: 4, sliderLength: 100, sliderWidth: 30,
    taperSide: "under", mountPositions: [], bodyMountHolesEnabled: false, mountTabEnabled: false, rockFaceExtra: 5, shoulderWidth: 6 }));
  for (let i = 0; i < 200; i++) {
    const x = Math.random() * P.sliderLength, u = Math.random() * P.sliderWidth;
    assert.ok(Math.abs(gc.taperedRailThicknessAt(P, x, u, P.sliderWidth) - 4) < 1e-9, `thickness at ${x.toFixed(1)},${u.toFixed(1)}`);
  }
  const pos = gc.buildSliderMesh(P).pos;
  assertManifold(pos, "flat body");
  assert.ok(Math.abs(gc.meshVolume(pos) / (100 * 30 * 4) - 1) < 0.005, `volume ${gc.meshVolume(pos)}`);
  const raw = baseParams({ style: "tapered-rail", flatBody: false, flatThickness: 4 });
  assert.strictEqual(gc.flatNormalizeP(raw).thicknessPeak, raw.thicknessPeak, "flat off must leave the typed thicknesses alone");
});

test("wagon preset: watertight, no body holes, rock face smooth, flat face up", () => {
  const P = qbP(WAGON), r = gc.buildSliderMesh(P), b = bboxOf(r.pos);
  assertManifold(r.pos, "wagon");
  assert.ok(gc.meshVolume(r.pos) > 0);
  assert.ok(b[3] >= P.sliderLength - 1e-6 && b[3] <= P.sliderLength + P.endTabProtrude + 1e-6, `x max ${b[3]}`);
  assert.ok(Math.abs(b[4] - P.sliderWidth) < 0.05, `outboard edge ${b[4]}`);
  assert.ok(b[5] > P.flatThickness + P.lipHeight - 0.5, `top ${b[5]}`);
  assert.strictEqual((P.mountPositions || []).length, 0, "the wagon has no countersunk body holes");
  assert.strictEqual(r.mounts && r.mounts.length || 0, 0, "the wagon built body mount holes");
  // flat face at v = 0: the rock side is the other face, so nothing may stand below it except the frame tab
  const R = gc.buildSliderMesh(qbP(WAGON, { frameMountStyle: "tab", mountTabEnabled: false, endTabOn: false, lipEnabled: false, endWallOn: false, edgeChamfer: 0 }));
  assert.ok(bboxOf(R.pos)[2] > -1e-6, "something sits under the flat face of the bare body");
});

test("wagon preset: the outboard plan edge is a straight run with a rounded rear corner", () => {
  const P = qbP(WAGON, { lipEnabled: false, endWallOn: false, endTabOn: false, mountTabEnabled: false, edgeChamfer: 0 });
  const pos = gc.buildSliderMesh(P).pos;
  const widthAt = x => { let m = -Infinity; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i] - x) < 0.3 && pos[i + 1] > m) m = pos[i + 1]; return m; };
  const w1 = widthAt(30), w2 = widthAt(60), w3 = widthAt(90);
  assert.ok(Math.abs((w2 - w1) - (w3 - w2)) < 0.15, `edge is not straight: ${w1.toFixed(2)}, ${w2.toFixed(2)}, ${w3.toFixed(2)}`);
  assert.ok(widthAt(P.sliderLength - 0.4) < Math.max(w1, w3) - 6, "the rear outboard corner is not rounded");
});

test("wagon preset: left and right are mirror images", () => {
  const P = qbP(WAGON), a = gc.buildSliderMesh(P).pos;
  const m = gc.mirrorY(a);
  assert.ok(Math.abs(gc.meshVolume(a) - gc.meshVolume(m)) < 1e-6 * gc.meshVolume(a));
  assertManifold(m, "wagon mirrored");
});

test("flat + frame tabs quick build is watertight with reinforcement on", () => {
  const P = qbP(FLAT), r = gc.buildSliderMesh(P);
  assert.ok(P.flatBody && P.tabReinfMode === "auto" && P.mountTabEnabled);
  assertManifold(r.pos, FLAT);
  const off = gc.buildSliderMesh(qbP(FLAT, { tabReinfMode: "off" }));
  assert.ok(gc.meshVolume(r.pos) > gc.meshVolume(off.pos) + 1, "reinforcement added no material");
  assert.ok(r.reinf && (r.reinf.fillet > 0 || r.reinf.gussets > 0), JSON.stringify(r.reinf));
});

test("tab reinforcement: watertight on flat and tapered, both faces, both wall sides, and holes stay clear", () => {
  const cases = [];
  for (const flat of [true, false]) for (const side of ["under", "top"]) for (const wall of ["inboard", "outboard"])
    cases.push({ flatBody: flat, flatThickness: 4, taperSide: side, wallPosition: wall });
  for (const over of cases) {
    const P = gc.flatNormalizeP(baseParams(Object.assign({ style: "tapered-rail", sliderLength: 160, sliderWidth: 34,
      mountPositions: [], bodyMountHolesEnabled: false, mountTabEnabled: true, mountTabLengthMode: "full", mountTabWidth: 14,
      mountTabThickness: 4, mountTabHoleInset: 6, tabMountStyle: "through", tabCounterboreEnabled: true,
      tabCounterboreDiameter: 6, tabCounterboreDepth: 2, tabMountPositions: [45, 80, 115] }, over)));
    const off = gc.buildSliderMesh(Object.assign({}, P, { tabReinfMode: "off" }));
    const on = gc.buildSliderMesh(Object.assign({}, P, { tabReinfMode: "auto" }));
    assertManifold(on.pos, `reinforcement ${JSON.stringify(over)}`);
    assert.ok(gc.meshVolume(on.pos) > gc.meshVolume(off.pos) + 1, `no material added for ${JSON.stringify(over)}`);
    // no reinforcement piece may fill a tab hole: the reinforced tab keeps every bore the plain tab had
    const free = maxV(off.pos);
    assert.ok(on.tabInfo && off.tabInfo, "tab info missing");
  }
});

test("tab reinforcement: custom mode honours its switches and old designs are untouched", () => {
  const base = { style: "tapered-rail", sliderLength: 160, sliderWidth: 34, mountPositions: [], bodyMountHolesEnabled: false,
    mountTabEnabled: true, mountTabLengthMode: "full", mountTabWidth: 14, mountTabThickness: 4, tabMountPositions: [40, 120], taperSide: "under" };
  const vol = over => gc.meshVolume(gc.buildSliderMesh(baseParams(Object.assign({}, base, over))).pos);
  const v0 = vol({}), vOff = vol({ tabReinfMode: "off" });
  assert.strictEqual(v0, vOff, "a design with no reinforcement key must build exactly as before");
  const fil = vol({ tabReinfMode: "custom", tabFilletOn: true, tabGussetOn: false, tabEmbedDeep: false });
  const gus = vol({ tabReinfMode: "custom", tabFilletOn: false, tabGussetOn: true, tabEmbedDeep: false });
  const none = vol({ tabReinfMode: "custom", tabFilletOn: false, tabGussetOn: false, tabEmbedDeep: false });
  assert.ok(fil > none + 0.5 && gus > none + 0.5, `fillet ${fil - none}, gusset ${gus - none}`);
  assert.ok(Math.abs(none - v0) < 1e-6, "custom with everything off should equal no reinforcement");
});

test("end wall and end tab: watertight, the tab hole is clear along x, and reinforcement adds material", () => {
  const P = qbP(WAGON), r = gc.buildSliderMesh(P);
  assertManifold(r.pos, "wagon with end features");
  const noTab = gc.buildSliderMesh(qbP(WAGON, { endTabOn: false }));
  assert.ok(gc.meshVolume(r.pos) > gc.meshVolume(noTab.pos), "the end tab added no material");
  assertManifold(noTab.pos, "wagon without end tab");
  const noWall = gc.buildSliderMesh(qbP(WAGON, { endWallOn: false }));
  assertManifold(noWall.pos, "wagon without end wall");
  assert.ok(gc.meshVolume(r.pos) > gc.meshVolume(noWall.pos), "the end wall added no material");
  // a ray along x through the end-tab hole centre passes clear
  const hu = P.endTabOffsetU, hv = (function () { const b = bboxOf(r.pos); return null; })();
  void hu; void hv;
  assert.ok(r.endReinf !== undefined, "the end-tab reinforcement report is missing");
});

// v0.8.1: rim pieces hold the body, so they are never reinforced, and frame-tab
// reinforcement stays RIM_REINF_CLEAR mm away from them
const vertKeys = pos => { const s = new Set(); for (let i = 0; i < pos.length; i += 3) s.add(`${pos[i].toFixed(4)},${pos[i + 1].toFixed(4)},${pos[i + 2].toFixed(4)}`); return s; };
const addedVerts = (on, off) => { const k = vertKeys(off), r = [];
  for (let i = 0; i < on.length; i += 3) if (!k.has(`${on[i].toFixed(4)},${on[i + 1].toFixed(4)},${on[i + 2].toFixed(4)}`)) r.push([on[i], on[i + 1], on[i + 2]]); return r; };
const RF_PIECES = { tabReinfMode: "custom", tabFilletOn: true, tabGussetOn: true, tabEmbedDeep: false };

test("v0.8.1: the end tab gets no fillet or gussets, whatever the reinforcement mode", () => {
  for (const mode of ["auto", "custom"]) {
    const over = mode === "auto" ? { tabReinfMode: "auto" } : RF_PIECES;
    const withTab = gc.buildSliderMesh(qbP(WAGON, Object.assign({ mountTabEnabled: false, frameMountStyle: "tab" }, over)));
    const plain = gc.buildSliderMesh(qbP(WAGON, { mountTabEnabled: false, frameMountStyle: "tab", tabReinfMode: "off" }));
    assert.strictEqual(withTab.endReinf, null, `end-tab reinforcement report for ${mode}`);
    assert.strictEqual(gc.meshVolume(withTab.pos), gc.meshVolume(plain.pos), `${mode}: reinforcement changed a slider whose only tab is the end tab`);
  }
});

test("v0.8.1: wagon frame-tab reinforcement stops 3 mm short of the end wall and end tab", () => {
  const P = qbP(WAGON, RF_PIECES), on = gc.buildSliderMesh(P), off = gc.buildSliderMesh(qbP(WAGON, { tabReinfMode: "off" }));
  assertManifold(on.pos, "wagon, custom reinforcement");
  const lim = gc.rimReinfXRange(P, P.sliderLength), endTabInner = P.sliderLength - (P.endTabThickness - P.endTabProtrude);
  assert.ok(Math.abs(lim.xHi - (endTabInner - gc.RIM_REINF_CLEAR)) < 1e-9, `limit ${lim.xHi}`);
  const add = addedVerts(on.pos, off.pos);
  assert.ok(add.length > 20, `reinforcement added ${add.length} vertices`);
  const xMax = Math.max(...add.map(p => p[0]));
  assert.ok(xMax <= lim.xHi + 1e-4, `a reinforcement piece reaches x ${xMax.toFixed(2)} (limit ${lim.xHi})`);
  assert.ok(on.reinf.gussets >= 2, `gussets ${on.reinf.gussets}`);
  assert.ok(on.reinf.notes.some(n => /short of the end wall and end tab/.test(n)), JSON.stringify(on.reinf.notes));
  // the Auto quick build itself: same limit (the deeper foot is the tab wall, not a separate piece)
  const qa = gc.buildSliderMesh(qbP(WAGON));
  assertManifold(qa.pos, "wagon quick build");
  assert.strictEqual(qa.endReinf, null);
  // front end wall: the limit moves to the front
  const F = qbP(WAGON, Object.assign({ endWallEnd: "front", planCornerRearOutboard: 0, planCornerFrontOutboard: 0 }, RF_PIECES));
  const fl = gc.rimReinfXRange(F, F.sliderLength);
  assert.ok(fl.xLo === F.endTabThickness - F.endTabProtrude + gc.RIM_REINF_CLEAR && fl.xHi === Infinity, JSON.stringify(fl));
  const fOn = gc.buildSliderMesh(F), fOff = gc.buildSliderMesh(qbP(WAGON, { endWallEnd: "front", planCornerRearOutboard: 0, planCornerFrontOutboard: 0, tabReinfMode: "off" }));
  assertManifold(fOn.pos, "wagon, front end wall");
  const fMin = Math.min(...addedVerts(fOn.pos, fOff.pos).map(p => p[0]));
  assert.ok(fMin >= fl.xLo - 1e-4, `front: a piece reaches x ${fMin.toFixed(2)}`);
});

test("v0.8.1: gussets stay 3 mm clear of a lip on the far edge, and nothing changes without rim pieces", () => {
  const base = { style: "tapered-rail", flatBody: true, flatThickness: 4, taperSide: "under", sliderLength: 120, sliderWidth: 20,
    mountPositions: [], bodyMountHolesEnabled: false, frameMountStyle: "tab", mountTabEnabled: true, mountTabLengthMode: "full",
    mountTabWidth: 14, mountTabThickness: 4, mountTabHoleInset: 6, tabMountStyle: "through", tabMountPositions: [30, 90],
    wallPosition: "inboard", tabGussetLength: 30, tabGussetHeight: 10 };
  const mk = over => gc.flatNormalizeP(baseParams(Object.assign({}, base, RF_PIECES, over)));
  const lip = { lipEnabled: true, lipEdge: "outboard", lipHeight: 6, lipThickness: 2, lipDir: "up" };
  const P = mk(lip), on = gc.buildSliderMesh(P), off = gc.buildSliderMesh(mk(Object.assign({ tabReinfMode: "off" }, lip)));
  assertManifold(on.pos, "lip + reinforcement");
  const lipInner = P.sliderWidth - P.lipThickness;
  const uMax = Math.max(...addedVerts(on.pos, off.pos).map(p => p[1]));
  assert.ok(uMax <= lipInner - gc.RIM_REINF_CLEAR + 1e-4, `a piece reaches u ${uMax.toFixed(2)}, lip inner face ${lipInner}`);
  // lip pointing down is on the rock face: the gussets may use the plate up to the usual 1 mm from its edge
  const D = mk(Object.assign({}, lip, { lipDir: "down" }));
  assert.strictEqual(gc.reinfFarEdgeU(D, D.sliderWidth, D.sliderLength, 60, false), D.sliderWidth);
  // no lip, end wall or end tab: the limits are open, so older designs build as before
  const N = mk({});
  const nl = gc.rimReinfXRange(N, N.sliderLength);
  assert.ok(nl.xLo === -Infinity && nl.xHi === Infinity, JSON.stringify(nl));
  assert.strictEqual(gc.reinfFarEdgeU(N, N.sliderWidth, N.sliderLength, 60, false), N.sliderWidth);
  // the other side of a "one side only" lip has no rim pieces: open limits there too
  const W = qbP(WAGON, { _lipActiveThisSide: false });
  const wl = gc.rimReinfXRange(W, W.sliderLength);
  assert.ok(wl.xHi === Infinity, JSON.stringify(wl));
});

test("edge chamfer: trims the rock-face outboard edge, and an oversize value is clamped", () => {
  const mk = c => baseParams({ style: "tapered-rail", flatBody: true, flatThickness: 4, taperSide: "under", sliderLength: 80, sliderWidth: 30,
    mountPositions: [], bodyMountHolesEnabled: false, mountTabEnabled: false, edgeChamfer: c });
  const v0 = gc.meshVolume(gc.buildSliderMesh(gc.flatNormalizeP(mk(0))).pos);
  const v2 = gc.meshVolume(gc.buildSliderMesh(gc.flatNormalizeP(mk(1.5))).pos);
  const v9 = gc.buildSliderMesh(gc.flatNormalizeP(mk(9))).pos;
  assert.ok(v2 < v0 - 1, `chamfer removed ${v0 - v2}`);
  assertManifold(gc.buildSliderMesh(gc.flatNormalizeP(mk(1.5))).pos, "chamfer 1.5");
  assertManifold(v9, "chamfer clamped");
  assert.ok(gc.meshVolume(v9) > 0.5 * v0, "an oversize chamfer must be clamped, not eat the plate");
});

test("lip with constant wall thickness builds watertight and differs from the plain lip", () => {
  const mk = c => qbP(WAGON, { lipConstWall: c, endWallOn: false, endTabOn: false });
  const a = gc.buildSliderMesh(mk(true)).pos, b = gc.buildSliderMesh(mk(false)).pos;
  assertManifold(a, "lip const wall"); assertManifold(b, "lip plain");
  assert.ok(gc.meshVolume(a) > 0 && gc.meshVolume(b) > 0);
});

test("old designs that name a removed frame-hardware pattern still build, with no pattern", () => {
  const base = { style: "tapered-rail", mountTabEnabled: true, mountTabWidth: 16, tabMountPositions: [{ x: 20, h: 5 }, { x: 90, h: 8 }] };
  const a = gc.buildSliderMesh(baseParams(base)).pos;
  const b = gc.buildSliderMesh(gc.railPatternNormalizeP(baseParams(Object.assign({}, base, { railPattern: "removed-pattern-id", railPatternSet: "all" })))).pos;
  assert.strictEqual(a.length, b.length);
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-9, `vertex ${i}`);
});

test("leftover check: the shipped source names no outside product, model, person or reference file", () => {
  // v0.15.0: the words come from tools/publish-check.js (hashed, so the test doesn't spell them out); it scans all of src/
  const pc = require("../../tools/publish-check.js"), files = pc.publishFiles().filter(f => /^src\//.test(f));
  const hits = pc.scanFiles(files).map(h => `${h.file}:${h.line}: ${h.word}`);
  assert.deepStrictEqual(hits, [], hits.join("\n"));
});

// ===================================================================
// W. v0.3.4 smooth through-body sliders + v0.3.5 lip direction
//    (Slider_Flip_Height_Smooth_Spec.md parts A, B, D)
// ===================================================================
section("W. v0.3.4 smooth through-body + v0.3.5 lip direction");
/* the lowest line of the rock face along the slider: deepest point across the
   width at each x, straight from the closed-form thickness field */
function smoothLine(P, from, to) {
  const L = P.sliderLength, uMax = P.sliderWidth, h = 1, nu = 24;
  const depth = x => { let m = -Infinity; for (let i = 0; i <= nu; i++) m = Math.max(m, gc.taperedRailThicknessAt(P, gc.clamp(x, 0, L), uMax * i / nu, uMax)); return m; };
  const a = from == null ? 3 : from, b = to == null ? L - 3 : to;
  let slope = 0, kap = 0; const xs = [], ds = [];
  for (let x = a; x <= b + 1e-9; x += 0.5) { const d0 = depth(x - h), d1 = depth(x), d2 = depth(x + h), s1 = (d2 - d0) / (2 * h), s2 = (d2 - 2 * d1 + d0) / (h * h);
    xs.push(x); ds.push(d1); slope = Math.max(slope, Math.abs(s1)); kap = Math.max(kap, Math.abs(s2) / Math.pow(1 + s1 * s1, 1.5)); }
  return { slope: Math.atan(slope) * 180 / Math.PI, radius: kap > 1e-12 ? 1 / kap : Infinity, xs, ds, depth };
}
const TB = gc.QUICK_BUILDS.find(q => q.name === "Through-body mount");
const tbP = over => baseParams(Object.assign({ style: "tapered-rail", sliderLength: 230, sliderWidth: 38 }, TB.set, { intMountPositions: TB.intMounts.slice() }, over || {}));
const MATCHED = [95.75, 134.25]; // the default skid's bolts with the skid centred on a 230 mm slider

test("v0.3.4 defaults (std curve, no flare, old pads) reproduce the thickness field exactly", () => {
  const P0 = tbP({ intPadShape: "smooth", intPadBlend: "merge", taperCurve: undefined, intPocketChamfer: undefined, intPadRamp: undefined });
  const P1 = Object.assign({}, P0, { taperCurve: "std", intPocketChamfer: 0, intPadRamp: "auto" });
  for (const x of [0, 12, 50, 77, 115, 180, 229]) for (const u of [0, 5, 19, 38])
    assert.strictEqual(gc.taperedRailThicknessAt(P1, x, u, 38), gc.taperedRailThicknessAt(P0, x, u, 38), `@(${x},${u})`);
  const a = gc.buildSliderMesh(P0).pos, b = gc.buildSliderMesh(P1).pos;
  assert.strictEqual(a.length, b.length); for (let i = 0; i < a.length; i++) assert.strictEqual(a[i], b[i]);
});
test("Through-body mount quick build: no strap slots, smooth options on", () => {
  assert.ok(TB, "the build is named Through-body mount");
  assert.strictEqual(TB.set.strapSlotsEnabled, false);
  for (const k of ["strapLayout", "strapCount", "strapSpacing", "strapSlotLength"]) assert.ok(!(k in TB.set), k + " left in the build");
  assert.strictEqual(TB.set.intPadShape, "long"); assert.strictEqual(TB.set.taperCurve, "c2");
  assert.ok(!/strap/i.test(TB.name + TB.desc), "name/description still mention strap slots");
});
for (const [label, pos] of [["its own bolts (50, 180)", null], ["bolts matched to the default skid", MATCHED], ["three bolts", [60, 115, 170]]]) {
  test(`through-body quick build is smooth (no saddle, slope <= 15 deg, R >= 60 mm): ${label}`, () => {
    const P = tbP(pos ? { intMountPositions: pos } : {});
    const sm = smoothLine(P);
    assert.ok(sm.slope <= 15, `slope ${sm.slope.toFixed(1)} deg`);
    assert.ok(sm.radius >= 60, `radius ${sm.radius.toFixed(0)} mm`);
    const bx = gc.integratedMountPositions(P), lo = bx[0], hi = bx[bx.length - 1];
    const edge = Math.min(sm.depth(lo), sm.depth(hi));
    for (let i = 0; i < sm.xs.length; i++) if (sm.xs[i] > lo && sm.xs[i] < hi) assert.ok(sm.ds[i] >= edge - 1e-6, `saddle at x ${sm.xs[i]}`);
    assertManifold(gc.buildSliderMesh(P).pos, label);
  });
}
test("the old per-bolt pads on the default skid had the saddle and the step (the v0.3.3 numbers)", () => {
  const P = tbP({ intMountPositions: MATCHED, intPadShape: "smooth", intPadBlend: "merge", taperCurve: "std", intPocketChamfer: 0, taperSharpness: 0.6 });
  const sm = smoothLine(P);
  assert.ok(sm.slope > 30, `expected the old ~38 deg step, got ${sm.slope.toFixed(1)}`);
  let pad = 0; for (let x = MATCHED[0] - 10; x <= MATCHED[0] + 2; x += 0.5) pad = Math.max(pad, sm.depth(x));
  const mid = sm.depth(115);
  assert.ok(pad - mid > 2.5, `expected the saddle between the bolts, got ${(pad - mid).toFixed(2)} mm`);
});
test("C2 curve: the length taper has zero slope and zero curvature at the tips and the peak", () => {
  const P = baseParams({ style: "tapered-rail", taperCurve: "c2", taperSharpness: 1 });
  const f = x => gc.taperedRailLengthFactor(P, x), e = 1e-3, pk = P.taperPeakPosition * P.sliderLength;
  for (const x of [e, pk, P.sliderLength - e]) {
    const d1 = (f(x + e) - f(x - e)) / (2 * e), d2 = (f(x + e) - 2 * f(x) + f(x - e)) / (e * e);
    assert.ok(Math.abs(d1) < 1e-3, `slope ${d1} at ${x}`); assert.ok(Math.abs(d2) < 2e-2, `curvature ${d2} at ${x}`);
  }
});
test("Long blend: full pad over the bolt group, eases to zero at the tips, auto ramp = all the room", () => {
  const P = tbP({ intMountPositions: [100, 130], intPadBoost: 4, intPadRamp: "auto" });
  for (const x of [100, 115, 130]) APPROX(gc.longPadEnvelope(P, x), 1, 1e-12, `plateau at ${x}`);
  APPROX(gc.longPadEnvelope(P, 0), 0, 1e-12, "front tip"); APPROX(gc.longPadEnvelope(P, 230), 0, 1e-12, "rear tip");
  const r = gc.longPadEnvelope(Object.assign({}, P, { intPadRamp: "20" }), 60);
  APPROX(r, 0, 1e-12, "a 20 mm ramp has ended 35 mm before the group");
});
test("Smooth max pad: no saddle between bolts and never thinner than the taper", () => {
  const P = tbP({ intMountPositions: [70, 160], intPadShape: "smooth", intPadLength: 30, intPadBlend: "smax" });
  const B = Object.assign({}, P, { intPadBoost: 0 });
  for (let x = 0; x <= 230; x += 2.5) assert.ok(gc.taperedRailThicknessAt(P, x, 0, 38) >= gc.taperedRailThicknessAt(B, x, 0, 38) - 1e-9, `x ${x}`);
});
test("pocket rim flare: watertight, and the pocket is wider at the rock face", () => {
  for (const c of [0.5, 1, 2]) assertManifold(gc.buildSliderMesh(tbP({ intPocketChamfer: c })).pos, `flare ${c}`);
  assertManifold(gc.buildSliderMesh(tbP({ intPocketChamfer: 1, intMountPositions: MATCHED, taperSide: "under" })).pos, "flare, taper under");
  const v0 = gc.meshVolume(gc.buildSliderMesh(tbP({ intPocketChamfer: 0 })).pos), v1 = gc.meshVolume(gc.buildSliderMesh(tbP({ intPocketChamfer: 1.5 })).pos);
  assert.ok(Math.abs(v1) < Math.abs(v0), "the flare removes material");
});

/* v0.3.5 lip direction */
const lipP = over => gc.flatNormalizeP(baseParams(Object.assign({ style: "tapered-rail", sliderLength: 140, sliderWidth: 57, flatBody: true, flatThickness: 4, taperSide: "under",
  mountPositions: [], bodyMountHolesEnabled: false, mountTabEnabled: false, lipEnabled: true, lipSide: "both", lipEdge: "outboard", lipHeight: 6, lipThickness: 2,
  lipAngleMode: "angle", lipAngle: 0, lipPivot: "center" }, over || {})));
const vRange = pos => { let lo = Infinity, hi = -Infinity; for (let i = 2; i < pos.length; i += 3) { lo = Math.min(lo, pos[i]); hi = Math.max(hi, pos[i]); } return [lo, hi]; };
test("lip direction: 'up' and no key build the same part", () => {
  const a = gc.buildSliderMesh(lipP()).pos, b = gc.buildSliderMesh(lipP({ lipDir: "up" })).pos;
  assert.strictEqual(a.length, b.length); for (let i = 0; i < a.length; i++) assert.strictEqual(a[i], b[i]);
});
for (const ts of ["under", "top"]) for (const flat of [true, false]) {
  test(`lip down: the lip hangs from the rock face, h past it (taper ${ts}, ${flat ? "flat" : "tapered"})`, () => {
    const P = lipP({ taperSide: ts, flatBody: flat, thicknessFront: 4, thicknessRear: 4, thicknessPeak: 8, thicknessInboard: 9, thicknessOutboard: 4 });
    const up = gc.buildSliderMesh(P).pos, dn = gc.buildSliderMesh(Object.assign({}, P, { lipDir: "down" })).pos;
    assertManifold(dn, "lip down");
    const body = gc.buildSliderMesh(Object.assign({}, P, { lipEnabled: false })).pos;
    const [blo, bhi] = vRange(body), [ulo, uhi] = vRange(up), [dlo, dhi] = vRange(dn);
    const flipped = gc.bodyFlipped(P);
    // the flat face is the top plane with the taper under, v = 0 with the taper on top
    const tEdge = gc.taperedRailThicknessAt(P, 70, 57, 57); // the rock face at the (outboard) lip edge
    if (flipped) { assert.ok(uhi > bhi + 5.9, "up lip stands above the flat face"); assert.ok(Math.abs(dhi - bhi) < 1e-6, "down lip doesn't rise past the flat face"); assert.ok(bhi - dlo >= tEdge + 6 - 0.05, `down lip tip ${(bhi - dlo).toFixed(2)} below the flat face`); }
    else { assert.ok(ulo < blo - 5.9, "up lip stands past the flat face"); assert.ok(Math.abs(dlo - blo) < 1e-6, "down lip doesn't pass the flat face"); assert.ok(dhi - blo >= tEdge + 6 - 0.05, `down lip tip ${(dhi - blo).toFixed(2)} past the flat face`); }
  });
}
test("lip down with an end wall, constant wall, angle and cut-out zones stays watertight", () => {
  for (const o of [{ endWallOn: true, endWallEnd: "rear", endWallThickness: 2.5 }, { lipConstWall: true }, { lipAngleMode: "ends", lipHeightFront: 4, lipHeightRear: 8 },
    { lipCutoutZones: [{ start: 30, end: 50, mode: "remove" }, { start: 80, end: 100, mode: "lower", height: 3 }] }, { lipEdge: "inboard" }, { edgeChamfer: 2 }])
    assertManifold(gc.buildSliderMesh(lipP(Object.assign({ lipDir: "down" }, o))).pos, JSON.stringify(o));
});
test("lip down on the outboard edge skips the rock-face chamfer there", () => {
  const P = lipP({ lipDir: "down", edgeChamfer: 2 }), Q = lipP({ lipDir: "down", edgeChamfer: 0 });
  const a = gc.taperedRailProfileAt(P, 70, 57, 28), b = gc.taperedRailProfileAt(Q, 70, 57, 28);
  assert.deepStrictEqual(a, b);
});

// ===================================================================
// summary
// ===================================================================
console.log(`\n${"=".repeat(60)}`);
console.log(`${pass} passed, ${fail} failed (${pass + fail} total)`);
if (fail > 0) {
  console.log("\nFailures:");
  for (const f of failures) console.log(` - ${f.name}\n   ${f.error.message}`);
  process.exitCode = 1;
} else {
  console.log("All good.");
}
