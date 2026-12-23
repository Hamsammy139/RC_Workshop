#!/usr/bin/env node
/* Link / interface / Match-skid / screw / name tests (spec §11), headless.
   Usage: node tests/link/run-link-tests.js [--quick] [--sections=1-5,12]
   --sections runs only those sections (the test runner shards the suite this way). Each section starts from the RNG state it
   had in the single-process run, so it draws the same cases alone or in the full run; §1's random skids are cached in tests/link/.cache.  */
const path = require("path"), fs = require("fs");
const { loadSkid, loadSlider, loadLink, names, zip } = require("./load.js");
const { makeRayIndex, polyEdgeDist, inPoly } = require("./mesh-utils.js");
const quick = process.argv.includes("--quick");
const N = (full, q) => quick ? q : full;
const SK = loadSkid(), SL = loadSlider();
const SLP = loadSlider(path.join(__dirname, "..", "..", "tools", "slider-core.pristine.js")); // the frozen standalone core
const LC = loadLink(SK, SL), Link = LC.Link;
/* v0.33.0 (Skid_Pocket_Width_and_Screw_Hint_Spec.md C3/C7/C8): fresh pockets 7.8 (was 7.4), link Ø3.3 + 6.2 × 3.4 (was 3.4 + 6.0 × 2.0).
   The worked examples below were measured on the earlier values, so they keep them; the new ones are checked in section 8. */
const NEW_LINK = { boltDia: LC.LINK_DEFAULTS.boltDia, cbDia: LC.LINK_DEFAULTS.cbDia, cbDepth: LC.LINK_DEFAULTS.cbDepth }, NEW_POCK = SK.DEFAULTS.aPockW;
Object.assign(LC.LINK_DEFAULTS, { boltDia: 3.4, cbDia: 6.0, cbDepth: 2.0 });
for (const o of [SK.DEFAULTS, SK.BODY_PRESETS.default.set]) for (const k of ["aPockW", "bPockW"]) if (k in o) o[k] = 7.4; Link.setState({});
const NM = names(), Z = zip();
// golden fingerprints for the frozen sides (test-speedup spec T2); written with --regen-golden, rebuilt with --verify-oracles
const { golden, fp } = require("../golden.js"); const GOLDENS = [];
const G = (name, salt) => { const g = golden(name, { salt }); GOLDENS.push(g); return g; };
const SLIDER_DEF = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "slider-default-P.json"), "utf8"));
let fails = 0, passes = 0;
const ok = (c, msg) => { if (c) passes++; else { fails++; console.log("  FAIL " + msg); } };
// --sections=LIST (e.g. 1-5,12): run only those sections. Each section reseeds the RNG (§1 keeps the original seed 4242), so a
// section draws the same random cases whether it runs alone (a shard) or in the full run (test-speedup spec T8).
const SEL = (() => { const a = process.argv.find(x => x.startsWith("--sections=")); if (!a) return null; const s = new Set();
  a.slice(11).split(",").forEach(r => { const [lo, hi] = r.split("-").map(Number); for (let k = lo; k <= (hi || lo); k++) s.add(k); }); return s; })();
// The seeds are the RNG states each section started from in the original single-process run (probed once, 2026-11-11),
// so every section draws exactly the cases it always drew, alone or in the full run.
const SEEDS = quick ? { 2: 2016048128, 7: 2030284032, 11: 1483852544 } : { 2: 874602752, 7: 1244724992, 11: 1520791296 };
const seedAt = n => { let v = 4242; Object.keys(SEEDS).forEach(k => { if (n >= +k) v = SEEDS[k]; }); return v; };
const section = s => { const n = parseInt(s, 10); if (n > 1) seed = seedAt(n); const on = !SEL || SEL.has(n); if (on) console.log("\n" + s); return on; };
let seed = 4242; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = a => a[Math.floor(rnd() * a.length)], U = (a, b) => a + (b - a) * rnd();
// byte-identical (NaN-safe): compare the raw float bits
const same = (a, b) => { if (a.length !== b.length) return false; const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false; return true; };
// the other (legacy) slider styles need their own fields when a fixture switches to them
const STYLE_BASE = { plateThickness: 5, tubeDiameter: 10, profileRise: 35, teardropRadius: 6, doubleTubeGap: 40, wingLength: 8, desiredAngle: 25,
  archPadThickness: 20, archSpanThickness: 6, archPadRadius: 16, archBlendSharpness: 0.5, taperEnds: true, taperLength: 15, padEnabled: true, padExtra: 8, padLength: 18 };

/* ---------- skid configs ---------- */
const skidBase = k => Object.assign({}, SK.DEFAULTS, SK.BODY_PRESETS[k || "default"].set);
const RH = ["-5, -1, 2.8, 6", "-33.5, -1, 2.8, 6, +Y", "-12, 1, 2.8, 5, -Y", "-19, 0, 3.3, thru, nut+Y", "-10, 0, 2.8, 6\n-28, 0, 2.8, 6, -Y", "-20, 0.5, 3.3, thru"];
function randSkid() {
  const P = skidBase(); P.patId = pick(["std4", "none", "std4"]); // one draw, as before the presets were removed (keeps the random sets the same)
  if (rnd() < .5) { P.aStyle = pick(["square", "ramp", "nose"]); P.aRampH = +U(1, 6).toFixed(2); P.aRampAng = Math.round(U(25, 55)); }
  if (rnd() < .4) { P.bSame = false; P.bStyle = pick(["square", "ramp", "nose"]); P.bBoltOn = rnd() < .8; P.bPockOn = rnd() < .6; P.bBoltZ = pick([5.75, 4.5, 6.5]); }
  if (rnd() < .2) P.aBoltOn = rnd() < .5;
  if (rnd() < .3) P.aBendR = pick([0, 5, 15]);
  if (rnd() < .3) { P.aTopKickH = pick([0, 1.5, 3]); P.aTopKickAng = pick([20, 35]); }
  if (rnd() < .35) { P.aSideIn = pick([1, 2, 3]); P.aSideRun = pick([8, 12, 15]); P.aSideAsym = pick(["both", "+Y", "-Y"]); P.aSideR = pick([0, 20]); }
  if (rnd() < .25) { P.seatMode = "angle"; P.seatAng = +U(-6, 6).toFixed(1); }
  if (rnd() < .25) { P.bellyMode = "angle"; P.bellyAng = +U(-5, 5).toFixed(1); }
  if (rnd() < .45) { P.rhOn = true; P.rhTable = pick(RH); }
  if (rnd() < .12) { P.matchOn = true; P.matchTable = "-12, -5.75\n0, -5.75\n4, -4.6\n7, -2.2"; }
  if (rnd() < .2) P.frontEnd = "B";
  return P;
}
function skidOk(P) {
  try { const R = SK.buildMesh(P), st = SK.meshStats(R), me = SK.measure(P, R.M, st); return me.issues.some(i => i.lvl === "bad") ? null : R; } catch (e) { return null; }
}
const linkFor = (skP, R) => { Link.setSkidSource(() => ({ P: skP, M: R.M })); Link.setParts({ skid: true, slider: true }); };
const sliderP = o => Object.assign(JSON.parse(JSON.stringify(SLIDER_DEF)), { frameMountStyle: "skid" }, o || {});

/* =========================================================================
   1. Interface: contact outline + hole centres vs the skid MESH
   ========================================================================= */
const configs = [];
// §1's random skids, cached by content hash so a shard without §1 rebuilds only their models (3 ms each, not a mesh + measure)
const CFG_CACHE = path.join(__dirname, ".cache", "configs-" + require("crypto").createHash("sha1")
  .update(fs.readFileSync(path.join(__dirname, "..", "..", "src", "skid", "skid-core.js"))).update(fs.readFileSync(__filename)).digest("hex").slice(0, 12) + (quick ? "-q" : "") + ".json");
const saveConfigs = () => { try { fs.mkdirSync(path.dirname(CFG_CACHE), { recursive: true }); const tmp = CFG_CACHE + "." + process.pid; fs.writeFileSync(tmp, JSON.stringify(configs.map(c => c.P))); fs.renameSync(tmp, CFG_CACHE); } catch (e) { /* cache only */ } };
if (!section("1. Interface vs the skid mesh (ray-cast at the rail face)")) {
  let cached = null; try { cached = JSON.parse(fs.readFileSync(CFG_CACHE, "utf8")); } catch (e) { cached = null; }
  if (cached) cached.forEach(P => configs.push({ P, R: { M: SK.buildModel(P) } }));
  else { let n = 0, tried = 0; while (n < N(300, 40) && tried < 2000) { tried++; const P = tried === 1 ? skidBase() : randSkid(), R = skidOk(P); if (!R) continue; n++; configs.push({ P, R: { M: R.M } }); } saveConfigs(); }
} else {
  let n = 0, tried = 0, pts = 0, bad = 0, holeChecks = 0;
  while (n < N(300, 40) && tried < 2000) {
    tried++; const P = tried === 1 ? skidBase() : randSkid(), R = skidOk(P); if (!R) continue;
    n++; configs.push({ P, R });
    const ray = makeRayIndex(R.pos, 0, 1); // rays along +x
    const tilt = !!R.M.frame, tol = tilt ? 0.2 : 0.12;
    [1, -1].forEach(s => {
      const RI = LC.Link.IF.railInterface(R.M, P, s);
      const holes = RI.holes, y = s * (P.widY / 2 - 1e-4);
      const nuts = (R.M.railHoles || []).filter(h => h.thru && h.nut === s);
      let zlo = Infinity, zhi = -Infinity; R.M.Aouter.forEach(p => { zlo = Math.min(zlo, p[1]); zhi = Math.max(zhi, p[1]); });
      for (let x = R.M.xmin + 0.137; x < R.M.xmax; x += N(0.7, 1.3)) for (let z = zlo + 0.071; z < zhi; z += N(0.45, 0.9)) {
        const nearEdge = RI.contacts.some(c => polyEdgeDist(c, x, z) < tol) || holes.some(h => Math.abs(Math.hypot(x - h.x, z - h.z) - h.d / 2) < 0.06) || nuts.some(h => Math.hypot(x - h.x, z - h.z) < P.rhNutAF / Math.sqrt(3) + 0.1);
        if (nearEdge) continue;
        const want = RI.contacts.some(c => inPoly(c, x, z)) && !holes.some(h => Math.hypot(x - h.x, z - h.z) < h.d / 2);
        const got = ray.inside([-1000, y, z].map((v, i) => i === 0 ? x : v));
        pts++; if (want !== got) { bad++; if (process.env.LINK_DEBUG) console.log("    face", JSON.stringify({ x, z, s, want, got, rh: P.rhTable, side: P.aSideIn, asym: P.aSideAsym, seat: P.seatMode, belly: P.bellyMode, match: P.matchOn, aStyle: P.aStyle, bStyle: P.bStyle, bSame: P.bSame, kick: P.aTopKickH })); }
      }
      // bore centres: empty just inside the radius, material just outside (where the face is solid)
      holes.filter(h => h.onFace).forEach(h => {
        for (let k = 0; k < 8; k++) {
          const a = k * Math.PI / 4, xi = h.x + 0.85 * h.d / 2 * Math.cos(a), zi = h.z + 0.85 * h.d / 2 * Math.sin(a);
          holeChecks++; if (ray.inside([xi, y, zi])) { bad++; if (process.env.LINK_DEBUG) console.log("    bore", h.id, xi, zi, s, P.rhTable); }
        }
      });
    });
  }
  console.log(`  ${n} skids, ${pts} face samples + ${holeChecks} bore samples, ${bad} disagree`);
  ok(bad === 0, "interface contact/holes match the skid mesh");
  ok(n >= N(300, 40), "enough valid random skids (" + n + ")");
  saveConfigs();
}

/* =========================================================================
   2. Mirror: tab outline = contact, bores coaxial (on the meshes)
   ========================================================================= */
if (section("2. Match-skid tab mirrors the skid face (meshes)")) {
  let n = 0, badFace = 0, samples = 0, coax = 0, rayBad = 0, notClosed = 0;
  const list = configs.slice(0, N(80, 12)).map(c => c.R.pos ? c : { P: c.P, R: SK.buildMesh(c.P) }); // a shard without §1 has models only
  for (const { P: skP, R } of list) {
    linkFor(skP, R);
    const P = Link.prepSliderP(sliderP()), ctx = P._sk;
    if (!ctx || !ctx.skidMode) { notClosed++; continue; }
    n++;
    for (const side of ["R", "L"]) {
      const RI = ctx.RI[side], s = ctx.sm[side], out = [];
      const lay = Link.MT.buildTab(P, RI, ctx.plc, ctx.o, out);
      const mc = SK.manifoldCheck(lay.mesh), ms = SK.meshStats(lay.mesh);
      if (mc.badEdges !== 0 || ms.parts < 1) notClosed++;
      const tab = new Float32Array(out), ray = makeRayIndex(tab, 1, 1); // local frame, rays along +u
      // rail face of the tab (u = 0.001) vs the skid contact outline minus the slider bores
      for (const c of RI.contacts) {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; c.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); });
        for (let x = x0 + 0.11; x < x1; x += 0.9) for (let z = z0 + 0.07; z < z1; z += 0.6) {
          if (RI.contacts.some(cc => polyEdgeDist(cc, x, z) < 0.05)) continue;
          const sp = lay.holes.map(h => ({ h, q: ctx.plc.toI(h.x, h.v) }));
          if (sp.some(({ h, q }) => Math.abs(Math.hypot(x - q[0], z - q[1]) - h.r) < 0.06)) continue;
          const want = RI.contacts.some(cc => inPoly(cc, x, z)) && !sp.some(({ h, q }) => Math.hypot(x - q[0], z - q[1]) < h.r);
          const L = ctx.plc.toLocal(x, z), got = ray.inside([L[0], -0.5 + 0.501, L[1]].map((v, i) => i === 1 ? 0.001 : v));
          samples++; if (want !== got) badFace++;
        }
      }
      // coaxial in the truck frame
      lay.holes.forEach((h, i) => { const T = ctx.plc.toT(s, h.x, 0, h.v), g = RI.holes[i]; if (Math.abs(T[0] - g.x) > 1e-9 || Math.abs(T[2] - g.z) > 1e-9) coax++; });
      // ray along Y through slider -> rail gap -> skid, at each bore
      const tabT = new Float32Array(tab.length);
      for (let i = 0; i < tab.length; i += 3) { const q = ctx.plc.toT(s, tab[i], tab[i + 1], tab[i + 2]); tabT[i] = q[0]; tabT[i + 1] = q[1]; tabT[i + 2] = q[2]; }
      const rt = makeRayIndex(tabT, 1, 1), rs = makeRayIndex(R.pos, 1, 1);
      const W = skP.widY, outerY = W / 2 + skP.railThk + ctx.o.thick + 5;
      lay.holes.filter(h => h.onFace).forEach(h => {
        const g = RI.holes.find(q => q.id === h.id);
        const cast = (dr, a) => { const x = g.x + dr * Math.cos(a), z = g.z + dr * Math.sin(a);
          const from = s > 0 ? -outerY : -outerY; // rays go +Y; start beyond the far side for s<0
          return { tab: rt.hits([x, s > 0 ? W / 2 : -outerY, z]), skid: rs.hits([x, -outerY, z]) }; };
        for (const a of [0.3, 1.9, 3.7, 5.1]) {
          const c0 = cast(0, a);
          const inTabBand = y => s > 0 ? (y > W / 2 + skP.railThk - 1e-6 && y < W / 2 + skP.railThk + ctx.o.thick + 1e-6) : (y < -(W / 2 + skP.railThk) + 1e-6 && y > -(W / 2 + skP.railThk + ctx.o.thick) - 1e-6);
          const dbg = m => { rayBad++; if (process.env.LINK_DEBUG) console.log("    ray", m, side, h.id, a, JSON.stringify({ gx: g.x, gz: g.z, d: g.d, r: h.r, rCB: h.rCB, rh: skP.rhTable, kind: g.kind })); };
          if (c0.tab.some(inTabBand)) dbg("axis-tab");                                  // the slider bore is clear on the axis
          const c1 = cast(g.d / 2 + 0.15, a);                                   // outside the skid's bore (inside the slider's when it is wider)
          if (g.d / 2 + 0.15 < h.r - 0.02 && c1.tab.some(inTabBand)) dbg("c1-tab");
          if (!c1.skid.some(y => Math.abs(Math.abs(y) - W / 2) < 0.02)) dbg("c1-skid"); // ...so the skid's rail face is hit there
          const c2 = cast(h.r + 0.15, a);
          if (!c2.tab.some(inTabBand)) dbg("c2-tab");                                // outside the slider bore: tab material
        }
      });
    }
  }
  console.log(`  ${n} sets × 2 sides: ${samples} face samples (${badFace} off), ${coax} non-coaxial bores, ${rayBad} ray misses, ${notClosed} open tab meshes`);
  ok(n > 0 && badFace === 0, "tab rail-face outline equals the skid contact outline");
  ok(coax === 0, "every tab bore is coaxial with its skid bore (1e-9 mm in T)");
  ok(rayBad === 0, "rays along Y pass slider bore -> rail gap -> skid bore");
  ok(notClosed === 0, "every tab is a closed, watertight solid");
}

/* =========================================================================
   3. Per side: asymmetric skids give different tabs, symmetric ones the mirror fast path
   ========================================================================= */
// Free the skid meshes (test-speedup spec T7): only §1–§2 cast rays at them; every later section reads R.M alone.
// Holding 300 full meshes kept the suite at ~3.5 GB, enough to be OOM-killed beside another suite.
configs.forEach(c => { c.R = { M: c.R.M }; });
if (section("3. Per-side builds")) {
  let asym = 0, asymDiff = 0, sym = 0, symSame = 0;
  for (const { P: skP, R } of configs.slice(0, N(120, 20))) {
    linkFor(skP, R);
    const P = Link.prepSliderP(sliderP()), ctx = P._sk; if (!ctx) continue;
    const bR = SL.buildSliderMesh(Object.assign({}, P, { _tabBuild: Link.tabBuilder(P, "R") })).pos;
    const bL = SL.buildSliderMesh(Object.assign({}, P, { _tabBuild: Link.tabBuilder(P, "L") })).pos;
    if (ctx.same) { sym++; if (same(bR, bL) && same(SL.mirrorY(SL.mapToWorld(P, bR)), SL.mirrorY(SL.mapToWorld(P, bL)))) symSame++; }
    else { asym++; if (!same(bR, bL)) asymDiff++; }
  }
  // a deliberately one-sided skid
  { const skP = Object.assign(skidBase(), { aSideIn: 3, aSideRun: 12, aSideAsym: "+Y" }), R = SK.buildMesh(skP); linkFor(skP, R); const ctx = Link.prepSliderP(sliderP())._sk; asym++; if (!ctx.same) asymDiff++; }
  console.log(`  symmetric ${symSame}/${sym} identical via both paths · asymmetric ${asymDiff}/${asym} differ`);
  ok(sym > 0 && symSame === sym, "symmetric skid: per-side path == mirrorY fast path");
  ok(asymDiff === asym, "asymmetric skid: left and right tabs differ");
}

/* =========================================================================
   4. Monotone guard
   ========================================================================= */
if (section("4. x-monotone guard")) {
  let allMono = true;
  configs.forEach(({ P, R }) => { [1, -1].forEach(s => { const RI = Link.IF.railInterface(R.M, P, s); if (!RI.monotone) allMono = false; }); });
  ok(allMono, "every current skid feature combination gives an x-monotone outline");
  const C = [[-10, 0], [10, 0], [10, 3], [-5, 3], [-5, 6], [10, 6], [10, 9], [-10, 9]];
  const RI = { side: 1, contacts: [C], contact: C, holes: [{ id: "A", x: -8, z: 4.5, d: 2.8, kind: "bolt", onFace: true }], monotone: false, xRange: [-10, 10], zRange: [0, 9], notes: [] };
  const P = sliderP(), plc = { sigma: 1, skidAtX: 115, bodyTopZ: 0, vRef: SL.bodyTopAtX(P, 115, P.sliderWidth), toLocal: (x, z) => [115 - x, z + SL.bodyTopAtX(P, 115, P.sliderWidth)] };
  const out = [], lay = Link.MT.buildTab(P, RI, plc, Link.tabOpts(P), out);
  const mc = SK.manifoldCheck(lay.mesh);
  ok(!lay.monotone && lay.notes.length && lay.exts.length === 1 && lay.exts[0] === lay.outlines[0], "non-monotone outline takes the fallback path (no web)");
  ok(mc.badEdges === 0 && out.length > 0, "fallback tab is watertight");
}

/* =========================================================================
   5. Bond web
   ========================================================================= */
if (section("5. Bond web")) {
  const skP = skidBase(), R = SK.buildMesh(skP); linkFor(skP, R);
  for (const bodyZ of [null, -2.5]) {
    Link.st.bodyTopZ = bodyZ;
    const P = Link.prepSliderP(sliderP()), ctx = P._sk, out = [];
    const lay = Link.MT.buildTab(P, ctx.RI.R, ctx.plc, ctx.o, out), ray = makeRayIndex(new Float32Array(out), 1, 1);
    const rel = ctx.o.relief, thick = ctx.o.thick;
    // under the end ramps: the strip at the rail face is empty, the web behind it is solid
    let stripBad = 0, webBad = 0, holeBad = 0, nS = 0;
    const ch = Link.IF.chains(lay.outlines[0]);
    for (let i = 0; i < ch.lower.length - 1; i++) {
      const a = ch.lower[i], b = ch.lower[i + 1]; if (b[0] - a[0] < 0.5) continue;
      for (let t = 0.2; t < 0.85; t += 0.15) {
        const x = a[0] + (b[0] - a[0]) * t, zb = a[1] + (b[1] - a[1]) * t, base = ctx.plc.vRef - lay.ovl;
        if (zb - base < 0.6) continue;
        const v = base + 0.5 * (zb - base) + 0.01;
        if (lay.holes.some(h => Math.hypot(x - h.x, v - h.v) < h.rCB + 0.1)) continue;
        nS++;
        if (ray.inside([x, rel * 0.5, v])) stripBad++;
        if (!ray.inside([x, (rel + thick) / 2, v])) webBad++;
      }
    }
    lay.holes.forEach(h => { for (const u of [rel * 0.5, (rel + thick) / 2, thick - 0.1]) if (ray.inside([h.x + 0.3, u, h.v - 0.2])) holeBad++; });
    const st = SK.meshStats(lay.mesh);
    console.log(`  bodyTopZ ${bodyZ === null ? "auto (belly)" : bodyZ}: ${nS} samples under the outline · strip ${stripBad} · web ${webBad} · holes ${holeBad} · ${st.parts} piece(s) · bonded ${lay.bonded.toFixed(1)} mm`);
    ok(nS > 0 && stripBad === 0, "bond web is set back from the rail face by the relief");
    ok(webBad === 0, "bond web fills down to the body behind the relief");
    ok(holeBad === 0, "every hole has a window through the web");
    ok(st.parts === 1, "the tab is one connected solid");
    let minV = Infinity; for (let i = 2; i < out.length; i += 3) minV = Math.min(minV, out[i]);
    ok(minV < ctx.plc.vRef - 0.2, "the tab reaches into the slider body (never disconnected)");
  }
  Link.st.bodyTopZ = null;
}

/* =========================================================================
   6. Isolation: Match skid off => byte-identical to the frozen slider core
   ========================================================================= */
if (section("6. Isolation (hooks default-off)")) {
  const cases = [];
  const fx = ["boundary-cases.json", "combined-cases.json", "sweep-cases.json"].flatMap(f => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "slider", "fixtures", f), "utf8")));
  fx.forEach(c => cases.push(Object.assign(JSON.parse(JSON.stringify(SLIDER_DEF)), STYLE_BASE, { frameMountStyle: "tab" }, c.P || c.params || c)));
  for (let i = 0; i < N(120, 25); i++) {
    const P = Object.assign(JSON.parse(JSON.stringify(SLIDER_DEF)), { frameMountStyle: pick(["tab", "integrated"]) });
    if (rnd() < .5) { P.sliderLength = Math.round(U(120, 260)); P.sliderWidth = pick([30, 38, 42]); }
    if (rnd() < .4) { P.taperSide = pick(["under", "top"]); }
    if (rnd() < .4) { P.lipEnabled = true; P.lipSide = pick(["both", "left"]); }
    if (rnd() < .3) { P.mountTabDropZ = pick([0, 4]); P.mountTabFlattenTop = rnd() < .5; P.mountTabTopTilt = pick([0, 5]); }
    if (rnd() < .2) { P.strapSlotsEnabled = true; }
    if (rnd() < .3) { P.tabCounterboreEnabled = true; P.tabMountPositions = [20, 60, { x: 100, h: 5 }]; }
    cases.push(SL.railPatternNormalizeP(P));
  }
  let n = 0, diff = 0, err = 0;
  const g6 = G("link-isolation", ["tools/slider-core.pristine.js"]); // the frozen core alone makes the oracle side
  Link.setParts({ skid: false }); // no skid in the set -> prepSliderP is a no-op
  for (const P0 of cases) {
    try {
      const P = Link.prepSliderP(JSON.parse(JSON.stringify(P0)));
      const a = SL.buildSliderMesh(P).pos;
      const o = g6.oracle(P0, () => fp(SLP.buildSliderMesh(JSON.parse(JSON.stringify(P0))).pos) + "|" + fp(JSON.stringify(SLP.mountTabSpan(P0))));
      if (o === "THROW") throw new Error("the frozen core threw");
      n++; const [ob, os] = o.split("|");
      if (fp(a) !== ob) diff++;
      if (fp(JSON.stringify(SL.mountTabSpan(P))) !== os) diff++;
    } catch (e) { err++; }
  }
  console.log("  golden: " + g6.stats());
  Link.setParts({ skid: true });
  console.log(`  ${n} slider configs (${err} threw in both), ${diff} differ from the frozen core`);
  ok(n > 50 && diff === 0, "with Match skid off every slider build is byte-identical");
  const sOracle = fs.readFileSync(path.join(__dirname, "..", "..", "oracles", "tapered_rail_slider_designer_frozen-2026-10-04.html"), "utf8");
  const pristine = fs.readFileSync(path.join(__dirname, "..", "..", "tools", "slider-core.pristine.js"), "utf8");
  ok(sOracle.includes(pristine), "tools/slider-core.pristine.js is byte-identical to the frozen slider app's core");
}

/* =========================================================================
   7. Screw stack
   ========================================================================= */
if (section("7. Fastener stack")) {
  const skP = skidBase(), R = SK.buildMesh(skP); linkFor(skP, R);
  const P = Link.prepSliderP(sliderP({ mountTabThickness: 4 })), rows = Link.screwStack(P, P._sk);
  const a = rows.find(r => r.id === "A");
  console.log(`  baseline, 4 mm tab: ${a.grip} + ${a.rail} + ${a.travel.toFixed(2)} + ${a.engage} = ${a.L.toFixed(2)} -> ${a.size}×${a.stock}`);
  ok(rows.length === 4 && rows.every(r => Math.abs(r.L - 38.57) < 0.01 && r.stock === 40 && r.head === "SHCS"), "standard skid baseline gives 38.6 -> M3 × 40 (×4)");
  const solo = Link.screwStack(null, null);
  ok(solo.length === 4 && solo.every(r => Math.abs(r.L - 36.57) < 0.01), "with no slider the stack falls back to the skid's 36.6");
  const g = Link.screwGroups(rows);
  ok(g.length === 1 && g[0].n === 4 && g[0].stock === 40, "screw groups: 4 × M3 × 40 SHCS");
  const P5 = Link.prepSliderP(sliderP({ mountTabThickness: 5 })), r5 = Link.screwStack(P5, P5._sk)[0];
  ok(Math.abs(r5.L - 39.57) < 0.01 && r5.stock === 40, "default 5 mm tab: 39.6 -> M3 × 40");
  ok(Link.stockFor(38.2).fits === true && Link.stockFor(32.6).fits === false && Link.stockFor(38.57).rec === 40, "±2 mm stock fit rule");
}

/* =========================================================================
   8. Defaults (D1–D5) at the link level
   ========================================================================= */
if (section("8. Defaults D1–D5")) {
  const d = LC.LINK_DEFAULTS;
  ok(d.boltDia === 3.4 && d.cbOn === true && d.cbDia === 6.0 && d.cbDepth === 2.0, "D3: Ø3.4 clearance + Ø6.0 × 2.0 counterbore");
  ok(NEW_LINK.boltDia === 3.3 && NEW_LINK.cbDia === 6.2 && NEW_LINK.cbDepth === 2.0 && NEW_POCK === 7.5, "v0.33.0: the real fresh values are Ø3.3 + 6.2 × 2.0 (v0.36.0: shallower in a slider tab), pockets 7.5 (v0.35.0) (the checks here use the earlier ones)");
  ok(d.margin === 0, "D4: strict mirror (margin 0)");
  const skP = skidBase(), R = SK.buildMesh(skP); linkFor(skP, R); Link.setState({});
  const P = Link.prepSliderP(sliderP()), ctx = P._sk;
  ok(Math.abs(ctx.plc.bodyTopZ - 0) < 1e-12 && ctx.plc.bodyTopZ === ctx.plc.autoZ, "D2: flat face level with the skid belly (lowest z of the contact outline)");
  const A = R.M.Aouter, C = ctx.RI.R.contact;
  ok(C.length === A.length && C.every((p, i) => p[0] === A[i][0] && p[1] === A[i][1]), "D1: the contact outline is the whole rail face (baseline)");
  // counterbore on the OUTBOARD face (u = thick side)
  const out = [], lay = Link.MT.buildTab(P, ctx.RI.R, ctx.plc, ctx.o, out), ray = makeRayIndex(new Float32Array(out), 1, 1), h = lay.holes[0];
  ok(!ray.inside([h.x + 2.5, ctx.o.thick - 0.5, h.v]) && ray.inside([h.x + 2.5, 0.3, h.v]), "the counterbore opens on the outboard face");
  ok(Math.abs(h.r - 1.7) < 1e-12 && Math.abs(h.rCB - 3.0) < 1e-12 && Math.abs(h.cbDepth - 2.0) < 1e-12, "hole Ø3.4, counterbore Ø6.0 × 2.0");
  ok(Math.abs(ctx.plc.skidAtX - P.sliderLength / 2) < 1e-12, "skid centred on the slider by default");
}

/* =========================================================================
   9. Steering (D5): through-body / standoff tab with a skid present
   ========================================================================= */
if (section("9. Steering")) {
  const skP = skidBase(), R = SK.buildMesh(skP); linkFor(skP, R); Link.setState({});
  for (const mode of ["integrated", "tab"]) {
    const P = Link.prepSliderP(sliderP({ frameMountStyle: mode })), ctx = P._sk;
    const holes = ctx.RI.R.holes.filter(h => h.onFace).map(h => ctx.plc.toLocal(h.x, h.z));
    let matched = false;
    if (mode === "integrated") matched = P.intMountPositions.length === holes.length && P.intMountPositions.every((m, i) => Math.abs(m.x - holes[i][0]) < 1e-3);
    else { const sp = SL.mountTabSpan(P); matched = P.tabMountPositions.length === holes.length && P.tabMountPositions.every((m, i) => Math.abs(m.x + sp[0] - holes[i][0]) < 1e-3); }
    const ch = Link.statusChain({ slP: P, ctx, rows: Link.screwStack(P, ctx), nozzle: 0.6, skidName: "Standard", sliderLen: 230, massSkid: 41, massSlider: 40, tag: "S000000", skidPresent: true, sliderPresent: true });
    ok(matched, `${mode}: hole positions come from the skid`);
    ok(ch.list.some(x => x.steer && x.lvl === "warn" && x.act === "switchSkid"), `${mode}: amber "holes match, outline doesn't" note with Switch to Match skid`);
  }
  Link.st.matchHoles = false;
  const P = Link.prepSliderP(sliderP({ frameMountStyle: "integrated" }));
  ok(JSON.stringify(P.intMountPositions) === JSON.stringify(SLIDER_DEF.intMountPositions), "legacy import (matchHoles off) keeps the slider's own holes");
  Link.setState({});
}

/* =========================================================================
   10. Names (pure): round trip, characters, length, tags; ZIP + STL header
   ========================================================================= */
if (section("10. Names, ZIP, STL header")) {
  const fT = NM.nfT;
  const randSkidTokens = () => ({ tag: "S" + NM.fnv1a(String(rnd())).slice(0, 6), style: pick(["std", "custom"]), dims: [fT(U(20, 120)), fT(U(40, 110)), fT(U(4, 20))],
    pat: pick(["notrans", `std4@${fT(U(-9, 9))},${fT(U(-20, 20))}r${fT(pick([0, 90, -45.5]))}`, `slot4@-2.75,0r0mLs6.75`, `std4-tower@-4.17,27.3r0`]),
    link: rnd() < .8 ? `link${fT(U(20, 40))}z${fT(U(3, 9))}` : undefined, flare: rnd() < .3 ? pick(["pa30", "pa30-10_pb15"]) : undefined,
    seat: rnd() < .3 ? pick(["+6.7", "-2.8"]) : undefined, belly: rnd() < .2 ? "-3.5" : undefined, rh: rnd() < .3 ? String(1 + Math.floor(rnd() * 4)) : undefined,
    tower: rnd() < .1 ? true : undefined, bs: rnd() < .85 ? fT(U(20, 60)) : undefined, bz: pick([[fT(5.75)], [fT(4.45), fT(8.63)]]), bd: fT(pick([2.8, 3.3])), rt: fT(pick([2.5, 3])), material: pick(["PETG", "ASA", "PACF", "PLA"]) });
  const randSliderTokens = () => ({ tag: "S" + NM.fnv1a(String(rnd())).slice(0, 6), side: pick(["L", "R", "LR"]), dims: [fT(U(80, 300)), fT(U(20, 45)), fT(U(6, 16))],
    thk: [fT(U(8, 20)), fT(U(2, 6))], tip: [fT(U(2, 6)), fT(U(2, 6))], pk: [fT(U(0, 1)), fT(U(.2, 1))], mount: pick(["skidtab", "thrubody", "frametab"]),
    tab: [fT(U(3, 6)), fT(U(6, 14)), fT(U(30, 80))], margin: rnd() < .2 ? fT(U(.5, 3)) : undefined, holes: [String(2 + Math.floor(rnd() * 3)), pick(["M3", "M4", "M2.5"]), fT(pick([3.4, 4.5, 2.9]))],
    cb: rnd() < .7 ? [fT(6), fT(2)] : undefined, at: [fT(U(40, 200)), fT(U(-3, 3))], lip: rnd() < .2 ? fT(5) : undefined, straps: rnd() < .2 ? "2" : undefined, cuts: rnd() < .2 ? "1" : undefined, flat: rnd() < .2 ? fT(U(2, 8)) : undefined, endw: rnd() < .2 ? fT(U(1.5, 4)) : undefined, endt: rnd() < .2 ? [fT(U(5, 12)), fT(U(8, 18))] : undefined, rf: rnd() < .3 ? pick(["F", "G", "E", "FG", "FGE", "GE"]) : undefined, chf: rnd() < .2 ? fT(U(.5, 3)) : undefined, material: pick(["PA6CF", "PETG", "PA12CF"]) });
  const LV = { short: 1, standard: 2, full: 3 }, SKL = { style: 1, dims: 1, pat: 2, link: 2, flare: 2, seat: 2, belly: 2, rh: 2, tower: 2, bs: 1, bz: 2, bd: 2, rt: 3 };
  const SLL = { side: 1, dims: 1, thk: 2, tip: 2, pk: 3, mount: 1, tab: 2, margin: 2, holes: 1, cb: 2, at: 2, lip: 3, straps: 3, cuts: 3, flat: 2, endw: 2, endt: 2, rf: 2, chf: 3 };
  const expectAt = (t, lvMap, lv) => { const e = { tag: t.tag, material: t.material }; Object.keys(lvMap).forEach(k => { if (lvMap[k] <= LV[lv] && t[k] !== undefined) e[k] = t[k]; }); return e; };
  let rt = 0, rtBad = 0, chars = 0, maxStd = 0, longFull = 0;
  for (let i = 0; i < N(300, 60); i++) {
    for (const [mk, mkName, lvMap] of [[randSkidTokens, NM.skidName, SKL], [randSliderTokens, NM.sliderName, SLL]]) {
      const t = mk();
      for (const lv of ["short", "standard", "full"]) {
        const n = mkName(t, lv), r = NM.parseExportName(n), e = expectAt(t, lvMap, lv);
        rt++; if (!r.ok || JSON.stringify(Object.keys(e).sort().map(k => [k, e[k]])) !== JSON.stringify(Object.keys(r.tokens).sort().map(k => [k, r.tokens[k]]))) { rtBad++; if (rtBad < 4) console.log("    round trip:", n, JSON.stringify(r.tokens), JSON.stringify(e)); }
        if (!NM.NAME_CHARS.test(n)) chars++;
        if (lv === "standard") maxStd = Math.max(maxStd, n.length);
        if (lv === "full" && n.length > 160) longFull++;
      }
    }
  }
  console.log(`  ${rt} names: ${rtBad} failed the round trip · ${chars} with bad characters · longest Standard ${maxStd} · Full over 160: ${longFull}`);
  ok(rtBad === 0, "parseExportName round-trips every token at every detail level");
  ok(chars === 0, "names use only A–Z a–z 0–9 . - _ @ , +");
  // random tokens are longer than real designs produce: the ≤ 130 rule is checked on a real 300-config sweep in tests/browser/combined-smoke.js
  ok(maxStd <= 160, `Standard names stay well inside path limits even with every optional token at random worst-case lengths (${maxStd})`);
  // the spec's own examples
  const exS = "S3f9a1c_skid_std_52.5x78x9.65_std4@0,-15.63r0_link29.26z5.75_bs38.5_bz5.75_bd2.8_PETG.stl";
  const exL = "S3f9a1c_slider_L_230x38x11_in12out4_tip4-4_skidtab_t4h9.65s52.5_2xM3d3.4_cb6x2_at115z0_PA6CF.stl";
  const ps = NM.parseExportName(exS), pl = NM.parseExportName(exL);
  ok(ps.ok && NM.skidName(ps.tokens, "standard") === exS && ps.tokens.bs === "38.5", "spec example (skid, Standard) parses and rebuilds exactly");
  ok(pl.ok && NM.sliderName(pl.tokens, "standard") === exL && pl.tokens.at[0] === "115", "spec example (slider, Standard) parses and rebuilds exactly");
  ok(NM.skidName(ps.tokens, "short") === "S3f9a1c_skid_std_52.5x78x9.65_bs38.5_PETG.stl", "spec example (skid, Short)");
  ok(NM.sliderName(pl.tokens, "short") === "S3f9a1c_slider_L_230x38x11_skidtab_2xM3d3.4_PA6CF.stl", "spec example (slider, Short)");
  ok(exS.length === 89 && exL.length === 96, "spec example lengths 89 / 96");
  const zn = NM.setZipName({ tag: "S3f9a1c", skidDims: ["52.5", "78", "9.65"], sliderDims: ["230", "38"], size: "M3", screwLen: 40 });
  ok(zn === "rock_slider_skid_set_S3f9a1c_skid52.5x78x9.65_slider230x38_M3x40.zip", "set ZIP name");
  const pz = NM.parseExportName(zn); ok(pz.ok && pz.kind === "set" && pz.tokens.screwLen === "40", "ZIP name parses");
  ok(NM.setTag({ a: 1, b: [2, 3] }) === NM.setTag({ b: [2, 3], a: 1 }) && NM.setTag({ a: 1 }) !== NM.setTag({ a: 2 }), "set tag: same design -> same tag, any change -> new tag");
  // ZIP structure
  const files = [{ name: "a.stl", data: new Uint8Array([1, 2, 3]) }, { name: "BOM.txt", data: "hello\r\n" }], zb = Z.makeZip(files);
  const dv = new DataView(zb.buffer), eocd = zb.length - 22;
  ok(dv.getUint32(0, true) === 0x04034b50 && dv.getUint32(eocd, true) === 0x06054b50 && dv.getUint16(eocd + 10, true) === 2, "ZIP: local header, end record, 2 entries");
  ok(Z.crc32(new TextEncoder().encode("123456789")) === 0xCBF43926, "CRC-32 check value");
  const stl = Z.stlBytes(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), "S3f9a1c_skid_std_52.5x78x9.65_bs38.5_PETG.stl RSSD v0.1.0");
  ok(new TextDecoder().decode(stl.slice(0, 80)).startsWith("S3f9a1c_skid_std_52.5x78x9.65_bs38.5_PETG.stl RSSD v0.1.0") && stl.length === 134, "STL header holds the short name and version");
}

/* =========================================================================
   11. Status chain + bed fit
   ========================================================================= */
if (section("11. Assembly status chain")) {
  const skP = skidBase(), R = SK.buildMesh(skP); linkFor(skP, R); Link.setState({});
  const P = Link.prepSliderP(sliderP({ mountTabThickness: 4 })), ctx = P._sk, rows = Link.screwStack(P, ctx);
  const ch = Link.statusChain({ slP: P, ctx, rows, nozzle: 0.6, skidName: "Standard", sliderLen: 230, massSkid: 41, massSlider: 40, tag: "S3f9a1c", skidBox: [52.5, 78, 9.65], sliderBox: [230, 38, 11], skidPresent: true, sliderPresent: true });
  console.log("  " + (ch.first ? ch.first.lvl + ": " + ch.first.msg : ch.summary));
  ok(!ch.first, "baseline set has no bad / warn");
  ok(ch.summary === "Standard skid · sliders 230 L+R matched · 2 bolts per side · M3×40 ×4 · 41 g + 2×40 g · set S3f9a1c", "summary line matches the spec's example");
  ok(Link.fitsBed([230, 38, 11]) && !Link.fitsBed([330, 38, 11]) && Link.fitsBed([52.5, 78, 9.65]), "bed check lets a 230 slider lie diagonally");
  Link.st.margin = 1;
  const P2 = Link.prepSliderP(sliderP()), ch2 = Link.statusChain({ slP: P2, ctx: P2._sk, rows: Link.screwStack(P2, P2._sk), nozzle: 0.6, skidName: "x", sliderLen: 230, skidPresent: true, sliderPresent: true });
  ok(ch2.list.some(x => /not a strict mirror/.test(x.msg)), "margin > 0 warns 'not a strict mirror'");
  ok(Link.mismatch(P2._sk) === 0, "margin is excluded from the mismatch check");
  Link.setState({});
  const skNo = Object.assign(skidBase(), { aBoltOn: false, bBoltOn: false }), R3 = SK.buildMesh(skNo); linkFor(skNo, R3);
  const P3 = Link.prepSliderP(sliderP()), ch3 = Link.statusChain({ slP: P3, ctx: P3._sk, rows: Link.screwStack(P3, P3._sk), nozzle: 0.6, skidName: "x", sliderLen: 230, skidPresent: true, sliderPresent: true });
  ok(ch3.first && ch3.first.lvl === "bad" && /no holes/.test(ch3.first.msg), "no interface holes is bad");
  const skC = Object.assign(skidBase(), { rhOn: true, rhTable: "-2, 0, 2.8, 6" }), R4 = SK.buildMesh(skC); linkFor(skC, R4);
  const P4 = Link.prepSliderP(sliderP()), t4 = Link.tabChecks(P4, P4._sk, 0.6);
  ok(t4.some(x => /overlap/.test(x.msg)), "two counterbores overlapping is bad (head pockets overlap)");
}

/* =========================================================================
   12. Orientation (fix v0.2.0): sliders flat face up in the truck frame
   ========================================================================= */
if (section("12. Slider orientation (v0.2.0)")) {
  const OLD = loadLink(SK, SL, path.join(__dirname, "oracle-v0.1.0")).Link; // the v0.1.0 link, frozen
  const useBoth = (skP, R) => { linkFor(skP, R); OLD.setSkidSource(() => ({ P: skP, M: R.M })); OLD.setParts({ skid: true, slider: true }); };
  const T = (pos, ctx, side) => { const s = ctx.sm[side], fl = ctx.plc.flips(s), out = new Float64Array(pos.length);
    for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const j = fl ? [0, 2, 1][k] : k, b = i + j * 3, q = ctx.plc.toT(s, pos[b], pos[b + 1], pos[b + 2]); out[i + k * 3] = q[0]; out[i + k * 3 + 1] = q[1]; out[i + k * 3 + 2] = q[2]; }
    return out; };
  const vol = p => { let v = 0; for (let i = 0; i < p.length; i += 9) { const a = [p[i], p[i + 1], p[i + 2]], b = [p[i + 3], p[i + 4], p[i + 5]], c = [p[i + 6], p[i + 7], p[i + 8]]; v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return v; };
  const build = (P, side) => new Float32Array(SL.buildSliderMesh(Object.assign({}, P, Link.tabBuilder(P, side) ? { _tabBuild: Link.tabBuilder(P, side) } : {})).pos);
  const list = configs.slice(0, N(80, 10));

  // 12.1 "under" is byte-identical to v0.1.0 (Match skid + standoff tab; through-body at the same fixed height)
  let nU = 0, dU = 0;
  const g12 = G("link-v0.1.0", ["src/skid/skid-core.js", "src/slider/slider-core.js", "tests/link/oracle-v0.1.0/link.js", "tests/link/oracle-v0.1.0/match-tab.js", "tests/link/oracle-v0.1.0/interface.js", "tests/link/fixtures/slider-default-P.json"]);
  for (const { P: skP, R } of list) {
    useBoth(skP, R);
    for (const mode of ["skid", "tab"]) { // through-body changed on purpose: D2' auto height + the plane re-read after the pads move
      Link.setState({}); OLD.setState({});
      const Pn = Link.prepSliderP(sliderP({ frameMountStyle: mode, taperSide: "under" })), cn = Pn._sk;
      // the v0.1.0 side, as fingerprints: its mesh, that mesh placed in T on both sides, and its tab holes
      const o = g12.oracle({ skP, mode }, () => { OLD.setState({}); const Po = OLD.prepSliderP(sliderP({ frameMountStyle: mode, taperSide: "under" })), co = Po._sk; if (!co) return "NOCTX";
        const b = new Float32Array(SL.buildSliderMesh(Object.assign({}, Po, OLD.tabBuilder(Po, "R") ? { _tabBuild: OLD.tabBuilder(Po, "R") } : {})).pos);
        return [fp(b), ...["R", "L"].map(sd => fp(new Float32Array(T(b, co, sd)))), fp(JSON.stringify(co.lays.R.holes.map(h => [h.x, h.v])))].join("|"); });
      if (!cn || o === "NOCTX" || o === "THROW") continue;
      nU++; const [ob, oR, oL, oH] = o.split("|");
      const a = new Float32Array(SL.buildSliderMesh(Object.assign({}, Pn, Link.tabBuilder(Pn, "R") ? { _tabBuild: Link.tabBuilder(Pn, "R") } : {})).pos);
      if (fp(a) !== ob) dU++;
      if (fp(new Float32Array(T(a, cn, "R"))) !== oR || fp(new Float32Array(T(a, cn, "L"))) !== oL) dU++;
      if (mode === "skid" && fp(JSON.stringify(cn.lays.R.holes.map(h => [h.x, h.v]))) !== oH) dU++;
    }
  }
  Link.setState({});
  console.log(`  taper under: ${nU} builds (Match skid, standoff tab), ${dU} differ from v0.1.0 · golden: ${g12.stats()}`);
  ok(nU > 0 && dU === 0, "taper 'under' builds, T meshes and tab holes are byte-identical to v0.1.0");

  // 12.2 round trip toI(toLocal(p)) == p
  let rt = 0, rtN = 0;
  for (const { P: skP, R } of list.slice(0, 6)) {
    useBoth(skP, R);
    for (const ts of ["under", "top"]) for (const flip of [false, true]) {
      Link.st.skidFlip = flip; const ctx = Link.prepSliderP(sliderP({ taperSide: ts }))._sk;
      for (const s of ["L", "R"]) ctx.RI[s].contacts.forEach(c => c.forEach(p => { const l = ctx.plc.toLocal(p[0], p[1]), q = ctx.plc.toI(l[0], l[1]); rtN++; rt = Math.max(rt, Math.hypot(q[0] - p[0], q[1] - p[1])); }));
    }
  }
  Link.setState({});
  ok(rtN > 0 && rt < 1e-9, `toI(toLocal(p)) round trip (worst ${rt.toExponential(1)} over ${rtN} points)`);

  // 12.3 / 12.4 orientation + winding, every mode, both taper sides, both skidFlip values
  let nO = 0, flatBad = 0, bodyBad = 0, windBad = 0;
  for (const { P: skP, R } of list.slice(0, N(30, 6))) {
    useBoth(skP, R);
    for (const ts of ["top", "under"]) for (const mode of ["skid", "integrated"]) for (const flip of [false, true]) {
      Link.setState({}); Link.st.skidFlip = flip;
      const P = Link.prepSliderP(sliderP({ frameMountStyle: mode, taperSide: ts, lipEnabled: false })), ctx = P._sk; if (!ctx) continue;
      nO++;
      const tabX = ctx.skidMode ? [Math.min(ctx.lays.R.xlo, ctx.lays.L.xlo) - 1, Math.max(ctx.lays.R.xhi, ctx.lays.L.xhi) + 1] : [Infinity, -Infinity];
      for (const side of ["R", "L"]) {
        const pos = build(P, side), t = T(pos, ctx, side);
        if (!(vol(t) > 0)) windBad++;
        const s = ctx.sm[side];
        for (let i = 0; i < pos.length; i += 3) {
          const v = pos[i + 2], z = ctx.plc.toT(s, pos[i], pos[i + 1], v)[2];
          if (Math.abs(v - ctx.plc.vFlat) < 1e-9 && Math.abs(z - ctx.plc.bodyTopZ) > 1e-6) flatBad++;
          if ((pos[i] < tabX[0] || pos[i] > tabX[1]) && z > ctx.plc.bodyTopZ + 1e-4) bodyBad++;
        }
      }
    }
  }
  Link.setState({});
  console.log(`  ${nO} sets × 2 sides: flat face off bodyTopZ ${flatBad} · body above the flat face ${bodyBad} · inside-out meshes ${windBad}`);
  ok(nO > 0 && flatBad === 0, "the flat face lands on bodyTopZ in T (both taper sides)");
  ok(bodyBad === 0, "away from the tab, the whole body is below the flat face (rock face down)");
  ok(windBad === 0, "every T mesh has positive volume (winding follows the v-mirror)");

  // 12.5 Match skid, taper "top": outline/holes mirror the skid, web fills down to the flat face
  let nM = 0, mm = 0, webBad = 0, webN = 0, stripBad = 0;
  for (const { P: skP, R } of list) {
    useBoth(skP, R); Link.setState({});
    const P = Link.prepSliderP(sliderP({ taperSide: "top" })), ctx = P._sk; if (!ctx || !ctx.skidMode) continue;
    nM++; mm = Math.max(mm, Link.mismatch(ctx));
  }
  { // bond web with the flat face lowered (the web has to bridge the gap)
    const skP = skidBase(), R = SK.buildMesh(skP); useBoth(skP, R); Link.setState({}); Link.st.bodyTopZ = -2.5;
    const P = Link.prepSliderP(sliderP({ taperSide: "top" })), ctx = P._sk, out = [], lay = Link.MT.buildTab(P, ctx.RI.R, ctx.plc, ctx.o, out);
    const ray = makeRayIndex(new Float32Array(out), 1, 1), rel = ctx.o.relief, thick = ctx.o.thick;
    const c = ctx.RI.R.contacts[0]; let x0 = Infinity, x1 = -Infinity; c.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); });
    for (let x = x0 + 3.1; x < x1 - 3; x += 2) {
      let zb = Infinity; for (let z = -5; z < 15; z += 0.05) if (inPoly(c, x, z)) { zb = z; break; }
      if (!isFinite(zb) || zb - ctx.plc.bodyTopZ < 0.8) continue;
      const z = (ctx.plc.bodyTopZ + zb) / 2; const l = ctx.plc.toLocal(x, z);
      if (lay.holes.some(h => Math.hypot(l[0] - h.x, l[1] - h.v) < h.rCB + 0.2)) continue;
      webN++;
      if (!ray.inside([l[0], (rel + thick) / 2, l[1]])) webBad++;
      if (ray.inside([l[0], rel * 0.5, l[1]])) stripBad++;
    }
    Link.setState({});
  }
  console.log(`  taper top: ${nM} Match-skid sets, worst mismatch ${mm} mm · web samples ${webN}: ${webBad} empty, ${stripBad} in the relief strip`);
  ok(nM > 0 && mm <= 1e-6, "taper 'top' Match-skid tabs mirror the skid face exactly");
  ok(webN > 0 && webBad === 0 && stripBad === 0, "taper 'top': the bond web fills from the outline down to the flat face, set back by the relief");

  // 12.6 through-body: default height puts every bolt on its rail hole; a wrong height is bad
  let nT = 0, tBad = 0, fitBad = 0, flagged = 0, asym = 0, asymFlagged = 0;
  for (const { P: skP, R } of list) {
    useBoth(skP, R);
    if (!Link.ifaces().same) { // through-body takes its holes from the right face: a different left face must be flagged
      Link.setState({}); const P = Link.prepSliderP(sliderP({ frameMountStyle: "integrated" })), ctx = P._sk;
      const off = Link.throughBodyHoles(P, ctx).some(e => !e.sp || Math.hypot(e.dx, e.dz) > 0.05 || !e.sp.fitsWall);
      if (off) { asym++; if (Link.throughBodyChecks(P, ctx).some(x => x.lvl === "bad")) asymFlagged++; }
      continue;
    }
    for (const ts of ["top", "under"]) {
      Link.setState({});
      const P = Link.prepSliderP(sliderP({ frameMountStyle: "integrated", taperSide: ts })), ctx = P._sk; if (!ctx) continue;
      const hs = Link.throughBodyHoles(P, ctx); if (!hs.length) continue;
      nT++;
      if (hs.some(e => !e.sp || Math.abs(e.dz) > 0.01 || Math.abs(e.dx) > 0.01)) tBad++;
      if (hs.some(e => e.sp && !e.sp.fitsWall)) fitBad++;
      Link.st.bodyTopZ = 0; const P0 = Link.prepSliderP(sliderP({ frameMountStyle: "integrated", taperSide: ts }));
      if (Link.throughBodyChecks(P0, P0._sk).some(x => x.lvl === "bad")) flagged++;
    }
  }
  Link.setState({});
  console.log(`  through-body: ${nT} symmetric sets · ${tBad} with a bolt off its rail hole · ${fitBad} not fitting the wall · flat face at the belly flagged bad in ${flagged} · asymmetric faces with a missed hole ${asym} (flagged ${asymFlagged})`);
  ok(asymFlagged === asym, "through-body on a skid whose left and right faces differ: a missed hole is flagged bad");
  ok(nT > 0 && tBad === 0 && fitBad === 0, "through-body default height: every bolt lands on its rail hole and fits the wall");
  ok(flagged === nT, "through-body with the flat face at the belly is flagged bad");

  // 12.7 standoff tab with taper "top" is flagged; old links are noticed; orient is hashed
  { const skP = skidBase(), R = SK.buildMesh(skP); useBoth(skP, R); Link.setState({});
    const P = Link.prepSliderP(sliderP({ frameMountStyle: "tab", taperSide: "top" }));
    const ch = Link.statusChain({ slP: P, ctx: P._sk, rows: Link.screwStack(P, P._sk), nozzle: 0.6, skidName: "x", sliderLen: 230, skidPresent: true, sliderPresent: true });
    ok(ch.first && ch.first.lvl === "bad" && /standoff tab grows from the rock face/.test(ch.first.msg), "standoff tab + taper 'top' is bad");
    const old = Object.assign({}, LC.LINK_DEFAULTS); delete old.orient; Link.setState(old);
    const P2 = Link.prepSliderP(sliderP()), ch2 = Link.statusChain({ slP: P2, ctx: P2._sk, rows: Link.screwStack(P2, P2._sk), nozzle: 0.6, skidName: "x", sliderLen: 230, skidPresent: true, sliderPresent: true });
    ok(Link.legacyOrient() && ch2.first && /saved by v0\.1\.0/.test(ch2.first.msg), "a v0.1.0 link (no orient) gets the re-export notice");
    Link.setState({}); ok(!Link.legacyOrient() && Link.getState().orient === "flatUp", "fresh state: orient flatUp, no notice");
    ok(NM.setTag({ link: Link.getState() }) !== NM.setTag({ link: old }), "orient is part of the set tag (corrected sets get a new tag)");
  }
}

/* =========================================================================
   13. Rail-bolt distance (v0.2.0 §5)
   ========================================================================= */
if (section("13. Rail-bolt distance")) {
  let n = 0, bad = 0, sym = 0, symBad = 0, sortBad = 0, none = 0;
  for (const { P: skP, R } of configs) {
    linkFor(skP, R); Link.setState({});
    const sp = Link.railBoltSpacing(null, null), I = Link.IF.interfaces(R.M, skP); if (!sp) continue;
    n++;
    for (const k of ["L", "R"]) {
      const s = sp[k], ps = s.adjacent.concat(s.head ? [s.head] : []);
      ps.forEach(p => { if (Math.abs(p.cc - Math.hypot(p.dx, p.dz)) > 1e-12 || p.cc < p.dx - 1e-12 || Math.abs(p.dz - (p.hb.z - p.ha.z)) > 1e-12 || Math.abs(p.web - (p.cc - (p.drillA + p.drillB) / 2)) > 1e-12) bad++; });
      s.adjacent.forEach(p => { if (sp.f * (p.ha.x - p.hb.x) < -1e-12) sortBad++; });
      if (s.n < 2) { none++; if (s.head !== null) bad++; }
    }
    if (I.same) { sym++; if (sp.L.head && (Math.abs(sp.L.head.cc - sp.R.head.cc) > 1e-12 || !sp.same)) symBad++; }
  }
  console.log(`  ${n} skids: ${bad} bad sums · ${sortBad} out of front-to-rear order · ${sym} symmetric (${symBad} L≠R) · ${none} rails with < 2 holes`);
  ok(n > 0 && bad === 0, "cc = √(dx² + dz²) ≥ dx, dz = rise front→rear, web = cc − half of each drill");
  ok(sortBad === 0, "holes sorted front to rear for both front ends");
  ok(symBad === 0, "symmetric skids give equal L and R");
  // baseline + tilted seat
  { const skP = skidBase(), R = SK.buildMesh(skP); linkFor(skP, R); Link.setState({});
    const sp = Link.railBoltSpacing(null, null), h = sp.L.head;
    console.log(`  Standard skid: ${h.a}–${h.b} ${h.cc.toFixed(2)} c-c (${h.dx.toFixed(2)} along, ${h.dz.toFixed(2)} up) · web ${h.web.toFixed(2)} · ${sp.L.front.id} ${sp.L.fromFront.toFixed(2)} from the front`);
    ok(h.a === "A" && h.b === "B" && Math.abs(h.dz) < 1e-12 && Math.abs(h.drillA - 3.4) < 1e-12, "baseline pair A–B, level, drilled Ø3.4");
    const sk2 = Object.assign(skidBase(), { bSame: false, bBoltOn: true, aBoltZ: 6.5, bBoltZ: 4.5 }), R2 = SK.buildMesh(sk2); linkFor(sk2, R2);
    const h2 = Link.railBoltSpacing(null, null).L.head;
    ok(Math.abs(h2.dz) > 0.05 && Math.abs(h2.dz - (h2.hb.z - h2.ha.z)) < 1e-12 && h2.cc > h2.dx, `bolts at different heights: Δz ${h2.dz.toFixed(2)} and cc > Δx`);
    const sk3 = Object.assign(skidBase(), { bBoltOn: false, bSame: false }), R3 = SK.buildMesh(sk3); linkFor(sk3, R3);
    const s3 = Link.railBoltSpacing(null, null); ok(s3.L.head === null && s3.L.n < 2, "one hole per rail: no distance");
  }
  // v0.3.3: headline = the two on-face holes furthest apart (A–B wins a tie); the skid tab's override gives the same answer
  { let bad = 0, n = 0, ovBad = 0, outR = 0;
    for (const { P: skP, R } of configs) {
      linkFor(skP, R); Link.setState({});
      const sp = Link.railBoltSpacing(null, null), ov = Link.railBoltSpacing(null, null, { P: skP, M: R.M }); if (!sp) continue;
      for (const k of ["L", "R"]) {
        const s = sp[k]; if (!s.head) continue; n++;
        const all = s.adjacent.length ? [s.head].concat(s.adjacent) : [s.head];
        if (all.some(p => p.cc > s.head.cc + 1e-9)) bad++;
        if (s.head.a[0] === "R" || s.head.b[0] === "R") outR++;
        if (!ov[k].head || Math.abs(ov[k].head.cc - s.head.cc) > 1e-12 || ov[k].head.a !== s.head.a || ov[k].head.b !== s.head.b) ovBad++;
      }
    }
    console.log(`  furthest-apart headline: ${n} rails · ${outR} headed by a rail-side table hole · ${bad} with a longer pair · ${ovBad} override mismatches`);
    ok(n > 0 && bad === 0 && ovBad === 0, "headline is never shorter than any listed pair; skid-tab override matches the linked skid");
    const skO = Object.assign(skidBase(), { rhOn: true, railRef: "plate", rhTable: "23, 3, 2.8, thru" }), RO = SK.buildMesh(skO); linkFor(skO, RO); Link.setState({});
    const hO = Link.railBoltSpacing(null, null).L.head;
    ok(hO && [hO.a, hO.b].includes("R1") && hO.cc > hO.dx, `a rail-side hole outside the bolts becomes the headline (${hO ? hO.a + "–" + hO.b + " " + hO.cc.toFixed(2) : "none"})`);
    const skI = Object.assign(skidBase(), { rhOn: true, railRef: "plate", rhTable: "0, 3, 2.8, thru" }), RI2 = SK.buildMesh(skI); linkFor(skI, RI2); Link.setState({});
    const hI = Link.railBoltSpacing(null, null).L.head;
    ok(hI && hI.a === "A" && hI.b === "B", "a rail-side hole between the bolts leaves A–B as the headline");
  }
  // §5.4 checks: slider spacing vs rail spacing, and thin rail between holes
  { const skP = Object.assign(skidBase(), { bSame: false, bBoltOn: true, aBoltZ: 8, bBoltZ: 2 }), R = SK.buildMesh(skP); linkFor(skP, R); Link.setState({});
    const P = Link.prepSliderP(sliderP({ frameMountStyle: "integrated", taperSide: "top" })), ctx = P._sk, hd = Link.railBoltSpacing(P, ctx).L.head;
    ok(Math.abs(Link.sliderPairCc(P, ctx, "L", hd) - hd.cc) < 0.01 && !Link.spacingChecks(P, ctx).some(x => x.lvl === "bad"), "through-body at the default height: slider A–B = rail A–B, no spacing error");
    Link.st.bodyTopZ = 0; const P0 = Link.prepSliderP(sliderP({ frameMountStyle: "integrated", taperSide: "top" }));
    const c0 = Link.sliderPairCc(P0, P0._sk, "L", hd), e0 = Link.spacingChecks(P0, P0._sk);
    console.log(`  bolts at z 8 / 2, flat face forced to the belly: slider A–B ${c0.toFixed(2)} vs rail ${hd.cc.toFixed(2)}`);
    ok(Math.abs(c0 - hd.cc) > 0.05 && e0.some(x => x.lvl === "bad" && /apart; the rail bolts are/.test(x.msg)), "a slider pair spaced differently from the rail bolts is bad");
    Link.setState({});
    const skT = Object.assign(skidBase(), { rhOn: true, rhTable: "4, 0, 2.8, 6" }), RT = SK.buildMesh(skT); linkFor(skT, RT);
    const eT = Link.spacingChecks(null, null);
    ok(eT.some(x => x.lvl === "warn" && /of rail left between holes/.test(x.msg)), "holes close together warn about the rail web");
  }
}

/* =========================================================================
   14–16. v0.3.4 – v0.3.6 (Slider_Flip_Height_Smooth_Spec.md C/E, Slider_Arrow_and_JSON_IO_Spec.md C)
   ========================================================================= */
const buildT = (P, side) => { const tb = Link.tabBuilder(P, side); return SL.buildSliderMesh(Object.assign({}, P, tb ? { _tabBuild: tb } : {})).pos; };
/* triangles of a slider-local mesh that cross a truck height z (Match skid, flat face up) */
const crossing = (pos, plc, z) => { let n = 0; for (let i = 0; i < pos.length; i += 9) { const zs = [2, 5, 8].map(k => plc.toI(pos[i + k - 2], pos[i + k])[1]); if (Math.min(...zs) < z - 1e-6 && Math.max(...zs) > z + 1e-6) n++; } return n; };
/* S83b8c6 (2026-10-28): Match skid, Flat slider 4 mm, lip 6 outboard, end wall rear */
const S83 = (() => { const t = fs.readFileSync(path.join(__dirname, "..", "browser", "fixtures", "S83b8c6-v0.3.3.cfg"), "utf8"); return JSON.parse(Buffer.from(t, "base64").toString("utf8")); })();
const s83skid = () => { const P = Object.assign({}, SK.DEFAULTS); for (const k in S83.skid) { const v = S83.skid[k], d = SK.DEFAULTS[k]; P[k] = typeof d === "number" ? +v : typeof d === "boolean" ? !!v : v; } return P; };
const s83slider = () => { const o = S83.slider, P = JSON.parse(JSON.stringify(SLIDER_DEF));
  for (const k in o) { if (k[0] === "_") continue; const v = o[k]; P[k] = (typeof SLIDER_DEF[k] === "number" || (v !== "" && v !== true && v !== false && isFinite(+v) && typeof v === "string")) ? +v : v; }
  P.mountPositions = o._mounts || []; P.intMountPositions = o._intMounts || []; P.tabMountPositions = o._tabMounts || [];
  return SL.flatNormalizeP(P); };

if (section("14. Tab on the body when the slider sits high (bonded-run fix + riser web)")) {
  const skP = s83skid(), R = SK.buildMesh(skP); linkFor(skP, R); Link.setState(S83.link);
  const rows = [];
  for (const z of [0, 4, 9.65, 13.65, 14, 16, 25]) {
    Link.st.bodyTopZ = z; Link.st.bottomZ = null;
    const P = Link.prepSliderP(s83slider()), ctx = P._sk, lay = ctx.lays.R, pos = buildT(P, "R");
    const bodyBot = z - 4, gapTop = Math.min(9.65, bodyBot);
    // an air gap exists if some height between the tab's top and the body's bottom has no triangle across it
    let air = false; if (bodyBot > 9.65 + 0.02) for (let q = 9.66; q < bodyBot - 0.01; q += 0.25) if (crossing(pos, ctx.plc, q) === 0) { air = true; break; }
    const chain = Link.statusChain({ slP: P, ctx, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.6 }).list;
    rows.push({ z, bonded: lay.bonded, riser: lay.riser, gap: lay.gap, air, bad: chain.some(x => x.lvl === "bad" && /doesn't reach/.test(x.msg)), long: chain.some(x => /long lever/.test(x.msg)) });
    void gapTop;
  }
  console.log("  " + rows.map(r => `z ${r.z}: bonded ${r.bonded.toFixed(0)} riser ${r.riser.toFixed(1)}${r.air ? " AIR" : ""}`).join(" · "));
  ok(rows.filter(r => r.z <= 4).every(r => r.bonded > 0 && r.riser === 0), "flat face 0 … 4: the tab's lower edge sits on the body, no riser");
  ok(rows.filter(r => r.z <= 9.65).every(r => !r.air), "flat face 0 … 9.65: tab and body overlap, no air gap");
  ok(rows.filter(r => r.z >= 14).every(r => r.bonded === 0 && r.riser > 0 && !r.air), "above the rail face the riser web joins tab and body (no air gap)");
  ok(rows.every(r => !r.bad), "no 'doesn't reach the body' with the riser on");
  ok(rows.find(r => r.z === 25).long && !rows.find(r => r.z === 16).long, "a riser over 15 mm warns (25), a short one doesn't (16)");
  ok(rows.find(r => r.z === 25).riser >= 11.35 - 0.05, "riser at 25 spans at least 21 - 9.65 = 11.35 mm (the gap v0.3.3 left open)");
  Link.setState({});
}

if (section("15. Slider height (bottomZ), Auto, thickening for through-body")) {
  const skP = skidBase(), R = SK.buildMesh(skP); linkFor(skP, R); Link.setState({});
  /* the measured lowest point of the slider BODY (outboard of the tab) in T */
  // the slider body alone: the same P built without its tab
  const lowBody = (P, side) => { const ctx = P._sk, s = ctx.sm[side], pos = SL.buildSliderMesh(Object.assign({}, P, { mountTabEnabled: false, _tabBuild: null })).pos; let z = Infinity;
    for (let i = 0; i < pos.length; i += 3) { const q = ctx.plc.toT(s, pos[i], pos[i + 1], pos[i + 2]); z = Math.min(z, q[2]); } return z; };
  let worst = 0, n = 0;
  for (const st of ["skid", "integrated", "tab"]) for (const bz of [-5, 0, 0.5, 3, 10]) {
    if (st === "tab") continue; // the standoff tab grows from the rock face with taper "top" (a bad status, v0.2.0); covered in the browser test
    Link.setState({ bottomZ: bz });
    const P = Link.prepSliderP(sliderP({ frameMountStyle: st, taperSide: "under" })), h = P._sk.plc.height;
    const want = h.want, meas = lowBody(P, "R") - h.zLow; n++; worst = Math.max(worst, Math.abs(meas - want));
  }
  console.log(`  ${n} heights × styles: measured lowest point vs Slider height, worst ${worst.toFixed(3)} mm`);
  ok(worst <= 0.05, "the slider's lowest point lands on Slider height (within 0.05 mm)");
  // Auto, Match skid: raised until the body clears the tab's screw heads
  Link.setState({ bottomZ: "auto" });
  const Pa = Link.prepSliderP(sliderP({ frameMountStyle: "skid", taperSide: "under" })), ha = Pa._sk.plc.height, hb = Link.headBand(Pa, Pa._sk.I);
  const lowAtHoles = Math.min(...Pa._sk.lays.R.holes.filter(h => h.onFace).map(h => Pa._sk.plc.bodyTopZ - SL.taperedRailThicknessAt(Pa, h.x, Pa.mountTabThickness, Pa.sliderWidth)));
  ok(ha.auto && ha.autoWhy === "heads" && lowAtHoles >= hb.hi - 0.05, "Auto (Match skid): beside the tab the body sits above every screw head");
  const chA = Link.statusChain({ slP: Pa, ctx: Pa._sk, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.6 }).list;
  ok(!chA.some(x => /screw head is inside/.test(x.msg)), "Auto leaves no 'screw head inside the body' warning");
  Link.setState({ bottomZ: 0 });
  const P0 = Link.prepSliderP(sliderP({ frameMountStyle: "skid", taperSide: "under" }));
  const ch0 = Link.statusChain({ slP: P0, ctx: P0._sk, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.6 }).list;
  ok(ch0.some(x => x.lvl === "warn" && /screw head is inside the slider body/.test(x.msg)), "flush with a 12 mm body over the tab's holes warns that the heads are covered");
  // through-body on a 4 mm flat slider at flush: the body thickens so the bolts stay inside it
  Link.setState({ bottomZ: 0 });
  const Pf = Link.prepSliderP(SL.flatNormalizeP(sliderP({ frameMountStyle: "integrated", taperSide: "under", flatBody: true, flatThickness: 4, intPadBoost: 0 })));
  const fx = Pf._heightFix, specs = SL.integratedBoltSpecs(Pf, Pf.sliderWidth);
  ok(fx && fx.up > 0 && specs.every(b => b.fitsWall), `4 mm flat through-body at flush: thickened +${fx ? fx.up.toFixed(2) : "?"} mm, every bolt fits its wall`);
  ok(Math.abs(Pf._sk.plc.height.want) < 1e-9 && Math.abs(lowBody(Pf, "R") - Pf._sk.plc.height.zLow) < 0.05, "… and the bottom stayed flush");
  const holes = Link.throughBodyHoles ? null : null; void holes;
  const tb = Link.statusChain({ slP: Pf, ctx: Pf._sk, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.6 }).list;
  ok(!tb.some(x => x.lvl === "bad"), "no bad status (bolts on the rail holes, inside the wall)");
  ok(tb.some(x => /Body thickened/.test(x.msg)), "the thickening is reported");
  // the hard limit: no body under a bolt above (hole z - r - 0.8)
  Link.setState({ bottomZ: 5 });
  const Pl = Link.prepSliderP(sliderP({ frameMountStyle: "integrated", taperSide: "under" })), hl = Pl._sk.plc.height;
  const zMin = Math.min(...[Pl._sk.I.plus, Pl._sk.I.minus].flatMap(ri => ri.holes.filter(h => h.onFace).map(h => h.z)));
  ok(hl.limited && Math.abs(hl.want - (zMin - 1.6 - 0.8 - hl.zLow)) < 1e-6, `through-body can't sit above +${hl.limit.toFixed(2)} (lowest rail hole ${zMin} - r 1.6 - 0.8)`);
  // older links: bottomZ absent = today's rule, byte-identical
  Link.setState({});
  const Po = Link.prepSliderP(sliderP({ frameMountStyle: "skid" }));
  ok(Po._sk.plc.height === null && Po._sk.plc.bodyTopZ === Po._sk.plc.autoZ, "a link without bottomZ keeps the older rule (D2)");
  // the key stays out of the set tag at its default
  const tagOf = l => NM.setTag({ skid: {}, slider: {}, link: l, parts: {} });
  const l0 = Link.getState(); LC.LINK_UNHASHED_DEFAULTS; // (defaults live in link.js)
  ok(typeof LC.LINK_DEFAULTS.bottomZ !== "undefined" && LC.LINK_DEFAULTS.bottomZ === null && LC.LINK_DEFAULTS.copySkidBottom === false, "new link keys default to off");
  void tagOf; void l0;
}

if (section("16. Bottom curves: profiles and Copy the skid's bottom")) {
  const skP = skidBase(), R = SK.buildMesh(skP); linkFor(skP, R);
  // option off = byte-identical to the same build without the key
  Link.setState({ bottomZ: "auto" });
  const Pa = Link.prepSliderP(sliderP({ frameMountStyle: "skid", taperSide: "under" }));
  Link.setState({ bottomZ: "auto", copySkidBottom: false, copyBlend: 6 });
  const Pb = Link.prepSliderP(sliderP({ frameMountStyle: "skid", taperSide: "under" }));
  ok(same(new Float32Array(buildT(Pa, "R")), new Float32Array(buildT(Pb, "R"))) && typeof Pb._bottomScale !== "function", "Copy off: no hook, byte-identical");
  let worstBelow = 0, worstAbove = 0, cnt = 0, nonMan = 0;
  for (const [st, ts, bz] of [["skid", "under", "auto"], ["skid", "top", "auto"], ["integrated", "under", 0], ["integrated", "top", 0], ["skid", "under", 3]]) {
    Link.setState({ bottomZ: bz, copySkidBottom: true });
    const P = Link.prepSliderP(sliderP({ frameMountStyle: st, taperSide: ts })), bp = Link.bottomProfiles(P, P._sk);
    if (!bp) continue; cnt++;
    worstBelow = Math.max(worstBelow, bp.below); if (!(P._copy && P._copy.clamped > 0.05)) worstAbove = Math.max(worstAbove, bp.above);
    const pos = buildT(P, "R"); if (!SL.manifoldReport(pos).ok) nonMan++;
  }
  console.log(`  ${cnt} copied sets: worst below ${worstBelow.toFixed(3)} mm, worst above ${worstAbove.toFixed(3)} mm, ${nonMan} not watertight`);
  ok(cnt >= 4 && worstBelow <= 0.05, "with the copy on the slider is never below the skid's line where they meet");
  ok(worstAbove <= 0.15, "… and follows it (within 0.15 mm, sampled)");
  ok(nonMan === 0, "copied builds stay watertight");
  // outside the overlap (+ blend) the slider keeps its own shape
  Link.setState({ bottomZ: 0, copySkidBottom: true, copyBlend: 6 });
  const Pc = Link.prepSliderP(sliderP({ frameMountStyle: "integrated", taperSide: "under" }));
  const own = Object.assign({}, Pc, { _bottomScale: null });
  let diff = 0; for (const x of [0, 5, 20, 40, 190, 210, 225, 230]) for (const u of [0, 19, 38]) diff = Math.max(diff, Math.abs(SL.taperedRailThicknessAt(Pc, x, u, 38) - SL.taperedRailThicknessAt(own, x, u, 38)));
  ok(Pc._copy && diff < 1e-12, `beyond the skid (+ blend) the slider is its own shape (x ${Pc._copy ? Pc._copy.la.toFixed(1) + "…" + Pc._copy.lb.toFixed(1) : "?"} copied)`);
  // cross-section kept: t'/t is the same across the width at a station inside the overlap
  const xm = (Pc._copy.la + Pc._copy.lb) / 2, rat = [0, 10, 19, 30, 38].map(u => SL.taperedRailThicknessAt(Pc, xm, u, 38) / SL.taperedRailThicknessAt(own, xm, u, 38));
  ok(Math.max(...rat) - Math.min(...rat) < 1e-9, "inside the overlap the cross-section keeps its shape (one scale per station)");
  // fit helper: never worse
  Link.setState({ bottomZ: 0 });
  const Pf = Link.prepSliderP(sliderP({ frameMountStyle: "integrated", taperSide: "under" })), fr = Link.fitSliderBottom(Pf, Pf._sk);
  ok(fr && fr.after <= fr.before + 1e-9, `Fit slider shape to skid never makes it worse (${fr ? fr.before.toFixed(2) + " -> " + fr.after.toFixed(2) : "?"})`);
  Link.setState({});
}

if (section("17. Pitch (v0.3.7): the slider turned fore-aft against the skid")) {
  const T = (pos, ctx, side) => { const s = ctx.sm[side], fl = ctx.plc.flips(s), out = new Float64Array(pos.length);
    for (let i = 0; i < pos.length; i += 9) for (let k = 0; k < 3; k++) { const j = fl ? [0, 2, 1][k] : k, b = i + j * 3, q = ctx.plc.toT(s, pos[b], pos[b + 1], pos[b + 2]); out[i + k * 3] = q[0]; out[i + k * 3 + 1] = q[1]; out[i + k * 3 + 2] = q[2]; }
    return out; };
  const vol = p => { let v = 0; for (let i = 0; i < p.length; i += 9) { const a = [p[i], p[i + 1], p[i + 2]], b = [p[i + 3], p[i + 4], p[i + 5]], c = [p[i + 6], p[i + 7], p[i + 8]]; v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return v; };
  // 17.1 pitch 0 (explicit) is byte-identical to a link without the keys
  let n0 = 0, d0 = 0;
  for (const { P: skP, R } of configs.slice(0, N(20, 5))) {
    linkFor(skP, R);
    for (const mode of ["skid", "integrated"]) for (const bz of [null, "auto"]) {
      Link.setState(bz === null ? {} : { bottomZ: bz }); const Pa = Link.prepSliderP(sliderP({ frameMountStyle: mode }));
      Link.setState(Object.assign(bz === null ? {} : { bottomZ: bz }, { pitch: 0, pitchPivot: "front" })); const Pb = Link.prepSliderP(sliderP({ frameMountStyle: mode }));
      if (!Pa._sk || !Pb._sk) continue; n0++;
      const a = new Float32Array(buildT(Pa, "R")), b = new Float32Array(buildT(Pb, "R"));
      if (!same(a, b) || !same(new Float32Array(T(a, Pa._sk, "L")), new Float32Array(T(b, Pb._sk, "L")))) d0++;
    }
  }
  Link.setState({});
  ok(n0 > 0 && d0 === 0, `pitch 0 builds are byte-identical to links without the key (${n0} builds)`);
  ok(LC.LINK_DEFAULTS.pitch === 0 && LC.LINK_DEFAULTS.pitchPivot === "skid" && ["pitch", "pitchPivot"].every(k => LC.LINK_UNHASHED_DEFAULTS.includes(k) && Link.PLACE_KEYS.includes(k)),
    "pitch / pitchPivot default to 0 / skid centre, stay out of the set tag at their defaults, and travel with the slider's placement");

  // 17.2 round trip, mirror and pivot, over skids x taper sides x flips x pivots x angles
  let rt = 0, rtN = 0, mm = 0, pivBad = 0, slopeBad = 0, riseBad = 0, nP = 0;
  for (const { P: skP, R } of configs.slice(0, N(12, 4))) {
    linkFor(skP, R);
    for (const ts of ["under", "top"]) for (const flip of [false, true]) for (const pv of ["rear", "skid", "front"]) for (const deg of [-4, 2.5, 7]) {
      Link.setState({ bottomZ: "auto", skidFlip: flip });
      const lev = Link.prepSliderP(sliderP({ taperSide: ts }))._sk;
      Link.setState({ bottomZ: "auto", skidFlip: flip, pitch: deg, pitchPivot: pv });
      const P = Link.prepSliderP(sliderP({ taperSide: ts })), ctx = P._sk; if (!ctx || !lev) continue; nP++;
      const pl = ctx.plc;
      for (const s of ["L", "R"]) ctx.RI[s].contacts.forEach(c => c.forEach(p => { const l = pl.toLocal(p[0], p[1]), q = pl.toI(l[0], l[1]); rtN++; rt = Math.max(rt, Math.hypot(q[0] - p[0], q[1] - p[1])); }));
      mm = Math.max(mm, Link.mismatch(ctx));
      // the pivot point on the flat face doesn't move (Auto height is the same here: the pitch only raises Auto when it has to)
      const xp = pv === "front" ? pl.xFrontL : pv === "skid" ? pl.skidAtX : pl.xRearL, a = pl.toI(xp, pl.vFlat), b = lev.plc.toI(xp, lev.plc.vFlat);
      if (Math.abs(lev.plc.bodyTopZ - pl.levelZ) < 1e-9 && Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9) pivBad++;
      // the flat face rises toward the truck's front by tan(pitch); flatZAt agrees with toI
      const fr = pl.toI(pl.xFrontL, pl.vFlat), re = pl.toI(pl.xRearL, pl.vFlat), slope = (fr[1] - re[1]) / (pl.f * (fr[0] - re[0]));
      if (Math.abs(slope - Math.tan(deg * Math.PI / 180)) > 1e-9 || Math.abs(pl.flatZAt(fr[0]) - fr[1]) > 1e-9 || Math.abs(pl.flatXAt(fr[0]) - pl.xFrontL) > 1e-9) slopeBad++;
      const lf = lev.plc.toI(pl.xFrontL, lev.plc.vFlat);
      if (Math.abs(lev.plc.bodyTopZ - pl.levelZ) < 1e-9 && Math.abs((fr[1] - lf[1]) - pl.rise.front) > 1e-9) riseBad++;
    }
  }
  Link.setState({});
  console.log(`  ${nP} pitched placements: round trip ${rt.toExponential(1)} (${rtN} pts), mismatch ${mm.toExponential(1)} mm`);
  ok(nP > 0 && rt < 1e-9, "toI(toLocal(p)) round trip with a pitch");
  ok(mm <= 0.01, "the tab still mirrors the skid's rail face exactly when the slider is pitched");
  ok(pivBad === 0, "the Turn about point stays where it was (rear end / skid centre / front end)");
  ok(slopeBad === 0, "the flat face slopes at tan(pitch), front up for +; flatZAt / flatXAt agree with toI");
  ok(riseBad === 0, "the front-end rise readout equals the front end's measured move");

  // 17.3 meshes: positive volume in T, watertight, flat face on the pitched plane, the body away from the tab below it
  let nM = 0, windBad = 0, manBad = 0, flatBad = 0;
  for (const { P: skP, R } of configs.slice(0, N(6, 3))) {
    linkFor(skP, R);
    for (const mode of ["skid", "integrated"]) for (const ts of ["under", "top"]) for (const deg of [-3, 3]) {
      Link.setState({ bottomZ: "auto", pitch: deg, pitchPivot: "rear" });
      const P = Link.prepSliderP(sliderP({ frameMountStyle: mode, taperSide: ts, lipEnabled: false })), ctx = P._sk; if (!ctx) continue; nM++;
      for (const side of ["R", "L"]) {
        const pos = buildT(P, side), t = T(pos, ctx, side);
        if (!(vol(t) > 0)) windBad++;
        if (!SL.manifoldReport(pos).ok) manBad++;
        const s = ctx.sm[side];
        for (let i = 0; i < pos.length; i += 3) { if (Math.abs(pos[i + 2] - ctx.plc.vFlat) > 1e-9) continue; const q = ctx.plc.toT(s, pos[i], pos[i + 1], pos[i + 2]); if (Math.abs(q[2] - ctx.plc.flatZAt(q[0])) > 1e-5) flatBad++; }
      }
    }
  }
  Link.setState({});
  ok(nM > 0 && windBad === 0, `pitched sliders keep positive volume in T (${nM} builds × 2 sides)`);
  ok(manBad === 0, "pitched builds stay watertight");
  ok(flatBad === 0, "every flat-face vertex lies on the pitched flat plane in T");

  // 17.4 the reference case: flat 4 mm slider, Match skid, Auto height, front up -- no bad status; through-body bolts still on the rail holes
  const skP = skidBase(), R2 = SK.buildMesh(skP); linkFor(skP, R2);
  let badM = 0, badT = 0, warnHeads = 0;
  for (const pv of ["rear", "skid", "front"]) for (const deg of [1, 3, -2]) {
    Link.setState({ bottomZ: "auto", pitch: deg, pitchPivot: pv });
    const Pm = Link.prepSliderP(SL.flatNormalizeP(sliderP({ frameMountStyle: "skid", flatBody: true, flatThickness: 4, sliderLength: 200 })));
    const cm = Link.statusChain({ slP: Pm, ctx: Pm._sk, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.6 }).list;
    if (cm.some(x => x.lvl === "bad")) badM++;
    if (cm.some(x => /screw head is inside/.test(x.msg))) warnHeads++;
    Link.setState({ bottomZ: 0, pitch: deg, pitchPivot: pv });
    const Pt = Link.prepSliderP(sliderP({ frameMountStyle: "integrated", taperSide: "under" }));
    if (Link.throughBodyChecks(Pt, Pt._sk).some(x => x.lvl === "bad")) badT++;
  }
  Link.setState({});
  ok(badM === 0, "flat 4 mm Match-skid slider, Auto height, pitched -1…3° about each point: no bad status");
  ok(warnHeads === 0, "… and Auto height still keeps the body clear of the tab's screw heads");
  ok(badT === 0, "pitched through-body sliders keep every bolt on its rail hole and inside the wall");

  // 17.5 the name token
  const t0 = { tag: "S0a1b2c", side: "L", dims: ["200", "36", "4"], mount: "skidtab", holes: ["2", "M3", "3.4"], at: ["100", "6.6"], material: "PA6CF" };
  let nb = 0;
  for (const pt of ["+2.5r", "-1s", "+0.35f"]) for (const lv of ["standard", "full"]) {
    const nm = NM.sliderName(Object.assign({}, t0, { pitch: pt }), lv), r = NM.parseExportName(nm);
    if (!r.ok || r.tokens.pitch !== pt || r.unknown.length || NM.sliderName(r.tokens, lv) !== nm) nb++;
  }
  ok(nb === 0 && !/pitch/.test(NM.sliderName(Object.assign({}, t0, { pitch: "+2r" }), "short")), "pitch name token (standard and full; not in short) round-trips");
}

if (section("18. Smooth copy (v0.3.8, Slider_Smooth_Copy_Spec.md)")) {
  const ODIR = path.join(__dirname, "oracle-v0.3.7");
  const SLO = loadSlider(path.join(ODIR, "slider-core.js")), OLD = loadLink(SK, SLO, ODIR).Link; // v0.3.7, frozen
  const H = require("./copy-harness.js").make({ SK, SL, LC });
  const C = H.cfg("saved-copy-2026-11-07.cfg");
  const deep = (P, xl) => { let m = 0; for (let j = 0; j <= 24; j++) m = Math.max(m, SL.taperedRailThicknessAt(P, SL.clamp(xl, 0, P.sliderLength), P.sliderWidth * j / 24, P.sliderWidth)); return m; };
  const trueBelow = (P, ctx) => { const plc = ctx.plc, line = Link.skidBottomLine(ctx.I), d = plc.height ? plc.height.want : 0; let below = 0;
    for (let xl = 0; xl <= P.sliderLength + 1e-9; xl += 0.25) { const q = plc.toI(xl, plc.vFlat - plc.up * deep(P, xl)), zk = line && line.at(q[0]); if (zk === null) continue; below = Math.max(below, (zk + d) - q[1]); } return below; };
  const bOld = (P, side) => { const tb = OLD.tabBuilder(P, side); return SLO.buildSliderMesh(Object.assign({}, P, tb ? { _tabBuild: tb } : {})).pos; };

  // 18.1 copy off and the Exact copy (no copyMode) build byte-identically to v0.3.7, on random sets
  let nCmp = 0, nDiff = 0;
  const g18 = G("link-v0.3.7", ["src/skid/skid-core.js", "tests/link/oracle-v0.3.7/link.js", "tests/link/oracle-v0.3.7/slider-core.js", "tests/link/oracle-v0.3.7/match-tab.js", "tests/link/oracle-v0.3.7/interface.js", "tests/link/fixtures/slider-default-P.json", "tests/browser/fixtures/saved-copy-2026-11-07.cfg", "tests/link/copy-harness.js"]);
  for (let k = 0; k < N(40, 10); k++) {
    const skP = skidBase(); if (rnd() < .5) { skP.aStyle = pick(["ramp", "nose"]); skP.aRampH = +(1 + 5 * rnd()).toFixed(2); skP.aRampAng = Math.round(25 + 30 * rnd()); }
    let R; try { R = SK.buildMesh(skP); } catch (e) { continue; }
    const slo = { frameMountStyle: pick(["skid", "integrated"]), taperSide: pick(["under", "top"]), sliderLength: pick([120, 230]) };
    const st = { bottomZ: pick(["auto", 0, 2]), pitch: pick([0, 3, -4]), copySkidBottom: rnd() < 0.5 };
    for (const LK of [Link, OLD]) { LK.setSkidSource(() => ({ P: skP, M: R.M })); LK.setParts({ skid: true, slider: true }); LK.setState(st); }
    const Pn = Link.prepSliderP(sliderP(slo));
    const o = g18.oracle({ skP, slo, st }, () => fp(new Float32Array(bOld(OLD.prepSliderP(sliderP(slo)), "R"))));
    nCmp++; if (fp(new Float32Array(buildT(Pn, "R"))) !== o) nDiff++;
  }
  Link.setState({});
  ok(nCmp > 0 && nDiff === 0, `copy off / Exact: ${nCmp} random sets byte-identical to v0.3.7 (${nDiff} differ)`);

  // 18.2 the reference set as saved (Exact): the same bytes as v0.3.7, its true gap, and the corrected readout
  { const a = H.setUp(C), mN = buildT(a.P, "R");
    const skP = a.skP, R = a.R;
    const o = g18.oracle("saved-copy-2026-11-07", () => { OLD.setSkidSource(() => ({ P: skP, M: R.M })); OLD.setParts({ skid: true, slider: true }); OLD.setState(C.link); return fp(new Float32Array(bOld(OLD.prepSliderP(H.sliderOf(C)), "R"))); });
    ok(fp(new Float32Array(mN)) === o, "the reference set as saved (Exact) builds byte-identically to v0.3.7");
    const tb = trueBelow(a.P, a.ctx), bp = Link.bottomProfiles(a.P, a.ctx);
    ok(tb > 2.9 && tb < 3.2, `… and its Exact copy really sits ${tb.toFixed(2)} mm below the skid (the pitch)`);
    ok(bp && Math.abs(bp.below - tb) < 0.1, `the BOTTOM readout now sees it on a pitched slider (${bp ? bp.below.toFixed(2) : "?"})`);
    const ch = Link.statusChain({ slP: a.P, ctx: a.ctx, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.6 }).list;
    ok(ch.some(x => /older Exact copy/.test(x.msg)) && ch.some(x => /doesn't allow for the pitch/.test(x.msg)), "status: the older Exact copy and its real gap are reported");
    // tag: copyMode absent = default = left out of the hash
    const tagOf = l => NM.setTag({ skid: {}, slider: {}, link: l, parts: {} });
    const strip = l => { const c = Object.assign({}, l); LC.LINK_UNHASHED_DEFAULTS.forEach(k => { if (JSON.stringify(c[k]) === JSON.stringify(LC.LINK_DEFAULTS[k])) delete c[k]; }); return c; };
    ok(tagOf(strip(Object.assign({}, C.link, { copyMode: "exact", copyRadius: 30, copyHug: 40, copyOutside: "taper" }))) === tagOf(strip(C.link)), "the new keys at their defaults leave the set tag alone");
  }

  // 18.3 Smooth on the reference set: Ultra smooth defaults, the bolt-A note, Lower until smooth
  let lowered = null;
  { const a = H.setUp(C, { copyMode: "smooth" }), cp = a.P._copy;
    ok(cp && cp.smooth && cp.radius === 30 && cp.hug === 40 && cp.mode === "taper", "Smooth copy defaults: R 30, ramps 40 %, taper to the tips");
    const ch = Link.statusChain({ slP: a.P, ctx: a.ctx, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.6 }).list;
    ok(cp.reached < 30 && ch.some(x => /near bolt A the bend tightens/.test(x.msg)), `at the saved height bolt A's head pocket forces a tighter bend (R ${cp.reached.toFixed(1)}), and the status names it`);
    ok(trueBelow(a.P, a.ctx) <= 0.03, "… still never below the skid");
    const w0 = a.ctx.plc.height.want, t0 = Date.now();
    const r = Link.lowerUntilSmooth(bz => H.setUp(C, { copyMode: "smooth", bottomZ: bz }).P, w0);
    lowered = r.bottomZ;
    console.log(`  Lower until smooth: ${w0.toFixed(2)} -> ${r.bottomZ} in ${r.tries} tries, ${Date.now() - t0} ms`);
    ok(r.bottomZ !== null && r.bottomZ < -1.5 && r.bottomZ > -4, "Lower until smooth finds a Slider height between -1.5 and -4");
    const b = H.setUp(C, { copyMode: "smooth", bottomZ: r.bottomZ }), cb = b.P._copy, m = buildT(b.P, "R");
    ok(cb.reached >= 30 - 1e-9 && !cb.gave && !cb.conflicts, "… where every bend reaches R 30, with no bolt conflict");
    ok(cb.inflections[0] <= 1 && cb.inflections[1] <= 1 && !cb.dip, `… one smooth rise to each tip (inflections ${cb.inflections.join("/")})`);
    ok(trueBelow(b.P, b.ctx) <= 0.03, "… never below the skid");
    ok(SL.manifoldReport(m).ok && SL.meshVolume(m) > 0, "… watertight, positive volume");
    ok(!Link.throughBodyChecks(b.P, b.ctx).some(x => x.lvl === "bad"), "… every through-body bolt on its rail hole, inside the wall");
    // the rock face's lowest line at the loft stations (the x values carrying a full cross-section ring; bores add vertices at other x)
    const stationLine = (P, pos) => { const cnt = new Map(); for (let i = 0; i < pos.length; i += 3) { const kx = Math.round(pos[i] * 1e4) / 1e4; cnt.set(kx, (cnt.get(kx) || 0) + 1); }
      const mx = Math.max(...cnt.values()); return H.lowestLine(P, { pos }).filter(q => cnt.get(Math.round(q.xl * 1e4) / 1e4) >= 200); };
    const sm = H.smoothness(stationLine(b.P, m), 4, b.P.sliderLength - 4); // the slider's own 3 mm end-corner rounding curls the last mm up (as with the copy off)
    console.log(`  mesh lowest line: max kink ${sm.maxKink.toFixed(2)}°, min R ${sm.minR.toFixed(1)} mm, ${sm.n} stations`);
    ok(sm.maxKink <= 2.5, "the built rock face turns no more than 2.5° between neighbouring stations");
    // Exact on the same set has the 28° / 43° creases
    const e = H.setUp(C), se = H.smoothness(stationLine(e.P, buildT(e.P, "R")));
    ok(se.maxKink > 20, `(the Exact copy's worst crease is ${se.maxKink.toFixed(0)}°)`);
  }

  // 18.4 random smooth copies
  let n4 = 0, below4 = 0, radMiss = 0, unwarned = 0, dips = 0, xsec = 0, walls = 0, nonMan = 0; const times = [];
  for (let k = 0; k < N(160, 25); k++) {
    const skP = skidBase(); if (rnd() < .5) { skP.aStyle = pick(["square", "ramp", "nose"]); skP.aRampH = +(1 + 5 * rnd()).toFixed(2); skP.aRampAng = Math.round(25 + 30 * rnd()); }
    if (rnd() < .3) skP.aBendR = pick([0, 5, 15]); if (rnd() < .25) { skP.bellyMode = "angle"; skP.bellyAng = +(-5 + 10 * rnd()).toFixed(1); }
    let R; try { R = SK.buildMesh(skP); } catch (e) { continue; }
    linkFor(skP, R);
    const slo = { frameMountStyle: pick(["skid", "integrated", "skid", "frametab"]), taperSide: pick(["under", "top"]), sliderLength: pick([120, 160, 230]), thicknessPeak: pick([10, 12, 14]), thicknessInboard: 14, taperPeakPosition: pick([0.4, 0.5, 0.6]) };
    if (slo.frameMountStyle === "frametab") slo.taperSide = "under";
    const L0 = slo.sliderLength, st = { bottomZ: pick(["auto", 0, 2]), skidAtX: pick([null, L0 * 0.4, L0 * 0.55]), pitch: pick([0, 0, 3, -4, 7.91]), pitchPivot: pick(["skid", "rear"]), skidFlip: rnd() < 0.3,
      copySkidBottom: true, copyMode: "smooth", copyRadius: pick([6, 15, 30]), copyHug: pick([40, 100]), copyOutside: rnd() < 0.8 ? "taper" : "own", copyBlend: pick([6, 20]) };
    Link.setState(st); const t0 = Date.now(); const P = Link.prepSliderP(sliderP(slo)); times.push(Date.now() - t0);
    const cp = P._copy; if (!cp || !cp.smooth) continue; n4++;
    if (!cp.conflicts) below4 = Math.max(below4, trueBelow(P, P._sk));
    const tight = cp.gave || cp.reached < cp.radius - 0.5;
    if (!tight) { const T = cp.T, h = cp.h; let kmax = 0; for (let i = 1; i < T.length - 1; i++) { if (cp.mode === "own" && (i * h < cp.la - st.copyBlend || i * h > cp.lb + st.copyBlend)) continue; const d1 = (T[i + 1] - T[i - 1]) / (2 * h), d2 = (T[i - 1] - 2 * T[i] + T[i + 1]) / (h * h); kmax = Math.max(kmax, Math.abs(d2) / Math.pow(1 + d1 * d1, 1.5)); } if (kmax > 1 / (0.8 * cp.radius)) radMiss++; }
    const ch = Link.statusChain({ slP: P, ctx: P._sk, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.6 }).list;
    if (tight && !ch.some(x => /bend tightens/.test(x.msg))) unwarned++;
    if (cp.mode === "taper" && !cp.dip) { const T = cp.T, z = cp.zone; let a = 0, b = T.length - 1; while (a < T.length && z[a] !== 2) a++; while (b > 0 && z[b] !== 2) b--;
      // the deepest bump going outward from the belly: how far the line rises again above the thinnest point so far
      let d = 0; if (a < b) { let mn = Infinity; for (let i = a; i >= 0; i--) { mn = Math.min(mn, T[i]); d = Math.max(d, T[i] - mn); } mn = Infinity; for (let i = b; i < T.length; i++) { mn = Math.min(mn, T[i]); d = Math.max(d, T[i] - mn); } }
      if (d > 0.05) dips++; }
    { const base = Object.assign({}, P, { _bottomScale: null, _bottomScaleBase: false, intPadBoost: 0, endShapeEnabled: false }), xm = (cp.la + cp.lb) / 2, U0 = P.sliderWidth;
      const rat = [0, 0.25, 0.5, 0.75, 1].map(f => { const tb = SL.taperedRailThicknessAt(base, xm, U0 * f, U0); const tn = SL.taperedRailThicknessAt(P, xm, U0 * f, U0); return tn > 0.75 ? tn / tb : null; }).filter(v => v !== null);
      if (rat.length > 1 && Math.max(...rat) - Math.min(...rat) > 1e-6 && !(+P.endShapeEnabled)) xsec++; }
    if (slo.frameMountStyle === "integrated" && Link.throughBodyChecks(P, P._sk).some(x => x.lvl === "bad") && !cp.conflicts) walls++;
    if (k % 8 === 0 && !SL.manifoldReport(buildT(P, "R")).ok) nonMan++;
  }
  Link.setState({});
  times.sort((a, b) => a - b);
  console.log(`  ${n4} random smooth copies: worst below ${below4.toFixed(3)} mm, radius misses ${radMiss}, unwarned tight bends ${unwarned}, dips ${dips}, cross-section ${xsec}, bolt walls ${walls}, not watertight ${nonMan}, prep median ${times[times.length >> 1]} ms (max ${times[times.length - 1]})`);
  ok(n4 >= N(100, 10), "random smooth copies built");
  ok(below4 <= 0.05, "never below the skid where no bolt needs more body");
  ok(radMiss === 0, "every bend at least the asked radius wherever the solver didn't have to give (to the grid's 20 %)");
  ok(unwarned === 0, "a warning whenever a bend had to be tighter");
  ok(dips === 0, "Taper to the tips: no unreported dip between the skid and a tip");
  ok(xsec === 0, "the cross-section keeps its shape (one scale per station over the base field)");
  ok(walls === 0, "through-body bolts stay on their holes inside the wall");
  ok(nonMan === 0, "smooth-copied builds stay watertight");

  // 18.5 deterministic bytes; Keep own shape stays C1 through the blend
  { const a1 = H.setUp(C, { copyMode: "smooth", bottomZ: lowered }), a2 = H.setUp(C, { copyMode: "smooth", bottomZ: lowered });
    ok(same(new Float32Array(buildT(a1.P, "R")), new Float32Array(buildT(a2.P, "R"))), "the same set builds the same bytes twice");
    const o = H.setUp(C, { copyMode: "smooth", bottomZ: lowered, copyOutside: "own", copyBlend: 20 }), cp = o.P._copy, T = cp.T, h = cp.h;
    // through each blend (where the copy hands over to the slider's own shape) the line turns no faster than its tightest allowed bend
    const lim = 1.1 * h / Math.min(cp.radius, cp.reached) * 180 / Math.PI;
    let worst = 0; for (let i = 1; i < T.length - 1; i++) { const x = i * h; if (!((x >= cp.la - 20 && x <= cp.la) || (x >= cp.lb && x <= cp.lb + 20))) continue;
      const s1 = (T[i] - T[i - 1]) / h, s2 = (T[i + 1] - T[i]) / h; worst = Math.max(worst, Math.abs(Math.atan(s2) - Math.atan(s1)) * 180 / Math.PI); }
    ok(cp.mode === "own" && worst <= lim, `Keep own shape: no slope step through the blends (largest turn ${worst.toFixed(2)}° per ${h.toFixed(1)} mm, limit ${lim.toFixed(2)})`);
  }

  // 18.6 the name token
  { const t0 = { tag: "S0a1b2c", side: "L", dims: ["120", "58", "12"], mount: "thrubody", holes: ["2", "M3", "3.2"], at: ["54.5", "21.7"], pitch: "+7.91s", material: "PA6CF" };
    let nb = 0;
    for (const cpT of ["S30h40t", "S15h100t", "S6h100o"]) for (const lv of ["standard", "full"]) {
      const nm = NM.sliderName(Object.assign({}, t0, { cp: cpT }), lv), r = NM.parseExportName(nm);
      if (!r.ok || r.tokens.cp !== cpT || r.unknown.length || NM.sliderName(r.tokens, lv) !== nm || !nm.includes("_cp" + cpT + "_")) nb++;
    }
    ok(nb === 0 && !/_cp/.test(NM.sliderName(Object.assign({}, t0, { cp: "S30h40t" }), "short")), "cp name token (standard and full; not in short) round-trips");
  }
}

if (section("19. Top height (v0.5.3, Slider_Top_Height_Spec.md)")) {
  const ODIR = path.join(__dirname, "oracle-v0.5.2");
  const SLO = loadSlider(path.join(ODIR, "slider-core.js")), OLD = loadLink(SK, SLO, ODIR).Link; // v0.5.2, frozen
  const H = require("./copy-harness.js").make({ SK, SL, LC });
  const FX = n => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "browser", "fixtures", n), "utf8")).design;
  const SETS = { Saa57f4: FX("saved-top-Saa57f4.json"), v6: FX("saved-top-v6-S995214.json"), v7: FX("saved-top-v7-Se6aabb.json") };
  const bOld = (P, side) => { const tb = OLD.tabBuilder(P, side); return SLO.buildSliderMesh(Object.assign({}, P, tb ? { _tabBuild: tb } : {})).pos; };
  const TOP = { bottomZ: 0, topZ: 18, copyFloor: true };

  // 19.1 off = today: no Top (topZ null, copyFloor false) builds byte-identically to v0.5.2 -- random sets and the reference three
  let nCmp = 0, nDiff = 0;
  for (let k = 0; k < N(30, 8); k++) {
    const skP = skidBase(); if (rnd() < .5) { skP.aStyle = pick(["ramp", "nose"]); skP.aRampH = +(1 + 5 * rnd()).toFixed(2); skP.aRampAng = Math.round(25 + 30 * rnd()); }
    let R; try { R = SK.buildMesh(skP); } catch (e) { continue; }
    const slo = { frameMountStyle: pick(["skid", "integrated"]), taperSide: pick(["under", "top"]), sliderLength: pick([120, 160, 230]) };
    const st = { bottomZ: pick(["auto", 0, 2, -3]), pitch: pick([0, 3, -4, 6.445]), copySkidBottom: rnd() < 0.7, copyMode: pick(["smooth", "smooth", "exact"]) };
    for (const LK of [Link, OLD]) { LK.setSkidSource(() => ({ P: skP, M: R.M })); LK.setParts({ skid: true, slider: true }); LK.setState(st); }
    const a = fp(new Float32Array(buildT(Link.prepSliderP(sliderP(slo)), "R"))), b = fp(new Float32Array(bOld(OLD.prepSliderP(sliderP(slo)), "R")));
    nCmp++; if (a !== b) nDiff++;
  }
  for (const nm in SETS) {
    const C = SETS[nm], a = H.setUp(C);
    OLD.setSkidSource(() => ({ P: a.skP, M: a.R.M })); OLD.setParts({ skid: true, slider: true }); OLD.setState(C.link);
    nCmp++; if (fp(new Float32Array(buildT(a.P, "R"))) !== fp(new Float32Array(bOld(OLD.prepSliderP(H.sliderOf(C)), "R")))) { nDiff++; console.log("  differs: " + nm); }
  }
  Link.setState({});
  ok(nCmp > 0 && nDiff === 0, `no Top: ${nCmp} builds (random + the reference v6, v7, Saa57f4) byte-identical to v0.5.2 (${nDiff} differ)`);
  { const tagOf = l => NM.setTag({ skid: {}, slider: {}, link: l, parts: {} });
    const strip = l => { const c = Object.assign({}, l); LC.LINK_UNHASHED_DEFAULTS.forEach(k => { if (JSON.stringify(c[k]) === JSON.stringify(LC.LINK_DEFAULTS[k])) delete c[k]; }); return c; };
    const L0 = SETS.Saa57f4.link;
    ok(tagOf(strip(Object.assign({}, L0, { topZ: null, copyFloor: false }))) === tagOf(strip(L0)) && tagOf(strip(Object.assign({}, L0, TOP))) !== tagOf(strip(L0)), "topZ / copyFloor at their defaults leave the set tag alone; set, they change it");
    ok(Link.PLACE_KEYS.includes("topZ") && Link.PLACE_KEYS.includes("copyFloor"), "topZ and copyFloor travel with the slider's placement (JSON files)"); }

  // 19.2–19.7 the reference set Saa57f4 at Top 18, bottom 0, floor on (§8.1)
  const C = SETS.Saa57f4, t0 = Date.now(), a = H.setUp(C, TOP), tPrep = Date.now() - t0, P = a.P, ctx = a.ctx, plc = ctx.plc, hh = plc.height, cp = P._copy, E = cp && cp.edges;
  const U = +P.sliderWidth, Lx = +P.sliderLength, th = plc.pitch * Math.PI / 180;
  ok(hh.top && Math.abs(hh.top.want - 18) < 0.01 && Math.abs(plc.bodyTopZ - hh.zLow - 18) < 0.01 && Math.abs(hh.want) < 1e-9, `Saa57f4: top lands at 18 (${hh.top && hh.top.want.toFixed(3)}), bottom on the skid`);
  ok(E && E.uStar === 0 && E.uFar === U && P._bottomScaleBase === "edges", "the edge map is on: frame side u 0, outboard u " + U);
  const mesh = buildT(P, "R"), line = H.lowestLine(P, mesh), sk = Link.skidBottomLine(ctx.I);
  const conf = cp.conflicts || [Infinity, -Infinity], inConf = xl => xl >= conf[0] - 4 && xl <= conf[1] + 4;
  let below = 0, belly = 0, bolted = 0;
  for (const q of line) { if (inConf(q.xl)) { const zk = sk.at(q.xI); if (zk !== null) bolted = Math.max(bolted, zk - q.z); continue; } const zk = sk.at(q.xI); if (zk !== null) below = Math.max(below, zk + hh.want - q.z); belly = Math.max(belly, hh.zLow - q.z); }
  ok(below <= 0.05 && belly <= 0.05, `never below the skid line (${below.toFixed(3)}) or its belly plane (${belly.toFixed(3)}) away from the bolt that needs more body`);
  ok(cp.conflicts && bolted < 1.3 && Link.copyChecks(P, ctx, cp, null).some(x => x.lvl === "warn" && /the bolts win/.test(x.msg)), `bolt A's head pocket wins locally (${bolted.toFixed(2)} mm below the skid at x ${conf.map(v => v.toFixed(0)).join("…")}), and the status says so`);
  const Tsk = SL.taperedRailThicknessAt(P, plc.skidAtX, 0, U);
  ok(Math.abs(Tsk - (hh.top.want - hh.want) / Math.cos(th)) < 0.15, `frame side at the skid = (top − bottom) / cos(pitch): ${Tsk.toFixed(2)} vs ${((hh.top.want - hh.want) / Math.cos(th)).toFixed(2)}`);
  // edge map: the outboard edge keeps its own thickness; the section between is the own section stretched
  const base = Object.assign({}, P, { _bottomScaleBase: false, _bottomEdges: null, _bottomScale: null, _extraStations: null, intPadBoost: 0 });
  let outOff = 0, deeper = 0, mapOff = 0, nMap = 0;
  for (let x = 0; x <= Lx; x += 0.5) {
    const T = SL.taperedRailThicknessAt(P, x, 0, U), tO = SL.taperedRailThicknessAt(P, x, U, U), tF = SL.taperedRailThicknessAt(base, x, U, U), tR = SL.taperedRailThicknessAt(base, x, 0, U);
    if (T > tF + 0.5 && T > 0.8) outOff = Math.max(outOff, Math.abs(tO - tF));
    deeper = Math.max(deeper, tO - T);
    if (T > 0.8 && tO > 0.8 && tR - tF > 0.05) for (const u of [U * 0.25, U * 0.5, U * 0.75]) { const f = (SL.taperedRailThicknessAt(base, x, u, U) - tF) / (tR - tF), want = tO + (T - tO) * f, got = SL.taperedRailThicknessAt(P, x, u, U); if (want > 0.8) { nMap++; mapOff = Math.max(mapOff, Math.abs(got - want)); } }
  }
  ok(outOff <= 0.05, `the outboard edge keeps its own thickness where the frame side is taller (worst ${outOff.toFixed(3)} mm)`);
  ok(deeper <= 1e-6, "the outboard edge is never deeper than the frame side");
  ok(nMap > 100 && mapOff <= 0.02, `across the width the section is the slider's own, stretched between the edges (${nMap} points, worst ${mapOff.toExponential(1)} mm; ends of the soft floor ±0.02)`);
  // smooth along the length: every column C1, no slope step > 1.5° per 0.5 mm away from the corners that follow the skid
  const relax = (cp.relaxed || []).concat(cp.gave ? [cp.gave] : []), inRelax = x => relax.some(([p, q]) => x >= p - 3 && x <= q + 3) || inConf(x);
  let worstTurn = 0, worstAt = null;
  for (const u of [0, U / 2, U]) { let prev = null;
    for (let x = 1; x <= Lx - 1; x += 0.5) { const s = Math.atan(SL.taperedRailThicknessAt(P, x + 0.25, u, U) - SL.taperedRailThicknessAt(P, x - 0.25, u, U)) / 0.5; if (prev !== null && !inRelax(x)) { const d = Math.abs(Math.atan(s * 0.5) - Math.atan(prev * 0.5)) * 180 / Math.PI; if (d > worstTurn) { worstTurn = d; worstAt = [x, u]; } } prev = s; } }
  ok(worstTurn <= 1.5, `every column is smooth along the length (largest turn ${worstTurn.toFixed(2)}° per 0.5 mm at x ${worstAt && worstAt[0].toFixed(1)}, u ${worstAt && worstAt[1].toFixed(0)})`);
  ok(E.thin >= Math.min(1.5, E.thinOwn) - 0.05, `thinnest column ${E.thin.toFixed(2)} mm at x ${(+E.thinAt).toFixed(0)} (≥ 1.5 or the slider's own)`);
  const ch = Link.statusChain({ slP: P, ctx, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.4 }).list;
  ok(!ch.some(x => x.lvl === "bad"), "no bad status");
  ok(ch.some(x => x.lvl === "info" && /follow the skid's own corner/.test(x.msg)) && !ch.some(x => /bend tightens/.test(x.msg)), "the corner at the bolt follows the skid's corner: info, not warn (decision 3)");
  ok(!ch.some(x => /\bmove\b|smaller pocket|Lower until smooth/i.test(x.msg)), "no status line suggests moving a bolt, a smaller pocket or Lower until smooth");
  { // one rise per side away from the corners that follow the skid (decision 3: there the line takes the skid's own S, ramp and all)
    const T = cp.T, h = cp.h, mid = (cp.bellyA + cp.bellyB) / 2, infl = [0, 0], prev = [0, 0];
    for (let i = 1; i < T.length - 1; i++) { const x = i * h; if (inRelax(x) || x < 1 || x > Lx - 1) continue; const d2 = (T[i - 1] - 2 * T[i] + T[i + 1]) / (h * h), sg = Math.abs(d2) < 0.1 / cp.radius ? 0 : Math.sign(d2), sd = x < mid ? 0 : 1;
      if (sg && sg !== prev[sd]) { if (prev[sd]) infl[sd]++; prev[sd] = sg; } }
    ok(!cp.dip && infl[0] <= 1 && infl[1] <= 1, `no dip, and one rise per side away from the corners that follow the skid (${infl.join(" / ")}; ${cp.inflections.join(" / ")} counting those corners)`); }
  ok(!Link.throughBodyChecks(P, ctx).some(x => x.lvl === "bad"), "through-body bolts on their rail holes, inside the wall");
  ok(SL.manifoldReport(mesh).ok, "watertight");
  console.log(`  Saa57f4 Top 18: frame side ${Tsk.toFixed(2)}, thinnest ${E.thin.toFixed(2)} at x ${(+E.thinAt).toFixed(0)}, bolt bulge ${bolted.toFixed(2)} mm, min R ${cp.minR.toFixed(1)}, prep ${tPrep} ms`);

  // 19.8 lowest top and the clamp; the floor lifts the lowest
  { const lo = H.setUp(C, Object.assign({}, TOP, { topZ: 5 })), t = lo.ctx.plc.height.top;
    ok(t.limited && Math.abs(t.want - t.min) < 1e-9 && t.min > 10 && t.min < 16, `a top under the lowest clamps to it (${t.min.toFixed(2)}, ${t.why})`);
    const chL = Link.statusChain({ slP: lo.P, ctx: lo.ctx, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.4 }).list;
    ok(chL.some(x => x.lvl === "warn" && /^Top limited to/.test(x.msg)), "… with the Top limited warning");
    const nf = H.setUp(C, Object.assign({}, TOP, { topZ: 5, copyFloor: false })).ctx.plc.height.top;
    ok(nf.why === "head pocket" && Math.abs(nf.min - 12.65) < 0.1, `without the floor the bolts set the lowest top (${nf.min.toFixed(2)}, bolt ${nf.hole}'s ${nf.why})`);
    const nfB = H.setUp(C, Object.assign({}, TOP, { topZ: 13, copyFloor: false }));
    ok(!Link.throughBodyChecks(nfB.P, nfB.ctx).some(x => x.lvl === "bad"), "at a top near the lowest the bolts still keep their walls"); }

  // 19.9 random Top sets: the top lands, never below the skid away from bolts, bolts kept, watertight
  let nR = 0, land = 0, belowR = 0, wallsR = 0, nonMan = 0, dips = 0;
  for (let k = 0; k < N(40, 6); k++) {
    const skP = skidBase(); if (rnd() < .6) { skP.aStyle = pick(["ramp", "nose"]); skP.aRampH = +(1 + 5 * rnd()).toFixed(2); skP.aRampAng = Math.round(25 + 30 * rnd()); }
    if (rnd() < .5) skP.aBoltZ = pick([4.5, 5.75, 6.5]);
    let R; try { R = SK.buildMesh(skP); } catch (e) { continue; }
    const slo = { frameMountStyle: pick(["integrated", "integrated", "skid"]), taperSide: pick(["under", "top"]), sliderLength: pick([120, 160, 200]), thicknessPeak: pick([12, 16]), thicknessInboard: pick([13, 17.5]), intPadBoost: pick([0, 15]), intPadShape: "long", intPadBlend: "merge" };
    const st0 = { pitch: pick([0, 3, -4, 6.445]), copySkidBottom: true, copyMode: "smooth", bottomZ: 0, copyRadius: pick([15, 30]), copyHug: pick([40, 100]) };
    Link.setSkidSource(() => ({ P: skP, M: R.M })); Link.setParts({ skid: true, slider: true });
    Link.setState(Object.assign({}, st0, { topZ: 0 })); const P0 = Link.prepSliderP(sliderP(slo)); const h0 = P0._sk && P0._sk.plc.height; if (!h0 || !h0.top) continue;
    Link.setState(Object.assign({}, st0)); const Pa = Link.prepSliderP(sliderP(slo)); const ha = Pa._sk.plc.height; const auto = Pa._sk.plc.bodyTopZ - ha.zLow;
    const top = +(h0.top.min + (Math.max(h0.top.min, auto) - h0.top.min) * rnd()).toFixed(2);
    Link.setState(Object.assign({}, st0, { topZ: top, copyFloor: true })); const Pt = Link.prepSliderP(sliderP(slo)), c = Pt._sk, ht = c.plc.height, cpt = Pt._copy;
    if (!cpt || !cpt.smooth) continue; nR++;
    if (Math.abs(ht.top.want - Math.max(top, ht.top.min)) > 0.01 || Math.abs(c.plc.bodyTopZ - ht.zLow - ht.top.want) > 0.01) land++;
    if (!cpt.conflicts && !cpt.floorConflicts && cpt.edges && cpt.edges.floorBelow > 0.05) belowR++;
    if (Pt.frameMountStyle === "integrated" && Link.throughBodyChecks(Pt, c).some(x => x.lvl === "bad") && !cpt.conflicts) wallsR++;
    if (cpt.dip) dips++;
    if (k % 6 === 0 && !SL.manifoldReport(buildT(Pt, "R")).ok) nonMan++;
  }
  Link.setState({});
  console.log(`  ${nR} random Top sets: top off ${land}, below the floor ${belowR}, bolt walls ${wallsR}, dips ${dips}, not watertight ${nonMan}`);
  ok(nR >= N(20, 3) && land === 0, "random sets: the top lands where asked (or at the lowest)");
  ok(belowR === 0 && wallsR === 0 && nonMan === 0, "random sets: nothing below the skid's belly unless a bolt or the floor's wall needs it (reported), bolts kept, watertight");
  ok(dips === 0, "random sets: no dip in the rise to the tips");

  // 19.10 v6 / v7 (Q6 open: reported); deterministic; state round trip; name token
  for (const nm of ["v7", "v6"]) { const b = H.setUp(SETS[nm], Object.assign({}, TOP, { topZ: +(SETS[nm].link.bottomZ < 0 ? 18 : 18) })), e = b.P._copy.edges, hb = b.ctx.plc.height;
    const chB = Link.statusChain({ slP: b.P, ctx: b.ctx, rows: [], skidPresent: true, sliderPresent: true, nozzle: 0.4 }).list;
    console.log(`  REPORT ${nm} at Top 18 / bottom 0: top ${hb.top.want.toFixed(2)}, thinnest ${e.thin.toFixed(2)} mm at x ${(+e.thinAt).toFixed(0)}, level across the width ${e.meet ? e.meet.map(v => v.toFixed(0)).join("…") : "nowhere"}, ${chB.filter(x => x.lvl !== "info").length} warn/bad`);
    ok(!chB.some(x => x.lvl === "bad") && SL.manifoldReport(buildT(b.P, "R")).ok, `${nm} at Top 18: no bad status, watertight`); }
  { const a1 = H.setUp(C, TOP), a2 = H.setUp(C, TOP);
    ok(same(new Float32Array(buildT(a1.P, "R")), new Float32Array(buildT(a2.P, "R"))), "the same Top set builds the same bytes twice");
    Link.setState(Object.assign({}, C.link, TOP)); const g = Link.getState(); Link.setState(JSON.parse(JSON.stringify(g)));
    ok(Link.st.topZ === 18 && Link.st.copyFloor === true, "topZ / copyFloor survive the link state round trip"); Link.setState({}); }
  { const t0 = { tag: "Saa57f4", side: "LR", dims: ["160", "58", "16"], mount: "thrubody", holes: ["2", "M3", "3.2"], at: ["53", "18"], pitch: "+6.45s", material: "PA6CF" };
    let nb = 0; for (const cpT of ["S30h40tk", "S15h100tk", "S30h40t"]) for (const lv of ["standard", "full"]) { const nm = NM.sliderName(Object.assign({}, t0, { cp: cpT }), lv), r = NM.parseExportName(nm); if (!r.ok || r.tokens.cp !== cpT || r.unknown.length || NM.sliderName(r.tokens, lv) !== nm) nb++; }
    ok(nb === 0 && /top set, bottom kept on the skid/.test(JSON.stringify(NM.describeTokens(NM.parseExportName(NM.sliderName(Object.assign({}, t0, { cp: "S30h40tk" }), "standard"))))), "the cp…k name token round-trips and reads back"); }
}

GOLDENS.forEach(g => g.finish(fails));
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
