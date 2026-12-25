/* ============================================================================
   src/bumper/bumper-angle.js, v0.42.0 (Bumper_Mount_Angle_Spec.md): the bumper's angle, set at the mount plates
   Pure; runs in the BumperApp scope after bumper-core.js / bumper-rear.js and before bumper-styles.js, which spreads BA_DEFAULTS
   into BS_DEFAULTS and calls baPlan from its core wrappers (bsCoreP / bsWrapHoles / bsModel / bsMountMesh). bumper-core.js and
   plate2d.js are verbatim copies and stay as they are, so what they can't draw (a slot at a slope, the curved slot at B2) is here.
   Frame: the bumper's own (B1 at 0, +X out along the rail, +Y up). A rail that drops t° toward the bumper runs at −t° in it.
   The ways:  tab    the arm stays level and grows; the slot (or the holes) slopes about its own middle
              arm    the whole rail arm turns about B1, the bar holes stay
              bores  the plate is unchanged; the bumper's bores turn about B1
              hand   a height per rail bolt point, and the bores' angle
   Every key at its default, or slope, aim and lift at 0, gives the same bytes as v0.41.0.
   ========================================================================== */
const BA_DEFAULTS = { bpRailDip: 0, bpTiltBy: "tab", bpLift: 0, bpAim: 0, bpFine: false, bpRailYs: "", bpRailHBy: "auto", bpBoreAng: 0 };
const BA_KEYS = Object.keys(BA_DEFAULTS);
const BA_MAX = 20, BA_BUILD = 30;    // the most the mount corrects (a check says so); the most that is still drawn
const BA_LIFT = 8, BA_ELBOW = 2.8;   // the most the taller tab raises; the least the arm covers past B1 at the elbow
const BA_FINE = 5, BA_WAY = { tab: "Taller tab", arm: "Turned arm", bores: "Bumper bores", hand: "By hand" };
const baNum = v => { const n = +v; return isFinite(n) ? n : 0; }, baLim = (v, m) => Math.max(-m, Math.min(m, v)), baRad = d => d * Math.PI / 180;
const baRot = (q, o, deg) => { const c = Math.cos(baRad(deg)), s = Math.sin(baRad(deg)), x = q[0] - o[0], y = q[1] - o[1]; return [o[0] + c * x - s * y, o[1] + s * x + c * y]; };
const baMean = a => a.reduce((s, v) => s + v, 0) / a.length;
const baYs = P => String(P.bpRailYs || "").split(/[,;\s]+/).filter(v => v !== "" && isFinite(+v)).map(Number);
const baPivot = P => { const b = parseBars(P.bpBars).bars.slice().sort((a, c) => a.y - c.y)[0]; return b ? [b.x, b.y] : [0, 0]; }; // B1, as typed
const baPivotAt = P => { const o = baPivot(P); return P.bpArmDir === "down" ? [o[0], -o[1]] : o; }; // B1 in the bumper's frame

/* what the mount does about the angle: { way, dip, aim, t (slope + aim), lift, set (something is asked for), lean (the core's bar holes
   lean by this), turn (the finished plate is turned back by this), pts (the rail bolt points; a slot's are its two end centres, front
   first; null = as typed, level), yb / yt (the arm's edges), corr (degrees corrected), why (the way picked can't do it), now (the bumper's real aim: + = up) } */
function baPlan(P) {
  const way = BA_WAY[P.bpTiltBy] ? P.bpTiltBy : "tab", dip = baNum(P.bpRailDip), aim = baNum(P.bpAim), hand = way === "hand";
  let t = dip + aim; if (Math.abs(t) < 1e-9) t = 0;
  const lift = way === "tab" ? Math.max(0, Math.min(BA_LIFT, baNum(P.bpLift))) : 0, ys = hand ? baYs(P) : [], solid = P.bsStyle === "bars" && !P.bsWing, bore = hand && !solid ? baNum(P.bpBoreAng) : 0;
  const A = { way, dip, aim, t, lift, bore, set: !!(dip || aim || lift || ys.length || (hand && baNum(P.bpBoreAng))), lean: 0, turn: 0, pts: null, corr: t, now: aim, why: "" };
  if (solid && ((way === "bores" && t) || (hand && baNum(P.bpBoreAng)))) A.why = "Crossing bars have no bores to turn";
  const b = baLim(t, BA_BUILD), holes = bsRailOn(P), X = +P.bpSlotX, Y = +P.bpSlotY, hl = Math.max(0, (P.bpSlotL - P.bpSlotW) / 2);
  if (way === "arm") A.lean = A.turn = b;
  else if (way === "bores") A.turn = solid ? 0 : b;
  else if (way === "tab" && (b || lift)) {
    const xs = holes ? bsRailXs(P) : [X + hl, X - hl], x0 = holes ? baMean(xs) : X, c = Math.cos(baRad(b)), s = Math.sin(baRad(b));
    if (b && Math.max(...xs) - Math.min(...xs) < 0.5) A.why = "One rail point can't set an angle";
    if (lift || !A.why) A.pts = xs.map(x => [x0 + (x - x0) * c, Y - lift - (x - x0) * s]);
  } else if (hand) {
    A.turn = baLim(bore, BA_BUILD);
    if (ys.length) {
      if (holes) A.pts = bsRailXs(P).map((x, i) => [x, i < ys.length ? ys[i] : Y]);
      else { const f = ys[0], r = ys.length > 1 ? ys[1] : Y, d = baLim((f - r) / 2, 0.9 * hl), m = (f + r) / 2, hx = Math.sqrt(Math.max(0, hl * hl - d * d)); A.pts = [[X + hx, m + d], [X - hx, m - d]]; }
    }
    A.corr = (A.pts ? baSlope(A.pts) : 0) + bore; A.now = A.corr - dip; if (Math.abs(A.now) < 0.05) A.now = 0; // level, to what the line shows
  }
  if (A.why && !hand) { A.corr = 0; A.now = -dip; }
  // the arm's edges round the points: the same plastic past the outer points as past today's slot, and never less than the elbow needs
  const y0 = P.bpRailY - P.bpRailH / 2, y1 = P.bpRailY + P.bpRailH / 2;
  A.yb = y0; A.yt = y1;
  if (A.pts && !(hand && P.bpRailHBy === "typed")) {
    const lo = Math.min(...A.pts.map(p => p[1])) - (Y - y0), hi = Math.max(...A.pts.map(p => p[1])) + (y1 - Y);
    if (P.bpArmDir === "down") { A.yt = Math.max(hi, y1); A.yb = Math.min(lo, Math.max(y0, -BA_ELBOW)); }
    else { A.yb = Math.min(lo, y0); A.yt = Math.max(hi, Math.min(y1, BA_ELBOW)); }
  }
  A.H = A.yt - A.yb;
  return A;
}
// how far a row of points drops toward the bumper, in degrees (the best line through them)
function baSlope(pts) {
  const mx = baMean(pts.map(p => p[0])), my = baMean(pts.map(p => p[1])); let a = 0, b = 0;
  pts.forEach(p => { a += (p[0] - mx) * (p[1] - my); b += (p[0] - mx) * (p[0] - mx); });
  return b > 1e-9 ? -Math.atan(a / b) * 180 / Math.PI : 0;
}
// fine adjust: only while a part is held by B1 and B2
const baFineOn = P => P.bpFine === true && baFineOk(P);
const baFineOk = P => P.bsStyle !== "bars" && String(P.bsA || "").split(/[,\s]+/).filter(Boolean).map(Number).sort((a, b) => a - b).join() === "1,2" && parseBars(P.bpBars).bars.length > 1;
// the keys that do nothing as set: left out of saved files and tags (all of them on a level rail, else the other ways' own)
function baUnused(P) { const A = baPlan(P); if (!A.set) return BA_KEYS.filter(k => k !== "bpFine");
  return (A.way === "tab" ? [] : ["bpLift"]).concat(A.way === "hand" ? ["bpAim"] : ["bpRailYs", "bpRailHBy", "bpBoreAng"]); }
// the rail points as By hand's settings, so it starts from the way in use: the heights (and x) of the bolts, and the bores' angle
function baByHand(P) {
  const A = baPlan(P), q = v => +(+v).toFixed(4), o = { bpTiltBy: "hand", bpRailHBy: "auto", bpBoreAng: A.way === "bores" ? q(A.t) : 0, bpRailYs: "" };
  let pts = A.pts;
  if (A.way === "arm" && A.turn) { const c = baPivotAt(P), x = bsRailOn(P) ? bsRailXs(P) : [+P.bpSlotX + (P.bpSlotL - P.bpSlotW) / 2, +P.bpSlotX - (P.bpSlotL - P.bpSlotW) / 2]; pts = x.map(v => baRot([v, +P.bpSlotY], c, -A.turn)); }
  if (!pts) return o;
  o.bpRailYs = pts.map(p => q(p[1])).join(", ");
  if (bsRailOn(P)) o.bpRailXs = pts.map(p => q(p[0])).join(", "); else o.bpSlotX = q(baMean(pts.map(p => p[0])));
  return o;
}
// the way back: the hole positions (or the slot's centre) along the rail that By hand's points stand for, so that the bolts keep their spacing
function baFromHand(P) {
  const A = baPlan(P); if (A.way !== "hand" || !A.pts) return {};
  const t = baSlope(A.pts), q = v => +(+v).toFixed(3), back = A.pts.map(p => baRot(p, baPivotAt(P), t)), arm = Math.abs(t) > 0.05 && back.every(p => Math.abs(p[1] - P.bpSlotY) < 0.02); // on a turned arm's line
  if (!bsRailOn(P)) return arm ? { bpSlotX: q(baMean(back.map(p => p[0]))) } : {};
  const x0 = baMean(A.pts.map(p => p[0])), xs = arm ? back.map(p => p[0]) : A.pts.map(p => x0 + (p[0] - x0) / Math.cos(baRad(t))), even = bsRailXs(Object.assign({}, P, { bpRailXs: "" }));
  return { bpRailXs: even.length === xs.length && even.every((x, i) => Math.abs(x - xs[i]) < 0.02) ? "" : xs.map(q).join(", ") };
}

/* ---------- a slot at a slope (h.ang, radians) and the curved slot at B2 (h.fine: { c: the hole it turns about, half: degrees }) ---------- */
const baSpecial = h => !!h.ang || !!h.fine;
const baEnds = h => { const c = Math.cos(h.ang || 0) * h.hl, s = Math.sin(h.ang || 0) * h.hl; return [[h.x + c, h.y + s], [h.x - c, h.y - s]]; }; // a slot's end centres
function baArc(h) { const dx = h.x - h.fine.c.x, dy = h.y - h.fine.c.y; return { cx: h.fine.c.x, cy: h.fine.c.y, R: Math.hypot(dx, dy), a: Math.atan2(dy, dx), half: baRad(h.fine.half) }; }
function baSpine(h) { // the centre line of the cut
  if (!h.fine) return h.hl > 0 ? baEnds(h) : [[h.x, h.y]];
  const A = baArc(h); return Array.from({ length: 9 }, (_, k) => { const a = A.a + A.half * (k / 4 - 1); return [A.cx + A.R * Math.cos(a), A.cy + A.R * Math.sin(a)]; });
}
function baHolePoly(h) {
  if (!baSpecial(h)) return holePolyOf(h);
  if (!h.fine) return orient(slotPts(0, 0, h.hl, h.r, 24).map(p => { const q = baRot(p, [0, 0], h.ang * 180 / Math.PI); return [h.x + q[0], h.y + q[1]]; }), -1);
  const A = baArc(h), o = [], at = (R, a) => [A.cx + R * Math.cos(a), A.cy + R * Math.sin(a)], cap = (a, a0) => { const c = at(A.R, a); for (let k = 1; k < 24; k++) { const b = a0 + Math.PI * k / 24; o.push([c[0] + h.r * Math.cos(b), c[1] + h.r * Math.sin(b)]); } };
  const lo = A.a - A.half, hi = A.a + A.half;
  for (let k = 0; k <= 8; k++) o.push(at(A.R + h.r, lo + (hi - lo) * k / 8));
  cap(hi, hi); for (let k = 0; k <= 8; k++) o.push(at(A.R - h.r, hi - (hi - lo) * k / 8));
  cap(lo, lo + Math.PI); return orient(o, -1);
}
function baLand(h, outline) { // holeLand for these: the plastic between the cut and the plate's edge
  if (!baSpecial(h)) return holeLand(h, outline);
  const S = baSpine(h); let d = Infinity, cross = S.some(p => windingAt([outline], p[0], p[1]) <= 0);
  for (let k = 0; k + 1 < S.length; k++) for (let i = 0, n = outline.length; i < n; i++) { const p = outline[i], q = outline[(i + 1) % n]; if (segsCross(S[k], S[k + 1], p, q)) cross = true; d = Math.min(d, segSegDist(S[k], S[k + 1], p, q)); }
  return cross ? -h.r : d - h.r;
}
// the plastic between two cuts
function baGap(a, b) { const A = baSpine(a), B = baSpine(b), seg = S => S.length > 1 ? S.slice(1).map((q, i) => [S[i], q]) : [[S[0], S[0]]]; let d = Infinity;
  seg(A).forEach(p => seg(B).forEach(q => { d = Math.min(d, segsCross(p[0], p[1], q[0], q[1]) ? 0 : segSegDist(p[0], p[1], q[0], q[1])); })); return d - a.r - b.r; }
function baPrism(outline, holes, T) { // prismMesh with these cuts
  if (!holes.some(baSpecial)) return prismMesh(outline, holes, T);
  const xs = outline.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), box = orient([[x0 - 1, 0], [x1 + 1, 0], [x1 + 1, T], [x0 - 1, T]], 1);
  return meshModel({ Apolys: [box], bands: null, bounds: [], levels: [{ lo: -1e9, hi: 1e9, zm: T / 2, polys: [orient(outline, 1)].concat(holes.map(baHolePoly)) }] });
}
/* ---------- the template files: the core's writers, with these cuts added as true lines and arcs ---------- */
function baEntities(h) {
  const deg = a => ((a * 180 / Math.PI) % 360 + 360) % 360;
  if (!h.fine) { const [f, r] = baEnds(h), n = [-Math.sin(h.ang) * h.r, Math.cos(h.ang) * h.r], a = deg(h.ang), u = p => [p[0] + n[0], p[1] + n[1]], d = p => [p[0] - n[0], p[1] - n[1]];
    return [{ type: "line", a: d(r), b: d(f) }, { type: "arc", cx: f[0], cy: f[1], r: h.r, a0: (a + 270) % 360, a1: (a + 90) % 360 }, { type: "line", a: u(f), b: u(r) }, { type: "arc", cx: r[0], cy: r[1], r: h.r, a0: (a + 90) % 360, a1: (a + 270) % 360 }]; }
  const A = baArc(h), lo = A.a - A.half, hi = A.a + A.half, at = a => [A.cx + A.R * Math.cos(a), A.cy + A.R * Math.sin(a)], p = at(hi), q = at(lo);
  return [{ type: "arc", cx: A.cx, cy: A.cy, r: A.R + h.r, a0: deg(lo), a1: deg(hi) }, { type: "arc", cx: p[0], cy: p[1], r: h.r, a0: deg(hi), a1: deg(hi + Math.PI) },
    { type: "arc", cx: A.cx, cy: A.cy, r: A.R - h.r, a0: deg(lo), a1: deg(hi) }, { type: "arc", cx: q[0], cy: q[1], r: h.r, a0: deg(lo + Math.PI), a1: deg(lo) }];
}
function baDxf(outline, holes) {
  const sp = holes.filter(baSpecial), t = dxfText(outline, holes.filter(h => !baSpecial(h))); if (!sp.length) return t;
  const f = v => (+v).toFixed(6), L = [], put = (...a) => { for (let i = 0; i < a.length; i += 2) L.push(String(a[i]), String(a[i + 1])); };
  sp.forEach(h => baEntities(h).forEach(e => e.type === "line" ? put(0, "LINE", 8, "HOLES", 10, f(e.a[0]), 20, f(e.a[1]), 30, f(0), 11, f(e.b[0]), 21, f(e.b[1]), 31, f(0))
    : put(0, "ARC", 8, "HOLES", 10, f(e.cx), 20, f(e.cy), 30, f(0), 40, f(e.r), 50, f(e.a0), 51, f(e.a1))));
  const end = "0\nENDSEC\n0\nEOF\n"; return t.slice(0, -end.length) + L.join("\n") + "\n" + end;
}
function baSvg(outline, holes, opts) {
  const sp = holes.filter(baSpecial), t = svgText(outline, holes.filter(h => !baSpecial(h)), opts); if (!sp.length) return t;
  const x0 = Math.min(...outline.pts.map(q => q[0])), y1 = Math.max(...outline.pts.map(q => q[1])), m = 12, X = x => (x - x0 + m).toFixed(4), Y = y => (y1 - y + m + 10).toFixed(4); // svgText's own frame
  const o = []; sp.forEach(h => {
    o.push(`<path d="M ${baHolePoly(h).map(q => X(q[0]) + " " + Y(q[1])).join(" L ")} Z" fill="none" stroke="#c00" stroke-width="0.2"/>`);
    const S = baSpine(h), e = S[0], u = h.fine ? baArc(h).a + Math.PI / 2 : h.ang, c = h.r + (h.fine ? baArc(h).R * baArc(h).half : h.hl) + 2.5, d = h.r + 2.5, cu = Math.cos(u), su = Math.sin(u);
    o.push(`<path d="M ${X(h.x - c * cu)} ${Y(h.y - c * su)} L ${X(h.x + c * cu)} ${Y(h.y + c * su)} M ${X(h.x + d * su)} ${Y(h.y - d * cu)} L ${X(h.x - d * su)} ${Y(h.y + d * cu)}" stroke="#06c" stroke-width="0.12"/>`);
    if (h.id) o.push(`<text x="${X((h.fine ? h.x : e[0]) + h.r + 0.8)}" y="${Y((h.fine ? h.y : e[1]) + h.r + 0.6)}" font-size="2.2" fill="#06c">${h.id}</text>`); });
  return t.replace(/<\/svg>\s*$/, "") + o.join("\n") + "\n</svg>";
}

/* ---------- words: the checks, the result line, the file names' tokens ---------- */
const baD = v => String(+(+v).toFixed(1)); // 0.1
const baAimText = v => Math.abs(v) < 0.05 ? "sits level" : `points ${v > 0 ? "up" : "down"} ${baD(Math.abs(v))}°`;
// how much higher the bumper's first hole sits than on a level rail with today's plate (fix: the rail points' middle in the bumper's frame)
function baRise(P, BM, now) { const F = bsFix(BM), o = baPivotAt(P); return baRot(o, F, now)[1] - F[1] - (o[1] - P.bpSlotY); }
const baEndGap = t => { const a = baRad(Math.abs(t)); return (4.5 + 6 * Math.sin(a)) / Math.cos(a); }; // for a rail 12 tall
function baChecks(P, BM) { // BM: the plate as printed (the core's frame)
  const A = baPlan(P), L = [], c = (lvl, msg, id) => L.push({ lvl, msg, id });
  if (Math.abs(A.way === "hand" ? A.corr : A.t) > BA_MAX + 1e-9) c("bad", A.way === "hand" ? "The mount can correct 20° at most. Bring the rail points closer to level, or turn the bores less." : "The mount can correct 20° at most. Lower the slope or the aim.", A.way === "hand" ? "bpTiltBy" : "bpRailDip");
  if (A.why) c("bad", `${A.why}: use ${A.way === "tab" ? "two or more rail bolts" : "the taller tab or the turned arm"}.`, "bpTiltBy");
  if (A.pts) {
    if (A.H > 12) c("info", `The rail tab is ${baD(A.H)} tall. Check for room above and below the rail${A.way === "tab" && A.t ? ", or use the turned arm" : ""}.`, "bpTiltBy");
    const rail = BM.railHoles || [BM.slot]; rail.forEach(r => BM.holes.concat(BM.hookOff ? [] : [BM.hook]).forEach(h => { const g = baGap(r, h);
      if (g < BM.limit) c(g <= 0 ? "bad" : "warn", g <= 0 ? `${r.id} runs into ${h.id}: move that rail point.` : `Only ${f2(g)} mm between ${r.id} and ${h.id}.`, "bpSlotX"); }));
  }
  if (Math.abs(A.now) > 10 + 1e-9) c("info", `The bumper points ${A.now > 0 ? "up" : "down"} ${baD(Math.abs(A.now))}°. Check that it clears the ${typeof BP_REAR !== "undefined" && BP_REAR ? "body" : "hood"} and the tires.`, A.way === "hand" ? "bpTiltBy" : "bpAim");
  if (A.dip) c("info", `The rails must end ${baD(baEndGap(A.corr))} mm or more behind B1, or they touch the bumper's mounting block.`, "bpRailDip");
  if (baFineOn(P)) c("info", "Fine adjust: the angle is held by friction. Use washers and check it after a hard hit.", "bpFine");
  return L;
}
function baResult(P, BM) { // the line under the settings
  const A = baPlan(P), up = baRise(P, BM, A.now), at = Math.abs(up) < 0.05 ? "at its normal height" : `${baD(Math.abs(up))} ${up > 0 ? "higher" : "lower"} than on a level rail`;
  if (!A.set) return "Level rail, nothing to correct.";
  if (A.way === "hand") return `These points correct ${baD(A.corr - A.bore)}°${A.bore ? ` and the bores ${baD(A.bore)}°` : ""}. ${A.dip ? `On your ${baD(A.dip)}° rail, the` : "The"} bumper ${baAimText(A.now)}, ${at}. The arm is ${baD(A.H)} tall. Reprint the two mount plates${A.bore ? " and the bumper" : ""}.`;
  const sits = `The bumper ${baAimText(A.now)}, ${at}.`;
  if (A.why) return `${A.why}, so nothing is corrected. ${sits}`;
  if (!A.t && !A.lift) return `Nothing corrected: the bumper follows the rail. ${sits}`;
  if (A.way === "arm") return `Turned arm, corrects ${baD(A.t)}°. ${sits} Reprint the two mount plates only.`;
  if (A.way === "bores") return `Bumper bores, turned ${baD(A.t)}°. ${sits} Reprint the bumper only: the mount plates stay the same.`;
  return `Taller tab, ${baD(A.H)} tall${A.t ? `, corrects ${baD(A.t)}°` : ""}${A.lift ? `, raises ${baD(A.lift)}` : ""}. ${sits} Reprint the two mount plates only.`;
}
// aa8 = turned arm 8°, ta8u5 = taller tab 8°, raised 5 (By hand: what its points give), fa = fine adjust; ba8 (bores) goes on the bumper's name
function baTokens(P) {
  const A = baPlan(P), o = [], up = A.pts ? P.bpSlotY - baMean(A.pts.map(p => p[1])) : 0, corr = A.corr - A.bore;
  if (A.way === "arm" && A.t) o.push("aa" + fT(A.t)); else if (A.pts) o.push("ta" + baD(corr).replace(/^-0$/, "0") + (Math.abs(up) >= 0.05 ? "u" + baD(up) : ""));
  if (baFineOn(P)) o.push("fa" + BA_FINE);
  return o;
}
const baBoreToken = P => { const A = baPlan(P), b = A.way === "bores" ? A.t : A.bore; return b && !A.why ? "ba" + fT(b) : null; };
