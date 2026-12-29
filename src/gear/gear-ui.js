/* ============================================================================
   src/gear/gear-ui.js, v0.11.0: the Gear tab. The UI code of the standalone HamSammy's Gear Designer
   (RC Gear Designer/src/app.html; its built page is frozen in oracles/gear_designer_frozen-2026-11-29.html), verbatim but for
   the fold-in edits marked "v0.11.0": the shared viewport, the set's link, the tab's tag on the file names, Reset with Undo,
   Basic / Advanced on the tab's pane, the tab's ZIP and design file, and boot() inside the shell (src/shell/foldkit.js).
   Its geometry is gear-core.js (GearCore, verbatim). Inside GearApp ($ adds "gr-"). Made by tools/fold-gear.py.
   ========================================================================== */
const K = foldKit({ key: "gear", pre: "gr", letter: "G", $, design: () => designState(), tag: () => "G" + setTag(Object.assign({}, tagLegacy, designState())).slice(1), files: n => files(n), exportFile: k => exportFile(k), setMode: adv => setMode(!adv) });
const TAU = Math.PI * 2;

// v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §5): no material or infill choice. The tag still hashes them at their
// v0.23.0 defaults (as the page read them), so every gear keeps its tag.
// The presets set a material then, so the tag remembers the one the last preset (or a loaded design) had: it is kept with the
// tab's state as _tag and never shown. A gear edited since hashes the material it had, as it did before.
const PRESET_MAT = ["NYLON", "PETG", "NYLON", "PETG", "PETG", "PETG", "PLA", "PETG", "PETG", "NYLON", "PETG"]; // PRESETS' v0.23.0 materials, in order
let tagLegacy = { material: PRESET_MAT[0], infill: "40" };
const MIN_ROOT_LINES = 1.6; // tooth-root and bore-wall checks, in nozzle lines (PETG's, the old default)

/* ============================================================
   DEFAULTS & PRESETS
   Sizes are typical community / RC-hobby values: Mod 0.8 and 32P
   pinions on 1/8" (3.175 mm) motor shafts, 5 mm bores on spurs and
   brushless crawler motors, 20° pressure angle throughout. They are
   starting points -- confirm against your own motor shaft, mount
   slot and existing gears before printing.
   ============================================================ */
const DEFAULTS = {
  unit: "mod", m: 0.8, dp: "32", dpCustom: 32, alpha: "20", form: "full", ha: 1, hf: 1.25, rho: 0.38,
  mode: "single", aType: "external", z1: 11, x1: 0.36, b1: 8, trunc1: 0, wallA: 4,
  bType: "external", z2: 56, x2: 0, b2: 7, boreB: "5", webB: true, wallB: 4,
  boreShapeB: "round", flatB: 4.5, keyAutoB: true, keyWB: 2, keyT2B: 1,
  beta: 0, hand: "R", herring: false, slices: 0,
  bore: "3.175", boreCustom: 3.5, boreShape: "round", flat: 2.65, keyAuto: true, keyW: 2, keyT2: 1, boreComp: 0.15, hub: true, hubD: 6.2, hubL: 4, screw: "2.2", web: "solid", webT: 3, holes: 5,
  j: 0.1, cdAdj: 0, chamB: 0.4, chamT: 0.2, res: 16, nozzle: "0.4",
};
const PRESETS = [
  { name: "Mod 0.8 Pinion 11T, Shifted", desc: "A small crawler-style pinion for a 1/8\" motor shaft, with +0.36 profile shift so 11 teeth don't undercut. Slim hub with an M2 grub screw.",
    set: { mode: "single", aType: "external", unit: "mod", m: 0.8, z1: 11, x1: 0.36, trunc1: 0.15, b1: 8, bore: "3.175", hub: true, hubD: 6.2, hubL: 4, screw: "2.2", web: "solid", beta: 0, herring: false } },
  { name: "Mod 0.8 Spur 56T", desc: "A matching spur on a 5 mm bore, thinned to a web with five lightening holes.",
    set: { mode: "single", aType: "external", unit: "mod", m: 0.8, z1: 56, x1: 0, b1: 7, bore: "5", hub: false, screw: "0", web: "web", webT: 3, holes: 5, beta: 0, herring: false } },
  { name: "Mod 0.8 Test Pair 11:56", desc: "The two above as a pair -- checks working centre distance for your motor-mount slot and the contact ratio of the shifted pinion.",
    set: { mode: "mesh", aType: "external", unit: "mod", m: 0.8, z1: 11, x1: 0.36, trunc1: 0.15, b1: 8, bore: "3.175", hub: true, hubD: 6.2, hubL: 4, screw: "2.2", web: "solid", webT: 3, holes: 5,
      bType: "external", z2: 56, x2: 0, b2: 7, boreB: "5", webB: true, beta: 0, herring: false } },
  { name: "32P Pinion 14T", desc: "A 1/8\" shaft motor pinion in 32 pitch, with a little profile shift and an M3 set-screw hub.",
    set: { mode: "single", aType: "external", unit: "dp", dp: "32", z1: 14, x1: 0.2, trunc1: 0.05, b1: 6, bore: "3.175", hub: true, hubD: 8, hubL: 5, screw: "3.2", web: "solid", beta: 0, herring: false } },
  { name: "48P Pinion 20T", desc: "Fine pitch. Expect the nozzle warning at 0.4 mm -- this is where a 0.25 mm nozzle or resin starts to earn its keep.",
    set: { mode: "single", aType: "external", unit: "dp", dp: "48", z1: 20, x1: 0, b1: 5, bore: "3.175", hub: false, screw: "0", web: "solid", beta: 0, herring: false } },
  { name: "N20 Gearmotor Pinion Mod 0.5 16T", desc: "A D-bore pinion for the common N20 / micro metal gearmotor (3 mm shaft, 2.5 across the flat). An M1.6 grub screw bears on the flat. Measure your shaft -- flats vary.",
    set: { mode: "single", aType: "external", unit: "mod", m: 0.5, z1: 16, x1: 0.1, trunc1: 0.1, b1: 5, bore: "3", boreShape: "d", flat: 2.5, hub: true, hubD: 5.5, hubL: 3.5, screw: "1.8", web: "solid", beta: 0, herring: false } },
  { name: "Mod 1.0 Calibration Pair 12:30", desc: "Big teeth for dialling in backlash and bore compensation on a new filament before you print the real thing.",
    set: { mode: "mesh", aType: "external", unit: "mod", m: 1, z1: 12, x1: 0.3, b1: 6, bore: "5", hub: false, screw: "0", web: "solid",
      bType: "external", z2: 30, x2: 0, b2: 6, boreB: "5", webB: false, beta: 0, herring: false } },
  { name: "Helical Mod 1.0 Quiet Pair", desc: "20° right/left helical pair, 15:45. Noticeably quieter than spur -- but it pushes along the shaft, so both gears need to be held against end-float.",
    set: { mode: "mesh", aType: "external", unit: "mod", m: 1, z1: 15, x1: 0, b1: 8, bore: "5", hub: false, screw: "0", web: "solid",
      bType: "external", z2: 45, x2: 0, b2: 8, boreB: "5", webB: true, beta: 20, hand: "R", herring: false } },
  { name: "Herringbone Mod 1.0", desc: "No net thrust and prints flat without supports -- a good printed-gear showcase.",
    set: { mode: "single", aType: "external", unit: "mod", m: 1, z1: 24, x1: 0, b1: 10, bore: "5", hub: false, screw: "0", web: "solid", beta: 25, herring: true } },
  { name: "Stub Tooth Mod 0.8 Heavy", desc: "Shorter, stockier teeth in Nylon for bash duty.",
    set: { mode: "single", aType: "external", unit: "mod", m: 0.8, form: "stub", z1: 18, x1: 0, b1: 8, bore: "5", hub: false, screw: "0", web: "solid", beta: 0, herring: false } },
  { name: "Internal Ring 60T", desc: "A 60T ring with a 15T pinion -- a planetary test ring, or a ring to check print accuracy against.",
    set: { mode: "mesh", aType: "external", unit: "mod", m: 1, z1: 15, x1: 0.13, b1: 8, bore: "5", hub: false, screw: "0", web: "solid",
      bType: "internal", z2: 60, b2: 8, wallB: 4, beta: 0, herring: false } },
];
const IDS = Object.keys(DEFAULTS);
const CHECKS = new Set(["webB", "herring", "hub", "keyAuto", "keyAutoB"]);
const FMT = {
  m: v => (+v).toFixed(2).replace(/0$/, ""), rho: v => (+v).toFixed(2), x1: v => (+v).toFixed(2), x2: v => (+v).toFixed(2),
  b1: v => (+v).toFixed(1).replace(/\.0$/, ""), b2: v => (+v).toFixed(1).replace(/\.0$/, ""), trunc1: v => (+v).toFixed(2) + " m",
  wallA: v => (+v).toFixed(1).replace(/\.0$/, ""), wallB: v => (+v).toFixed(1).replace(/\.0$/, ""),
  beta: v => v + "°", slices: v => (+v === 0 ? "auto" : v), boreComp: v => (+v).toFixed(2), hubD: v => (+v).toFixed(1), hubL: v => (+v).toFixed(1).replace(/\.0$/, ""),
  webT: v => (+v).toFixed(1), holes: v => v, j: v => (+v).toFixed(2), cdAdj: v => ((+v) >= 0 ? "+" : "") + (+v).toFixed(2), chamB: v => (+v).toFixed(2), chamT: v => (+v).toFixed(2),
  res: v => v,
};

let basicMode = false, focus = "A", animOn = false, animA = 0;
let lastGood = null, stickyNote = false;

/* ============================================================
   READ PARAMS
   ============================================================ */
function readP() {
  const g = id => $(id), num = id => parseFloat(g(id).value);
  const unit = g("unit").value;
  const dpVal = g("dp").value === "custom" ? num("dpCustom") : parseFloat(g("dp").value);
  const m = unit === "dp" ? 25.4 / dpVal : num("m");
  const form = g("form").value;
  const ha = form === "full" ? 1 : form === "stub" ? 0.8 : num("ha");
  const hf = form === "full" ? 1.25 : form === "stub" ? 1.0 : num("hf");
  const mode = g("mode").value;
  let aType = g("aType").value; if (mode === "mesh") aType = "external";
  const bore = g("bore").value === "custom" ? num("boreCustom") : parseFloat(g("bore").value);
  const keyAutoOn = sfx => basicMode || g("keyAuto" + sfx).checked;
  return {
    unit, m, dp: dpVal, alpha: parseFloat(g("alpha").value), form, ha, hf, rho: num("rho"),
    mode, aType, z1: Math.round(num("z1")), x1: aType === "internal" ? 0 : num("x1"), b1: num("b1"), trunc1: num("trunc1"), wallA: num("wallA"),
    bType: g("bType").value, z2: Math.round(num("z2")), x2: g("bType").value === "internal" ? 0 : num("x2"), b2: num("b2"), boreB: parseFloat(g("boreB").value), webB: g("webB").checked, wallB: num("wallB"),
    beta: num("beta"), hand: g("hand").value, herring: g("herring").checked && num("beta") > 0, slices: Math.round(num("slices")),
    bore, boreShape: g("boreShape").value, flat: num("flat"), keyAuto: keyAutoOn(""), keyW: num("keyW"), keyT2: num("keyT2"),
    boreShapeB: g("boreShapeB").value, flatB: num("flatB"), keyAutoB: keyAutoOn("B"), keyWB: num("keyWB"), keyT2B: num("keyT2B"),
    boreComp: num("boreComp"), hub: g("hub").checked, hubD: num("hubD"), hubL: num("hubL"), screw: parseFloat(g("screw").value), web: g("web").value, webT: num("webT"), holes: Math.round(num("holes")),
    j: num("j"), cdAdj: num("cdAdj"), chamB: num("chamB"), chamT: num("chamT"), res: Math.round(num("res")),
    nozzle: parseFloat(g("nozzle").value),
  };
}

/* ============================================================
   MODEL: build A (and B), mesh calc, metrics
   ============================================================ */
/* Shaped bores. DIN 6885-1 parallel keys: shaft range -> key b and hub depth t2. */
const DIN_KEYS = [[6, 8, 2, 1.0], [8, 10, 3, 1.4], [10, 12, 4, 1.8], [12, 17, 5, 2.3], [17, 22, 6, 2.8], [22, 30, 8, 3.3]];
function dinKey(d) { const r = DIN_KEYS.find(([lo, hi]) => d > lo && d <= hi); return r ? { b: r[2], t2: r[3] } : null; }
function defaultFlat(d, kind) { return +(kind === "dd" ? d - 1 : d - 0.5).toFixed(2); }
function resolveShape(kind, d, F, auto, b, t2) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  if (kind === "d") return { kind, F: clamp(+F || defaultFlat(d, kind), 0.55 * d, d - 0.1) };
  if (kind === "dd") return { kind, F: clamp(+F || defaultFlat(d, kind), 0.5 * d, d - 0.2) };
  if (kind === "key") {
    const din = auto ? dinKey(d) : null;
    const k = din || { b: +b || 1, t2: +t2 || 0.5 };
    return { kind, b: clamp(k.b, 0.5, 0.6 * d), t2: clamp(k.t2, 0.3, 0.45 * d), din: !!din };
  }
  return { kind: "round" };
}
function shapeOf(P, key) {
  return key === "A" ? resolveShape(P.boreShape, P.bore, P.flat, P.keyAuto, P.keyW, P.keyT2)
                     : resolveShape(P.boreShapeB, P.boreB, P.flatB, P.keyAutoB, P.keyWB, P.keyT2B);
}
function shapeTag(sh) {
  const n = v => +(+v).toFixed(2);
  return sh.kind === "d" ? `D${n(sh.F)}` : sh.kind === "dd" ? `DD${n(sh.F)}` : sh.kind === "key" ? `K${n(sh.b)}x${n(sh.t2)}` : "";
}
function resFor(flank) { return { tip: 3, fillet: Math.max(6, Math.round(flank * 0.6)), flank, land: 3, seam: 3 }; }
function gearSpecs(P, sys, mc) {
  const k = mc ? mc.k : 0;
  const common = { j: P.j, chamB: P.chamB, chamT: P.chamT, hand: P.hand, herring: P.herring, slices: P.slices };
  const A = P.aType === "internal"
    ? Object.assign({ internal: true, z: P.z1, b: P.b1, wall: P.wallA }, common)
    : Object.assign({ internal: false, z: P.z1, x: P.x1, b: P.b1, trunc: P.trunc1 * P.m, k, bore: P.bore, boreComp: P.boreComp, shape: shapeOf(P, "A"),
        hub: { on: P.hub, D: P.hubD, L: P.hubL, screw: P.screw }, web: { on: P.web === "web", t: P.webT, n: P.holes } }, common);
  let B = null;
  if (P.mode === "mesh") {
    const handB = P.bType === "internal" ? P.hand : (P.hand === "R" ? "L" : "R");
    B = P.bType === "internal"
      ? Object.assign({}, common, { internal: true, z: P.z2, b: P.b2, wall: P.wallB, hand: handB })
      : Object.assign({}, common, { internal: false, z: P.z2, x: P.x2, b: P.b2, trunc: 0, k, bore: P.boreB, boreComp: P.boreComp, shape: shapeOf(P, "B"),
          hub: { on: false }, web: { on: P.webB, t: P.webT, n: P.holes }, hand: handB });
  }
  return { A, B };
}
function buildOne(sys, spec, flank) {
  const res = resFor(flank);
  return spec.internal ? GearCore.buildInternal(sys, spec, res) : GearCore.buildExternal(sys, spec, res);
}
function previewFlank(P, spec, sys) {
  if (!spec) return P.res;
  let slicesEst = 1;
  if (P.beta > 0) { const R = spec.z * sys.mt / 2; const tw = Math.abs(Math.tan(sys.beta) / R * (P.herring ? spec.b / 2 : spec.b)) * 180 / Math.PI; slicesEst = P.slices > 0 ? P.slices : Math.min(64, Math.max(4, Math.ceil(tw / 3))); }
  const layers = slicesEst + 3;
  const perTooth = (flank) => 2 * (3 + Math.round(flank * 0.6) + flank * 1.3) + 3;
  let f = P.res;
  while (f > 6 && spec.z * perTooth(f) * layers * 2 > 36000) f -= 2;
  return f;
}
function measure(sys, spec, g) {
  const z = spec.z, mn = sys.mn, R = z * sys.mt / 2;
  if (spec.internal) {
    const d = r => GearCore.spaceHalfAngle(g.H, r);
    const tipR = g.rMin + 0.002, rootR = g.rMajor - 0.25 * mn;
    const tip = (d(tipR) ?? 0) * 2 * tipR, root = (d(rootR) ?? 0) * 2 * rootR, pitchT = (d(R) ?? 0) * 2 * R;
    return { pitchD: 2 * R, outD: 2 * g.rMin, rootD: 2 * g.rMajor, baseD: 2 * g.rb, tip, root, pitchT, ra: g.rMin, rb: g.rb, ringOD: 2 * g.Rout };
  }
  const d = r => GearCore.spaceHalfAngle(g.H, r);
  const tip = g.pointed ? 0 : Math.max(0, GearCore.thicknessAt(sys, z, spec.x, spec.j, g.ra));
  const rootR = g.rf + 0.25 * mn, dr = d(rootR);
  const root = dr == null ? 0 : rootR * (TAU / z - 2 * dr);
  const dp = d(R); const pitchT = dp == null ? 0 : R * (TAU / z - 2 * dp);
  return { pitchD: 2 * R, outD: 2 * g.ra, rootD: 2 * g.rf, baseD: 2 * g.rb, tip, root, pitchT, ra: g.ra, rb: g.rb };
}
function model(P, full) {
  const sys = GearCore.toothSystem({ m: P.m, alpha: P.alpha, beta: P.beta, ha: P.ha, hf: P.hf, rho: P.rho });
  const out = { P, sys, errors: [] };
  let mc = null;
  if (P.mode === "mesh") {
    const internal = P.bType === "internal";
    if (internal && P.z2 - P.z1 < 2) out.errors.push({ code: "ringSmall" });
    else mc = GearCore.meshCalc(sys, P.z1, P.x1, P.z2, P.x2, internal);
  }
  out.mc = mc;
  const specs = gearSpecs(P, sys, mc);
  out.specs = specs;
  for (const key of ["A", "B"]) {
    const spec = specs[key]; if (!spec) continue;
    const flank = full ? P.res : previewFlank(P, spec, sys);
    try { out[key] = buildOne(sys, spec, flank); out[key + "m"] = measure(sys, spec, out[key]); }
    catch (e) { out.errors.push({ code: e.code || "degenerate", gear: key }); }
  }
  if (mc && out.A && out.B) {
    const internal = P.bType === "internal";
    out.eps = GearCore.contactRatio(sys, out.Am.ra, out.Am.rb, out.Bm.ra, out.Bm.rb, mc.aw, mc.alphaW, internal);
    out.epsB = P.beta > 0 ? Math.min(P.b1, P.b2) * Math.sin(sys.beta) / (Math.PI * sys.mn) : 0;
  }
  return out;
}

/* ============================================================
   CHECKS -> tiles + single worst note
   ============================================================ */
function linesOf(v, P) { return v / P.nozzle; }
function checks(o) {
  const P = o.P, minL = MIN_ROOT_LINES, sys = o.sys, notes = [];
  const add = (pri, cls, text) => notes.push({ pri, cls, text });
  const names = { A: P.mode === "mesh" ? "Pinion" : "Gear", B: "Gear B" };
  for (const e of o.errors) {
    if (e.code === "bore") add(4, "bad", `${names[e.gear]}: bore is too big for this gear -- no wall left under the teeth. Pick a smaller bore or more teeth.`);
    else if (e.code === "ringSmall") add(3, "bad", "Ring needs more teeth than the pinion -- raise Gear B's tooth count.");
    else add(1, "bad", `${names[e.gear]}: these settings don't leave a usable tooth. Reduce profile shift or truncation.`);
  }
  for (const key of ["A", "B"]) {
    const g = o[key], m = o[key + "m"], spec = o.specs[key]; if (!g) continue;
    const nm = names[key];
    if (g.pointed) add(1, "bad", `${nm}: tooth comes to a point before the tip circle, so reduce profile shift or add tip truncation.`);
    if (linesOf(m.pitchT, P) < 1) add(5, "bad", `${nm}: teeth are thinner than your ${P.nozzle} mm nozzle can print. Use a bigger module or a finer nozzle.`);
    if (!spec.internal) {
      const wall = g.rIn - g.rBore;
      if (wall < minL * P.nozzle) add(4, "bad", `${nm}: only ${wall.toFixed(2)} mm of plastic between the bore and the tooth roots -- the gear will split. Pick a smaller bore or more teeth.`);
      if (spec.x < GearCore.xMin(sys, spec.z) - 0.005) add(6, "warn", `${nm}: ${spec.z} teeth at x = ${spec.x.toFixed(2)} will undercut, weakening the root. Try Auto (x ≈ ${(Math.ceil(GearCore.xMin(sys, spec.z) * 100) / 100).toFixed(2)}).`);
      if (g.hubDropped === "bore") add(9, "warn", `${nm}: hub Ø is too small for the ${spec.shape && spec.shape.kind === "key" ? "keyway" : "bore"} -- hub left off. Make the hub at least ${(2 * g.rBoreMax + 1.2).toFixed(1)} mm.`);
      else if (g.hubDropped) add(9, "warn", `${nm}: no room for a hub inside the tooth roots -- hub left off. Use a smaller bore or more teeth.`);
      else if (g.hubClamped) add(11, "warn", `${nm}: hub Ø limited to ${(2 * g.rHub).toFixed(1)} mm so it stays inside the tooth roots.`);
      const sh = spec.shape || { kind: "round" };
      if (sh.kind === "key") {
        const body = g.webInfo ? g.webInfo.core : g.rIn;
        const outer = g.rHub ? Math.min(g.rHub, body) : body, where = g.rHub && g.rHub <= body ? "hub" : "tooth roots";
        const wl = (outer - g.rBoreMax) / P.nozzle;
        if (wl < 1) add(4, "bad", `${nm}: the keyway almost breaks through the ${where}. Use a smaller key, a bigger hub, or a D bore.`);
        else if (wl < minL) add(9, "warn", `${nm}: only ${wl.toFixed(1)} lines of plastic outside the keyway -- it may split under load. Widen the hub or use a D bore.`);
        if (spec.bore <= 6) add(12, "warn", `${nm}: DIN keys start at 6 mm shafts; a printed keyway this small won't last. A D bore is stronger here.`);
      }
      if ((sh.kind === "d" || sh.kind === "dd") && g.flatDepth < 0.2) add(10, "warn", `${nm}: a ${g.flatDepth.toFixed(2)} mm flat is shallower than one layer line can resolve -- the gear may still slip. Check your across-flat measurement.`);
      if (g.screwDropped === "flat") add(11, "warn", `${nm}: the set screw is wider than the flat, so it was left out. Pick M1.6, or measure a deeper flat.`);
      if (g.screwDropped === "key") add(11, "warn", `${nm}: the set screw would run into the keyway on this small bore, so it was left out. Pick a smaller screw.`);
      if (spec.hub && spec.hub.on && spec.hub.screw > 0 && !g.screw && !g.hubDropped && !g.screwDropped) add(11, "warn", `${nm}: hub is too short for that set screw -- lengthen it to at least ${(spec.hub.screw + 1.2).toFixed(1)} mm.`);
      if (spec.web && spec.web.on && !g.webInfo) add(12, "warn", `${nm}: too small for a web -- printed solid. Webs need root Ø ≥ 30 mm and room between hub and rim.`);
    }
    const rootL = linesOf(m.root, P);
    if (!g.pointed && m.tip < 0.25 * sys.mn) add(9, "warn", `${nm}: tip land is only ${m.tip.toFixed(2)} mm -- the tips are nearly pointed and will print ragged. Add a little tip truncation or use less profile shift.`);
    if (rootL < minL) add(9, "warn", `${nm}: root is only ${rootL.toFixed(1)} nozzle lines thick -- raise the module or add positive profile shift.`);
  }
  if (o.mc && o.A && o.B) {
    if (o.eps < 1) add(2, "bad", `Contact ratio ${o.eps.toFixed(2)} means teeth lose contact before the next pair engages, which makes the mesh knock. Add teeth or reduce profile shift / truncation.`);
    else if (o.eps < 1.2) add(10, "warn", `Contact ratio ${o.eps.toFixed(2)} is low -- the mesh will run rough. More teeth or a smaller pressure angle help.`);
    if (P.bType === "internal") { const lim = P.alpha < 20 ? 12 : 10; if (P.z2 - P.z1 < lim) add(3, "bad", `Ring and pinion are too close in tooth count (${P.z2 - P.z1} apart), so the tips will interfere. Keep them at least ${lim} apart.`); }
  }
  if (P.beta > 30) add(10, "warn", "High helix angle means lots of axial thrust. Make sure both gears are held against end-float.");
  notes.sort((a, b) => a.pri - b.pri);
  // v0.31.0 (Unslop spec D1, D2): with nothing to flag the note is the part summary; "print chamfered face down" is in
  // the purpose line and the Export tip
  const kind = P.beta > 0 ? (P.herring ? "herringbone" : "helical") : "spur", mod = `m${+(+P.m).toFixed(3)}`;
  return notes[0] || { cls: "", text: P.mode === "mesh"
    ? dockNote(["Mesh pair", kind, `${P.z1}T / ${P.z2}T`, mod, o.mc ? `centre ${(o.mc.aw + (+P.cdAdj || 0)).toFixed(2)} mm` : ""])
    : dockNote([P.aType === "internal" ? "Ring gear" : "Gear", kind, `${P.z1}T`, mod]) };
}

/* ============================================================
   UI STATE / VISIBILITY
   ============================================================ */
function show(id, on) { $(id).classList.toggle("hide", !on); }
function enable(id, on) { const el = $(id); el.disabled = !on; const row = el.closest(".row"); if (row) row.classList.toggle("off", !on); }
function syncUI(P) {
  show("rowM", P.unit === "mod"); show("rowDP", P.unit === "dp"); show("dpCustom", $("dp").value === "custom");
  enable("ha", P.form === "custom"); enable("hf", P.form === "custom");
  const mesh = P.mode === "mesh";
  [...$("pairSw").children].forEach(b => b.classList.toggle("active", b.dataset.v === P.mode));
  show("fsB", mesh); show("rowAType", !mesh); show("focusSw", mesh); show("dlBoth", mesh); show("dlBothStep", mesh); show("legendKey", mesh);
  show("rowCd", mesh);
  $("legA").textContent = mesh ? "Gear A · pinion" : "Gear";
  const aInt = P.aType === "internal";
  show("rowX1", !aInt); show("rowTrunc1", !aInt); show("rowWallA", aInt); show("fsHub", !aInt || mesh);
  const bInt = P.bType === "internal";
  show("rowX2", !bInt); show("rowBoreB", !bInt); show("rowWebB", !bInt); show("rowWallB", bInt);
  $("legHub").textContent = mesh ? "Hub & bore · pinion" : "Hub & bore";
  show("boreCustom", $("bore").value === "custom");
  const hel = P.beta > 0;
  enable("hand", hel && !P.herring); enable("herring", hel); enable("slices", hel);
  $("handHint").textContent = mesh && hel && !P.herring ? (bInt ? "Ring gets the same hand as the pinion." : `Gear B gets the opposite hand (${P.hand === "R" ? "left" : "right"}).`) : "";
  show("handHint", !!$("handHint").textContent);
  enable("hubD", P.hub); enable("hubL", P.hub); enable("screw", P.hub);
  syncShapeUI(P, "", P.bore, P.boreShape, true);
  syncShapeUI(P, "B", P.boreB, P.boreShapeB, mesh && !bInt);
  const webOn = P.web === "web" || (mesh && P.webB);
  enable("webT", webOn); enable("holes", webOn);
  [...$("focusSw").children].forEach(b => b.classList.toggle("active", b.dataset.v === focus));
  $("animBtn").textContent = animOn ? "Stop" : "Animate";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  $("animBtn").disabled = reduced; show("animBtn", mesh); if (!mesh && animOn) { animOn = false; }
  $("autoX1").disabled = aInt;
  for (const id in FMT) { const s = $(id + "V"); if (s) s.textContent = FMT[id]($(id).value); }
}

function syncShapeUI(P, sfx, d, kind, visible) {
  [...$("boreShape" + sfx + "Sw").children].forEach(b => b.classList.toggle("active", b.dataset.v === kind));
  show("rowShape" + sfx, visible);
  show("rowFlat" + sfx, visible && (kind === "d" || kind === "dd"));
  show("rowKey" + sfx, visible && kind === "key");
  if (kind === "d" || kind === "dd") {
    const sh = resolveShape(kind, d, +$("flat" + sfx).value), dep = kind === "dd" ? (d - sh.F) / 2 : d - sh.F;
    $("flat" + sfx + "Hint").textContent = kind === "dd" ? `${dep.toFixed(2)}/side` : `${dep.toFixed(2)} deep`;
  }
  if (kind === "key") {
    const din = dinKey(d), auto = basicMode || $("keyAuto" + sfx).checked;
    if (auto && din) { $("keyW" + sfx).value = din.b; $("keyT2" + sfx).value = din.t2; }
    const lock = auto && !!din;
    $("keyW" + sfx).disabled = lock; $("keyT2" + sfx).disabled = lock;
  }
}

/* ============================================================
   UPDATE
   ============================================================ */
let current = null;
function setTile(id, val, unit, cls, label) {
  const el = $(id); el.className = "m" + (cls ? " " + cls : "");
  el.querySelector(".v").firstElementChild.textContent = val;
  if (unit !== undefined) el.querySelector(".u").textContent = unit;
  if (label) el.querySelector(".k").textContent = label;
}
function setNote(cls, text, sticky) { const n = $("note"); n.className = cls || ""; n.textContent = text; stickyNote = !!sticky; }
function update() {
  const P = readP();
  syncUI(P);
  const o = model(P, false);
  current = o;
  const mesh = P.mode === "mesh";
  if (mesh && focus === "B" && !o.B) focus = "A";
  if (!mesh) focus = "A";
  const fk = focus, g = o[fk], m = o[fk + "m"], spec = o.specs[fk];
  const minL = MIN_ROOT_LINES;
  if (g) {
    const f2 = v => v.toFixed(2), f3 = v => v.toFixed(3);
    setTile("tPitch", f3(m.pitchD), "mm");
    setTile("tOut", f3(m.outD), "mm", "", spec.internal ? "Tip Ø (minor)" : "Outside Ø");
    setTile("tRoot", f3(m.rootD), "mm", "", spec.internal ? "Root Ø (major)" : "Root Ø");
    setTile("tBase", f3(m.baseD), "mm");
    const tipL = linesOf(m.tip, P), rootL = linesOf(m.root, P);
    setTile("tTip", g.pointed ? "0" : f2(m.tip), "mm · " + tipL.toFixed(1) + "×", g.pointed ? "bad" : m.tip < 0.25 * o.sys.mn ? "warn" : "");
    setTile("tRootT", f2(m.root), "mm", rootL /* v0.27.0 (D8): in mm; the warning still counts nozzle lines */ < 1 ? "bad" : rootL < minL ? "warn" : "");
    setTile("tTri", (g.M.T.length / 3).toLocaleString(), "");
  } else {
    ["tPitch", "tOut", "tRoot", "tBase", "tTip", "tRootT", "tTri"].forEach(id => setTile(id, "—", undefined, ""));
  }
  show("tBase", !mesh); show("tTri", !mesh); show("tRatio", mesh); show("tCd", mesh); show("tEps", mesh);
  if (mesh) {
    if (o.mc) {
      setTile("tRatio", o.mc.ratio.toFixed(2), ": 1");
      setTile("tCd", (o.mc.aw + P.cdAdj).toFixed(3), "mm");
    } else { setTile("tRatio", "—"); setTile("tCd", "—"); }
    if (o.eps != null) setTile("tEps", o.eps.toFixed(2), o.epsB ? " + " + o.epsB.toFixed(2) + " overlap" : "", o.eps < 1 ? "bad" : o.eps < 1.2 ? "warn" : "");
    else setTile("tEps", "—", "");
  }
  const note = checks(o);
  if (!stickyNote) setNote(note.cls, note.text); else stickyNote = false;
  // HUD
  const kind = (spec && spec.internal) || (mesh && P.bType === "internal") ? "ring" : (P.beta > 0 ? (P.herring ? "herringbone" : "helical") : "spur");
  $("hudtype").textContent = mesh ? `${kind} ${P.z1}:${P.z2}` : `${kind} ${P.z1}T`;
  $("planlbl").textContent = mesh ? "Plan view, mesh zone" : "Plan view, tooth profile";
  $("dl").disabled = !g; $("dlStep").disabled = !g;
  const pairOK = mesh && !!o.mc && !!o.A && !!o.B;
  $("dlBoth").disabled = !pairOK; $("dlBothStep").disabled = !pairOK;
  if (g) lastGood = o;
  pushScene(o);
  drawPlan();
  secSummaries(P);
  syncSecAll();
}

/* ============================================================
   VIEWPORT -- v0.11.0 (fold-in): the shared viewport replaces the standalone's own canvas renderer. The gears are placed
   as the standalone placed them (the pinion at the origin, Gear B at the centre distance, both turned to mesh); the 3D
   view stands still, and Animate turns the pair in the plan view.
   ============================================================ */
let dirty = false, fitKey = "";
function placement(o) {
  const P = o.P, pl = { A: { tx: 0, ty: 0, rot: -Math.PI / 2, dir: 1 } };
  if (P.mode === "mesh" && o.mc && o.B) {
    const a = o.mc.aw + P.cdAdj;
    if (P.bType === "internal") pl.B = { tx: -a, ty: 0, rot: -Math.PI / 2, dir: P.z1 / P.z2 };
    else pl.B = { tx: a, ty: 0, rot: Math.PI / 2 - Math.PI / P.z2, dir: -P.z1 / P.z2 };
  }
  return pl;
}
function turned(pos, it) { // the standalone turned and moved each gear as it drew it; here the soup is turned once
  if (!it.rot && !it.tx && !it.ty) return pos;
  const c = Math.cos(it.rot), s = Math.sin(it.rot), out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1]; out[i] = c * x - s * y + it.tx; out[i + 1] = s * x + c * y + it.ty; out[i + 2] = pos[i + 2]; }
  return out;
}
function pushScene(o) {
  const pl = placement(o), single = o.P.mode !== "mesh", list = [];
  if (o.A) list.push({ pos: turned(o.A.M.positions(), Object.assign({}, pl.A, { rot: single ? 0 : pl.A.rot })), color: 0xE9A13B, part: "gearA" });
  if (o.B && pl.B) list.push({ pos: turned(o.B.M.positions(), pl.B), color: 0x35A7E0, part: "gearB" });
  const key = o.P.mode + "|" + (o.A ? Math.round(Math.log2(Math.max(1, o.A.Rout || o.A.ra || 5)) * 3) : 0) + "|" + (o.B ? Math.round(Math.log2(Math.max(1, o.B.Rout || o.B.ra || 5)) * 3) : 0);
  if (key !== fitKey) { fitKey = key; K.refit(); }
  K.show(list);
}
function animLoop() { if (!animOn) return; animA += 0.012; drawPlan(); requestAnimationFrame(animLoop); } // v0.11.0: the plan view turns the pair

/* ============================================================
   PLAN VIEW -- profile with reference circles; in mesh mode a
   zoom on the mesh zone with the line of action and contact path
   ============================================================ */
function drawPlan() {
  const cv = $("planc"), x = cv.getContext("2d"), W = cv.width, H = cv.height;
  x.clearRect(0, 0, W, H);
  const o = current; if (!o) return;
  const P = o.P, mesh = P.mode === "mesh" && o.mc && o.A && o.B;
  const pl = placement(o);
  let cx0, cy0, k;
  if (!mesh) {
    const g = o.A; if (!g) return;
    const R = g.Rout || g.ra; k = (W / 2 - 10) / R; cx0 = 0; cy0 = 0;
  } else {
    const a = o.mc.aw + P.cdAdj, internal = P.bType === "internal";
    const rw1 = internal ? o.mc.aw * P.z1 / (P.z2 - P.z1) : o.mc.aw * P.z1 / (P.z1 + P.z2);
    cx0 = rw1; cy0 = 0; k = (W / 2) / (3.4 * o.sys.mt * 1.6); void a;
  }
  const X = p => W / 2 + (p[0] - cx0) * k, Y = p => H / 2 - (p[1] - cy0) * k;
  const circle = (c, r, style, dash) => { x.beginPath(); x.setLineDash(dash || []); x.strokeStyle = style; x.lineWidth = 1.2; x.arc(X(c), Y(c), Math.max(0.5, r * k), 0, TAU); x.stroke(); x.setLineDash([]); };
  const drawGear = (key, fill, stroke) => {
    const g = o[key], it = pl[key]; if (!g || !it) return;
    const ang = (mesh ? it.rot : 0) + (animOn && mesh ? animA * (key === "A" ? 1 : it.dir) : 0);
    const cr = Math.cos(ang), sr = Math.sin(ang);
    const tf = p => [cr * p[0] - sr * p[1] + it.tx, sr * p[0] + cr * p[1] + it.ty];
    x.beginPath();
    const pts = g.O.pts;
    if (g.Rout) { const c = [it.tx, it.ty]; x.arc(X(c), Y(c), g.Rout * k, 0, TAU, false); x.closePath(); }
    pts.forEach((p, i) => { const q = tf(p); if (i) x.lineTo(X(q), Y(q)); else x.moveTo(X(q), Y(q)); }); x.closePath();
    if (!g.Rout && g.borePoly) { g.borePoly.forEach((p, i) => { const q = tf(p); if (i) x.lineTo(X(q), Y(q)); else x.moveTo(X(q), Y(q)); }); x.closePath(); }
    x.fillStyle = fill; x.fill("evenodd"); x.strokeStyle = stroke; x.lineWidth = 1.4; x.stroke();
    const m = o[key + "m"], c = [it.tx, it.ty];
    circle(c, m.pitchD / 2, "rgba(53,167,224,.85)", [5, 4]);
    circle(c, m.baseD / 2, "rgba(122,146,158,.7)", [2, 3]);
    circle(c, m.rootD / 2, "rgba(34,50,60,1)");
    circle(c, m.outD / 2, "rgba(34,50,60,1)");
  };
  drawGear("A", "rgba(233,161,59,.18)", "#E9A13B");
  if (mesh) {
    drawGear("B", "rgba(53,167,224,.16)", "#35A7E0");
    // line of action + contact path
    const internal = P.bType === "internal", aw = o.mc.alphaW;
    const pp = [cx0, 0], u = [Math.sin(aw), Math.cos(aw)];
    const cA = [0, 0], cB = [pl.B.tx, pl.B.ty];
    const hit = (c, r) => { const dx = pp[0] - c[0], dy = pp[1] - c[1]; const b = dx * u[0] + dy * u[1], cc = dx * dx + dy * dy - r * r, disc = b * b - cc; if (disc < 0) return null; const s = Math.sqrt(disc); return [-b - s, -b + s]; };
    const tA = hit(cA, o.Am.ra), tB = hit(cB, o.Bm.ra);
    const footA = -(pp[0] - cA[0]) * u[0] - (pp[1] - cA[1]) * u[1], footB = -(pp[0] - cB[0]) * u[0] - (pp[1] - cB[1]) * u[1];
    const L = 3.4 * o.sys.mt * 1.6;
    const lo = -L, hi = L;
    x.setLineDash([3, 3]); x.strokeStyle = "rgba(122,146,158,.8)"; x.lineWidth = 1;
    x.beginPath(); x.moveTo(X([pp[0] + lo * u[0], pp[1] + lo * u[1]]), Y([pp[0] + lo * u[0], pp[1] + lo * u[1]])); x.lineTo(X([pp[0] + hi * u[0], pp[1] + hi * u[1]]), Y([pp[0] + hi * u[0], pp[1] + hi * u[1]])); x.stroke(); x.setLineDash([]);
    if (tA && tB) {
      let s0, s1;
      if (!internal) { s0 = Math.max(Math.min(footA, footB), tB[0], tA[0]); s1 = Math.min(Math.max(footA, footB), tA[1], tB[1]); }
      else { s0 = Math.max(tA[0], Math.min(footA, footB)); s1 = Math.min(tA[1], Math.max(footA, footB)); }
      if (s1 > s0) {
        x.strokeStyle = "#DEE9EF"; x.lineWidth = 2.6; x.beginPath();
        x.moveTo(X([pp[0] + s0 * u[0], pp[1] + s0 * u[1]]), Y([pp[0] + s0 * u[0], pp[1] + s0 * u[1]]));
        x.lineTo(X([pp[0] + s1 * u[0], pp[1] + s1 * u[1]]), Y([pp[0] + s1 * u[0], pp[1] + s1 * u[1]])); x.stroke();
      }
    }
    x.fillStyle = "#DEE9EF"; x.beginPath(); x.arc(X(pp), Y(pp), 2.5, 0, TAU); x.fill();
  }
}

/* ============================================================
   EXPORT
   A page opened directly downloads through a plain anchor. A page
   FRAMED inside the claude.ai viewer can have that blocked, so there
   we go through the platform's downloads capability. .stl/.step
   aren't on its allowlist, so those saves get a .txt suffix and the
   note explains the one-step rename.
   ============================================================ */
// v0.11.0 (fold-in): downloads go through the tab (its tag leads every file name)
async function saveFile(name, data, mime, quiet) { void quiet; K.download(data, name, mime); return "anchor"; }
function fileName(P, key) {
  const spec = key === "A" ? { z: P.z1, x: P.x1, b: P.b1, internal: P.aType === "internal", bore: P.bore } : { z: P.z2, x: P.x2, b: P.b2, internal: P.bType === "internal", bore: P.boreB };
  const tag = spec.internal ? "" : shapeTag(shapeOf(P, key));
  const pitch = P.unit === "dp" ? `${+P.dp.toFixed(2)}P` : `m${+P.m.toFixed(3)}`;
  let n = `gear_${pitch}_z${spec.z}` + (spec.internal ? "" : `_x${+spec.x.toFixed(2)}`) + `_b${+spec.b.toFixed(2)}` + (spec.internal ? "" : `_bore${+spec.bore.toFixed(3)}${tag}`);
  if (P.beta > 0) n += P.herring ? `_hb${P.beta}` : `_hel${P.beta}${key === "A" || P.bType === "internal" ? P.hand : (P.hand === "R" ? "L" : "R")}`;
  if (spec.internal) n += "_int";
  return K.name(n); // v0.11.0: the tab's tag leads the standalone's name
}
const pairLabel = (P, key) => key === "A" ? "pinion" : (P.bType === "internal" ? "ring" : "gear");
const pause = ms => new Promise(r => setTimeout(r, ms));
function checkedGear(o, key) {
  const g = o[key];
  const who = o.P.mode === "mesh" ? `the ${pairLabel(o.P, key)}` : "the gear";
  if (!g) { setNote("bad", `Export stopped: ${who} didn't build. Check the red note above.`, true); return null; }
  const mf = GearCore.checkManifold(g.M);
  if (!mf.ok) { setNote("bad", `Export stopped: ${who} has ${mf.badEdges} open edges. Change a setting slightly and try again -- and please report the settings (Copy link).`, true); return null; }
  return g;
}
function fullGear(key) {
  const o = model(readP(), true);
  const g = checkedGear(o, key);
  return g ? { o, g } : null;
}
async function exportSTL(key) {
  const r = fullGear(key); if (!r) return;
  const P = r.o.P, name = fileName(P, key);
  await saveFile(name + ".stl", K.stl(r.g.M.positions(), name + ".stl"), "model/stl"); // v0.11.0: the shared STL writer
}
async function exportSTEP(key) {
  setNote("", "Building STEP…", true);
  await new Promise(r => setTimeout(r, 30));
  const r = fullGear(key); if (!r) return;
  const P = r.o.P, name = fileName(P, key);
  const st = GearCore.buildSTEP(r.g.M, name);
  if (st.badEdgeUse) { setNote("bad", "Export stopped: STEP topology check failed. Please report the settings (Copy link).", true); return; }
  await saveFile(name + ".step", st.text, "application/step");
}
$("dl").addEventListener("click", () => exportSTL(current && current.P.mode === "mesh" ? focus : "A"));
$("dlStep").addEventListener("click", () => exportSTEP(current && current.P.mode === "mesh" ? focus : "A"));
/* Mesh pair: both gears, one full-resolution model build, two separate files.
   Both are built and checked before either is saved, so a failure never
   leaves half a pair. */
let exporting = false;
async function exportBoth(fmt) {
  if (exporting) return;
  exporting = true;
  const btns = ["dl", "dlStep", "dlBoth", "dlBothStep"].map($);
  const was = btns.map(b => b.disabled);
  btns.forEach(b => { b.disabled = true; });
  try {
    setNote("", "Building both gears…", true);
    await pause(30);
    const o = model(readP(), true), P = o.P;
    if (P.mode !== "mesh") { setNote("bad", "Export stopped: switch to Mesh pair first.", true); return; }
    if (!o.mc) { setNote("bad", "Export stopped: these two gears don't mesh -- fix the red note first.", true); return; }
    let names = { A: fileName(P, "A"), B: fileName(P, "B") };
    if (names.A === names.B) names = { A: names.A + "_A", B: names.B + "_B" };
    const ext = fmt === "step" ? ".step" : ".stl", FMTN = fmt === "step" ? "STEP" : "STL";
    const files = [];
    for (const [i, key] of ["A", "B"].entries()) {
      setNote("", `Building ${FMTN} ${i + 1} of 2 (${pairLabel(P, key)})…`, true);
      await pause(30);
      const g = checkedGear(o, key); if (!g) return;
      if (fmt === "step") {
        const st = GearCore.buildSTEP(g.M, names[key]);
        if (st.badEdgeUse) { setNote("bad", `Export stopped: STEP topology check failed on the ${pairLabel(P, key)}. Please report the settings (Copy link).`, true); return; }
        files.push({ name: names[key] + ext, data: st.text, mime: "application/step" });
      } else {
        files.push({ name: names[key] + ext, data: K.stl(g.M.positions(), names[key] + ext), mime: "model/stl" }); // v0.11.0
      }
    }
    let how;
    for (const [i, f] of files.entries()) {
      if (i) await pause(400);
      how = await saveFile(f.name, f.data, f.mime, true);
      if (!how) return;
    }
    const cd = (o.mc.aw + P.cdAdj).toFixed(3);
    const list = files.map(f => f.name + (how === "txt" ? ".txt" : "")).join(" and ");
    setNote("", `Saved ${list}. Centre distance ${cd} mm.` + (how === "txt" ? ' Drop the ".txt" from both filenames before opening them.' : ""), true);
  } finally {
    btns.forEach((b, i) => { b.disabled = was[i]; });
    exporting = false;
  }
}
$("dlBoth").addEventListener("click", () => exportBoth("stl"));
$("dlBothStep").addEventListener("click", () => exportBoth("step"));

/* ============================================================
   WIRING
   ============================================================ */
function initPresets() {
  const s = $("preset");
  s.innerHTML = `<option value="-1">Custom</option>` + PRESETS.map((p, i) => `<option value="${i}">${p.name}</option>`).join("");
  s.addEventListener("change", () => { const i = +s.value; if (i >= 0) applyPreset(PRESETS[i]); });
}
function applyValues(vals) {
  for (const id of IDS) {
    if (!(id in vals)) continue;
    const el = $(id);
    if (CHECKS.has(id)) el.checked = !!vals[id]; else el.value = vals[id];
  }
  $("z1N").value = $("z1").value; $("z2N").value = $("z2").value;
}
function applyPreset(p) {
  tagLegacy = { material: PRESET_MAT[PRESETS.indexOf(p)] || "PETG", infill: "40" }; // v0.24.0
  applyValues(Object.assign({}, DEFAULTS, p.set));
  settleFlats(p.set);
  $("presetDesc").textContent = p.desc;
  focus = "A"; fitKey = ""; update(); K.persist();
}
function settleFlats(set) {
  flatTouched[""] = "flat" in set; flatTouched.B = "flatB" in set;
  syncFlatDefault(""); syncFlatDefault("B");
}
function markCustom() { if ($("preset").value !== "-1") { $("preset").value = "-1"; $("presetDesc").textContent = "Edited -- pick a preset to start over."; } }
/* Across-flat follows the bore (d - 0.5, or d - 1 for double-D) until the user types their own. */
const flatTouched = { "": false, B: false };
function boreOf(sfx) { return sfx ? parseFloat($("boreB").value) : ($("bore").value === "custom" ? +$("boreCustom").value : parseFloat($("bore").value)); }
function syncFlatDefault(sfx) {
  const kind = $("boreShape" + sfx).value, d = boreOf(sfx);
  if (kind !== "d" && kind !== "dd") return;
  const F = +$("flat" + sfx).value, sh = resolveShape(kind, d, F);
  if (!flatTouched[sfx] || Math.abs(sh.F - F) > 1e-9) $("flat" + sfx).value = flatTouched[sfx] ? sh.F : defaultFlat(d, kind);
}
function preUpdate(id) {
  if (id === "bore" || id === "boreCustom") syncFlatDefault("");
  if (id === "boreB") syncFlatDefault("B");
  if (id === "flat") flatTouched[""] = true;
  if (id === "flatB") flatTouched.B = true;
}
IDS.forEach(id => { const el = $(id); if (!el) return; ["input", "change"].forEach(ev => el.addEventListener(ev, () => { if (id === "z1") $("z1N").value = el.value; if (id === "z2") $("z2N").value = el.value; preUpdate(id); markCustom(); update(); K.persist(); })); });
["", "B"].forEach(sfx => [...$("boreShape" + sfx + "Sw").children].forEach(b => b.addEventListener("click", () => {
  $("boreShape" + sfx).value = b.dataset.v; syncFlatDefault(sfx); markCustom(); update(); K.persist();
})));
$("shaftPreset").addEventListener("change", () => {
  const v = $("shaftPreset").value; if (!v) return;
  const [d, kind, F] = v.split("|");
  const opt = [...$("bore").options].find(o => o.value === d);
  if (opt) $("bore").value = d; else { $("bore").value = "custom"; $("boreCustom").value = d; }
  $("boreShape").value = kind;
  if (F) { $("flat").value = F; flatTouched[""] = true; } else { flatTouched[""] = false; syncFlatDefault(""); }
  if (kind === "key") $("keyAuto").checked = true;
  $("shaftPreset").value = "";
  markCustom(); update(); K.persist();
});
[["z1N", "z1"], ["z2N", "z2"]].forEach(([n, r]) => $(n).addEventListener("change", () => { let v = Math.round(+$(n).value); v = Math.max(+$(r).min, Math.min(+$(r).max, v || +$(r).value)); $(n).value = v; $(r).value = v; markCustom(); update(); K.persist(); }));
$("unit").addEventListener("change", () => {
  // keep the tooth size when switching units
  const P = readP();
  if ($("unit").value === "dp") { const dp = 25.4 / +$("m").value; const opts = [24, 32, 48, 64]; const hit = opts.find(o => Math.abs(o - dp) < 0.5); if (hit) $("dp").value = String(hit); else { $("dp").value = "custom"; $("dpCustom").value = Math.round(dp); } }
  else { $("m").value = Math.min(3, Math.max(0.3, Math.round(P.m / 0.05) * 0.05)); }
  update();
});
[...$("pairSw").children].forEach(b => b.addEventListener("click", () => { $("mode").value = b.dataset.v; markCustom(); fitKey = ""; update(); K.persist(); }));
[...$("focusSw").children].forEach(b => b.addEventListener("click", () => { focus = b.dataset.v; update(); K.persist(); }));
$("animBtn").addEventListener("click", () => { animOn = !animOn; if (!animOn) { animA = 0; dirty = true; drawPlan(); } else requestAnimationFrame(animLoop); syncUI(readP()); }); // v0.11.0: the plan view turns
function autoX(zId, xId) {
  const P = readP(); const sys = GearCore.toothSystem({ m: P.m, alpha: P.alpha, beta: P.beta, ha: P.ha, hf: P.hf, rho: P.rho });
  const xm = GearCore.xMin(sys, Math.round(+$(zId).value));
  $(xId).value = Math.max(0, Math.ceil(xm * 100) / 100).toFixed(2);
}
["1", "2"].forEach(n => $("autoX" + n).addEventListener("click", () => { autoX("z" + n, "x" + n); markCustom(); update(); K.persist(); }));
/* v0.66.0 (Gearing_Weight_Tip_Spec.md): a pinion and spur from the Gearing tab, as an external mesh pair. The tooth size, bores and faces stay;
   the profile shifts belong to the old tooth counts, so they go to what Auto gives the new ones */
function receive(o) {
  K.undoable(`Pinion ${o.z1}T and spur ${o.z2}T from Gearing. Profile shift is on Auto for these counts. Tooth size and bores stay as they are here, so match them to your gears.`, () => {
    $("mode").value = "mesh"; $("aType").value = "external"; $("bType").value = "external";
    $("z1").value = $("z1N").value = o.z1; $("z2").value = $("z2N").value = o.z2;
    autoX("z1", "x1"); autoX("z2", "x2"); $("cdAdj").value = 0; markCustom(); fitKey = ""; update();
  });
  K.persist();
}
function doReset() { K.undoable(`Reset the gear to the fresh page's (${PRESETS[0].name}).`, () => { // v0.11.0: Reset with Undo
  tagLegacy = { material: PRESET_MAT[0], infill: "40" }; // v0.24.0
  applyValues(Object.assign({}, DEFAULTS, PRESETS[0].set)); settleFlats(PRESETS[0].set); $("preset").value = "0"; $("presetDesc").textContent = PRESETS[0].desc; focus = "A"; animOn = false; fitKey = ""; }); update(); K.persist(); }
$("reset").addEventListener("click", doReset);
// converters
$("cvMM").addEventListener("input", () => { $("cvIN").value = (+$("cvMM").value / 25.4).toFixed(4); });
$("cvIN").addEventListener("input", () => { $("cvMM").value = (+$("cvIN").value * 25.4).toFixed(3); });
$("cvMod").addEventListener("input", () => { const v = +$("cvMod").value; if (v > 0) $("cvDP").value = (25.4 / v).toFixed(3); });
$("cvDP").addEventListener("input", () => { const v = +$("cvDP").value; if (v > 0) $("cvMod").value = (25.4 / v).toFixed(5); });

/* Collapsible sections. Every section starts collapsed on every load; the open/closed
   state is display-only -- not in the share link, not in storage. */
function visibleSecs() { return [...document.querySelectorAll("#gr-pbody fieldset.sec")].filter(f => f.offsetParent !== null || getComputedStyle(f).display !== "none"); }
function setSec(fs, open) {
  fs.classList.toggle("collapsed", !open);
  fs.querySelector(".secTog").setAttribute("aria-expanded", String(open));
}
function syncSecAll() {} // v0.14.0: Expand all / Collapse all are two buttons, as on every other tab
document.querySelectorAll("#gr-pbody fieldset.sec").forEach(fs => {
  fs.querySelector(".secTog").addEventListener("click", () => { setSec(fs, fs.classList.contains("collapsed")); syncSecAll(); });
});
$("expandAll").addEventListener("click", () => visibleSecs().forEach(f => setSec(f, true)));
$("collapseAll").addEventListener("click", () => visibleSecs().forEach(f => setSec(f, false)));
function secSummaries(P) {
  const n = (v, d) => +(+v).toFixed(d == null ? 2 : d);
  const ps = $("preset"), pi = +ps.value;
  const sum = {
    secPreset: pi >= 0 && PRESETS[pi] ? PRESETS[pi].name : "Custom",
    secSetup: P.mode === "mesh" ? `Mesh pair · ${P.bType === "internal" ? "ring" : "external"}` : `Single · ${P.aType === "internal" ? "ring" : "external"}`,
    secTooth: `${P.unit === "dp" ? n(P.dp) + "P" : "m" + n(P.m, 3)} · ${P.alpha}° · ${P.form}`,
    secGearA: `${P.z1}T · ` + (P.aType === "internal" && P.mode !== "mesh" ? `wall ${n(P.wallA, 1)}` : `x${n(P.x1)}`) + ` · b${n(P.b1, 1)}`,
    fsB: `${P.z2}T · ` + (P.bType === "internal" ? `wall ${n(P.wallB, 1)}` : `x${n(P.x2)} · bore ${n(P.boreB, 3)}${shapeTag(shapeOf(P, "B")) ? " " + shapeTag(shapeOf(P, "B")) : ""}`) + ` · b${n(P.b2, 1)}`,
    secHelix: P.beta > 0 ? (P.herring ? `herringbone ${P.beta}°` : `${P.beta}° ${P.hand}`) : "spur",
    fsHub: (() => { const sh = shapeOf(P, "A"), t = shapeTag(sh); return `${n(P.bore, 3)} ${t || "round"}` + (P.hub ? ` · hub ${n(P.hubD, 1)}×${n(P.hubL, 1)}` + (P.screw > 0 ? ` · ${$("screw").selectedOptions[0].textContent}` : "") : "") + (P.web === "web" ? " · web" : ""); })(),
    secFit: `j${n(P.j)} · comp ${n(P.boreComp)}`,
    secMat: `${P.nozzle}`,
    secConv: "mm ↔ in · mod ↔ DP",
  };
  for (const id in sum) { const el = $(id + "Sum"); if (el) el.textContent = sum[id]; }
}

/* Basic/Advanced mode (display filter only, no storage) */
function setMode(basic) {
  basicMode = basic;
  K.setMode(!basic); // v0.11.0: the tab's own pane, not the page
}
$("modeBasicBtn").addEventListener("click", () => { setMode(true); K.persist(); });
$("modeAdvBtn").addEventListener("click", () => { setMode(false); K.persist(); });

/* save/share a build as a URL hash */
function serializeConfig() {
  const o = {};
  for (const id of IDS) { const el = $(id); o[id] = CHECKS.has(id) ? el.checked : el.value; }
  o._ui = basicMode ? "basic" : "advanced"; o._focus = focus; o._preset = $("preset").value;
  o._tag = { m: tagLegacy.material, i: tagLegacy.infill }; // v0.24.0: the retired material and infill, for the tag only
  return o;
}
// v0.11.0: the set's link keeps these settings (Shell); Copy link, the tooltips and the guide are the shell's

/* ---- v0.11.0: boot inside the shell ---- */
const looksLikeGear = o => !!o && typeof o === "object" && !Array.isArray(o) && "z1" in o && ("m" in o || "dp" in o) && ("alpha" in o || "bore" in o);
const looksLike = looksLikeGear;
function getState() { return serializeConfig(); }
function designState() { const o = serializeConfig(); delete o._ui; delete o._focus; delete o._preset; delete o._tag; return o; }
function applyConfig(o) { // the standalone's tryRestoreFromHash(), on a settings object
  { const t = o._tag || {}, pm = PRESET_MAT[+o._preset]; // v0.24.0: an older design's own material and infill, else the ones it was kept with
    tagLegacy = { material: o.material != null ? String(o.material) : t.m || pm || "PETG", infill: o.infill != null ? String(o.infill) : t.i || "40" }; }
  applyValues(o); setMode(o._ui === "basic"); focus = o._focus === "B" ? "B" : "A";
  flatTouched[""] = "flat" in o; flatTouched.B = "flatB" in o;
  if (o._preset != null) { $("preset").value = o._preset; const i = +o._preset; $("presetDesc").textContent = i >= 0 && PRESETS[i] ? PRESETS[i].desc : "Restored from link."; }
}
function applyState(o) {
  if (!looksLikeGear(o)) return false;
  applyConfig(o); fitKey = "";
  if (K.booted()) { K.quiet(); update(); K.persist(); }
  return true;
}
// the files: one gear, or both gears of a pair, at full resolution (as Export STL / Export both gears build them)
function pairNames(P) {
  let names = { A: fileName(P, "A"), B: P.mode === "mesh" ? fileName(P, "B") : null };
  if (names.A === names.B) names = { A: names.A + "_A", B: names.B + "_B" };
  return names;
}
function files(namesOnly) {
  const P = readP(), keys = P.mode === "mesh" ? ["A", "B"] : ["A"], names = pairNames(P);
  if (namesOnly) return keys.map(k => ({ name: names[k] + ".stl", data: null, part: "gear", kind: k }));
  const o = model(P, true), out = [];
  for (const k of keys) { const g = o[k]; if (!g || !GearCore.checkManifold(g.M).ok) continue; out.push({ name: names[k] + ".stl", data: K.stl(g.M.positions(), names[k] + ".stl"), part: "gear", kind: k }); }
  return out;
}
function bomLines() {
  const o = current; if (!o || !o.A) return [];
  const P = o.P, pitch = P.unit === "dp" ? `${+P.dp.toFixed(2)}P` : `module ${+P.m.toFixed(3)}`, names = pairNames(P);
  const kind = k => ((k === "A" ? P.aType : P.bType) === "internal" ? "ring" : P.beta > 0 ? (P.herring ? "herringbone" : "helical") : "spur");
  const L = [`  Gear ${K.tag()}: ${pitch}, ${P.alpha}° pressure angle, ${P.j.toFixed(2)} mm backlash per flank`];
  L.push(`      ${P.mode === "mesh" ? "Pinion" : "Gear"}: ${P.z1}T ${kind("A")}${P.aType === "internal" ? "" : `, x ${P.x1.toFixed(2)}, bore Ø${+P.bore.toFixed(3)}${shapeTag(shapeOf(P, "A")) ? " " + shapeTag(shapeOf(P, "A")) : ""}`}, ${+P.b1.toFixed(2)} wide${o.Am ? `, Ø${o.Am.outD.toFixed(2)} outside` : ""}`, `      ${names.A}.stl`);
  if (P.mode === "mesh" && o.B) {
    L.push(`      Gear B: ${P.z2}T ${kind("B")}${P.bType === "internal" ? "" : `, x ${P.x2.toFixed(2)}, bore Ø${+P.boreB.toFixed(3)}`}, ${+P.b2.toFixed(2)} wide${o.Bm ? `, Ø${o.Bm.outD.toFixed(2)} outside` : ""}`, `      ${names.B}.stl`);
    if (o.mc) L.push(`      Centre distance ${(o.mc.aw + P.cdAdj).toFixed(3)} mm · ratio ${o.mc.ratio.toFixed(2)} : 1${o.eps != null ? ` · contact ratio ${o.eps.toFixed(2)}` : ""}`);
  }
  L.push("      Print flat on the bed, the chamfered face down.");
  return L;
}
function exportFile(kind) {
  const fs = files(false); if (!fs.length) return null;
  if (kind === "zip") return K.zip(fs, bomLines(), "Gear");
  return K.download(fs[0].data, fs[0].name, "model/stl");
}
// v0.11.0: for the tests (the same P built here and in the frozen standalone)
function testBuild(P) { const o = model(P, true), a = o.A ? o.A.M.positions() : new Float32Array(0), b = o.B ? o.B.M.positions() : new Float32Array(0), out = new Float32Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; } // A, then B in a pair
function boot(state) {
  K.wire();
  initPresets();
  if (state && looksLikeGear(state)) applyConfig(state);
  else { tagLegacy = { material: PRESET_MAT[0], infill: "40" }; applyValues(Object.assign({}, DEFAULTS, PRESETS[0].set)); settleFlats(PRESETS[0].set); $("preset").value = "0"; $("presetDesc").textContent = PRESETS[0].desc; setMode(false); }
  update(); K.boot(); K.after();
}
