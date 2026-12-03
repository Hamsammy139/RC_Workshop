/* ============================================================================
   src/bumper/bumper-core.js — E13 mount model, bars, checks, relevance and the bumper defaults (bp…, bb… keys)
   Ported VERBATIM from the standalone RC Skid Plate Designer v0.5.0 (index.html lines 2203–2392, 2913–2922).
   Runs inside the BumperApp scope (build.js), after src/bumper/deps.js; tests/bumper/bumper-tests.js proves the
   meshes, checks and exports byte-identical to the frozen standalone app (oracles/skid_plate_designer_v0.5.0_*.html).
   ========================================================================== */
/* ---------- E13: Front bumper mount (a real truck's photo + calipers, 2026-10-07) ----------
   Frame: origin = the corner bar hole B1, +X toward the hook ear, +Y up the bar arm. Bar holes B1 (bottom) .. Bn (top) are editable;
   the bar arm follows them (a spine through the hole centres), the rail arm runs to -X with the frame-rail slot. */
const BUMPER_BARS_DEFAULT = "0, 0\n1.154, 16.4596\n-0.9413, 32.2209"; // calipered pitches 16.5 / 15.9 along the photo directions
function parseBars(text) {
  const bars = [], errors = [];
  String(text || "").split(/\n/).forEach((ln, i) => {
    const s = ln.replace(/#.*/, "").trim(); if (!s) return;
    const f = s.split(/[\s,;]+/).filter(t => t !== ""), num = t => (t === undefined || t === "-") ? undefined : Number(t);
    const x = num(f[0]), y = num(f[1]), d = num(f[2]), od = num(f[3]);
    if (f.length < 2 || !isFinite(x) || !isFinite(y) || (d !== undefined && !(d > 0)) || (od !== undefined && !(od > 0))) { errors.push(i + 1); return; }
    bars.push({ x, y, d, od, line: i });
  });
  return { bars, errors };
}
function fmtBar(b) { const q = v => String(+(+v).toFixed(6)); return `${q(b.x)}, ${q(b.y)}` + (b.d !== undefined || b.od !== undefined ? `, ${b.d !== undefined ? q(b.d) : "-"}` : "") + (b.od !== undefined ? `, ${q(b.od)}` : ""); }
/* change the number of bars: remove from the top, or add above the top hole along the last segment at the pitch */
function barsSetCount(text, n, pitch) {
  const pb = parseBars(text), bs = pb.bars.slice().sort((a, b) => a.y - b.y); n = Math.max(1, Math.min(6, Math.round(n)));
  if (!bs.length) bs.push({ x: 0, y: 0 });
  while (bs.length > n) bs.pop();
  while (bs.length < n) {
    const t = bs[bs.length - 1], p = bs.length > 1 ? bs[bs.length - 2] : null;
    let dx = 0, dy = 1; if (p) { const l = Math.hypot(t.x - p.x, t.y - p.y); if (l > 1e-9) { dx = (t.x - p.x) / l; dy = (t.y - p.y) / l; } }
    bs.push({ x: +(t.x + dx * pitch).toFixed(4), y: +(t.y + dy * pitch).toFixed(4) });
  }
  return bs.map(fmtBar).join("\n");
}
/* equal pitch (hole to hole) along the current arm line (the polyline through the holes), keeping B1 and the top hole */
function barsSpread(text) {
  const bs = parseBars(text).bars.slice().sort((a, b) => a.y - b.y), n = bs.length; if (n < 3) return bs.map(fmtBar).join("\n");
  const pts = bs.map(b => [b.x, b.y]), cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const tot = cum[n - 1], at = s => { let i = 1; while (i < n - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / Math.max(1e-12, cum[i] - cum[i - 1]); return [pts[i - 1][0] + t * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1])]; };
  const next = (s0, p) => { const c = at(s0); let lo = s0, hi = tot; if (Math.hypot(at(hi)[0] - c[0], at(hi)[1] - c[1]) < p) return null; for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2, q = at(m); if (Math.hypot(q[0] - c[0], q[1] - c[1]) < p) lo = m; else hi = m; } return hi; };
  const walk = p => { const ss = [0]; for (let k = 1; k < n; k++) { const s1 = next(ss[k - 1], p); if (s1 === null) return null; ss.push(s1); } return ss; };
  let lo = 0, hi = tot; for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2, w = walk(m); if (w && w[n - 1] < tot) lo = m; else hi = m; }
  const ss = walk(lo) || [];
  return bs.map((b, k) => { if (k === 0 || k === n - 1 || ss[k] === undefined) return fmtBar(b); const q = at(ss[k]); return fmtBar(Object.assign({}, b, { x: +q[0].toFixed(6), y: +q[1].toFixed(6) })); }).join("\n");
}
function editBar(text, i, w) { // rewrite one bar line (keeps the other lines and comments)
  const L = String(text || "").split(/\n/), pb = parseBars(text), b = pb.bars[i]; if (!b) return text;
  const nb = Object.assign({}, b); Object.keys(w).forEach(k => { nb[k] = w[k] === null ? undefined : w[k]; });
  L[b.line] = fmtBar(nb) + (L[b.line].includes("#") ? "  " + L[b.line].slice(L[b.line].indexOf("#")) : "");
  return L.join("\n");
}
function bumperEarD(P) { return P.bpEarMode === "typed" ? P.bpEarD : P.bpHookD + 4; }
function bumperModel(P) {
  const warns = [], R = Math.max(0, P.bpR), Rf = Math.max(0, P.bpFillet), Re = Math.max(0, P.bpEarFillet);
  const pb = parseBars(P.bpBars), list = pb.bars.length ? pb.bars : [{ x: 0, y: 0, line: -1 }];
  const holes = list.map((b, i) => ({ id: "B" + (i + 1), i, x: b.x, y: b.y, r: (b.d || P.bpHoleD) / 2, hl: 0, od: b.od || P.bbOD, own: b.d !== undefined }));
  const ord = holes.slice().sort((a, b) => a.y - b.y), orderOK = ord.every((h, k) => h.i === k), B1 = ord[0], top = ord[ord.length - 1];
  let yb = B1.y + P.bpRailY - P.bpRailH / 2, yt = B1.y + P.bpRailY + P.bpRailH / 2;
  if (yb > B1.y - 0.05) { yb = B1.y - 0.05; warns.push("bpRailY"); }
  // the top edge sits Top margin above the top hole, and never below the rail arm or the hook ear (so they always join the bar arm)
  const yTop = Math.max(top.y + Math.max(0.5, P.bpTopM), yt + 1, P.bpEarOn ? P.bpHookY + bumperEarD(P) / 2 + 1 : -Infinity);
  if (yt > yTop - 1) { yt = yTop - 1; warns.push("bpRailH"); }
  const w0 = P.bpArmW0, w1 = P.bpArmSame ? P.bpArmW0 : P.bpArmW1, hAt = y => (w0 + (w1 - w0) * Math.max(0, Math.min(1, (y - yb) / Math.max(1e-9, yTop - yb)))) / 2;
  // spine: bottom of the plate under B1, then the bar holes (or straight to the top hole)
  let S = [[B1.x, yb]].concat((P.bpArmShape === "straight" ? (ord.length > 1 ? [B1, top] : [B1]) : ord).map(h => [h.x, h.y]));
  S = S.filter((q, k) => k === 0 || Math.hypot(q[0] - S[k - 1][0], q[1] - S[k - 1][1]) > 1e-6);
  const d = []; for (let k = 0; k < S.length - 1; k++) { const l = Math.hypot(S[k + 1][0] - S[k][0], S[k + 1][1] - S[k][1]); d.push([(S[k + 1][0] - S[k][0]) / l, (S[k + 1][1] - S[k][1]) / l]); }
  const nR = u => [u[1], -u[0]];
  const right = [], left = [], bends = [];
  for (let k = 0; k < S.length; k++) {
    let m;
    if (k === 0) m = nR(d[0]);
    else if (k === S.length - 1) m = nR(d[k - 1]);
    else { const a = nR(d[k - 1]), b = nR(d[k]), den = 1 + a[0] * b[0] + a[1] * b[1]; m = den > 1e-6 ? [(a[0] + b[0]) / den, (a[1] + b[1]) / den] : a; const ml = Math.hypot(m[0], m[1]); if (ml > 2) m = [m[0] * 2 / ml, m[1] * 2 / ml];
      if (k >= 1) bends.push({ at: k - 1, deg: Math.acos(Math.max(-1, Math.min(1, d[k - 1][0] * d[k][0] + d[k - 1][1] * d[k][1]))) * 180 / Math.PI }); }
    const h = hAt(S[k][1]); right.push([S[k][0] + m[0] * h, S[k][1] + m[1] * h]); left.push([S[k][0] - m[0] * h, S[k][1] - m[1] * h]);
  }
  { // extend both sides to a horizontal top edge at yTop (top margin measured straight up from the top hole)
    const dl = d[d.length - 1], Sm = S[S.length - 1], Pe = [Sm[0] + dl[0] * (yTop - Sm[1]) / dl[1], yTop], he = hAt(yTop), n = nR(dl);
    const ext = (Q, sg) => { const a = Q[Q.length - 1], e = [Pe[0] + sg * n[0] * he, Pe[1] + sg * n[1] * he], t = Math.abs(e[1] - a[1]) > 1e-9 ? (yTop - a[1]) / (e[1] - a[1]) : 1; return [a[0] + (e[0] - a[0]) * t, yTop]; };
    right.push(ext(right, 1)); left.push(ext(left, -1));
  }
  const xL = Math.min(B1.x - P.bpRailL, left[0][0] - 2);
  if (xL < B1.x - P.bpRailL - 1e-9) warns.push("bpRailL");
  // ear (recovery hook): a boss on the right side, joined by a neck as wide as the boss
  const hook = { id: "Hook", x: P.bpHookX, y: P.bpHookY, r: P.bpHookD / 2, hl: 0 }, re = bumperEarD(P) / 2;
  let ear = null;
  const C = (p, rc, rv, arcOut) => ({ p, rc: rc || 0, rv: rv || 0, arcOut });
  const arcs = [];
  let RS = right.map((p, k) => C(p, R, Rf));
  if (P.bpEarOn) {
    const cut = y => { for (let i = 0; i < right.length - 1; i++) if (right[i][1] <= y && y < right[i + 1][1]) { const a = right[i], b = right[i + 1], t = (y - a[1]) / (b[1] - a[1]); return { i, p: [a[0] + t * (b[0] - a[0]), y] }; } return null; };
    const ya = hook.y - re, yb2 = hook.y + re, A = cut(ya), B = cut(yb2);
    if (A && B && ya > yb + 0.3 && hook.x > Math.max(A.p[0], B.p[0]) + 0.3) {
      const id = arcs.length; arcs.push({ cx: hook.x, cy: hook.y, r: re, ccw: true });
      const ns = 24, earPts = [];
      for (let k = 0; k <= ns; k++) { const t = -Math.PI / 2 + Math.PI * k / ns; earPts.push(C(k === 0 ? [hook.x, ya] : k === ns ? [hook.x, yb2] : [hook.x + re * Math.cos(t), hook.y + re * Math.sin(t)], 0, 0, k < ns ? id : null)); }
      RS = RS.slice(0, A.i + 1).concat([C(A.p, 0, Re)], earPts, [C(B.p, 0, Re)], RS.slice(B.i + 1));
      ear = { r: re, wall: re - hook.r, ya, yb: yb2, joinA: A.p, joinB: B.p };
    } else warns.push("bpEarOn");
  }
  // left side from the top down to where it meets the rail arm top (yt)
  const LS = left.slice().reverse(); let J = null, keep = [];
  for (let i = 0; i < LS.length - 1; i++) { const a = LS[i], b = LS[i + 1]; if (i > 0) keep.push(a); if (a[1] > yt && b[1] <= yt) { const t = (yt - a[1]) / (b[1] - a[1]); J = [a[0] + t * (b[0] - a[0]), yt]; break; } }
  if (!J) { J = [left[0][0], yt]; keep = []; }
  const V = [C([xL, yb], R, 0)].concat(RS, [C(left[left.length - 1], R, Rf)], keep.map(p => C(p, R, Rf)), [C(J, 0, Rf), C([xL, yt], R, 0)]);
  V[1].rv = 0; // R0 (bottom right) is a plain outside corner
  const O = roundPoly(V, arcs);
  const slot = { id: "Slot", x: P.bpSlotX, y: P.bpSlotY, r: P.bpSlotW / 2, hl: Math.max(0, (P.bpSlotL - P.bpSlotW) / 2) };
  const allHoles = holes.concat([hook, slot]);
  allHoles.forEach(h => { h.land = holeLand(h, O.pts); });
  let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity, ex1 = -Infinity;
  O.pts.forEach(q => { bx0 = Math.min(bx0, q[0]); by0 = Math.min(by0, q[1]); by1 = Math.max(by1, q[1]); ex1 = Math.max(ex1, q[0]); });
  right.concat(left).forEach(q => { bx1 = Math.max(bx1, q[0]); });
  const lw = Math.max(0.2, P.bpLineW), limit = Math.max(1.6, 4 * lw);
  let minLand = Infinity, who = null; allHoles.forEach(h => { if (h.land < minLand) { minLand = h.land; who = h.id; } });
  return { outline: O, holes, hook, slot, allHoles, ear, spine: S, right, left, bends, yb, yt, yTop, xL, hAt, orderOK, errors: pb.errors, warns, T: P.bpT,
    W: bx1 - bx0, H: by1 - by0, Wall: ex1 - bx0, bbox: [bx0, Math.max(bx1, ex1), by0, by1], limit, minLand, minLandWho: who, selfX: polySelfIntersects(O.pts), area: polyArea(O.pts) };
}
function buildBumperMesh(P) { const BM = bumperModel(P), R = prismMesh(BM.outline.pts, BM.holes.concat([BM.hook, BM.slot]), P.bpT); return { BM, pos: R.pos, verts: R.verts, idx: R.idx }; }
function barLength(P) { return P.bbLenMode === "frame" ? P.bbFrameW + 2 * P.bbSpacer : P.bbLen; }
/* the Standoff Designer's parameter object for one crossing bar (ported module SO below) */
function barSO(P, od) {
  const hasBore = P.bbInterior !== "solid", boreD = P.bbBorePreset === "custom" ? P.bbBoreCustom : (+P.bbBorePreset + P.bbClear);
  return { interiorMode: hasBore ? "standoff" : "solid", hasBore, boreD: hasBore ? boreD : 0, mainR: hasBore ? boreD / 2 : 0,
    boreShape: hasBore ? P.bbBoreShape : "round", boreFlatDepth: P.bbBoreFlat, through: hasBore ? P.bbThrough : true, blindDepth: P.bbBlindDepth,
    cbMode: hasBore ? P.bbCbMode : "off", cbR: P.bbCbDia / 2, cbDepth: P.bbCbDepth, cbShape: hasBore ? P.bbCbShape : "round",
    boreChamferMode: hasBore ? P.bbBoreChMode : "off", boreChamferSize: P.bbBoreChSize,
    shape: P.bbShape, outerSize: od || P.bbOD, rectW: P.bbRectW, rectD: P.bbRectD, filletOn: P.bbFilletOn, filletR: P.bbFilletR,
    fluteCount: Math.round(P.bbFluteCount), fluteDepth: P.bbFluteDepth, flatCount: String(P.bbFlatCount) === "2" ? 2 : 1, flatDepth: P.bbFlatDepth,
    knurlCount: Math.round(P.bbKnurlCount), knurlDepth: P.bbKnurlDepth,
    odProfileMode: P.bbShape === "round" ? P.bbOdMode : "constant", odStepD1: P.bbStepD1, odStepL1: P.bbStepL1, odStepD2: P.bbStepD2, odTaperD0: P.bbTaperD0, odTaperD1: P.bbTaperD1,
    outerChamferMode: P.bbOdMode === "constant" || P.bbShape !== "round" ? P.bbChMode : "off", outerChamferSize: P.bbChSize,
    length: barLength(P), exportMode: "single", qty: 1, gutter: P.bbGutter, gridColsMode: "auto", gridCols: 1 };
}
function barsBuild(P, BM) { // one standoff mesh per distinct bar OD
  const cache = new Map(), bars = BM.holes.map(h => { const key = String(h.od); if (!cache.has(key)) { const S = barSO(P, h.od); cache.set(key, { S, tris: SO.buildPartTris(S), wall: SO.computeWallStock(S), vol: SO.analyticVolume(S), rMax: SO.outerMaxRadius(S) }); } return Object.assign({ h }, cache.get(key)); });
  return bars;
}
function barsLayout(bars, gutter) { // the Standoff Designer's square grid, for mixed bar sizes
  const n = bars.length, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), cell = Math.max(...bars.map(b => b.rMax)) * 2 + gutter;
  const tW = (cols - 1) * cell, tH = (rows - 1) * cell, all = [];
  bars.forEach((b, k) => { const dx = (k % cols) * cell - tW / 2, dy = Math.floor(k / cols) * cell - tH / 2; for (const p of b.tris) all.push([p[0] + dx, p[1] + dy, p[2]]); });
  return SO.trisToFloat32(all);
}
const M3_STOCK = M3_LEN;
function screwSuggest(L) { const lo = M3_STOCK.filter(v => v <= L).pop(), hi = M3_STOCK.find(v => v >= L); return { L, txt: lo === undefined ? "M3×" + hi : hi === undefined ? "M3×" + lo + "+" : lo === hi ? "M3×" + lo : `M3×${lo}–${hi}` }; }
function bumperChecks(P, BM, bars) {
  const out = [], is = (lvl, msg, id, pr) => out.push({ lvl, msg, id, pr: pr || 5 }), lw = Math.max(0.2, P.bpLineW), limit = BM.limit;
  if (BM.selfX) is("bad", "The mount outline crosses itself — check the bar holes, arm widths and rail arm.", "bpBars", 1);
  if (BM.errors.length) is("warn", `Bar table: line ${BM.errors.join(", ")} not understood (x, y [, hole Ø] [, bar OD]).`, "bpBars", 6);
  if (!BM.orderOK) is("warn", "Bar holes should go up the arm in order (B1 at the bottom) — the arm follows them sorted by height.", "bpBars", 6);
  const ctl = h => h.id === "Hook" ? "bpHookX" : h.id === "Slot" ? "bpSlotX" : "bpBars";
  BM.allHoles.forEach(h => { if (h.land <= 0) is("bad", `${h.id} is cut by the plate edge — ${h.id === "Slot" ? "move the slot or lengthen the rail arm" : h.id === "Hook" ? "move the hook hole or turn the ear on" : "raise the top margin or widen the arm"}.`, ctl(h), 1); });
  BM.allHoles.forEach(h => { if (h.land > 0 && h.land < limit && !(h.id === "Hook" && BM.ear)) is("warn", `Only ${f2(h.land)} mm between ${h.id} and the edge.`, ctl(h), 4); });
  if (BM.ear) { if (BM.ear.wall < 2 * lw) is("bad", `Hook ear wall ${f2(BM.ear.wall)} mm — too thin to print. Set the ear back to Auto (hook Ø + 4).`, "bpEarD", 3); else if (BM.ear.wall < limit) is("warn", `Hook ear wall ${f2(BM.ear.wall)} mm — thin for ${P.bpMat}. Set the ear back to Auto (hook Ø + 4).`, "bpEarD", 4); }
  else if (P.bpEarOn) is("warn", "The hook ear does not meet the plate edge (hook hole inside the plate or past the top/bottom) — no ear was built.", "bpHookX", 6);
  for (let i = 0; i < BM.holes.length; i++) for (let j = i + 1; j < BM.holes.length; j++) { const a = BM.holes[i], b = BM.holes[j], dd = Math.hypot(a.x - b.x, a.y - b.y);
    if (dd < Math.max(a.od, b.od) + 1) is("bad", `Bars ${i + 1} and ${j + 1} touch (pitch ${f2(dd)}, bar OD ${fT(Math.max(a.od, b.od))}).`, "bpBars", 2); }
  BM.holes.forEach(h => { const w = 2 * BM.hAt(h.y); if (h.od > w + 1e-9) is("info", `Bar ${h.i + 1} (Ø${fT(h.od)}) is wider than the arm there (${f2(w)}) — the bar end overhangs.`, "bbOD", 8); });
  if (bars) { const w = Math.min(...bars.map(b => b.wall));
    if (w <= 0) is("bad", "Bar bore/counterbore leaves no material — shrink the bore or grow the bar.", "bbOD", 2); else if (w < 0.8) is("bad", `Bar wall stock ${f2(w)} mm is too thin to print.`, "bbOD", 3); else if (w < 1.6) is("warn", `Bar wall stock is thin (${f2(w)} mm) — it may crack under load.`, "bbOD", 5); }
  if (barLength(P) > 250) is("info", `Bar length ${fT(barLength(P))} mm exceeds a typical bed diagonal (~250 mm).`, "bbLen", 8);
  if (BM.W > 250 || BM.H > 250) is("info", "The mount is larger than a typical bed.", "bpRailL", 8);
  BM.bends.forEach(b => { if (b.deg > 25) is("info", `Arm bends ${b.deg.toFixed(0)}° at bar ${b.at + 1} — check it is what you want.`, "bpBars", 8); });
  if (BM.warns.includes("bpRailY") || BM.warns.includes("bpRailH")) is("warn", "The rail arm was limited to fit (it must sit below B1 and under the top of the arm).", "bpRailY", 6);
  return out;
}
function bumperRelevance(P) {
  const R = {}, un = (id, why) => { if (!R[id]) R[id] = { why, kind: "unused" }; };
  if (P.bpArmSame) un("bpArmW1", "Follows the bottom width while “Same width” is on.");
  if (!P.bpEarOn) ["bpEarMode", "bpEarD", "bpEarFillet"].forEach(id => un(id, "The hook ear is off."));
  else if (P.bpEarMode !== "typed") un("bpEarD", "Auto = hook Ø + 4.");
  if (P.bbLenMode === "frame") un("bbLen", "Bar length comes from the frame width."); else ["bbFrameW", "bbSpacer"].forEach(id => un(id, "Only used when the length comes from the frame."));
  const s = P.bbShape;
  if (s !== "rect") ["bbRectW", "bbRectD"].forEach(id => un(id, "Only used by the rectangle shape.")); else un("bbOD", "The rectangle uses its width and depth.");
  if (s !== "square") ["bbFilletOn", "bbFilletR"].forEach(id => un(id, "Only used by the square shape.")); else if (!P.bbFilletOn) un("bbFilletR", "Corner fillet is off.");
  if (s !== "fluted") ["bbFluteCount", "bbFluteDepth"].forEach(id => un(id, "Only used by the fluted shape."));
  if (s !== "dflat") ["bbFlatCount", "bbFlatDepth"].forEach(id => un(id, "Only used by the D-flat shape."));
  if (s !== "knurled") ["bbKnurlCount", "bbKnurlDepth"].forEach(id => un(id, "Only used by the knurled shape."));
  if (s !== "round") un("bbOdMode", "Stepped / tapered profiles are round-only.");
  const od = s === "round" ? P.bbOdMode : "constant";
  if (od !== "stepped") ["bbStepD1", "bbStepL1", "bbStepD2"].forEach(id => un(id, "Only used by the stepped profile."));
  if (od !== "tapered") ["bbTaperD0", "bbTaperD1"].forEach(id => un(id, "Only used by the tapered profile."));
  if (od !== "constant") ["bbChMode", "bbChSize"].forEach(id => un(id, "The rim chamfer is off on stepped / tapered bars (as in the Standoff Designer)."));
  else if (P.bbChMode === "off") un("bbChSize", "Rim chamfer is off.");
  if (P.bbInterior === "solid") ["bbBorePreset", "bbClear", "bbBoreCustom", "bbThrough", "bbBlindDepth", "bbBoreShape", "bbBoreFlat", "bbCbMode", "bbCbDia", "bbCbDepth", "bbCbShape", "bbBoreChMode", "bbBoreChSize"].forEach(id => un(id, "The bar is solid (no bore)."));
  else {
    if (P.bbBorePreset === "custom") un("bbClear", "A custom bore is used as typed."); else un("bbBoreCustom", "Only used with the Custom bore preset.");
    if (P.bbThrough) un("bbBlindDepth", "The bore runs through.");
    if (P.bbBoreShape !== "dflat") un("bbBoreFlat", "Only used by the D-flat bore.");
    if (P.bbCbMode === "off") ["bbCbDia", "bbCbDepth", "bbCbShape"].forEach(id => un(id, "Counterbore is off."));
    if (P.bbBoreChMode === "off") un("bbBoreChSize", "Bore chamfer is off.");
  }
  return R;
}

/* the bumper's defaults (the standalone kept them in the skid's DEFAULTS; the E12 plate's mp* keys are left out) */
const BP_DEFAULTS = {
  bpT: 2.8, bpRailL: 42.33, bpRailH: 10.2, bpRailY: -0.21, bpArmW0: 11.2, bpArmW1: 10.6, bpArmSame: false, bpTopM: 5.0, bpArmShape: "follow", bpR: 2.0, bpFillet: 2.0,
  bpHoleD: 3.4, bpBars: BUMPER_BARS_DEFAULT, bpSlotX: -24.55, bpSlotY: 0, bpSlotL: 29.25, bpSlotW: 3.4, bpEarOn: true, bpHookX: 10.30, bpHookY: 2.89, bpHookD: 3.4,
  bpEarMode: "auto", bpEarD: 7.4, bpEarFillet: 1.0, bpMat: "PETG", bpLineW: 0.4,
  bbCount: 3, bbPitch: 16.2, bbLenMode: "typed", bbLen: 75, bbFrameW: 75, bbSpacer: 0, bbShape: "round", bbOD: 8, bbRectW: 8, bbRectD: 6, bbFilletOn: false, bbFilletR: 1.2,
  bbFluteCount: 8, bbFluteDepth: 0.6, bbFlatCount: "1", bbFlatDepth: 1.5, bbKnurlCount: 40, bbKnurlDepth: 0.25, bbOdMode: "constant", bbStepD1: 10, bbStepL1: 8, bbStepD2: 8,
  bbTaperD0: 10, bbTaperD1: 8, bbChMode: "off", bbChSize: 0.6, bbInterior: "standoff", bbBorePreset: "custom", bbClear: 0.35, bbBoreCustom: 2.75, bbThrough: true, bbBlindDepth: 10,
  bbBoreShape: "round", bbBoreFlat: 0.5, bbCbMode: "off", bbCbDia: 6, bbCbDepth: 2, bbCbShape: "round", bbBoreChMode: "off", bbBoreChSize: 0.4, bbEngage: 8, bbGutter: 3
};
