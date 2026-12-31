/* ============================================================================
   src/bumper/bumper-body.js — v0.5.1: the full-width bumper body on the measured mounts (Bumper_Body_Styles_Spec.md).
   Pure; runs in the BumperApp scope after bumper-core.js and before bumper-styles.js (which spreads BF_DEFAULTS into
   BS_DEFAULTS and calls bfBuild for bsStyle "body"). The helpers it uses from bumper-styles.js (soupOf, poseOf, csgK, shK,
   circ, BS_MARGIN) are only called at build time, after every file has loaded.

   Frame: the Bumper tab's assembly frame. X forward (B1 at 0), Y across (the plates' inside faces at ±L/2), Z up.

   The mounts never change. The bumper is:
     the BODY      one closed shell swept across the truck, station by station (no booleans unless a guard cuts sockets);
                   a straight centre (|y| ≤ Wc/2) and two end caps that wrap back (sweep), lift at the bottom (kick),
                   step down at the top (drop, "lower wings"), and get shallower (tip depth)
     the BOSSES    two boxes between the plates, round the anchor holes, with the M3 self-tapping bores, made flush with
                   the body's top (printed upside down) or bottom (printed right way up)
     SHACKLE TABS  (optional) two plates through the face, a hole for a scale shackle: the recovery points
     the GUARD     (optional, its own part) planar tube frames that print flat and plug into sockets in the body's top,
                   each leg held by an M2 / M3 cross screw from the front, or glued (the socket has a glue gap and inset)
   Height: bfTop moves the whole body; bfStretch scales its profile's heights (face, chamfers, lift, drop) about bfAnchor.
   Every key defaults off (bsStyle "bars"), so a bumper saved before v0.5.1 builds byte-identically and keeps its tag.
   ========================================================================== */
const BF_DEFAULTS = {
  bfW: 200, bfWc: 104, bfTop: 22, bfH: 28, bfStretch: 100, bfAnchor: "top",
  bfD: 22, bfX: 15, bfCtX: 4, bfCtZ: 4, bfCbX: 8, bfCbZ: 8,
  bfSweep: 20, bfKick: 6, bfKickFrom: 0, bfKickMode: "auto", bfTipD: 0.8, bfDrop: 0, bfBoss: 10, bfPose: "auto",
  bfBossSolid: false, // v0.8.2: one solid mount block from plate to plate (the gap between the two bosses filled), bores through it
  bfGapOn: false, bfGapW: 3, bfGapZ: "", bfGapBridge: 6, // v0.5.4: the body-panel gap (Bumper_Gap_Hook_Bores_Width_Spec.md §2); bfGapZ "" = Auto
  bfDStretch: 100, // v0.5.5 (Bumper_RailFixing_StraightWings_Plate_Spec.md §5): scales the depth and the chamfers' back sizes; the back face stays put
  // v0.5.5 (spec §4): the license-plate recess in the centre's front face. "" = the generator's value / Auto
  bfPlateOn: false, bfPlateScale: "10", bfPlateW: 30, bfPlateH: 15, bfPlateR: "", bfPlateT: 1.2, bfPlateDepth: "", bfPlateFit: 0.2,
  bfPlatePos: "centre", bfPlateY: 0, bfPlateZ: "", bfPlateHoles: "none",
  bkOn: false, bkS: 0, bkP: 6, bkT: 3, bkHole: 3.2, bkH: 0,
  bgKind: "none", bgOD: 5, bgH: 30, bgSpan: 70, bgSpanTop: 74, bgInner: 60, bgMid: 0.5, bgSide1: 54, bgSide2: 88, bgSideH: 18,
  bgLean: 8, bgR: 6, bgPin: 10, bgFix: "m2",
  ...(typeof BW_DEFAULTS !== "undefined" ? BW_DEFAULTS : {}) // v0.67.0: the winch mount (bumper-winch.js)
};
const BF_KEYS = Object.keys(BF_DEFAULTS);
const BF_DEG = Math.PI / 180;
const BF_WALL = 1.0;     // printed wall the sockets keep from the body's faces
const BF_GAP = 0.15;     // socket clearance round a guard pin (the glue gap)
const BF_INSET = 0.6;    // the glue inset: a 45° countersink this deep at each socket's mouth
const BF_FIX = { // cross screws for the guard legs (self-tapping)
  m2: { name: "M2", clr: 2.4, pilot: 1.7, head: 3.8, stock: [4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 25] },
  m3: { name: "M3", clr: 3.4, pilot: 2.75, head: 5.5, stock: M3_LEN }
};
const BF_GUARD_LETTER = { hoop: "h", prerunner: "p", bull: "b", ranch: "r", corners: "c" };
const BF_GUARD_LABEL = { hoop: "Hoop", prerunner: "Prerunner frame", bull: "Bull bar + light loops", ranch: "Grille guard", corners: "Corner tubes" };

/* the quick-build styles (generic names; numbers from the investigation, spec §5) */
const BF_STYLES = {
  stubby:     { label: "Stubby (124)", set: { bfW: 124, bfWc: 92, bfH: 26, bfTop: 21, bfD: 20, bfSweep: 40, bfKick: 5, bfCtX: 3, bfCtZ: 3, bfCbX: 6, bfCbZ: 6, bfTipD: 0.75, bkOn: true } },
  plate:      { label: "Full-width plate", set: { bfWc: 108, bfSweep: 22, bkOn: true } },
  mid:        { label: "Mid-width plate (160)", set: { bfW: 160, bfWc: 96, bfSweep: 28, bkOn: true } },
  frame:      { label: "Frame-width (104)", set: { bfW: 104, bfWc: 94, bfH: 22, bfTop: 21.5, bfD: 14, bfSweep: 20, bfKick: 4 } },
  stepped:    { label: "Stepped-wing plate", set: { bfWc: 112, bfSweep: 18, bfDrop: 6, bfCbX: 7, bfCbZ: 7, bkOn: true } },
  baja:       { label: "High-clearance (baja)", set: { bfWc: 96, bfH: 30, bfTop: 23, bfSweep: 18, bfKick: 17, bfKickFrom: 0.1, bfCbX: 10, bfCbZ: 7, bfTipD: 0.7, bkOn: true,
                bgKind: "hoop", bgOD: 4.8, bgH: 20, bgSpan: 64, bgLean: 8, bgR: 6 } },
  prerunner:  { label: "Prerunner", set: { bfH: 24, bfTop: 21, bfD: 20, bfKick: 9, bfCtX: 3, bfCtZ: 3, bfCbZ: 6, bkOn: true,
                bgKind: "prerunner", bgOD: 5, bgH: 34, bgSpan: 96, bgSpanTop: 74, bgLean: 15, bgR: 7 } },
  expedition: { label: "Expedition bull bar", set: { bfWc: 112, bfH: 30, bfTop: 23, bfD: 24, bfSweep: 14, bfKick: 5, bfCtX: 5, bfCtZ: 5, bkOn: true,
                bgKind: "bull", bgOD: 5, bgH: 34, bgSpan: 62, bgSide1: 54, bgSide2: 88, bgSideH: 18, bgLean: 6, bgR: 6, bgPin: 12 } },
  ranch:      { label: "Grille guard (ranch)", set: { bfWc: 120, bfSweep: 10, bfKick: 3, bfCtX: 3, bfCtZ: 3, bfCbX: 6, bfCbZ: 6, bkOn: true,
                bgKind: "ranch", bgOD: 4.5, bgH: 48, bgSpan: 150, bgInner: 60, bgMid: 0.5, bgLean: 4, bgR: 5 } },
  lowguard:   { label: "Low two-rail guard", set: { bfWc: 120, bfSweep: 10, bfKick: 3, bfCtX: 3, bfCtZ: 3, bfCbX: 6, bfCbZ: 6,
                bgKind: "ranch", bgOD: 6, bgH: 24, bgSpan: 150, bgInner: 60, bgMid: 0.5, bgLean: 4, bgR: 5 } },
  lowered:    { label: "Lowered plate", set: { bfWc: 108, bfH: 26, bfTop: 2, bfSweep: 18, bfKick: 8, bfCbX: 6, bfCbZ: 6, bkOn: true } }
};

/* ---------- the effective body (stretch applied) and its print pose ---------- */
function bfSpec(P) {
  const s = Math.max(0.2, (+P.bfStretch || 100) / 100), H0 = Math.max(2, +P.bfH || 0), H = H0 * s, top0 = +P.bfTop || 0;
  const zt = P.bfAnchor === "bottom" ? top0 - H0 + H : P.bfAnchor === "centre" ? top0 - H0 / 2 + H / 2 : top0;
  const W = Math.max(10, +P.bfW || 0), Wc = Math.max(1, Math.min(W, +P.bfWc || 0));
  const ds = Math.max(0.2, (+P.bfDStretch || 100) / 100); // v0.5.5: the depth stretch (1 at 100 %, so every older body is unchanged)
  return { s, ds, H0, H, zt, zb: zt - H, W, Wc, D0: Math.max(2, +P.bfD || 0), D: Math.max(2, +P.bfD || 0) * ds, xb: +P.bfX, ctx: Math.max(0, +P.bfCtX || 0) * ds, ctz: Math.max(0, +P.bfCtZ || 0) * s,
    cbx: Math.max(0, +P.bfCbX || 0) * ds, cbz: Math.max(0, +P.bfCbZ || 0) * s, sweep: Math.max(-10, Math.min(60, +P.bfSweep || 0)), kick: Math.max(0, +P.bfKick || 0) * s,
    kickFrom: Math.max(0, Math.min(1, +P.bfKickFrom || 0)), tipD: Math.max(0.2, Math.min(1, +P.bfTipD || 1)), drop: Math.max(0, +P.bfDrop || 0) * s, kickMode: "smooth" };
}
// v0.6.0: the rear's step top (bumper-rear.js); the front's spec is returned unchanged
function bfSpecEnd(P) { const B = bfSpec(P); return typeof brSpec === "function" ? brSpec(P, B) : B; }
// which face goes on the bed. Bosses cover the anchors ± BS_MARGIN and run to the body's top and bottom, so they are flush
// with the top when the upper anchor + margin ≤ the top, and with the bottom when the lower anchor − margin ≥ the bottom.
function bfPose(P, B, A) {
  const m = BS_MARGIN, z0 = Math.min(A.lo.y - m, B.zb), z1 = Math.max(A.hi.y + m, B.zt);
  const topOK = z1 <= B.zt + 1e-9, botOK = z0 >= B.zb - 1e-9;
  let pose, why;
  if (P.bfPose === "top" || P.bfPose === "bottom") { pose = P.bfPose; why = "as set"; }
  else if (botOK && typeof brPreferBottom === "function" && brPreferBottom(P)) { pose = "bottom"; why = "the step, its texture and the pipe face up this way"; } // v0.6.0 (rear)
  else if (botOK && typeof bwOn === "function" && bwOn(P)) { pose = "bottom"; why = "the winch mount's floor goes on the bed"; } // v0.67.0
  else if (topOK && !(B.drop > 0 && botOK)) { pose = "top"; why = "the bosses are flush with the top"; }
  else if (botOK) { pose = "bottom"; why = B.drop > 0 && topOK ? "the lower wings print without supports this way up" : "the bosses are flush with the bottom"; }
  else if (z1 - B.zt <= B.zb - z0) { pose = "top"; why = "supports"; } else { pose = "bottom"; why = "supports"; }
  return { pose, why, z0, z1, topOK, botOK, flush: pose === "top" ? topOK : botOK };
}
// the effective spec in its pose: the wing lift's shape, and the bed-side chamfer kept at 45° or steeper
function bfResolve(P, B, pose) {
  const R = Object.assign({}, B, { keep45: pose }), notes = [];
  // v0.5.5 (Bumper_RailFixing_StraightWings_Plate_Spec.md §3): Auto is a straight ramp upside down, a 45° bevel right way up. Straight and
  // bevel keep every line straight: the chamfers keep one size end to end (sized once, with the same caps, for the tip: the smallest
  // section) and the caps have stations only at their knees, so every face is flat. Smooth is v0.5.4's lift, byte for byte.
  R.kickMode = ["bevel", "smooth", "straight"].includes(P.bfKickMode) ? P.bfKickMode : pose === "bottom" ? "bevel" : "straight";
  if (R.kickMode !== "smooth") { const hMin = Math.max(0.5, R.H - R.kick - R.drop), Dmin = R.D * R.tipD;
    R.fixedCh = { ctz: Math.min(R.ctz, hMin * 0.35), cbz: Math.min(R.cbz, hMin * 0.45), ctx: Math.min(R.ctx, Dmin * 0.4), cbx: Math.min(R.cbx, Dmin * 0.45) }; R.straight = true; }
  if (pose === "top" && R.ctx > R.ctz + 1e-9) { notes.push(`The top chamfer is kept at 45° (${fT(R.ctz)} back, was ${fT(R.ctx)}) so the top prints flat on the bed without supports.`); R.ctx = R.ctz; }
  if (pose === "bottom" && R.cbx > R.cbz + 1e-9) { notes.push(`The approach chamfer is kept at 45° (${fT(R.cbz)} back, was ${fT(R.cbx)}) so it prints without supports this way up.`); R.cbx = R.cbz; }
  return { B: R, notes };
}

/* ---------- the section and the body ---------- */
// the section at station y: 6 points (x, z), counter-clockwise seen from +Y, and its edges
function bfSection(B, y) {
  const a = Math.abs(y), cap = (B.W - B.Wc) / 2, d = Math.max(0, a - B.Wc / 2), u = cap > 1e-9 ? Math.min(1, d / cap) : 0;
  const shift = -Math.tan(B.sweep * BF_DEG) * d;
  let kick;
  if (B.kickMode === "bevel") kick = Math.max(0, a - (B.W / 2 - B.kick)); // 45°: rises as fast as it goes out
  else if (B.kickMode === "straight") { const k = B.kickFrom >= 1 ? 0 : Math.max(0, (u - B.kickFrom) / (1 - B.kickFrom)); kick = B.kick * k; } // v0.5.5: a linear ramp
  else { const k = B.kickFrom >= 1 ? 0 : Math.max(0, (u - B.kickFrom) / (1 - B.kickFrom)); kick = B.kick * k * k * (3 - 2 * k); } // smoothstep rise
  const zt = B.zt - Math.min(B.drop, d), zb0 = B.zt - B.H + kick, zb = Math.min(zb0, zt - 0.5), D = B.D * (1 - (1 - B.tipD) * u);
  const xb = B.xb + shift, xf = xb + D, h = zt - zb;
  let ctz = Math.min(B.ctz, h * 0.35), cbz = Math.min(B.cbz, h * 0.45);
  let ctx = Math.min(B.ctx, D * 0.4), cbx = Math.min(B.cbx, D * 0.45);
  if (B.fixedCh) ({ ctz, cbz, ctx, cbx } = B.fixedCh); // v0.5.5: straight lines: one chamfer size end to end
  if (B.keep45 === "top") ctx = Math.min(ctx, ctz); else if (B.keep45 === "bottom") cbx = Math.min(cbx, cbz); // the bed-side chamfer stays at 45° or steeper after the caps too
  return { pts: [[xb, zb], [xf - cbx, zb], [xf, zb + cbz], [xf, zt - ctz], [xf - ctx, zt], [xb, zt]], xb, xf, zt, zb, D, ctx, ctz, cbx, cbz, h, u, d };
}
function bfFrontX(S, z) { // the front of a section at height z
  if (z > S.zt - S.ctz) return S.ctz > 1e-9 ? S.xf - S.ctx * (z - (S.zt - S.ctz)) / S.ctz : S.xf - S.ctx;
  if (z < S.zb + S.cbz) return S.cbz > 1e-9 ? S.xf - S.cbx * ((S.zb + S.cbz) - z) / S.cbz : S.xf - S.cbx;
  return S.xf;
}
function bfInside(B, p) { const S = bfSection(B, p[1]); if (Math.abs(p[1]) > B.W / 2 || p[2] > S.zt || p[2] < S.zb || p[0] < S.xb) return false; return p[0] <= bfFrontX(S, p[2]); }
// how far a ray from p along dir (a unit vector) stays inside the body: 0.5 mm steps, then bisection to 0.01
function bfExit(B, p, dir, max) {
  let t = 0; while (t < (max || 60) && bfInside(B, bfVec(p, dir, t + 0.5))) t += 0.5;
  let lo = t, hi = t + 0.5; while (hi - lo > 0.01) { const m = (lo + hi) / 2; if (bfInside(B, bfVec(p, dir, m))) lo = m; else hi = m; }
  return lo;
}
function bfStations(B) {
  const cap = (B.W - B.Wc) / 2, n = B.straight ? 1 : 16, ys = [B.Wc / 2]; // v0.5.5: straight lines need stations only at the knees
  for (let i = 1; i <= n; i++) ys.push(B.Wc / 2 + cap * i / n);
  if (B.kickMode === "bevel" && B.kick > 0 && B.kick < cap) ys.push(B.W / 2 - B.kick);
  if (B.drop > 0 && B.drop < cap) ys.push(B.Wc / 2 + B.drop);
  if (B.kickMode !== "bevel" && B.kickFrom > 0 && B.kickFrom < 1) ys.push(B.Wc / 2 + cap * B.kickFrom);
  const all = ys.concat(ys.map(y => -y)).sort((p, q) => p - q);
  for (let i = all.length - 1; i > 0; i--) if (all[i] - all[i - 1] < 1e-6) all.splice(i, 1);
  return all;
}
// the body's triangles (as [x,y,z] triples): quads between stations, flat ends — one closed shell by construction
function bfBodyTris(B) {
  const secs = bfStations(B).map(y => bfSection(B, y).pts.map(([x, z]) => [x, y, z])), tri = [];
  const T = (a, b, c) => tri.push([a, b, c]);
  for (let i = 0; i + 1 < secs.length; i++) { const A = secs[i], C = secs[i + 1];
    for (let j = 0; j < 6; j++) { const j1 = (j + 1) % 6; T(A[j], C[j], C[j1]); T(A[j], C[j1], A[j1]); } }
  const e0 = secs[0], e1 = secs[secs.length - 1];
  for (let j = 1; j < 5; j++) { T(e0[0], e0[j], e0[j + 1]); T(e1[0], e1[j + 1], e1[j]); }
  let v = 0; tri.forEach(([a, b, c]) => { v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; });
  return v < 0 ? tri.map(([a, b, c]) => [a, c, b]) : tri;
}
function bfTrisPos(tri) { const o = new Float32Array(tri.length * 9); tri.forEach((t, i) => { for (let k = 0; k < 3; k++) { o[9 * i + 3 * k] = t[k][0]; o[9 * i + 3 * k + 1] = t[k][1]; o[9 * i + 3 * k + 2] = t[k][2]; } }); return o; }
// a triangle soup's open edges (each edge must be used once in each direction) and signed volume
function bfSoupStats(p) {
  const E = new Map(), v = i => `${p[i].toFixed(4)},${p[i + 1].toFixed(4)},${p[i + 2].toFixed(4)}`; let vol = 0;
  for (let i = 0; i < p.length; i += 9) { const a = v(i), b = v(i + 3), c = v(i + 6); [[a, b], [b, c], [c, a]].forEach(([s, t]) => { const k = s + "|" + t; E.set(k, (E.get(k) || 0) + 1); });
    vol += (p[i] * (p[i + 4] * p[i + 8] - p[i + 5] * p[i + 7]) - p[i + 1] * (p[i + 3] * p[i + 8] - p[i + 5] * p[i + 6]) + p[i + 2] * (p[i + 3] * p[i + 7] - p[i + 4] * p[i + 6])) / 6; }
  let open = 0; E.forEach((n, k) => { const [s, t] = k.split("|"); if (n !== 1 || E.get(t + "|" + s) !== 1) open++; });
  return { openEdges: open, watertight: open === 0, vol };
}
// area facing down by more than 45° in a printed mesh (on the bed at z = 0), bed faces excluded
function bfOverhang(pos) {
  let a = 0;
  for (let i = 0; i < pos.length; i += 9) {
    const u = [pos[i + 3] - pos[i], pos[i + 4] - pos[i + 1], pos[i + 5] - pos[i + 2]], w = [pos[i + 6] - pos[i], pos[i + 7] - pos[i + 1], pos[i + 8] - pos[i + 2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(n[0], n[1], n[2]); if (!l) continue;
    if (Math.max(pos[i + 2], pos[i + 5], pos[i + 8]) < 0.01) continue;
    if (n[2] / l < -Math.cos(45 * BF_DEG) - 1e-3) a += l / 2;
  }
  return a;
}

/* ---------- the guard: planar tube frames ---------- */
// pieces in the body's top plane: legs (world y) and tube paths [[y, v], ...] (v: height above the top, feet at 0)
function bfGuardPieces(P) {
  const k = P.bgKind, h = Math.max(4, +P.bgH), S = Math.max(4, +P.bgSpan), out = [];
  if (k === "hoop") out.push({ id: "c", side: 0, legs: [-S / 2, S / 2], paths: [[[-S / 2, 0], [-S / 2, h], [S / 2, h], [S / 2, 0]]] });
  if (k === "prerunner") { const St = Math.max(4, +P.bgSpanTop), st = Math.min(3, h / 4);
    out.push({ id: "c", side: 0, legs: [-S / 2, S / 2], paths: [[[-S / 2, 0], [-S / 2, st], [-St / 2, h], [St / 2, h], [S / 2, st], [S / 2, 0]]] }); }
  if (k === "bull") {
    out.push({ id: "c", side: 0, legs: [-S / 2, S / 2], paths: [[[-S / 2, 0], [-S / 2, h], [S / 2, h], [S / 2, 0]]] });
    const a = Math.min(+P.bgSide1, +P.bgSide2), b = Math.max(+P.bgSide1, +P.bgSide2), sh = Math.max(4, +P.bgSideH);
    [1, -1].forEach(sg => out.push({ id: sg > 0 ? "r" : "l", side: sg, legs: [sg * a, sg * b], paths: [[[sg * a, 0], [sg * a, sh], [sg * b, sh * 0.6], [sg * b, 0]]] }));
  }
  if (k === "ranch") { const I = Math.max(4, +P.bgInner), mid = Math.max(0, Math.min(0.9, +P.bgMid || 0)), paths = [[[-S / 2, 0], [-S / 2, h], [S / 2, h], [S / 2, 0]]];
    [-1, 1].forEach(sg => paths.push([[sg * I / 2, 0], [sg * I / 2, h]]));
    if (mid > 0) paths.push([[-S / 2, h * mid], [S / 2, h * mid]]);
    out.push({ id: "c", side: 0, legs: [-S / 2, -I / 2, I / 2, S / 2], paths }); }
  if (k === "corners") { // v0.6.0 (rear): one flat tube frame per wing, turned to follow the wrap (the bull bar's light-loop machinery)
    const a = Math.min(+P.bgSide1, +P.bgSide2), b = Math.max(+P.bgSide1, +P.bgSide2);
    [1, -1].forEach(sg => out.push({ id: sg > 0 ? "r" : "l", side: sg, legs: [sg * a, sg * b], paths: [[[sg * a, 0], [sg * a, h], [sg * b, h * 0.7], [sg * b, 0]]] })); }
  return out;
}
// where a leg's foot may sit (x) at world y: the socket keeps BF_WALL from the front (chamfer included) and the back
function bfFootLimits(B, y, r, pin, lean) {
  const S = bfSection(B, y), rs = r + BF_GAP, sl = Math.sin(lean), cl = Math.cos(lean); let front = Infinity;
  for (let k = 0; k <= 4; k++) { const d = pin * k / 4, z = S.zt - d * cl, rr = k === 0 ? rs + BF_INSET : rs;
    front = Math.min(front, bfFrontX(S, Math.max(S.zb, z)) - rr - BF_WALL - d * sl); }
  return { front, back: S.xb + rs + BF_WALL, S };
}
function bfVec(a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; }
// build the guard: pieces (world + flat print meshes), sockets and cross-screw cutters for the body, checks
function bfGuard(P, B, chk) {
  const kind = P.bgKind; if (!BF_GUARD_LETTER[kind]) return null;
  const { Solid } = csgK(), SH = shK(), r = Math.max(1, +P.bgOD / 2), R = Math.max(0, +P.bgR), lean = Math.max(-10, Math.min(40, +P.bgLean || 0)) * BF_DEG;
  const pin0 = Math.max(4, +P.bgPin || 10), rs = r + BF_GAP, fix = BF_FIX[P.bgFix] || null, flat = -r + 0.4;
  if (2 * r < 4) chk("warn", `Guard tube Ø${fT(2 * r)} is thin; 4 mm or more is stiffer.`, "bgOD");
  if (R > 0 && R < r + 1) chk("bad", `Guard bend radius ${fT(R)} is under the tube's radius + 1 (${fT(r + 1)}): the inside of the bend folds.`, "bgR");
  if (+P.bgH > +P.bgSpan) chk("info", `The guard is taller (${fT(P.bgH)}) than its legs are apart (${fT(P.bgSpan)}): it will be springy. A middle bar or a wider stance stiffens it.`, "bgH");
  if (Math.abs(+P.bgLean) > 20) chk("info", `The guard leans ${fT(P.bgLean)}°: check it clears the body and the hood.`, "bgLean");
  const pieces = bfGuardPieces(P), cutters = [], built = [], legsAll = [];
  // a piece's frame for pin depth p: square across for a centre piece; through its outermost legs' best positions for a side piece
  const frameOf = (pc, p) => {
    const lim = pc.legs.map(y => Object.assign({ y }, bfFootLimits(B, y, r, p, lean)));
    let c, e;
    if (pc.side === 0) { c = [Math.min(...lim.map(l => l.front)), 0, B.zt]; e = [0, 1, 0]; }
    else { const s = lim.slice().sort((p, q) => p.y - q.y), a = s[0], b = s[s.length - 1], len = Math.hypot(b.front - a.front, b.y - a.y);
      e = [(b.front - a.front) / len, (b.y - a.y) / len, 0]; c = [(a.front + b.front) / 2, (a.y + b.y) / 2, B.zt]; }
    const n = [e[1], -e[0], 0], up = [-Math.sin(lean) * n[0], -Math.sin(lean) * n[1], Math.cos(lean)], wd = [Math.cos(lean) * n[0], Math.cos(lean) * n[1], Math.sin(lean)];
    const uOf = y => (y - c[1]) / e[1], W = q => bfVec(bfVec(bfVec(c, e, q[0]), up, q[1]), wd, q[2]);
    return { lim, c, e, n, up, wd, uOf, W };
  };
  // the cross screw's depth down a pin p deep: as high as it can go with the head on the flat face (not a chamfer), 2+ mm of pin under it
  const dhOf = (foot, up, wd, p) => {
    const cbR = fix.head / 2 + 0.3, dn = [-up[0], -up[1], -up[2]];
    for (let d = Math.min(3, p - 2); d <= p - 2 + 1e-9; d += 0.25) { const Q = bfVec(foot, dn, d), e = bfVec(Q, wd, bfExit(B, Q, wd)), Sx = bfSection(B, e[1]); if (e[2] <= Sx.zt - Sx.ctz - cbR && e[2] >= Sx.zb + Sx.cbz + cbR) return d; }
    return null;
  };
  // v0.5.1: a stretched profile deepens the top chamfer; when a cross screw would come out on it, deepen the pins (0.5 steps, keeping 2 mm under every socket)
  let pin = pin0;
  if (fix) {
    const fits = p => pieces.every(pc => { const F = frameOf(pc, p); return F.lim.every(l => l.S.h - p >= 2 && dhOf(F.W([F.uOf(l.y), 0, 0]), F.up, F.wd, p) != null); });
    if (!fits(pin0)) for (let p = pin0 + 0.5; p <= 24 + 1e-9; p += 0.5) if (fits(p)) { pin = p; chk("info", `The guard's pins are ${fT(pin)} deep (set ${fT(pin0)}) so the cross screws land on the flat face.`, "bgPin"); break; }
  }
  let ok = true;
  pieces.forEach(pc => {
    const { lim, n, up, wd, uOf, W } = frameOf(pc, pin);
    // the legs: on the body's top, inside its depth, deep enough
    lim.forEach(l => {
      const foot = W([uOf(l.y), 0, 0]), S = l.S;
      if (Math.abs(l.y) + r > B.W / 2 - 1) { ok = false; chk("bad", `Guard leg at ${fT(l.y)} is off the body's end (the body is ${fT(B.W)} wide).`, "bgSpan"); }
      else if (B.drop > 0 && Math.abs(l.y) + rs + BF_INSET > B.Wc / 2) { ok = false; chk("bad", `Guard leg at ${fT(l.y)} lands on a lower wing: keep the legs within the centre (±${fT(B.Wc / 2)}).`, "bgSpan"); }
      else if (foot[0] < l.back - 1e-6 || foot[0] > l.front + 1e-6) { ok = false; chk("bad", `Guard leg at ${fT(l.y)} doesn't fit on the body's top there (${fT(S.xf - S.ctx - S.xb)} deep): bring it in, or use a deeper body or less wrap.`, "bgSpan"); }
      if (S.h - pin < 2) { ok = false; chk("bad", `The guard socket at ${fT(l.y)} (${fT(pin)} deep) leaves ${fT(Math.max(0, S.h - pin))} mm under it: use shorter pins or a taller body.`, "bgPin"); }
      // the cross screw's depth down the pin: as high as it can go with the head on the flat face (not a chamfer), 2+ mm of pin under it
      let dh = pin - 2;
      if (fix) { const d = dhOf(foot, up, wd, pin); if (d != null) dh = d; }
      legsAll.push({ y: l.y, foot, up, wd, n, S, pc: pc.id, dh, u: uOf(l.y) });
    });
    // tubes (in the piece's own plane, flat side down) and pins (with the cross-screw hole)
    const shells = [];
    pc.paths.forEach(p => { const loc = p.map(([y, v]) => [uOf(y), v, 0]), path = loc.length > 2 && R > 0 ? SH.filletPath(loc, R, 6) : loc;
      shells.push(SH.sweepOval(path, () => r, () => r, 16, flat)); });
    legsAll.filter(L => L.pc === pc.id).forEach(L => { const u = L.u, sec = circ(0, u, r, 20).map(([w, uu]) => [Math.max(w, flat), uu]);
      let s = Solid.prism(sec, [], -pin, 1, "y");
      if (fix) s = s.subtract(Solid.cylinder("z", [u, -L.dh, 0], fix.pilot / 2, 2 * r + 2, 16));
      shells.push(s); });
    const m = soupOf(shells), world = new Float32Array(m.pos.length), print = new Float32Array(m.pos.length);
    for (let i = 0; i < m.pos.length; i += 3) { const q = W([m.pos[i], m.pos[i + 1], m.pos[i + 2]]); world[i] = q[0]; world[i + 1] = q[1]; world[i + 2] = q[2];
      print[i] = m.pos[i]; print[i + 1] = m.pos[i + 1]; print[i + 2] = m.pos[i + 2] - flat; }
    built.push({ id: pc.id, world, print, watertight: m.watertight, openEdges: m.openEdges, vol: m.vol, shells: m.shells });
  });
  // sockets (with the glue inset) and the cross screws, cut into the body
  const place = SH.place, screws = [];
  legsAll.forEach(L => {
    const dn = [-L.up[0], -L.up[1], -L.up[2]];
    cutters.push(place(Solid.cylinder("z", [0, 0, (pin + 1.5) / 2], rs, pin + 1.5, 24), dn, bfVec(L.foot, L.up, 1)));
    cutters.push(place(Solid.cylinder("z", [0, 0, 0.8], rs + 1.6, 1.6, 24, rs), dn, bfVec(L.foot, L.up, 1)));
    if (!fix) return;
    const Q = bfVec(L.foot, dn, L.dh), at = t => bfVec(Q, L.wd, t);
    const tf = bfExit(B, Q, L.wd), tb = -bfExit(B, Q, [-L.wd[0], -L.wd[1], -L.wd[2]]); // the front face, and the body behind the pin, along the screw
    const cbR = fix.head / 2 + 0.3, cbD = Math.min(0.4 + cbR * Math.tan(Math.abs(lean)), Math.max(0, tf - rs - BF_WALL - 0.4));
    const eng = Math.min(6, -tb - rs - BF_WALL), entry = at(tf);
    const Sx = bfSection(B, entry[1]), onFace = entry[2] <= Sx.zt - Sx.ctz - cbR + 1e-6 && entry[2] >= Sx.zb + Sx.cbz + cbR - 1e-6;
    if (!onFace) chk("warn", `The cross screw for the guard leg at ${fT(L.y)} comes out on a chamfer, not the flat face: use longer pins, a taller face or a smaller top chamfer, or glue that leg.`, "bgFix");
    if (eng < 3) chk("warn", `The cross screw for the guard leg at ${fT(L.y)} has ${fT(Math.max(0, eng))} mm to bite into behind the pin (want 3+).`, "bgFix");
    if (2 * r - fix.pilot < 2.4) chk("warn", `An ${fix.name} pilot (Ø${fT(fix.pilot)}) leaves ${fT((2 * r - fix.pilot) / 2)} mm each side in a Ø${fT(2 * r)} pin: use M2 or a thicker tube.`, "bgFix");
    cutters.push(place(Solid.cylinder("z", [0, 0, (cbD + 3) / 2], cbR, cbD + 3, 20), [-L.wd[0], -L.wd[1], -L.wd[2]], at(tf + 3)));
    cutters.push(place(Solid.cylinder("z", [0, 0, (tf + 3) / 2], fix.clr / 2, tf + 3, 16), L.wd, at(0)));
    if (eng > 0) cutters.push(place(Solid.cylinder("z", [0, 0, (rs + eng) / 2], fix.pilot / 2, rs + eng, 16), [-L.wd[0], -L.wd[1], -L.wd[2]], at(0)));
    const len = tf - cbD + rs + Math.max(0, eng), stock = fix.stock.filter(v => v <= len - 0.3).pop() || fix.stock[0];
    screws.push({ y: L.y, len, stock, txt: `${fix.name}×${stock}`, entry, cbR });
  });
  return { pieces: built, cutters, screws, legs: legsAll, ok, r, pin, fix, span: +P.bgSpan };
}

/* ---------- shackle tabs ---------- */
function bfShackles(P, B, L, T, pose, chk) {
  if (!P.bkOn) return [];
  const { Solid } = csgK(), S = bfSection(B, 0), t = Math.max(1, +P.bkT), hr = Math.max(0.5, +P.bkHole / 2), p = Math.max(1, +P.bkP);
  const sp = +P.bkS > 0 ? +P.bkS : L + T, hh = +P.bkH > 0 ? Math.min(+P.bkH, S.h) : S.h;
  const zlo = pose === "bottom" ? S.zb : S.zt - hh, zhi = pose === "bottom" ? S.zb + hh : S.zt, zh = (zlo + zhi) / 2;
  const xin = S.xf - Math.max(S.ctx, S.cbx) - 1, xh = S.xf + p - hr - 1.8, c = Math.max(0, Math.min(p - 1, (hh - 2 * hr - 2) / 2, hh / 3));
  if (sp / 2 + t / 2 > B.Wc / 2 - 0.5) chk("bad", `The shackle tabs (${fT(sp)} apart) reach the swept ends: keep them within the centre (${fT(B.Wc - 1 - t)} apart at most).`, "bkS");
  if (xh - hr < S.xf + 0.5) chk("warn", `The shackle hole is buried in the face: stick the tabs out further (${fT(2 * hr + 2.3)} or more).`, "bkP");
  if ((hh - 2 * hr) / 2 < 1.6) chk("warn", `The shackle tabs are ${fT(hh)} tall: under 1.6 mm round the hole.`, "bkH");
  const sec = [[zlo, xin], [zlo, S.xf + p - c], [zlo + c, S.xf + p], [zhi - c, S.xf + p], [zhi, S.xf + p - c], [zhi, xin]];
  return [-1, 1].map(sg => Solid.prism(sec, [circ(zh, xh, hr, 20)], sg * sp / 2 - t / 2, sg * sp / 2 + t / 2, "y"));
}

/* ---------- v0.5.4: the body-panel gap (Bumper_Gap_Hook_Bores_Width_Spec.md §2) ----------
   A slot across the truck through both mount bosses, right behind the body's back face (x = back − W … back), from the top
   down to a floor; under the floor the boss stays joined to the body (the bridge). The body itself is never cut.
   Auto floor = the highest of: the boss/body overlap's bottom + the bridge; every kept bore in the gap's x range + its wall;
   the hook ear's top + 0.5 when the ear reaches into the gap (the panel passes beside the boss, past the plate). A typed floor
   can only be higher. Returns { W, x0, x1, floor, top, depth, bridge, auto, heldBy, closeY, roomX, cut } or null. */
function bfPlateMaxX(pts, z0, z1) { // the plate outline's furthest-forward x over heights z0…z1 (-Infinity if none)
  let m = -Infinity; const n = pts.length;
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n];
    [a, b].forEach(p => { if (p[1] >= z0 - 1e-9 && p[1] <= z1 + 1e-9) m = Math.max(m, p[0]); });
    [z0, z1].forEach(z => { if ((a[1] - z) * (b[1] - z) < 0) m = Math.max(m, a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1])); }); }
  return m;
}
function bfGap(P, B, BM, PO, A, COV, boreR, chk) {
  const W = Math.max(0.5, +P.bfGapW || 3), x1 = B.xb, x0 = x1 - W, S0 = bfSection(B, 0), wall = BS_WALL;
  const lo = Math.max(S0.zb, PO.z0), hiOv = Math.min(S0.zt, PO.z1), top = PO.z1, bridgeSet = Math.max(0, +P.bfGapBridge || 0);
  const rules = [{ z: lo + bridgeSet, why: `a ${fT(bridgeSet)} mm bridge` }];
  COV.full.forEach(c => { if (c.h.x + boreR + wall > x0 && c.h.x - boreR - wall < x1) rules.push({ z: c.h.y + boreR + wall, why: `${c.id === "Hook" ? "the hook hole's" : c.id + "'s"} bore`, id: c.id }); });
  if (BM.ear && !BM.hookOff && BM.hook.x + BM.ear.r + 0.5 > x0) rules.push({ z: Math.max(BM.ear.ya, BM.ear.yb) + 0.5, why: "the hook ear", ear: true });
  const held = rules.reduce((a, r) => r.z > a.z + 1e-9 ? r : a), auto = held.z;
  const typed = P.bfGapZ !== "" && P.bfGapZ !== null && P.bfGapZ !== undefined && isFinite(+P.bfGapZ) ? +P.bfGapZ : null;
  if (typed !== null && typed < auto - 1e-9) chk("info", `The gap's floor can't go below ${fT(auto)} (${held.why}): it is at ${fT(auto)}.`, "bfGapZ");
  const floor = typed !== null ? Math.max(typed, auto) : auto, depth = top - floor, bridge = Math.min(floor, hiOv) - lo;
  const tanS = Math.tan(B.sweep * BF_DEG), closeY = tanS > 1e-9 ? Math.min(B.W / 2, B.Wc / 2 + W / tanS) : B.W / 2;
  const G = { W, x0, x1, floor, top, depth, bridge, auto, heldBy: held.why, heldByEar: !!held.ear, closeY, roomX: null, cut: depth > 0.05 };
  if (!G.cut) { chk("warn", `There is no room for the body-panel gap: its floor (${fT(floor)}) is at the top of the bosses (${fT(top)}).`, "bfGapZ"); return G; }
  if (bridge < 3 - 1e-9) chk("bad", `The gap leaves a ${f2(Math.max(0, bridge))} mm bridge between the boss and the body: raise the floor to ${fT(lo + 6)} or lower the top.`, "bfGapBridge");
  else if (bridge < 5 - 1e-9) chk("warn", `The gap leaves a ${f2(bridge)} mm bridge: it is the only join between the boss and the body.`, "bfGapBridge");
  // the gap's back edge must clear the anchor bores (with their wall) and the mount plate's front edge
  let need = -Infinity;
  [A.lo, A.hi].forEach(a => { const xa = a.x + boreR + wall; if (xa > x0 + 1e-9 && a.y + boreR + wall > floor) { need = Math.max(need, xa);
    chk("bad", `The gap cuts into B${a.i + 1}'s bore wall: make it ${fT(Math.max(0, Math.floor((x1 - xa) * 2) / 2))} wide or less, or move the body forward.`, "bfGapW"); } });
  const pm = BM.outline && BM.outline.pts ? bfPlateMaxX(BM.outline.pts, floor, top) : -Infinity;
  if (pm + 0.5 > x0 + 1e-9) { need = Math.max(need, pm + 0.5);
    chk("bad", `The gap runs into the mount plate (its front edge is at ${f2(pm)}): make it narrower, or move the body forward.`, "bfGapW"); }
  if (need > -Infinity) G.roomX = Math.ceil((+P.bfX + (need - x0)) * 2) / 2;
  if (depth < 10 - 1e-9) chk("info", `The gap is ${f2(depth)} deep (the panel may need 10–20)${G.heldByEar ? ": the hook ear holds the floor up. Remove the hook ear to go lower" : ": lower the bridge, or raise the top"}.`, G.heldByEar ? "hookMode" : "bfGapZ");
  if (W < 2.5 - 1e-9) chk("warn", `A ${fT(W)} mm gap leaves no clearance round a 2 mm panel.`, "bfGapW");
  return G;
}

/* ---------- v0.5.5: the license-plate recess (Bumper_RailFixing_StraightWings_Plate_Spec.md §4) ----------
   One rounded-rectangle pocket in the straight centre's front face, sized as the RC plate generator sizes its plates: a real
   12 × 6 in plate ÷ the scale, corner radius max(0.15, 9.5 ÷ scale), its optional holes Ø 5.5 ÷ scale, 9 ÷ scale from the top edge
   and 80 ÷ scale from the side edges. The pocket is the plate + the fit each side, as deep as the plate is thick (flush) or as
   typed, with a 0.2 mm 45° lead-in; the holes are blind (Ø + 0.1, 2 deep) for pins or tiny screws. The plate itself is glued in. */
const BF_PLATE_SCALES = [8, 10, 12, 16, 18, 24];
const bfBlank = v => v === "" || v === null || v === undefined || !isFinite(+v);
function bfRRect(w, h, r, cu, cv, n) { // a rounded rectangle, counter-clockwise, n segments a corner
  const o = [], a = w / 2 - r, b = h / 2 - r; n = n || 8;
  [[a, b, 0], [-a, b, 90], [-a, -b, 180], [a, -b, 270]].forEach(([x, y, a0]) => { for (let k = 0; k <= n; k++) { const t = (a0 + 90 * k / n) * BF_DEG; o.push([cu + x + r * Math.cos(t), cv + y + r * Math.sin(t)]); } });
  return o;
}
function bfPlate(P, B) {
  if (!P.bfPlateOn) return null;
  const S0 = bfSection(B, 0), sc = String(P.bfPlateScale), s = BF_PLATE_SCALES.includes(+sc) && sc !== "custom" ? +sc : null;
  const W = s ? 304.8 / s : Math.max(2, +P.bfPlateW || 30), H = s ? 152.4 / s : Math.max(2, +P.bfPlateH || 15), sEff = s || 304.8 / W;
  const R = Math.min(Math.min(W, H) / 2 - 0.01, bfBlank(P.bfPlateR) ? Math.max(0.15, 9.5 / sEff) : Math.max(0, +P.bfPlateR));
  const T = Math.max(0.2, +P.bfPlateT || 1.2), fit = Math.max(0, +P.bfPlateFit || 0), depth = bfBlank(P.bfPlateDepth) ? T : Math.max(0.1, +P.bfPlateDepth);
  const Wp = W + 2 * fit, Hp = H + 2 * fit, Rp = Math.max(0.05, Math.min(Math.min(Wp, Hp) / 2 - 0.01, R + fit));
  const lo = S0.zb + S0.cbz, hi = typeof brFaceHi === "function" ? brFaceHi(P, B, S0) : S0.zt - S0.ctz, y = P.bfPlatePos === "offset" ? +P.bfPlateY || 0 : 0;
  let zAuto = (lo + hi) / 2; if (typeof brPlateZ === "function") zAuto = brPlateZ(P, B, zAuto, { y, Wp, Hp }); // v0.6.0 (rear): over the receiver
  const z = bfBlank(P.bfPlateZ) ? zAuto : +P.bfPlateZ;
  const hd = Math.max(0.2, 5.5 / sEff), it = Math.max(0.4, 9 / sEff), is = Math.max(0.4, 80 / sEff), hx = W / 2 - is, hz = H / 2 - it;
  const holes = P.bfPlateHoles === "2" ? [[-hx, hz], [hx, hz]] : P.bfPlateHoles === "4" ? [[-hx, hz], [hx, hz], [-hx, -hz], [hx, -hz]] : [];
  return { s, W, H, R, T, fit, depth, typedDepth: !bfBlank(P.bfPlateDepth), Wp, Hp, Rp, y, z, zAuto, autoZ: bfBlank(P.bfPlateZ), lo, hi, xf: S0.xf, back: S0.D - depth,
    holeD: hd, holes: holes.map(([u, v]) => ({ y: y + u, z: z + v, d: hd + 0.1 })), label: s ? `1/${s} plate` : `${fT(W)} × ${fT(H)} plate` };
}
function bfPlateCutters(PL) {
  const { Solid } = csgK(), x0 = PL.xf - PL.depth, out = [Solid.prism(bfRRect(PL.Wp, PL.Hp, PL.Rp, PL.y, PL.z), [], x0, PL.xf + 1, "x")];
  // the 45° lead-in: a frustum from the pocket's outline 0.2 inside the face to 1.2 bigger 1 mm in front of it
  const lo = bfRRect(PL.Wp, PL.Hp, PL.Rp, PL.y, PL.z), hi = bfRRect(PL.Wp + 2.4, PL.Hp + 2.4, PL.Rp + 1.2, PL.y, PL.z), a0 = PL.xf - Math.min(0.2, PL.depth / 2), a1 = PL.xf + 1, f = [];
  f.push(hi.map(([u, v]) => [a1, u, v])); f.push(lo.slice().reverse().map(([u, v]) => [a0, u, v]));
  for (let i = 0; i < lo.length; i++) { const j = (i + 1) % lo.length; f.push([[a0, lo[i][0], lo[i][1]], [a0, lo[j][0], lo[j][1]], [a1, hi[j][0], hi[j][1]], [a1, hi[i][0], hi[i][1]]]); }
  out.push(Solid.fromFaces(f));
  PL.holes.forEach(h => out.push(Solid.cylinder("x", [x0 - 1 + 0.25, h.y, h.z], h.d / 2, 2.5, 16)));
  return out;
}
// the recess's checks (spec §4.3); G: the guard (sockets, cross screws), tabs: the shackle tabs' y ranges
function bfPlateChecks(PL, B, G, tabs, chk) {
  const flat = PL.hi - PL.lo, y0 = PL.y - PL.Wp / 2, y1 = PL.y + PL.Wp / 2, z0 = PL.z - PL.Hp / 2, z1 = PL.z + PL.Hp / 2, id = "bfPlateScale";
  if (PL.Hp > flat + 1e-9) chk("bad", `The ${PL.label} (${f2(PL.Hp)} with its fit) is taller than the flat face (${f2(flat)}): use ${PL.s && PL.s < 24 ? "1/" + BF_PLATE_SCALES[BF_PLATE_SCALES.indexOf(PL.s) + 1] + " or smaller" : "a smaller plate"}, or a taller face (Face height / Height stretch).`, id);
  else if (z1 > PL.hi + 1e-9 || z0 < PL.lo - 1e-9) chk("bad", `The plate recess runs onto the ${z1 > PL.hi + 1e-9 ? "top" : "approach"} chamfer: set its height between ${f2(PL.lo + PL.Hp / 2)} and ${f2(PL.hi - PL.Hp / 2)}, or Auto.`, "bfPlateZ");
  if (Math.max(Math.abs(y0), Math.abs(y1)) > B.Wc / 2 + 1e-9) chk("bad", `The plate runs onto the wrapped ends: keep it within ±${fT(B.Wc / 2)} (the centre).`, PL.y ? "bfPlateY" : id);
  (tabs || []).forEach(t => { if (y1 > t[0] - 1e-9 && y0 < t[1] + 1e-9) chk("bad", `The plate recess runs into the shackle tab at ${fT((t[0] + t[1]) / 2)}: move the tabs (Spacing) or the plate.`, "bkS"); });
  if (G) {
    G.screws.forEach(sc => { const e = sc.entry; if (e[1] > y0 - sc.cbR && e[1] < y1 + sc.cbR && e[2] > z0 - sc.cbR && e[2] < z1 + sc.cbR) chk("bad", `The plate recess runs into the guard's cross screw at ${fT(sc.y)}: glue that leg (Fixing), or move the plate.`, "bgFix"); });
    G.legs.forEach(L => { const rs = G.r + BF_GAP; if (Math.abs(L.y - PL.y) < PL.Wp / 2 + rs + BF_WALL && z1 > B.zt - G.pin - BF_WALL && L.foot[0] + rs + BF_WALL > PL.xf - PL.depth) chk("bad", `The plate recess runs into the guard socket at ${fT(L.y)}: move the plate, or the guard's legs.`, "bgSpan"); });
  }
  const back = PL.back - (PL.holes.length ? 2 : 0);
  if (back <= 0) chk("bad", `The plate recess goes through the body (${f2(PL.depth)} deep in a ${f2(PL.back + PL.depth)} deep body).`, "bfPlateDepth");
  else if (back < 2 - 1e-9) chk("warn", `Only ${f2(back)} mm of body behind the plate: a thinner plate, or a deeper body.`, "bfPlateDepth");
  if (PL.holes.length && PL.holeD < 0.6) chk("info", `The plate's holes are ${f2(PL.holeD)} mm: too small to print cleanly. Glue the plate in.`, "bfPlateHoles");
}

/* ---------- the whole body part (+ guard part): called from bsBuild for bsStyle "body" ---------- */
function bfBuild(P, BM, L, bars, out, A) {
  const chk = (lvl, msg, id) => out.checks.push(id ? { lvl, msg, id } : { lvl, msg });
  const { Solid } = csgK(), T = +P.bpT, B0 = bfSpecEnd(P), PO = bfPose(P, B0, A), RS = bfResolve(P, B0, PO.pose), B = RS.B;
  RS.notes.forEach(n => chk("info", n, "bfCtX"));
  const cap = (B.W - B.Wc) / 2, plates = L + 2 * T + 2;
  // shape checks
  if (+P.bfWc < plates - 1e-9) chk("bad", `The centre (${fT(P.bfWc)}) is narrower than the mounts (${fT(plates)} with 1 mm clearance): the end caps would cut into the plates.`, "bfWc");
  if (+P.bfW < +P.bfWc) chk("warn", `The overall width (${fT(P.bfW)}) is less than the centre (${fT(P.bfWc)}): no end caps.`, "bfW");
  const tipH = B.H - B.kick - B.drop;
  if (tipH < 8) chk("bad", `The ends are ${fT(Math.max(0, tipH))} mm tall (a ${fT(B.H)} face, lifted ${fT(B.kick)}${B.drop > 0 ? ", dropped " + fT(B.drop) : ""}): keep 8 mm or more.`, "bfKick");
  if (B.kickMode === "bevel" && B.kick >= cap - 1e-9 && B.kick > 0) chk("warn", `The 45° wing lift (${fT(B.kick)}) is longer than the end caps (${fT(cap)}): it is cut short.`, "bfKick");
  if (B.D * B.tipD < 8) chk("warn", `The tips are ${fT(B.D * B.tipD)} deep (${fT(B.tipD)} of ${fT(B.D)}): thin and easy to snap.`, "bfTipD");
  { // v0.5.5 (spec §5.3): a chamfer the depth caps (the tip's depth with straight lines: one size end to end)
    const Dc = B.straight ? B.D * B.tipD : B.D, w = B.straight ? "the tips' " : "";
    if (B.ctx > Dc * 0.4 + 1e-9) chk("info", `The top chamfer is capped at ${fT(Dc * 0.4)} back (40 % of ${w}${fT(Dc)}).`, "bfCtX");
    if (B.cbx > Dc * 0.45 + 1e-9) chk("info", `The approach chamfer is capped at ${fT(Dc * 0.45)} back (45 % of ${w}${fT(Dc)}).`, "bfCbX"); }
  const back = BM.bbox ? BM.bbox[1] : 14;
  if (B.xb < back + 0.5 - 1e-9) chk("bad", `The body's back (${fT(B.xb)}) is behind the mounts' front (${fT(back)}): it would cut into the plates. Set the back face to ${fT(Math.ceil((back + 0.5) * 2) / 2)} or more.`, "bfX");
  // pose and supports
  const sup = [];
  if (!PO.flush) { const up = Math.ceil((A.hi.y + BS_MARGIN) * 10) / 10, dn = Math.floor((A.lo.y - BS_MARGIN + B.H) * 10) / 10;
    sup.push("the mount bosses"); chk("info", `This height needs supports under the mount bosses: raise the top to ${fT(up)}, or lower it to ${fT(dn)} or below.`, "bfTop"); }
  if (PO.pose === "top" && typeof bwOn === "function" && bwOn(P)) sup.push("the winch mount");
  if (PO.pose === "top" && B.drop > 0) { sup.push("the lower wings"); chk("info", `Printed upside down, the lower wings (${fT(B.drop)} down) need supports under them.`, "bfDrop"); }
  if (PO.pose === "bottom" && B.kickMode === "smooth" && B.kick > 0) { sup.push("the wing lift"); chk("info", "Printed right way up, the smooth wing lift needs supports: set the lift shape to Auto or 45° bevel.", "bfKickMode"); }
  // v0.5.5: the lift's run and angle (the readout under Lift shape); a hand-picked straight ramp under 45° needs supports right way up
  const run = B.kick > 0 ? (B.kickMode === "bevel" ? Math.min(B.kick, cap) : cap * (1 - (B.kickFrom >= 1 ? 1 : B.kickFrom))) : 0, ang = run > 1e-9 ? Math.atan2(Math.min(B.kick, B.kickMode === "bevel" ? cap : B.kick), run) / BF_DEG : 90;
  if (PO.pose === "bottom" && B.kickMode === "straight" && B.kick > 0 && ang < 45 - 1e-6) { sup.push("the wing lift"); chk("info", `Printed right way up, the ${fT(ang)}° straight ramp needs supports: Auto or 45° bevel prints without.`, "bfKickMode"); }
  if (PO.pose === "bottom" && P.bfKickMode === "auto" && B.kick > 0) chk("info", "Printed right way up, the wing lift is a 45° bevel.", "bfKickMode");
  // the body, the bosses, the shackle tabs, the guard
  const tri = bfBodyTris(B), G = bfGuard(P, B, chk), shells = [], PL = bfPlate(P, B);
  const RB = typeof brBody === "function" ? brBody(P, B, PO, L, T, BM, PL, G, chk) : null; // v0.6.0: the rear's hitch, faces and details (null on the front)
  const boreR = (+P.bbBoreCustom || 2.75) / 2, eng = +P.bbEngage || 8, depth = eng + 1, bw = Math.min(Math.max(2, +P.bfBoss), L / 2);
  const WN = typeof bwBuild === "function" ? bwBuild(P, B, PO, BM, A, L, T, boreR, chk) : null; // v0.67.0: the winch mount
  const cutters = (G ? G.cutters : []).concat(PL ? bfPlateCutters(PL) : [], RB ? RB.cutters : [], WN ? WN.cutters : []);
  let body;
  if (cutters.length) {
    const solid = Solid.fromFaces(tri.map(t => t.map(p => p.slice()))), cut = Solid.subtractAll(solid, cutters), m = soupOf(cut);
    body = { pos: m.pos, watertight: m.watertight, openEdges: m.openEdges, vol: m.vol };
  } else { const pos = bfTrisPos(tri), st = bfSoupStats(pos); body = { pos, watertight: st.watertight, openEdges: st.openEdges, vol: st.vol }; }
  const hs = [A.lo, A.hi], x0 = Math.min(...hs.map(h => h.x)) - BS_MARGIN, x1 = B.xb + 1.5;
  const solid = !!P.bfBossSolid; // v0.8.2: one block between the plates, the bores run right through it
  if (!solid && bw < depth) chk("warn", `The mount bosses (${fT(bw)} wide) are narrower than the anchor bores are deep (${fT(depth)}): the bores break through. Make the bosses ${fT(depth + 1)} wide or more.`, "bfBoss");
  // v0.5.4 (spec §4): every other plate hole the bosses cover gets the same bore (the hook hole, spare and ladder holes)
  const COV = bsCoveredHoles(P, BM, bsUses(P, BM), [bsBoxFace(x0, x1, PO.z0, PO.z1)], boreR); if (WN) COV.full = COV.full.filter(c => !WN.hits(c.h)); bsCoverReport(out, COV, "mount boss", chk);
  if (COV.hookCovered && !BM.hookOff) chk("info", "The body covers the hook ear: the hook can't be reached. Remove the hook ear (the shackle tabs are the recovery points).", "hookMode");
  const bored = hs.concat(COV.full.map(c => c.h));
  const GAP = P.bfGapOn ? bfGap(P, B, BM, PO, A, COV, boreR, chk) : null;
  if (solid) { // v0.8.2: the mount block: plate to plate, fully joined to the body, every bore through its whole width
    let b = Solid.box(x0, x1, -L / 2, L / 2, PO.z0, PO.z1);
    const cut = bored.map(h => Solid.cylinder("y", [h.x, 0, h.y], boreR, L + 2, 28));
    if (GAP && GAP.cut) cut.push(Solid.box(GAP.x0, x1 + 1, -L / 2 - 1, L / 2 + 1, GAP.floor, PO.z1 + 1));
    // the body's own cutters (guard sockets, plate recess, the rear's details) where they reach the block, and the rear's
    // wire channels carried on through it to its back face
    cutters.forEach(c => cut.push(c));
    if (RB) (RB.wires || []).forEach(w => { if (Math.abs(w.y) < L / 2 + 1) cut.push(Solid.box(x0 - 1, x1 + 1, w.y - w.s / 2, w.y + w.s / 2, w.z - w.s / 2, w.z + w.s / 2)); });
    shells.push(Solid.subtractAll(b, cut));
    const thru = Math.ceil(L + 2 * T + 3);
    const inPocket = WN && bored.some(h => h.x + boreR > WN.x0 && h.x - boreR < WN.x1 && h.y + boreR > WN.zf); // v0.67.0: the bores open into the winch's pocket
    if (inPocket) { out.info.solidBlock = { width: L, bores: bored.length, oneSide: T + L / 2 - WN.half, through: null };
      chk("info", `Solid mount block ${fT(L)} wide, with the winch across its bores: screw in from each side, with M3s up to ${fT(Math.floor(T + L / 2 - WN.half))} long. A bolt right through would hit the winch.`, "bfBossSolid"); } else {
    chk("info", `Solid mount block ${fT(L)} wide: the ${bored.length} bore${bored.length === 1 ? "" : "s"} run right through it, so a longer M3 fits (up to ${fT(T + L)} mm from one side) or one ${thru} mm or longer bolt through both plates with a nut.`, "bfBossSolid");
    out.info.solidBlock = { width: L, bores: bored.length, oneSide: T + L, through: thru }; }
  } else
  [-1, 1].forEach(sg => { let b = Solid.box(x0, x1, sg > 0 ? L / 2 - bw : -L / 2, sg > 0 ? L / 2 : -L / 2 + bw, PO.z0, PO.z1);
    bored.forEach(h => { b = b.subtract(Solid.cylinder("y", [h.x, sg * (L / 2 - depth / 2 + 0.5), h.y], boreR, depth + 1, 28)); });
    // the gap: everything of the boss in front of its back edge and above the floor goes (no fin is left inside the body)
    if (GAP && GAP.cut) b = b.subtract(Solid.box(GAP.x0, x1 + 1, sg > 0 ? L / 2 - bw - 1 : -L / 2 - 1, sg > 0 ? L / 2 + 1 : -L / 2 + bw + 1, GAP.floor, PO.z1 + 1));
    if (WN) b = Solid.subtractAll(b, [WN.pocket].concat(WN.bolt));
    shells.push(b); });
  if (WN) { shells.push(Solid.subtractAll(WN.slab, WN.bolt.concat(bwBores(bored, solid, L, depth, boreR)))); out.envelope = WN.E; bwChecks(WN, B, G, PL, bars, P.bkOn ? [-1, 1].map(sg => { const y = sg * (+P.bkS > 0 ? +P.bkS : L + T) / 2, t = Math.max(1, +P.bkT) / 2; return [y - t, y + t]; }) : null, chk); }
  const tabs = bfShackles(P, B, L, T, PO.pose, chk);
  if (PL) { const sp = +P.bkS > 0 ? +P.bkS : L + T, t = Math.max(1, +P.bkT); bfPlateChecks(PL, B, G, P.bkOn ? [-1, 1].map(sg => [sg * sp / 2 - t / 2, sg * sp / 2 + t / 2]) : [], chk); }
  if (G) G.screws.forEach(s => { const tb = P.bkOn ? (+P.bkS > 0 ? +P.bkS : L + T) / 2 : null;
    if (tb !== null && Math.abs(Math.abs(s.y) - tb) < s.cbR + +P.bkT / 2 + 0.3) chk("warn", `The guard's cross screw at ${fT(s.y)} sits against a shackle tab: move the tabs or the guard legs.`, "bkS"); });
  // a crossing bar must not run through the bosses or the body
  (bars || []).forEach(b => { const rr = b.h.od / 2, box = [x0, x1, PO.z0, PO.z1], dx = Math.max(box[0] - b.h.x, 0, b.h.x - box[1]), dz = Math.max(box[2] - b.h.y, 0, b.h.y - box[3]);
    const S0 = bfSection(B, 0), dxb = Math.max(S0.xb - b.h.x, 0, b.h.x - S0.xf), dzb = Math.max(S0.zb - b.h.y, 0, b.h.y - S0.zt);
    if (Math.hypot(dx, dz) < rr - 1e-6 || Math.hypot(dxb, dzb) < rr - 1e-6) chk("bad", `Bar B${b.h.i + 1} runs into the bumper body or its mount bosses: set its hole to Spare.`, "bpUse"); });
  // the part: body + bosses + tabs (overlapping closed shells; the slicer merges them)
  const extra = soupOf(shells.concat(tabs, RB ? RB.shells : []));
  const raw = RB && RB.raw.length ? brFlat([].concat(...RB.raw.map(r => r.length && Array.isArray(r[0]) && Array.isArray(r[0][0]) ? [].concat(...r) : r))) : null, rs = raw ? bfSoupStats(raw) : null;
  const pos = new Float32Array(body.pos.length + extra.pos.length + (raw ? raw.length : 0)); pos.set(body.pos); pos.set(extra.pos, body.pos.length); if (raw) pos.set(raw, body.pos.length + extra.pos.length);
  const pr = PO.pose === "top" ? poseOf(pos, (x, y, z) => [x, -y, -z]) : poseOf(pos, (x, y, z) => [x, y, z]);
  const S0 = bfSection(B, 0), Stip = bfSection(B, B.W / 2), depthPrinted = pr.size[0];
  const big = Math.max(pr.size[0], pr.size[1]);
  if (big > 250) chk("warn", `The body is ${fT(pr.size[1])} × ${fT(pr.size[0])} on the bed: bigger than a typical bed (~250).`, "bfW");
  else if (big > 220) chk("info", `The body is ${fT(pr.size[1])} wide: it needs a bed over 220 mm (or print it across the diagonal).`, "bfW");
  // v0.5.5: d<depth> when it isn't 22; k = straight (Auto upside down), kb = 45° bevel, kc = the smooth curve; lp… the plate recess
  const tokens = [`bf${fT(B.W)}x${fT(B.H)}`].concat(Math.abs(B.D - 22) > 1e-9 ? [`d${fT(B.D)}`] : [], [`top${fT(B.zt)}`, `sw${fT(B.sweep)}`], B.kick > 0 ? [({ bevel: "kb", smooth: "kc" }[B.kickMode] || "k") + fT(B.kick)] : [], B.drop > 0 ? ["wd" + fT(B.drop)] : [], P.bkOn ? ["sk"] : [], solid ? ["sb"] : [], GAP && GAP.cut ? ["gp" + fT(GAP.W)] : [], WN ? [`w${fT(P.bsWa)}x${fT(P.bsWb)}`] : [],
    PL ? [PL.s ? `lp${PL.s}` : `lp${fT(PL.W)}x${fT(PL.H)}`].concat(PL.typedDepth ? [`lpd${fT(PL.depth)}`] : [], PL.y ? [`lpy${PL.y > 0 ? "+" : "-"}${fT(Math.abs(PL.y))}`] : []) : [], RB ? RB.tokens : []);
  out.parts.push({ id: "body", kind: "bumperbody", label: "Bumper body", pos, print: pr.pos, watertight: body.watertight && extra.watertight && (!rs || rs.watertight), openEdges: body.openEdges + extra.openEdges + (rs ? rs.openEdges : 0),
    vol: body.vol + extra.vol + (rs ? rs.vol : 0), shells: 1 + extra.shells + (raw ? 1 : 0), tokens });
  if (G && G.pieces.length) {
    const n = G.pieces.reduce((a, p) => a + p.world.length, 0), world = new Float32Array(n); let k = 0; G.pieces.forEach(p => { world.set(p.world, k); k += p.world.length; });
    // the print: pieces side by side, flat on the bed
    const print = new Float32Array(n); let off = 0; k = 0;
    G.pieces.forEach(p => { const q = poseOf(p.print, (x, y, z) => [x, y, z]); for (let i = 0; i < q.pos.length; i += 3) { print[k + i] = q.pos[i]; print[k + i + 1] = q.pos[i + 1] + off + q.size[1] / 2; print[k + i + 2] = q.pos[i + 2]; } off += q.size[1] + 5; k += q.pos.length; });
    const fixTok = G.fix ? G.fix.name.toLowerCase() : "gl";
    out.parts.push({ id: "guard", kind: "bumperguard", label: BF_GUARD_LABEL[P.bgKind], pos: world, print, watertight: G.pieces.every(p => p.watertight), openEdges: G.pieces.reduce((a, p) => a + p.openEdges, 0),
      vol: G.pieces.reduce((a, p) => a + p.vol, 0), shells: G.pieces.reduce((a, p) => a + p.shells, 0), pieces: G.pieces.length,
      tokens: [`g${BF_GUARD_LETTER[P.bgKind]}${fT(2 * G.r)}h${fT(P.bgH)}`, fixTok] });
  }
  out.info.body = { B, pose: PO.pose, poseWhy: PO.why, flush: PO.flush, supports: sup, z0: PO.z0, z1: PO.z1, top: S0.zt, bottom: S0.zb, tipH: Stip.zt - Stip.zb, depthPrinted, size: pr.size,
    guard: G ? { kind: P.bgKind, legs: G.legs.length, screws: G.screws, fix: G.fix, pin: G.pin, od: 2 * G.r, top: B.zt + +P.bgH * Math.cos(+P.bgLean * BF_DEG) } : null,
    shackle: P.bkOn ? { spacing: +P.bkS > 0 ? +P.bkS : L + T, hole: +P.bkHole } : null, gap: GAP, bores: out.info.bores,
    lift: { mode: B.kickMode, auto: P.bfKickMode === "auto", kick: B.kick, run, ang, cap }, plate: PL, depth: { D: B.D, tip: B.D * B.tipD, share: B.tipD, stretch: B.ds } };
  if (WN) out.info.body.winch = WN.info;
  out.face = { xf: S0.xf, xb: S0.xb, zlo: S0.zb, zhi: S0.zt };
  if (RB) { out.info.body.rear = RB.info; RB.parts.forEach(p => out.parts.push(p)); }
}
