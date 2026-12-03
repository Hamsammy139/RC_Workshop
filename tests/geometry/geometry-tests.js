#!/usr/bin/env node
/* tests/geometry/geometry-tests.js — v0.16.0, the Link geometry tab's math (Link_Geometry_Foldin_Spec.md §1 and §5.1).
   The core (src/geometry/geometry-core.js) is loaded headless and every result is checked against an independent
   working: the link lengths, the classic plan-view construction, the wheel centres, a hand-worked anti-squat and rod-end
   angle, the panhard's crossing, mirror symmetry, the tire test with a link diameter, and 300 random setups.
   §11 runs the same cases on the page as it was before the fixes (oracles/link_geometry_pre-fix_frozen-2026-11-30.html),
   to show what the fixes changed (it is skipped, with the reason, when that file isn't in this copy). */
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
let pass = 0, fail = 0; const t0 = Date.now();
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("  FAIL " + m); } };
const near = (a, b, tol) => a != null && b != null && isFinite(a) && isFinite(b) && Math.abs(a - b) <= tol;
const API = "{get state(){return state},set state(v){state=v},DEFAULT,clone,merge,calc,simulate,simsNow,linksFor,newton,xform,rotM,metrics,axisFromQ,heaveSweep,quickEval,sensFor,geomOf,DEG,resid,RANGE,HRANGE}";
function loadCore(src) { return new Function(`let state;\n${src}\nstate=clone(DEFAULT);\nreturn ${API};`)(); }
const G = loadCore(fs.readFileSync(path.join(ROOT, "src/geometry/geometry-core.js"), "utf8"));
const DEG = G.DEG, fresh = () => { G.state = G.clone(G.DEFAULT); };
const planSteer = (k, m) => { const M = m.T.M; return (k === "front" ? 1 : -1) * Math.atan2(-M[0][1], M[1][1]) * DEG; };
const wheelSteer = (k, m) => (k === "front" ? 1 : -1) * Math.atan2(-(m.wl.x - m.wr.x), m.wl.y - m.wr.y) * DEG;
// the exact screw axis of the motion at a pose, from rotations solved ±0.5° around it (independent of axisFromQ's code)
function exactAxis(k, roll0) {
  const L = G.linksFor(k), h = 1 / DEG, q0 = G.newton(k, L, roll0, [0, 0, 0, 0]), qp = G.newton(k, L, roll0 + h / 2, q0), qm = G.newton(k, L, roll0 - h / 2, q0);
  const Rp = G.rotM(roll0 + h / 2, qp[3], qp[2]), Rm = G.rotM(roll0 - h / 2, qm[3], qm[2]);
  const D = [0, 1, 2].map(i => [0, 1, 2].map(j => Rp[i][0] * Rm[j][0] + Rp[i][1] * Rm[j][1] + Rp[i][2] * Rm[j][2]));
  const ang = Math.acos(Math.min(1, (D[0][0] + D[1][1] + D[2][2] - 1) / 2)), s = ang / (2 * Math.sin(ang) * h);
  return { wx: (D[2][1] - D[1][2]) * s, wz: (D[1][0] - D[0][1]) * s };
}
const setups = () => { const out = [["4-link", () => {}], ["front 3-link", () => { G.state.front.mode = "3link"; }],
  ["uneven rear", () => { const r = G.state.rear; r.asym = 1; r.lowerR = G.clone(r.lower); r.upperR = G.clone(r.upper); r.lowerR.fr.y = 26; r.upperR.ax.z = 82; }]]; return out; };

console.log("1. The links keep their lengths through ±60° of flex and ±25 mm of bump and droop");
for (const [nm, mk] of setups()) for (const hv of [0, 25, -25]) {
  fresh(); mk(); G.state.heave = hv; const { S } = G.simsNow(); let worst = 0, n = 0;
  for (const k of ["front", "rear"]) for (const d in S[k].res) { const m = S[k].res[d]; n++; worst = Math.max(worst, ...G.resid(k, S[k].links, m.q, m.roll).map(Math.abs)); }
  ok(worst < 2e-8 && n > 200, `${nm}, ${hv} mm: ${n} poses, worst length error ${worst.toExponential(1)} mm (the solver stops at 1e-8)`);
}

console.log("2. Symmetric 4-link: the motion's roll center and axis are the classic construction's");
fresh(); { const { C } = G.simsNow(); for (const k of ["front", "rear"]) { const c = G.calc(k);
  ok(near(C[k].rc, c.rc, 0.01), `${k}: roll center ${C[k].rc.toFixed(3)} (motion) vs ${c.rc.toFixed(3)} (construction)`);
  ok(near(Math.atan(C[k].m) * DEG, Math.atan(c.m) * DEG, 0.01), `${k}: roll axis ${(Math.atan(C[k].m) * DEG).toFixed(3)}° vs ${(Math.atan(c.m) * DEG).toFixed(3)}°`); } }

console.log("3. Roll steer is the turn of the axle line seen from above (F1), at every pose");
for (const [nm, mk] of setups()) for (const hv of [0, 25, -25]) {
  fresh(); mk(); G.state.heave = hv; const { S } = G.simsNow(); let worst = 0;
  for (const k of ["front", "rear"]) for (const d in S[k].res) { const m = S[k].res[d]; worst = Math.max(worst, Math.abs(m.effect - wheelSteer(k, m)), Math.abs(m.effect - planSteer(k, m))); }
  ok(worst < 0.01, `${nm}, ${hv} mm: steer = the wheel centres' line within ${worst.toExponential(1)}°`);
}
fresh(); { const { S } = G.simsNow(); const m = S.front.res[30];
  ok(near(m.effect, Math.atan((m.wbR - m.wbL) / (m.wl.y - m.wr.y)) * DEG, 0.002), `front at 30°: ${m.effect.toFixed(3)}° agrees with its own wheelbase change (L ${m.wbL.toFixed(2)}, R ${m.wbR.toFixed(2)} mm, ${(m.wl.y - m.wr.y).toFixed(1)} mm apart)`); }

console.log("4. The roll axis is the motion's exact axis (F2), so tan(axis) = steer per degree, at ride height and at bump / droop");
for (const hv of [0, 25, -25]) { fresh(); G.state.heave = hv; const { C, S } = G.simsNow();
  for (const k of ["front", "rear"]) { const e = exactAxis(k, 0), a = Math.atan(C[k].m) * DEG, ex = Math.atan(e.wz / e.wx) * DEG;
    ok(near(a, ex, 0.02), `${k}, ${hv} mm: roll axis ${a.toFixed(3)}° vs the exact screw axis ${ex.toFixed(3)}°`);
    const sp = (planSteer(k, S[k].res[1]) - planSteer(k, S[k].res[-1])) / 2 * (k === "front" ? 1 : -1);
    ok(Math.abs(Math.tan(a / DEG) - sp * DEG / DEG) <= 0.01 * Math.max(0.05, Math.abs(sp)) + 2e-3, `${k}, ${hv} mm: tan(axis) ${Math.tan(a / DEG).toFixed(4)} vs steer ${sp.toFixed(4)}°/°`); } }

console.log("5. Anti-squat and anti-lift, worked by hand");
fresh(); { const { S } = G.simsNow();
  // rear: upper (8,85)→(95,78), lower (5,28)→(110,40) in side view; IC where they cross; the line from the contact patch
  const ic = (u1, z1, u2, z2, u3, z3, u4, z4) => { const a = (z2 - z1) / (u2 - u1), b = (z4 - z3) / (u4 - u3), u = (z3 - z1 + a * u1 - b * u3) / (a - b); return [u, z1 + a * (u - u1)]; };
  const [ur, zr] = ic(8, 85, 95, 78, 5, 28, 110, 40), [uf, zf] = ic(6, 88, 92, 80, 5, 28, 110, 40);
  ok(near(S.rear.res[0].asAvg, 100 * (zr / ur) * 318 / 70, 0.01), `rear anti-squat ${S.rear.res[0].asAvg.toFixed(2)} % = ${(100 * zr / ur * 318 / 70).toFixed(2)} % by hand`);
  ok(near(S.front.res[0].asAvg, 100 * (zf / uf) * 318 / 70, 0.01), `front anti-lift ${S.front.res[0].asAvg.toFixed(2)} % = ${(100 * zf / uf * 318 / 70).toFixed(2)} % by hand`); }
fresh(); { const r = G.state.rear, U = 200, Z = U * G.state.cg / G.state.wb; // put the rear IC on the 100 % line
  r.lower.fr.z = +(r.lower.ax.z + (Z - r.lower.ax.z) * (r.lower.fr.u - r.lower.ax.u) / (U - r.lower.ax.u)).toFixed(6);
  r.upper.fr.z = +(r.upper.ax.z + (Z - r.upper.ax.z) * (r.upper.fr.u - r.upper.ax.u) / (U - r.upper.ax.u)).toFixed(6);
  const { S } = G.simsNow(); ok(near(S.rear.res[0].asAvg, 100, 0.01), `an instant center on the 100 % line gives ${S.rear.res[0].asAvg.toFixed(3)} %`); }

console.log("6. Rod-end angles at ride height, by hand");
fresh(); { const { S } = G.simsNow(); const by = (dy, dx, dz) => Math.asin(dy / Math.hypot(dx, dy, dz)) * DEG;
  ok(near(S.rear.res[0].worst.ang, by(16, 87, 7), 0.005), `rear upper ${S.rear.res[0].worst.ang.toFixed(3)}° = asin(16 / ${Math.hypot(87, 16, 7).toFixed(2)})`);
  ok(near(S.front.res[0].worst.ang, by(14, 86, 8), 0.005), `front upper ${S.front.res[0].worst.ang.toFixed(3)}° = asin(14 / ${Math.hypot(86, 14, 8).toFixed(2)})`); }

console.log("7. 3-link: the roll center sits close to where the panhard crosses the middle");
fresh(); G.state.front.mode = "3link"; { const { C } = G.simsNow(), p = C.front.pan, t = -p.A.y / (p.F.y - p.A.y), cross = p.A.z + t * (p.F.z - p.A.z);
  ok(near(C.front.rc, cross, 1), `roll center ${C.front.rc.toFixed(2)} mm, panhard crossing ${cross.toFixed(2)} mm`); }

console.log("8. Mirror symmetry: left up and right up are each other's mirror");
fresh(); { const { S } = G.simsNow(); let w = 0;
  for (const k of ["front", "rear"]) for (let d = 1; d <= 60; d++) { const a = S[k].res[d], b = S[k].res[-d]; if (!a || !b) continue;
    w = Math.max(w, Math.abs(a.effect + b.effect), Math.abs(a.ty + b.ty), Math.abs(a.worst.ang - b.worst.ang), Math.abs(a.pitch - b.pitch)); }
  ok(w < 1e-6, `steer and side shift change sign, rod ends and pinion match (worst ${w.toExponential(1)})`); }

console.log("9. The tire check counts the link's diameter (F4)");
for (const [d, want] of [[6, true], [0, false]]) { fresh(); G.state.tireW = 60; ["front", "rear"].forEach(k => { G.state[k].lower.ax.y = 73; }); G.state.linkD = d;
  const { S } = G.simsNow(); ok(S.rear.res[0].touch.length > 0 === want, `lowers 2 mm from a 60 mm tire's face, link Ø${d}: ${want ? "touches" : "clear"}`); }
fresh(); ok(G.DEFAULT.linkD === 6 && G.merge(G.DEFAULT, { wb: 300 }).linkD === 6, "the link diameter is 6 mm by default, also for older setups");

console.log("10. 300 random setups: each one solves or says why not, never NaN");
{ let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648; let solved = 0, problems = 0, bad = 0;
  for (let i = 0; i < 300; i++) { fresh(); const s = G.state;
    for (const k of ["front", "rear"]) { const a = s[k]; a.mode = rnd() < 0.25 ? "3link" : "4link";
      for (const lk of ["lower", "upper", "upper3", "panhard"]) for (const e of ["ax", "fr"]) for (const dim of ["u", "y", "z"]) a[lk][e][dim] += (rnd() - 0.5) * (dim === "u" ? 30 : 16); }
    s.heave = Math.round((rnd() - 0.5) * 30);
    let r; try { r = G.simsNow(); } catch (e) { bad++; continue; }
    for (const k of ["front", "rear"]) { if (r.C[k].problem) { problems++; continue; } solved++;
      for (const d in r.S[k].res) { const m = r.S[k].res[d]; if (![m.effect, m.ty, m.pitch, m.worst.ang].every(isFinite)) { bad++; break; } } } }
  ok(bad === 0 && solved > 400, `${solved} axles solved, ${problems} reported a problem, ${bad} gave NaN or threw`); }

console.log("11. What the fixes changed (the page before them)");
const PRE = path.join(ROOT, "oracles/link_geometry_pre-fix_frozen-2026-11-30.html");
if (!fs.existsSync(PRE)) console.log("  skipped: needs oracles/link_geometry_pre-fix_frozen-2026-11-30.html, which isn't in this copy");
else { const h = fs.readFileSync(PRE, "utf8"), js = h.slice(h.indexOf("const KEY='linkgeo-v1';"), h.indexOf("/* ---------- drawing ---------- */"));
  const O = new Function(`${js}\nreturn {get state(){return state},set state(v){state=v},DEFAULT,clone,simsNow};`)();
  O.state = O.clone(O.DEFAULT); fresh(); const a = O.simsNow(), b = G.simsNow();
  ok(near(a.S.front.res[30].effect, 2.601, 0.002) && near(b.S.front.res[30].effect, 0.363, 0.002), `front roll steer at 30°: ${a.S.front.res[30].effect.toFixed(3)}° before, ${b.S.front.res[30].effect.toFixed(3)}° now`);
  ok(near(a.S.front.res[10].effect, 0.527, 0.002) && near(b.S.front.res[10].effect, 0.443, 0.002), `front roll steer at 10°: ${a.S.front.res[10].effect.toFixed(3)}° before (graded Check), ${b.S.front.res[10].effect.toFixed(3)}° now (Good)`);
  O.state.heave = 25; G.state.heave = 25; const c = O.simsNow(), d = G.simsNow();
  ok(near(Math.atan(c.C.front.m) * DEG, 11.33, 0.02) && near(Math.atan(d.C.front.m) * DEG, 16.63, 0.02), `front roll axis at 25 mm of bump: ${(Math.atan(c.C.front.m) * DEG).toFixed(2)}° before, ${(Math.atan(d.C.front.m) * DEG).toFixed(2)}° now`);
  O.state.heave = 0; G.state.heave = 0; const e = O.simsNow(), f = G.simsNow(); let same = true;
  for (const k of ["front", "rear"]) { same = same && near(e.C[k].rc, f.C[k].rc, 0.01) && near(e.S[k].res[0].asAvg, f.S[k].res[0].asAvg, 1e-9) && near(e.S[k].res[30].worst.ang, f.S[k].res[30].worst.ang, 1e-9) && near(e.S[k].res[30].ty, f.S[k].res[30].ty, 1e-9); }
  ok(same, "everything else is as before: roll centers (within 0.01 mm), anti-squat, rod ends, side shift"); }

console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
