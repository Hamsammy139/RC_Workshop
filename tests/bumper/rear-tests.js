#!/usr/bin/env node
/* tests/bumper/rear-tests.js — v0.6.0, the Rear bumper tab (Rear_Bumper_Designer_Spec.md §13).
   Headless: loads src/bumper/* twice, as the Front tab (no BP_END) and as the Rear tab (BP_END = "rear"), and checks that
   the front is untouched, that the rear builds the same parts for the same keys, the departure solver against the flatbed's
   golden table, the receiver, the faces, the rear details, the quick builds, the keep-outs, the names, memory and a fuzz.
   --quick: smaller random runs. */
"use strict";
const path = require("path"), v8 = require("v8"), vm = require("vm");
const { loadCurrent, ROOT } = require("./load.js");
const NM = require(path.join(ROOT, "src", "shell", "names.js"));
const QUICK = process.argv.includes("--quick");
const t0 = Date.now();
let pass = 0, fail = 0, section = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log("  FAIL: " + msg); } };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
const head = t => console.log(`${++section}. ${t}`);
function rng(seed) { let s = 0; for (const c of seed) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const N = n => QUICK ? Math.max(6, Math.round(n / 10)) : n;

const F = loadCurrent();                 // the Front tab (the loader's default list now includes bumper-rear.js)
const R = loadCurrent(null, "rear");     // the Rear tab
const base = (B, rear) => Object.assign({}, B.BP_DEFAULTS, B.BS_DEFAULTS, rear ? B.BR_DEFAULTS : {}, { bbLenMode: "frame" });
const OFF = { rhPos: "off" }; // the rear's only detail that is on by default
const build = (B, P) => { const BM = B.bsModel(P), L = B.barLength(P); return B.bsBuild(P, BM, L, []); };
const body = out => out.parts.find(p => p.id === "body");
const bytes = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
const sameBytes = (a, b) => a.length === b.length && bytes(a).equals(bytes(b));
// overhang past 45° that isn't a flat bridge (a horizontal ceiling: the receiver's opening, a pocket, a groove) or on the bed
function slopedOverhang(pos) { let a = 0;
  for (let i = 0; i < pos.length; i += 9) { const u = [pos[i + 3] - pos[i], pos[i + 4] - pos[i + 1], pos[i + 5] - pos[i + 2]], w = [pos[i + 6] - pos[i], pos[i + 7] - pos[i + 1], pos[i + 8] - pos[i + 2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(n[0], n[1], n[2]); if (!l) continue;
    if (Math.max(pos[i + 2], pos[i + 5], pos[i + 8]) < 0.01) continue; const nz = n[2] / l;
    if (nz < -Math.SQRT1_2 - 1e-3 && nz > -0.999) a += l / 2; }
  return a; }
// point in a closed triangle soup (ray parity along a skewed direction)
function inside(pos, p) { const d = [0.5773, 0.5774, 0.5773]; let c = 0;
  for (let i = 0; i < pos.length; i += 9) { const a = [pos[i], pos[i + 1], pos[i + 2]], e1 = [pos[i + 3] - a[0], pos[i + 4] - a[1], pos[i + 5] - a[2]], e2 = [pos[i + 6] - a[0], pos[i + 7] - a[1], pos[i + 8] - a[2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) continue;
    const f = 1 / det, s = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]); if (u < 0 || u > 1) continue;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = f * (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]); if (v < 0 || u + v > 1) continue;
    if (f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) > 1e-9) c++; }
  return c % 2 === 1; }
// a random body (the keys both tabs have)
function randBody(r) {
  const pick = a => a[Math.floor(r() * a.length)], W = 150 + Math.round(r() * 60), Wc = Math.min(W, 90 + Math.round(r() * 50)), H = 24 + Math.round(r() * 10);
  return { bsStyle: "body", bsA: "1,2", bpUse: ",,spare", bfW: W, bfWc: Wc, bfH: H, bfTop: 21 + Math.round(r() * 8), bfD: 16 + Math.round(r() * 8), bfSweep: Math.round(r() * 30),
    bfKick: pick([0, 3, 6, 10]), bfKickMode: pick(["auto", "straight", "bevel"]), bfTipD: pick([0.7, 0.8, 1]), bkOn: r() < 0.5, bfPlateOn: r() < 0.3,
    bgKind: r() < 0.15 ? pick(["hoop", "bull"]) : "none", bgSpan: 60, bgSide1: 50, bgSide2: 70 };
}

head("The front is untouched (the Front tab's quick builds, and the same bytes with or without the rear file)");
{ ok(!F.BP_REAR, "BP_REAR is false on the front"); ok(R.BP_REAR, "BP_REAR is true on the rear");
  ok(JSON.stringify(Object.keys(F.BS_QUICK)) === JSON.stringify(["measured", "stubby", "plate", "mid", "frame", "stepped", "baja", "prerunner", "expedition", "ranch", "lowguard", "lowered"]), "front quick builds unchanged");
  ok(JSON.stringify(Object.keys(R.BS_QUICK)) === JSON.stringify(["measured"].concat(Object.keys(R.BR_STYLES))), "rear quick builds are the rear styles");
  ok(!Object.keys(F.BR_DEFAULTS).some(k => k in F.BS_DEFAULTS), "no rear key in the style defaults (tags never move)");
  const OLD = loadCurrent(["deps.js", "plate2d.js", "standoff.js", "bumper-core.js", "bumper-winch.js", "bumper-body.js", "bumper-angle.js", "bumper-styles.js"]); // without bumper-rear.js
  const r = rng("front-unchanged"); let same = 0, n = N(60);
  for (let i = 0; i < n; i++) { const P = Object.assign(base(F), randBody(r)), a = build(F, P), b = build(OLD, P);
    if (a.parts.length === b.parts.length && a.parts.every((p, k) => sameBytes(p.print, b.parts[k].print) && p.tokens.join() === b.parts[k].tokens.join()) && a.checks.length === b.checks.length) same++; }
  ok(same === n, `${same}/${n} random front bodies byte-identical with and without the rear file`); }

head("Same parts: a rear bumper with the front's keys prints the same bytes");
{ const r = rng("same-parts"), n = N(300); let same = 0;
  for (let i = 0; i < n; i++) { const P = Object.assign(base(F), r() < 0.2 ? { bsStyle: "bars" } : randBody(r)), a = build(F, P), b = build(R, Object.assign({}, R.BR_DEFAULTS, P, OFF));
    // every front part is in the rear's, byte for byte; the rear adds only the license plate part (print or sticker) when the recess is on
    const extra = b.parts.filter(p => !a.parts.some(q => q.id === p.id));
    if (a.parts.every(p => { const q = b.parts.find(x => x.id === p.id); return q && sameBytes(p.print, q.print) && sameBytes(p.pos, q.pos); }) && extra.every(p => p.id === "licplate") && (extra.length === 1) === !!(P.bsStyle === "body" && P.bfPlateOn)) same++;
    else if (same + 3 > i) console.log("    differs:", JSON.stringify(P).slice(0, 160)); }
  ok(same === n, `${same}/${n} identical (plus the plate part when the recess is on)`);
  const mesh = F.bsMountMesh(base(F)), mr = R.bsMountMesh(base(R)); ok(sameBytes(mesh.pos || mesh.core.pos, mr.pos || mr.core.pos), "the mount plates are identical"); }

head("Placement: the rear is the front turned 180° about Z (no mirror, no re-wind)");
{ const P = Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare" }, OFF), b = body(build(R, P)), xc = 12.5, frontX = 191, f = 1;
  const rz = f < 0 ? 0 : Math.PI, c = Math.cos(rz), s = Math.sin(rz), x0 = xc - f * frontX, o = new Float32Array(b.pos.length);
  for (let i = 0; i < o.length; i += 3) { o[i] = x0 + b.pos[i] * c - b.pos[i + 1] * s; o[i + 1] = b.pos[i] * s + b.pos[i + 1] * c; o[i + 2] = b.pos[i + 2]; }
  const vol = p => { let v = 0; for (let i = 0; i < p.length; i += 9) v += (p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6])) / 6; return v; };
  ok(vol(o) > 0 && Math.abs(vol(o) - vol(b.pos)) / vol(b.pos) < 1e-4, "volume kept and positive after the turn");
  // every anchor bore stays coaxial with its plate hole: a point on a hole's axis (bumper frame) maps onto the same axis in the truck frame
  const BM = R.bsModel(P); BM.holes.forEach((h, i) => { const p = [h.x, 10, h.y], q = [x0 + p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]], q2 = [x0 + h.x * c - (-10) * s, h.x * s + (-10) * c, h.y];
    near(Math.hypot(q[0] - q2[0], q[2] - q2[2]), 0, 1e-9, `B${i + 1} axis stays across the truck`); });
  let mx = -Infinity; for (let i = 0; i < o.length; i += 3) mx = Math.max(mx, o[i]);
  let mn = Infinity; for (let i = 0; i < o.length; i += 3) mn = Math.min(mn, o[i]);
  ok(mx <= x0 + 6 && mn <= x0 - 30, `the body sits rearward of B1 (End A at +X): x ${mn.toFixed(2)} … ${mx.toFixed(2)}, B1 at ${x0.toFixed(2)}`); }

head("Departure: the flatbed's golden values, the spec's table, the limiting part, readout only");
{ const G = [[100, 30, 60.35, 18.391074], [120, 45, 60.35, 22.634576], [80, 40, 60.35, 32.706134], [70, 62, 60.35, 60.881272], [40, 60, 60.35, 90], [100, 30, 50, 18.049734], [67, 43, 60.35, 46.171883]];
  G.forEach(([a, h, Rr, d]) => near(R.departureAngle(a, h, Rr), d, 1e-6, `departureAngle(${a}, ${h}, ${Rr})`));
  const ms = set => build(R, Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare" }, OFF, set)).parts.filter(p => p.id === "body").map(p => ({ pos: p.pos, part: "body" }));
  const full = ms({}), low = ms({ bfTop: 2, bfH: 26 }), T = { 20: [90, 90], 30: [55.2, 34.3], 40: [43.8, 24.0], 50: [35.8, 20.1] };
  Object.entries(T).forEach(([reach, [a, b]]) => { near(+R.brDeparture(full, +reach, 0, 49, 120.7).deg.toFixed(1), a, 1e-9, `full-width plate at reach ${reach}`); near(+R.brDeparture(low, +reach, 0, 49, 120.7).deg.toFixed(1), b, 1e-9, `lowered plate at reach ${reach}`); });
  const d = R.brDeparture(full, 40, 0, 49, 120.7); ok(d.part === "body" && Math.abs(d.z - -6) < 1e-6, "limited by the body's bottom edge");
  ok(R.brDeparture([], 40, 0, 49, 120.7).deg === 90 && !R.brDeparture([], 40, 0, 49, 120.7).part, "nothing behind the axle: 90, no part");
  const out = build(R, Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare", bfTop: 2, bfH: 26 }));
  ok(!out.checks.some(c => /departure/i.test(c.msg)), "no check mentions the departure (readout only, decision 7)"); }

head("Hitch: the decorative receiver in the body");
{ const P = Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare", bfTop: 23.5, bfH: 28, bfCbX: 5, bfCbZ: 5 }), out = build(R, P), b = body(out), H = out.info.body.rear.hitch, S0 = R.bfSection(out.info.body.B, 0);
  ok(b.watertight && b.openEdges === 0, "watertight with the receiver"); ok(H && H.opening === 5.1 && H.collar && Math.abs(H.collar - 7.5) < 1e-9, "opening 5.1, collar 7.5");
  ok(H.pin && H.pin.d === 1.6 && H.pin.fromMouth === 6.4, "pin hole Ø1.6 at 6.4"); ok(b.tokens.includes("rh"), "rh token");
  const xm = S0.xf, zc = H.centreZ;
  ok(!inside(b.pos, [xm - 2, 0, zc]) && !inside(b.pos, [xm - 2, 2.4, zc + 2.4]), "the opening is open (5.1 square)");
  ok(inside(b.pos, [xm - 6, 2.8, zc]) && inside(b.pos, [xm - 6, 0, zc + 2.8]) && !inside(b.pos, [xm - 6, 0, zc]), "the walls are there outside 5.1 (behind the collar)");
  ok(!inside(b.pos, [xm - 6.4, 0, S0.zb + 0.4]), "the pin hole reaches the bottom");
  ok(inside(b.pos, [xm + 0.3, 3.4, zc]), "the collar stands proud of the face");
  const bars = build(R, Object.assign(base(R), { bsStyle: "bars" })); ok(!bars.parts.length && !bars.info.body, "bars only: no body, no hitch");
  const off = build(R, Object.assign({}, P, { rhPos: "off" })); ok(!off.info.body.rear.hitch && !body(off).tokens.includes("rh"), "Off: no receiver");
  const pl = build(R, Object.assign({}, P, { rhPos: "plate" })); ok(pl.info.body.rear.hitch.setBack > 0 && body(pl).tokens.includes("rhp") && body(pl).watertight, "set back under the plate");
  const short = build(R, Object.assign({}, P, { bfD: 10, bfX: 15, rhLen: 12 })); const w = short.checks.find(c => c.id === "rhLen" && /shorten it to/.test(c.msg)); ok(!!w, "too deep for the body: warn with Shorten to");
  if (w) { const v = +/shorten it to ([\d.]+)/.exec(w.msg)[1], fx = build(R, Object.assign({}, P, { bfD: 10, bfX: 15, rhLen: v })); ok(!fx.checks.some(c => c.id === "rhLen" && c.lvl !== "info"), "the fix clears it"); }
  const pp = build(R, Object.assign({}, P, { bfPlateOn: true, bfPlateZ: 2 })); ok(pp.checks.some(c => c.lvl === "bad" && /receiver runs into the plate/.test(c.msg)), "a plate over the receiver is bad");
  const pa = build(R, Object.assign({}, P, { bfPlateOn: true })); ok(!pa.checks.some(c => /receiver runs into the plate/.test(c.msg)) && pa.info.body.plate.z - pa.info.body.plate.Hp / 2 >= H.centreZ + 3.75, "Auto plate height clears the receiver"); }

head("Step and pose: a textured step never faces the bed; quick builds print with no sloped overhang");
{ const r = rng("step-pose"), n = N(80); let good = 0;
  for (let i = 0; i < n; i++) { const P = Object.assign(base(R), randBody(r), { rsStep: r() < 0.7, rsTex: true, bgKind: "none", rhPos: r() < 0.5 ? "off" : "low" }), out = build(R, P), I = out.info.body, X = I.rear;
    if ((X.texture ? I.pose === "bottom" : I.pose === "top" || !X.texture) && (I.pose === "top" ? !X.texture && out.checks.some(c => c.id === "rsTex") : true)) good++; }
  ok(good === n, `${good}/${n}: texture only facing up`);
  // the rear's additions add no sloped overhang beyond their small round holes (plate lights, sensor dimples: Ø3.1 or less, bridged)
  const PLAIN = { bfFace: "plain", rhPos: "off", rsStep: false, rsTex: false, rsCorner: false, rsTape: false, rpLights: "none", rlKind: "none", rsSensors: 0 };
  Object.entries(R.BR_STYLES).forEach(([k, v]) => { const P = Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare" }, v.set), out = build(R, P), b = body(out);
    const b0 = body(build(R, Object.assign({}, P, PLAIN, { bfPose: out.info.body.pose, bfCtX: v.set.rsStep ? 0.02 : P.bfCtX, bfCtZ: v.set.rsStep ? 0.02 : P.bfCtZ }))), X = out.info.body.rear;
    const allow = (X.plateLights ? 2 * Math.PI * X.plateLights.d / 2 * 4.2 / 2 : 0) + (X.sensors ? X.sensors.n * Math.PI * X.sensors.d / 2 * 1.6 / 2 : 0) + 1e-6, oh = slopedOverhang(b.print) - slopedOverhang(b0.print);
    ok(oh <= allow, `${v.label}: the rear details add ${oh.toFixed(2)} mm² of sloped overhang in its pose (${out.info.body.pose}; round holes allow ${allow.toFixed(2)})`);
    if (v.set.rsTex) ok(out.info.body.pose === "bottom" && out.info.body.rear.texture, `${v.label}: the diamond step faces up`); }); }

head("Faces: pipe (closed, convex sections) and channel (exact groove)");
{ const r = rng("faces"), n = N(200); let closed = 0, convex = 0;
  for (let i = 0; i < n; i++) { const P = Object.assign(base(R), randBody(r), { bfFace: "pipe", bfPipeD: 8 + Math.round(r() * 60) / 10, bfPipeP: Math.round(r() * 30) / 10, bfPlateOn: false, rhPos: "off", bgKind: "none" }), out = build(R, P), b = body(out);
    if (b.watertight && b.openEdges === 0) closed++;
    if (b.tokens.includes("pp" + P.bfPipeD) && !out.checks.some(c => c.id === "bfFace" && c.lvl === "warn")) convex++; }
  ok(closed === n, `${closed}/${n} pipe bodies closed`); ok(convex === n, `${convex}/${n} pipe faces built from convex hulls`);
  const P = Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare" }, R.BR_STYLES.ranchchan.set), out = build(R, P), b = body(out), C = out.info.body.rear.channel, S0 = R.bfSection(out.info.body.B, 0), zm = (C.zlo + C.zhi) / 2;
  ok(b.watertight, "channel body watertight"); ok(!inside(b.pos, [S0.xf - C.depth + 0.05, 60, zm]) && inside(b.pos, [S0.xf - C.depth - 0.05, 60, zm]), "groove exactly 1.2 deep");
  ok(inside(b.pos, [S0.xf - 0.5, 60, C.zlo - 0.3]) && inside(b.pos, [S0.xf - 0.5, 60, C.zhi + 0.3]), "the lips are kept"); }

head("Rear details: plate lights, light pockets with wire channels, dimples, corner steps, tape; fit checks fire and clear");
{ const B0 = Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare" }, R.BR_STYLES.modular.set);
  const out = build(R, B0), b = body(out), X = out.info.body.rear;
  ok(b.watertight && b.openEdges === 0, "modular plate watertight with every detail"); ok(X.lights && X.lights.at.length === 2 && X.sensors.n === 4 && X.plateLights && X.corners, "lights, sensors, plate lights, corner steps all built");
  const L0 = X.lights.at[1], S = R.bfSection(out.info.body.B, L0.y);
  ok(!inside(b.pos, [S.xf - 1, L0.y, L0.z]) && !inside(b.pos, [out.info.body.B.xb + 0.5, L0.y, L0.z]), "the light pocket and its wire channel to the back face are open");
  ok(inside(b.pos, [S.xf - 1, L0.y, L0.z + 4.5]), "the face round the pocket is there");
  ["oval", "round", "led3", "led5", "rect17", "rect22", "cube"].forEach(k => { const o = build(R, Object.assign({}, B0, { rlKind: k, rlX: 70 })); ok(body(o).watertight, `${k} pockets watertight`); });
  const tiny = build(R, Object.assign({}, B0, { rlKind: "round", bfH: 18, bfTop: 13.5 })); ok(tiny.checks.some(c => c.id === "rlKind" && /Not cut/.test(c.msg)), "a round light on a short face: not cut (warn)");
  const fit = build(R, Object.assign({}, B0, { rlKind: "round", rsSensors: 0 })); ok(!fit.checks.some(c => c.id === "rlKind"), "on a tall face it fits");
  const tape = build(R, Object.assign({}, B0, { rsTape: true })); ok(body(tape).watertight && tape.info.body.rear.tape, "tape band built, watertight");
  const deep = build(R, Object.assign({}, B0, { rsCornerH: 20 })); ok(deep.checks.some(c => c.id === "rsCornerH" && c.lvl === "bad"), "corner steps deeper than the tips: bad");
  ok(out.parts.some(p => p.kind === "plate" && p.watertight && p.tokens[0] === "lp10"), "the plate part (print or sticker)"); }

head("Quick builds: no bad or warn, mounts untouched");
{ const MOUNT = Object.keys(R.BP_DEFAULTS).filter(k => /^bp[A-Z]/.test(k) && k !== "bpT");
  Object.entries(R.BR_STYLES).forEach(([k, v]) => { const set = Object.assign({ bpUse: ",,spare", bsStyle: "body", bsA: "1,2" }, v.set), out = build(R, Object.assign(base(R), set));
    const bad = out.checks.filter(c => c.lvl === "bad" || c.lvl === "warn"); ok(!bad.length, `${v.label}: ${bad.map(c => c.msg).join(" / ") || "clean"}`);
    ok(!Object.keys(v.set).some(x => MOUNT.includes(x)), `${v.label}: no mount key`);
    ok(out.parts.every(p => p.watertight), `${v.label}: every part watertight`); }); }

head("Keep-outs: the bed above and the vehicle profile");
{ const P = Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare", rkOn: true, rkZ: 21.5, rkX: 60 }), out = build(R, P), ms = out.parts.map(p => ({ pos: p.pos, part: p.id })).concat([{ pos: new Float32Array([0, 0, 37, 1, 0, 37, 0, 1, 37]), part: "mountR" }]);
  const K = R.brKeepChecks(ms, P, []), c = K.list.find(x => x.lvl === "bad"); ok(!!c && c.fixTop !== undefined, "the body's top in the bed: bad with a fix");
  const P2 = Object.assign({}, P, { bfTop: c.fixTop }), K2 = R.brKeepChecks(build(R, P2).parts.map(p => ({ pos: p.pos, part: p.id })), P2, []); ok(!K2.list.some(x => x.lvl === "bad"), "Lower the top clears it");
  const pr = R.brProfile({ format: "rc-vehicle-profile", formatVersion: 1, chassis: { wb: 313, frameTop: 62, railH: 26 }, tires: { dia: 118 }, keepouts: [{ name: "shock hoop", pos: [-313 - 40, 30, 70], size: [10, 10, 20], mirror: true }] });
  ok(pr.groundZ === 49 && pr.tireD === 118 && pr.keepouts.length === 1, "the profile's numbers (slot 62 − 26 / 2 = 49)");
  const boxes = R.brKeepBoxes(pr.keepouts, 313, 30, 0, 49); ok(boxes.length === 2 && Math.abs(boxes[0].x0 - 5) < 1e-9 && Math.abs((boxes[0].z0 + boxes[0].z1) / 2 - 21) < 1e-9, "keep-out boxes in the bumper frame (mirrored)");
  const hit = R.brKeepChecks(ms, Object.assign({}, P, { rkOn: false }), boxes); ok(hit.hits.includes("shock hoop"), "the body in the profile's keep-out: named");
  ok(R.brProfile({ hello: 1 }).err && R.brProfile({ format: "rc-vehicle-profile", formatVersion: 2 }).err, "bad profiles refused"); }

head("Memory: building and dropping rear bumpers keeps the heap");
{ v8.setFlagsFromString("--expose_gc"); const gc = vm.runInNewContext("gc"); const P = Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare" }, R.BR_STYLES.modular.set);
  for (let i = 0; i < 5; i++) build(R, P); gc(); gc(); const h0 = process.memoryUsage().heapUsed;
  for (let i = 0; i < N(200); i++) build(R, Object.assign({}, P, { bfW: 190 + (i % 10) })); gc(); gc(); const h1 = process.memoryUsage().heapUsed;
  ok(h1 - h0 < 5 * 1024 * 1024, `heap grew ${((h1 - h0) / 1048576).toFixed(2)} MB after ${N(200)} builds (< 5 MB)`); }

head("Names: rear kinds round-trip and are described");
{ const r = rng("rear-names"), kinds = NM.BUMPER_KINDS.filter(k => /^rear/.test(k)), toks = ["fw75", "bf200x28", "top23.5", "sw10", "kb3", "lp10", "rh", "rhp", "pp11.4", "ch", "st", "std", "td", "plt", "plt3", "ltcube", "ltoval", "ltr17", "ltled3", "sn4", "sn2", "cs", "tb5", "th1.2", "gc6.35h18", "sk", "PETG"];
  ok(kinds.length === 9 && kinds.includes("rearbumperbody") && kinds.includes("rearplate"), "9 rear kinds"); ok(!NM.BUMPER_KINDS.filter(k => !/^rear/.test(k)).some(k => kinds.includes(k)), "distinct from the front's");
  let rt = 0, described = 0; const n = N(900);
  for (let i = 0; i < n; i++) { const kind = kinds[Math.floor(r() * kinds.length)], parts = toks.filter(() => r() < 0.3), name = NM.bumperName({ tag: "S0a1b2c", kind, parts: parts.length ? parts : ["PETG"] });
    const p = NM.parseExportName(name); if (p.ok && p.kind === kind && p.tokens.tag === "S0a1b2c" && p.tokens.parts.join("_") === (parts.length ? parts : ["PETG"]).join("_")) rt++;
    const d = NM.describeTokens(p); if (!d.some(([k]) => k === "Token") && d.some(([k, v]) => k === "Bumper" && /rear/.test(v))) described++; }
  ok(rt === n, `${rt}/${n} round-trip`); ok(described === n, `${described}/${n} fully described`); }

head("Fuzz: random rear bumpers on their own stream (watertight per shell, deterministic)");
{ const r = rng("rear-fuzz-v060"), n = N(480), pick = a => a[Math.floor(r() * a.length)]; let good = 0, det = 0, nd = 0;
  for (let i = 0; i < n; i++) {
    const P = Object.assign(base(R), randBody(r), { bfFace: pick(["plain", "plain", "pipe", "channel"]), rhPos: pick(["low", "plate", "off"]), rsStep: r() < 0.5, rsTex: r() < 0.4, rsCorner: r() < 0.3, rsTape: r() < 0.2,
      rpLights: pick(["none", "1.6", "3.1"]), rlKind: pick(["none", "oval", "round", "led3", "cube", "rect17"]), rlX: 40 + Math.round(r() * 40), rsSensors: pick([0, 2, 4]), bgKind: r() < 0.1 ? "corners" : "none", bgOD: 5, bgH: 16 });
    let out; try { out = build(R, P); } catch (e) { console.log("    threw:", e.message, JSON.stringify(P).slice(0, 200)); continue; }
    if (out.parts.every(p => p.watertight && p.openEdges === 0)) good++; else console.log("    open:", out.parts.filter(p => !p.watertight).map(p => p.id + " " + p.openEdges).join(), JSON.stringify(P).slice(0, 240));
    if (i % 8 === 0) { nd++; const again = build(R, P); if (again.parts.length === out.parts.length && again.parts.every((p, k) => sameBytes(p.print, out.parts[k].print))) det++; } }
  ok(good === n, `${good}/${n} watertight`); ok(det === nd, `${det}/${nd} deterministic`); }

// v0.8.2: the solid mount block on every rear quick build; the plate lights' wire channels go on through it
head("Solid mount block on the rear (closed, wire channels carried through)");
{ const inside = (pos, p) => { const py = p[1] + 1.37e-4, pz = p[2] + 2.11e-4; let n = 0;
    for (let i = 0; i < pos.length; i += 9) { const a = [pos[i + 1], pos[i + 2]], b = [pos[i + 4], pos[i + 5]], c = [pos[i + 7], pos[i + 8]];
      const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-12) continue;
      const u = ((b[0] - py) * (c[1] - pz) - (c[0] - py) * (b[1] - pz)) / d, v = ((c[0] - py) * (a[1] - pz) - (a[0] - py) * (c[1] - pz)) / d, w = 1 - u - v;
      if (u < 0 || v < 0 || w < 0) continue; const x = u * pos[i] + v * pos[i + 3] + w * pos[i + 6]; if (x < p[0]) n++; }
    return n % 2 === 1; };
  Object.entries(R.BR_STYLES).forEach(([k, v]) => { const P = Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare", bfBossSolid: true }, v.set), out = build(R, P), b = body(out);
    ok(out.parts.every(p => p.watertight && p.openEdges === 0) && b.tokens.includes("sb"), `${k} + solid block: closed, named sb`);
    ok(!out.checks.some(c => c.lvl === "bad"), `${k} + solid block: no errors (${out.checks.filter(c => c.lvl === "bad").map(c => c.msg).join(" | ")})`); });
  const P = Object.assign(base(R), { bsStyle: "body", bsA: "1,2", bpUse: ",,spare", bfBossSolid: true }, R.BR_STYLES.step.set), out = build(R, P), b = body(out);
  const L = R.barLength(P), pl = out.info.body.rear.plateLights, B = out.info.body.B, sb = out.info.solidBlock;
  ok(pl && pl.n === 2 && sb, "Rear step: plate lights are cut and the block is there");
  // the wires sit at the plate's quarter points, inside the block's width: the channel is open behind the body's back face
  let open = 0, solidBeside = 0;
  const xs = [B.xb - 3, B.xb - 6];
  const PLp = out.info.body.plate;
  [-1, 1].forEach(sg => { const y = PLp.y + sg * PLp.Wp / 4;
    if (Math.abs(y) < L / 2) xs.forEach(x => { if (!inside(b.pos, [x, y, pl.z])) open++; if (inside(b.pos, [x, y + 2.5, pl.z])) solidBeside++; }); });
  ok(open === 4 && solidBeside === 4, `the wire channels run on through the block (${open}/4 open, ${solidBeside}/4 solid beside)`);
}

console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fail ? 1 : 0);
