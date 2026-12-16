#!/usr/bin/env node
/*
 * v0.3.9 adaptor plate (Skid_Adaptor_Plate_Spec.md §8), headless.
 *   node tests/skid/adaptor-tests.js [--quick]
 * Loads the skid core from src/ (Node vm), Three.js r128 (for the cap triangulation) and src/skid/adaptor-plate.js.
 * The sample cross-check (spec §8.4) is printed as a REPORT, not counted as a failure: the plate takes its holes from the
 * skid's own std4 data by design, so a difference there is a question about the sample or the data, not about this build.
 */
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const L = require(path.join(ROOT, "tests", "link", "load.js"));
const { makeRayIndex } = require(path.join(ROOT, "tests", "link", "mesh-utils.js"));
(0, eval)(fs.readFileSync(path.join(ROOT, "src", "vendor", "three.r128.min.js"), "utf8"));
const AP = require(path.join(ROOT, "src", "skid", "adaptor-plate.js"));
const N = L.names();
const SK = L.loadSkid();
const quick = process.argv.includes("--quick");
let fails = 0, passes = 0; const reports = [];
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } };
let seed = 20261109; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const U = (a, b) => a + (b - a) * rnd(), pick = a => a[Math.floor(rnd() * a.length)];
const skidThk = M => M.fHoles.map(h => { const x = M.frame ? M.frame.toVeh(h.x, M.T)[0] : h.x, r = SK.polyZRange(M.Aouter, x); return r[1] - r[0]; });
// The adaptor reads only the skid's model (fHoles, frame, outline), never its mesh: buildModel takes ~3 ms, buildMesh ~200 ms.
// meshModel() never writes to M, so this is exactly what the app passes (test-speedup spec T1).
const build = (A, P) => { const R = { M: SK.buildModel(P) }; return { R, r: AP.buildAdaptorPlate(A, { pat: SK.PATTERNS.std4, P, M: R.M, skidThk: skidThk(R.M) }) }; };
const D = Object.assign({}, AP.AD_DEFAULTS, { adPlate: true });
const P0 = Object.assign({}, SK.DEFAULTS);

console.log("1. Defaults geometry (§8.6)");
{
  const { r } = build(D, P0), i = r.info;
  ok(r.ok, "builds");
  ok(Math.abs(i.slotCentres[0] - 22.1) < 1e-9 && Math.abs(i.slotCentres[1] + 5.7) < 1e-9, `slot centres +22.10 / −5.70 (${i.slotCentres.map(v => v.toFixed(2))})`);
  ok(Math.abs(i.cskDepth - 1.55) < 1e-9, `countersink depth 1.55 (${i.cskDepth.toFixed(4)})`);
  ok(Math.abs(i.tongueW - 10) < 1e-9, `tongue 10.0 wide (${i.tongueW})`);
  // the tongue as built: width of the outline across the tongue slot's centre
  { const y = i.slotCentres[0], xs = []; const O = i.outline; for (let k = 0; k < O.length; k++) { const p = O[k], q = O[(k + 1) % O.length]; if ((p[1] - y) * (q[1] - y) < 0) xs.push(p[0] + (y - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); }
    const w = Math.max(...xs) - Math.min(...xs); ok(Math.abs(w - 10) < 0.02, `built tongue width ${w.toFixed(3)} ≈ 10.0`); }
  ok(i.minWall >= 1.6 - 0.02, `smallest wall ${i.minWall.toFixed(3)} ≥ 1.6`);
  ok(Math.abs(i.holeD - 2.7) < 1e-9 && i.travel === 6 && !i.clamped && i.issues.length === 0, "pilot Ø2.7, travel 6, no clamp, no warnings");
  ok(Math.abs(i.size[0] - 23.0) < 0.05 && Math.abs(i.size[1] - 44.22) < 0.05, `envelope ${i.size[0].toFixed(2)} × ${i.size[1].toFixed(2)} (sample about 22.7 × 45)`);
  ok(AP.adOpenEdges(r.local) === 0 && AP.adOpenEdges(r.truck) === 0 && AP.adOpenEdges(r.print) === 0 && i.missedVerts === 0, "watertight in all three frames");
  ok(i.volume > 0 && AP.adVolume(r.truck) > 0 && AP.adVolume(r.print) > 0, "positive volume in all three frames");
  // print layout: countersunk face up = the cones open upward, part sits on z = 0
  let z0 = Infinity, z1 = -Infinity; for (let k = 2; k < r.print.length; k += 3) { z0 = Math.min(z0, r.print[k]); z1 = Math.max(z1, r.print[k]); }
  ok(Math.abs(z0) < 1e-6 && Math.abs(z1 - 3) < 1e-6, "print layout sits on the bed, 3 mm tall");
}

console.log("2. Alignment with the skid's std4 holes (§8.3): Rotate × mirrors × slot axis × pattern slot travel × seat");
{
  let worst = 0, n = 0, badVol = 0, worstZ = 0;
  const rots = [0, 37.5, 90, -135, 180], axes = [["auto", 0], ["plate", 0], ["plate", 90], ["plate", 30], ["across", 0]], slots = [0, 4], seats = ["flat", "angle"];
  for (const rot of rots) for (const mL of [false, true]) for (const mF of [false, true]) for (const [ax, ang] of axes) for (const sl of slots) for (const seat of seats) {
    if (quick && rnd() < 0.7) continue;
    const P = Object.assign({}, P0, { patRot: rot, patMirL: mL, patMirF: mF, patSlotAx: ax, patSlotAng: ang, patSlot: sl, patX: +U(-4, 4).toFixed(3), patY: +U(-18, -12).toFixed(3),
      seatMode: seat, seatAng: seat === "angle" ? 5 : 0 });
    const { R, r } = build(D, P); if (!r.ok) { ok(false, `builds at rot ${rot} ${mL} ${mF} ${ax} ${sl} ${seat}: ${r.reason}`); continue; }
    const M = R.M, vx = x => M.frame ? M.frame.toVeh(x, M.T)[0] : x;
    r.info.holesPlate.forEach(h => {
      const q = r.info.place(h[0], h[1], 0);
      const d = Math.min(...M.fHoles.map(f => Math.hypot(q[0] - vx(f.x), q[1] - f.y)));
      worst = Math.max(worst, d); n++;
      const zSeat = M.seat.active && M.seat.toVeh ? M.seat.toVeh(M.seat.toSeat ? (M.frame ? M.fHoles[0].x : q[0]) : q[0], M.T)[1] : M.T; void zSeat;
      // the plate's bottom face sits on the seat plane at that point
      const zs = M.seat.active ? M.seat.fn(q[0]) : M.T; worstZ = Math.max(worstZ, Math.abs(q[2] - zs));
    });
    if (!(AP.adVolume(r.truck) > 0)) badVol++;
  }
  ok(worst < 1e-9, `${n} plate hole centres land on the skid's holes (worst ${worst.toExponential(2)} mm)`);
  ok(worstZ < 1e-6, `plate bottom sits on the seat plane (worst ${worstZ.toExponential(2)} mm)`);
  ok(badVol === 0, "every placed plate keeps positive volume (winding follows the mirrors)");
}

console.log("3. Sample cross-check (§8.4) — REPORT only");
{
  const H = SK.PATTERNS.std4.holes, byY = H.slice().sort((a, b) => a.dy - b.dy);
  const nar = Math.abs(byY[2].dx - byY[3].dx), wid = Math.abs(byY[0].dx - byY[1].dx), rows = byY[2].dy - byY[0].dy;
  [["narrow pair", nar, 11.5], ["wide pair", wid, 16.9], ["rows", rows, 23.2]].forEach(([k, v, s]) => {
    const d = Math.abs(v - s); const line = `std4 ${k} ${v.toFixed(2)} vs sample photo ${s.toFixed(1)}: ${d.toFixed(2)} mm ${d > 0.6 ? "— MORE THAN 0.6, check with calipers" : "(within 0.6)"}`;
    console.log("  REPORT " + line); if (d > 0.6) reports.push(line);
  });
}

console.log("4. Countersink seats an ISO 10642 M3 head anywhere along the slot (§8.5)");
{
  const { r } = build(D, P0), i = r.info, ray = makeRayIndex(r.local, 2, 0.5);
  // head: Ø6.0 at its top, 90° included; sat with its cone on the countersink, its top is (6.4 − 6.0)/2 = 0.2 below the bottom face
  const headTop = (6.4 - 6.0) / 2, Rh = 3.0;
  let clear = true, touch = 0, checks = 0, side = 0, sideTouch = 0;
  i.slots.forEach(seg => [-0.5, 0, 0.5].forEach(f => {
    const yc = (seg[0][1] + seg[1][1]) / 2 + f * (seg[1][1] - seg[0][1]);
    for (let a = 0; a < 16; a++) {
      const t = a * Math.PI / 8, cx = Math.cos(t), cy = Math.sin(t);
      for (let z = headTop + 0.05; z < i.cskDepth - 0.05; z += 0.1) {
        const rr = Rh - (z - headTop);                       // head radius at that depth (90°)
        const pin = [cx * (rr - 0.02), yc + cy * (rr - 0.02), z], pout = [cx * (rr + 0.06), yc + cy * (rr + 0.06), z];
        checks++; if (ray.inside(pin)) clear = false;
        // where the head is round (not along the straight sides at f = ±½), the cone is right there
        if (ray.inside(pout)) touch++;
        if (a === 0 || a === 8) { side++; if (ray.inside(pout)) sideTouch++; } // across the slot the cone is always right there
      }
    }
  }));
  ok(headTop >= 0, "head top is at or below the bottom face (0.20 mm under)");
  ok(clear, `the head never cuts into the plate (${checks} points on its cone)`);
  ok(sideTouch === side, `across the slot the cone bears on the plate at every depth and position (${sideTouch} of ${side}; ${touch} of ${checks} all round)`);
}

console.log("5. Mesh over random settings (§8.7): watertight, positive volume, deterministic");
{
  const n = quick ? 40 : 200; let open = 0, neg = 0, nondet = 0, built = 0, refused = 0, missed = 0, modes = { tap: 0, insert: 0 };
  for (let k = 0; k < n; k++) {
    const A = Object.assign({}, D, { adThk: +U(2.5, 6).toFixed(2), adSlotCC: +U(15, 40).toFixed(2), adSlotOff: +U(-15, 15).toFixed(2), adTravel: +U(0, 12).toFixed(2),
      adSlotW: +U(3.1, 3.6).toFixed(2), adCskD: +U(5.8, 7).toFixed(2), adCskAng: pick([82, 90, 100]), adHole: k % 2 ? "insert" : "tap", adPilotD: +U(2.2, 3.2).toFixed(2),
      adLobeR: +U(2.75, 4).toFixed(2), adNeckW: +U(12, 22).toFixed(2), adMinWall: +U(1.2, 3).toFixed(2), adEngage: +U(2, 15).toFixed(1), adOrient: pick(["csk", "flat"]) });
    if (k < 4) A.adTravel = 0; // round countersunk holes
    const P = Object.assign({}, P0, { patRot: pick([0, 90, 33]), patMirL: rnd() < 0.5, patMirF: rnd() < 0.3 });
    const { r } = build(A, P);
    if (!r.ok) { refused++; continue; }
    built++; modes[A.adHole]++;
    if (AP.adOpenEdges(r.local) || AP.adOpenEdges(r.truck) || AP.adOpenEdges(r.print)) { open++; console.log("    open edges:", JSON.stringify(A)); }
    if (!(r.info.volume > 0 && AP.adVolume(r.truck) > 0 && AP.adVolume(r.print) > 0)) neg++;
    if (r.info.missedVerts) missed++;
    if (built <= 20) { const r2 = build(A, P).r; if (Buffer.compare(Buffer.from(r.local.buffer), Buffer.from(r2.local.buffer)) !== 0) nondet++; } // determinism: the first 20 builds (T10)
  }
  console.log(`  ${built} built, ${refused} refused (a slot running into a hole), tap ${modes.tap} / insert ${modes.insert}`);
  ok(open === 0, `${open} not watertight`); ok(neg === 0, `${neg} with non-positive volume`); ok(nondet === 0, `${nondet} of the first 20 not byte-identical on a rebuild`);
  ok(missed === 0, `${missed} with a cap vertex the triangulation dropped`); ok(built > n * 0.6 && modes.tap > 0 && modes.insert > 0, "most random settings build, in both hole modes");
}

console.log("6. Walls, clamping and refusals (§4.4, §7)");
{
  const c = build(Object.assign({}, D, { adSlotOff: -4, adSlotCC: 20, adTravel: 12 }), P0).r;
  ok(c.ok && c.info.clamped && c.info.travel < 12 && c.info.issues.some(x => /clamped/.test(x.msg)), `travel clamped (${c.ok ? c.info.travel : "-"}) with a warning`);
  ok(c.ok && c.info.minWall >= c.info.A.adMinWall - 0.02, `walls kept after the clamp (${c.ok ? c.info.minWall.toFixed(2) : "-"})`);
  const x = build(Object.assign({}, D, { adHole: "insert", adCskD: 7, adSlotOff: 10.875 - 12.9375, adSlotCC: 25.875, adTravel: 0 }), P0).r; // slot 1 centred on the narrow row
  ok(!x.ok && /runs into/.test(x.reason), "a slot on top of an outer hole is refused, not meshed");
  ok(!build(D, Object.assign({}, P0, { patId: "none" })).r.ok, "no plate without the std4 pattern");
  const tw = build(D, Object.assign({}, P0, { towOn: true })).r; ok(!tw.ok && /tower/.test(tw.reason), "no plate when the pattern is on the tower");
}

console.log("7. Screws (§6.4)");
{
  const s = build(D, P0).r.info.screws;
  ok(s.skid.stock === 12 && Math.abs(s.skid.thread - 2.35) < 1e-9, `skid → plate M3×12, 2.35 mm in the plate (9.65 skid + 3.0 plate − 0.3 = 12.35 limit)`);
  ok(s.trans.stock === 8 && Math.abs(s.trans.engage - 5) < 1e-9, "plate → transmission M3×8, 5.00 mm engagement");
  const t = build(Object.assign({}, D, { adThk: 2.5 }), P0).r.info;
  ok(t.screws.skid.stock === 10 && t.issues.some(x => /thread in the plate/.test(x.msg)), `thin plate (2.5) → M3×10 with ${t.screws.skid.thread.toFixed(2)} mm and the thread warning`);
  const ins = build(Object.assign({}, D, { adThk: 2.5, adHole: "insert" }), P0).r.info;
  ok(!ins.issues.some(x => /thread in the plate/.test(x.msg)), "no thread warning with inserts");
  // v0.30.0: a counterbored skid seats cap heads cbDepth up, so the screw is measured from the counterbore floor
  const cbP = Object.assign({}, P0, { patCsk: "cbore", cbDia: 6.2, cbDepth: 3.5 }), cbM = SK.buildModel(cbP);
  const seat = cbM.fHoles.map(h => h.csk && h.csk.type === "cb" ? h.csk.depth : 0);
  const cb = AP.buildAdaptorPlate(D, { pat: SK.PATTERNS.std4, P: cbP, M: cbM, skidThk: skidThk(cbM), headSeat: seat }).info.screws;
  ok(seat.every(v => v === 3.5) && cb.skid.stock === 8 && cb.skid.head === "cap" && Math.abs(cb.skid.limit - 8.85) < 1e-9, `counterbored skid: M3×8 cap head (limit ${cb.skid.limit.toFixed(2)} = 9.65 − 3.5 + 3.0 − 0.3)`);
  ok(s.skid.head === "flat" && build(D, Object.assign({}, P0, { patCsk: "measured" })).r.info.screws.skid.stock === 12, "cones / no headSeat: flat head, M3×12 as before");
}

console.log("8. Names (§6.2)");
{
  let bad = 0;
  for (let k = 0; k < 300; k++) {
    const f = v => String(+(+v).toFixed(2)), off = U(-15, 15);
    const t = { tag: "S" + Math.floor(rnd() * 0xffffff).toString(16).padStart(6, "0"), ad: `ad${f(U(2.5, 6))}t${f(U(0, 12))}c${f(U(15, 40))}`, off: (off >= 0 ? "+" : "-") + f(Math.abs(off)),
      hole: rnd() < 0.5 ? "ins4.1" : "tap" + f(U(2.2, 3.2)), csk: `${f(U(5.8, 7))}x${pick([82, 90, 100])}`, material: pick(["PETG", "PA6CF", "ASA"]) };
    for (const lv of ["short", "standard", "full"]) { const n = N.adaptorName(t, lv), r = N.parseExportName(n); if (!r.ok || r.kind !== "adaptor" || r.tokens.ad !== t.ad || !N.NAME_CHARS.test(n) || N.adaptorName(r.tokens, lv) !== n) bad++; }
  }
  ok(bad === 0, `900 adaptor names round-trip through parseExportName (${bad} bad)`);
  ok(AP.adToken(D) === "ad3t6c27.8", "the default token is ad3t6c27.8");
}

console.log(`\n${fails ? "FAILED" : "ALL PASS"} — ${passes} passed, ${fails} failed` + (reports.length ? `; ${reports.length} REPORT line(s) above` : ""));
process.exit(fails ? 1 : 0);
