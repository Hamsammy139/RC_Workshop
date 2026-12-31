/*CORE-BEGIN*/
/* ============================================================================
   GEOMETRY CORE — pure functions, no DOM. Loadable headless (Node vm).
   Frame G: X fore-aft (+X = End A), Y lateral (rails at +/-W/2), Z up, Z=0 belly.
   Solid model:  S = { (x,y,z) : (x,z) in A  and  (x,y) in B(z) }
     A    = XZ profile (ramps / bullnose / tower) minus Y-direction holes (rail/link bolts, tower holes)
     B(z) = XY plan region, piecewise constant over z-levels (countersink steps, tower, fillet steps)
   Meshed exactly by slicing into x-slabs at every vertex x; inside a slab every boundary
   is linear in x, so each cell is a hexahedron. Faces are emitted with shared vertices, then welded.
   ========================================================================== */
const APP_VERSION = "0.4.2";
const XTOL = 1e-6;

const PATTERNS = {
  std4: { name: "Standard 4-hole", origin: [0, -15.625], holes: [
    { dx: -5.5, dy: 10.875, d: 2.6, csk: { d: 7.10, depth: 3.05 } },
    { dx: 5.5, dy: 10.875, d: 2.6, csk: { d: 7.10, depth: 3.05 } },
    { dx: -8.25, dy: -10.875, d: 2.5, csk: { d: 6.86, depth: 3.05 } },
    { dx: 8.25, dy: -10.875, d: 2.5, csk: { d: 6.86, depth: 3.05 } } ] },
  /* v0.21.0: the low-CG 4-slot transmission (two staggered pairs of slots running across the skid), from the owner's
     calipered and hand-fitted layout (the standalone skid generator v0.4.2). Holes and defaults are that build's, value
     for value; start.dy (new) puts the pair nearer the middle 1.75 off the centreline, as on every later build and on the
     maker's own skid. */
  lcg4s: { name: "LCG 4-slot (staggered)", origin: [0, 0], slotAx: 90, lock: "pairs 29.5 apart · slots 7.5 apart · stagger 1.33", start: { dx: -2.75, dy: 13 }, holes: [
    { dx: -4.415, dy: 14.75, d: 3.3 }, { dx: 3.085, dy: 14.75, d: 3.3 },
    { dx: -3.085, dy: -14.75, d: 3.3 }, { dx: 4.415, dy: -14.75, d: 3.3 } ],
    defaults: { patSlot: 6.75, patSlotAx: "auto", patHole: "measured", patCsk: "cbore", cbDia: 6.2, cbDepth: 3.5 } }
};
const CLEAR_D = 3.3, TAP_D = 2.5, FHCS_D = 6.3;
/* v0.33.0 (Skid_Pocket_Width_and_Screw_Hint_Spec.md C7/C8): the shared M3 sizes. The slider's fresh defaults use the same numbers
   (tests/browser/skid-pocket-screw.js checks them); the measured LCG 4-slot preset keeps its own 6.2 × 3.5. */
const M3_CLEAR = CLEAR_D, M3_CB = { dia: 6.2, depth: 3.4 }, M3_HEAD_FLAT = 6.0;
const CBORE_PICK = { cbDia: M3_CB.dia, cbDepth: M3_CB.depth }; // v0.30.0 (D2): sizes filled when Counterbore is picked (v0.33.0: the shared M3 counterbore, was the LCG preset's 6.2 × 3.5)
const CBORE_OLD_DEFAULT = { cbDia: 5.8, cbDepth: 3 }; // v0.33.0: the boxes' untouched values in designs saved by v0.30.0-v0.32.0


/* ---------- defaults & body presets (pure data, shared by app + harness) ---------- */
const DEFAULTS = {
  presetBody: "default", lenX: 52.5, widY: 78, thkZ: 9.65, frontEnd: "A",
  aStyle: "ramp", aRampH: 5.52, aRampAng: 40, aNoseR: 4.2, aNoseX: 3.17, aNoseZ: 4.8, aTongue: false, aTongueD: 3, aTongueL: 5,
  bSame: true, bStyle: "ramp", bRampH: 5.52, bRampAng: 40, bNoseR: 4.2, bNoseX: 3.17, bNoseZ: 4.8, bTongue: false, bTongueD: 3, bTongueL: 5,
  aBoltOn: true, aBoltX: 7, aBoltZ: 5.75, bBoltOn: true, bBoltX: 7, bBoltZ: 5.75, boltD: 2.8,
  aPockOn: true, aPockY: 14.63, aPockW: 7.5, aPockD: 13.7, aLeadOut: 0, aLeadIn: 0,
  bPockOn: true, bPockY: 14.63, bPockW: 7.5, bPockD: 13.7, bLeadOut: 0, bLeadIn: 0,
  aPockAngOut: 0, aPockAngIn: 0, aPockAngSame: true, aPockFlareFrom: "floor", aPockFlareLen: 7, aPockFlareR: 0,
  bPockAngOut: 0, bPockAngIn: 0, bPockAngSame: true, bPockFlareFrom: "floor", bPockFlareLen: 7, bPockFlareR: 0,
  skidBody: "block", shThk: 4.75, shTrans: 8.5, shPostD: 7, shSame: true, shPlate: true, shPlateT: 2, // v0.68.0: the shell skid (skid-shell.js)
  patId: "std4", patX: 0, patY: -15.625, patRot: 0, patMirL: false, patMirF: false, patHole: "measured", patCsk: "measured",
  cbDia: 6.2, cbDepth: 3.4, patSlot: 0, patSlotAx: "auto", patSlotAng: 0, patCustom: "", stepZ: 0.2,
  towOn: false, towSide: "+Y", towYin: 14.5, towT: 8, towX0: -16.085, towX1: 7.915, towH: 48, towPatX: -4.165, towPatZ: 27.3, towHoleD: 3, towFillet: 0, floorPat: false,
  aBendR: 0, aTipR: 0, aTopKickH: 0, aTopKickAng: 20, aTopKickR: 0, aSideIn: 0, aSideRun: 15, aSideR: 0, aSideAsym: "both",
  bBendR: 0, bTipR: 0, bTopKickH: 0, bTopKickAng: 20, bTopKickR: 0, bSideIn: 0, bSideRun: 15, bSideR: 0, bSideAsym: "both",
  rhOn: false, rhTable: "", rhDepth: 8, rhOffX: 0, rhOffZ: 0, rhMirror: "both", railRef: "front", rhNutAF: 5.7, rhNutDepth: 2.6,
  bellyMode: "flat", bellyDA: 0, bellyDB: 0, bellyAng: 0, bellyPivot: "centre", bellyPivotX: 0,
  seatMode: "flat", seatDA: 0, seatDB: 0, seatAng: 0, seatPivot: "pattern", seatPivotX: 0, seatHoleAxis: "square",
  matchOn: false, matchTable: "", matchGapB: 0, matchGapT: 2, matchFit: "mono", matchEnd: "front",
  lineW: 0.4, railThk: 2.5, engage: 6, exportOrient: "auto"
};
const BODY_KEYS = ["lenX","widY","thkZ","aStyle","aRampH","aRampAng","aNoseR","aNoseX","aNoseZ","aTongue","aTongueD","aTongueL",
  "bSame","bStyle","bRampH","bRampAng","bNoseR","bNoseX","bNoseZ","bTongue","bTongueD","bTongueL",
  "aBoltOn","aBoltX","aBoltZ","bBoltOn","bBoltX","bBoltZ","boltD","aPockOn","aPockY","aPockW","aPockD","aLeadOut","aLeadIn",
  "bPockOn","bPockY","bPockW","bPockD","bLeadOut","bLeadIn","patId","patX","patY","patRot","patMirL","patMirF","patHole","patCsk","patSlot","patSlotAx","patSlotAng","cbDia","cbDepth",
  "aPockAngOut","aPockAngIn","aPockAngSame","aPockFlareFrom","aPockFlareLen","aPockFlareR","bPockAngOut","bPockAngIn","bPockAngSame","bPockFlareFrom","bPockFlareLen","bPockFlareR",
  "towOn","towSide","towYin","towT","towX0","towX1","towH","towPatX","towPatZ","towHoleD","towFillet","floorPat",
  "aBendR","aTipR","aTopKickH","aTopKickAng","aTopKickR","aSideIn","aSideRun","aSideR","aSideAsym",
  "bBendR","bTipR","bTopKickH","bTopKickAng","bTopKickR","bSideIn","bSideRun","bSideR","bSideAsym",
  "rhOn","rhTable","rhDepth","rhOffX","rhOffZ","rhMirror","railRef","rhNutAF","rhNutDepth","bellyMode","bellyDA","bellyDB","bellyAng","bellyPivot","bellyPivotX","seatMode","seatDA","seatDB","seatAng","seatPivot","seatPivotX","seatHoleAxis",
  "matchOn","matchTable","matchGapB","matchGapT","matchFit","matchEnd"];
/* v0.68.0: the settings of the shell skid (skid-shell.js), and the ones that only shape the Block */
const SHELL_KEYS = ["shThk", "shTrans", "shPostD", "shSame", "shPlate", "shPlateT"];
const BLOCK_ONLY = BODY_KEYS.filter(k => !/^(pat|cb)/.test(k)).concat("railPreset", "ccTarget", "ccAnchor");
const pickBase = o => { const r = {}; BODY_KEYS.forEach(k => { r[k] = DEFAULTS[k]; }); return Object.assign(r, o || {}); };
/* v0.63.0: end shapes to start from. Each sets the ramps, nose and tongue of both ends and nothing else: the length, width,
   thickness, link pockets and hole pattern stay as they are */
const SHAPE_KEYS = BODY_KEYS.filter(k => /^[ab](Style|RampH|RampAng|Nose[RXZ]|Tongue[DL]?|BendR|TipR|TopKick(H|Ang|R)|Side(In|Run|R|Asym))$|^bSame$/.test(k));
const pickShape = o => { const r = {}; SHAPE_KEYS.forEach(k => { r[k] = DEFAULTS[k]; }); return Object.assign(r, o || {}); };
/* What a card changes on the skid P. "Same as End A" also ties End B's bolt and pockets to End A's, so when a card switches it
   off, End B keeps the bolt and pockets in effect, and it stays off while the two ends' bolts or pockets differ */
const endHold = () => END_KEYS.filter(k => !SHAPE_KEYS.includes("a" + k));
const shapeValues = (set, P) => { const r = Object.assign({}, set), hold = endHold();
  if (P.bSame && !r.bSame) hold.forEach(k => { r["b" + k] = P["a" + k]; });
  if (!P.bSame && r.bSame && hold.some(k => P["a" + k] !== P["b" + k])) r.bSame = false;
  return r; };
const END_SHAPES = {
  standard: { name: "Standard 40\u00b0", desc: "40\u00b0 ramps at both ends with a plain corner into the belly.", set: pickShape() },
  smooth: { name: "Smooth 30\u00b0", desc: "30\u00b0 ramps at both ends, rounded into the belly so there is no sharp line across it.",
    set: pickShape({ aRampAng: 30, aRampH: 5, aBendR: 12, aTipR: 2, bRampAng: 30, bRampH: 5, bBendR: 12, bTipR: 2 }) },
  longFront: { name: "Long front 22\u00b0", desc: "A long 22\u00b0 ramp at End A, rounded into the belly, and the standard 40\u00b0 ramp at End B.",
    set: pickShape({ bSame: false, aRampAng: 22, aRampH: 5, aBendR: 12 }) }
};
const BODY_PRESETS = {
  default: { name: "Standard (52.5 × 78 × 9.65)", desc: "52.5 × 78 × 9.65, 40\u00b0 ramps at both ends, 4 link pockets, standard 4-hole pattern with belly countersinks.", set: pickBase() }
};

/* ---------- small math helpers ---------- */
function polyArea(p) { let a = 0; for (let i = 0, n = p.length; i < n; i++) { const q = p[i], r = p[(i + 1) % n]; a += q[0] * r[1] - r[0] * q[1]; } return a / 2; }
function dedupePts(p, tol) {
  tol = tol || 1e-9; const o = [];
  for (const q of p) { const l = o[o.length - 1]; if (!l || Math.abs(l[0] - q[0]) > tol || Math.abs(l[1] - q[1]) > tol) o.push([q[0], q[1]]); }
  while (o.length > 1 && Math.abs(o[0][0] - o[o.length - 1][0]) <= tol && Math.abs(o[0][1] - o[o.length - 1][1]) <= tol) o.pop();
  return o;
}
function circlePts(cx, cy, r, n) { const o = []; for (let i = 0; i < n; i++) { const t = 2 * Math.PI * i / n; o.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); } return o; }
function segDist(ax, ay, bx, by, px, py) { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy; let t = L > 0 ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = Math.max(0, Math.min(1, t)); const qx = ax + t * dx - px, qy = ay + t * dy - py; return Math.hypot(qx, qy); }
function segSegDist(a, b, c, d) { // 2D segments a-b and c-d (non-crossing assumed for our use)
  return Math.min(segDist(a[0], a[1], b[0], b[1], c[0], c[1]), segDist(a[0], a[1], b[0], b[1], d[0], d[1]),
    segDist(c[0], c[1], d[0], d[1], a[0], a[1]), segDist(c[0], c[1], d[0], d[1], b[0], b[1]));
}
function windingAt(polys, x, y) { // polys: arrays of pts with orientation (+1 CCW material, CW hole)
  let w = 0;
  for (const p of polys) for (let i = 0, n = p.length; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    if ((a[1] <= y) !== (b[1] <= y)) { const xi = a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]); if (xi > x) w += (b[1] > a[1]) ? 1 : -1; }
  }
  return w;
}
function orient(pts, sign) { pts = dedupePts(pts); const a = polyArea(pts); return ((a > 0) === (sign > 0)) ? pts : pts.slice().reverse(); }

/* ---------- patterns ---------- */
/* custom table line: x, y, Ø [, recessØ, depth] [, travel, X | Y | <angle>°]   (v0.4: optional per-hole slot) */
const AXIS_RE = /^(?:([xXyY])|(-?\d+(?:\.\d+)?)(?:°|deg))$/;
function parseCustom(text) {
  const holes = [], errors = [], axisErrors = [];
  String(text || "").split(/\n/).forEach((ln, i) => {
    const s = ln.replace(/#.*/, "").trim(); if (!s) return;
    let tok = s.split(/[\s,;]+/), sl, sa;
    const m = tok.length >= 5 ? tok[tok.length - 1].match(AXIS_RE) : null;
    if (m) {
      sl = Number(tok[tok.length - 2]); sa = m[1] ? (m[1].toUpperCase() === "X" ? 0 : 90) : Number(m[2]);
      if (!isFinite(sl) || sl < 0 || !isFinite(sa)) { errors.push(i + 1); return; }
      tok = tok.slice(0, -2);
    } else if (tok.length >= 5 && /^[A-Za-z]+$/.test(tok[tok.length - 1]) && isFinite(Number(tok[tok.length - 2]))) { axisErrors.push(i + 1); return; }
    const v = tok.map(Number);
    if (v.length < 3 || v.slice(0, 3).some(n => !isFinite(n)) || v[2] <= 0) { errors.push(i + 1); return; }
    const h = { x: v[0], y: v[1], d: v[2], line: i, extra: tok.slice(3) };
    if (v.length >= 5 && isFinite(v[3]) && isFinite(v[4]) && v[3] > v[2] && v[4] > 0) h.csk = { d: v[3], depth: v[4] };
    if (sl !== undefined) { h.sl = sl; h.sa = sa; }
    holes.push(h);
  });
  if (!holes.length) return { pat: null, errors, axisErrors };
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  holes.forEach(h => { x0 = Math.min(x0, h.x); x1 = Math.max(x1, h.x); y0 = Math.min(y0, h.y); y1 = Math.max(y1, h.y); });
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { pat: { name: "Custom", origin: [cx, cy], holes: holes.map(h => {
    const o = { dx: h.x - cx, dy: h.y - cy, d: h.d, csk: h.csk, line: h.line, lx: h.x, ly: h.y, extra: h.extra };
    if (h.sl !== undefined) { o.sl = h.sl; o.sa = h.sa; }
    return o;
  }) }, errors, axisErrors };
}
function activePattern(P) {
  if (P.patId === "none") return null;
  if (P.patId === "custom") return parseCustom(P.patCustom).pat;
  return PATTERNS[P.patId] || null;
}
function patternOffsets(pat, P) { // rigid transform: mirror then rotate; spacing is untouched
  const a = P.patRot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return pat.holes.map(h => {
    const dx = P.patMirF ? -h.dx : h.dx, dy = P.patMirL ? -h.dy : h.dy;
    return { h, ox: dx * c - dy * s, oy: dx * s + dy * c };
  });
}
function slotAxis(pat, P) { // unit slot axis in the plan frame; legacy patterns on Auto keep world fore-aft (v0.2)
  const mode = P.patSlotAx || "auto";
  if (mode === "auto" && pat.slotAx === undefined) return [1, 0];
  // v0.4.x: "plate" = an axis fixed on the plate (angle from plate X), ignores Rotate and the mirrors
  if (mode === "plate") return axisFrom(P.patSlotAng || 0, { patRot: 0, patMirF: false, patMirL: false });
  return axisFrom(mode === "auto" ? pat.slotAx : mode === "across" ? 90 : mode === "angle" ? (P.patSlotAng || 0) : 0, P);
}
function axisFrom(deg, P) { // an axis given in the pattern frame -> plan frame (mirrors, then rotate)
  const a0 = deg * Math.PI / 180;
  const vx = (P.patMirF ? -1 : 1) * Math.cos(a0), vy = (P.patMirL ? -1 : 1) * Math.sin(a0);
  const a = P.patRot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  let ux = vx * c - vy * s, uy = vx * s + vy * c;
  if (Math.abs(ux) < 1e-12) ux = 0; if (Math.abs(uy) < 1e-12) uy = 0;
  if (ux === 0 && uy === 0) return [1, 0];
  const L = Math.hypot(ux, uy); ux /= L; uy /= L;
  if (ux < 0 || (ux === 0 && uy < 0)) { ux = -ux; uy = -uy; }
  if (uy === 0) ux = 1; if (ux === 0) uy = 1;
  return [ux, uy];
}
function slotEnds(h) { const ux = h.ux === undefined ? 1 : h.ux, uy = h.uy || 0; return [[h.x - h.hl * ux, h.y - h.hl * uy], [h.x + h.hl * ux, h.y + h.hl * uy]]; }
function floorHoles(P) {
  const pat = activePattern(P);
  if (!pat || (P.towOn && !P.floorPat)) return [];
  const ax = slotAxis(pat, P);
  return patternOffsets(pat, P).map((o, i) => {
    const h = o.h;
    const d = P.patHole === "clear" ? CLEAR_D : P.patHole === "tap" ? TAP_D : h.d;
    const r = d / 2; let csk = null;
    if (P.patCsk === "measured" && h.csk && h.csk.d / 2 > r + 0.01) csk = { type: "cone", R: h.csk.d / 2, depth: h.csk.depth };
    else if (P.patCsk === "fhcs" && FHCS_D / 2 > r + 0.01) csk = { type: "cone", R: FHCS_D / 2, depth: FHCS_D / 2 - r };
    else if (P.patCsk === "cbore" && P.cbDia / 2 > r + 0.01 && P.cbDepth > 0) csk = { type: "cb", R: P.cbDia / 2, depth: Math.min(P.cbDepth, P.thkZ - 0.4) };
    if (csk) csk.depth = Math.min(csk.depth, P.thkZ - 0.2);
    if (h.sl !== undefined) { const a = axisFrom(h.sa, P); return { i, x: P.patX + o.ox, y: P.patY + o.oy, r, hl: Math.max(0, h.sl) / 2, ux: a[0], uy: a[1], csk, own: true }; }
    return { i, x: P.patX + o.ox, y: P.patY + o.oy, r, hl: Math.max(0, P.patSlot) / 2, ux: ax[0], uy: ax[1], csk };
  });
}
/* v0.4 (E8): turn the current named pattern into an equivalent custom table (same part), keeping every other setting */
const fmt6 = v => String(+(+v).toFixed(6));
function customFromPreset(P) {
  const pat = activePattern(P); if (!pat || P.patId === "custom") return null;
  const H = floorHoles(Object.assign({}, P, { towOn: false })), ax = slotAxis(pat, P);
  const lines = ["# from " + pat.name + " \u2014 edit freely"].concat(H.map(h => [fmt6(h.x), fmt6(h.y), fmt6(2 * h.r)]
    .concat(h.csk && h.csk.type === "cone" && P.patCsk === "measured" ? [fmt6(2 * h.csk.R), fmt6(h.csk.depth)] : []).join(", ")));
  const text = lines.join("\n"), o = parseCustom(text).pat.origin;
  const set = { patX: o[0], patY: o[1], patRot: 0, patMirL: false, patMirF: false };
  // a seat tilted about the pattern origin keeps its pivot where it was (the copied table's origin can differ)
  if (P.seatMode !== "flat" && !P.towOn && (P.seatPivot || "pattern") === "pattern" && H.length && Math.abs(o[0] - P.patX) > 1e-9) { set.seatPivot = "custom"; set.seatPivotX = P.patX; }
  // the global slot direction must give the same world axis with Rotate 0 and no mirrors
  if (P.patSlotAx === "plate") { /* already a plate axis: unchanged by Rotate / mirrors */ }
  else if (ax[1] === 0) set.patSlotAx = (P.patSlotAx || "auto") === "auto" && pat.slotAx === undefined ? "auto" : "fa";
  else if (ax[0] === 0) set.patSlotAx = "across";
  else { let a = Math.atan2(ax[1], ax[0]) * 180 / Math.PI; if (a > 90) a -= 180; if (a <= -90) a += 180; set.patSlotAx = "angle"; set.patSlotAng = +a.toFixed(6); }
  return { text, set };
}
/* v0.4 (E7): change one custom hole. w = plan-frame values {x, y} and/or line values {d, sl, sa} (sl null = no own slot).
   Returns the new table and the Pattern X/Y that keep every other hole where it is. */
function editCustomHole(P, idx, w) {
  const pc = parseCustom(P.patCustom); if (!pc.pat || !pc.pat.holes[idx]) return null;
  const hole = pc.pat.holes[idx], o0 = pc.pat.origin;
  const a = P.patRot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), mF = P.patMirF ? -1 : 1, mL = P.patMirL ? -1 : 1;
  const T = (dx, dy) => [mF * dx * c - mL * dy * s, mF * dx * s + mL * dy * c];           // pattern -> plan (linear part)
  const Ti = (vx, vy) => [mF * (vx * c + vy * s), mL * (-vx * s + vy * c)];                // plan -> pattern
  let lx = hole.lx, ly = hole.ly;
  if (w.x !== undefined || w.y !== undefined) {
    const cur = T(hole.dx, hole.dy), wx = w.x !== undefined ? w.x : P.patX + cur[0], wy = w.y !== undefined ? w.y : P.patY + cur[1];
    const d = Ti(wx - P.patX, wy - P.patY); lx = o0[0] + d[0]; ly = o0[1] + d[1];
  }
  const dd = w.d !== undefined ? w.d : hole.d;
  let sl = hole.sl, sa = hole.sa;
  if (w.sl !== undefined) sl = w.sl === null ? undefined : w.sl;
  if (w.sa !== undefined) sa = w.sa;
  if (sl !== undefined && sa === undefined) sa = 0;
  const axTok = sa === 0 ? "X" : sa === 90 ? "Y" : fmt6(sa) + "°";
  const body = [fmt6(lx), fmt6(ly), fmt6(dd)].concat(hole.extra || []).concat(sl !== undefined ? [fmt6(sl), axTok] : []).join(", ");
  const lines = String(P.patCustom).split("\n"), old = lines[hole.line], cm = old.indexOf("#");
  lines[hole.line] = body + (cm >= 0 ? "  " + old.slice(cm) : "");
  const text = lines.join("\n"), np = parseCustom(text).pat;
  const sh = T(np.origin[0] - o0[0], np.origin[1] - o0[1]);
  return { text, patX: P.patX + sh[0], patY: P.patY + sh[1] };
}
function towerHoles(P) {
  const pat = activePattern(P);
  if (!P.towOn || !pat) return [];
  return patternOffsets(pat, P).map((o, i) => ({ i, x: P.towPatX + o.ox, z: P.towPatZ + o.oy, r: P.towHoleD / 2 }));
}
function holeRadiusAt(h, z) {
  const u = z - (h.zb || 0);
  if (!h.csk || u >= h.csk.depth) return h.r;
  if (u < 0 || h.csk.type === "cb") return h.csk.R;
  return h.csk.R - (h.csk.R - h.r) * (u / h.csk.depth);
}

/* ---------- end profiles (XZ) ---------- */
function endParams(P, end) { // End B mirrors End A when bSame
  const k = (end === "B" && !P.bSame) ? "b" : "a";
  return { key: k, style: P[k + "Style"], rampH: P[k + "RampH"], ang: P[k + "RampAng"], noseR: P[k + "NoseR"], noseX: P[k + "NoseX"], noseZ: P[k + "NoseZ"],
    tongue: P[k + "Tongue"], tongueD: P[k + "TongueD"], tongueL: P[k + "TongueL"],
    boltOn: P[k + "BoltOn"], boltX: P[k + "BoltX"], boltZ: P[k + "BoltZ"],
    pockOn: P[k + "PockOn"], pockY: P[k + "PockY"], pockW: P[k + "PockW"], pockD: P[k + "PockD"], leadOut: P[k + "LeadOut"], leadIn: P[k + "LeadIn"],
    angOut: Math.max(0, P[k + "PockAngOut"] || 0), angIn: Math.max(0, (P[k + "PockAngSame"] !== false ? P[k + "PockAngOut"] : P[k + "PockAngIn"]) || 0),
    flareFrom: P[k + "PockFlareFrom"] || "floor", flareLen: P[k + "PockFlareLen"] || 0, flareR: P[k + "PockFlareR"] || 0,
    bendR: P[k + "BendR"] || 0, tipR: P[k + "TipR"] || 0, kickH: P[k + "TopKickH"] || 0, kickAng: P[k + "TopKickAng"] || 20, kickR: P[k + "TopKickR"] || 0,
    sideIn: P[k + "SideIn"] || 0, sideRun: P[k + "SideRun"] || 15, sideR: P[k + "SideR"] || 0, sideAsym: P[k + "SideAsym"] || "both" };
}
/* v0.3: pattern X midway between the two rail/link bolts (plate centre if either bolt is off) */
function patCentreX(P) {
  const xe = P.lenX / 2, EA = endParams(P, "A"), EB = endParams(P, "B");
  return EA.boltOn && EB.boltOn ? ((xe - EA.boltX) + (-xe + EB.boltX)) / 2 : 0;
}
/* v0.4.2: start position = bolt midpoint + the pattern's own offset (pattern frame, +dx = front; flips with Front = End B) */
function patStartX(P, id) {
  const pat = PATTERNS[id || P.patId], dx = pat && pat.start ? pat.start.dx : 0;
  return patCentreX(P) + (P.frontEnd === "B" ? -1 : 1) * dx;
}
/* v0.3 pocket wall flare (E4): u = distance in from the end face; walls move out by max(0, Lf - u) * tan(angle) */
function pocketFlare(E) {
  const D = E.pockD, aO = Math.min(75, E.angOut || 0) * Math.PI / 180, aI = Math.min(75, E.angIn || 0) * Math.PI / 180;
  let Lf = E.flareFrom === "bolt" && E.boltOn ? E.boltX : E.flareFrom === "custom" ? E.flareLen : D;
  Lf = Math.max(0, Math.min(D, Lf));
  const tO = aO > 0 ? Math.tan(aO) : 0, tI = aI > 0 ? Math.tan(aI) : 0;
  const offO = u => aO > 0 ? Math.max(0, Lf - u) * tO : (u <= 0 ? Math.max(0, E.leadOut) : 0);
  const offI = u => aI > 0 ? Math.max(0, Lf - u) * tI : (u <= 0 ? Math.max(0, E.leadIn) : 0);
  return { on: aO > 0 || aI > 0, aO, aI, tO, tI, Lf, offO, offI };
}
/* flare numbers for one end (prefix "a" or "b"), used by tips, hints, checks and the bolt-length tile */
function pocketFlareInfo(P, k) {
  const E = endParams(Object.assign({}, P, { bSame: false }), k === "b" ? "B" : "A"), f = pocketFlare(E);
  const yi = E.pockY - E.pockW / 2, yo = E.pockY + E.pockW / 2, ub = E.boltOn ? E.boltX : E.pockD / 2;
  return { E, f, yi, yo, mouth: (yo + f.offO(0)) - (yi - f.offI(0)), web: 2 * (yi - f.offI(0)), boltWeb: 2 * (yi - f.offI(ub)),
    widthAtBolt: (yo + f.offO(ub)) - (yi - f.offI(ub)), outAtBolt: yo + f.offO(ub), inAtBolt: yi - f.offI(ub), mouthOut: yo + f.offO(0) };
}
/* rotate a closed polygon so vertex v sits at index 1, then fillet it */
function filletPolyAt(pts, v, R, fIn, fOut, warns, id) {
  const n = pts.length, i = pts.findIndex(p => Math.abs(p[0] - v[0]) < 1e-9 && Math.abs(p[1] - v[1]) < 1e-9);
  if (i < 0 || n < 3) return pts;
  const Q = []; for (let k = 0; k < n; k++) Q.push(pts[(i - 1 + k + n) % n]);
  return filletAt(Q, 1, R, fIn, fOut, warns, id);
}
/* replace corner Q[i] by a tangent arc of radius R; tangent lengths limited to fIn/fOut of the adjacent segments */
function filletAt(Q, i, R, fIn, fOut, warns, id) {
  const P0 = Q[i - 1], C = Q[i], P1 = Q[i + 1];
  const ax = C[0] - P0[0], az = C[1] - P0[1], bx = P1[0] - C[0], bz = P1[1] - C[1];
  const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz);
  if (!(R > 0) || la < 1e-9 || lb < 1e-9) return Q;
  const u1 = [ax / la, az / la], u2 = [bx / lb, bz / lb];
  const cr = u1[0] * u2[1] - u1[1] * u2[0], phi = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])));
  if (phi < 1e-6) return Q;
  let t = R * Math.tan(phi / 2); const tmax = Math.min(la * fIn, lb * fOut);
  if (t > tmax) { t = tmax; R = t / Math.tan(phi / 2); if (warns && id) warns.push(id); }
  const T1 = [C[0] - u1[0] * t, C[1] - u1[1] * t], s = cr > 0 ? 1 : -1;
  const c = [T1[0] - u1[1] * s * R, T1[1] + u1[0] * s * R];
  const a0 = Math.atan2(T1[1] - c[1], T1[0] - c[0]), N = Math.max(2, Math.ceil(phi / (Math.PI / 24)));
  const arc = []; for (let k = 0; k <= N; k++) { const a = a0 + s * phi * k / N; arc.push([c[0] + R * Math.cos(a), c[1] + R * Math.sin(a)]); }
  return Q.slice(0, i).concat(arc, Q.slice(i + 1));
}
/* chain from belly to top for an end at +xe (caller mirrors for End B); T = top height at the end face */
function endChain(E, xe, T, warns, bellyZ) {
  const a = Math.max(5, Math.min(85, E.ang)) * Math.PI / 180;
  if (bellyZ !== undefined) { const b = Math.min(bellyZ, T - 0.05); return { pts: b < T - 1e-9 ? [[xe, b], [xe, T]] : [[xe, T]] }; }
  if (E.style === "ramp" && E.rampH > 0.01) {
    const h = Math.min(E.rampH, T), run = h / Math.tan(a);
    const c = [[xe - run, 0], [xe, h]]; if (h < T - 1e-9) c.push([xe, T]);
    if (!(E.bendR > 0) && !(E.tipR > 0)) return { pts: c, warn: null };
    let Q = [[0, 0]].concat(c); const corner = c[1];
    if (E.bendR > 0) Q = filletAt(Q, 1, E.bendR, 0.98, (E.tipR > 0 && c.length === 3) ? 0.49 : 0.98, warns, E.key + "BendR");
    const ti = Q.indexOf(corner);
    if (E.tipR > 0 && c.length === 3 && ti > 0 && ti < Q.length - 1) Q = filletAt(Q, ti, E.tipR, 0.98, 0.98, warns, E.key + "TipR");
    return { pts: Q.slice(1), warn: null };
  }
  if (E.style === "nose" && E.noseR > 0.2) {
    const R = E.noseR, nx = Math.max(0, Math.min(E.noseX, R)), cz = Math.max(0.05, Math.min(E.noseZ, T - 0.05));
    const cx = xe + nx - R;
    let t0 = a - Math.PI / 2; let p0 = [cx + R * Math.cos(t0), cz + R * Math.sin(t0)];
    const pts = [];
    if (p0[1] >= 0) { pts.push([p0[0] - p0[1] / Math.tan(a), 0]); }
    else { t0 = Math.asin(-cz / R); p0 = [cx + R * Math.cos(t0), 0]; }
    let t1 = Math.acos(Math.max(-1, Math.min(1, (xe - cx) / R)));
    let topClamp = false;
    if (cz + R * Math.sin(t1) > T) { t1 = Math.asin(Math.max(-1, Math.min(1, (T - cz) / R))); topClamp = true; }
    if (t1 <= t0 + 1e-6) return endChain(Object.assign({}, E, { style: "ramp", rampH: Math.min(T, 3), bendR: 0, tipR: 0 }), xe, T, warns);
    const n = Math.max(2, Math.ceil((t1 - t0) / (Math.PI / 24)));
    for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n; pts.push([cx + R * Math.cos(t), cz + R * Math.sin(t)]); }
    if (topClamp) pts[pts.length - 1][1] = T; else if (pts[pts.length - 1][1] < T - 1e-9) pts.push([xe, T]);
    return { pts, warn: (E.noseX > R) ? "nose" : null };
  }
  return { pts: [[xe, 0], [xe, T]], warn: null };
}

/* ---------- E3: transmission seat plane ---------- */
function seatPivotX(P, xe) { return P.seatPivot === "centre" ? 0 : P.seatPivot === "A" ? xe : P.seatPivot === "B" ? -xe : P.seatPivot === "custom" ? P.seatPivotX : (floorHoles(P).length ? P.patX : 0); }
function seatInfo(P, xe, T) {
  const flat = { active: false, theta: 0, m: 0, fn: () => T, xo: 0, zo: T, frame: false };
  if (P.towOn || !P.seatMode || P.seatMode === "flat") return flat;
  let fn, m;
  if (P.seatMode === "ends") {
    if (P.seatDA === 0 && P.seatDB === 0) return flat;
    m = (P.seatDA - P.seatDB) / (2 * xe); const zB = T + P.seatDB; fn = x => zB + m * (x + xe);
  } else {
    if (!P.seatAng) return flat;
    const xp = seatPivotX(P, xe); m = Math.tan(P.seatAng * Math.PI / 180); fn = x => T + (x - xp) * m;
  }
  const theta = Math.atan(m), xo = seatPivotX(P, xe), zo = fn(xo);
  const c = Math.cos(theta), s = Math.sin(theta);
  return { active: true, theta, m, fn, xo, zo, c, s, frame: Math.abs(theta) > 1e-12 && P.seatHoleAxis !== "vertical" && floorHoles(P).length > 0,
    toSeat: (x, z) => [xo + (x - xo) * c + (z - zo) * s, T - (x - xo) * s + (z - zo) * c],
    toVeh: (x, z) => [xo + (x - xo) * c - (z - T) * s, zo + (x - xo) * s + (z - T) * c] };
}

function bellyInfo(P, xe) {
  const flat = { active: false, fn: () => 0, theta: 0 };
  if (!P.bellyMode || P.bellyMode === "flat") return flat;
  let fn;
  if (P.bellyMode === "ends") { if (!P.bellyDA && !P.bellyDB) return flat; const zA = -P.bellyDA, zB = -P.bellyDB; fn = x => zB + (zA - zB) * (x + xe) / (2 * xe); }
  else { if (!P.bellyAng) return flat; const xp = P.bellyPivot === "A" ? xe : P.bellyPivot === "B" ? -xe : P.bellyPivot === "custom" ? P.bellyPivotX : 0, m = Math.tan(P.bellyAng * Math.PI / 180); fn = x => -(x - xp) * m; }
  return { active: true, fn, theta: Math.atan((fn(-xe) - fn(xe)) / (2 * xe)) };
}
function railRef(P, xe) { // rail measurements are taken from a rail/link bolt centre (+x toward End A, +z up)
  let r = P.railRef || "plate"; if (r === "front") r = P.frontEnd === "B" ? "B" : "A";
  if (r === "A") return [xe - P.aBoltX, P.aBoltZ];
  if (r === "B") { const k = P.bSame ? "a" : "b"; return [-xe + P[k + "BoltX"], P[k + "BoltZ"]]; }
  return [0, 0];
}
function matchSide(P) { const e = P.matchEnd === "front" ? (P.frontEnd === "B" ? "B" : "A") : P.matchEnd; return e === "A" ? 1 : e === "B" ? -1 : 0; }

/* ---------- E1: rail-side hole table ---------- */
function parseRailHoles(text, P) {
  const holes = [], errors = [], ref = railRef(P, P.lenX / 2);
  String(text || "").split(/\n/).forEach((ln, i) => {
    const s = ln.replace(/#.*/, "").trim(); if (!s) return;
    const f = s.split(/[\s,;]+/).filter(Boolean);
    const x = +f[0], z = +f[1], d = +f[2];
    if (f.length < 3 || !isFinite(x) || !isFinite(z) || !(d > 0)) { errors.push(i + 1); return; }
    let thru = false, depth = P.rhDepth, side = P.rhMirror || "both", nut = 0, nums = [], bad = false;
    f.slice(3).forEach(t => {
      const l = t.toLowerCase();
      if (/^(t|thru|through)$/.test(l)) thru = true;
      else if (l === "+y") side = "+Y"; else if (l === "-y") side = "-Y"; else if (l === "both") side = "both";
      else if (/^nut$/.test(l)) nut = nut || 2; else if (l === "nut+y") nut = 1; else if (l === "nut-y") nut = -1;
      else if (isFinite(+t)) nums.push(+t); else bad = true;
    });
    if (thru && nums.length) { nums.unshift(null); }
    if (!thru && nums.length) { depth = nums[0]; if (depth <= 0) thru = true; }
    const count = nums.length > 1 ? Math.round(nums[1]) : 1, pitch = nums.length > 2 ? nums[2] : 0;
    if (bad || nums.length > 3 || !(count >= 1) || (nums.length === 2 && count > 1) || (nut && !thru)) { errors.push(i + 1); return; }
    if (nut === 2) nut = side === "-Y" ? -1 : 1;
    for (let c = 0; c < Math.min(count, 50); c++)
      holes.push({ line: i + 1, x: ref[0] + x + c * pitch + (P.rhOffX || 0), z: ref[1] + z + (P.rhOffZ || 0), r: d / 2, thru, depth: Math.max(0.2, depth), side, nut });
  });
  return { holes, errors };
}

function nutHex(h, P) { // flats top and bottom (fits a 9.65 plate with 1.6 walls), slight roof bridge when printed belly-up
  const Rn = Math.max((h.r + 0.2) / Math.cos(Math.PI / 6), P.rhNutAF / Math.sqrt(3)), hex = [];
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; hex.push([h.x + Rn * Math.cos(a), h.z + Rn * Math.sin(a)]); }
  return hex;
}
function yHoleWall(h, outer, others) { // wall between a Y-direction hole (circle or nut hex) and the profile / other Y holes
  const edges = []; for (let i = 0; i < outer.length; i++) edges.push([outer[i], outer[(i + 1) % outer.length]]);
  if (!h.hex) {
    if (windingAt([outer], h.x, h.z) <= 0) return -1;
    let w = Infinity; edges.forEach(([a, b]) => { w = Math.min(w, segDist(a[0], a[1], b[0], b[1], h.x, h.z)); }); w -= h.r;
    others.forEach(g => { if (g !== h) w = Math.min(w, g.hex ? polyCircleGap(g.hex, h) : Math.hypot(g.x - h.x, g.z - h.z) - g.r - h.r); });
    return w;
  }
  if (h.hex.some(p => windingAt([outer], p[0], p[1]) <= 0)) return -1;
  let w = Infinity;
  for (let i = 0; i < 6; i++) { const a = h.hex[i], b = h.hex[(i + 1) % 6]; edges.forEach(([c, d]) => { w = Math.min(w, segSegDist(a, b, c, d)); }); }
  others.forEach(g => { if (g !== h) w = Math.min(w, g.hex ? Math.hypot(g.x - h.x, g.z - h.z) - 2 * g.r : polyCircleGap(h.hex, g)); });
  return w;
}
function polyCircleGap(poly, c) { let d = Infinity; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; d = Math.min(d, segDist(a[0], a[1], b[0], b[1], c.x, c.z)); } return (windingAt([orient(poly, 1)], c.x, c.z) > 0 ? -d : d) - c.r; }

/* ---------- E2d: monotone cubic (Fritsch–Carlson) ---------- */
function parseMatch(text) {
  const rows = [], errors = []; let hasTop = true;
  String(text || "").split(/\n/).forEach((ln, i) => {
    const s = ln.replace(/#.*/, "").trim(); if (!s) return;
    const v = s.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (v.length < 2 || !isFinite(v[0]) || !isFinite(v[1]) || (v.length > 2 && !isFinite(v[2])) || v.length > 3) { errors.push(i + 1); return; }
    if (rows.length && v[0] <= rows[rows.length - 1][0]) { errors.push(i + 1); return; }
    if (v.length < 3) hasTop = false;
    rows.push(v);
  });
  return { rows, errors, hasTop: hasTop && rows.length > 0 };
}
function monoInterp(xs, ys, mono) {
  const n = xs.length;
  if (n === 0) return () => 0; if (n === 1) return () => ys[0];
  const h = [], d = []; for (let i = 0; i < n - 1; i++) { h.push(xs[i + 1] - xs[i]); d.push((ys[i + 1] - ys[i]) / h[i]); }
  const m = new Array(n);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = (d[i - 1] * d[i] <= 0) ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
    if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  return x => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    if (!mono) return ys[i] + d[i] * (x - xs[i]);
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

/* ---------- E2c: rail-face half-width along x ---------- */
function faceLine(EA, EB, W, xe, xmin, xmax, side, warns) {
  // returns polyline [[x, halfWidth]] from xmin to xmax for side +1 / -1
  const use = E => E.sideIn !== 0 && (E.sideAsym === "both" || (side > 0 ? E.sideAsym === "+Y" : E.sideAsym === "-Y"));
  const halfLine = (E, sx) => { // from centre outward, in the end's own +x frame
    if (!use(E)) return [[0, W / 2], [xe + 60, W / 2]];
    const run = Math.max(0.5, Math.min(E.sideRun, xe * 0.98)), xs = xe - run, slope = E.sideIn / run;
    let Q = [[0, W / 2], [xs, W / 2], [xe + 60, W / 2 - slope * (xe + 60 - xs)]];
    if (E.sideR > 0) Q = filletAt(Q, 1, E.sideR, 0.98, 0.98, warns, E.key + "SideR");
    return Q;
  };
  const A = halfLine(EA, 1), B = halfLine(EB, -1).map(p => [-p[0], p[1]]).reverse();
  const all = B.slice(0, -1).concat(A); // B ends at x=0 duplicate of A start
  const at = x => { for (let i = 0; i < all.length - 1; i++) { const p = all[i], q = all[i + 1]; if (x >= p[0] && x <= q[0]) return q[0] === p[0] ? p[1] : p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); } return W / 2; };
  const pts = [[xmin, at(xmin)]]; all.forEach(p => { if (p[0] > xmin + 1e-9 && p[0] < xmax - 1e-9) pts.push(p); }); pts.push([xmax, at(xmax)]);
  return { pts, at, active: use(EA) || use(EB) };
}
function polyZRange(outer, x) { // min / max z where a vertical line crosses the polygon outline
  let lo = Infinity, hi = -Infinity;
  for (let i = 0, n = outer.length; i < n; i++) {
    const a = outer[i], b = outer[(i + 1) % n];
    if ((a[0] <= x && b[0] >= x) || (b[0] <= x && a[0] >= x)) { const z = a[0] === b[0] ? Math.min(a[1], b[1]) : a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); const z2 = a[0] === b[0] ? Math.max(a[1], b[1]) : z; lo = Math.min(lo, z); hi = Math.max(hi, z2); }
  }
  return [lo, hi];
}

function polySelfIntersects(p) {
  const n = p.length;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = p[j], d = p[(j + 1) % n];
      const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(den) < 1e-14) continue;
      const u = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, v = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den;
      if (u > 1e-9 && u < 1 - 1e-9 && v > 1e-9 && v < 1 - 1e-9) return true;
    }
  }
  return false;
}

/* ---------- build the A / B model ---------- */
function buildModel(P) {
  const L = P.lenX, W = P.widY, T = P.thkZ, xe = L / 2, warns = [];
  const EA = endParams(P, "A"), EB = endParams(P, "B");
  const seat = seatInfo(P, xe, T), belly = bellyInfo(P, xe), ref = railRef(P, xe);
  // E2d: rail point match (points measured from the rail reference; applied to the chosen end)
  let match = null;
  if (P.matchOn) {
    const pm = parseMatch(P.matchTable);
    if (pm.rows.length >= 2) {
      const mono = P.matchFit !== "linear", xs = pm.rows.map(r => r[0] + ref[0]);
      const fb = monoInterp(xs, pm.rows.map(r => r[1] + ref[1]), mono);
      const ft = pm.hasTop ? monoInterp(xs, pm.rows.map(r => r[2] + ref[1]), mono) : null;
      const side = matchSide(P), on = x => side === 0 || (side > 0 ? x > 0 : x < 0);
      match = { xs, side, onA: side >= 0, onB: side <= 0, on, belly: x => on(x) ? Math.max(0, fb(x) - P.matchGapB) : 0,
        top: ft ? (x => ft(x) - P.matchGapT) : null, errors: pm.errors };
    }
  }
  const matched = sx => match && (sx > 0 ? match.onA : match.onB);
  // top line with kicks (right to left), on top of the seat plane
  const kick = (E, sx) => {
    const s0 = seat.fn(sx * xe);
    if (matched(sx) || !(E.kickH > 0)) return { endZ: s0, pts: [] };
    if (s0 < (belly.active ? belly.fn(sx * xe) : 0) + 0.6) return { endZ: s0, pts: [] }; // seat already through the belly here (flagged too thin)
    const k = Math.max(5, Math.min(85, E.kickAng)) * Math.PI / 180, dsdu = -sx * seat.m, den = Math.tan(k) + dsdu;
    if (den <= 1e-6) { warns.push(E.key + "TopKickAng"); return { endZ: s0, pts: [] }; }
    const u = E.kickH / den; if (u > xe * 0.9) { warns.push(E.key + "TopKickH"); return { endZ: s0, pts: [] }; }
    const K = [sx * (xe - u), seat.fn(sx * (xe - u))], endTop = [sx * xe, s0 + E.kickH], inner = [0, seat.fn(0)];
    let Q = sx > 0 ? [endTop, K, inner] : [inner, K, endTop];
    if (E.kickR > 0) Q = filletAt(Q, 1, E.kickR, sx > 0 ? 0.98 : 0.49, sx > 0 ? 0.49 : 0.98, warns, E.key + "TopKickR");
    return { endZ: s0 + E.kickH, pts: Q.slice(1, -1) };
  };
  const build = useKick => {
      const kA = useKick ? kick(EA, 1) : { endZ: seat.fn(xe), pts: [] }, kB = useKick ? kick(EB, -1) : { endZ: seat.fn(-xe), pts: [] };
    let TA = kA.endZ, TB = kB.endZ;
    if (match && match.top) { if (match.onA) TA = Math.max(TA, match.top(xe)); if (match.onB) TB = Math.max(TB, match.top(-xe)); }
    TA = Math.max(TA, (belly.active ? belly.fn(xe) : 0) + 0.6); TB = Math.max(TB, (belly.active ? belly.fn(-xe) : 0) + 0.6);
    const blend = (pts, Tend) => belly.active ? pts.map(p => [p[0], p[1] + Math.min(belly.fn(p[0]), Tend - 0.6) * (1 - p[1] / Tend)]) : pts;
    const chA = blend(endChain(EA, xe, TA, warns, matched(1) ? match.belly(xe) : undefined).pts, TA);
    const chB = blend(endChain(EB, xe, TB, warns, matched(-1) ? match.belly(-xe) : undefined).pts.map(p => [-p[0], p[1]]), TB);
    let topR = chA[chA.length - 1][0], topL = chB[chB.length - 1][0];
    if (kA.pts.length) topR = Math.min(topR, kA.pts[kA.pts.length - 1][0] - 0.5);
    if (kB.pts.length) topL = Math.max(topL, kB.pts[0][0] + 0.5);
    // tower in A (XZ) — only on a flat seat
    let tower = null;
    if (P.towOn) {
      const tx0 = Math.max(topL, Math.min(P.towX0, P.towX1)), tx1 = Math.min(topR, Math.max(P.towX0, P.towX1));
      const H = Math.max(T + 1, P.towH);
      if (tx1 - tx0 > 1) {
        const f = Math.max(0, Math.min(P.towFillet, H - T - 0.5));
        const fR = Math.max(0, Math.min(f, topR - tx1)), fL = Math.max(0, Math.min(f, tx0 - topL));
        const y0 = P.towSide === "-Y" ? -(P.towYin + P.towT) : P.towYin, y1 = y0 + P.towT;
        tower = { tx0, tx1, H, f, fR, fL, y0, y1 };
      }
    }
    const outer = [];
    chA.forEach(p => outer.push(p));
    kA.pts.forEach(p => outer.push(p));
    const topS = []; // sampled match top line (right to left) on the matched end(s), never below the seat
    if (match && match.top) for (let x = Math.floor(xe / 0.5) * 0.5; x > -xe + 1e-9; x -= 0.5) if (x < xe - 1e-9 && (x >= 0 ? match.onA : match.onB)) topS.push([x, Math.max(seat.fn(x), match.top(x))]);
    const tR = tower ? tower.tx1 + tower.fR : -Infinity, tL = tower ? tower.tx0 - tower.fL : -Infinity;
    topS.forEach(p => { if (p[0] > tR + 1e-9) outer.push(p); });
    if (tower) {
      const { tx0, tx1, H, fR, fL } = tower, n = 8;
      if (fR > 0.01) for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 - (Math.PI / 2) * i / n; outer.push([tx1 + fR + fR * Math.cos(t), T + fR + fR * Math.sin(t)]); }
      else outer.push([tx1, T]);
      outer.push([tx1, H]); outer.push([tx0, H]);
      if (fL > 0.01) for (let i = 0; i <= n; i++) { const t = 0 - (Math.PI / 2) * i / n; outer.push([tx0 - fL + fL * Math.cos(t), T + fL + fL * Math.sin(t)]); }
      else outer.push([tx0, T]);
    }
    topS.forEach(p => { if (p[0] < tL - 1e-9) outer.push(p); });
    kB.pts.forEach(p => outer.push(p));
    for (let i = chB.length - 1; i >= 0; i--) outer.push(chB[i]);
    if (match) {
      const lo = chB[0][0], hi = chA[0][0], xs = new Set();
      for (let x = Math.ceil(lo / 0.5) * 0.5; x < hi; x += 0.5) xs.add(+x.toFixed(9));
      match.xs.forEach(x => xs.add(x));
      blend([...xs].filter(x => x > lo + 1e-9 && x < hi - 1e-9 && match.on(x)).sort((a, b) => a - b).map(x => [x, match.belly(x)]), T).forEach(p => outer.push(p));
    }
    return { outer, chA, chB, kA, kB, tower };
  };
  let BLD = build(true), selfX = polySelfIntersects(BLD.outer);
  if (selfX && (BLD.kA.pts.length || BLD.kB.pts.length)) { const B1 = build(false); if (!polySelfIntersects(B1.outer)) { if (BLD.kA.pts.length) warns.push(EA.key + "TopKickH"); if (BLD.kB.pts.length) warns.push(EB.key + "TopKickH"); BLD = B1; selfX = false; } }
  const { outer, chA, chB, kA, kB, tower } = BLD;
  const Aouter = orient(outer, 1);
  let xmin = Infinity, xmax = -Infinity; Aouter.forEach(p => { xmin = Math.min(xmin, p[0]); xmax = Math.max(xmax, p[0]); });
  let zmax = 0; Aouter.forEach(p => { zmax = Math.max(zmax, p[1]); });
  const bellyAt = x => polyZRange(Aouter, x)[0];

  // ---- Y-direction holes: rail/link bolts, tower holes, rail-side holes ----
  const bolts = [];
  if (EA.boltOn) bolts.push({ end: "A", x: xe - EA.boltX, z: EA.boltZ, r: P.boltD / 2 });
  if (EB.boltOn) bolts.push({ end: "B", x: -xe + EB.boltX, z: EB.boltZ, r: P.boltD / 2 });
  const tHoles = tower ? towerHoles(P) : [];
  const rh = P.rhOn ? parseRailHoles(P.rhTable, P) : { holes: [], errors: [] };
  // ---- plan (XY) outline: rect / tapered faces + notches + reliefs, all by winding ----
  const pad = seat.frame ? 2 + zmax * Math.abs(seat.s) : 0, ext = seat.frame ? 2 + pad : 1.0;
  const fP = faceLine(EA, EB, W, xe, xmin - pad, xmax + pad, 1, warns), fN = faceLine(EA, EB, W, xe, xmin - pad, xmax + pad, -1, warns);
  const tapered = fP.active || fN.active;
  const faceAt = (x, side) => side > 0 ? fP.at(x) : fN.at(x);
  const planMeta = [];
  if (!tapered) planMeta.push({ pts: orient([[xmin - pad, -W / 2], [xmax + pad, -W / 2], [xmax + pad, W / 2], [xmin - pad, W / 2]], 1), zref: "mid" });
  else planMeta.push({ pts: orient(fN.pts.map(p => [p[0], -p[1]]).concat(fP.pts.slice().reverse()), 1), zref: "mid" });
  const pockets = [];
  [["A", EA, 1], ["B", EB, -1]].forEach(([end, E, sx]) => {
    if (E.pockOn) {
      const xEnd = xe, xF = xe - E.pockD, xOut = (sx > 0 ? xmax : -xmin) + ext;
      [1, -1].forEach(sy => {
        const yi = E.pockY - E.pockW / 2, yo = E.pockY + E.pockW / 2, ci = Math.max(0, E.leadIn), co = Math.max(0, E.leadOut);
        let pts;
        const fl = pocketFlare(E);
        if (!fl.on) pts = [[xF, yi], [xEnd - ci, yi], [xEnd, yi - ci], [xOut, yi - ci], [xOut, yo + co], [xEnd, yo + co], [xEnd - co, yo], [xF, yo]];
        else { // E4: angled walls (an angle replaces the 45-degree chamfer on that wall)
          const full = fl.Lf >= E.pockD - 1e-9, xs = xEnd - fl.Lf, mI = fl.Lf * fl.tI, mO = fl.Lf * fl.tO;
          const inner = fl.aI > 0 ? (full ? [[xF, yi], [xEnd, yi - mI], [xOut, yi - mI]] : [[xF, yi], [xs, yi], [xEnd, yi - mI], [xOut, yi - mI]])
            : [[xF, yi], [xEnd - ci, yi], [xEnd, yi - ci], [xOut, yi - ci]];
          const outerW = fl.aO > 0 ? (full ? [[xOut, yo + mO], [xEnd, yo + mO], [xF, yo]] : [[xOut, yo + mO], [xEnd, yo + mO], [xs, yo], [xF, yo]])
            : [[xOut, yo + co], [xEnd, yo + co], [xEnd - co, yo], [xF, yo]];
          pts = dedupePts(inner.concat(outerW));
          if (E.flareR > 0 && fl.Lf > 1e-6) {
            if (fl.aI > 0) pts = filletPolyAt(pts, full ? [xF, yi] : [xs, yi], E.flareR, full ? 0.49 : 0.98, 0.98, warns, E.key + "PockFlareR");
            if (fl.aO > 0) pts = filletPolyAt(pts, full ? [xF, yo] : [xs, yo], E.flareR, 0.98, full ? 0.49 : 0.98, warns, E.key + "PockFlareR");
          }
        }
        pts = pts.map(p => [sx * p[0], sy * p[1]]);
        planMeta.push({ pts: orient(pts, -1), zref: E.boltOn ? E.boltZ : "mid" });
        pockets.push({ end, sx, sy, xF: sx * xF, yi: sy * yi, yo: sy * yo, flare: fl.on ? { out: E.angOut, in: E.angIn, Lf: fl.Lf } : null });
      });
    }
    if (E.tongue && E.tongueD > 0 && E.tongueL > 0) {
      const xOut = (sx > 0 ? xmax : -xmin) + ext;
      [1, -1].forEach(sy => {
        const fl = sy > 0 ? fP : fN;
        let pts;
        if (!fl.active) pts = [[xe - E.tongueD, W / 2 - E.tongueL], [xOut, W / 2 - E.tongueL], [xOut, W / 2 + ext], [xe - E.tongueD, W / 2 + ext]].map(p => [sx * p[0], sy * p[1]]);
        else {
          const x0 = sx * (xe - E.tongueD), x1 = sx * xOut, lo = Math.min(x0, x1), hi = Math.max(x0, x1);
          const xs = [lo]; fl.pts.forEach(p => { if (p[0] > lo + 1e-9 && p[0] < hi - 1e-9) xs.push(p[0]); }); xs.push(hi);
          const inner = xs.map(x => [x, sy * (fl.at(Math.max(xmin - pad, Math.min(xmax + pad, x))) - E.tongueL)]);
          let fmax = W / 2; fl.pts.forEach(p => { fmax = Math.max(fmax, p[1]); });
          pts = inner.concat([[hi, sy * (fmax + ext)], [lo, sy * (fmax + ext)]]);
        }
        planMeta.push({ pts: orient(pts, -1), zref: "mid" });
      });
    }
  });
  const plan = planMeta.map(m => m.pts);

  // ---- floor (transmission) holes; in seat mode the pattern lives on the tilted seat ----
  const fHoles = floorHoles(P);
  if (seat.active && !seat.frame && seat.theta) fHoles.forEach(h => { h.x = seat.toVeh(h.x, T)[0]; });
  // ---- choose the meshing frame ----
  const F = seat.frame ? seat : null;
  const toM = F ? (x, z) => F.toSeat(x, z) : (x, z) => [x, z];
  let Aholes = bolts.map(b => orient(circlePts(b.x, b.z, b.r, 40), -1))
    .concat(tHoles.map(h => orient(circlePts(h.x, h.z, h.r, 40), -1)));
  const thruRH = rh.holes.filter(h => h.thru), blindRH = rh.holes.filter(h => !h.thru);
  Aholes = Aholes.concat(thruRH.map(h => orient(circlePts(h.x, h.z, h.r, 40), -1)));
  const mapPts = pts => F ? pts.map(p => toM(p[0], p[1])) : pts;
  const AouterM = mapPts(Aouter);
  const AholesM = Aholes.map(mapPts);
  // plan in the mesh frame (x shifted at the reference height of each feature)
  let planM = plan;
  if (F) {
    const zmidAt = x => { const r = polyZRange(Aouter, Math.max(xmin, Math.min(xmax, x))); return isFinite(r[0]) ? (r[0] + r[1]) / 2 : T / 2; };
    planM = planMeta.map((m, i) => {
      const pts = m.pts; void i;
      return pts.map(p => [toM(p[0], m.zref === "mid" ? zmidAt(p[0]) : m.zref)[0], p[1]]);
    });
  }
  let zminM = Infinity, zmaxM = -Infinity; AouterM.forEach(p => { zminM = Math.min(zminM, p[1]); zmaxM = Math.max(zmaxM, p[1]); });

  // ---- z-levels ----
  const bset = new Set();
  const step = Math.max(0.05, P.stepZ);
  const useGrid = !!F || belly.active || !!match;
  if (!useGrid) {
    fHoles.forEach(h => {
      if (!h.csk) return;
      if (h.csk.type === "cb") { bset.add(+h.csk.depth.toFixed(6)); return; }
      const n = Math.max(1, Math.ceil(h.csk.depth / step - 1e-9));
      for (let k = 1; k <= n; k++) bset.add(+(h.csk.depth * k / n).toFixed(6));
    });
  } else {
    fHoles.forEach(h => { // belly height along the (tilted) hole axis, in seat coords
      let t;
      if (F) { let x = F.toVeh(h.x, T)[0], zb = bellyAt(x); t = F.toSeat(x, zb)[1]; for (let k = 0; k < 3; k++) { x = F.toVeh(h.x, t)[0]; zb = bellyAt(x); t = F.toSeat(x, zb)[1]; } }
      else t = bellyAt(h.x);
      if (!isFinite(t)) t = 0;
      h.zb = t;
      if (!h.csk) return;
      if (h.csk.type === "cb") { bset.add(+(t + h.csk.depth).toFixed(6)); return; }
      for (let k = Math.floor(t / step); k * step < t + h.csk.depth - 1e-9; k++) if (k * step > t + 1e-9) bset.add(+(k * step).toFixed(6));
      bset.add(+(t + h.csk.depth).toFixed(6));
    });
  }
  if (tower) {
    bset.add(T);
    if (tower.f > 0.01) { const n = Math.max(1, Math.ceil(tower.f / step - 1e-9)); for (let k = 1; k <= n; k++) bset.add(+(T + tower.f * k / n).toFixed(6)); }
  }
  let bounds = [...bset].filter(z => z > (useGrid ? zminM : 0) + 1e-6 && z < (F ? zmaxM : zmax) - 1e-6).sort((a, b) => a - b);
  { // a level exactly tangent to a hole top/bottom (local z extremum) makes zero-height cells: nudge that level
    const ext = [];
    const scan = p => { for (let i = 0, n = p.length; i < n; i++) { const a = p[(i + n - 1) % n][1], b = p[i][1], c = p[(i + 1) % n][1]; if ((b > a && b > c) || (b < a && b < c)) ext.push(b); } };
    [AouterM].concat(AholesM).forEach(scan);
    rh.holes.filter(h => !h.thru || h.nut).forEach(h => { scan(mapPts(circlePts(h.x, h.z, h.r, 40))); if (h.nut) scan(mapPts(nutHex(h, P))); });
    if (ext.length) bounds = bounds.map(L => { let v = L; for (let k = 0; k < 4 && ext.some(z => Math.abs(z - v) < 1e-7); k++) v += 2e-5; return v; });
  }
  const snapZ = !!(kA.pts.length || kB.pts.length || match || belly.active || F);
  const hasTopExtra = (kA.pts.length || kB.pts.length || (match && match.top)) ? true : false;

  // hole polygons with uniform-x sampling shared across all levels of the same hole
  const holePolyCache = new Map();
  function holePoly(h, r) {
    const key = h.i + ":" + r.toFixed(6); if (holePolyCache.has(key)) return holePolyCache.get(key);
    if (h.hl > 0 && h.uy) { // v0.3: slot along another axis
      let p;
      if (h.ux === 0) { // across (Y): uniform-x sampling like the fore-aft slot, straight sides at x = cx +- r
        const Rm = h.csk ? Math.max(h.r, h.csk.R) : h.r, dx = (2 * Rm) / 24, xs = [h.x - r];
        for (let j = Math.floor(r / dx + 1e-9); j >= 1; j--) { const u = j * dx; if (u < r - 1e-7) xs.push(h.x - u); }
        xs.push(h.x); for (let j = 1; j * dx < r - 1e-7; j++) xs.push(h.x + j * dx); xs.push(h.x + r);
        const hh = x => Math.sqrt(Math.max(0, r * r - (x - h.x) * (x - h.x)));
        p = xs.map(x => [x, h.y + h.hl + hh(x)]).concat(xs.slice().reverse().map(x => [x, h.y - h.hl - hh(x)]));
      } else { // any other angle: two semicircles joined by straight edges
        const a = Math.atan2(h.uy, h.ux), N = 20; p = [];
        for (let k = 0; k <= N; k++) { const t = a - Math.PI / 2 + Math.PI * k / N; p.push([h.x + h.hl * h.ux + r * Math.cos(t), h.y + h.hl * h.uy + r * Math.sin(t)]); }
        for (let k = 0; k <= N; k++) { const t = a + Math.PI / 2 + Math.PI * k / N; p.push([h.x - h.hl * h.ux + r * Math.cos(t), h.y - h.hl * h.uy + r * Math.sin(t)]); }
      }
      p = orient(p, -1); holePolyCache.set(key, p); return p;
    }
    const Rm = h.csk ? Math.max(h.r, h.csk.R) : h.r, dx = (2 * Rm) / 24;
    const xs = [];
    for (let j = Math.floor(r / dx + 1e-9); j >= 0; j--) { const u = j * dx; if (u < r - 1e-7) xs.push(h.x - h.hl - u); }
    xs.unshift(h.x - h.hl - r);
    const right = [];
    for (let j = 0; j * dx < r - 1e-7; j++) right.push(h.x + h.hl + j * dx);
    right.push(h.x + h.hl + r);
    const all = xs.concat(right);
    const hh = x => { const u = Math.abs(x - h.x); return u <= h.hl ? r : Math.sqrt(Math.max(0, r * r - (u - h.hl) * (u - h.hl))); };
    const top = all.map(x => [x, h.y + hh(x)]), bot = all.slice(1, -1).reverse().map(x => [x, h.y - hh(x)]);
    const p = orient(top.concat(bot), -1);
    holePolyCache.set(key, p); return p;
  }
  const levels = [];
  for (let k = 0; k <= bounds.length; k++) {
    const lo = k === 0 ? -1e9 : bounds[k - 1], hi = k === bounds.length ? 1e9 : bounds[k];
    const zm = k === 0 ? (bounds.length ? (useGrid ? bounds[0] - 1e-3 : bounds[0] / 2) : T / 2) : (k === bounds.length ? (lo + 1e-3) : (lo + hi) / 2);
    let polys = [];
    if (zm < T || (!tower && F)) {
      polys = planM.slice();
      fHoles.forEach(h => polys.push(holePoly(h, holeRadiusAt(h, zm))));
    } else if (tower) {
      const u = zm - T, f = tower.f;
      const e = (f > 0.01 && u < f) ? f - Math.sqrt(Math.max(0, f * f - (f - u) * (f - u))) : 0;
      const ey0 = Math.max(-W / 2, tower.y0 - e), ey1 = Math.min(W / 2, tower.y1 + e);
      const fp = orient([[tower.tx0 - f - 0.5, ey0], [tower.tx1 + f + 0.5, ey0], [tower.tx1 + f + 0.5, ey1], [tower.tx0 - f - 0.5, ey1]], 1);
      if (!hasTopExtra) polys = [fp];
      else polys = planM.concat([orient([[tower.tx0 - f - 0.5, -W / 2 - 2], [tower.tx1 + f + 0.5, -W / 2 - 2], [tower.tx1 + f + 0.5, W / 2 + 2], [tower.tx0 - f - 0.5, W / 2 + 2]], -1), fp]);
    } else polys = planM.slice();
    levels.push({ lo, hi, zm, polys });
  }
  // insert level-line crossings as vertices of A polygons
  function splitAtLevels(pts) {
    if (bounds.length && snapZ) pts = pts.map(p => { for (const L of bounds) if (p[1] !== L && Math.abs(p[1] - L) < 1e-7) return [p[0], L]; return p; });
    const o = [];
    for (let i = 0, n = pts.length; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n]; o.push(p);
      if (Math.abs(q[1] - p[1]) < 1e-12) continue;
      const lo = Math.min(p[1], q[1]), hi = Math.max(p[1], q[1]);
      const cr = bounds.filter(L => L > lo + 1e-9 && L < hi - 1e-9);
      if (q[1] < p[1]) cr.reverse();
      cr.forEach(L => { const t = (L - p[1]) / (q[1] - p[1]); o.push([p[0] + t * (q[0] - p[0]), L]); });
    }
    return o;
  }
  const Apolys = [splitAtLevels(AouterM)].concat(AholesM.map(splitAtLevels));
  // ---- y-bands for blind rail-side holes ----
  let bands = null;
  const fAt = (x, sy) => faceAt(Math.max(xmin, Math.min(xmax, x)), sy);
  const blind = blindRH.flatMap(h => {
    const sides = h.side === "both" ? [1, -1] : h.side === "-Y" ? [-1] : [1];
    return sides.map(sy => ({ h, sy, plane: sy * (fAt(h.x, sy) - h.depth), poly: splitAtLevels(mapPts(orient(circlePts(h.x, h.z, h.r, 40), -1))) }));
  }).concat(thruRH.filter(h => h.nut).map(h => {
    return { h, sy: h.nut, nut: true, plane: h.nut * (fAt(h.x, h.nut) - P.rhNutDepth), poly: splitAtLevels(mapPts(orient(nutHex(h, P), -1))) };
  }));
  if (blind.length) {
    const planes = [...new Set(blind.map(b => +b.plane.toFixed(9)))].sort((a, b) => a - b);
    const edges = [-Infinity].concat(planes, [Infinity]);
    bands = [];
    for (let j = 0; j < edges.length - 1; j++) {
      const y0 = edges[j], y1 = edges[j + 1], yc = !isFinite(y0) ? y1 - 1 : !isFinite(y1) ? y0 + 1 : (y0 + y1) / 2;
      const polys = Apolys.concat(blind.filter(b => b.sy > 0 ? yc > b.plane : yc < b.plane).map(b => b.poly));
      bands.push({ y0, y1, polys });
    }
  }
  return { L, W, T, xe, xmin, xmax, zmax, EA, EB, chA, chB, Aouter, Apolys, plan, planM, pockets, bolts, tower, tHoles, fHoles, bounds, levels,
    bands, seat, belly, ref, frame: F, selfX, railHoles: rh.holes, railErrors: rh.errors, blind, faceAt, tapered, match, matchErrors: match ? match.errors : (P.matchOn ? parseMatch(P.matchTable).errors : []), warns, bellyAt };
}

/* ---------- slab mesher ---------- */
function makeEdgePoly(pts, snap) {
  const p = pts.map(q => [snap(q[0]), q[1]]);
  const edges = []; let x0 = Infinity, x1 = -Infinity;
  for (let i = 0, n = p.length; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]);
    if (a[0] === b[0]) continue;
    if (a[0] < b[0]) edges.push({ xa: a[0], xb: b[0], ya: a[1], yb: b[1], w: 1 });
    else edges.push({ xa: b[0], xb: a[0], ya: b[1], yb: a[1], w: -1 });
  }
  return { edges, x0, x1 };
}
function evE(e, x) { if (x === e.xa) return e.ya; if (x === e.xb) return e.yb; return e.ya + (e.yb - e.ya) * (x - e.xa) / (e.xb - e.xa); }
function evF(f, x) { return f.c !== undefined ? f.c : evE(f.e, x); }
function sliceSet(polys, xa, xb) {
  const xm = (xa + xb) / 2, cr = [];
  for (const P of polys) { if (P.x1 < xm || P.x0 > xm) continue; for (const e of P.edges) if (e.xa <= xa && e.xb >= xb) cr.push(e); }
  cr.sort((a, b) => evE(a, xm) - evE(b, xm));
  const out = []; let w = 0, lo = null;
  for (const e of cr) { const nw = w + e.w; if (w <= 0 && nw > 0) lo = e; else if (w > 0 && nw <= 0) out.push([lo, e]); w = nw; }
  return out;
}
function sameInts(a, b) { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i][0] !== b[i][0] || a[i][1] !== b[i][1]) return false; return true; }

function meshModel(M) {
  // gather & cluster x breakpoints
  const bandsIn = M.bands || [{ y0: -Infinity, y1: Infinity, polys: M.Apolys }];
  const uniqA = new Set(); bandsIn.forEach(b => b.polys.forEach(p => uniqA.add(p)));
  const raw = [];
  uniqA.forEach(p => p.forEach(q => raw.push(q[0])));
  const uniqLevelPolys = new Set(); M.levels.forEach(l => l.polys.forEach(p => uniqLevelPolys.add(p)));
  uniqLevelPolys.forEach(p => p.forEach(q => raw.push(q[0])));
  // x of every crossing between edges of different polygons (overlapping features stay watertight)
  const crossX = polys => {
    const bb = polys.map(p => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity; p.forEach(q => { a = Math.min(a, q[0]); b = Math.max(b, q[0]); c = Math.min(c, q[1]); d = Math.max(d, q[1]); }); return [a, b, c, d]; });
    for (let i = 0; i < polys.length; i++) for (let j = i + 1; j < polys.length; j++) {
      const A0 = bb[i], B0 = bb[j]; if (A0[1] < B0[0] || B0[1] < A0[0] || A0[3] < B0[2] || B0[3] < A0[2]) continue;
      const P1 = polys[i], P2 = polys[j];
      for (let a = 0; a < P1.length; a++) {
        const p = P1[a], q = P1[(a + 1) % P1.length];
        if (Math.max(p[0], q[0]) < B0[0] || Math.min(p[0], q[0]) > B0[1] || Math.max(p[1], q[1]) < B0[2] || Math.min(p[1], q[1]) > B0[3]) continue;
        for (let b = 0; b < P2.length; b++) {
          const r = P2[b], t = P2[(b + 1) % P2.length];
          const d = (q[0] - p[0]) * (t[1] - r[1]) - (q[1] - p[1]) * (t[0] - r[0]); if (Math.abs(d) < 1e-15) continue;
          const u = ((r[0] - p[0]) * (t[1] - r[1]) - (r[1] - p[1]) * (t[0] - r[0])) / d, v = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
          if (u > 1e-9 && u < 1 - 1e-9 && v > 1e-9 && v < 1 - 1e-9) raw.push(p[0] + u * (q[0] - p[0]));
        }
      }
    }
  };
  crossX([...uniqA]); crossX([...uniqLevelPolys]);
  const planes = bandsIn.slice(1).map(b => b.y0);
  if (planes.length) uniqLevelPolys.forEach(p => { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; for (const yb of planes) if ((a[1] - yb) * (b[1] - yb) < 0) raw.push(a[0] + (yb - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); } });
  raw.sort((a, b) => a - b);
  const reps = [], map = new Map(); let cur = null;
  for (const x of raw) { if (cur === null || x - cur.last > XTOL) { cur = { rep: x, last: x }; reps.push(x); } else cur.last = x; map.set(x, cur.rep); }
  const snap = x => map.has(x) ? map.get(x) : x;
  const Aobj = new Map(); uniqA.forEach(p => Aobj.set(p, makeEdgePoly(p, snap)));
  const BANDS = bandsIn.map(b => ({ y0: b.y0, y1: b.y1, A: b.polys.map(p => Aobj.get(p)), cLo: { c: b.y0 }, cHi: { c: b.y1 } }));
  const multi = BANDS.length > 1;
  const wrap = v => v.c !== undefined ? v : { e: v };
  const valAt = (v, x) => v.c !== undefined ? v.c : evE(v, x);
  const polyObj = new Map(); uniqLevelPolys.forEach(p => polyObj.set(p, makeEdgePoly(p, snap)));
  const LV = M.levels.map(l => ({ lo: l.lo, hi: l.hi, polys: l.polys.map(p => polyObj.get(p)) }));
  const bounds = M.bounds;
  const levelOf = z => { let k = 0; while (k < bounds.length && z >= bounds[k]) k++; return k; };
  const X = reps, ns = X.length - 1;
  const slabs = new Array(Math.max(0, ns));
  // ---- per slab: maximal cells (for x-face rects), y-face runs, z-faces, band-plane faces ----
  for (let s = 0; s < ns; s++) {
    const xa = X[s], xb = X[s + 1], xm = (xa + xb) / 2;
    const cells = [], yruns = [], zfaces = [], bfaces = [];
    const lvCache = new Map();
    const yInts = k => { if (!lvCache.has(k)) lvCache.set(k, sliceSet(LV[k].polys, xa, xb)); return lvCache.get(k); };
    const touch = BANDS.map(() => ({ lo: [], hi: [] }));
    BANDS.forEach((band, bi) => {
      const clip = yi => { const o = []; for (const [lo, hi] of yi) { const vl = evE(lo, xm), vh = evE(hi, xm); if (vh <= band.y0 || vl >= band.y1) continue; o.push([vl > band.y0 ? lo : band.cLo, vh < band.y1 ? hi : band.cHi]); } return o; };
      for (const [eLo, eHi] of sliceSet(band.A, xa, xb)) {
        const zl = evE(eLo, xm), zh = evE(eHi, xm);
        const fs = [{ e: eLo }];
        for (const L of bounds) if (L > zl && L < zh) fs.push({ c: L });
        fs.push({ e: eHi });
        const subs = [];
        for (let i = 0; i < fs.length - 1; i++) {
          const k = levelOf((evF(fs[i], xm) + evF(fs[i + 1], xm)) / 2), yi = yInts(k), last = subs[subs.length - 1];
          if (last && sameInts(last.yi, yi)) last.zt = fs[i + 1]; else subs.push({ zb: fs[i], zt: fs[i + 1], yi });
        }
        if (multi) subs.forEach(sb => { sb.yi = clip(sb.yi); });
        // maximal cells per (lo,hi) pair and y-face runs per (edge,side) across consecutive subs
        let openC = new Map(), openR = new Map();
        subs.forEach(sb => {
          const nC = new Map(), nR = new Map();
          sb.yi.forEach(([lo, hi]) => {
            let c = openC.get(lo); if (c && c.hiE === hi) { c.zt = sb.zt; } else { c = { zb: sb.zb, zt: sb.zt, ylo: wrap(lo), yhi: wrap(hi), loE: lo, hiE: hi }; cells.push(c); if (hi === band.cHi) touch[bi].hi.push(c); if (lo === band.cLo) touch[bi].lo.push(c); } nC.set(lo, c);
            for (const [e, sg] of [[lo, -1], [hi, 1]]) {
              if (e.c !== undefined) continue;
              const key = e; let r = openR.get(key);
              if (r && r.sg === sg) r.zt = sb.zt; else { r = { f: { e }, sg, zb: sb.zb, zt: sb.zt }; yruns.push(r); }
              nR.set(key, r);
            }
          });
          openC = nC; openR = nR;
        });
        subs[0].yi.forEach(([lo, hi]) => zfaces.push({ zf: subs[0].zb, ylo: wrap(lo), yhi: wrap(hi), up: false }));
        const ls = subs[subs.length - 1];
        ls.yi.forEach(([lo, hi]) => zfaces.push({ zf: ls.zt, ylo: wrap(lo), yhi: wrap(hi), up: true }));
        for (let i = 0; i < subs.length - 1; i++) {
          const ev = [];
          subs[i].yi.forEach(([a, b]) => { ev.push({ e: a, v: valAt(a, xm), t: 0 }); ev.push({ e: b, v: valAt(b, xm), t: 0 }); });
          subs[i + 1].yi.forEach(([a, b]) => { ev.push({ e: a, v: valAt(a, xm), t: 1 }); ev.push({ e: b, v: valAt(b, xm), t: 1 }); });
          ev.sort((p, q) => p.v - q.v);
          let inL = false, inH = false;
          for (let j = 0; j < ev.length; j++) {
            if (ev[j].t === 0) inL = !inL; else inH = !inH;
            if (j + 1 < ev.length && inL !== inH && ev[j + 1].v - ev[j].v > 1e-12)
              zfaces.push({ zf: subs[i].zt, ylo: wrap(ev[j].e), yhi: wrap(ev[j + 1].e), up: inL });
          }
        }
      }
    });
    for (let bi = 0; bi < BANDS.length - 1; bi++) { // faces on band planes: symmetric difference of the two sides
      const yb = BANDS[bi].y1, ev = [];
      touch[bi].hi.forEach(c => { ev.push({ f: c.zb, v: evF(c.zb, xm), t: 0 }); ev.push({ f: c.zt, v: evF(c.zt, xm), t: 0 }); });
      touch[bi + 1].lo.forEach(c => { ev.push({ f: c.zb, v: evF(c.zb, xm), t: 1 }); ev.push({ f: c.zt, v: evF(c.zt, xm), t: 1 }); });
      ev.sort((p, q) => p.v - q.v);
      let inL = false, inR = false;
      for (let j = 0; j < ev.length; j++) {
        if (ev[j].t === 0) inL = !inL; else inR = !inR;
        if (j + 1 < ev.length && inL !== inR && ev[j + 1].v - ev[j].v > 1e-12) bfaces.push({ y: yb, zlo: ev[j].f, zhi: ev[j + 1].f, sg: inL ? 1 : -1 });
      }
    }
    slabs[s] = { xa, xb, cells, yruns, zfaces, bfaces };
  }
  const tri = [];
  const push = (a, b, c, ax, sg) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    if (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) < 1e-14) return;
    if (n[ax] * sg >= 0) tri.push(a, b, c); else tri.push(a, c, b);
  };
  // ---- per breakpoint plane: x-faces + vertex registry on every line of that plane ----
  const VL = new Array(X.length), HL = new Array(X.length); // vertical lines (key y -> z params), horizontal (key z -> y params)
  const rectsOf = (s, x) => (s < 0 || s >= ns) ? [] : slabs[s].cells.map(c => [evF(c.ylo, x), evF(c.yhi, x), evF(c.zb, x), evF(c.zt, x)]);
  const uniq = arr => { arr.sort((a, b) => a - b); const o = []; for (const v of arr) if (!o.length || v - o[o.length - 1] > 1e-12) o.push(v); return o; };
  for (let i = 0; i < X.length; i++) {
    const x = X[i], vl = new Map(), hl = new Map(); VL[i] = vl; HL[i] = hl;
    const reg = (y, z) => { let a = vl.get(y); if (!a) vl.set(y, a = []); a.push(z); let b = hl.get(z); if (!b) hl.set(z, b = []); b.push(y); };
    for (const s of [i - 1, i]) {
      if (s < 0 || s >= ns) continue;
      for (const r of slabs[s].yruns) { const y = evF(r.f, x); reg(y, evF(r.zb, x)); reg(y, evF(r.zt, x)); }
      for (const f of slabs[s].zfaces) { const z = evF(f.zf, x); reg(evF(f.ylo, x), z); reg(evF(f.yhi, x), z); }
      for (const f of slabs[s].bfaces) { reg(f.y, evF(f.zlo, x)); reg(f.y, evF(f.zhi, x)); }
    }
    const Lr = rectsOf(i - 1, x), Rr = rectsOf(i, x);
    if (Lr.length === Rr.length) {
      const cmp = (p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2] || p[3] - q[3];
      Lr.sort(cmp); Rr.sort(cmp); let same = true;
      for (let k = 0; k < Lr.length && same; k++) for (let j = 0; j < 4; j++) if (Lr[k][j] !== Rr[k][j]) { same = false; break; }
      if (same) continue;
    }
    const ys = [], zs = []; Lr.concat(Rr).forEach(r => { ys.push(r[0], r[1]); zs.push(r[2], r[3]); });
    const Y = uniq(ys), Z = uniq(zs);
    const inside = (rs, y, z) => rs.some(r => y > r[0] && y < r[1] && z > r[2] && z < r[3]);
    for (let a = 0; a < Y.length - 1; a++) for (let b = 0; b < Z.length - 1; b++) {
      const yc = (Y[a] + Y[a + 1]) / 2, zc = (Z[b] + Z[b + 1]) / 2, l = inside(Lr, yc, zc), r = inside(Rr, yc, zc);
      if (l === r) continue;
      reg(Y[a], Z[b]); reg(Y[a + 1], Z[b]); reg(Y[a + 1], Z[b + 1]); reg(Y[a], Z[b + 1]);
      const p00 = [x, Y[a], Z[b]], p10 = [x, Y[a + 1], Z[b]], p11 = [x, Y[a + 1], Z[b + 1]], p01 = [x, Y[a], Z[b + 1]];
      push(p00, p10, p11, 0, l ? 1 : -1); push(p00, p11, p01, 0, l ? 1 : -1);
    }
  }
  const sortedLine = (lineMap, key) => { let a = lineMap.get(key); if (!a) return null; if (!a.sorted) { a = uniq(a); a.sorted = true; lineMap.set(key, a); } return a; };
  const chain = (lineMap, key, lo, hi) => {
    const o = [lo], v = sortedLine(lineMap, key);
    if (v) { let a = 0, b = v.length; while (a < b) { const m = (a + b) >> 1; if (v[m] <= lo + 1e-12) a = m + 1; else b = m; } for (let i = a; i < v.length && v[i] < hi - 1e-12; i++) o.push(v[i]); }
    if (hi > lo + 1e-12) o.push(hi); return o;
  };
  const zipper = (A0, B0, ax, sg) => {
    let i = 0, j = 0; const m = A0.length - 1, n = B0.length - 1;
    while (i < m || j < n) {
      if (i === m) { push(A0[i], B0[j], B0[j + 1], ax, sg); j++; }
      else if (j === n) { push(A0[i], B0[j], A0[i + 1], ax, sg); i++; }
      else if ((i + 1) / m <= (j + 1) / n) { push(A0[i], B0[j], A0[i + 1], ax, sg); i++; }
      else { push(A0[i], B0[j], B0[j + 1], ax, sg); j++; }
    }
  };
  for (let s = 0; s < ns; s++) {
    const { xa, xb, yruns, zfaces, bfaces } = slabs[s];
    for (const f of bfaces) zipper(chain(VL[s], f.y, evF(f.zlo, xa), evF(f.zhi, xa)).map(z => [xa, f.y, z]), chain(VL[s + 1], f.y, evF(f.zlo, xb), evF(f.zhi, xb)).map(z => [xb, f.y, z]), 1, f.sg);
    for (const r of yruns) {
      const ya = evF(r.f, xa), yb = evF(r.f, xb);
      zipper(chain(VL[s], ya, evF(r.zb, xa), evF(r.zt, xa)).map(z => [xa, ya, z]), chain(VL[s + 1], yb, evF(r.zb, xb), evF(r.zt, xb)).map(z => [xb, yb, z]), 1, r.sg);
    }
    for (const f of zfaces) {
      const za = evF(f.zf, xa), zb = evF(f.zf, xb);
      zipper(chain(HL[s], za, evF(f.ylo, xa), evF(f.yhi, xa)).map(y => [xa, y, za]), chain(HL[s + 1], zb, evF(f.ylo, xb), evF(f.yhi, xb)).map(y => [xb, y, zb]), 2, f.up ? 1 : -1);
    }
  }
  // weld + drop degenerate
  const vid = new Map(), verts = [], idx = [];
  for (let t = 0; t < tri.length; t += 3) {
    const ids = [];
    for (let k = 0; k < 3; k++) {
      const p = tri[t + k], k1 = Math.round(p[0] * 1e4) * 33554432 + Math.round(p[1] * 1e4), k2 = Math.round(p[2] * 1e4);
      let inner = vid.get(k1); if (!inner) vid.set(k1, inner = new Map());
      let id = inner.get(k2); if (id === undefined) { id = verts.length; inner.set(k2, id); verts.push(p); } ids.push(id);
    }
    if (ids[0] === ids[1] || ids[1] === ids[2] || ids[0] === ids[2]) continue;
    idx.push(ids[0], ids[1], ids[2]);
  }
  const pos = new Float32Array(idx.length * 3);
  for (let i = 0; i < idx.length; i++) { const p = verts[idx[i]]; pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2]; }
  return { pos, verts, idx };
}


/* ---------- relevance (grey-out rules; pure; each "unused" rule is proven by a mesh diff sweep) ---------- */
const END_KEYS = ["Style","RampH","RampAng","NoseR","NoseX","NoseZ","Tongue","TongueD","TongueL","BoltOn","BoltX","BoltZ","PockOn","PockY","PockW","PockD","LeadOut","LeadIn",
  "PockAngOut","PockAngIn","PockAngSame","PockFlareFrom","PockFlareLen","PockFlareR",
  "BendR","TipR","TopKickH","TopKickAng","TopKickR","SideIn","SideRun","SideR","SideAsym"];
function relevanceOf(P) {
  const R = {}, un = (id, why) => { if (!R[id]) R[id] = { why, kind: "unused" }; }, lk = (id, why) => { R[id] = { why, kind: "lock" }; };
  const shell = P.skidBody === "shell"; // v0.68.0
  if (shell) { BLOCK_ONLY.forEach(id => lk(id, "Only shapes the Block skid. The shell skid has this built in.")); un("stepZ", "The shell skid's cones are true cones."); }
  else SHELL_KEYS.forEach(id => un(id, "Only used by the shell skid."));
  if (shell && !P.shPlate) un("shPlateT", "There is no transmission plate.");
  if (P.bSame && !shell) END_KEYS.forEach(k => lk("b" + k, "End B mirrors End A while \u201cSame as End A\u201d is on."));
  ["a", "b"].forEach(e => {
    if (e === "b" && P.bSame) return;
    const st = P[e + "Style"];
    if (st !== "ramp") un(e + "RampH", "Ramp height only applies to the Ramp edge (the bullnose ramp is tangent to the nose).");
    if (st === "square") un(e + "RampAng", "A square end has no ramp.");
    if (st !== "nose") ["NoseR", "NoseX", "NoseZ"].forEach(k => un(e + k, "Only used by the Ramp + bullnose edge."));
    if (!P[e + "Tongue"]) ["TongueD", "TongueL"].forEach(k => un(e + k, "Rail-corner relief is off."));
    if (!P[e + "BoltOn"]) ["BoltX", "BoltZ"].forEach(k => un(e + k, "This end has no bolt hole."));
    if (!P[e + "PockOn"]) ["PockY", "PockW", "PockD", "LeadOut", "LeadIn", "PockAngOut", "PockAngIn", "PockAngSame", "PockFlareFrom", "PockFlareLen", "PockFlareR"].forEach(k => un(e + k, "This end has no link pockets."));
    else {
      const aO = P[e + "PockAngOut"] > 0, aI = (P[e + "PockAngSame"] ? P[e + "PockAngOut"] : P[e + "PockAngIn"]) > 0;
      if (P[e + "PockAngSame"]) un(e + "PockAngIn", "Follows the outboard angle while \u201cBoth walls the same angle\u201d is on.");
      if (aO) un(e + "LeadOut", "Replaced by the outboard wall angle.");
      if (aI) un(e + "LeadIn", "Replaced by the inboard wall angle.");
      if (!aO && !aI) ["PockFlareFrom", "PockFlareLen", "PockFlareR"].forEach(k => un(e + k, "Both wall angles are 0 (straight pocket walls)."));
      else if (P[e + "PockFlareFrom"] !== "custom") un(e + "PockFlareLen", "Only used when the flare starts at a custom length.");
    }
  });
  // v0.2: curves, rail holes, seat / belly tilt, rail-point match
  const pm = P.matchOn ? parseMatch(P.matchTable) : null, mOK = pm && pm.rows.length >= 2, mSide = mOK ? matchSide(P) : null;
  const isMatched = sx => mOK && (mSide === 0 || mSide === sx);
  ["a", "b"].forEach(e => {
    if (e === "b" && P.bSame) return;
    const users = e === "a" ? (P.bSame ? [1, -1] : [1]) : [-1];
    if (users.every(isMatched)) ["Style", "RampH", "RampAng", "NoseR", "NoseX", "NoseZ", "BendR", "TipR", "TopKickH", "TopKickAng", "TopKickR"].forEach(k => un(e + k, "This end is shaped from the rail points."));
    if (P[e + "Style"] !== "ramp" || !(P[e + "RampH"] > 0.01)) ["BendR", "TipR"].forEach(k => un(e + k, "Bend radii only apply to the Ramp edge."));
    if (!(P[e + "TopKickH"] > 0)) ["TopKickAng", "TopKickR"].forEach(k => un(e + k, "Top rise height is 0."));
    if (!P[e + "SideIn"]) ["SideRun", "SideR", "SideAsym"].forEach(k => un(e + k, "Side inset is 0 (straight rail faces)."));
  });
  if (!P.rhOn) ["rhTable", "rhDepth", "rhOffX", "rhOffZ", "rhMirror", "rhNutAF", "rhNutDepth"].forEach(id => un(id, "Extra rail-side holes are off."));
  else if (!parseRailHoles(P.rhTable, P).holes.some(h => h.nut)) ["rhNutAF", "rhNutDepth"].forEach(id => un(id, "No line in the table asks for a nut trap."));
  if (!P.rhOn && !P.matchOn) un("railRef", "Nothing is measured from the rail (rail-side holes and rail points are off).");
  const seatIds = ["seatMode", "seatDA", "seatDB", "seatAng", "seatPivot", "seatPivotX", "seatHoleAxis"];
  if (P.towOn) seatIds.forEach(id => un(id, "The tower is on: use Rotate on the tower pattern to angle a sideways transmission."));
  else {
    if (P.seatMode !== "ends") ["seatDA", "seatDB"].forEach(id => un(id, "Only used in End-offsets mode."));
    if (P.seatMode !== "angle") un("seatAng", "Only used in Angle + pivot mode.");
    if (P.seatMode === "flat") ["seatPivot", "seatPivotX", "seatHoleAxis"].forEach(id => un(id, "The seat is flat."));
    if (P.seatPivot !== "custom") un("seatPivotX", "Only used when the pivot is Custom X.");
    if (!floorHoles(P).length) un("seatHoleAxis", "There are no transmission holes in the floor.");
  }
  if (P.bellyMode !== "ends") ["bellyDA", "bellyDB"].forEach(id => un(id, "Only used in End-offsets mode."));
  if (P.bellyMode !== "angle") ["bellyAng", "bellyPivot"].forEach(id => un(id, "Only used in Angle + pivot mode."));
  if (P.bellyMode !== "angle" || P.bellyPivot !== "custom") un("bellyPivotX", "Only used when the belly pivot is Custom X.");
  if (!P.matchOn) ["matchTable", "matchGapB", "matchGapT", "matchFit", "matchEnd"].forEach(id => un(id, "Rail-point matching is off."));
  else if (!(pm && pm.hasTop)) un("matchGapT", "The table has no z_top column.");
  if (!P.aBoltOn && (P.bSame || !P.bBoltOn)) un("boltD", "No rail/link bolt holes are switched on.");
  const pat = activePattern(P), floorOn = !!pat && (!P.towOn || P.floorPat);
  const floorIds = ["patX", "patY", "patHole", "patCsk", "patSlot", "patSlotAx", "patSlotAng", "cbDia", "cbDepth"];
  if (!pat) floorIds.concat(["patRot", "patMirL", "patMirF"]).forEach(id => un(id, P.patId === "custom" ? "The custom table has no valid holes yet." : "No transmission pattern is selected."));
  else if (!floorOn) floorIds.forEach(id => un(id, "The tower carries the pattern and \u201cKeep floor pattern\u201d is off."));
  if (P.patCsk !== "cbore") ["cbDia", "cbDepth"].forEach(id => un(id, "Only used when the belly recess is a counterbore."));
  if (P.patId !== "custom") un("patCustom", "Only used when the pattern is Custom table.");
  if (pat && pat.holes.length && pat.holes.every(h => h.sl !== undefined)) ["patSlot", "patSlotAx"].forEach(id => un(id, "Every hole in the custom table has its own slot."));
  if (!(P.patSlot > 0)) un("patSlotAx", "Slot travel is 0 (round holes).");
  if (R.patSlotAx || (P.patSlotAx !== "angle" && P.patSlotAx !== "plate")) un("patSlotAng", "Only used when the slot runs along a plate axis or an angle.");
  const fh = floorOn ? floorHoles(P) : [];
  if (!fh.some(h => h.csk && h.csk.type === "cone") && !(P.towOn && P.towFillet > 0)) un("stepZ", "Nothing is stepped: no cone countersink and no tower fillet.");
  if (!P.towOn) ["towSide", "towYin", "towT", "towX0", "towX1", "towH", "towPatX", "towPatZ", "towHoleD", "towFillet", "floorPat"].forEach(id => un(id, "The sideways tower is off."));
  else if (!pat) ["towPatX", "towPatZ", "towHoleD"].forEach(id => un(id, "No pattern to put on the tower."));
  return R;
}

/* ---------- top-level ---------- */
function buildMesh(P) {
  if (P.skidBody === "shell") return buildShell(P); // v0.68.0 (skid-shell.js)
  const M = buildModel(P), R = meshModel(M);
  if (M.frame) { // mesh was built square to the tilted seat: rotate back into the vehicle frame
    const F = M.frame;
    R.verts = R.verts.map(p => { const q = F.toVeh(p[0], p[2]); return [q[0], p[1], q[1]]; });
    for (let i = 0; i < R.pos.length; i += 3) { const q = F.toVeh(R.pos[i], R.pos[i + 2]); R.pos[i] = q[0]; R.pos[i + 2] = q[1]; }
  }
  return { M, pos: R.pos, verts: R.verts, idx: R.idx };
}

function meshStats(R) {
  const v = R.verts, I = R.idx; let vol = 0;
  for (let t = 0; t < I.length; t += 3) { const a = v[I[t]], b = v[I[t + 1]], c = v[I[t + 2]];
    vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; }
  // connected components (union-find over shared vertices)
  const par = new Int32Array(v.length).map((_, i) => i);
  const f = i => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  for (let t = 0; t < I.length; t += 3) { const a = f(I[t]); par[f(I[t + 1])] = a; par[f(I[t + 2])] = a; }
  const roots = new Set(); for (let t = 0; t < I.length; t += 3) roots.add(f(I[t]));
  return { vol, tris: I.length / 3, parts: roots.size };
}
function manifoldCheck(R) { // every directed edge must have exactly one opposite partner
  const I = R.idx, m = new Map(); let bad = 0;
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1) % 3]; const key = a + ">" + b; m.set(key, (m.get(key) || 0) + 1); }
  for (const [k, n] of m) { const [a, b] = k.split(">"); const o = m.get(b + ">" + a) || 0; if (n !== 1 || o !== 1) bad++; }
  return { badEdges: bad, edges: m.size };
}

/* ---------- measurements & checks (pure) ---------- */
function measure(P, M, st) {
  if (M.shell) return measureShell(P, M, st); // v0.68.0
  const fT = v => String(+(+v).toFixed(2)); // v0.30.0: the core runs headless too (no page fT there)
  const lw = Math.max(0.2, P.lineW), minWall = Math.max(1.6, 4 * lw), minLand = 2 * lw;
  const out = { minBoltWall: Infinity, minBoltWho: null, minLand: Infinity, minLandWho: null, minThick: Infinity, minThickX: 0, joins: [], issues: [] };
  const issue = (lvl, msg, id, pr) => out.issues.push({ lvl, msg, id, pr: pr || 5 });
  const F = M.frame, toM = F ? (x, z) => F.toSeat(x, z) : (x, z) => [x, z];
  const seatId = P.seatMode === "angle" ? "seatAng" : P.seatMode === "ends" ? "seatDA" : P.bellyMode === "angle" ? "bellyAng" : P.bellyMode === "ends" ? "bellyDA" : "thkZ";
  // wall round each Y-direction hole (bolts, tower holes, rail-side holes, nut traps) vs the A outline and other Y holes
  const outer = M.Aouter;
  const distOuter = (x, z) => { let d = Infinity; for (let i = 0; i < outer.length; i++) { const a = outer[i], b = outer[(i + 1) % outer.length]; d = Math.min(d, segDist(a[0], a[1], b[0], b[1], x, z)); } return d; };
  const rhId = "rhTable";
  const yHoles = M.bolts.map(b => ({ x: b.x, z: b.z, r: b.r, who: "End " + b.end + " bolt", id: (b.end === "A" || P.bSame) ? "aBoltZ" : "bBoltZ" }))
    .concat(M.tHoles.map((h, i) => ({ x: h.x, z: h.z, r: h.r, who: "tower hole " + (i + 1), id: "towPatZ" })))
    .concat((M.railHoles || []).map((h, i) => ({ x: h.x, z: h.z, r: h.r, who: "rail hole R" + (i + 1), id: rhId })))
    .concat((M.railHoles || []).filter(h => h.nut).map(h => ({ x: h.x, z: h.z, r: P.rhNutAF / 2, hex: nutHex(h, P), who: "nut trap at x " + h.x.toFixed(1), id: rhId })));
  void distOuter;
  yHoles.forEach(h => {
    const w = yHoleWall(h, outer, yHoles.filter(g => !(g.x === h.x && g.z === h.z && (g.hex || h.hex))));
    if (w < out.minBoltWall) { out.minBoltWall = w; out.minBoltWho = h; }
  });
  // thickness over the plate (E2 / E3 can make it too thin)
  for (let x = -M.xe + 0.5; x < M.xe - 0.49; x += 0.5) { const r = polyZRange(outer, x); if (isFinite(r[0]) && r[1] - r[0] < out.minThick) { out.minThick = r[1] - r[0]; out.minThickX = x; } }
  // vertical (floor) holes, checked in the mesh frame (square to the seat when tilted)
  const planPolys = M.planM || M.plan;
  const planEdges = []; planPolys.forEach(p => { for (let i = 0; i < p.length; i++) planEdges.push([p[i], p[(i + 1) % p.length]]); });
  const fh = M.fHoles;
  const yFeat = M.bolts.map(b => ({ x: b.x, z: b.z, r: b.r, y0: -Infinity, y1: Infinity, who: `End ${b.end} link/rail bolt` }))
    .concat((M.railHoles || []).filter(h => h.thru).map((h, i) => ({ x: h.x, z: h.z, r: h.r, y0: -Infinity, y1: Infinity, who: "rail hole at x " + h.x.toFixed(1) })))
    .concat((M.blind || []).map(b => ({ x: b.h.x, z: b.h.z, r: b.nut ? P.rhNutAF / Math.sqrt(3) : b.h.r, y0: b.sy > 0 ? b.plane : -Infinity, y1: b.sy > 0 ? Infinity : b.plane, who: (b.nut ? "nut trap" : "rail hole") + " at x " + b.h.x.toFixed(1) })));
  const holeChecks = (fh, out, issue) => fh.forEach((h, i) => {
    const rB = h.csk ? Math.max(h.r, h.csk.R) : h.r, [a, b] = slotEnds(h), ex = h.hl * Math.abs(h.ux === undefined ? 1 : h.ux), ey = h.hl * Math.abs(h.uy || 0);
    const inMat = windingAt(planPolys, h.x, h.y) > 0;
    let land = Infinity;
    planEdges.forEach(([p, q]) => { land = Math.min(land, segSegDist(a, b, p, q) - rB); });
    fh.forEach((g, j) => { if (j > i) {
      const rg = g.csk ? Math.max(g.r, g.csk.R) : g.r, ge = slotEnds(g), cc = segSegDist(a, b, ge[0], ge[1]); let d = cc - rB - rg;
      // v0.30.0 (D6): two counterbores of the same depth that overlap make one flat pocket; the land that matters is then the through-slots'.
      // Recesses that stop short of each other (0 <= d < minLand) leave a sliver wall: that stays a red land issue.
      if (d < 0 && out.joins && h.csk && g.csk && h.csk.type === "cb" && g.csk.type === "cb" && Math.abs(h.csk.depth - g.csk.depth) < 1e-6 && cc - h.r - g.r >= minLand) {
        out.joins.push("T" + (i + 1) + "–T" + (j + 1)); d = cc - h.r - g.r;
      }
      if (d < out.minLand) { out.minLand = d; out.minLandWho = "T" + (i + 1) + "–T" + (j + 1); } } });
    if (!inMat) land = -1;
    if (land < out.minLand) { out.minLand = land; out.minLandWho = "T" + (i + 1); }
    yFeat.forEach(ft => { // 3D: radius of the hole in the z band of the feature, overlapping y range
      const c = toM(ft.x, ft.z);
      let rE = h.r; const z0 = c[1] - ft.r - minWall, z1 = c[1] + ft.r + minWall;
      for (let z = z0; z <= z1; z += 0.1) rE = Math.max(rE, holeRadiusAt(h, z));
      if (h.y + ey + rE + minWall < ft.y0 || h.y - ey - rE - minWall > ft.y1) return;
      const gap = Math.abs(h.x - c[0]) - ex - rE - ft.r;
      if (gap < minWall) issue("bad", `Transmission hole T${i + 1} hits the ${ft.who} (${gap.toFixed(2)} mm gap). Move the pattern.`, "patX", 2);
    });
    if (!inMat) issue("bad", `Transmission hole T${i + 1} is outside the plate or inside a link pocket.`, "patY", 1);
  });
  // longest slot travel that keeps every floor-hole check green at the current position (0.25 steps up to the slider limit)
  out.slotMax = (lim) => {
    lim = lim || 12; let last = null, res = null;
    for (let t = 0; t <= lim + 1e-9; t += 0.25) {
      const o = { minLand: Infinity, minLandWho: null, joins: [] }, iss = [];
      holeChecks(fh.map(h => h.own ? h : Object.assign({}, h, { hl: t / 2 })), o, (lvl, msg) => { if (lvl === "bad") iss.push(msg); });
      const bad = iss.length || o.minLand < minLand;
      if (!res) {
        if (bad) {
          res = { max: last, limit: iss.length ? iss[0].replace(/^Transmission hole (T\d+) hits the (.*?) \(.*$/, "$1 meets the $2").replace(/ is outside the plate or inside a link pocket\./, " leaves the plate / enters a pocket") : `land at ${o.minLandWho}` };
          if (!fh.some(h => h.csk && h.csk.type === "cb")) return res; // v0.30.0: only counterbores can pass again further on (once they join)
        } else last = t;
      } else if (!bad) { if (!res.again) res.again = [t, t]; else res.again[1] = t; } // v0.30.0 (D6): the band where the recesses have joined
      else if (res.again) break;
    }
    return res || { max: last, limit: "slider limit" };
  };
  holeChecks(fh, out, issue);
  if (out.joins.length) issue("warn", `${out.joins.join(", ")}: the counterbores join into one ${fT(fh.find(h => h.csk).csk.depth)} mm deep pocket. The heads still slide; there is less skid under them.`, "patSlot", 7);
  fh.forEach((h, i) => {
    if (M.seat && M.seat.active || M.belly && M.belly.active || M.match) {
      const xv = F ? F.toVeh(h.x, M.T)[0] : h.x, r = polyZRange(outer, xv), th = r[1] - r[0];
      if (h.csk && th < h.csk.depth + 1) issue("bad", `Only ${th.toFixed(2)} mm of skid at T${i + 1} — less than the recess depth + 1 mm.`, seatId, 4);
      if (M.seat.active && !F && M.seat.theta) { const drift = th * Math.abs(Math.tan(M.seat.theta)); if (drift > 0.2) issue("warn", `Vertical transmission holes drift ${drift.toFixed(2)} mm across the tilted seat — use “Square to seat”.`, "seatHoleAxis", 6); }
    }
  });
  // pockets vs bolts
  [["A", M.EA], ["B", M.EB]].forEach(([end, E]) => {
    if (end === "B" && P.bSame) return;
    const k = end === "A" ? "a" : "b", sx = end === "A" ? 1 : -1;
    if (E.pockOn && E.boltOn) {
      const c = E.pockD - E.boltX;
      if (c < P.boltD / 2 + 0.2) issue("bad", `End ${end} bolt misses its link pocket — pocket depth must exceed the bolt inset.`, k + "PockD", 3);
      else if (c < 4) issue("warn", `End ${end}: only ${c.toFixed(1)} mm from bolt axis to pocket floor — a rod end may bind.`, k + "PockD", 6);
    }
    const fl = pocketFlare(E);
    if (E.pockOn) {
      let face = Infinity; for (let x = M.xe - E.pockD; x <= M.xe; x += 0.5) face = Math.min(face, M.faceAt(sx * x, 1), M.faceAt(sx * x, -1));
      if (E.pockY + E.pockW / 2 + (fl.aO > 0 ? fl.offO(0) : Math.max(0, E.leadOut)) > face - 1.5) issue("bad", `End ${end} pocket breaks into the rail face.`, fl.aO > 0 ? k + "PockAngOut" : k + "PockY", 3);
      if (fl.aO > 0 && E.boltOn && face - (E.pockY + E.pockW / 2 + fl.offO(E.boltX)) < 3) issue("warn", `End ${end}: only ${(face - (E.pockY + E.pockW / 2 + fl.offO(E.boltX))).toFixed(1)} mm of outer block between the flared pocket and the rail face at the bolt.`, k + "PockAngOut", 6);
    }
    if (E.pockOn && fl.aI > 0) {
      const yi = E.pockY - E.pockW / 2, web = 2 * (yi - fl.offI(0));
      if (web < minWall) issue("bad", `End ${end} centre web is only ${Math.max(0, web).toFixed(2)} mm at the pocket mouths — the inboard flares meet (min ${minWall.toFixed(1)}).`, k + (P[k + "PockAngSame"] ? "PockAngOut" : "PockAngIn"), 3);
      else if (E.boltOn) { const bw = 2 * (yi - fl.offI(E.boltX)); if (bw < P.engage) issue("warn", `End ${end} centre web is ${bw.toFixed(1)} mm at the bolt — less than the ${fT(P.engage)} mm thread engagement.`, k + (P[k + "PockAngSame"] ? "PockAngOut" : "PockAngIn"), 6); }
    } else if (E.pockOn && E.pockY - E.pockW / 2 - Math.max(0, E.leadIn) < 1) issue("bad", `End ${end} pockets run into each other at the centreline.`, k + "PockY", 3);
    if (E.pockOn && !E.boltOn) issue("warn", `End ${end} has link pockets but no bolt hole.`, k + "BoltOn", 6);
  });
  // rail-side holes
  (M.blind || []).forEach(b => {
    if (b.nut) return;
    const hit = (M.pockets || []).some(p => {
      const inX = p.sx > 0 ? b.h.x > p.xF : b.h.x < p.xF;
      const yo = Math.max(Math.abs(p.yi), Math.abs(p.yo));
      return inX && Math.sign(p.sy) === b.sy && Math.abs(b.plane) < yo && Math.abs(b.h.z) >= 0;
    });
    if (hit) issue("warn", `Blind rail hole at x ${b.h.x.toFixed(1)} breaks into a link pocket.`, rhId, 6);
  });
  (M.railHoles || []).forEach(h => {
    if (!h.thru && h.side === "both" && h.depth > M.faceAt(Math.max(M.xmin, Math.min(M.xmax, h.x)), 1) - 0.5) issue("warn", `Rail hole at x ${h.x.toFixed(1)} is deeper than half the width — the two sides meet; use “thru”.`, rhId, 6);
    const sl = Math.abs(M.faceAt(h.x + 0.25, 1) - M.faceAt(h.x - 0.25, 1)) / 0.5;
    if (Math.atan(sl) * 180 / Math.PI > 5) issue("warn", `Rail face is angled ${(Math.atan(sl) * 180 / Math.PI).toFixed(1)}° at the hole at x ${h.x.toFixed(1)} — the screw will enter at an angle.`, rhId, 6);
  });
  // tower holes inside tower
  if (M.tower) M.tHoles.forEach((h, i) => {
    if (h.x - h.r < M.tower.tx0 + 1 || h.x + h.r > M.tower.tx1 - 1 || h.z - h.r < M.T + 1 || h.z + h.r > M.tower.H - 1)
      issue("bad", `Tower hole ${i + 1} is outside the tower (or cuts into the plate).`, "towPatX", 4);
  });
  if (out.minBoltWall < minWall && out.minBoltWho) issue("bad", `Only ${Math.max(0, out.minBoltWall).toFixed(2)} mm of wall round the ${out.minBoltWho.who} (min ${minWall.toFixed(1)}).`, out.minBoltWho.id, 4);
  if (M.selfX) issue("bad", "The side profile crosses itself (seat/belly tilt, curves or rail points fight each other) — the STL will not be valid.", seatId, 3);
  if (out.minThick < 3 * lw) issue("bad", `The skid is only ${Math.max(0, out.minThick).toFixed(2)} mm thick at x ${out.minThickX.toFixed(1)} — the seat or belly tilt goes too far.`, seatId, 4);
  if (fh.length && out.minLand < minLand) issue("bad", `Hole land ${Math.max(0, out.minLand).toFixed(2)} mm at ${out.minLandWho} — below two line widths (${minLand.toFixed(1)}).`, "patX", 1);
  if (st && st.parts > 1) issue("bad", `${st.parts - 1} loose piece(s) — something is cut off from the plate.`, "lenX", 5);
  if (M.seat && M.seat.active && Math.abs(M.seat.theta) * 180 / Math.PI > 12) issue("warn", `Seat angle ${(M.seat.theta * 180 / Math.PI).toFixed(1)}° — check transmission-to-skid clearance at the low end.`, "seatAng", 6);
  if (M.seat && M.seat.active && P.seatPivot === "custom" && Math.abs(P.seatPivotX) > M.xe) issue("warn", "Seat pivot is outside the plate.", "seatPivotX", 6);
  [...new Set(M.warns || [])].forEach(id => issue("warn", `${WARN_TEXT[id.slice(1)] || "Value"} at End ${id[0] === "a" ? "A" : "B"} was limited to fit the profile.`, id, 6));
  if (fh.length) { // v0.30.0: the counterbore checks run for every pattern (they were the LCG preset's only)
    const cbs = fh.filter(h => h.csk && h.csk.type === "cb"), cbBuilt = cbs.length ? Math.min(...cbs.map(h => h.csk.depth)) : P.cbDepth;
    if (P.patCsk !== "cbore") { if (PATTERNS[P.patId] && PATTERNS[P.patId].defaults && PATTERNS[P.patId].defaults.patCsk === "cbore") issue("warn", "Slotted pattern: the socket-cap heads need a counterbore recess, or they stand proud of the belly.", "patCsk", 6); }
    else if (P.cbDia < 6.0) issue("warn", `Counterbore Ø${fT(P.cbDia)} may not clear an M3 socket-cap head (Ø5.5) — use 6.0 or more.`, "cbDia", 6);
    else if (cbBuilt < 3.0) issue("warn", `Counterbore ${fT(cbBuilt)} deep: an M3 socket-cap head (3.0 tall) will stand proud of the belly.`, "cbDepth", 6); // the built depth (a thin skid caps it)
    // v0.30.0 (D5): a slot narrower than an M3 screw can't slide
    const narrow = fh.filter(h => h.hl > 1e-9 && 2 * h.r < 3.1 - 1e-9);
    if (narrow.length) issue("warn", `Slots are only Ø${fT(2 * Math.min(...narrow.map(h => h.r)))} wide: an M3 screw can't slide in them. Use Hole size: Clearance Ø3.3.`, "patHole", 6);
  }
  if (P.towOn && P.patSlot > 0 && M.tHoles.length) issue("warn", "Slots are not put on the tower — the tower holes are round, at the slot centres.", "patSlot", 7);
  return out;
}
const WARN_TEXT = { PockFlareR: "Pocket flare bend radius", BendR: "Ramp bend radius", TipR: "Ramp-to-face radius", TopKickAng: "Top rise (angle too shallow for the seat tilt)", TopKickH: "Top rise", TopKickR: "Top bend radius", SideR: "Side taper radius" };
/* v0.33.0 (Skid_Pocket_Width_and_Screw_Hint_Spec.md C1/C5): the two common hollow-ball widths, and the print clearance over a ball
   (v0.35.0, Skid_Pocket_Width_At_Bolt_Spec.md P1: no clearance; a rod end fits when it is no wider than the pocket AT THE BOLT) */
const BALL_W = [7.0, 7.5], POCK_CLEAR = 0;
const M3_STOCK = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80];
/* what a pocket w wide at the bolt takes: per common width, ok / play / too wide (0.005 allows for rounding only) */
function pocketFit(w) {
  const use = w - POCK_CLEAR;
  return { use, balls: BALL_W.map(b => ({ w: b, ok: b <= use + 0.005, play: use - b })), neither: BALL_W.every(b => b > use + 0.005) };
}
/* v0.35.0 (P1/P5): the pocket's width at the rail / link bolt axis (boltX in from the end face), the gap the rod end sits in.
   The pocket runs the full height, so one plan width. Angled walls (pocketFlareInfo) and a 45° lead-in chamfer longer than
   boltX widen it there; extra = how much wider than the Pocket width box. null when the end has no pockets. */
function pocketAtBolt(P, k, M) {
  const i = pocketFlareInfo(P, k), E = i.E;
  if (!E.pockOn) return null;
  if (!E.boltOn) return { w: null, base: E.pockW, extra: 0, why: "nobolt" };
  const ub = E.boltX, chO = i.f.aO > 0 ? 0 : Math.max(0, E.leadOut - ub), chI = i.f.aI > 0 ? 0 : Math.max(0, E.leadIn - ub);
  const fl = i.widthAtBolt - E.pockW;
  let w = i.widthAtBolt + chO + chI, why = fl > 1e-9 ? "walls" : chO + chI > 1e-9 ? "chamfer" : null;
  // with the built model: measure the pocket's own plan outline across the bolt axis, so the flare bend radius (and any
  // limit the build put on it) is counted exactly as printed
  const g = M && pocketGapAtBolt(M, k === "b" ? "B" : "A", E.pockY);
  if (g !== null && g !== undefined) { if (!why && g - w > 1e-6) why = "bend"; w = g; }
  const extra = w - E.pockW;
  return { w, base: E.pockW, extra, why: extra < 1e-6 ? null : why || "walls" };
}
/* the +Y pocket's width across the bolt axis of one end, from the plan outline (null when it can't be found) */
function pocketGapAtBolt(M, end, pockY) {
  const b = (M.bolts || []).find(q => q.end === end); if (!b || !M.plan) return null;
  const x = b.x, ys = [];
  for (const poly of M.plan.slice(1)) {
    const c = [];
    for (let j = 0; j < poly.length; j++) { const p = poly[j], q = poly[(j + 1) % poly.length];
      if ((p[0] - x) * (q[0] - x) < 0 || (p[0] === x && q[0] !== x)) c.push(p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])); }
    c.sort((u, v) => u - v);
    for (let j = 0; j + 1 < c.length; j += 2) if (c[j] <= pockY && pockY <= c[j + 1]) ys.push(c[j + 1] - c[j]);
  }
  return ys.length ? Math.min(...ys) : null;
}
/* how far a screw's bearing face sits up inside the skid at floor hole h: a counterbore's depth (cap head, length under the
   head), or where a Ø6.0 flat head meets a cone (length overall). No recess: the face the head sits on, cap head. */
function headSeatAt(h) {
  const c = h.csk, up = h.base || 0; if (!c) return { sink: up, head: "cap" }; // up: the shell skid's recess starts inside its post (0 on the Block)
  if (c.type === "cb") return { sink: up + c.depth, head: "cap" };
  const tan = (c.R - h.r) / c.depth;
  return { sink: up + (tan > 0 ? Math.min(c.depth, (c.R - M3_HEAD_FLAT / 2) / tan) : 0), head: "flat" };
}
/* skid → transmission M3 length (C5): grips = skid each screw passes through; E = thread wanted in the housing. Rounded DOWN
   so no hole gets more than E (the housing depth is unknown, a long screw can reach the gears); next = one size up. */
function transScrewSuggest(grips, E, head) {
  if (!grips.length) return null;
  const gMin = Math.min(...grips), gMax = Math.max(...grips);
  let stock = null; for (const s of M3_STOCK) if (s <= gMin + E + 1e-9) stock = s;
  const next = M3_STOCK.find(s => s > (stock === null ? gMin + E : stock));
  let thick = null; for (const s of M3_STOCK) if (s <= gMax + E + 1e-9) thick = s; // when the grips differ so much that one length can't serve every hole
  return { stock, thick, thread: stock === null ? 0 : stock - gMax, next: next === undefined ? null : next, nextThread: next === undefined ? 0 : next - gMax,
    spread: gMax - gMin, head, gMin, gMax };
}
/*CORE-END*/
