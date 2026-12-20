// Headless test harness (Starter B2), v0.4. Usage: node tests/run_tests.js [path/to/index.html] [--quick]
// Loads the geometry core straight out of index.html (between CORE-BEGIN/CORE-END) in a Node vm.
const fs = require("fs"), vm = require("vm"), path = require("path");
const args = process.argv.slice(2), quick = args.includes("--quick");
const file = args.find(a => !a.startsWith("--")) || path.join(__dirname, "..", "index.html");
const loadCore = f => {
  const html = fs.readFileSync(f, "utf8"), ctx = {}; vm.createContext(ctx);
  vm.runInContext(html.slice(html.indexOf("/*CORE-BEGIN*/"), html.indexOf("/*CORE-END*/")) +
    "\n;this.C=(typeof parseRailHoles!=='undefined')?{DEFAULTS,BODY_PRESETS,PATTERNS,buildMesh,buildModel,meshStats,manifoldCheck,measure,floorHoles,relevanceOf,APP_VERSION}:{DEFAULTS,BODY_PRESETS,buildMesh,APP_VERSION};" +
    "\nif(typeof pocketFlareInfo!=='undefined')Object.assign(this.C,{pocketFlareInfo,patCentreX,slotAxis,endParams});" +
    "\nif(typeof customFromPreset!=='undefined')Object.assign(this.C,{customFromPreset,editCustomHole,parseCustom,axisFrom});" +
    "\nif(typeof patStartX!=='undefined')Object.assign(this.C,{patStartX});" +
    "\nif(typeof transScrewSuggest!=='undefined')Object.assign(this.C,{pocketFit,transScrewSuggest,headSeatAt,pocketAtBolt});", ctx); // v0.33.0, v0.35.0
  return ctx.C;
};
const C = loadCore(file);
/* The shipped app carries one neutral body preset and one hole pattern. The older-version regression sweeps
   below still cover the slot engine and the older patterns, so the data older builds shipped is injected here,
   from the frozen v0.4.2 skid app in oracles/. Test-only: none of it reaches the app. */
const OR = loadCore(path.join(__dirname, "..", "..", "oracles", "skid_plate_designer_v0.4.2_frozen-2026-10-04.html"));
/* v0.33.0 (Skid_Pocket_Width_and_Screw_Hint_Spec.md C3/C8): the fresh page's pockets are 7.8 and its counterbore boxes 6.2 × 3.4.
   Every check below was worked out on the earlier defaults, so they run on those (D0); the new values are checked once here. */
const OLD_DEF = { aPockW: 7.4, bPockW: 7.4, cbDia: 5.8, cbDepth: 3 };
const D0 = Object.assign({}, C.DEFAULTS, OLD_DEF);
// the frozen app's third pattern (four slots in staggered pairs); its key is read from the oracle, not spelled here
const SLOT = Object.keys(OR.PATTERNS).filter(k => k !== "std4" && k !== "yk3")[0];
C.PATTERNS.yk3 = OR.PATTERNS.yk3; C.PATTERNS[SLOT] = OR.PATTERNS[SLOT];
let fails = 0; const ok = (cond, msg) => { if (!cond) { fails++; console.log("  FAIL " + msg); } };
let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = a => a[Math.floor(rnd() * a.length)], U = (a, b) => a + (b - a) * rnd();
const base = k => Object.assign({}, D0, (C.BODY_PRESETS[k] || OR.BODY_PRESETS[k]).set);
const same = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
const N = (full, q) => quick ? q : full;
/* Golden fingerprints (test-speedup spec T2): the frozen builds (tests/skid/index_v0.*.html) never change, so their meshes are
   stored once as fingerprints in tests/skid/golden/<version>.json, keyed by the config. A normal run builds only the current
   core and compares fingerprints; a config with no stored fingerprint falls back to the frozen build. --verify-oracles builds
   both sides again (release tier); --regen-golden rewrites the files, and only when every comparison agreed. */
const crypto = require("crypto");
const VERIFY = args.includes("--verify-oracles"), REGEN = args.includes("--regen-golden"), GOLD_DIR = path.join(__dirname, "golden");
const fpOf = pos => { const a = new Float64Array(pos.length); for (let i = 0; i < pos.length; i++) a[i] = pos[i] === 0 ? 0 : pos[i]; // -0 == 0, as same() treats them
  return crypto.createHash("sha1").update(Buffer.from(a.buffer)).digest("hex").slice(0, 20) + ":" + pos.length; };
const GOLD = {}, GOLD_NEW = {}; let goldHits = 0, goldBuilt = 0;
const gold = label => { if (!(label in GOLD)) { const f = path.join(GOLD_DIR, label + ".json"); GOLD[label] = !VERIFY && !REGEN && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {}; } return GOLD[label]; };
const oracleFp = (label, O, P) => {
  const key = crypto.createHash("sha1").update(JSON.stringify(P)).digest("hex").slice(0, 16), g = gold(label);
  let fp = g[key]; if (fp) goldHits++; else { fp = fpOf(O.buildMesh(P).pos); goldBuilt++; }
  (GOLD_NEW[label] = GOLD_NEW[label] || {})[key] = fp; return fp;
};
const sameAsOracle = (label, O, P, cur) => oracleFp(label, O, P) === fpOf(cur);
console.log("Skid Plate Designer v" + C.APP_VERSION + " — " + path.basename(file) + (quick ? " (quick)" : ""));

// 1. presets vs reference STL volumes (measured from the reference domes; tolerance 0.5 %)
const REF = { element31: 32173.6, element31nh: 32575.1, elementYk: 32371.0, sideways8: 27477.4 };
ok(Object.keys(C.BODY_PRESETS).join() === "default" && Object.keys(C.PATTERNS).filter(k => k !== "yk3" && k !== SLOT).join() === "std4,lcg4s", "the app ships one body preset and two hole patterns (v0.21.0: + lcg4s)");
ok(JSON.stringify(Object.assign({}, C.BODY_PRESETS.default.set, ...Object.keys(OLD_DEF).filter(k => k in C.BODY_PRESETS.default.set).map(k => ({ [k]: OLD_DEF[k] })))) === JSON.stringify(OR.BODY_PRESETS.element31.set), "the default body is the old baseline body, value for value (but the v0.33.0 pocket width)");
ok(C.DEFAULTS.aPockW === 7.5 && C.DEFAULTS.bPockW === 7.5 && C.DEFAULTS.cbDia === 6.2 && C.DEFAULTS.cbDepth === 3.4 && Object.keys(C.DEFAULTS).every(k => k in OLD_DEF || C.DEFAULTS[k] === D0[k]), "v0.33.0 defaults: pockets 7.8, counterbore boxes 6.2 × 3.4, nothing else changed");
{ const f = C.pocketFit(7.5), g = C.pocketFit(7.0), h = C.pocketFit(5.8), k = C.pocketFit(7.49);
  ok(f.balls.every(b => b.ok) && Math.abs(f.balls[0].play - 0.5) < 1e-9 && Math.abs(f.balls[1].play) < 1e-9 && g.balls[0].ok && !g.balls[1].ok && h.neither && !k.balls[1].ok, "pocketFit (v0.35.0, no clearance): 7.5 takes both widths, 7.0 the 7.0 only, 5.8 neither");
  // v0.35.0: the width at the bolt (boltX 7): straight, chamfer under / over the bolt inset, angled walls from the floor / from the bolt, no bolt
  const at = o => C.pocketAtBolt(Object.assign({}, D0, { aPockW: 7.5 }, o), "a");
  const s0 = at({}), c1 = at({ aLeadOut: 5 }), c2 = at({ aLeadOut: 8, aLeadIn: 7.5 }), fl = at({ aPockAngOut: 20 }), fb = at({ aPockAngOut: 20, aPockFlareFrom: "bolt" }), nb = at({ aBoltOn: false });
  ok(Math.abs(s0.w - 7.5) < 1e-9 && !s0.why && Math.abs(c1.w - 7.5) < 1e-9 && Math.abs(c2.w - 9.0) < 1e-9 && c2.why === "chamfer", "pocketAtBolt: straight 7.5; a 5 mm chamfer stops short of the bolt; 8 + 7.5 mm chamfers add 1.5");
  ok(Math.abs(fl.w - (7.5 + 2 * (D0.aPockD - 7) * Math.tan(20 * Math.PI / 180))) < 1e-9 && fl.why === "walls" && Math.abs(fb.w - 7.5) < 1e-9 && nb.w === null, "pocketAtBolt: 20° walls (both, the default) from the floor widen it, from the bolt it does not; no bolt, no reading");
  const Pb = Object.assign({}, D0, { aPockW: 7.5, aPockAngOut: 20, aPockFlareFrom: "bolt", aPockFlareR: 3 }), mb = C.pocketAtBolt(Pb, "a", C.buildModel(Pb));
  const Pd = Object.assign({}, D0, { aPockW: 7.5, aPockAngOut: 20 }), md = C.pocketAtBolt(Pd, "a", C.buildModel(Pd));
  ok(mb.why === "bend" && Math.abs(mb.w - 7.604) < 0.005 && Math.abs(md.w - (7.5 + 2 * (D0.aPockD - 7) * Math.tan(20 * Math.PI / 180))) < 1e-6, "pocketAtBolt with the model: the flare bend radius at the bolt counts (7.60); both walls from the floor match the formula");
  const s = C.transScrewSuggest([8.91, 8.91], 6, "flat"), u = C.transScrewSuggest([6, 13], 6, "cap");
  ok(s.stock === 14 && Math.abs(s.thread - 5.09) < 1e-9 && s.next === 16 && u.stock === 12 && u.thread < 0 && u.thick === 18, "transScrewSuggest: rounded down from the thinnest grip, next size up, one length per grip when they differ a lot"); }

for (const k of Object.keys(OR.BODY_PRESETS)) {
  const P = base(k), R = C.buildMesh(P), st = C.meshStats(R), mf = C.manifoldCheck(R), dv = (st.vol - REF[k]) / REF[k] * 100;
  console.log(`  ${k.padEnd(12)} tris ${st.tris}  vol ${st.vol.toFixed(1)} (${dv >= 0 ? "+" : ""}${dv.toFixed(2)} % vs ref)  open edges ${mf.badEdges}`);
  ok(mf.badEdges === 0 && st.parts === 1 && Math.abs(dv) < 0.5, k + " preset");
  ok(C.measure(P, R.M, st).issues.filter(i => i.lvl === "bad").length === 0, k + " preset raises a red issue");
}
// 2. v0.1 regression: every new control at its default => byte-identical to v0.1 (needs tests/index_v0.1.0.html)
const oldFile = path.join(__dirname, "index_v0.1.0.html");
if (fs.existsSync(oldFile)) {
  const O = loadCore(oldFile); let n = 0, bad = 0;
  const cmp = P => { n++; if (!sameAsOracle("v0.1.0", O, P, C.buildMesh(Object.assign({}, D0, P)).pos)) bad++; };
  Object.keys(O.BODY_PRESETS).forEach(k => cmp(Object.assign({}, O.DEFAULTS, O.BODY_PRESETS[k].set)));
  for (let i = 0; i < N(120, 30); i++) {
    const P = Object.assign({}, O.DEFAULTS, O.BODY_PRESETS[pick(Object.keys(O.BODY_PRESETS))].set); P.stepZ = pick([0.2, 0.3, 0.5]);
    if (rnd() < .5) { P.aStyle = pick(["square", "ramp", "nose"]); P.aRampH = U(1, P.thkZ); P.aRampAng = Math.round(U(25, 60)); }
    if (rnd() < .4) { P.bSame = false; P.bStyle = pick(["square", "ramp", "nose"]); P.bTongue = rnd() < .5; P.bPockOn = rnd() < .6; }
    if (rnd() < .6) { P.patId = pick(["std4", "yk3", "none"]); P.patRot = pick([0, 90, U(-180, 180)]); P.patX = U(-6, 6); P.patY = U(-15, 15); P.patSlot = pick([0, 1]); P.patCsk = pick(["off", "measured", "fhcs"]); }
    if (rnd() < .3) { P.towOn = true; P.towFillet = pick([0, 3]); P.floorPat = rnd() < .5; }
    cmp(P);
  }
  console.log(`  v0.1 regression: ${n} configs, ${bad} differ`); ok(bad === 0, "v0.1 regression");
}
// 2b. v0.2 regression: every v0.3 control at its default => byte-identical to v0.2 (needs tests/index_v0.2.0.html)
const v2File = path.join(__dirname, "index_v0.2.0.html");
const v2cfg = (O, P) => { // random v0.2 config (only v0.2 keys)
  P.stepZ = pick([0.2, 0.3, 0.5]); P.railRef = pick(["front", "plate"]);
  if (rnd() < .5) { P.aStyle = pick(["square", "ramp", "nose"]); P.aRampH = U(1, P.thkZ); P.aRampAng = Math.round(U(25, 60)); }
  if (rnd() < .4) { P.aBendR = pick([0, 5, 20]); P.aTopKickH = pick([0, 2]); P.aSideIn = pick([0, 3]); }
  if (rnd() < .4) { P.bSame = false; P.bStyle = pick(["square", "ramp", "nose"]); P.bTongue = rnd() < .5; P.bPockOn = rnd() < .6; P.bLeadOut = pick([0, 2]); }
  if (rnd() < .3) { P.aLeadOut = pick([0, 2, 3.3]); P.aLeadIn = pick([0, 1.5]); }
  if (rnd() < .4) { P.rhOn = true; P.rhTable = pick(["-12,4.5,2.8", "0,5,3.3,thru", "0,5,3.3,thru,nut+Y"]); }
  if (rnd() < .3) { P.seatMode = pick(["ends", "angle"]); P.seatDA = U(-1, 3); P.seatAng = U(-8, 8); P.seatHoleAxis = pick(["square", "vertical"]); }
  if (rnd() < .2) { P.bellyMode = pick(["ends", "angle"]); P.bellyDA = U(0, 2); P.bellyAng = U(-6, 6); }
  if (rnd() < .6) { P.patId = pick(["std4", "yk3", "none", "custom"]); P.patCustom = "5,5,3\n-5,-5,3,6,2"; P.patRot = pick([0, 90, U(-180, 180)]); P.patX = U(-6, 6); P.patY = U(-15, 15); P.patSlot = pick([0, 1, 2.5]); P.patMirL = rnd() < .3; P.patMirF = rnd() < .3; P.patCsk = pick(["off", "measured", "fhcs", "cbore"]); }
  if (rnd() < .2) { P.towOn = true; P.towFillet = pick([0, 3]); P.floorPat = rnd() < .5; }
  return P;
};
if (fs.existsSync(v2File)) {
  const O = loadCore(v2File); let n2 = 0, bad2 = 0;
  const cmp = P => { n2++; if (!sameAsOracle("v0.2.0", O, P, C.buildMesh(Object.assign({}, D0, P)).pos)) bad2++; };
  Object.keys(O.BODY_PRESETS).forEach(k => cmp(Object.assign({}, O.DEFAULTS, O.BODY_PRESETS[k].set)));
  for (let i = 0; i < N(150, 30); i++) cmp(v2cfg(O, Object.assign({}, O.DEFAULTS, O.BODY_PRESETS[pick(Object.keys(O.BODY_PRESETS))].set)));
  console.log(`  v0.2 regression: ${n2} configs, ${bad2} differ`); ok(bad2 === 0, "v0.2 regression");
}
// 2c. v0.3.1 regression: every v0.4 control at its default, and old-format custom tables => byte-identical (needs tests/index_v0.3.1.html)
const v3File = path.join(__dirname, "index_v0.3.1.html");
if (fs.existsSync(v3File)) {
  const O = loadCore(v3File); let n3 = 0, bad3 = 0;
  const cmp = P => { n3++; if (!sameAsOracle("v0.3.1", O, P, C.buildMesh(Object.assign({}, D0, P)).pos)) bad3++; };
  Object.keys(O.BODY_PRESETS).forEach(k => cmp(Object.assign({}, O.DEFAULTS, O.BODY_PRESETS[k].set)));
  for (let i = 0; i < N(150, 30); i++) {
    const P = v2cfg(O, Object.assign({}, O.DEFAULTS, O.BODY_PRESETS[pick(Object.keys(O.BODY_PRESETS))].set));
    if (rnd() < .4) { P.aPockAngOut = pick([0, 20, 30]); P.aPockFlareFrom = pick(["floor", "bolt"]); P.aPockFlareR = pick([0, 2]); }
    // (the slot pattern is left out: its preset spacing changed on purpose in v0.4.1)
    if (rnd() < .4) { P.patId = "custom"; P.patSlot = pick([0, 2]); P.patSlotAx = pick(["auto", "fa", "across"]); P.patRot = pick([0, U(-90, 90)]);
      P.patCustom = pick(["0,0,3", "5,5,3\n-5,-5,3,6,2", "-6,14.4,3.3\n4.6,14.4,3.3\n-4.6,-14.4,3.3,6.2,2\n6,-14.4,3.3", "# note\n1,2,3,7,2.5  # tail\n-9,4,2.6"]); }
    cmp(P);
  }
  console.log(`  v0.3.1 regression: ${n3} configs, ${bad3} differ`); ok(bad3 === 0, "v0.3.1 regression");
}
// 2d. v0.4.1 regression: everything except the the slot pattern preset (its data changed on purpose in v0.4.2) => byte-identical
const v41File = path.join(__dirname, "index_v0.4.1.html");
if (fs.existsSync(v41File)) {
  const O = loadCore(v41File); let n4 = 0, bad4 = 0;
  const cmp = P => { n4++; if (!sameAsOracle("v0.4.1", O, P, C.buildMesh(Object.assign({}, D0, P)).pos)) bad4++; };
  Object.keys(O.BODY_PRESETS).forEach(k => cmp(Object.assign({}, O.DEFAULTS, O.BODY_PRESETS[k].set)));
  for (let i = 0; i < N(150, 30); i++) {
    const P = v2cfg(O, Object.assign({}, O.DEFAULTS, O.BODY_PRESETS[pick(Object.keys(O.BODY_PRESETS))].set));
    if (rnd() < .4) { P.aPockAngOut = pick([0, 20, 30]); P.aPockFlareFrom = pick(["floor", "bolt", "custom"]); P.aPockFlareR = pick([0, 2]); }
    if (rnd() < .4) { P.patId = "custom"; P.patSlot = pick([0, 2, 6.75]); P.patSlotAx = pick(["auto", "fa", "across", "angle"]); P.patSlotAng = U(-90, 90); P.patRot = pick([0, U(-90, 90)]);
      P.patCustom = pick(["-7.165,14.75,3.3\n0.335,14.75,3.3\n-5.835,-14.75,3.3\n1.665,-14.75,3.3", "0,0,3,4,Y\n10,0,3,2,X", "# n\n1,2,3,7,2.5,3,30°  # t\n-9,4,2.6"]); }
    cmp(P);
  }
  console.log(`  v0.4.1 regression: ${n4} configs, ${bad4} differ`); ok(bad4 === 0, "v0.4.1 regression");
}
// 3. random sweep over every feature: watertight, positive volume, finite
let n = 0, flagged = 0;
for (let i = 0; i < N(150, 40); i++) {
  const P = base(pick(Object.keys(OR.BODY_PRESETS))); P.stepZ = pick([0.2, 0.3, 0.5]); P.railRef = pick(["front", "plate"]);
  if (rnd() < .5) { P.aStyle = pick(["square", "ramp", "nose"]); P.aRampH = U(1, P.thkZ); P.aRampAng = Math.round(U(25, 60)); }
  if (rnd() < .5) { P.aBendR = pick([0, 5, 20, 60]); P.aTipR = pick([0, 1, 3]); }
  if (rnd() < .4) { P.aTopKickH = U(0, 5); P.aTopKickAng = Math.round(U(10, 50)); P.aTopKickR = pick([0, 4, 15]); }
  if (rnd() < .4) { P.aSideIn = U(-3, 6); P.aSideRun = U(5, 20); P.aSideR = pick([0, 10, 50]); P.aSideAsym = pick(["both", "+Y", "-Y"]); }
  if (rnd() < .4) { P.bSame = false; P.bStyle = pick(["square", "ramp", "nose"]); P.bBendR = pick([0, 10]); P.bTopKickH = U(0, 3); P.bSideIn = U(-2, 4); P.bTongue = rnd() < .5; P.bPockOn = rnd() < .6; }
  if (rnd() < .5) { P.rhOn = true; P.rhTable = pick(["-12,4.5,2.8", "0,5,3.3,thru", "12,4,2.8,6,+Y\n-14,5,2.8,thru", "-10,6,2.8,5,-Y,3,10\n5,3,2.8,12", "0,5,3.3,thru,nut+Y\n-14,4,3.3,t,nut-Y"]); P.rhDepth = U(3, 15); }
  if (rnd() < .4) { P.seatMode = pick(["ends", "angle"]); P.seatDA = U(-1, 3); P.seatDB = U(-1, 3); P.seatAng = U(-15, 15); P.seatPivot = pick(["pattern", "centre", "A", "B", "custom"]); P.seatPivotX = U(-10, 10); P.seatHoleAxis = pick(["square", "vertical"]); }
  if (rnd() < .3) { P.bellyMode = pick(["ends", "angle"]); P.bellyDA = U(-1, 3); P.bellyDB = U(-1, 3); P.bellyAng = U(-12, 12); P.bellyPivot = pick(["centre", "A", "B", "custom"]); P.bellyPivotX = U(-10, 10); }
  if (rnd() < .2) { P.matchOn = true; P.matchEnd = pick(["front", "A", "B", "both"]); P.matchTable = pick(["-30,3,13\n-20,0,11\n20,0,11\n30,4,14", "-30,2\n0,0\n30,2"]); P.railRef = "plate"; }
  if (rnd() < .5) { P.patId = pick(["std4", "yk3", "none"]); P.patRot = pick([0, 90, U(-180, 180)]); P.patX = U(-6, 6); P.patY = U(-15, 15); P.patCsk = pick(["off", "measured", "fhcs", "cbore"]); P.patSlot = pick([0, 1.5]); }
  if (rnd() < .2) { P.towOn = true; P.towFillet = pick([0, 3]); P.floorPat = rnd() < .5; }
  if (rnd() < .5) { P.aPockAngOut = pick([0, 10, 30, 45, 60]); P.aPockAngSame = rnd() < .6; P.aPockAngIn = pick([0, 15, 30]); P.aPockFlareFrom = pick(["floor", "bolt", "custom"]); P.aPockFlareLen = U(1, 14); P.aPockFlareR = pick([0, 1, 3, 10]); }
  if (rnd() < .3) { P.bSame = false; P.bPockOn = true; P.bPockAngOut = pick([0, 20, 40]); P.bPockAngSame = rnd() < .5; P.bPockAngIn = pick([0, 25]); P.bPockFlareFrom = pick(["floor", "bolt", "custom"]); P.bPockFlareR = pick([0, 2]); }
  if (rnd() < .4) { P.patId = SLOT; Object.assign(P, C.PATTERNS[SLOT].defaults); P.patX = U(-4, 4); P.patY = U(-8, 8); P.patRot = pick([0, 90, U(-180, 180)]); P.patMirL = rnd() < .5; P.patMirF = rnd() < .5; P.patSlot = pick([0, 2, 4.5, 8]); P.patSlotAx = pick(["auto", "fa", "across"]); P.patCsk = pick(["cbore", "off", "measured", "fhcs"]); }
  if (rnd() < .3) { P.patId = "custom"; P.patSlot = pick([0, 3]); P.patSlotAx = pick(["auto", "fa", "across", "angle"]); P.patSlotAng = U(-90, 90); P.patRot = pick([0, U(-180, 180)]); P.patCsk = pick(["off", "measured", "cbore"]);
    P.patCustom = pick(["-6,14.4,3.3,4.5,Y\n4.6,14.4,3.3,4.5,Y\n-4.6,-14.4,3.3,2,X\n6,-14.4,3.3", "0,0,3,6,2,3,30°\n10,5,3\n-10,-5,3.3,4,-45deg", "1,1,3,0,X\n-8,0,3,7,2.5,6,Y"]); }
  const R = C.buildMesh(P), st = C.meshStats(R), mf = C.manifoldCheck(R); n++;
  let fin = true; for (const v of R.pos) if (!isFinite(v)) { fin = false; break; }
  // a red-flagged self-crossing profile may be non-manifold; extra parts are always flagged red ("loose pieces")
  ok((mf.badEdges === 0 || R.M.selfX) && st.vol > 0 && fin, "sweep config " + i);
  if (R.M.selfX) flagged++;
}
console.log(`  random sweep: ${n} configs checked (${flagged} red self-crossing profiles)`);
// 4. pattern rigidity under move / rotate / mirror
for (const id of ["std4", "yk3", SLOT]) {
  const b0 = C.PATTERNS[id].holes; let worst = 0;
  for (let i = 0; i < 150; i++) {
    const H = C.floorHoles(Object.assign({}, D0, { patId: id, patX: U(-20, 20), patY: U(-30, 30), patRot: U(-180, 180), patMirL: rnd() < .5, patMirF: rnd() < .5 }));
    for (let a = 0; a < H.length; a++) for (let b = a + 1; b < H.length; b++) worst = Math.max(worst, Math.abs(Math.hypot(H[a].x - H[b].x, H[a].y - H[b].y) - Math.hypot(b0[a].dx - b0[b].dx, b0[a].dy - b0[b].dy)));
  }
  console.log(`  rigidity ${id}: max spacing change ${worst.toExponential(1)} mm`); ok(worst < 1e-9, id + " spacing changed");
}
// 5. feature checks (enhancement spec §7)
{
  const B = base("element31nh"), vol = P => C.meshStats(C.buildMesh(P)).vol;
  const n40 = 40, r = 1.4, area = 0.5 * n40 * r * r * Math.sin(2 * Math.PI / n40), v0 = vol(B);
  ok(Math.abs((v0 - vol(Object.assign({}, B, { rhOn: true, railRef: "plate", rhTable: "-12,4.5,2.8,8,+Y" }))) - area * 8) < 1e-6 * area * 8, "blind hole volume");
  const bolt = Object.assign({}, B, { aBoltOn: false, bSame: false, bBoltOn: true, bStyle: "ramp", bPockOn: true });
  ok(Math.abs(vol(Object.assign({}, bolt, { rhOn: true, railRef: "plate", rhTable: "19.25,5.75,2.8,thru" })) - v0) < 1e-6, "thru line == link bolt");
  const M = C.buildModel(Object.assign({}, B, { rhOn: true, rhTable: "-7,-1.25,2.8" }));
  ok(Math.abs(M.railHoles[0].x - 12.25) < 1e-9 && Math.abs(M.railHoles[0].z - 4.5) < 1e-9, "rail holes measured from the front bolt");
  const S = C.buildMesh(Object.assign(base("element31"), { seatMode: "angle", seatAng: 3 }));
  ok(JSON.stringify(S.M.bolts) === JSON.stringify(C.buildModel(base("element31")).bolts), "seat tilt keeps bolts");
  const Bt = C.buildMesh(Object.assign({}, D0, { bellyMode: "ends", bellyDA: 2, bellyDB: 0 }));
  ok(Math.abs(Bt.M.bellyAt(0) + 1) < 1e-6 && C.manifoldCheck(Bt).badEdges === 0, "belly tilt");
  const Mm = C.buildModel(Object.assign({}, D0, { matchOn: true, railRef: "plate", matchTable: "10,0\n20,0\n26.25,3" }));
  ok(JSON.stringify(Mm.chB) === JSON.stringify(C.buildModel(D0).chB), "front-only match keeps End B");
  console.log("  feature checks done");
}
// 5b. v0.3 feature checks (Enhancements v0.3 §5)
{
  const vol = P => C.meshStats(C.buildMesh(P)).vol;
  // flare numbers (spec §1.4)
  const fi = C.pocketFlareInfo(Object.assign({}, D0, { aPockAngOut: 30 }), "a");
  ok(Math.abs(fi.mouth - 23.219) < 0.01 && Math.abs(fi.web - 6.041) < 0.01 && Math.abs(fi.boltWeb - 14.124) < 0.01 && Math.abs(fi.widthAtBolt - 15.136) < 0.01, "flare worked example numbers");
  // flare volume on a flat-ended, bolt-free body: each wall adds a triangle 0.5 * D * D * tan(a) through the thickness
  const flat = Object.assign({}, D0, { aStyle: "square", aBoltOn: false, bBoltOn: false, patId: "none" });
  for (const a of [10, 20, 35]) {
    const D = flat.aPockD, T = flat.thkZ, add = 2 /*ends*/ * 2 /*pockets*/ * 2 /*walls*/ * 0.5 * D * D * Math.tan(a * Math.PI / 180) * T;
    ok(Math.abs((vol(flat) - vol(Object.assign({}, flat, { aPockAngOut: a }))) - add) < 1e-6 * add, "flare volume " + a + "°");
  }
  // flare from bolt axis / custom only removes a triangle of that length
  const fb = Object.assign({}, flat, { aPockAngOut: 30, aPockFlareFrom: "custom", aPockFlareLen: 5 });
  const addB = 8 * 0.5 * 25 * Math.tan(Math.PI / 6) * flat.thkZ;
  ok(Math.abs((vol(flat) - vol(fb)) - addB) < 1e-6 * addB, "custom flare length volume");
  // wall angle in the plan polygon (full depth flare): edge from the floor corner to the mouth
  const Mf = C.buildModel(Object.assign({}, D0, { aPockAngOut: 25, aPockAngSame: false, aPockAngIn: 12 }));
  const angOf = (poly, yA) => { for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; const lo = p[0] < q[0] ? p : q, hi = p[0] < q[0] ? q : p; if (Math.abs(lo[0] - 12.55) < 1e-9 && Math.abs(lo[1] - yA) < 1e-9 && Math.abs(hi[0] - 26.25) < 1e-9) return Math.atan2(Math.abs(hi[1] - lo[1]), hi[0] - lo[0]) * 180 / Math.PI; } return NaN; };
  const pk = Mf.plan.find(p => p.some(q => Math.abs(q[0] - 12.55) < 1e-9 && Math.abs(q[1] - 18.33) < 1e-9));
  ok(Math.abs(angOf(pk, 18.33) - 25) < 1e-9 && Math.abs(angOf(pk, 10.93) - 12) < 1e-9, "flare wall angles in plan");
  // an angle replaces the chamfer: changing the lead-in on a flared wall changes nothing
  ok(same(C.buildMesh(Object.assign({}, D0, { aPockAngOut: 20 })).pos, C.buildMesh(Object.assign({}, D0, { aPockAngOut: 20, aLeadOut: 3, aLeadIn: 2 })).pos), "flare replaces chamfer");
  // radius tangency: consecutive edge directions on the pocket outline turn <= 7.5 deg inside the arc
  const Mr = C.buildModel(Object.assign({}, D0, { aPockAngOut: 40, aPockFlareR: 4 }));
  const pr = Mr.plan.find(p => p.length > 12); let worst = 0;
  if (pr) for (let i = 0; i < pr.length; i++) { const a = pr[(i + pr.length - 1) % pr.length], b = pr[i], c = pr[(i + 1) % pr.length]; const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c[1] - b[1], c[0] - b[0]); let d = Math.abs(t2 - t1) * 180 / Math.PI; if (d > 180) d = 360 - d; if (d < 30) worst = Math.max(worst, d); }
  ok(pr && worst <= 7.5 + 1e-9, "flare radius tangency");
  // web check fires when the inboard flares meet
  { const P = Object.assign({}, D0, { aPockAngOut: 50 }), R = C.buildMesh(P); ok(C.measure(P, R.M, C.meshStats(R)).issues.some(i => i.lvl === "bad" && /centre web/.test(i.msg)), "web check"); }
  // the slot pattern: slot travel volume is exact for across slots (uniform-x sampling) and fore-aft slots (legacy path at Rot 90)
  const mz = Object.assign({}, D0, C.PATTERNS[SLOT].defaults, { aStyle: "square", aBoltOn: false, patId: SLOT, patX: 0, patY: 0, patCsk: "off" });
  for (const rot of [0, 90, 180]) {
    const v0 = vol(Object.assign({}, mz, { patRot: rot, patSlot: 0 })), v1 = vol(Object.assign({}, mz, { patRot: rot, patSlot: 4.5 })), want = 4 * 3.3 * 4.5 * mz.thkZ;
    ok(Math.abs((v0 - v1) - want) < 1e-6 * want, "slot pattern slot volume rot " + rot);
  }
  for (const rot of [30, 45, -60]) { const mp = Object.assign({}, mz, { aPockOn: false, aBoltOn: false, patRot: rot }); const v0 = vol(Object.assign({}, mp, { patSlot: 0 })), v1 = vol(Object.assign({}, mp, { patSlot: 4.5 })), want = 4 * 3.3 * 4.5 * mz.thkZ; ok(Math.abs((v0 - v1) - want) < 0.01 * want, "slot pattern slot volume rot " + rot + " (generic stadium)"); }
  // slot axis follows the pattern; legacy patterns on Auto stay world fore-aft
  for (let i = 0; i < 50; i++) {
    const rot = U(-180, 180), ax = C.slotAxis(C.PATTERNS[SLOT], Object.assign({}, D0, { patRot: rot, patSlotAx: "auto", patMirL: rnd() < .5, patMirF: rnd() < .5 }));
    const want = [Math.cos((90 + rot) * Math.PI / 180), Math.sin((90 + rot) * Math.PI / 180)];
    ok(Math.abs(Math.abs(ax[0] * want[0] + ax[1] * want[1]) - 1) < 1e-9, "slot pattern slot axis follows Rot");
  }
  { const ax = C.slotAxis(C.PATTERNS.std4, Object.assign({}, D0, { patRot: 37, patSlotAx: "auto" })); ok(ax[0] === 1 && ax[1] === 0, "legacy slot axis"); }
  // stagger: the -dy pair is 1.33 further toward +X
  { const H = C.floorHoles(Object.assign({}, D0, C.PATTERNS[SLOT].defaults, { patId: SLOT, patX: 0, patY: 0 }));
    ok(Math.abs((H[2].x + H[3].x) / 2 - (H[0].x + H[1].x) / 2 - 1.33) < 1e-12 && Math.abs(H[1].x - H[0].x - 7.5) < 1e-12 && Math.abs(H[3].x - H[2].x - 7.5) < 1e-12 && Math.abs(H[0].y - H[2].y - 29.5) < 1e-12, "slot pattern stagger and spacing (29.5 / 7.5 / 1.33)"); }
  // centre between rail bolts
  for (let i = 0; i < 30; i++) { const P = Object.assign({}, D0, { lenX: U(35, 70), aBoltX: U(2, 10), bSame: false, bBoltX: U(2, 10), bBoltOn: rnd() < .8 });
    const want = P.bBoltOn ? ((P.lenX / 2 - P.aBoltX) + (-P.lenX / 2 + P.bBoltX)) / 2 : 0; ok(Math.abs(C.patCentreX(P) - want) < 1e-12, "centre between rail bolts"); }
  // starting position is clean and the max-travel readout is consistent
  { const P = Object.assign({}, D0, C.PATTERNS[SLOT].defaults, { patId: SLOT, patX: 0, patY: 0 }), R = C.buildMesh(P), me = C.measure(P, R.M, C.meshStats(R));
    ok(!me.issues.some(i => i.lvl === "bad") && C.manifoldCheck(R).badEdges === 0, "slot pattern at the start: green and watertight");
    ok(me.slotMax().max === 12, "slot pattern max travel at the start = slider limit"); }
  { const P = Object.assign({}, D0, C.PATTERNS[SLOT].defaults, { patId: SLOT, patX: 0, patY: 20 }), R = C.buildMesh(P), m = C.measure(P, R.M, C.meshStats(R)).slotMax();
    const bad = t => { const Q = Object.assign({}, P, { patSlot: t }), RQ = C.buildMesh(Q); return C.measure(Q, RQ.M, C.meshStats(RQ)).issues.some(i => i.lvl === "bad"); };
    ok(m.max !== null && m.max < 12 && !bad(m.max) && bad(m.max + 0.25), `max travel readout (${m.max}, ${m.limit})`); }
  // socket cap head fits the recess: Ø6.2 >= 5.5 + 2*0.3, depth 3.5 >= 3.0 + 0.5
  { const d = C.PATTERNS[SLOT].defaults; ok(d.cbDia >= 5.5 + 0.6 && d.cbDepth >= 3.0 + 0.5, "socket-cap recess"); }
  // seat tilt: slot pattern slots square to the seat, still one watertight part
  { const P = Object.assign({}, D0, C.PATTERNS[SLOT].defaults, { patId: SLOT, patX: 0, patY: 0, seatMode: "angle", seatAng: 3, seatPivot: "centre", aPockAngOut: 20 }), R = C.buildMesh(P), st = C.meshStats(R);
    ok(C.manifoldCheck(R).badEdges === 0 && st.parts === 1 && st.vol > 0, "slot pattern + flare on a tilted seat"); }
  console.log("  v0.3 feature checks done");
}
// 5c. v0.4 feature checks (Enhancements v0.4 §5)
if (C.customFromPreset) {
  const bbox = pos => { const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity]; for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { b[2 * k] = Math.min(b[2 * k], pos[i + k]); b[2 * k + 1] = Math.max(b[2 * k + 1], pos[i + k]); } return b; };
  // 1. preset -> custom is invisible
  let worstH = 0, worstV = 0, worstB = 0, nc = 0;
  for (let i = 0; i < N(200, 40); i++) {
    const id = pick(["std4", "yk3", SLOT]), P = Object.assign({}, D0, { patId: id, patX: U(-5, 5), patY: U(-12, 12), patRot: pick([0, 90, 180, U(-180, 180)]), patMirL: rnd() < .5, patMirF: rnd() < .5,
      patHole: pick(["measured", "clear", "tap"]), patCsk: pick(["off", "measured", "fhcs", "cbore"]), patSlot: pick([0, 0, 2, 4.5]), patSlotAx: pick(["auto", "fa", "across", "angle"]), patSlotAng: U(-90, 90) });
    if (id === SLOT && rnd() < .5) Object.assign(P, C.PATTERNS[SLOT].defaults);
    if (rnd() < .25) { P.seatMode = pick(["angle", "ends"]); P.seatAng = U(-5, 5); P.seatDA = U(0, 2); P.seatPivot = pick(["pattern", "centre", "A", "custom"]); P.seatPivotX = U(-5, 5); }
    const cp = C.customFromPreset(P), Q = Object.assign({}, P, { patId: "custom", patCustom: cp.text }, cp.set);
    const A = C.buildMesh(P), B = C.buildMesh(Q), va = C.meshStats(A).vol, vb = C.meshStats(B).vol, ba = bbox(A.pos), bb = bbox(B.pos);
    worstV = Math.max(worstV, Math.abs(va - vb) / va); ba.forEach((v, k) => { worstB = Math.max(worstB, Math.abs(v - bb[k])); });
    const ha = C.floorHoles(P), hb = C.floorHoles(Q);
    ok(ha.length === hb.length, "preset->custom hole count");
    ha.forEach((h, k) => { const g = hb[k]; worstH = Math.max(worstH, Math.abs(h.x - g.x), Math.abs(h.y - g.y), Math.abs(h.r - g.r), Math.abs(h.hl - g.hl), h.hl > 0 ? 1 - Math.abs(h.ux * g.ux + h.uy * g.uy) : 0, h.csk ? Math.abs(h.csk.R - g.csk.R) + Math.abs(h.csk.depth - g.csk.depth) : (g.csk ? 1 : 0)); });
    nc++;
  }
  console.log(`  preset -> custom: ${nc} configs, max hole diff ${worstH.toExponential(1)}, vol ${worstV.toExponential(1)}, bbox ${worstB.toExponential(1)} mm`);
  ok(worstH < 2e-6 && worstV < 1e-6 && worstB < 2e-6, "preset -> custom is invisible");
  // 4. per-hole slot parsing
  const ph = C.parseCustom("1,2,3,4.5,Y\n1,2,3,6,2,3,x\n0,0,3,4,30°\n0,0,3,4,-15deg\n5,5,3\n0,0,3,6,Z").pat.holes;
  ok(ph[0].sl === 4.5 && ph[0].sa === 90 && !ph[0].csk && ph[1].sl === 3 && ph[1].sa === 0 && ph[1].csk.d === 6 && ph[2].sa === 30 && ph[3].sa === -15 && ph[4].sl === undefined && ph.length === 5, "per-hole slot parsing");
  ok(C.parseCustom("0,0,3,6,Z\n1,1,3").axisErrors.join() === "1", "bad slot axis reported");
  // 5. per-hole override vs global slider
  { const P = Object.assign({}, D0, { patId: "custom", patCustom: "0,0,3,4,Y\n10,0,3", patSlot: 2, patSlotAx: "fa" }), H = C.floorHoles(P);
    ok(H[0].hl === 2 && H[0].ux === 0 && H[0].uy === 1 && H[1].hl === 1 && H[1].ux === 1 && H[1].uy === 0, "per-hole slot overrides the global slider"); }
  // 6. per-hole axis turns with Rotate / mirrors
  for (let i = 0; i < 40; i++) { const rot = U(-180, 180), P = Object.assign({}, D0, { patId: "custom", patCustom: "0,0,3,4,Y\n10,0,3", patRot: rot, patMirL: rnd() < .5, patMirF: rnd() < .5 }), h = C.floorHoles(P)[0];
    ok(Math.abs(Math.abs(h.ux * Math.cos((90 + rot) * Math.PI / 180) + h.uy * Math.sin((90 + rot) * Math.PI / 180)) - 1) < 1e-9, "per-hole axis follows Rot"); }
  // 7. editing one hole keeps the others in place, keeps comments and order
  for (let i = 0; i < 40; i++) {
    const P = Object.assign({}, D0, { patId: "custom", patCustom: "# head\n-6,14.4,3.3,4.5,Y  # a\n4.6,14.4,3.3\n# mid\n-4.6,-14.4,3.3,6.2,2\n6,-14.4,3.3", patX: U(-3, 3), patY: U(-3, 3), patRot: U(-180, 180), patMirL: rnd() < .5, patMirF: rnd() < .5 });
    const H0 = C.floorHoles(P), k = Math.floor(rnd() * 4), nx = H0[k].x + U(-8, 8), ny = H0[k].y + U(-8, 8), e = C.editCustomHole(P, k, { x: nx, y: ny });
    const Q = Object.assign({}, P, { patCustom: e.text, patX: e.patX, patY: e.patY }), H1 = C.floorHoles(Q); let w = 0;
    H0.forEach((h, j) => { if (j === k) w = Math.max(w, Math.abs(H1[j].x - nx), Math.abs(H1[j].y - ny)); else w = Math.max(w, Math.abs(H1[j].x - h.x), Math.abs(H1[j].y - h.y)); w = Math.max(w, Math.abs(H1[j].hl - h.hl)); });
    const L0 = P.patCustom.split("\n"), L1 = e.text.split("\n");
    ok(w < 2e-6 && L1.length === L0.length && L1[0] === "# head" && L1[3] === "# mid" && /# a$/.test(L1[1]), "edit one hole keeps the rest");
  }
  { const P = Object.assign({}, D0, { patId: "custom", patCustom: "0,0,3\n10,0,3" }), e = C.editCustomHole(P, 0, { sl: 3, sa: 90 }), e2 = C.editCustomHole(Object.assign({}, P, { patCustom: e.text }), 0, { sl: null });
    ok(e.text.split("\n")[0] === "0, 0, 3, 3, Y" && e2.text.split("\n")[0] === "0, 0, 3", "edit a hole's own slot on and off"); }
  console.log("  v0.4 feature checks done");
}
// 5d. v0.5 (E9): picking the slot pattern on the baseline reproduces the reference fitted design link exactly
if (C.patStartX) {
  const link = Object.assign({}, D0, { patId: "custom", patX: -2.75, patY: 0, patRot: 0, patHole: "measured", patCsk: "cbore", cbDia: 6.2, cbDepth: 3.5, patSlot: 6.75, patSlotAx: "across",
    patCustom: "# the staggered-slot pattern (slotted, staggered) \u2014 edit freely\n-7.165, 14.75, 3.3\n0.335, 14.75, 3.3\n-5.835, -14.75, 3.3\n1.665, -14.75, 3.3" });
  const pickSlot = Q => { const P = Object.assign({}, Q, { patId: SLOT }, C.PATTERNS[SLOT].defaults); P.patX = C.patStartX(P, SLOT); P.patY = 0; P.patRot = 0; P.patMirL = false; P.patMirF = P.frontEnd === "B"; return P; };
  const M1 = pickSlot(D0), ha = C.floorHoles(M1), hb = C.floorHoles(link); let w = 0;
  ha.forEach((h, k) => { const g = hb[k]; w = Math.max(w, Math.abs(h.x - g.x), Math.abs(h.y - g.y), Math.abs(h.r - g.r), Math.abs(h.hl - g.hl), Math.abs(h.ux - g.ux), Math.abs(h.uy - g.uy), Math.abs(h.csk.R - g.csk.R), Math.abs(h.csk.depth - g.csk.depth)); });
  const RA = C.buildMesh(M1), RB = C.buildMesh(link), va = C.meshStats(RA).vol, vb = C.meshStats(RB).vol;
  ok(ha.length === 4 && w < 1e-9 && Math.abs(va - vb) / va < 1e-9, `picked the slot pattern == the reference link (hole diff ${w.toExponential(1)})`);
  ok(C.manifoldCheck(RA).badEdges === 0 && C.meshStats(RA).parts === 1 && !C.measure(M1, RA.M, C.meshStats(RA)).issues.some(i => i.lvl === "bad"), "the slot pattern default: watertight, one part, no red issue");
  ok(M1.patX === -2.75 && M1.patSlot === 6.75, "the slot pattern start X and travel");
  const MB = pickSlot(Object.assign({}, D0, { frontEnd: "B" })), hB = C.floorHoles(MB);
  ok(MB.patX === 2.75 && (hB[2].x + hB[3].x) / 2 < (hB[0].x + hB[1].x) / 2, "Front = End B: start flips to +2.75 and the -dy pair still leads toward End B");
  for (let i = 0; i < 30; i++) { const P = Object.assign({}, D0, { lenX: U(35, 70), aBoltX: U(2, 10), bSame: false, bBoltX: U(2, 10), frontEnd: pick(["A", "B"]) });
    ok(Math.abs(C.patStartX(P, SLOT) - (C.patCentreX(P) + (P.frontEnd === "B" ? 2.75 : -2.75))) < 1e-12 && C.patStartX(P, "std4") === C.patCentreX(P), "start offset follows the bolts"); }
  console.log("  v0.5 feature checks done");
}
// 5e. v0.21.0: the LCG 4-slot pattern (lcg4s) is the frozen v0.4.2 slot pattern, hole for hole, plus a side start offset
{
  const L = C.PATTERNS.lcg4s, O = OR.PATTERNS[SLOT];
  ok(L && JSON.stringify(L.holes) === JSON.stringify(O.holes) && JSON.stringify(L.origin) === JSON.stringify(O.origin) && L.slotAx === O.slotAx &&
    L.lock === O.lock && JSON.stringify(L.defaults) === JSON.stringify(O.defaults) && L.start.dx === O.start.dx, "lcg4s holes, defaults and start dx = the frozen pattern's");
  ok(L.start.dy === 13, "lcg4s starts 13 to one side");
  // the same settings build the same bytes as the frozen v0.4.2 core with its own pattern, over a random sweep
  let n = 0, bad = 0;
  for (let i = 0; i < N(60, 12); i++) {
    const P = Object.assign({}, D0, L.defaults, { patX: U(-6, 6), patY: U(-16, 16), patRot: pick([0, 90, 180, U(-180, 180)]), patMirL: rnd() < .5, patMirF: rnd() < .5,
      patSlot: pick([0, 4.5, 6.75, 8.75, U(0, 12)]), patSlotAx: pick(["auto", "fa", "across"]), patHole: pick(["measured", "clear", "tap"]), patCsk: pick(["off", "cbore", "fhcs"]),
      seatMode: pick(["flat", "flat", "angle"]), seatAng: U(-4, 4), lenX: pick([52.5, U(48, 60)]) });
    const cur = C.buildMesh(Object.assign({}, P, { patId: "lcg4s" })).pos, old = OR.buildMesh(Object.assign({}, P, { patId: SLOT })).pos; n++;
    if (!same(cur, old)) { bad++; if (bad < 3) console.log("  lcg4s differs from the frozen pattern:", JSON.stringify(P).slice(0, 200)); }
  }
  ok(bad === 0, `lcg4s builds the frozen pattern's bytes (${n - bad}/${n})`);
  // "plate" slot axes are newer than the frozen core: there, lcg4s is compared with the same data under its old key on this core
  for (let i = 0; i < N(20, 5); i++) {
    const P = Object.assign({}, D0, L.defaults, { patX: U(-6, 6), patY: U(-16, 16), patRot: U(-180, 180), patMirL: rnd() < .5, patSlotAx: "plate", patSlotAng: pick([0, 90, U(-90, 90)]), patSlot: U(0, 12) });
    ok(same(C.buildMesh(Object.assign({}, P, { patId: "lcg4s" })).pos, C.buildMesh(Object.assign({}, P, { patId: SLOT })).pos), "lcg4s = the frozen data on this core (plate axis)");
  }
  console.log(`  lcg4s = frozen slot pattern: ${n - bad}/${n} byte-identical`);
  // the start position: X as v0.4.2 (bolt midpoint, 2.75 toward the rear), Y 13: the pair nearer the middle 1.75 off the centreline, 1.33 forward
  const P = Object.assign({}, D0, L.defaults, { patId: "lcg4s", patX: C.patStartX(D0, "lcg4s"), patY: L.start.dy });
  const H = C.floorHoles(P), ys = H.map(h => h.y), inner = H.filter(h => Math.abs(h.y) < 5), outer = H.filter(h => Math.abs(h.y) > 20);
  ok(Math.abs(P.patX + 2.75) < 1e-12 && inner.length === 2 && outer.length === 2 && inner.every(h => Math.abs(h.y + 1.75) < 1e-9) && outer.every(h => Math.abs(h.y - 27.75) < 1e-9),
    "lcg4s start: inner pair at Y -1.75, outer at 27.75 (" + ys.map(y => y.toFixed(2)).join(", ") + ")");
  const cx = a => (a[0].x + a[1].x) / 2;
  ok(Math.abs(cx(inner) - cx(outer) - 1.33) < 1e-9 && Math.abs(Math.abs(inner[0].x - inner[1].x) - 7.5) < 1e-9, "lcg4s start: the inner pair leads by 1.33, slots 7.5 apart");
  const R = C.buildMesh(P), st = C.meshStats(R), mf = C.manifoldCheck(R), me = C.measure(P, R.M, st);
  ok(mf.badEdges === 0 && st.parts === 1 && !me.issues.some(i => i.lvl === "bad"), "lcg4s at its start: one watertight part, no red issue");
  ok(Math.abs(st.vol - 30772.6) < 0.5 || (console.log("  vol", st.vol), false), "lcg4s at its start: the same volume as the fitted design (Y doesn't change it)");
  for (const s of [6.75, 8.75, 12]) { const Q = Object.assign({}, P, { patSlot: s }), Rq = C.buildMesh(Q), mq = C.manifoldCheck(Rq), iq = C.measure(Q, Rq.M, C.meshStats(Rq)).issues;
    ok(mq.badEdges === 0 && !iq.some(i => i.lvl === "bad"), `lcg4s at its start with ${s} travel: watertight, no red issue`); }
  // rigidity: spacing is unchanged by any move / rotate / mirror
  let worst = 0; const H0 = C.floorHoles(Object.assign({}, D0, { patId: "lcg4s", patX: 0, patY: 0 })), d0 = H0.map(a => H0.map(b => Math.hypot(a.x - b.x, a.y - b.y)));
  for (let i = 0; i < 100; i++) { const Hq = C.floorHoles(Object.assign({}, D0, { patId: "lcg4s", patX: U(-8, 8), patY: U(-16, 16), patRot: U(-180, 180), patMirL: rnd() < .5, patMirF: rnd() < .5 }));
    Hq.forEach((a, j) => Hq.forEach((b, k) => { worst = Math.max(worst, Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - d0[j][k])); })); }
  ok(worst < 1e-9, "lcg4s rigidity");
  console.log("  v0.21 lcg4s checks done");
}

// 5f. v0.30.0 (Skid_Inset_Transmission_Holes_Spec.md): counterbores on std4, joined slotted counterbores, the new warnings
if (C.measure) {
  const ex = Object.assign({}, D0, { patSlot: 6.5 }); // the owner's example: std4, 6.5 slot travel (fore-aft), As measured
  const run = o => { const P = Object.assign({}, ex, o), R = C.buildMesh(P), m = C.measure(P, R.M); return { P, R, m, st: C.meshStats(R) }; };
  const iss = (m, re) => m.issues.filter(i => re.test(i.msg));
  { const { m } = run({}); // As measured: overlapping cones stay red, and the narrow slots are flagged
    ok(iss(m, /^Hole land/).some(i => i.lvl === "bad") && !m.joins.length, "cones that overlap at 6.5 travel: red Hole land, no join");
    ok(iss(m, /an M3 screw can't slide/).length === 1, "6.5 travel at tap size: the narrow-slot warning"); }
  for (const t of [0, 3.75, 6.5, 12]) {
    const { R, m, st } = run({ patCsk: "cbore", cbDia: 6.2, cbDepth: 3.5, patHole: "clear", patSlot: t });
    ok(st.vol > 0 && C.manifoldCheck(R).badEdges === 0 && (st.parts || 1) === 1, `std4 + counterbore at travel ${t}: one watertight part (vol ${st.vol.toFixed(1)})`);
    R.M.fHoles.forEach((h, i) => ok(h.csk && h.csk.type === "cb" && Math.abs(h.csk.R - 3.1) < 1e-9 && Math.abs(h.csk.depth - 3.5) < 1e-9 && Math.abs(h.hl - t / 2) < 1e-9, `travel ${t}: T${i + 1} has a Ø6.2 × 3.5 counterbore along the whole slot`));
    if (t === 6.5) ok(m.joins.join() === "T1–T2" && !iss(m, /^Hole land/).length && iss(m, /join into one 3\.5 mm deep pocket/).length === 1 && Math.abs(m.minLand - 1.2) < 1e-6, `6.5: the narrow pair joins (amber), land on the slots 1.20 (${m.minLand.toFixed(2)})`);
    if (t === 3.75 || t === 0) ok(!m.joins.length && !iss(m, /join into one/).length, `travel ${t}: no join`);
    if (t === 12) ok(iss(m, /^Hole land/).some(i => i.lvl === "bad"), "12: the through-slots themselves overlap, still red");
    if (t === 6.5) { const sm = m.slotMax(12); ok(sm.max === 3.75 && sm.again && sm.again[0] === 5 && sm.again[1] === 6.75, "travel limit: up to 3.75, then 5 to 6.75 joined: " + JSON.stringify(sm)); }
    ok(!iss(m, /an M3 screw can't slide/).length, `travel ${t} at Clearance Ø3.3: no narrow-slot warning`);
  }
  { const { m } = run({ patCsk: "cbore", cbDia: 6.2, cbDepth: 3.5, patHole: "clear", patSlot: 4.5 }); // recesses 0.3 apart: a sliver wall, not a join
    ok(!m.joins.length && iss(m, /^Hole land/).some(i => i.lvl === "bad"), "4.5: counterbores 0.3 apart stay a red land issue (no join)"); }
  { const { m } = run({ patSlot: 6.5, thkZ: 3.2, patCsk: "cbore", cbDia: 6.2, cbDepth: 3.5 }); // the built depth is capped at thkZ - 0.4
    ok(iss(m, /2\.8 deep: an M3 socket-cap head/).length === 1, "thin skid: the depth warning uses the built 2.8, not the typed 3.5"); }
  { const { m } = run({ patCsk: "cbore", cbDia: 5.8, cbDepth: 3, patSlot: 0 });
    ok(iss(m, /Counterbore Ø5\.8 may not clear/).length === 1, "std4 + counterbore Ø5.8: the socket-head warning (was LCG-only)"); }
  { const { m } = run({ patCsk: "cbore", cbDia: 6.2, cbDepth: 2.5, patSlot: 0 });
    ok(iss(m, /2\.5 deep: an M3 socket-cap head/).length === 1, "std4 + counterbore 2.5 deep: the head-height warning"); }
  { const { m } = run({ patSlot: 0 });
    ok(!iss(m, /Counterbore|counterbore|can't slide|join into one/).length, "std4 defaults: none of the new messages"); }
  { const m = C.measure(Object.assign({}, D0), C.buildMesh(Object.assign({}, D0)).M);
    ok(!m.joins.length && !m.issues.some(i => /can't slide|join into one|Counterbore/.test(i.msg)), "fresh defaults: no new messages"); }
  console.log("  v0.30 counterbore checks done");
}
// 6. relevance: every greyed control must leave the mesh byte-identical
const msig = P => { try { const M = C.buildModel(P), fr = M.frame ? [0, 1, 2].map(i => M.frame.toVeh(7.3 * i - 5, 1.7 * i + 2)) : null;
  return JSON.stringify([M, fr], (k, v) => typeof v === "function" ? undefined : ArrayBuffer.isView(v) ? Array.from(v) : v === 0 ? 0 : v); } catch (e) { return null; } };
let spotSeed = 777; const spot = () => { spotSeed = (spotSeed * 1103515245 + 12345) % 2147483648; return spotSeed / 2147483648; };
let modelOnly = 0, meshed = 0;
let checks = 0;
const OPTS = { aStyle: ["square", "ramp", "nose"], bStyle: ["square", "ramp", "nose"], patHole: ["measured", "clear", "tap"], patCsk: ["off", "measured", "fhcs", "cbore"], towSide: ["+Y", "-Y"], patCustom: ["5,5,3\n-5,-5,3,6,2"],
  aSideAsym: ["both", "+Y", "-Y"], bSideAsym: ["both", "+Y", "-Y"], rhMirror: ["both", "+Y", "-Y"], railRef: ["front", "A", "B", "plate"], seatMode: ["flat", "ends", "angle"], seatPivot: ["pattern", "centre", "A", "B", "custom"], seatHoleAxis: ["square", "vertical"],
  bellyMode: ["flat", "ends", "angle"], bellyPivot: ["centre", "A", "B", "custom"], matchFit: ["mono", "linear"], matchEnd: ["front", "A", "B", "both"], rhTable: ["0,1,3,thru,nut"], matchTable: ["-30,2,12\n0,0,10\n30,3,13"],
  aPockFlareFrom: ["floor", "bolt", "custom"], bPockFlareFrom: ["floor", "bolt", "custom"], patSlotAx: ["auto", "plate", "fa", "across", "angle"], patId: ["std4", "yk3", SLOT, "none"] };
const perturb = (id, v) => typeof v === "boolean" ? !v : typeof v === "number" ? v + (v > 3 ? 1.37 : 0.73) : (OPTS[id] || [v + "x"]).find(x => x !== v);
for (let i = 0; i < N(25, 6); i++) {
  const P = base(pick(Object.keys(OR.BODY_PRESETS)));
  P.bSame = rnd() < .5; P.aStyle = pick(["square", "ramp", "nose"]); P.bStyle = pick(["square", "ramp", "nose"]); P.stepZ = 0.5;
  P.aBendR = pick([0, 6]); P.aTopKickH = pick([0, 2]); P.aSideIn = pick([0, 2]); P.rhOn = rnd() < .5; P.rhTable = pick(["", "-7,-1,2.8", "0,1,3.3,thru,nut+Y"]);
  P.seatMode = pick(["flat", "ends", "angle"]); P.seatDA = pick([0, 1]); P.seatAng = pick([0, 3]); P.bellyMode = pick(["flat", "ends", "angle"]); P.bellyDA = pick([0, 1]); P.bellyAng = pick([0, 2]);
  P.matchOn = rnd() < .25; P.matchTable = pick(["", "5,0\n15,0\n26,3"]); P.patId = pick(["std4", "yk3", "none", SLOT]); P.patCsk = pick(["off", "measured", "cbore"]); P.towOn = rnd() < .25;
  P.patSlot = pick([0, 0, 2]); P.patSlotAx = pick(["auto", "plate", "fa", "across", "angle"]); P.patSlotAng = pick([0, 25, 90]); P.patRot = pick([0, 30]);
  if (rnd() < .3) { P.patId = "custom"; P.patCustom = pick(["0,0,3,4,Y\n10,0,3,2,X", "0,0,3\n10,5,3,6,2", "0,0,3,4,30°\n-10,0,3"]); }
  P.aPockAngOut = pick([0, 0, 25]); P.aPockAngSame = rnd() < .5; P.aPockAngIn = pick([0, 15]); P.aPockFlareFrom = pick(["floor", "bolt", "custom"]); P.aPockFlareR = pick([0, 2]); P.aPockOn = rnd() < .85;
  P.bPockAngOut = pick([0, 20]); P.bPockAngSame = rnd() < .5; P.bPockAngIn = pick([0, 10]); P.bPockFlareFrom = pick(["floor", "custom"]);
  const R = C.relevanceOf(P), b0 = C.buildMesh(P).pos, s0 = msig(P);
  for (const id of Object.keys(R)) {
    const Q = Object.assign({}, P); Q[id] = perturb(id, P[id]); checks++;
    // model-level (T5): the mesh is a pure function of the model, so an identical model (and frame) means an identical mesh;
    // a model that differs, every 10th perturbation (seeded) and the release tier still build and compare the mesh
    const sq = msig(Q), meshIt = VERIFY || !s0 || sq !== s0 || spot() < 0.1;
    if (meshIt) { meshed++; ok(same(b0, C.buildMesh(Q).pos), `greyed control ${id} changed the mesh`); } else modelOnly++;
  }
}
console.log(`  relevance: ${checks} greyed-control perturbations (${modelOnly} proved on the model, ${meshed} meshes compared)`);
console.log(`  golden: ${goldHits} frozen-build fingerprints read, ${goldBuilt} frozen builds run` + (VERIFY ? " (--verify-oracles)" : ""));
if (REGEN) { if (fails) console.log("  golden NOT written: fix the failures first");
  else { fs.mkdirSync(GOLD_DIR, { recursive: true }); for (const k of Object.keys(GOLD_NEW)) { const f = path.join(GOLD_DIR, k + ".json"), old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {}; fs.writeFileSync(f, JSON.stringify(Object.assign(old, GOLD_NEW[k]))); } console.log("  golden written: " + Object.keys(GOLD_NEW).join(", ")); } } /* merged: the quick and full sweeps draw different configs */
console.log(fails ? `${fails} FAILURE(S)` : "ALL PASS");
process.exit(fails ? 1 : 0);
