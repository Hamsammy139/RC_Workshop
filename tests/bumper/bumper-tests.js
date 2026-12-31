#!/usr/bin/env node
/* Bumper tab tests (Bumper_Foldin_and_Test_Speedup_Spec.md §4.6, §5.8).
   Part 1, the fold-in (v0.4.0): the ported core against the frozen standalone generator (oracles/skid_plate_designer_v0.5.0_…),
   byte for byte: defaults, random mounts, random bars, the table tools, SVG / DXF text, checks and relevance.
   Part 2, the new bumpers (v0.4.1–v0.4.3): every style key at its default builds exactly what the core builds; the Down arm, the
   ladder, hole uses, anchors; every quick build is watertight with no errors; random styles never throw; names round-trip.
   Flags: --quick (fewer random cases). */
"use strict";
const path = require("path");
const { loadCurrent, loadOracle } = require("./load.js");
const { fp } = require("../golden.js");
const N = require("../../src/shell/names.js");
const quick = process.argv.includes("--quick");
const t0 = Date.now();
let pass = 0, fail = 0; const fails = [];
const ok = (c, msg) => { if (c) pass++; else { fail++; fails.push(msg); console.log("  FAIL " + msg); } };
const section = s => console.log(s);
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const R = rng(20261111), U = (a, b) => a + (b - a) * R(), pickOf = a => a[Math.floor(R() * a.length)], r2 = v => +v.toFixed(2);

const C = loadCurrent(), O = loadOracle();
const D = C.BP_DEFAULTS;

section("1. Defaults: the port is the standalone, byte for byte");
{
  const P = Object.assign({}, O.DEFAULTS, D); // the oracle's full defaults, with the bumper keys as ported
  ok(Object.keys(D).every(k => k in O.DEFAULTS), "every ported bumper key exists in the standalone");
  ok(Object.keys(D).filter(k => k !== "bbLenMode" && k !== "bbFrameW").every(k => JSON.stringify(D[k]) === JSON.stringify(O.DEFAULTS[k])), "the ported defaults are the standalone's");
  const a = C.buildBumperMesh(P), b = O.buildBumperMesh(P);
  ok(fp(a.pos) === fp(b.pos), `default mount mesh identical (${a.pos.length} floats)`);
  ok(JSON.stringify([a.BM.W, a.BM.H, a.BM.holes, a.BM.minLand]) === JSON.stringify([b.BM.W, b.BM.H, b.BM.holes, b.BM.minLand]), "default mount model identical");
  const ba = C.barsBuild(P, a.BM), bb = O.barsBuild(P, b.BM);
  ok(fp(C.barsLayout(ba, P.bbGutter)) === fp(O.barsLayout(bb, P.bbGutter)), "default bar layout identical");
  ok(JSON.stringify(C.bumperChecks(P, a.BM, ba)) === JSON.stringify(O.bumperChecks(P, b.BM, bb)), "default checks identical");
  const hs = BM => BM.holes.map(h => Object.assign({}, h, { id: "B" + (h.i + 1) })).concat([BM.hook, BM.slot]);
  ok(C.svgText(a.BM.outline, hs(a.BM), { title: "t" }) === O.svgText(b.BM.outline, hs(b.BM), { title: "t" }), "default SVG identical");
  ok(C.dxfText(a.BM.outline, hs(a.BM)) === O.dxfText(b.BM.outline, hs(b.BM)), "default DXF identical");
  ok(JSON.stringify(C.bumperRelevance(P)) === JSON.stringify(O.bumperRelevance(P)), "default relevance identical");
}

/* random settings: within each control's range, sometimes the edges */
const randBars = () => { const n = 1 + Math.floor(R() * 5), L = []; let x = 0, y = 0;
  for (let i = 0; i < n; i++) { const f = [r2(x), r2(y)], d = R() < 0.2 ? r2(U(2.5, 4.5)) : null, od = R() < 0.15 ? r2(U(5, 12)) : null;
    if (d !== null || od !== null) f.push(d === null ? "-" : d); if (od !== null) f.push(od); L.push(f.join(", ")); x += U(-3, 3); y += U(10, 22); }
  return L.join("\n"); };
function randMount() {
  const P = Object.assign({}, O.DEFAULTS, D);
  Object.assign(P, { bpT: r2(U(1.6, 5)), bpRailL: r2(U(20, 70)), bpRailH: r2(U(6, 16)), bpRailY: r2(U(-3, 3)), bpArmW0: r2(U(8, 16)), bpArmW1: r2(U(8, 16)), bpArmSame: R() < 0.3, bpTopM: r2(U(2, 9)),
    bpArmShape: pickOf(["follow", "straight"]), bpR: r2(U(0, 4)), bpFillet: r2(U(0, 4)), bpHoleD: r2(U(2.5, 4.5)), bpBars: R() < 0.25 ? D.bpBars : randBars(),
    bpSlotX: r2(U(-40, -15)), bpSlotY: r2(U(-2, 2)), bpSlotL: r2(U(8, 32)), bpSlotW: r2(U(2.5, 4.5)), bpEarOn: R() < 0.8, bpHookX: r2(U(5, 16)), bpHookY: r2(U(-3, 12)), bpHookD: r2(U(2.5, 4.5)),
    bpEarMode: pickOf(["auto", "typed"]), bpEarD: r2(U(5, 10)), bpEarFillet: r2(U(0, 2)), _mat: pickOf(["PETG", "PACF", "PC", "PLA", "ASA"]) /* v0.24.0: no material; the draw keeps the sequence */, bpLineW: r2(U(0.3, 0.6)),
    bbLenMode: pickOf(["typed", "frame"]), bbLen: r2(U(40, 160)), bbFrameW: r2(U(50, 120)), bbSpacer: r2(U(0, 4)), bbOD: r2(U(5, 12)) });
  delete P._mat; return P;
}
section(`2. Random mounts (${quick ? 100 : 500}) against the standalone`);
{
  let n = 0, same = 0, sameChk = 0, sameTxt = 0;
  for (let k = 0; k < (quick ? 100 : 500); k++) {
    const P = randMount(); let a, b, ea = null, eb = null;
    try { a = C.buildBumperMesh(P); } catch (e) { ea = e.message; } try { b = O.buildBumperMesh(P); } catch (e) { eb = e.message; }
    n++;
    if (ea || eb) { if (ea === eb) { same++; sameChk++; sameTxt++; } else ok(false, `mount ${k}: errors differ (${ea} / ${eb})`); continue; }
    if (fp(a.pos) === fp(b.pos)) same++; else ok(false, `mount ${k}: mesh differs`);
    if (JSON.stringify(C.bumperChecks(P, a.BM, null)) === JSON.stringify(O.bumperChecks(P, b.BM, null))) sameChk++; else ok(false, `mount ${k}: checks differ`);
    const hs = BM => BM.holes.map(h => Object.assign({}, h, { id: "B" + (h.i + 1) })).concat([BM.hook, BM.slot]);
    if (C.dxfText(a.BM.outline, hs(a.BM)) === O.dxfText(b.BM.outline, hs(b.BM)) && C.svgText(a.BM.outline, hs(a.BM), {}) === O.svgText(b.BM.outline, hs(b.BM), {})) sameTxt++; else ok(false, `mount ${k}: SVG/DXF differ`);
    if (JSON.stringify(C.bumperRelevance(P)) !== JSON.stringify(O.bumperRelevance(P))) ok(false, `mount ${k}: relevance differs`);
  }
  ok(same === n, `${same}/${n} meshes identical`); ok(sameChk === n, `${sameChk}/${n} check lists identical`); ok(sameTxt === n, `${sameTxt}/${n} SVG + DXF identical`);
}

section(`3. Random bars (${quick ? 60 : 300}) against the standalone`);
{
  let n = 0, same = 0;
  for (let k = 0; k < (quick ? 60 : 300); k++) {
    const P = Object.assign({}, O.DEFAULTS, D, { bbShape: pickOf(["round", "square", "hex", "rect", "fluted", "dflat", "knurled"]), bbOD: r2(U(5, 14)), bbRectW: r2(U(5, 12)), bbRectD: r2(U(4, 10)),
      bbFilletOn: R() < 0.5, bbFilletR: r2(U(0.3, 2)), bbFluteCount: 3 + Math.floor(R() * 10), bbFluteDepth: r2(U(0.2, 1)), bbFlatCount: pickOf(["1", "2"]), bbFlatDepth: r2(U(0.3, 2)),
      bbKnurlCount: 20 + Math.floor(R() * 40), bbKnurlDepth: r2(U(0.1, 0.4)), bbOdMode: pickOf(["constant", "stepped", "tapered"]), bbStepD1: r2(U(6, 14)), bbStepL1: r2(U(2, 20)), bbStepD2: r2(U(5, 12)),
      bbTaperD0: r2(U(6, 14)), bbTaperD1: r2(U(5, 12)), bbChMode: pickOf(["off", "bottom", "top", "both"]), bbChSize: r2(U(0.2, 1)), bbInterior: pickOf(["standoff", "standoff", "solid"]),
      bbBorePreset: pickOf(["2", "2.5", "3", "custom"]), bbClear: r2(U(0.1, 0.5)), bbBoreCustom: r2(U(2, 3.5)), bbThrough: R() < 0.7, bbBlindDepth: r2(U(4, 15)), bbBoreShape: pickOf(["round", "hex", "dflat"]),
      bbCbMode: pickOf(["off", "bottom", "top", "both"]), bbCbDia: r2(U(4, 7)), bbCbDepth: r2(U(0.5, 3)), bbCbShape: pickOf(["round", "hex"]), bbBoreChMode: pickOf(["off", "both"]), bbLen: r2(U(30, 120)) });
    const sa = C.barSO(P, P.bbOD), sb = O.barSO(P, P.bbOD); n++;
    let a, b; try { a = C.SO.buildPartTris(sa); } catch (e) { a = "E" + e.message; } try { b = O.SO.buildPartTris(sb); } catch (e) { b = "E" + e.message; }
    const fa = typeof a === "string" ? a : fp(Float64Array.from(a.flat())), fb = typeof b === "string" ? b : fp(Float64Array.from(b.flat()));
    if (fa === fb && JSON.stringify(sa) === JSON.stringify(sb) && C.SO.computeWallStock(sa) === O.SO.computeWallStock(sb)) same++; else ok(false, `bar ${k} (${P.bbShape}): differs`);
  }
  ok(same === n, `${same}/${n} bars identical (mesh, parameters, wall stock)`);
}

section("4. Table tools");
{
  let n = 0, same = 0;
  for (let k = 0; k < (quick ? 60 : 200); k++) {
    const t = randBars(), m = 1 + Math.floor(R() * 6), i = Math.floor(R() * 4), w = pickOf([{ x: r2(U(-5, 5)) }, { y: r2(U(0, 50)) }, { d: r2(U(2, 5)) }, { od: null }, { d: null, od: r2(U(5, 10)) }]);
    const A = [C.parseBars(t), C.barsSetCount(t, m, 16.2), C.barsSpread(t), C.editBar(t, i, w)], B = [O.parseBars(t), O.barsSetCount(t, m, 16.2), O.barsSpread(t), O.editBar(t, i, w)];
    n++; if (JSON.stringify(A) === JSON.stringify(B)) same++; else ok(false, `table ${k}: differs`);
  }
  ok(same === n, `${same}/${n} parse / set count / spread / edit identical`);
  ok(C.screwSuggest(10.8).txt === O.screwSuggest(10.8).txt && C.screwSuggest(17).txt === O.screwSuggest(17).txt, "screw suggestions identical");
}

/* ---------------- part 2: the new bumpers ---------------- */
const P0 = () => Object.assign({}, C.BP_DEFAULTS, { bbLenMode: "frame" }, C.BS_DEFAULTS);
const watertight = parts => parts.every(p => p.watertight && p.vol > 0);
const build = Q => { const BM = C.bsModel(Q), uses = C.bsUses(Q, BM), holes = BM.holes.filter((h, i) => uses[i] === "bar"), bars = holes.length ? C.barsBuild(Q, { holes }) : [];
  return { BM, uses, bars, S: C.bsBuild(Q, BM, C.barLength(Q), bars), M: C.bsMountMesh(Q) }; };

section("5. Every style key at its default builds what the core builds");
{
  ok(C.BS_KEYS.every(k => !(k in C.BP_DEFAULTS)), "the style keys are new keys (none shadows a core key)");
  for (let k = 0; k < (quick ? 20 : 80); k++) {
    const P = Object.assign(randMount(), C.BS_DEFAULTS), a = C.bsMountMesh(P), b = C.buildBumperMesh(P);
    if (fp(a.pos) !== fp(b.pos)) { ok(false, `defaults ${k}: mount mesh differs from the core`); break; }
    const BM = C.bsModel(P); if (JSON.stringify(BM.holes) !== JSON.stringify(b.BM.holes)) { ok(false, `defaults ${k}: model differs`); break; }
    if (C.bsBuild(P, BM, C.barLength(P), []).parts.length) { ok(false, `defaults ${k}: a span part was built`); break; }
    if (k === (quick ? 19 : 79)) ok(true, `${k + 1} random mounts with every style key at its default: identical to the core, no span parts`);
  }
}

section("6. Down arm and ladder");
{
  const P = Object.assign(P0(), { bpArmDir: "down" }), M = C.bsMountMesh(P), BM = C.bsModel(P), U0 = C.bsModel(P0());
  ok(BM.holes.every((h, i) => Math.abs(h.y + U0.holes[i].y) < 1e-9 && Math.abs(h.x - U0.holes[i].x) < 1e-9), "Down: the bar holes hang below B1 (the up holes mirrored)");
  ok(Math.abs(BM.hook.y + P.bpHookY) < 1e-9 && Math.abs(BM.slot.y - P.bpSlotY) < 1e-9, "Down: the hook hangs with the arm; the rail slot stays where it was typed");
  const core = M.core; let mirrored = true; for (let i = 0; i < core.pos.length && mirrored; i += 9) for (let v = 0; v < 3; v++) { const src = i + 3 * [0, 2, 1][v], d = i + 3 * v;
    if (M.pos[d] !== core.pos[src] || M.pos[d + 1] !== -core.pos[src + 1] || M.pos[d + 2] !== core.pos[src + 2]) { mirrored = false; break; } }
  ok(mirrored, "Down: the view mesh is the printed plate mirrored (faces still outward)");
  ok(core.BM.holes.every(h => h.y >= 0), "Down: the printed plate is a normal up plate (exported as is, fitted the other way up)");
  const L = Object.assign(P0(), { bpLadderN: 3, bpLadderP: 7 }), LB = C.bsModel(L), h = LB.holes, n0 = U0.holes.length;
  ok(h.length === n0 + 3, "Ladder: 3 holes added");
  const d1 = Math.hypot(h[n0].x - h[n0 - 1].x, h[n0].y - h[n0 - 1].y), dir0 = Math.atan2(h[n0 - 1].y - h[n0 - 2].y, h[n0 - 1].x - h[n0 - 2].x), dir1 = Math.atan2(h[n0 + 2].y - h[n0 - 1].y, h[n0 + 2].x - h[n0 - 1].x);
  ok(Math.abs(d1 - 7) < 1e-3 && Math.abs(dir0 - dir1) < 1e-3, "Ladder: at the pitch, along the arm's last segment");
  ok(JSON.stringify(C.bsUses(L, LB)) === JSON.stringify(["bar", "bar", "bar", "spare", "spare", "spare"]), "Ladder holes are spare unless set");
  const L2 = Object.assign({}, L, { bpUse: ",spare,,bar" });
  ok(JSON.stringify(C.bsUses(L2, LB)) === JSON.stringify(["bar", "spare", "bar", "bar", "spare", "spare"]), "Use column: Spare and Bar override Auto");
  const L3 = Object.assign({}, L2, { bsStyle: "beam", bsA: "2,3" });
  ok(JSON.stringify(C.bsUses(L3, LB)) === JSON.stringify(["bar", "anchor", "anchor", "bar", "spare", "spare"]), "Anchors override the Use column");
  const dn = Object.assign(P0(), { bpArmDir: "down", bpT: 2.8, bpLadderN: 2 }), dc = C.bsMountChecks(dn, C.bsModel(dn));
  ok(dc.some(c => c.lvl === "warn" && /thicker plate/.test(c.msg)), "a long lowered arm on a thin plate warns");
  ok(!C.bsMountChecks(Object.assign({}, dn, { bpT: 3.2 }), C.bsModel(dn)).length, "…and not on a 3.2 plate");
}

section("7. Quick builds (v0.5.1: Measured bar stack + the body styles) and the retired v0.4 quick builds as key settings");
{
  const keys = Object.keys(C.BS_QUICK);
  ok(keys[0] === "measured" && C.BS_QUICK.measured.label === "Measured bar stack" && JSON.stringify(C.BS_QUICK.measured.set) === "{}", "Measured bar stack is first and sets nothing (its dimensions are the defaults)");
  ok(JSON.stringify(keys.slice(1)) === JSON.stringify(Object.keys(C.BF_STYLES)) && keys.length === 12, `the list: Measured bar stack + ${keys.length - 1} body styles`);
  ok(!["comp", "winch", "wide"].some(k => keys.includes(k)) && C.BS_QUICK.lowered.set.bsStyle === "body" && C.BS_QUICK.prerunner.set.bsStyle === "body", "the v0.4 quick builds are gone from the list");
  const m = build(Object.assign(P0(), C.BS_QUICK.measured.set)), d = build(P0());
  ok(fp(m.M.pos) === fp(d.M.pos) && m.bars.length === 3 && !m.S.parts.length && fp(m.bars.map(b => b.tris.length).concat([C.barLength(P0())])) === fp([...d.bars.map(b => b.tris.length), 75]), "Measured bar stack: the default mount and its 3 bars, 75 long, unchanged");
  const sets = Object.entries(C.BS_QUICK).map(([k, q]) => [k, q, true]).concat(Object.entries(C.BS_LEGACY_SETS).map(([k, q]) => ["v0.4 " + k, q, false]));
  sets.forEach(([k, q, isNew]) => {
    const P = Object.assign(P0(), q.set), r = build(P), bad = r.S.checks.filter(c => c.lvl === "bad").concat(C.bsMountChecks(P, r.BM).filter(c => c.lvl === "bad"));
    const want = isNew ? (k === "measured" ? 0 : P.bgKind !== "none" ? 2 : 1) : { "v0.4 comp": 1, "v0.4 lowered": 1, "v0.4 prerunner": 1, "v0.4 winch": 1, "v0.4 wide": 2 }[k];
    ok(r.S.parts.length === want, `${q.label}: ${r.S.parts.length} part(s) (want ${want})`);
    ok(watertight(r.S.parts), `${q.label}: every part watertight with positive volume`);
    ok(!bad.length, `${q.label}: no errors${bad.length ? " — " + bad.map(c => c.msg).join(" / ") : ""}`);
    const warn = r.S.checks.filter(c => c.lvl === "warn"); if (isNew) ok(!warn.length, `${q.label}: no warnings${warn.length ? " — " + warn.map(c => c.msg).join(" / ") : ""}`);
    ok(r.bars.length + r.S.parts.length > 0, `${q.label}: something spans the mounts`);
    r.S.parts.forEach(p => { let zmin = Infinity; for (let i = 2; i < p.print.length; i += 3) zmin = Math.min(zmin, p.print[i]);
      if (Math.abs(zmin) > 1e-6 || p.print.length !== p.pos.length) ok(false, `${q.label}: ${p.id} print pose not on the bed`); });
    // the v0.4 parts sit between (or, for wings, outside) the mounts' inside faces; a body reaches its overall width
    const L = C.barLength(P); r.S.parts.forEach(p => { let ymax = 0; for (let i = 1; i < p.pos.length; i += 3) ymax = Math.max(ymax, Math.abs(p.pos[i]));
      const lim = p.kind === "bumperwing" ? P.bsWingW / 2 : p.kind === "bumperbody" || p.kind === "bumperguard" ? P.bfW / 2 : L / 2;
      if (ymax > lim + 1e-4 || (p.kind === "bumperbody" && ymax < lim - 1e-4)) ok(false, `${q.label}: ${p.id} reaches ${ymax.toFixed(2)} across (limit ${lim})`); });
    if (isNew && k !== "measured") { const I = r.S.info.body;
      ok(I.flush && !I.supports.length, `${q.label}: prints ${I.pose === "top" ? "upside down" : "right way up"} with no supports (${I.poseWhy})`); }
  });
}

section(`8. Random styles (${quick ? 12 : 40}): no throws, parts watertight or an error shown`);
{
  let n = 0, good = 0;
  for (let k = 0; k < (quick ? 12 : 40); k++) {
    const P = Object.assign(P0(), { bsStyle: pickOf(["beam", "tube", "plate"]), bsA: pickOf(["1,2", "2,3", "1,3"]), bsBeamD: r2(U(6, 12)), bsBeamH: pickOf([0, 0, r2(U(18, 30))]), bsBeamCh: r2(U(0, 2)),
      bsHoop: R() < 0.4, bsHoopOD: r2(U(4, 6)), bsHoopRise: r2(U(12, 30)), bsTubeOD: r2(U(6, 10)), bsTubeF: r2(U(0, 18)), bsTubeAng: r2(U(10, 40)), bsTubeR: r2(U(6, 10)), bsTube2: R() < 0.3,
      bsPlAng: pickOf([0, 0, r2(U(-30, 20))]), bsPlL: r2(U(24, 56)), bsPlT: r2(U(2, 4)), bsWinch: R() < 0.5, bsLip: R() < 0.5, bsWing: R() < 0.4, bsWingW: r2(U(100, 150)), bsWingS: r2(U(0, 45)),
      bsFair: R() < 0.4, bsDring: R() < 0.4, bsLight: R() < 0.3, bpArmDir: R() < 0.25 ? "down" : "up", bpUse: ",,spare" });
    n++;
    let r; try { r = build(P); } catch (e) { ok(false, `style ${k} (${P.bsStyle}) threw: ${e.message}`); continue; }
    if (watertight(r.S.parts) || r.S.checks.some(c => c.lvl === "bad")) good++;
    else ok(false, `style ${k} (${P.bsStyle}): a part is open and no error says so — ${r.S.parts.filter(p => !(p.watertight && p.vol > 0)).map(p => `${p.id} open ${p.openEdges} vol ${p.vol.toFixed(1)}`).join(", ")} · ` +
      JSON.stringify(Object.fromEntries(Object.entries(P).filter(([q, v]) => /^bs|^bpArm/.test(q) && JSON.stringify(v) !== JSON.stringify(C.BS_DEFAULTS[q])))));
  }
  ok(good === n, `${good}/${n} random styles built cleanly or flagged`);
  const bad = Object.assign(P0(), { bsStyle: "beam", bsA: "1" }), rb = build(bad);
  ok(!rb.S.parts.length && rb.S.checks.some(c => c.lvl === "bad" && /two different bar holes/.test(c.msg)), "one anchor: no part, an error");
  const thru = Object.assign(P0(), { bsStyle: "beam", bsA: "1,2", bsBeamH: 40, bpUse: ",,bar" }), rt = build(thru);
  ok(rt.S.checks.some(c => c.lvl === "bad" && /runs into the beam/.test(c.msg)), "a bar through the beam is an error");
  const thin = Object.assign(P0(), { bsStyle: "beam", bsA: "1,2", bsBeamD: 3.2 }), rn = build(thin);
  ok(rn.S.checks.some(c => /anchor bore breaks out|wall round a beam anchor/.test(c.msg)), "a thin beam warns about its anchor walls");
  const narrow = Object.assign(P0(), { bsWing: true, bsWingW: 70 }), rw = build(narrow);
  ok(rw.S.checks.some(c => c.lvl === "bad" && /leaves no wing/.test(c.msg)), "wings narrower than the mounts: an error");
  const rel = C.bsRelevance(P0()); ok(Object.keys(rel).every(k => k in C.BS_DEFAULTS), "style relevance names only style keys");
}

section("9. Names");
{
  const tag = "S1a2b3c", cases = [["bumpermount", ["49x42.5x2.8", "b5", "hook", "dn", "L2p7", "PETG", "x2"]], ["bumperbar", ["round", "8x75", "bore2.75", "PETG", "x3"]], ["bumperbeam", ["bm8x24.46", "hp5r22.5", "fl", "dr", "lp", "PETG"]],
    ["bumpertube", ["pt8f12", "t2", "PETG"]], ["bumperplate", ["pl0", "w41x9", "fl", "PETG"]], ["bumperwing", ["wg125s30", "PETG", "x2"]],
    ["bumperbody", ["bf200x28", "top22", "sw20", "k6", "wd4", "sk", "PETG"]], ["bumperbody", ["bf200x26", "top-2.5", "sw18", "kb8", "PETG"]], ["bumperguard", ["gp5h34", "m2", "PETG"]], ["bumperguard", ["gr4.5h48", "gl", "PACF"]]];
  cases.forEach(([kind, parts]) => { const n = N.bumperName({ tag, kind, parts }), r = N.parseExportName(n);
    ok(r.ok && r.kind === kind && r.tokens.tag === tag && JSON.stringify(r.tokens.parts) === JSON.stringify(parts), `${kind}: round trip (${n})`);
    const d = N.describeTokens(r); ok(!d.some(([k]) => k === "Token"), `${kind}: every token described`);
    ok(n.length <= 160, `${kind}: ${n.length} characters`); });
  ok(N.parseExportName("Sd6f032_skid_std_52.5x78x9.65_PETG.stl").kind === "skid", "skid names still read as skids");
}

/* ---------------- part 3: the bumper body (v0.5.1, Bumper_Body_Styles_Spec.md) ---------------- */
const bodyOf = (P, B) => { const BM = C.bsModel(P), A = C.bsAnchors ? null : null; void A; return B; };
const anchorsOf = P => { const BM = C.bsModel(P), ids = String(P.bsA).split(",").map(v => +v - 1), hs = ids.map(i => BM.holes[i]).sort((a, b) => a.y - b.y); return { lo: hs[0], hi: hs[1] }; };
const resolved = P => { const B0 = C.bfSpec(P), PO = C.bfPose(P, B0, anchorsOf(P)); return { B: C.bfResolve(P, B0, PO.pose).B, PO }; };
const posOf = tri => { const o = new Float64Array(tri.length * 9); tri.forEach((t, i) => t.forEach((p, k) => { o[9 * i + 3 * k] = p[0]; o[9 * i + 3 * k + 1] = p[1]; o[9 * i + 3 * k + 2] = p[2]; })); return o; };
const printOf = (pos, pose) => { const o = new Float64Array(pos.length); let zmin = Infinity;
  for (let i = 0; i < pos.length; i += 3) { o[i] = pos[i]; o[i + 1] = pose === "top" ? -pos[i + 1] : pos[i + 1]; o[i + 2] = pose === "top" ? -pos[i + 2] : pos[i + 2]; zmin = Math.min(zmin, o[i + 2]); }
  for (let i = 2; i < o.length; i += 3) o[i] -= zmin; return o; };
const randBody = () => ({ bsStyle: "body", bsA: "1,2", bpUse: ",,spare", bfW: r2(U(110, 240)), bfH: r2(U(16, 40)), bfTop: r2(U(-30, 40)), bfStretch: pickOf([100, 100, r2(U(50, 200))]), bfAnchor: pickOf(["top", "bottom", "centre"]),
  bfD: r2(U(14, 30)), bfSweep: r2(U(0, 45)), bfKickFrom: pickOf([0, r2(U(0, 0.6))]), bfKickMode: pickOf(["auto", "smooth", "bevel"]), bfTipD: r2(U(0.4, 1)), bfCtX: r2(U(0, 6)), bfCtZ: r2(U(0, 6)), bfCbX: r2(U(0, 10)), bfCbZ: r2(U(0, 10)),
  bfDrop: pickOf([0, 0, r2(U(0, 8))]), bfPose: pickOf(["auto", "auto", "top", "bottom"]) });

section(`10. The body: closed by construction (${quick ? 60 : 300} random bodies), convex sections, positive volume`);
{
  let n = 0, good = 0, convex = true;
  for (let k = 0; k < (quick ? 60 : 300); k++) {
    const P = Object.assign(P0(), randBody()); P.bfWc = r2(U(82.6, P.bfW)); P.bfKick = r2(U(0, Math.max(0, P.bfH - 8)));
    const { B } = resolved(P), tri = C.bfBodyTris(B), st = C.bfSoupStats(posOf(tri)); n++;
    if (st.watertight && st.vol > 0) good++; else ok(false, `body ${k}: open ${st.openEdges} vol ${st.vol.toFixed(1)} — ${JSON.stringify(randBody && Object.fromEntries(Object.entries(P).filter(([q]) => /^bf/.test(q))))}`);
    [0, B.Wc / 2, (B.Wc + B.W) / 4, B.W / 2].forEach(y => { const p = C.bfSection(B, y).pts; for (let i = 0; i < 6; i++) { const a = p[i], b = p[(i + 1) % 6], c = p[(i + 2) % 6];
      if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-9) convex = false; } });
  }
  ok(good === n, `${good}/${n} random bodies are one closed shell with positive volume`);
  ok(convex, "every section stays convex (chamfers capped)");
}

section("11. Height (move, stretch) and width");
{
  const base = Object.assign(P0(), C.BS_QUICK.plate.set, { bkOn: false });
  const a = posOf(C.bfBodyTris(resolved(base).B));
  let rigid = true; [1, 7.5, 30].forEach(d => { const b = posOf(C.bfBodyTris(resolved(Object.assign({}, base, { bfTop: base.bfTop + d })).B));
    if (b.length !== a.length) rigid = false; for (let i = 0; i < a.length && rigid; i += 3) if (Math.abs(b[i] - a[i]) > 1e-9 || Math.abs(b[i + 1] - a[i + 1]) > 1e-9 || Math.abs(b[i + 2] - a[i + 2] - d) > 1e-9) rigid = false; });
  ok(rigid, "moving the top is a pure translation in Z (+1, +7.5, +30)");
  { const lo = posOf(C.bfBodyTris(resolved(Object.assign({}, base, { bfTop: 2 })).B)), lo2 = posOf(C.bfBodyTris(resolved(Object.assign({}, base, { bfTop: -9 })).B)); let r2ok = lo.length === lo2.length;
    for (let i = 0; i < lo.length && r2ok; i += 3) if (Math.abs(lo[i] - lo2[i]) > 1e-9 || Math.abs(lo[i + 2] - lo2[i + 2] - 11) > 1e-9) r2ok = false;
    ok(r2ok, "…and right way up too (top 2 → −9)"); }
  const sp = (s, anchor) => { const P = Object.assign({}, base, { bfStretch: s, bfAnchor: anchor }), B = C.bfSpec(P); return B; };
  const t150 = sp(150, "top"), b150 = sp(150, "bottom"), c150 = sp(150, "centre");
  ok(Math.abs(t150.H - 42) < 1e-9 && t150.zt === 22 && Math.abs(t150.zb + 20) < 1e-9, "stretch 150 % from the top: face 42, the top stays at 22, the bottom goes to −20");
  ok(Math.abs(b150.zb + 6) < 1e-9 && Math.abs(b150.zt - 36) < 1e-9, "stretch 150 % from the bottom: the bottom stays at −6, the top rises to 36");
  ok(Math.abs((c150.zt + c150.zb) / 2 - 8) < 1e-9, "stretch 150 % from the centre: the centre stays at 8");
  ok(Math.abs(t150.ctz - 6) < 1e-9 && Math.abs(t150.cbz - 12) < 1e-9 && Math.abs(t150.kick - 9) < 1e-9 && t150.ctx === 4 && t150.cbx === 8, "the stretch scales the profile's heights (chamfers, lift), not its depths");
  // a stretched body is the plain one scaled about its top in Z (top pose, smooth lift)
  const s0 = posOf(C.bfBodyTris(resolved(base).B)), s1 = posOf(C.bfBodyTris(resolved(Object.assign({}, base, { bfStretch: 125, bfCtX: 4, bfCtZ: 4 })).B)), s0b = posOf(C.bfBodyTris(resolved(Object.assign({}, base, { bfCtX: 4, bfCtZ: 4 })).B));
  let scaled = s0b.length === s1.length; for (let i = 0; i < s1.length && scaled; i += 3) if (Math.abs(s1[i] - s0b[i]) > 1e-9 || Math.abs((s1[i + 2] - 22) - 1.25 * (s0b[i + 2] - 22)) > 1e-9) scaled = false;
  void s0; ok(scaled, "stretch 125 % = the profile scaled ×1.25 about the top, point for point");
  const sweeps = [110, 140, 170, 200, 230].map(W => { const P = Object.assign({}, base, { bfW: W, bfWc: Math.min(108, W) }), B = resolved(P).B, p = posOf(C.bfBodyTris(B)); let y0 = Infinity, y1 = -Infinity, x0 = Infinity, x1 = -Infinity;
    for (let i = 0; i < p.length; i += 3) { y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); } return { W, w: y1 - y0, d: x1 - x0 }; });
  ok(sweeps.every(s => Math.abs(s.w - s.W) < 1e-9), "the body is exactly the overall width: " + sweeps.map(s => s.W).join(", "));
  ok(sweeps.every((s, i) => !i || s.d > sweeps[i - 1].d), "wider ends wrap further back: printed depth " + sweeps.map(s => s.d.toFixed(1)).join(", "));
  const r = build(Object.assign({}, base, { bfWc: 80 }));
  ok(r.S.checks.some(c => c.lvl === "bad" && /narrower than the mounts/.test(c.msg)), "a centre narrower than the mounts (+1 mm) is an error");
  const back = build(Object.assign({}, base, { bfX: 12 }));
  ok(back.S.checks.some(c => c.lvl === "bad" && /cut into the plates/.test(c.msg)), "a back face behind the hook ear is an error");
  const tips = build(Object.assign({}, base, { bfKick: 22 }));
  ok(tips.S.checks.some(c => c.lvl === "bad" && /keep 8 mm/.test(c.msg)), "a wing lift that leaves tips under 8 mm is an error");
}

section("12. Print poses and supports");
{
  const base = Object.assign(P0(), C.BS_QUICK.plate.set, { bkOn: false });
  const at = top => { const P = Object.assign({}, base, { bfTop: top }), { B, PO } = resolved(P); return { PO, ov: C.bfOverhang(printOf(posOf(C.bfBodyTris(B)), PO.pose)) }; };
  const poses = [40, 30, 21, 18, 10, 0, -5].map(t => [t, at(t)]);
  ok(poses.every(([t, r]) => r.PO.pose === (t >= 20.96 ? "top" : "bottom") && r.PO.flush), "auto pose: upside down when the top is ≥ 20.96, right way up below (28 face): " + poses.map(([t, r]) => `${t}:${r.PO.pose}`).join(" "));
  ok(poses.every(([, r]) => r.ov === 0), "no overhang past 45° on the body in its pose, at every height");
  ok(Object.keys(C.BF_STYLES).every(k => { const P = Object.assign(P0(), C.BS_QUICK[k].set, { bkOn: false, bgKind: "none" }), { B, PO } = resolved(P); return C.bfOverhang(printOf(posOf(C.bfBodyTris(B)), PO.pose)) === 0; }), "every body style: no overhang past 45° in its pose");
  let ok2 = true, n = 0; for (let k = 0; k < (quick ? 40 : 200); k++) { const P = Object.assign(P0(), randBody(), { bfPose: "auto", bfKickMode: "auto" }); P.bfWc = r2(U(82.6, P.bfW)); P.bfKick = r2(U(0, Math.max(0, P.bfH * P.bfStretch / 100 - 8) * 100 / P.bfStretch));
    const { B, PO } = resolved(P); if (!PO.flush || (PO.pose === "top" && B.drop > 0)) continue;
    if (build(P).S.checks.some(c => c.lvl === "bad" || /cut short/.test(c.msg))) continue; n++; // the pose rules only promise a clean print for a valid body
    const ov = C.bfOverhang(printOf(posOf(C.bfBodyTris(B)), PO.pose)); if (ov > 1e-6) { ok2 = false; ok(false, `random body ${k}: ${ov.toFixed(1)} mm² of overhang in pose ${PO.pose} — ${JSON.stringify(Object.fromEntries(Object.entries(P).filter(([q]) => /^bf/.test(q))))}`); break; } }
  ok(ok2, `${n} random bodies the pose rules accept print with no overhang past 45°`);
  const gap = build(Object.assign({}, base, { bfH: 22, bfTop: 19 }));
  ok(gap.S.info.body.supports.includes("the mount bosses") && gap.S.checks.some(c => /raise the top to 21/.test(c.msg)), "a short face at an in-between height: supports under the bosses, and the fix offered");
  const lw = build(Object.assign({}, base, { bfDrop: 5, bfTop: 30 }));
  ok(lw.S.info.body.pose === "top" && lw.S.info.body.supports.includes("the lower wings"), "lower wings printed upside down: supports, and said so");
  const lw2 = build(Object.assign({}, base, { bfDrop: 5 }));
  ok(lw2.S.info.body.pose === "bottom" && !lw2.S.info.body.supports.length && lw2.S.info.body.B.kickMode === "bevel", "lower wings where both poses work: printed right way up, the lift a 45° bevel, no supports");
  const ch = build(Object.assign({}, base, { bfCtX: 8, bfCtZ: 4 }));
  ok(ch.S.info.body.B.ctx === 4 && ch.S.checks.some(c => /kept at 45°/.test(c.msg)), "a bed-side chamfer flatter than 45° is kept at 45°, and said so");
  const sm = build(Object.assign({}, base, { bfTop: 2, bfKickMode: "smooth" }));
  ok(sm.S.info.body.supports.includes("the wing lift"), "a smooth lift printed right way up needs supports, and says so");
}

section("13. Bosses, shackle tabs, guards");
{
  const base = Object.assign(P0(), C.BS_QUICK.plate.set);
  const r = build(base), body = r.S.parts[0], L = C.barLength(base), BM = C.bsModel(base);
  ok(body.kind === "bumperbody" && body.shells === 5, "body part: body + 2 bosses + 2 shackle tabs (closed shells)");
  const I = r.S.info.body; ok(Math.abs(I.z1 - 22) < 1e-9 && Math.abs(I.z0 + 6) < 1e-9, "the bosses run from the body's bottom to its top (flush with both)");
  ok(r.S.checks.every(c => c.lvl === "info"), "plate: only info lines");
  const k = build(Object.assign({}, base, { bkS: 120 })); ok(k.S.checks.some(c => c.lvl === "bad" && /swept ends/.test(c.msg)), "shackle tabs on the swept ends: an error");
  const kp = build(Object.assign({}, base, { bkP: 3 })); ok(kp.S.checks.some(c => /buried in the face/.test(c.msg)), "a shackle hole buried in the face warns");
  ["baja", "prerunner", "expedition", "ranch"].forEach(q => { const P = Object.assign(P0(), C.BS_QUICK[q].set), g = build(P), G = g.S.parts.find(p => p.kind === "bumperguard"), I = g.S.info.body;
    ok(G && G.watertight && G.vol > 0, `${q}: the guard part is closed per shell`);
    let zmin = Infinity, flat = 0; for (let i = 2; i < G.print.length; i += 3) zmin = Math.min(zmin, G.print[i]);
    for (let i = 0; i < G.print.length; i += 9) if (Math.max(G.print[i + 2], G.print[i + 5], G.print[i + 8]) < 1e-6) flat++;
    ok(Math.abs(zmin) < 1e-6 && flat > 20, `${q}: the guard prints lying flat (${flat} triangles on the bed)`);
    ok(I.guard.screws.length === I.guard.legs && I.guard.screws.every(s => /^M2×\d+$/.test(s.txt) && s.stock <= s.len), `${q}: ${I.guard.legs} legs, one M2 cross screw each (${[...new Set(I.guard.screws.map(s => s.txt))].join(", ")})`);
    const gl = build(Object.assign({}, P, { bgFix: "glue" })); ok(!gl.S.info.body.guard.screws.length && gl.S.parts.every(p => p.watertight), `${q}: glue only: no screw holes, still closed`);
    const m3 = build(Object.assign({}, P, { bgFix: "m3" })); ok(m3.S.info.body.guard.screws.every(s => /^M3×/.test(s.txt)) && m3.S.parts.every(p => p.watertight), `${q}: M3 cross screws build closed`);
  });
  const off = build(Object.assign(P0(), C.BS_QUICK.baja.set, { bgSpan: 196 })); ok(off.S.checks.some(c => c.lvl === "bad" && /off the body's end|doesn't fit/.test(c.msg)), "a guard leg off the body is an error");
  const lw = build(Object.assign(P0(), C.BS_QUICK.prerunner.set, { bfDrop: 4, bfWc: 90 })); ok(lw.S.checks.some(c => c.lvl === "bad" && /lower wing/.test(c.msg)), "a guard leg on a lower wing is an error");
  const deep = build(Object.assign(P0(), C.BS_QUICK.baja.set, { bgPin: 29 })); ok(deep.S.checks.some(c => c.lvl === "bad" && /socket/.test(c.msg)), "a socket deeper than the body is an error");
  // a stretched profile deepens the top chamfer: the pins deepen so the cross screws still land on the flat face
  { const P = Object.assign(P0(), C.BS_QUICK.baja.set), g0 = build(P), st = build(Object.assign({}, P, { bfStretch: 140 })), I = st.S.info.body;
    ok(g0.S.info.body.guard.pin === 10 && !g0.S.checks.some(c => /pins are/.test(c.msg)), "baja at 100 %: the pins stay at the set 10");
    ok(I.guard.pin > 10 && I.guard.pin <= 24 && st.S.checks.some(c => c.lvl === "info" && /pins are .* deep \(set 10\)/.test(c.msg)), `baja stretched 140 %: the pins deepen to ${I.guard.pin} and say so`);
    ok(!st.S.checks.some(c => c.lvl !== "info") && st.S.parts.every(p => p.watertight), "baja stretched 140 %: no warnings, every part closed"); }
  const fold = build(Object.assign(P0(), C.BS_QUICK.baja.set, { bgR: 2 })); ok(fold.S.checks.some(c => c.lvl === "bad" && /bend radius/.test(c.msg)), "a guard bend tighter than its tube folds: an error");
  const bar = build(Object.assign({}, base, { bpUse: "", bfTop: 34 })); ok(bar.S.checks.some(c => c.lvl === "bad" && /runs into the bumper body/.test(c.msg)), "a crossing bar through the bosses is an error");
  const rel = C.bsRelevance(Object.assign(P0(), { bsStyle: "bars" })); ok(C.BF_KEYS.every(k => rel[k]), "the body keys are greyed unless the style is the body");
  const rel2 = C.bsRelevance(Object.assign(P0(), C.BS_QUICK.plate.set)); ok(!rel2.bfW && !rel2.bfTop && !rel2.bfStretch && rel2.bgOD && rel2.bsWing, "with the body: its keys live, guard keys greyed (no guard), the v0.4 wings greyed");
  // random bodies with guards never throw; the parts are closed or an error says why
  let n = 0, good = 0;
  for (let k = 0; k < (quick ? 8 : 30); k++) { const P = Object.assign(P0(), randBody(), { bkOn: R() < 0.6, bgKind: pickOf(["hoop", "prerunner", "bull", "ranch"]), bgFix: pickOf(["m2", "m3", "glue"]), bgOD: r2(U(4, 6)), bgH: r2(U(15, 50)), bgSpan: r2(U(50, 110)), bgLean: r2(U(0, 15)) });
    P.bfWc = r2(U(90, P.bfW)); P.bfKick = r2(U(0, Math.max(0, P.bfH - 8))); n++;
    let g; try { g = build(P); } catch (e) { ok(false, `guarded body ${k} threw: ${e.message}`); continue; }
    if (watertight(g.S.parts) || g.S.checks.some(c => c.lvl === "bad")) good++; else ok(false, `guarded body ${k}: a part is open and no error says so — ${g.S.parts.map(p => p.id + ":" + p.openEdges).join(",")}`); }
  ok(good === n, `${good}/${n} random guarded bodies built closed or flagged`);
}


/* ---------------- part 3: v0.5.4 (Bumper_Gap_Hook_Bores_Width_Spec.md §7) ---------------- */
const R4 = rng(20261123), U4 = (a, b) => a + (b - a) * R4(), pick4 = a => a[Math.floor(R4() * a.length)];
const OLD = loadCurrent(["deps.js", "plate2d.js", "standoff.js", "bumper-core.js", path.join(__dirname, "oracle-v0.5.3", "bumper-body.js"), path.join(__dirname, "oracle-v0.5.3", "bumper-styles.js")]);
const buildWith = (K, Q) => { const BM = K.bsModel(Q), uses = K.bsUses(Q, BM), holes = BM.holes.filter((h, i) => uses[i] === "bar"), bars = holes.length ? K.barsBuild(Q, { holes }) : [];
  return { BM, uses, bars, S: K.bsBuild(Q, BM, K.barLength(Q), bars), M: K.bsMountMesh(Q) }; };
// v0.5.5: Auto and the 45° bevel build straight lines now; against an older oracle, compare with Lift shape: Smooth curve (v0.5.4's lift, byte for byte)
const smooth = P => Object.assign({}, P, { bfKickMode: "smooth" });
const boreArea = r => 14 * r * r * Math.sin(2 * Math.PI / 28); // the 28-gon the bores are cut with
const randBody4 = () => { const P = Object.assign(P0(), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare", bfW: r2(U4(110, 240)), bfH: r2(U4(16, 40)), bfTop: r2(U4(-30, 40)),
  bfStretch: pick4([100, 100, r2(U4(50, 200))]), bfAnchor: pick4(["top", "bottom", "centre"]), bfD: r2(U4(14, 30)), bfSweep: r2(U4(0, 45)), bfTipD: r2(U4(0.5, 1)), bfPose: pick4(["auto", "auto", "top", "bottom"]),
  bpEarOn: R4() < 0.8, bfBoss: r2(U4(10, 14)) }); P.bfWc = r2(U4(84, P.bfW)); P.bfKick = r2(U4(0, Math.max(0, P.bfH - 8))); return P; };

section("14. v0.5.4 off = v0.5.3 (Lift shape: Smooth curve on both), and the matching bores add only bores");
{
  let same = 0, bored = 0, n = 0;
  for (let k = 0; k < (quick ? 30 : 120); k++) {
    const P = smooth(randBody4()), b = buildWith(OLD, P), a = buildWith(C, P), pa = a.S.parts[0], pb = b.S.parts[0]; n++;
    if (!pa || !pb) { ok(!pa && !pb, `body ${k}: both build or neither`); continue; }
    const full = a.S.info.bores.full;
    if (!full.length) { if (fp(pa.pos) === fp(pb.pos)) same++; else ok(false, `body ${k}: no extra bore, yet the body differs from v0.5.3`); continue; }
    const r = (+P.bbBoreCustom || 2.75) / 2, d = (+P.bbEngage || 8) + 1, want = 2 * full.length * boreArea(r) * d;
    if (Math.abs((pb.vol - pa.vol) - want) < 1e-3 * Math.max(1, want) && pa.watertight) bored++; else ok(false, `body ${k}: the difference is not just the ${full.join("+")} bores (${(pb.vol - pa.vol).toFixed(3)} vs ${want.toFixed(3)})`);
  }
  ok(same + bored === n, `${n} random bodies: ${same} byte-identical to v0.5.3 (nothing extra covered), ${bored} differ only by their matching bores`);
  let q = 0; Object.keys(C.BF_STYLES).forEach(k => { const P = smooth(Object.assign(P0(), C.BS_QUICK[k].set)), b = buildWith(OLD, P), a = buildWith(C, P), full = a.S.info.bores.full;
    const want = 2 * full.length * boreArea(1.375) * 9; if (full.join() === "Hook" && Math.abs((b.S.parts[0].vol - a.S.parts[0].vol) - want) < 1e-3 * want) q++; else ok(false, `${k}: extra bores ${full.join("+")}`); });
  ok(q === Object.keys(C.BF_STYLES).length, `every body quick build: the hook hole is bored to match (${q}), nothing else changes`);
  ok(["comp", "prerunner", "winch"].every(k => { const P = Object.assign(P0(), C.BS_LEGACY_SETS[k].set), a = buildWith(C, P), b = buildWith(OLD, P);
    return a.S.parts.every((p, i) => fp(p.pos) === fp(b.S.parts[i].pos)); }), "beam, tube and plate quick-build settings: byte-identical (they cover no extra hole)");
  let m = 0; for (let k = 0; k < (quick ? 20 : 80); k++) { const P = Object.assign(randMount(), C.BS_DEFAULTS); if (fp(C.bsMountMesh(P).pos) === fp(OLD.bsMountMesh(P).pos)) m++; }
  ok(m === (quick ? 20 : 80), `${m} random mounts with the hook kept: mount meshes byte-identical to v0.5.3`);
}

section("15. Recovery hook: Ear + hole · Hole only · None");
{
  const base = P0(), off = Object.assign({}, base, { bpHookOn: false }), M = C.bsMountMesh(off), BM = M.BM;
  const ref = C.prismMesh(BM.outline.pts, BM.holes.concat([BM.slot]), off.bpT);
  ok(BM.hookOff && fp(M.pos) === fp(ref.pos), "None: the plate is its outline minus the bar holes and the slot (no hook hole)");
  ok(!BM.ear && !BM.allHoles.some(h => h.id === "Hook") && BM.minLandWho !== "Hook", "None: no ear, the hook is in no hole list, the land readout leaves it out");
  ok(!C.bumperChecks(Object.assign({}, off, { bpEarOn: false }), BM, null).some(c => /Hook|hook/.test(c.msg)), "None: no hook check fires");
  { const st = C.meshStats(M); ok(st.vol > 0 && C.manifoldCheck(M).badEdges === 0, "None: the plate is closed"); }
  const hole = Object.assign({}, base, { bpEarOn: false }), Mh = C.bsMountMesh(hole);
  ok(fp(Mh.pos) === fp(C.buildBumperMesh(hole).pos), "Hole only: today's ear-off build, byte for byte");
  ok(C.bumperChecks(hole, Mh.BM, null).some(c => c.lvl === "bad" && /Hook is cut/.test(c.msg)) && !C.bsInPoly(Mh.BM.outline.pts, Mh.BM.hook.x, Mh.BM.hook.y), "Hole only with the hook outside the plate: the bad check, and the template filter drops it");
  const dn = Object.assign({}, off, { bpArmDir: "down" }), Md = C.bsMountMesh(dn); ok(Md.BM.hookOff && C.manifoldCheck(Md.core).badEdges === 0, "None with the arm down: closed, no hook");
  const body = Object.assign(P0(), C.BS_QUICK.plate.set, { bpHookOn: false }), g = build(body);
  ok(!g.S.info.bores.full.length && !g.S.info.bores.hookCovered && !g.S.checks.some(c => /hook/i.test(c.msg)), "None with a body: no hook bore, no hook line");
  const kept = build(Object.assign(P0(), C.BS_QUICK.plate.set)); ok(kept.S.checks.some(c => c.lvl === "info" && c.id === "hookMode" && /Remove the hook ear/.test(c.msg)), "hook kept under a body: the info line offers to remove it");
}

section("16. Body-panel gap");
{
  const saved = Object.assign(P0(), { bpBars: "0, 0\n1.154, 16.4596", bbCount: 2, bpRailL: 60, bpFillet: 10, bsStyle: "body", bsA: "1,2", bfW: 180, bfWc: 160, bfTop: 33, bfAnchor: "centre", bfSweep: 22, bfGapOn: true });
  { const g = build(saved), G = g.S.info.body.gap, p = g.S.parts[0];
    ok(Math.abs(G.x0 - 12) < 1e-9 && Math.abs(G.x1 - 15) < 1e-9 && Math.abs(G.floor - 11) < 1e-9 && Math.abs(G.depth - 22) < 1e-9 && Math.abs(G.bridge - 6) < 1e-9, `the reference link with the gap: x ${G.x0}–${G.x1}, floor ${G.floor}, ${G.depth} deep, bridge ${G.bridge}`);
    ok(Math.abs(G.closeY - (80 + 3 / Math.tan(22 * Math.PI / 180))) < 1e-9 && p.watertight && p.tokens.includes("gp3"), `closes at ±${G.closeY.toFixed(2)}; watertight; gp3 token`);
    ok(g.S.checks.every(c => c.lvl === "info"), "no warnings"); }
  // the gap box is empty: no triangle reaches into it (vertices, edge midpoints, centroid)
  const emptyGap = (p, G, L, bw) => { const inBox = (x, y, z) => x > G.x0 + 0.02 && x < G.x1 - 0.02 && Math.abs(y) > L / 2 - bw + 0.02 && Math.abs(y) < L / 2 - 0.02 && z > G.floor + 0.02 && z < G.top - 0.02;
    const q = p.pos; for (let i = 0; i < q.length; i += 9) { const v = [0, 1, 2].map(k => [q[i + 3 * k], q[i + 3 * k + 1], q[i + 3 * k + 2]]), pts = v.concat([0, 1, 2].map(k => v[k].map((c, j) => (c + v[(k + 1) % 3][j]) / 2)), [v[0].map((c, j) => (c + v[1][j] + v[2][j]) / 3)]);
      if (pts.some(t => inBox(t[0], t[1], t[2]))) return false; } return true; };
  let n = 0, good = 0;
  for (let k = 0; k < (quick ? 40 : 200); k++) {
    const P = Object.assign(randBody4(), { bfGapOn: true, bfGapW: r2(U4(2, 7)), bfGapBridge: r2(U4(3, 10)), bpHookOn: R4() < 0.6 }); let g;
    try { g = build(P); } catch (e) { ok(false, `gap body ${k} threw: ${e.message}`); continue; }
    const G = g.S.info.body && g.S.info.body.gap; if (!G || !G.cut) continue; n++;
    const B = g.S.info.body, S0 = C.bfSection(B.B, 0), lo = Math.max(S0.zb, B.z0), L = C.barLength(P), bw = Math.min(Math.max(2, +P.bfBoss), L / 2);
    const autoOK = G.floor >= lo + P.bfGapBridge - 1e-9 && Math.abs(G.floor - G.auto) < 1e-9;
    const boresOK = g.S.info.bores.full.every(id => { const h = id === "Hook" ? g.BM.hook : g.BM.holes[+id.slice(1) - 1]; return !(h.x + 1.375 + 1.6 > G.x0 && h.x - 1.375 - 1.6 < G.x1) || h.y + 1.375 + 1.6 <= G.floor + 1e-9; });
    const flagged = g.S.checks.some(c => c.lvl === "bad");
    if (g.S.parts[0].watertight && autoOK && boresOK && (flagged || emptyGap(g.S.parts[0], G, L, bw))) good++;
    else ok(false, `gap body ${k}: watertight ${g.S.parts[0].watertight}, auto ${autoOK}, bores ${boresOK}, empty ${emptyGap(g.S.parts[0], G, L, bw)}`);
  }
  ok(good === n, `${good}/${n} random bodies with a gap: closed, Auto floor by the rules, kept bores untouched, the gap empty (or an error says why)`);
  const plate = Object.assign(P0(), C.BS_QUICK.plate.set, { bfGapOn: true }), has = (P, lvl, re) => build(P).S.checks.some(c => c.lvl === lvl && re.test(c.msg));
  ok(has(Object.assign({}, plate, { bpHookOn: false, bfGapBridge: 2 }), "bad", /bridge/), "a bridge under 3: an error");
  ok(has(Object.assign({}, plate, { bpHookOn: false, bfGapBridge: 4 }), "warn", /bridge/), "a bridge of 3–5: a warning");
  ok(has(Object.assign({}, plate, { bfGapW: 12 }), "bad", /bore wall/), "a gap into an anchor bore's wall: an error");
  { const P = Object.assign({}, plate, { bfGapW: 9 }), g = build(P), G = g.S.info.body.gap;
    ok(g.S.checks.some(c => c.lvl === "bad" && /runs into the mount plate/.test(c.msg)) && G.roomX > P.bfX, `a gap into the mount plate: an error, Make room offers back face ${G.roomX}`);
    const fixed = build(Object.assign({}, P, { bfX: G.roomX })); ok(!fixed.S.checks.some(c => c.lvl === "bad"), "Make room clears it"); }
  ok(has(Object.assign({}, plate, { bfGapZ: "-3" }), "info", /can't go below/), "a typed floor under Auto: held at Auto, and said so");
  ok(has(Object.assign({}, plate, { bfGapW: 2 }), "warn", /no clearance/), "a 2 mm gap: a warning");
  ok(has(Object.assign({}, plate, { bfGapZ: "40" }), "warn", /no room/), "a floor at the top: no gap, and said so");
  ok(has(Object.assign({}, saved, { bpBars: "0, 0\n1, 9", bfTop: 12, bfH: 20, bfGapBridge: 3 }), "info", /hook ear holds the floor up/), "under 10 deep because of the ear: the info line names it");
  const depths = {}; Object.keys(C.BF_STYLES).forEach(k => { const a = build(Object.assign(P0(), C.BS_QUICK[k].set, { bfGapOn: true })).S.info.body.gap, b = build(Object.assign(P0(), C.BS_QUICK[k].set, { bfGapOn: true, bpHookOn: false })).S.info.body.gap; depths[k] = [a.depth, b.depth]; });
  ok(Object.values(depths).every(([a]) => a >= 13.8 && a <= 16), `hook kept: every body quick build's gap is 13.9–15.9 deep (${Object.values(depths).map(d => d[0].toFixed(1)).join(", ")})`);
  ok(Object.entries(depths).every(([k, [, b]]) => k === "lowered" ? b > 30 : b >= (k === "frame" ? 14 : 18) && b <= 24.01), `hook removed: 18–24 deep (the lowered plate ${depths.lowered[1].toFixed(1)}, the 22 tall frame-width one ${depths.frame[1].toFixed(1)})`);
  { const P = Object.assign({}, plate, { bpHookOn: false, bkOn: false }), g = build(P), I = g.S.info.body, G = I.gap, bw = 10;
    const ov = C.bfOverhang(g.S.parts[0].print), ov0 = C.bfOverhang(build(Object.assign({}, P, { bfGapOn: false })).S.parts[0].print), add = ov - ov0;
    ok(I.pose === "top" && add > 0 && add <= 2 * (G.W + 1.5) * bw + 0.5, `printed upside down: the gap adds only its floor as overhang (${add.toFixed(1)} mm²: a ${G.W} mm bridge, plus the 1.5 mm of it inside the body; the bores' own ${ov0.toFixed(1)} as before)`); }
  { const a = build(saved).S.parts[0], b = build(saved).S.parts[0]; ok(fp(a.pos) === fp(b.pos), "deterministic"); }
}

section("17. Matching bores, the frame-rail presets, names");
{
  const three = Object.assign(P0(), C.BS_QUICK.plate.set, { bpHookOn: false });
  { const g = build(Object.assign({}, three, { bfTop: 37 })); ok(g.S.info.bores.full.includes("B3"), "a spare B3 the bosses cover fully: bored"); }
  { const g = build(Object.assign({}, three, { bfTop: 32 })); ok(g.S.info.bores.partial.includes("B3") && !g.S.info.bores.full.includes("B3") && g.S.checks.some(c => /B3 sits on the edge/.test(c.msg)), "a spare B3 on the bosses' edge: no bore, and said so"); }
  { const P = Object.assign(P0(), C.BS_LEGACY_SETS.comp.set, { bpUse: ",,spare", bsBeamD: 12, bsBeamH: 56, bpHookOn: false }), g = build(P), beam = g.S.parts[0];
    ok(g.S.info.bores.full.includes("B3") && beam.watertight, "a beam tall enough to cover the spare B3: bored to match, closed"); }
  { const g = build(Object.assign(P0(), C.BS_QUICK.plate.set)), B = g.S.info.body, h = g.BM.hook, q = g.S.parts[0].pos, L = C.barLength(P0()), r = 1.375;
    let hits = 0; for (let i = 0; i < q.length; i += 3) { const d = Math.hypot(q[i] - h.x, q[i + 2] - h.y); if (Math.abs(d - r) < 1e-3 && Math.abs(q[i + 1]) <= L / 2 + 1e-6 && Math.abs(q[i + 1]) >= L / 2 - 9 - 1e-6) hits++; }
    ok(hits > 50, `the hook bore is coaxial with the plate's hook hole (${hits} bore vertices on its circle)`); }
  const fs = require("fs"), sk = fs.readFileSync(path.join(__dirname, "..", "..", "src", "skid", "skid-ui.js"), "utf8"), ui = fs.readFileSync(path.join(__dirname, "..", "..", "src", "bumper", "bumper-ui.js"), "utf8");
  const skP = [...(/RAIL_PRESETS = \[(.*?)\];/.exec(sk) || [, ""])[1].matchAll(/\["(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)"/g)].map(m => [+m[1], +m[2]]);
  const bpP = [...(/BP_RAIL_PRESETS = \[(.*?)\];/.exec(ui) || [, ""])[1].matchAll(/\[(\d+(?:\.\d+)?), (\d+(?:\.\d+)?),/g)].map(m => [+m[1], +m[2]]);
  ok(skP.length === 2 && JSON.stringify(skP) === JSON.stringify(bpP), `the Bumper tab's frame-rail presets are the Skid tab's (${bpP.map(([i, t]) => `${i}+2×${t}=${i + 2 * t}`).join(", ")})`);
  let rt = 0; for (let k = 0; k < (quick ? 100 : 900); k++) {
    const tok = [`fw${r2(U4(60, 120))}`, `bf${Math.round(U4(110, 240))}x${r2(U4(16, 40))}`, `top${r2(U4(-20, 40))}`, `sw${Math.round(U4(0, 45))}`].concat(R4() < 0.5 ? [`gp${r2(U4(2, 8))}`] : [], ["PETG"]);
    const mt = [`${r2(U4(40, 70))}x${r2(U4(20, 45))}x2.8`, "b" + Math.ceil(U4(1, 6)), pick4(["hook", "nohook", "hookhole"]), "PETG", "x2"];
    const a = N.bumperName({ tag: "S0a1b2c", kind: "bumperbody", parts: tok }), b = N.bumperName({ tag: "S0a1b2c", kind: "bumpermount", parts: mt });
    const pa = N.parseExportName(a), pb = N.parseExportName(b), da = N.describeTokens(pa), db = N.describeTokens(pb);
    if (pa.ok && pb.ok && da.some(([k]) => /Frame width/.test(k)) && !da.some(([k]) => k === "Token") && db.some(([k]) => k === "Recovery hook") && (!tok.some(t => /^gp/.test(t)) || da.some(([k]) => /Body-panel gap/.test(k)))) rt++; }
  ok(rt === (quick ? 100 : 900), `${rt} body / mount names with fw, gp and the three hook tokens parse and read back`);
}

/* ---------------- part 5: v0.5.5 (Bumper_RailFixing_StraightWings_Plate_Spec.md §7) ---------------- */
const R5 = rng(20261124), U5 = (a, b) => a + (b - a) * R5(), pick5 = a => a[Math.floor(R5() * a.length)];
const OLD4 = loadCurrent(["deps.js", "plate2d.js", "standoff.js", "bumper-core.js", path.join(__dirname, "oracle-v0.5.4", "bumper-body.js"), path.join(__dirname, "oracle-v0.5.4", "bumper-styles.js")]);
const cbm = P => { const M = C.bsMountMesh(P); return (M.core || M).BM; }; // the core's (unmirrored) model, as the UI checks it
const SAVED5 = Object.assign(P0(), require("../browser/fixtures/saved-bumper-2026-11-24.json").bumper);
const randBody5 = () => { const P = Object.assign(randBody4(), { bfKickFrom: pick5([0, r2(U5(0, 0.6))]), bfCtX: r2(U5(0, 6)), bfCtZ: r2(U5(0, 6)), bfCbX: r2(U5(0, 10)), bfCbZ: r2(U5(0, 10)), bfDrop: pick5([0, 0, r2(U5(0, 8))]) });
  P.bfKick = r2(U5(0, Math.max(0, P.bfH - 8 - P.bfDrop))); return P; };

section("18. Rail fixing: the slot tools, round holes");
{
  let m = 0, nm = quick ? 20 : 80;
  for (let k = 0; k < nm; k++) { const P = Object.assign(randMount(), C.BS_DEFAULTS, { bpSlotL: r2(U5(8, 40)), bpSlotW: pick5([2.4, 2.9, 3.4, 4.5]) }); if (fp(C.bsMountMesh(P).pos) === fp(OLD4.bsMountMesh(P).pos)) m++; }
  ok(m === nm, `${m}/${nm} random mounts with a resized slot: byte-identical to v0.5.4 (the slot is the core's own)`);
  let keep = 0; for (let k = 0; k < 200; k++) { const X = U5(-40, -10), L0 = U5(5, 40), L1 = U5(5, 50), f = C.bsSlotX(X, L0, L1, "front"), r = C.bsSlotX(X, L0, L1, "rear");
    if (Math.abs((f + L1 / 2) - (X + L0 / 2)) < 1e-9 && Math.abs((r - L1 / 2) - (X - L0 / 2)) < 1e-9 && C.bsSlotX(X, L0, L1, "centre") === X) keep++; }
  ok(keep === 200, "Keep this end: front and rear ends stay within 1e-9, the centre stays");
  { const BM = C.bsMountMesh(SAVED5).BM, R = C.bsSlotRoom(SAVED5, BM, "front"), Q = Object.assign({}, SAVED5, { bpSlotL: R.maxL, bpSlotX: C.bsSlotX(SAVED5.bpSlotX, SAVED5.bpSlotL, R.maxL, "front") }), land = C.bsMountMesh(Q).BM.slot.land;
    ok(R.maxL === 48.45 && R.maxW === 9.35 && Math.abs(land - 1.6) <= 0.05 + 1e-9, `the reference link: the longest slot keeping the front end is ${R.maxL} (land ${land.toFixed(3)}), the widest ${R.maxW}`); }
  let lg = 0, nl = quick ? 40 : 150; for (let k = 0; k < nl; k++) { const P = Object.assign(randMount(), C.BS_DEFAULTS), BM = C.bsMountMesh(P).BM, keepE = pick5(["front", "centre", "rear"]), R = C.bsSlotRoom(P, BM, keepE);
    if (R.maxL === null) { lg++; continue; } const Q = Object.assign({}, P, { bpSlotL: R.maxL, bpSlotX: C.bsSlotX(P.bpSlotX, P.bpSlotL, R.maxL, keepE) }), Bq = cbm(Q), l = Bq.slot.land, h = Bq.slot, gap = Math.min(l, ...Bq.holes.concat(Bq.hookOff ? [] : [Bq.hook]).map(o => C.segDist(h.x - h.hl, h.y, h.x + h.hl, h.y, o.x, o.y) - h.r - o.r));
    if (gap >= BM.limit - 1e-6 && gap <= BM.limit + 0.3) lg++; else ok(false, `longest slot ${k}: land ${gap.toFixed(3)} (limit ${BM.limit})`); }
  ok(lg === nl, `${nl} random mounts: Longest slot that fits keeps the land limit (to its 0.05 rounding)`);
  { const H = Object.assign({}, SAVED5, { bpRailFix: "holes" }), M = C.bsMountMesh(H), BM = M.BM, ref = C.prismMesh(BM.outline.pts, BM.holes.concat(BM.hookOff ? [] : [BM.hook], BM.railHoles), H.bpT);
    ok(fp(M.pos) === fp(ref.pos) && BM.railHoles.map(h => h.id).join() === "R1,R2" && !BM.allHoles.some(h => h.id === "Slot"), "round holes: the plate is the outline minus bar holes + hook + R1, R2 (no slot)");
    ok(Math.abs(BM.railHoles[0].x - (-24.55 - 25.85 / 2)) < 1e-9 && Math.abs(BM.railHoles[1].x - (-24.55 + 25.85 / 2)) < 1e-9, "two holes at the measured slot's end centres");
    const far = Object.assign({}, H, { bpRailXs: "-62, -20" }), Mf = C.bsMountMesh(far); ok(C.bsRailChecks(far, (Mf.core || Mf).BM).some(c => c.lvl === "bad" && /^R1 is cut by the plate edge/.test(c.msg)), "a hole off the arm: the land check names R1");
    ok(C.bsRailChecks(Object.assign({}, H, { bpRailP: 3 }), cbm(Object.assign({}, H, { bpRailP: 3 }))).some(c => c.lvl === "bad" && /R1 and R2 overlap: make the pitch 5 or more/.test(c.msg)), "overlapping holes: an error naming the pitch");
    ok(C.bsRailChecks(Object.assign({}, H, { bpRailN: 1 }), cbm(Object.assign({}, H, { bpRailN: 1 }))).some(c => c.lvl === "info" && /One rail hole/.test(c.msg)), "one hole: the info line");
    ok(C.bsRailChecks(Object.assign({}, SAVED5, { bpSlotL: 80 }), cbm(SAVED5)).some(c => /reaches past the rail arm \(it ends at -60\.00\)/.test(c.msg)), "a slot typed past the arm: the error with the arm's end");
    const dn = Object.assign({}, H, { bpArmDir: "down" }), Md = C.bsMountMesh(dn); ok(C.manifoldCheck(Md.core).badEdges === 0 && Md.BM.railHoles.every((h, i) => Math.abs(h.y - BM.railHoles[i].y) < 1e-9), "round holes with the arm down: closed, the holes where they were typed"); }
  let rh = 0, nr = 0; for (let k = 0; k < (quick ? 50 : 200); k++) {
    const n = 1 + Math.floor(R5() * 6), d = pick5([2.4, 2.9, 3.4, 4.5]), P = Object.assign(randMount(), C.BS_DEFAULTS, { bpRailFix: "holes", bpRailN: n, bpRailD: d, bpRailL: r2(U5(42, 80)), bpRailH: r2(U5(10, 16)), bpRailP: r2(U5(d + 1.7, 14)), bpHookOn: R5() < 0.6 });
    if (R5() < 0.4) P.bpRailXs = Array.from({ length: n }, (_, i) => r2(-8 - i * (d + 2 + U5(0, 6)))).join(", ");
    const M = C.bsMountMesh(P), bad = C.bsRailChecks(P, (M.core || M).BM).concat(C.bumperChecks(Object.assign({}, P, { bpEarOn: P.bpHookOn === false ? false : P.bpEarOn }), (M.core || M).BM, null)).some(c => c.lvl === "bad"); nr++;
    if (bad || C.manifoldCheck(M.core || M).badEdges === 0) rh++; else ok(false, `rail holes ${k}: open with no error (${n} × Ø${d}, ${P.bpRailXs || "pitch " + P.bpRailP})`); }
  ok(rh === nr, `${nr} random arms × 1–6 holes (even pitch and typed positions): closed, or an error says why`);
  ok(C.bsBoltOf(3.4) === "M3" && C.bsBoltOf(2.9) === "M2.5" && C.bsBoltOf(3.05) === "M2.5" && C.bsBoltOf(4.5) === "M4" && C.bsBoltOf(2) === null, "the bolt size from the width");
}

section(`19. Straight lines (${quick ? 60 : 300} random bodies), Smooth = v0.5.4, Auto`);
{
  let n = 0, good = 0;
  const planar = tri => { const side = tri.length - 8; for (let i = 0; i < side; i += 2) { const [a, b, c] = tri[i], q = tri[i + 1], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const nn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...nn); if (l < 1e-9) continue;
    for (const p of q) if (Math.abs((nn[0] * (p[0] - a[0]) + nn[1] * (p[1] - a[1]) + nn[2] * (p[2] - a[2])) / l) > 1e-6) return false; } return true; };
  for (let k = 0; k < (quick ? 60 : 300); k++) {
    const P = Object.assign(randBody5(), { bfKickMode: pick5(["straight", "bevel", "auto"]) }), { B, PO } = resolved(P), tri = C.bfBodyTris(B), st = C.bfSoupStats(posOf(tri)); n++;
    const ys = [B.Wc / 2 + 1e-3, (B.Wc + B.W) / 4, B.W / 2 - 1e-3].map(y => C.bfSection(B, y)), ch = ys.every(S => ["ctx", "ctz", "cbx", "cbz"].every(k2 => Math.abs(S[k2] - ys[0][k2]) < 1e-12));
    const ov = B.drop > 0 || PO.pose !== "top" || P.bfKickMode === "bevel" || P.bfKickMode === "straight" && PO.pose !== "top" ? 0 : C.bfOverhang(printOf(posOf(tri), "top"));
    if (B.straight && st.watertight && st.vol > 0 && planar(tri) && ch && ov < 1e-6) good++;
    else ok(false, `straight body ${k}: closed ${st.watertight}, planar ${planar(tri)}, chamfers ${ch}, overhang ${ov.toFixed(2)} (${B.kickMode}, ${PO.pose})`);
  }
  ok(good === n, `${good}/${n} random Straight / Bevel / Auto bodies: every face flat (no twisted quads), one chamfer size along the caps, closed, no overhang upside down`);
  let sm = 0, ns = quick ? 30 : 120; for (let k = 0; k < ns; k++) { const P = smooth(randBody5()), a = buildWith(C, P), b = buildWith(OLD4, P); if (a.S.parts[0] && b.S.parts[0] ? fp(a.S.parts[0].pos) === fp(b.S.parts[0].pos) : !a.S.parts[0] && !b.S.parts[0]) sm++; }
  ok(sm === ns, `${sm}/${ns} random bodies with Lift shape: Smooth curve: byte-identical to v0.5.4`);
  ok(Object.keys(C.BF_STYLES).every(k => { const P = smooth(Object.assign(P0(), C.BS_QUICK[k].set)), a = buildWith(C, P), b = buildWith(OLD4, P); return a.S.parts.every((p, i) => fp(p.pos) === fp(b.S.parts[i].pos)); }), "every body quick build with Smooth curve: v0.5.4's bytes (body and guard)");
  let au = 0; Object.keys(C.BF_STYLES).forEach(k => { const g = build(Object.assign(P0(), C.BS_QUICK[k].set)), I = g.S.info.body;
    if (I.B.kickMode === (I.pose === "top" ? "straight" : "bevel") && g.S.parts.every(p => p.watertight) && !g.S.checks.some(c => c.lvl === "bad")) au++; else ok(false, `${k}: Auto ${I.B.kickMode} printed ${I.pose}`); });
  ok(au === Object.keys(C.BF_STYLES).length, "every body quick build: Auto is straight upside down, bevel right way up; closed, no errors");
  { const g = build(SAVED5), I = g.S.info.body; ok(I.B.kickMode === "straight" && g.S.parts.every(p => p.watertight) && Math.abs(I.lift.ang - 45) < 1e-9 && Math.abs(I.lift.run - 15) < 1e-9, "the reference link: straight, closed, a 45° ramp over the whole 15 mm cap"); }
  { const P = Object.assign({}, SAVED5, { bfPose: "bottom", bfKickMode: "straight", bfKickFrom: 0, bfKick: 4 }), g = build(P);
    ok(g.S.checks.some(c => /the 14\.93° straight ramp needs supports/.test(c.msg)) && g.S.info.body.supports.includes("the wing lift"), "a hand-picked straight ramp under 45°, right way up: needs supports, and said so"); }
}

section("20. License-plate recess");
{
  const plateBox = (p, PL) => { const q = p.pos, x0 = PL.xf - PL.depth; let y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity, xm = Infinity;
    for (let i = 0; i < q.length; i += 3) { const x = q[i], y = q[i + 1], z = q[i + 2]; if (x < PL.xf - 1e-4 && x > x0 - 0.2 && Math.abs(y - PL.y) < PL.Wp / 2 + 0.5 && Math.abs(z - PL.z) < PL.Hp / 2 + 0.5) { if (Math.abs(x - x0) < 1e-4) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } xm = Math.min(xm, x); } }
    return { w: y1 - y0, h: z1 - z0, depth: PL.xf - xm }; };
  let n = 0, good = 0;
  for (const sc of ["8", "10", "12", "16", "18", "24", "custom"]) for (const dep of ["", "0.8", "2"]) for (const pos of ["centre", "offset"]) {
    const P = Object.assign({}, SAVED5, { bfH: 40, bfTop: 30, bfPlateOn: true, bfPlateScale: sc, bfPlateDepth: dep, bfPlatePos: pos, bfPlateY: 20, bfPlateW: 33, bfPlateH: 16.5 }), g = build(P), b = g.S.parts[0], PL = g.S.info.body.plate, m = plateBox(b, PL); n++;
    const s = sc === "custom" ? null : +sc, W = s ? 304.8 / s : 33, Hh = s ? 152.4 / s : 16.5, d = dep === "" ? 1.2 : +dep;
    if (b.watertight && Math.abs(m.w - (W + 0.4)) < 0.01 && Math.abs(m.h - (Hh + 0.4)) < 0.01 && Math.abs(m.depth - d) < 0.01 && Math.abs(PL.z - (PL.lo + PL.hi) / 2) < 1e-9 && PL.y === (pos === "offset" ? 20 : 0)) good++;
    else ok(false, `plate ${sc} ${dep || "flush"} ${pos}: closed ${b.watertight}, pocket ${m.w.toFixed(3)} × ${m.h.toFixed(3)} × ${m.depth.toFixed(3)} (want ${(W + 0.4).toFixed(3)} × ${(Hh + 0.4).toFixed(3)} × ${d})`); }
  ok(good === n, `${good}/${n} recesses (every scale and Custom, flush and typed depths, centred and offset): the pocket measures (W + 2·fit) × (H + 2·fit) × depth to 0.01 on the mesh, Auto height = the flat face's middle, closed`);
  const has = (P, lvl, re) => build(P).S.checks.some(c => c.lvl === lvl && re.test(c.msg)), on = Object.assign({}, SAVED5, { bfPlateOn: true });
  ok(has(Object.assign({}, on, { bfPlateScale: "8" }), "bad", /The 1\/8 plate \(19\.45 with its fit\) is taller than the flat face \(18\.25\): use 1\/10 or smaller/), "1/8 on the reference link: taller than the flat face");
  ok(has(Object.assign({}, on, { bfPlatePos: "offset", bfPlateY: 75 }), "bad", /runs onto the wrapped ends: keep it within ±85/), "offset onto the wrapped ends: the error");
  ok(has(Object.assign({}, on, { bfPlateZ: 15 }), "bad", /runs onto the top chamfer/), "a typed height onto the chamfer: the error");
  ok(has(Object.assign({}, on, { bkOn: true, bkS: 24 }), "bad", /runs into the shackle tab/), "into a shackle tab: the error");
  ok(has(Object.assign({}, on, { bgKind: "hoop", bgSpan: 20, bgFix: "m3" }), "bad", /guard's cross screw/), "into a guard cross screw: the error");
  ok(has(Object.assign({}, on, { bfPlateDepth: 22.8 }), "warn", /Only 1\.20 mm of body behind the plate/), "under 2 mm behind: the warning");
  ok(has(Object.assign({}, on, { bfPlateHoles: "2" }), "info", /holes are 0\.55 mm: too small to print cleanly/), "1/10 holes: the info line");
  { const g = build(Object.assign({}, on, { bfPlateHoles: "4" })), PL = g.S.info.body.plate, hz = PL.z + 15.24 / 2 - 0.9, hx = 15.24 - 8;
    ok(PL.holes.length === 4 && [[-hx, hz], [hx, hz], [-hx, 2 * PL.z - hz], [hx, 2 * PL.z - hz]].every(([y, z], i) => Math.abs(PL.holes[i].y - y) < 1e-9 && Math.abs(PL.holes[i].z - z) < 1e-9) && Math.abs(PL.holes[0].d - 0.65) < 1e-9 && g.S.parts[0].watertight,
      "4 holes in the generator's layout (8 in from the sides, 0.9 down from the top), Ø0.55 + 0.1, closed"); }
  { const a = build(on), b = build(smooth(on)); const sp = g => { const PL = g.S.info.body.plate; return (PL.hi - PL.lo - PL.Hp) / 2; };
    ok(Math.abs(sp(b) - 0.68) < 0.005 && Math.abs(sp(a) - 1.305) < 0.005 && !a.S.checks.some(c => c.lvl !== "info"), `the reference link, 1/10: ${sp(a).toFixed(2)} to spare above and below (straight lines; ${sp(b).toFixed(2)} with the smooth curve's chamfers), no warnings`); }
  ok(build(on).S.parts[0].tokens.includes("lp10") && build(Object.assign({}, on, { bfPlateScale: "custom" })).S.parts[0].tokens.includes("lp30x15"), "lp10 / lp30x15 tokens");
}

section(`21. Depth (front to back) and the names`);
{
  let ex = 0; for (let k = 0; k < 100; k++) { const P = Object.assign(randBody5(), { bfDStretch: r2(U5(40, 250)) }), B = C.bfSpec(P), B1 = C.bfSpec(Object.assign({}, P, { bfDStretch: 100 })), f = P.bfDStretch / 100;
    if (Math.abs(B.D - B1.D * f) < 1e-9 && Math.abs(B.ctx - B1.ctx * f) < 1e-9 && Math.abs(B.cbx - B1.cbx * f) < 1e-9 && B.xb === B1.xb && B.ctz === B1.ctz && B.cbz === B1.cbz && B.H === B1.H) ex++; }
  ok(ex === 100, "the stretch scales the depth and the chamfers' back sizes exactly; the back face, heights and chamfers' heights stay");
  let n = 0, good = 0;
  for (let k = 0; k < (quick ? 30 : 100); k++) {
    const P = Object.assign(randBody5(), { bfDStretch: r2(U5(60, 200)), bgKind: pick5(["none", "ranch", "hoop"]), bgFix: pick5(["glue", "m2"]), bfPlateOn: R5() < 0.5, bfPlateScale: pick5(["10", "12", "16"]) }); let g;
    try { g = build(P); } catch (e) { ok(false, `depth ${k} threw: ${e.message}`); continue; } n++;
    const b = g.S.parts.find(p => p.id === "body"), I = g.S.info.body, L = C.barLength(P), bw = Math.min(Math.max(2, +P.bfBoss), L / 2);
    let behind = 0; for (let q = 0; q < b.pos.length; q += 3) if (b.pos[q] < P.bfX - 1e-4 && !(Math.abs(b.pos[q + 1]) >= L / 2 - bw - 1e-4 && Math.abs(b.pos[q + 1]) <= L / 2 + 1e-4) && Math.abs(b.pos[q + 1]) <= I.B.Wc / 2) behind++;
    if (g.S.parts.every(p => p.watertight) && C.bfSection(I.B, 0).xb === P.bfX && behind === 0) good++; else ok(false, `depth ${k}: closed ${g.S.parts.map(p => p.watertight)}, ${behind} centre vertices behind the back face`); }
  ok(good === n, `${good}/${n} random depths × stretches (with guards and recesses): closed, the body's back face stays at Back face`);
  const has = (P, lvl, re) => build(P).S.checks.some(c => c.lvl === lvl && re.test(c.msg));
  ok(has(Object.assign({}, SAVED5, { bfD: 8 }), "warn", /The tips are 6\.4 deep \(0\.8 of 8\): thin and easy to snap/), "tips under 8 deep: the warning names the depth");
  ok(has(Object.assign({}, SAVED5, { bfD: 10, bfTipD: 1, bfCbX: 8, bfCbZ: 12, bfKick: 0 }), "info", /The approach chamfer is capped at 4\.5 back \(45 % of the tips' 10\)/), "a chamfer the depth caps: the info line");
  { const a = build(Object.assign({}, SAVED5, { bfDStretch: 125 })), I = a.S.info.body; ok(I.depth.D === 30 && Math.abs(I.depth.tip - 24) < 1e-9 && a.S.parts[0].tokens.includes("d30") && I.B.xb === SAVED5.bfX, "the reference link at 125 %: 30 deep, tips 24, d30, the back face at 15"); }
  ok(!build(Object.assign(P0(), C.BS_QUICK.plate.set)).S.parts[0].tokens.some(t => /^d\d/.test(t)), "the default depth (22) adds no d token");
  let rt = 0; for (let k = 0; k < (quick ? 100 : 900); k++) {
    const sl = `sl${r2(U5(8, 60))}x${pick5([2.4, 2.9, 3.4, 4.5])}`, rh = `rh${1 + Math.floor(R5() * 6)}d${pick5([2.4, 3.4])}` + pick5(["", "c", `p${r2(U5(5, 30))}`]);
    const tok = [`fw${r2(U5(60, 120))}`, `bf${Math.round(U5(110, 240))}x${r2(U5(16, 40))}`].concat(R5() < 0.5 ? [`d${r2(U5(10, 40))}`] : [], [`top${r2(U5(-20, 40))}`, `sw${Math.round(U5(0, 45))}`, pick5(["k", "kb", "kc"]) + r2(U5(1, 20))],
      R5() < 0.5 ? [pick5([`lp${pick5([8, 10, 12, 16, 18, 24])}`, `lp${r2(U5(10, 40))}x${r2(U5(5, 20))}`])].concat(R5() < 0.5 ? [`lpd${r2(U5(0.4, 3))}`] : [], R5() < 0.5 ? [`lpy${pick5(["+", "-"])}${r2(U5(1, 40))}`] : []) : [], ["PETG"]);
    const mt = [`${r2(U5(40, 70))}x${r2(U5(20, 45))}x2.8`, "b3", "hook", pick5([sl, rh]), "PETG", "x2"];
    const a = N.bumperName({ tag: "S0a1b2c", kind: "bumperbody", parts: tok }), b = N.bumperName({ tag: "S0a1b2c", kind: "bumpermount", parts: mt });
    const pa = N.parseExportName(a), pb = N.parseExportName(b), da = N.describeTokens(pa), db = N.describeTokens(pb);
    if (pa.ok && pb.ok && !da.some(([k2]) => k2 === "Token") && !db.some(([k2]) => k2 === "Token") && db.some(([k2]) => /^Rail (slot|holes)/.test(k2))) rt++; else ok(false, `name ${k}: ${a} / ${b}`); }
  ok(rt === (quick ? 100 : 900), `${rt} body / mount names with sl, rh, d, kc, lp, lpd, lpy parse and read back`);
}

/* ---------------- v0.8.2: the solid mount block (plate to plate, bores through) ---------------- */
section("22. Solid mount block: one block between the plates, every bore through it");
{
  const sameMesh = (a, b) => a.length === b.length && Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength));
  // crossings of a ray from p toward -x: odd = inside (the block is the only shell behind the body's back face)
  const inside = (pos, p) => { const py = p[1] + 1.37e-4, pz = p[2] + 2.11e-4; let n = 0;
    for (let i = 0; i < pos.length; i += 9) { const a = [pos[i + 1], pos[i + 2]], b = [pos[i + 4], pos[i + 5]], c = [pos[i + 7], pos[i + 8]];
      const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-12) continue;
      const u = ((b[0] - py) * (c[1] - pz) - (c[0] - py) * (b[1] - pz)) / d, v = ((c[0] - py) * (a[1] - pz) - (a[0] - py) * (c[1] - pz)) / d, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue; const x = u * pos[i] + v * pos[i + 3] + w * pos[i + 6]; if (x < p[0]) n++; }
    return n % 2 === 1; };
  const base = Object.assign(P0(), C.BS_QUICK.plate.set), L = C.barLength(base), BM = C.bsModel(base), A = C.bsAnchors(base, BM);
  const two = build(base), one = build(Object.assign({}, base, { bfBossSolid: true }));
  const b2 = two.S.parts[0], b1 = one.S.parts[0], r = 2.75 / 2;
  ok(b1.watertight && b1.shells === 4, `solid: body + one block + 2 shackle tabs, closed (${b1.shells} shells, ${b1.openEdges} open edges)`);
  ok(b1.vol > b2.vol + 100, `the block fills the space between the bosses (+${(b1.vol - b2.vol).toFixed(0)} mm³)`);
  ok(b1.tokens.includes("sb") && !b2.tokens.includes("sb"), "the name says sb only with the solid block");
  ok(one.S.checks.some(c => c.lvl === "info" && /Solid mount block .* run right through it/.test(c.msg)) && !one.S.checks.some(c => c.lvl !== "info"), "solid: one info line, no warnings");
  ok(one.S.info.solidBlock && Math.abs(one.S.info.solidBlock.width - L) < 1e-9 && one.S.info.solidBlock.through >= L + 2 * base.bpT, "info: the block's width and the through-bolt length");
  [A.lo, A.hi].forEach((h, k) => {
    ok(!inside(b1.pos, [h.x, 0, h.y]) && !inside(b1.pos, [h.x, L / 2 - 0.5, h.y]) && !inside(b1.pos, [h.x, -L / 2 + 0.5, h.y]), `anchor ${k + 1}: the bore is open across the whole block (middle and both plate faces)`);
    ok(inside(b1.pos, [h.x + r + 1.2, 0, h.y]) && !inside(b2.pos, [h.x + r + 1.2, 0, h.y]), `anchor ${k + 1}: solid beside the bore at the centre line (empty there with two bosses)`);
  });
  ok(inside(b2.pos, [A.lo.x + r + 1.2, L / 2 - 1, A.lo.y]), "two bosses: still solid next to the plate");
  // byte-identical when off; greyed boss width when on; body keys greyed on the bar stack
  ok(sameMesh(two.S.parts[0].pos, build(Object.assign({}, base, { bfBossSolid: false })).S.parts[0].pos), "off = the two bosses, byte for byte");
  ok(C.bsRelevance(Object.assign({}, base, { bfBossSolid: true })).bfBoss && !C.bsRelevance(base).bfBoss, "Mount boss width is greyed with the solid block");
  ok(C.bsRelevance(Object.assign(P0(), { bsStyle: "bars", bfBossSolid: true })).bfBossSolid, "the bar stack: the solid block is greyed (body styles only)");
  ok(build(Object.assign(P0(), { bfBossSolid: true })).S.parts.length === 0, "the measured bar stack builds no block");
  // with the gap, a guard, the plate recess: closed
  const gp = build(Object.assign({}, base, { bfBossSolid: true, bfGapOn: true })); ok(gp.S.parts.every(p => p.watertight) && gp.S.info.body.gap.cut, "solid + body-panel gap: closed, the slot cut across the block");
  ["baja", "prerunner", "expedition", "ranch"].forEach(q => { const g = build(Object.assign(P0(), C.BS_QUICK[q].set, { bfBossSolid: true, bfPlateOn: true }));
    ok(g.S.parts.every(p => p.watertight), `${q} + solid + plate recess: closed`); });
  let n = 0, good = 0;
  for (let k = 0; k < (quick ? 10 : 40); k++) { const P = Object.assign(randBody5(), { bfBossSolid: true, bfGapOn: R5() < 0.4 }); n++;
    let g; try { g = build(P); } catch (e) { ok(false, `solid ${k} threw: ${e.message}`); continue; }
    if (g.S.parts.every(p => p.watertight) || g.S.checks.some(c => c.lvl === "bad")) good++; else ok(false, `solid ${k}: open and no error — ${g.S.parts.map(p => p.id + ":" + p.openEdges).join(",")}`); }
  ok(good === n, `${good}/${n} random solid-block bodies closed or flagged`);
}

section("23. Winch mount in the body (v0.67.0, Next_Level_Roadmap_Spec.md R4.1 to R4.5)");
{
  const sameMesh = (a, b) => a.length === b.length && Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength));
  // the shells overlap, so the walls a ray toward -x goes through are counted with their direction: 0 = outside every shell
  const inside = (pos, p) => { const py = p[1] + 1.37e-4, pz = p[2] + 2.11e-4; let n = 0;
    for (let i = 0; i < pos.length; i += 9) { const a = [pos[i + 1], pos[i + 2]], b = [pos[i + 4], pos[i + 5]], c = [pos[i + 7], pos[i + 8]];
      const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-12) continue;
      const u = ((b[0] - py) * (c[1] - pz) - (c[0] - py) * (b[1] - pz)) / d, v = ((c[0] - py) * (a[1] - pz) - (a[0] - py) * (c[1] - pz)) / d, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue; if (u * pos[i] + v * pos[i + 3] + w * pos[i + 6] < p[0]) n += Math.sign(d); }
    return n !== 0; };
  const on = (q, L, sz, o) => Object.assign(P0(), C.BS_QUICK[q].set, { bbLenMode: "frame", bbFrameW: L, bfWinch: true, bsWEx: sz[0], bsWEy: sz[1], bsWEz: sz[2] }, o);
  const deep = P => { const w = build(P).S.info.body.winch; return w.depth ? Object.assign({}, P, { bfD: w.depth }) : P; };
  for (const L of [75, 79, 83]) for (const sz of C.BW_SIZES) for (const h of C.BW_HOLES) { const P = deep(on("plate", L, sz, { bsWa: h[0], bsWb: h[1] })), r = build(P), b = r.S.parts[0], W = r.S.info.body.winch, n = `${sz.join("x")} holes ${h[0]}x${h[1]} on ${L}`;
    ok(b.watertight, `${n}: closed`); ok(!r.S.checks.some(c => c.lvl === "bad"), `${n}: no error once the body is deep enough: ${r.S.checks.filter(c => c.lvl === "bad").map(c => c.msg)}`);
    ok(r.S.info.body.pose === "bottom" && !r.S.info.body.supports.length, `${n}: right way up, no supports`);
    const E = r.S.envelope, m = 0.1; let hit = 0; for (const x of [E.x0 + m, (E.x0 + E.x1) / 2, E.x1 - m]) for (const y of [E.y0 + m, 0.013, E.y1 - m]) for (const z of [E.z0 + m, (E.z0 + E.z1) / 2 + 0.017, E.z1 - m]) if (inside(b.pos, [x, y + 0.007, z])) hit++;
    ok(!hit, `${n}: nothing stands where the winch goes`);
    ok(Math.abs(W.floor - r.S.info.body.bottom - 3) < 1e-9 && inside(b.pos, [E.x1 - 5, 1.3, W.floor - 1.5]), `${n}: a 3 mm floor`); }
  const P = on("plate", 83, C.BW_SIZES[0]), r = build(P), b = r.S.parts[0], W = r.S.info.body.winch, xm = (r.S.envelope.x0 + r.S.envelope.x1) / 2;
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([i, j]) => ok(!inside(b.pos, [xm + i * 4.5, j * 20.5 + 0.01, W.floor - 1.5]) && inside(b.pos, [xm + i * 4.5, j * 20.5 + 2.2, W.floor - 1.5]), `hole ${i},${j}: Ø3.4 right through the floor`));
  ok(!inside(b.pos, [W.x1 + 1.5, 0.01, W.slotZ]) && inside(b.pos, [W.x1 + 1.5, 9, W.slotZ]) && inside(b.pos, [W.x1 + 1.5, 0.01, W.slotZ + 2.2]), "the rope slot goes through the face, 15 x 3");
  // off, on the other spans, or on the rear: byte for byte as before
  const off = Object.assign({}, P, { bfWinch: false }), base = Object.assign({}, off); ["bfWinchT", "bfWinchX", "bfWinchZ"].forEach((k, i) => { base[k] = [5, 2, 4][i]; });
  ok(sameMesh(build(off).S.parts[0].pos, build(base).S.parts[0].pos) && build(off).S.envelope === null, "off: its settings change nothing");
  ok(!build(Object.assign(P0(), { bfWinch: true })).S.parts.length, "the bar stack builds no winch mount");
  ok(b.tokens.includes("w41x9") && !build(off).S.parts[0].tokens.includes("w41x9"), "the name carries the hole pattern");
  // checks
  const has = (o, re, sz) => build(on("plate", 83, sz || C.BW_SIZES[0], o)).S.checks.some(c => re.test(c.msg));
  ok(has({}, /make the body 26\.5 deep/, C.BW_SIZES[1]), "a 78 winch in a 22 deep body names the depth it needs");
  ok(has({ bsWa: 70 }, /winch holes .* don't fit/), "holes wider than the winch"); ok(has({ bfWinchT: 2 }, /floor is 2 thick/), "a thin floor"); ok(has({ bfWinchZ: 40 }, /runs off the flat/), "a slot off the face");
  ok(has({ bfGapOn: true }, /gap would cut the winch mount/), "the body-panel gap");
  // the solid mount block ends ahead of holes moved back: the floor still reaches past them
  { const g = build(on("plate", 83, C.BW_SIZES[0], { bfBossSolid: true, bfWinchX: -8 })), w = g.S.info.body.winch, x = xm - 8 - 4.5;
    ok(g.S.parts[0].watertight && inside(g.S.parts[0].pos, [x - 2.5, 20.51, w.floor - 1.5]) && !inside(g.S.parts[0].pos, [x, 20.51, w.floor - 1.5]), "solid mount block, holes 8 back: floor all round them"); }
  // the mount screws' bores stay open where the floor crosses them, and the winch's holes where a boss does
  { const open = (g, h, y) => !inside(g.S.parts[0].pos, [h.x, y, h.y]), all = (g, n) => [g.BM.holes[0], g.BM.holes[1]].forEach((h, i) => [-1, 1].forEach(s => ok(open(g, h, s * 38.013), `${n}: B${i + 1}'s bore is open (${s})`)));
    all(build(deep(on("frame", 83, C.BW_SIZES[0]))), "Frame-width"); all(build(on("plate", 83, C.BW_SIZES[0], { bfTop: 27 })), "the top at 27"); all(build(on("plate", 83, C.BW_SIZES[0], { bfWinchT: 8 })), "an 8 mm floor"); all(build(on("plate", 83, C.BW_SIZES[0], { bfTop: 27, bfBossSolid: true })), "solid, the top at 27");
    const g = build(on("plate", 83, C.BW_SIZES[1], { bfD: 27, bsWa: 70 })), w = g.S.info.body.winch, x = (g.S.envelope.x0 + g.S.envelope.x1) / 2; [-1, 1].forEach(i => [-1, 1].forEach(j => ok(!inside(g.S.parts[0].pos, [x + i * 4.5, j * 35.01, w.floor - 1.5]), `holes 70 apart: open (${i}, ${j})`))); }
  ok(has({ bfBossSolid: true }, /would hit the winch/) && !has({ bfBossSolid: true }, /one \d+ mm or longer bolt/), "solid block: no bolt through the winch");
  ok(has({ bfWinchX: -30 }, /winch holes .* don't fit/) && has({ bfWinchX: -12 }, /winch holes .* don't fit/) && !has({ bfWinchX: -8 }, /winch holes/), "holes behind the winch");
  ok(has({ bfCbX: 2, bfCbZ: 2, bfPlateOn: true, bfPlateScale: "12", bfPlatePos: "offset", bfPlateY: 28, bfPlateHoles: "2" }, /recess and its holes leave/), "the license plate's holes and the pocket");
  ok(has({ bpUse: ",,bar" }, /winch hits bar B3/, C.BW_SIZES[2]) && !has({ bpUse: ",,spare" }, /hits bar/, C.BW_SIZES[2]), "a crossing bar through the winch");
  { const g = o => build(on("lowguard", 83, [65, 30, 36], Object.assign({ bgInner: 80 }, o))).S.checks.some(c => /tubes run through the winch/.test(c.msg)); ok(g({}) && !g({ bgMid: 0.9, bgH: 40, bgLean: 0 }), "the guard's tubes and the winch"); }
  // the lists and names
  ok(C.BF_STYLES.stubby.label === "Stubby (124)", "Stubby (124)"); ok(JSON.stringify(C.BW_SIZES) === "[[65,30,26],[78,27,30],[65,45,36],[76,30,36]]" && C.BW_HOLES.map(h => h.slice(0, 2).join("x")).join() === "41x9,25.4x11.4", "the size and hole lists");
  const R1 = C.bsRelevance(P), R0 = C.bsRelevance(off); ok(!R1.bsWEx && !R1.bsFairW && R0.bsWEx && R0.bfWinchT && R0.bsFairW, "its boxes are live only with the mount on");
  // every full-width style, four winches: closed, or an error says why
  Object.keys(C.BF_STYLES).forEach(q => C.BW_SIZES.forEach(sz => { const g = build(deep(on(q, 83, sz))); ok(g.S.parts.every(p => p.watertight), `${q} + ${sz.join("x")}: closed`); }));
}

const secs = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`\n${pass} passed, ${fail} failed (${secs} s)`);
if (fail) { console.log(fails.map(f => "  " + f).join("\n")); process.exit(1); }
