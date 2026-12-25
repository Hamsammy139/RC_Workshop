#!/usr/bin/env node
/*
 * v0.42.0 (Bumper_Mount_Angle_Spec.md): the bumper's angle at the mounts, headless.
 *  1. Nothing asked for: the same plate, whatever way is picked.
 *  2. Taller tab and turned arm, -20 to +20, both arm directions, slot and round holes, lifts 0 to 8: closed plates, every hole of the
 *     finished mesh where it belongs, the land kept; every ready-made style's parts the same bytes as at 0.
 *  3. Bumper bores: the plate is today's file; the bumper is closed. Fine adjust: a closed plate, the land round the curved slot.
 *  4. By hand: the points copied from another way give the same bolts (taller tab, bores: the same plate); the angle it reads back.
 *  5. Approach on a 10 degree rail; the drawings (SVG, DXF); the checks; the names' tokens; the stepped hole pattern.
 *   node tests/bumper/angle-tests.js
 */
"use strict";
const crypto = require("crypto"), { loadCurrent } = require("./load.js");
let passes = 0, fails = 0;
const ok = (c, m) => { if (c) passes++; else { fails++; console.log("  FAIL " + m); } }, near = (a, b, t) => Math.abs(a - b) <= (t || 1e-6);
const hash = a => crypto.createHash("md5").update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest("hex");
const D = Math.PI / 180, ENDS = ["front", "rear"].map(e => { const B = loadCurrent(null, e); return { e, B, base: Object.assign({}, B.BP_DEFAULTS, B.BS_DEFAULTS, e === "rear" ? B.BR_DEFAULTS : {}, { bbLenMode: "frame", bbFrameW: 83, bpHookOn: true }) }; });
const { B, base } = ENDS[0];
const plate = P => B.bsMountMesh(P), print = P => { const m = plate(P); return m.core || m; };
// the wall of every cut in the finished mesh: vertices at the cut's radius from its centre line, all the way round
function cutOK(M, h) { const S = B.baSpine(h), round = !(h.hl > 0) && !h.fine, seen = new Set(); let worst = 0, n = 0;
  for (let i = 0; i < M.pos.length; i += 3) { let d = Infinity; const x = M.pos[i], y = M.pos[i + 1];
    for (let k = 0; k < S.length; k++) { const a = S[k], b = S[Math.min(k + 1, S.length - 1)]; d = Math.min(d, B.segDist ? B.segDist(a[0], a[1], b[0], b[1], x, y) : Infinity); }
    if (d < h.r + 0.3) { n++; worst = Math.max(worst, Math.abs(d - h.r)); seen.add(Math.floor(Math.atan2(y - h.y, x - h.x) / (Math.PI / 4))); } }
  return n >= 40 && (!round || seen.size >= 8) ? worst : 99; }

console.log("1. Nothing to correct");
for (const dir of ["up", "down"]) for (const fix of ["slot", "holes"]) { const P = Object.assign({}, base, { bpArmDir: dir, bpRailFix: fix }), h0 = hash(plate(P).pos);
  for (const way of ["tab", "arm", "bores", "hand"]) ok(hash(plate(Object.assign({}, P, { bpTiltBy: way, bpLift: way === "tab" ? 0 : 5 })).pos) === h0, `${dir} ${fix} ${way}: the same plate at 0`); }
ok(B.baUnused(Object.assign({}, base, { bpTiltBy: "arm" })).length === 7 && B.baUnused(Object.assign({}, base, { bpLift: 2 })).join() === "bpRailYs,bpRailHBy,bpBoreAng", "the keys are left out while nothing is asked for");
ok(near(B.baPlan(Object.assign({}, base, { bpRailDip: 10, bpAim: -10 })).t, 0), "slope 10, aim -10: today's plate on the real rail");

console.log("2. Taller tab and turned arm");
{ let n = 0, bad = 0, off = 0, rail = 99, other = 99, gap = 99, warn = new Set();
  for (const dir of ["up", "down"]) for (const fix of ["slot", "holes"]) for (const hook of [true, false]) for (const way of ["tab", "arm"]) for (let t = -20; t <= 20; t += 5) for (const lift of way === "tab" ? [0, 2, 8] : [0]) {
    const P = Object.assign({}, base, { bpArmDir: dir, bpRailFix: fix, bpHookOn: hook, bpTiltBy: way, bpRailDip: t, bpLift: lift }), m = plate(P), c = m.core || m, V = B.bsModel(P); n++;
    if (B.manifoldCheck(c).badEdges || B.manifoldCheck(m).badEdges || c.BM.selfX) bad++;
    c.BM.warns.forEach(w => warn.add(w)); const R = c.BM.railHoles || [c.BM.slot];
    c.BM.allHoles.forEach(h => { off = Math.max(off, cutOK(c, h)); }); V.allHoles.forEach(h => { off = Math.max(off, cutOK(m, h)); });
    R.forEach(h => { rail = Math.min(rail, h.land); c.BM.holes.forEach(b => { gap = Math.min(gap, B.baGap(h, b)); }); }); c.BM.holes.concat(hook ? [c.BM.hook] : []).forEach(h => { other = Math.min(other, h.land); });
    // the rail's line in the bumper's frame: t degrees down toward the bumper, its middle at -lift (tab) or carried round B1 (arm)
    const F = B.bsFix(V), e = V.railHoles ? [[V.railHoles[1].x, V.railHoles[1].y], [V.railHoles[0].x, V.railHoles[0].y]] : B.baSpine(V.slot), at = way === "tab" ? [-24.55, -lift] : B.baRot([-24.55, 0], [0, 0], -t);
    if (!near(Math.atan2(e[0][1] - e[1][1], e[0][0] - e[1][0]), -t * D, 1e-9) || !near(F[0], at[0], 1e-9) || !near(F[1], at[1], 1e-9)) bad++;
    parseHoles(P).forEach((b, i) => { if (V.holes[i].x !== b[0] || V.holes[i].y !== (dir === "down" ? -b[1] : b[1])) bad++; }); }
  function parseHoles(P) { return B.parseBars(P.bpBars).bars.map(b => [b.x, b.y]); }
  ok(!bad, `${n} plates closed, the rail points on the rail and the bar holes as typed (${bad} bad)`); ok(off < 0.02, `every hole in the mesh is where it belongs (${off.toFixed(4)})`);
  ok(rail > 3.1 && other > 1.9 && gap > 8, `land: rail points ${rail.toFixed(2)}, the others ${other.toFixed(2)}, ${gap.toFixed(2)} between them`); ok(!warn.size, "the core limits nothing " + [...warn]);
  const H = (t, l) => B.baPlan(Object.assign({}, base, { bpRailDip: t, bpLift: l })).H; // spec, section 4
  ok([[0, 0, 10.2], [5, 0, 12.5], [10, 0, 14.7], [15, 0, 16.9], [20, 0, 19.0], [5, 5, 14.2], [10, 5, 15.4], [20, 5, 19.0]].every(([t, l, h]) => near(H(t, l), h, 0.06)), "the tab's heights"); }
{ let n = 0, diff = [], open = 0, bores = 0;
  for (const { e, B, base } of ENDS) for (const [k, q] of Object.entries(B.BS_QUICK)) { const P0 = Object.assign({}, base, q.set), run = o => { const P = Object.assign({}, P0, o), BM = B.bsModel(P), bars = B.barsBuild(P, { holes: BM.holes.filter((h, i) => B.bsUses(P, BM)[i] === "bar") }); return { P, BM, S: B.bsBuild(P, BM, 83, bars) }; };
    const z = run({}), h0 = z.S.parts.map(p => hash(p.pos)).join(), msgs = new Set(z.S.checks.map(c => c.msg)), pl0 = hash((m => (m.core || m).pos)(B.bsMountMesh(P0)));
    for (const o of [{ bpRailDip: 10 }, { bpRailDip: -20, bpLift: 8 }, { bpRailDip: 12, bpAim: 8, bpTiltBy: "arm" }, { bpRailDip: -20, bpTiltBy: "arm" }]) { const r = run(o); n++;
      if (r.S.parts.map(p => hash(p.pos)).join() !== h0 || r.S.checks.some(c => !msgs.has(c.msg))) diff.push(`${e} ${k} ${JSON.stringify(o)}`); }
    if (k === "measured") continue;
    for (const t of [-10, 10]) { const r = run({ bpRailDip: t, bpTiltBy: "bores" }), m = B.bsMountMesh(r.P); bores++;
      if (hash((m.core || m).pos) !== pl0 || !r.S.parts.every(p => p.watertight) || r.S.checks.some(c => !msgs.has(c.msg) && c.lvl === "bad")) open++; } }
  ok(!diff.length, `${n} builds: the bumper's parts and checks are those at 0 ${diff.join("; ")}`);
  ok(!open, `bumper bores: ${bores} builds, today's plate file and a closed bumper (${open} not)`);
  const P = Object.assign({}, base, B.BS_QUICK.plate.set, { bpRailDip: 20, bpTiltBy: "bores" }), BM = B.bsModel(P);
  ok(B.bsBuild(P, BM, 83, []).checks.some(c => c.lvl === "bad" && /back \(15\) is behind the mounts/.test(c.msg)), "bumper bores past 17: the back-face check catches it"); }

console.log("3. Fine adjust");
{ const P = Object.assign({}, base, B.BS_QUICK.plate.set, { bpFine: true });
  for (const o of [{}, { bpRailDip: 10 }, { bpRailDip: 10, bpTiltBy: "arm" }, { bpArmDir: "down", bpRailDip: -10 }, { bpHookOn: false, bpRailFix: "holes" }]) { const c = print(Object.assign({}, P, o)), h = c.BM.holes[1], V = plate(Object.assign({}, P, o));
    ok(!B.manifoldCheck(c).badEdges && h.fine && cutOK(c, h) < 0.05 && cutOK(V, B.bsModel(Object.assign({}, P, o)).holes[1]) < 0.05 && h.land > 2.2, `curved slot, closed, land ${h.land.toFixed(2)} ${JSON.stringify(o)}`); }
  const h = print(P).BM.holes[1], poly = B.baHolePoly(h), R = Math.hypot(h.x, h.y), long = 2 * R * Math.sin(5 * D) + 3.4; ok(near(long, 6.3, 0.05) && poly.length > 40, "3.4 wide, 6.3 long (" + long.toFixed(2) + ")");
  ok(!B.baFineOn(Object.assign({}, P, { bsStyle: "bars" })) && !B.baFineOn(Object.assign({}, P, { bsA: "1,3" })), "only when B1 and B2 hold the bumper"); }

console.log("4. By hand");
for (const dir of ["up", "down"]) for (const fix of ["slot", "holes"]) for (const o of [{ bpRailDip: 10 }, { bpRailDip: -7, bpAim: -4, bpLift: 5 }, { bpRailDip: 15, bpTiltBy: "bores" }, { bpRailDip: 10, bpTiltBy: "arm" }]) {
  const P = Object.assign({}, base, { bpArmDir: dir, bpRailFix: fix }, o.bpTiltBy === "bores" ? { bsStyle: "body" } : {}, o), H = Object.assign({}, P, B.baByHand(P)), a = B.bsModel(P), b = B.bsModel(H), A = B.baPlan(H), what = `${dir} ${fix} ${JSON.stringify(o)}`;
  const pa = (a.railHoles || [a.slot]).flatMap(h => B.baSpine(h).flat()), pb = (b.railHoles || [b.slot]).flatMap(h => B.baSpine(h).flat());
  ok(pa.every((v, i) => near(v, pb[i], 2e-3)) && a.holes.every((h, i) => near(h.x, b.holes[i].x, 1e-3) && near(h.y, b.holes[i].y, 1e-3)), "the same bolts and bores: " + what);
  ok(near(A.now, o.bpAim || 0, 0.01), `reads back the aim (${A.now.toFixed(3)}): ` + what);
  if (o.bpTiltBy !== "arm") { const x = print(P), y = print(H); ok(x.pos.length === y.pos.length && x.pos.every((v, i) => near(v, y.pos[i], 1e-3)), "and the same plate: " + what); } }
// the review's cases
{ const both = { bpArmDir: "down", bpBars: "0, 5\n1.154, 21.5\n-0.9, 37.2", bpRailFix: "holes", bpRailDip: 10, bpTiltBy: "arm" }, P = Object.assign({}, base, both), a = B.bsModel(P).railHoles, b = B.bsModel(Object.assign({}, P, B.baByHand(P))).railHoles;
  ok(a.every((h, i) => near(h.x, b[i].x, 1e-3) && near(h.y, b[i].y, 1e-3)), "arm down, B1 off the origin: By hand starts at the same points");
  for (const [w, fix] of [["tab", "holes"], ["arm", "holes"], ["tab", "slot"], ["arm", "slot"]]) { const P = Object.assign({}, base, { bpRailFix: fix, bpRailDip: 20, bpTiltBy: w }), H = Object.assign({}, P, B.baByHand(P)), R = Object.assign({}, H, { bpTiltBy: w }, B.baFromHand(H));
    ok(R.bpRailXs === "" && near(R.bpSlotX, P.bpSlotX, 2e-3), `back from By hand to ${w} (${fix}): the bolts keep their spacing`); }
  ok(print(Object.assign({}, base, { bpBars: base.bpBars + "\nfoo, 3", bpRailDip: 8, bpTiltBy: "arm" })).BM.errors.join() === "4", "a mistyped bar line is still reported");
  const one = Object.assign({}, base, { bpRailFix: "holes", bpRailN: 1, bpRailDip: 10 }), msg = P => B.bsMountChecks(P, B.bsModel(P), print(P).BM).filter(c => c.lvl === "bad").map(c => c.msg).join();
  ok(/One rail point/.test(msg(one)) && B.baPlan(one).now === -10 && !B.baTokens(one).length, "one rail bolt: nothing is corrected, and it says so");
  const bars = Object.assign({}, base, { bpRailDip: 8, bpTiltBy: "bores" }); ok(/no bores to turn/.test(msg(bars)) && B.baPlan(bars).now === -8 && !B.baBoreToken(bars) && /nothing is corrected/.test(B.baResult(bars, B.bsModel(bars))), "crossing bars: no bores to turn, and it says so"); }
{ const P = Object.assign({}, base, { bsWing: true, bpTiltBy: "hand", bpRailDip: 10, bpRailYs: "-1.665, 1.665", bpBoreAng: 2 }), A = B.baPlan(P);
  ok(near(A.corr, 9.4, 0.03) && near(A.now, -0.6, 0.03), `points and bores add up (${A.corr.toFixed(2)})`);
  ok(/^These points correct 7\.4° and the bores 2°\. On your 10° rail, the bumper points down 0\.6°/.test(B.baResult(P, B.bsModel(P))), "the line says so: " + B.baResult(P, B.bsModel(P)));
  const T = Object.assign({}, P, { bpRailHBy: "typed" }); ok(near(print(T).BM.H, print(base).BM.H, 1e-9) && print(T).BM.slot.land < print(P).BM.slot.land, "a typed arm height is used as typed");
  const S = Object.assign({}, base, { bpTiltBy: "hand", bpRailFix: "holes", bpRailXs: "-36.55, -28.35, -20.95, -12.35", bpRailYs: "2.5, 0.9, -1.7, -1.8" }), c = print(S);
  ok(!B.manifoldCheck(c).badEdges && c.BM.railHoles.every(h => h.land > 3.1 && cutOK(c, h) < 0.02) && near(B.baPlan(S).corr, 10.9, 0.05) && !B.bsMountChecks(S, B.bsModel(S), c.BM).some(q => q.lvl !== "info"), "the stepped front holes: 4 heights, 10.9 degrees (" + B.baPlan(S).corr.toFixed(2) + ")"); }

console.log("5. Approach, drawings, checks, names");
{ const P0 = Object.assign({}, base, B.BS_QUICK.plate.set, { bpRailDip: 10 }), R = ENDS[1].B;
  // the rail bolts stay where they are on the truck, so a turned plate also moves B1 back a little
  const appr = o => { const P = Object.assign({}, P0, o), BM = B.bsModel(P), S = B.bsBuild(P, BM, 83, []), F = B.bsFix(BM), now = B.baPlan(P).now; let best = 90;
    const at = (x, y) => { const q = B.baRot([x, y], F, now), a = 30 + q[0] + (P.bpSlotX - F[0]); if (a > 0) best = Math.min(best, R.departureAngle(a, 49 + q[1] - F[1], 60)); };
    BM.outline.pts.forEach(p => at(p[0], p[1])); S.parts.forEach(p => { for (let i = 0; i < p.pos.length; i += 3) at(p.pos[i], p.pos[i + 2]); }); return best; };
  const a = [appr({ bpAim: -10 }), appr({ bpTiltBy: "arm" }), appr({}), appr({ bpTiltBy: "bores" })];
  ok(near(a[0], 34.1, 0.1) && near(a[1], 40.4, 0.1) && near(a[2], 44.8, 0.1) && near(a[3], 40.4, 0.3), `10 degree rail: ${a.map(v => v.toFixed(1)).join(" / ")} (34.1 today, 40.4 turned arm, 44.8 taller tab, bores as the arm)`); }
{ const P = Object.assign({}, base, B.BS_QUICK.plate.set, { bpRailDip: 10, bpFine: true }), BM = print(P).BM, hs = BM.allHoles, dxf = B.baDxf(BM.outline, hs), svg = B.baSvg(BM.outline, hs, { title: "t" });
  const g = dxf.split("\n"), ents = []; for (let i = 0; i < g.length; i += 2) if (g[i] === "0") ents.push({ t: g[i + 1] }); else if (ents.length) ents[ents.length - 1][g[i]] = g[i + 1];
  const H = ents.filter(e => e[8] === "HOLES"), ends = e => e.t === "LINE" ? [[+e[10], +e[20]], [+e[11], +e[21]]] : [e[50], e[51]].map(a => [+e[10] + e[40] * Math.cos(a * D), +e[20] + e[40] * Math.sin(a * D)]);
  const pts = H.filter(e => e.t !== "CIRCLE").flatMap(ends); ok(H.filter(e => e.t !== "CIRCLE").length === 8 && pts.every((p, i) => pts.filter((q, j) => j !== i && Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-4).length === 1), "DXF: two closed loops of true lines and arcs");
  ok(H.filter(e => e.t === "CIRCLE").length === hs.length - 2 && /EOF\s*$/.test(dxf), "and the round holes as circles");
  ok((svg.match(/<svg/g) || []).length === 1 && /<\/svg>$/.test(svg) && />Slot</.test(svg) && />B2</.test(svg) && !/NaN|undefined/.test(svg + dxf), "SVG: both cuts, labelled");
  ok(B.baDxf(BM.outline, [BM.holes[0]]) === B.dxfText(BM.outline, [BM.holes[0]]), "level cuts: the core's own file");
  const msgs = o => { const Q = Object.assign({}, base, o); return B.bsMountChecks(Q, B.bsModel(Q), print(Q).BM).map(c => c.lvl + " " + c.msg).join("\n"); };
  ok(!msgs({}) && /bad The mount can correct 20° at most/.test(msgs({ bpRailDip: 15, bpAim: 6 })) && /info The rail tab is 14\.7 tall/.test(msgs({ bpRailDip: 10 })) && /points up 12°.*hood/.test(msgs({ bpAim: 12 })) && /5\.6 mm or more behind B1/.test(msgs({ bpRailDip: 10 })), "the checks");
  ok(near(B.baEndGap(0), 4.5) && near(B.baEndGap(20), 7, 0.05), "the rail's end distance");
  const tk = o => { const Q = Object.assign({}, base, { bsStyle: "body" }, o); return B.baTokens(Q).concat(B.baBoreToken(Q) || []).join(); };
  ok(tk({}) === "" && tk({ bpRailDip: 8 }) === "ta8" && tk({ bpRailDip: 8, bpLift: 5 }) === "ta8u5" && tk({ bpLift: 5 }) === "ta0u5" && tk({ bpRailDip: -4, bpTiltBy: "arm" }) === "aa-4" && tk({ bpRailDip: 8, bpTiltBy: "bores" }) === "ba8", "the names' tokens"); }
console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
