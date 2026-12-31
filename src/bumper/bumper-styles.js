/* ============================================================================
   src/bumper/bumper-styles.js — v0.4.1–v0.4.3: new bumpers on the same mount plates
   (Bumper_Foldin_and_Test_Speedup_Spec.md §5). Pure; runs in the BumperApp scope after bumper-core.js.

   Every bumper is the mount pair plus "span parts". A span part has its end faces on the plates' inside faces and is held
   by ANCHORS: plate holes with an M3 through the plate into a self-tapping bore in the part, at least bbEngage deep.
   Anything that isn't a round straight bar uses two anchors per side, so it can't turn on its screw.

   Frame (the bumper's assembly frame, as the standalone's 3D view): X = the plate's x (+X toward the hook ear, the front),
   Y across the truck (plates' inside faces at ±L/2, L = bar length), Z = the plate's y (up the bar arm). B1 is (0, *, 0).

   Mount options:   bpArmDir "up" | "down" (the whole plate mirrored about B1's line: a lowered bumper)
                    bpLadderN / bpLadderP: spare holes continuing the arm line (height steps)
                    bpUse: per hole "auto" | "bar" | "spare" (auto: a bar unless the hole anchors a part or is a ladder hole)
   Span parts:      bsStyle "bars" (today) | "body" (v0.5.1, bumper-body.js) | "beam" | "tube" | "plate", anchored on bsA (two hole numbers, e.g. "1,2")
                    bsHoop (beam), bsTube2 (tube), bsWinch / bsLip (plate), bsWing (outboard wings), bsFair / bsDring / bsLight (beam face)
   Geometry is CSG (the shared kernel csg.js, shapes.js: the accessory generator's kernel, shared). Every key defaults off/"bars",
   so a bumper saved before v0.4.1 builds byte-identically and keeps its tag.
   ========================================================================== */
const BS_DEFAULTS = {
  bpArmDir: "up", bpLadderN: 0, bpLadderP: 7.0, bpUse: "",
  bpHookOn: true, // v0.5.4: false = Recovery hook "None" (no ear and no hook hole anywhere); bpEarOn false alone = "Hole only" (as before)
  // v0.5.5 (Bumper_RailFixing_StraightWings_Plate_Spec.md §2): the rail arm's fixing: the core's slot, or round holes R1…Rn (the wrapper's)
  bpRailFix: "slot", bpRailN: 2, bpRailD: 3.4, bpRailP: 25.85, bpRailXs: "",
  bsStyle: "bars", bsA: "1,2",
  bsBeamD: 8, bsBeamH: 0, bsBeamOff: 0, bsBeamCh: 1.0,
  bsHoop: false, bsHoopOD: 5, bsHoopRise: 22.5, bsHoopS: 0, bsHoopR: 6,
  bsTubeOD: 8, bsTubeF: 12, bsTubeAng: 30, bsTubeR: 6, bsTubeFlat: 0.4, bsTube2: false,
  bsPlAng: 0, bsPlL: 36, bsPlT: 3, bsWinch: false, bsWa: 41, bsWb: 9, bsWd: 3.4, bsWEx: 75, bsWEy: 34, bsWEz: 38, bsLip: false,
  bsWing: false, bsWingW: 125, bsWingS: 30, bsWingBoss: 6, bsWingD: 6,
  bsFair: false, bsFairW: 15, bsFairH: 3, bsDring: false, bsDrS: 30, bsDrHole: 3, bsDrT: 2.5, bsLight: false, bsLightW: 30, bsLightH: 6, bsLightD: 2,
  ...BF_DEFAULTS, // v0.5.1: the bumper body, shackle tabs and guard (bumper-body.js)
  ...BA_DEFAULTS // v0.42.0: the bumper's angle, set at the mount (bumper-angle.js)
};
const BS_KEYS = Object.keys(BS_DEFAULTS);
const BS_MARGIN = 4.5, BS_WALL = 1.6; // material round an anchor bore; the wall the checks want
const csgK = () => self.__ACC["csg.js"], shK = () => self.__ACC["shapes.js"];

/* ---------- mount options: ladder, arm direction ---------- */
// the bars text with the ladder holes appended (continuing the arm line from the last two holes, or straight up)
function bsBarsText(P) {
  const pb = parseBars(P.bpBars), bars = pb.bars, n = Math.max(0, Math.round(+P.bpLadderN || 0));
  if (!n || !bars.length) return { text: P.bpBars, ladder: [] };
  const a = bars[bars.length - 1], b = bars.length > 1 ? bars[bars.length - 2] : { x: a.x, y: a.y - 1 };
  let dx = a.x - b.x, dy = a.y - b.y; const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  const p = Math.max(1, +P.bpLadderP || 7), lines = [P.bpBars.trim()], ladder = [];
  for (let k = 1; k <= n; k++) { lines.push(`${+(a.x + dx * p * k).toFixed(4)}, ${+(a.y + dy * p * k).toFixed(4)}`); ladder.push(bars.length + k - 1); }
  return { text: lines.join("\n"), ladder };
}
// P as the verbatim core sees it: ladder holes in the bars text; for a Down arm the rail arm, slot and hook are mirrored about
// B1's line (the hook stays with the bar arm), so that the core's plate, mirrored back (bsModel / bsMountMesh), has the rail arm
// where it was typed and the bar arm, with its hook, hanging down
function bsCoreP(P) {
  const Q = Object.assign({}, P), L = bsBarsText(P); Q.bpBars = L.text;
  if (bsHookOff(P)) Q.bpEarOn = false; // v0.5.4: no hook → no ear (the hole is dropped by bsWrapHoles / bsCoreMesh)
  if (P.bpArmDir === "down") {
    Q.bpRailY = -P.bpRailY; Q.bpSlotY = -P.bpSlotY; // the hook stays on the bar arm (it hangs with it)
  }
  // v0.42.0 (bumper-angle.js): a taller arm with the rail points at their own heights, or (turned arm) the bar holes and the hook
  // leaning the other way, so that the core still draws a level rail arm; bsModel / bsMountMesh turn the finished plate back
  const A = baPlan(P), dn = P.bpArmDir === "down" ? -1 : 1;
  if (A.pts) { Q.bpRailH = A.yt - A.yb; Q.bpRailY = dn * (A.yt + A.yb) / 2; Q.baPts = A.pts.map(p => [p[0], dn * p[1]]); }
  if (A.lean) {
    const o = baPivot(P), t = dn * A.lean, h = baRot([+P.bpHookX, +P.bpHookY], o, t); Q.bpHookX = h[0]; Q.bpHookY = h[1];
    const lines = String(Q.bpBars).split(/\n/); // line by line, so a mistyped one is still reported
    parseBars(Q.bpBars).bars.forEach(b => { const q = baRot([b.x, b.y], o, t); lines[b.line] = fmtBar(Object.assign({}, b, { x: q[0], y: q[1] })); }); Q.bpBars = lines.join("\n");
  }
  return { Q, ladder: L.ladder };
}
// the core's model / mesh, mirrored back for a Down arm (the arm then hangs below the rail arm: a lowered bumper)
/* v0.5.4 (Bumper_Gap_Hook_Bores_Width_Spec.md §3): Recovery hook "None". The verbatim core always cuts the hook hole, so the
   wrapper drops it: the model's hole list, the land readout, the mesh (built here from the outline, the bar holes and the slot). */
const bsHookOff = P => P.bpHookOn === false;
/* v0.5.5 (Bumper_RailFixing_StraightWings_Plate_Spec.md §2.2): round rail holes instead of the slot. They sit on the slot's centre
   line (bpSlotY), centred on bpSlotX and spaced by the pitch, or at the typed Custom positions (x, the slot's y). The core still
   cuts its slot, so the wrapper drops it, as it drops the hook for None: the model's hole list, the land readout, the mesh. */
const bsRailOn = P => P.bpRailFix === "holes";
const BS_BOLTS = [["M2", 2.4], ["M2.5", 2.9], ["M3", 3.4], ["M4", 4.5]]; // clearance sizes for the rail bolt
const bsBoltOf = w => { const b = BS_BOLTS.filter(([, c]) => c <= +w + 1e-9).pop(); return b ? b[0] : null; };
function bsRailXs(P) { // the holes' x positions (the core's frame: bpSlotX / bpSlotY as the core sees them)
  const typed = String(P.bpRailXs || "").split(/[,;\s]+/).filter(v => v !== "" && isFinite(+v)).map(Number).slice(0, 12);
  if (typed.length) return typed;
  const n = Math.max(1, Math.min(6, Math.round(+P.bpRailN || 1))), p = Math.max(0, +P.bpRailP || 0), x0 = +P.bpSlotX;
  return Array.from({ length: n }, (_, k) => x0 + (k - (n - 1) / 2) * p);
}
function bsRailHoles(P) { const r = Math.max(0.25, +P.bpRailD || 3.4) / 2, at = P.baPts || bsRailXs(P).map(x => [x, +P.bpSlotY]); return at.map((p, k) => ({ id: "R" + (k + 1), x: p[0], y: p[1], r, hl: 0, rail: true })); }
// the wrapper's hole list: bar holes + the hook (unless None) + the slot or the rail holes, with their land and the minimum
function bsWrapHoles(BM, Q) {
  if (bsHookOff(Q)) BM.hookOff = true;
  if (Q.baPts && !bsRailOn(Q)) { const [f, r] = Q.baPts; // v0.42.0: the slot at a slope, between its two end centres
    BM.slot = Object.assign({}, BM.slot, { x: (f[0] + r[0]) / 2, y: (f[1] + r[1]) / 2, ang: Math.atan2(f[1] - r[1], f[0] - r[0]) }); BM.slot.land = baLand(BM.slot, BM.outline.pts); }
  if (baFineOn(Q)) { const h = BM.holes[1]; h.fine = { c: BM.holes[0], half: BA_FINE }; h.land = baLand(h, BM.outline.pts); }
  if (bsRailOn(Q)) { BM.railHoles = bsRailHoles(Q); BM.railHoles.forEach(h => { h.land = holeLand(h, BM.outline.pts); }); }
  BM.allHoles = BM.holes.concat(BM.hookOff ? [] : [BM.hook], BM.railHoles || [BM.slot]);
  let m = Infinity, who = null; BM.allHoles.forEach(h => { if (h.land < m) { m = h.land; who = h.id; } }); BM.minLand = m; BM.minLandWho = who;
  return BM;
}
const bsWraps = (P, Q) => bsHookOff(P) || bsRailOn(P) || !!Q.baPts || baFineOn(Q); // the core's own holes don't do
const bsMeshHoles = BM => BM.allHoles; // the plate's holes: what the wrapper kept
function bsCoreMesh(P, Q) {
  if (!bsWraps(P, Q)) return buildBumperMesh(Q);
  const BM = bsWrapHoles(bumperModel(Q), Q), R = baPrism(BM.outline.pts, bsMeshHoles(BM), Q.bpT);
  return { BM, pos: R.pos, verts: R.verts, idx: R.idx };
}
function bsModel(P) {
  const { Q, ladder } = bsCoreP(P), BM = bumperModel(Q);
  if (bsWraps(P, Q)) bsWrapHoles(BM, Q);
  BM.ladder = ladder; BM.down = P.bpArmDir === "down";
  if (BM.down) {
    const fy = o => { if (o && typeof o.y === "number") o.y = -o.y; if (o && o.ang) o.ang = -o.ang; };
    [...new Set(BM.allHoles.concat([BM.hook, BM.slot]))].forEach(fy); // the bar holes, the hook, the slot and the rail holes (the same objects as BM.holes / hook / slot / railHoles)
    if (BM.ear) { const e = BM.ear; BM.ear = Object.assign({}, e, { ya: -e.yb, yb: -e.ya, joinA: [e.joinB[0], -e.joinB[1]], joinB: [e.joinA[0], -e.joinA[1]] }); }
    if (BM.outline && BM.outline.pts) { BM.outline = Object.assign({}, BM.outline, { pts: BM.outline.pts.map(p => [p[0], -p[1]]).reverse() }); if (BM.outline.arcs) BM.outline.arcs = null; }
    if (BM.bbox) BM.bbox = [BM.bbox[0], BM.bbox[1], -BM.bbox[3], -BM.bbox[2]];
    BM.yTopDown = -BM.yTop;
  }
  const A = baPlan(P);
  if (A.turn) { // v0.42.0: the plate, turned back about B1 (turned arm), or turned under the bumper with its bores (bumper bores)
    const o = baPivotAt(P);
    [...new Set(BM.allHoles.concat([BM.hook, BM.slot]))].forEach(h => { const q = baRot([h.x, h.y], o, -A.turn); h.x = q[0]; h.y = q[1]; if (h.hl > 0) h.ang = (h.ang || 0) - baRad(A.turn); });
    if (A.lean) { // back at the typed positions exactly, not through the round trip: the body's bores keep their bytes
      parseBars(bsBarsText(P).text).bars.forEach((b, i) => { BM.holes[i].x = b.x; BM.holes[i].y = BM.down ? -b.y : b.y; });
      BM.hook.x = +P.bpHookX; BM.hook.y = BM.down ? -P.bpHookY : +P.bpHookY;
    }
    if (BM.ear) { const e = BM.ear, j = p => baRot(p, o, -A.turn); BM.ear = Object.assign({}, e, { ya: BM.hook.y - e.r, yb: BM.hook.y + e.r, joinA: j(e.joinA), joinB: j(e.joinB) }); }
    BM.outline = Object.assign({}, BM.outline, { pts: BM.outline.pts.map(p => baRot(p, o, -A.turn)), arcs: null });
    const xs = BM.outline.pts.map(p => p[0]), ys = BM.outline.pts.map(p => p[1]); BM.bbox = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  }
  return BM;
}
// the rail bolts' middle in the bumper's frame: where the truck holds the plate, and what it turns about
function bsFix(BM) { const h = BM.railHoles || [BM.slot]; return h.length === 1 ? [h[0].x, h[0].y] : [baMean(h.map(q => q.x)), baMean(h.map(q => q.y))]; }
// A Down arm is shown as the core's plate mirrored in y: the same flat part turned over. So the STL, SVG and DXF exports come
// from the core's plate as it is (print it as usual; it fits the other way up); only the views are mirrored.
function bsMountMesh(P) {
  const { Q } = bsCoreP(P), R = bsCoreMesh(P, Q);
  const turn = baPlan(P).turn, down = P.bpArmDir === "down"; if (!down && !turn) return R;
  const p = new Float32Array(R.pos);
  if (down) for (let i = 0; i < p.length; i += 9) { for (let k = 0; k < 9; k += 3) p[i + k + 1] = -p[i + k + 1];
    for (let k = 0; k < 3; k++) { const t = p[i + 3 + k]; p[i + 3 + k] = p[i + 6 + k]; p[i + 6 + k] = t; } } // mirror y, keep the triangles facing out
  if (turn) { const o = baPivotAt(P); for (let i = 0; i < p.length; i += 3) { const q = baRot([p[i], p[i + 1]], o, -turn); p[i] = q[0]; p[i + 1] = q[1]; } } // v0.42.0
  return { BM: bsModel(P), pos: p, verts: R.verts, idx: R.idx, core: R };
}
/* v0.5.5 (spec §2.1, §2.3): how big the slot can get on this arm, and the rail checks. BM: the core's model (its frame, as Q). */
const bsSlotAt = (x, y, L, W) => ({ id: "Slot", x, y, r: W / 2, hl: Math.max(0, (L - W) / 2) });
// the slot's x for a length L, keeping one end where it is (front = the +X end, toward B1)
function bsSlotX(X, L0, L1, keep) { return keep === "front" ? X + L0 / 2 - L1 / 2 : keep === "rear" ? X - L0 / 2 + L1 / 2 : X; }
function bsGrow(ok, lo, hi, step) { // the largest v in [lo, hi] with ok(v) (scan, then bisect); null if ok(lo) fails
  if (!ok(lo)) return null; let v = lo; while (v + step <= hi && ok(v + step)) v += step;
  let a = v, b = Math.min(hi, v + step); if (ok(b)) return b; while (b - a > 1e-4) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; } return a;
}
function bsSlotRoom(Q, BM, keep) {
  const X = +Q.bpSlotX, Y = +Q.bpSlotY, L = +Q.bpSlotL, W = +Q.bpSlotW, O = BM.outline.pts, lim = BM.limit - 1e-6;
  const others = BM.holes.concat(BM.hookOff ? [] : [BM.hook]); // the slot keeps the same land from the other holes
  const fits = h => holeLand(h, O) >= lim && others.every(o => segDist(h.x - h.hl, h.y, h.x + h.hl, h.y, o.x, o.y) - h.r - o.r - o.hl >= lim);
  const maxL = bsGrow(l => fits(bsSlotAt(bsSlotX(X, L, l, keep), Y, l, W)), W, 400, 0.5);
  const maxW = bsGrow(w => fits(bsSlotAt(X, Y, Math.max(L, w), w)), 0.5, 40, 0.25);
  const floor = v => v === null ? null : Math.floor(v * 20 + 1e-6) / 20;
  return { maxL: floor(maxL), maxW: floor(maxW), x0: X - L / 2, x1: X + L / 2, land: holeLand(bsSlotAt(X, Y, L, W), O), limit: BM.limit, keep };
}
// the checks the wrapper adds for the rail fixing (the core's land check names Slot; the rail holes get their own wording)
function bsRailChecks(P, BM) {
  const L = [], c = (lvl, msg, id, pr) => L.push({ lvl, msg, id, pr });
  if (BM.railHoles) {
    const hs = BM.railHoles.slice().sort((a, b) => a.x - b.x), d = 2 * hs[0].r;
    hs.forEach(h => { if (h.land <= 0) c("bad", `${h.id} is cut by the plate edge: move the rail holes (centre X / Y, pitch) or lengthen the rail arm.`, "bpRailP", 2);
      else if (h.land < BM.limit) c("warn", `Only ${f2(h.land)} mm between ${h.id} and the edge.`, "bpRailP", 4); });
    for (let i = 0; i + 1 < hs.length; i++) { const g = Math.hypot(hs[i + 1].x - hs[i].x, hs[i + 1].y - hs[i].y);
      if (g < d - 1e-9) c("bad", `Rail holes ${hs[i].id} and ${hs[i + 1].id} overlap: make the pitch ${fT(d + 1.6)} or more (Ø + 1.6).`, "bpRailP", 2);
      else if (g < d + 1.6 - 1e-9) c("warn", `Only ${f2(g - d)} mm between rail holes ${hs[i].id} and ${hs[i + 1].id} (want 1.6 or more).`, "bpRailP", 4); }
    if (hs.length === 1) c("info", "One rail hole: the mount can turn on it. Two holes or the slot hold it square.", "bpRailN", 8);
  } else if ((BM.slot.ang ? baEnds(BM.slot)[1][0] - BM.slot.r : +P.bpSlotX - +P.bpSlotL / 2) < BM.xL - 1e-9) c("bad", `The slot reaches past the rail arm (it ends at ${f2(BM.xL)}): Longest slot that fits, or a longer Rail arm length.`, "bpSlotL", 2);
  return L;
}
/* ---------- anchors and uses ---------- */
function bsAnchors(P, BM) {
  if (P.bsStyle === "bars") return null;
  const ids = String(P.bsA || "").split(/[,\s]+/).filter(Boolean).map(v => Math.round(+v) - 1);
  const ok = ids.length === 2 && ids.every(i => i >= 0 && i < BM.holes.length) && ids[0] !== ids[1];
  if (!ok) return { ok: false, ids };
  const hs = ids.map(i => BM.holes[i]).sort((a, b) => a.y - b.y);
  return { ok: true, ids, lo: hs[0], hi: hs[1] };
}
// per hole: "bar" | "spare" | "anchor"
function bsUses(P, BM) {
  const A = bsAnchors(P, BM), anchor = new Set(A && A.ok ? A.ids : []), lad = new Set(BM.ladder || []);
  const typed = String(P.bpUse || "").split(",").map(s => s.trim());
  return BM.holes.map((h, i) => anchor.has(i) ? "anchor" : typed[i] === "bar" ? "bar" : typed[i] === "spare" ? "spare" : lad.has(i) ? "spare" : "bar");
}

/* ---------- mesh helpers ---------- */
// Solid (or a list of Solids: closed shells that overlap, e.g. a swept tube into a block) -> { pos (triangle soup, Float32), watertight, vol }.
// Swept tubes are kept as their own shells rather than unioned: a swept bend's faces aren't quite planar and the BSP booleans
// with them are not reliable. Each shell is closed; the slicer merges overlapping shells.
function soupOf(solids) {
  const ms = [].concat(solids).map(x => x.toMesh()), n = ms.reduce((a, m) => a + m.idx.length * 3, 0), out = new Float32Array(n); let vol = 0, k = 0, open = 0;
  ms.forEach(m => { const I = m.idx, V = m.pos; open += m.openEdges || 0;
    for (let t = 0; t < I.length; t++) { out[k++] = V[3 * I[t]]; out[k++] = V[3 * I[t] + 1]; out[k++] = V[3 * I[t] + 2]; }
    for (let t = 0; t < I.length; t += 3) { const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
      vol += (V[a] * (V[b + 1] * V[c + 2] - V[b + 2] * V[c + 1]) - V[a + 1] * (V[b] * V[c + 2] - V[b + 2] * V[c]) + V[a + 2] * (V[b] * V[c + 1] - V[b + 1] * V[c])) / 6; } });
  return { pos: out, watertight: ms.every(m => m.watertight), openEdges: open, vol, shells: ms.length };
}
// a print pose: map (x,y,z) through fn, then sit it on z = 0 and centre it in x/y
function poseOf(pos, fn) {
  const o = new Float32Array(pos.length), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i += 3) { const q = fn(pos[i], pos[i + 1], pos[i + 2]); for (let k = 0; k < 3; k++) { o[i + k] = q[k]; mn[k] = Math.min(mn[k], q[k]); mx[k] = Math.max(mx[k], q[k]); } }
  for (let i = 0; i < o.length; i += 3) { o[i] -= (mn[0] + mx[0]) / 2; o[i + 1] -= (mn[1] + mx[1]) / 2; o[i + 2] -= mn[2]; }
  return { pos: o, size: [mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]] };
}
const circ = (cu, cv, r, n = 28) => { const o = []; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * (i + 0.5) / n; o.push([cu + r * Math.cos(a), cv + r * Math.sin(a)]); } return o; };
// blind self-tapping bores from both plate faces into a span part, along Y at each anchor (x, z)
function boresIn(solid, anchors, L, r, depth) {
  const { Solid } = csgK(); let s = solid;
  anchors.forEach(h => [-1, 1].forEach(sg => { s = s.subtract(Solid.cylinder("y", [h.x, sg * (L / 2 - depth / 2 + 0.5), h.y], r, depth + 1, 28)); }));
  return s;
}

/* v0.5.4 (spec §4): every plate hole a span part's plate-side face covers gets the anchors' bore, so every hole in the plate
   meets a hole in the part (spare and ladder holes, and the hook hole while the hook is kept). faces: polygons [[x, z], ...] on
   the plate face. A hole counts when its bore + BS_WALL lies inside a face; a hole that only partly overlaps a face gets no
   bore (it would break out) and is reported. A hole carrying a crossing bar is left to the bar checks. */
function bsInPoly(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j];
  if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function bsPolyDist(poly, x, z) { let d = Infinity; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; d = Math.min(d, segDist(a[0], a[1], b[0], b[1], x, z)); } return d; }
function bsCoveredHoles(P, BM, uses, faces, boreR) {
  const cand = BM.holes.map((h, i) => ({ h, id: "B" + (i + 1), use: uses[i] })).filter(c => c.use === "spare")
    .concat(BM.hookOff ? [] : [{ h: BM.hook, id: "Hook", use: "hook" }]);
  const full = [], partial = []; let hookCovered = false;
  cand.forEach(c => { const h = c.h;
    const inside = faces.some(f => bsInPoly(f, h.x, h.y) && bsPolyDist(f, h.x, h.y) >= boreR + BS_WALL - 1e-9);
    const touch = faces.some(f => bsInPoly(f, h.x, h.y) || bsPolyDist(f, h.x, h.y) < h.r - 1e-9);
    if (inside) full.push(c); else if (touch) partial.push(c);
    if (c.use === "hook" && (inside || touch)) hookCovered = true; });
  return { full, partial, hookCovered };
}
const bsBoxFace = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
// the covered-hole report shared by every span style: info for the record, an info line per partial hole, the hook line
function bsCoverReport(out, COV, what, chk) {
  out.info.bores = { full: COV.full.map(c => c.id), partial: COV.partial.map(c => c.id), hookCovered: COV.hookCovered };
  COV.partial.forEach(c => chk("info", `${c.id === "Hook" ? "The hook hole" : c.id} sits on the edge of the ${what}: no bore there (it would break out). Move it, or the ${what}, so the ${what} covers it fully or clears it.`, c.id === "Hook" ? "hookMode" : "bpBars"));
}

/* ---------- the span parts ---------- */
function bsBuild(P, BM, L, bars) {
  const out = { parts: [], checks: [], info: {}, envelope: null };
  const chk = (lvl, msg, id) => out.checks.push(id ? { lvl, msg, id } : { lvl, msg });
  const uses = bsUses(P, BM);
  if (P.bsStyle === "bars" && !P.bsWing) return out;
  const { Solid } = csgK(), SH = shK();
  const A = bsAnchors(P, BM);
  if (P.bsStyle !== "bars" && (!A || !A.ok)) { chk("bad", `The ${P.bsStyle} needs two different bar holes to anchor on (Anchors "${P.bsA}"): one per screw, so it can't pivot.`); return out; }
  if (P.bsStyle === "body") { bfBuild(P, BM, L, bars, out, A); return out; } // v0.5.1: the full-width body (its own wings)
  const boreR = (+P.bbBoreCustom || 2.75) / 2, eng = +P.bbEngage || 8, depth = eng + 1, T = +P.bpT;
  const lo = A && A.ok ? A.lo : BM.holes[0], hi = A && A.ok ? A.hi : (BM.holes[1] || BM.holes[0]);
  const xs = [lo.x, hi.x], zMin = Math.min(lo.y, hi.y), zMax = Math.max(lo.y, hi.y);
  let face = null; // the front face box, for the wings to line up with: { xf, zlo, zhi }

  if (P.bsStyle === "beam") {
    const D = Math.max(3, +P.bsBeamD), off = +P.bsBeamOff || 0, c = Math.max(0, +P.bsBeamCh || 0);
    const H = +P.bsBeamH > 0 ? +P.bsBeamH : (zMax - zMin) + 2 * 4, zc = (zMin + zMax) / 2, zlo = zc - H / 2, zhi = zc + H / 2;
    const xc = (xs[0] + xs[1]) / 2, xf = xc + D / 2 + off, xb = xc - D / 2 + off, cc = Math.min(c, D / 2 - 0.2, H / 2 - 0.2);
    const sec = [[zlo, xb], [zlo, xf - cc], [zlo + cc, xf], [zhi - cc, xf], [zhi, xf - cc], [zhi, xb]]; // (u = z, v = x)
    let s = Solid.prism(sec, [], -L / 2, L / 2, "y"); const shells = [];
    const COV = bsCoveredHoles(P, BM, uses, [sec.map(([z, x]) => [x, z])], boreR); bsCoverReport(out, COV, "beam", chk);
    if (COV.hookCovered && !BM.hookOff) chk("info", "The beam covers the hook hole: the hook can't be reached. Remove the hook (Rail fixing & hook → Recovery hook: None).", "hookMode");
    s = boresIn(s, [lo, hi].concat(COV.full.map(c => c.h)), L, boreR, depth);
    const wall = Math.min(...[lo, hi].map(h => Math.min(...sec.map((a, i) => { const b = sec[(i + 1) % sec.length]; return segDist(a[1], a[0], b[1], b[0], h.x, h.y); })))) - boreR;
    if (wall < 0.8) chk("bad", `A beam anchor bore breaks out: ${wall.toFixed(2)} mm of wall. Make the beam deeper or taller, or move its face.`);
    else if (wall < BS_WALL) chk("warn", `The wall round a beam anchor is ${wall.toFixed(2)} mm (want ≥ ${BS_WALL}).`);
    const zm = (zlo + zhi) / 2;
    if (P.bsFair) { const W = +P.bsFairW, Hh = +P.bsFairH;
      if (Hh >= H - 2) chk("warn", `The fairlead slot (${Hh}) is nearly as tall as the beam (${H.toFixed(1)}).`);
      s = s.subtract(Solid.prism(SH.stadium2(W, Hh, 10).map(([u, v]) => [u, v + zm]), [], xb - 1, xf + 1, "x")); }
    if (P.bsLight) { const W = +P.bsLightW, Hh = +P.bsLightH, d = +P.bsLightD, zl = P.bsFair ? Math.min(zhi - Hh / 2 - 1.2, zm + (+P.bsFairH) / 2 + Hh / 2 + 1.2) : zm;
      if (d > D - 2) chk("warn", `The light pocket (${d} deep) leaves under 2 mm of beam behind it.`);
      s = s.subtract(Solid.box(xf - d, xf + 1, -W / 2, W / 2, zl - Hh / 2, zl + Hh / 2)).subtract(Solid.cylinder("x", [(xb + xf - d) / 2, 0, zl], 1, xf - d - xb + 2, 16)); }
    if (P.bsDring) { const S = +P.bsDrS, t = +P.bsDrT, hr = +P.bsDrHole / 2, mid = (xb + xf) / 2, w = Math.min(D - 1, 2 * hr + 4), zc = zhi + hr + 1.6;
      // a tab: a block from inside the beam's top up to the hole's centre, rounded over the hole (radius w / 2)
      const out = [[zhi - 0.5, mid - w / 2], [zhi - 0.5, mid + w / 2], [zc, mid + w / 2]];
      for (let k = 1; k < 12; k++) { const a = Math.PI * k / 12; out.push([zc + (w / 2) * Math.sin(a), mid + (w / 2) * Math.cos(a)]); }
      out.push([zc, mid - w / 2]);
      if (w / 2 - hr < 1.2) chk("warn", `The D-ring tab has ${(w / 2 - hr).toFixed(2)} mm round its hole: a deeper beam or a smaller hole.`);
      [-1, 1].forEach(sg => { const y = sg * S / 2; s = s.union(Solid.prism(out, w / 2 - hr > 0.4 ? [circ(zc, mid, hr, 20)] : [], y - t / 2, y + t / 2, "y")); });
      if (S / 2 + t / 2 > L / 2 - depth) chk("warn", "A D-ring tab sits over an anchor bore: bring the tabs closer together."); }
    if (P.bsHoop) { const r = +P.bsHoopOD / 2, S = +P.bsHoopS > 0 ? +P.bsHoopS : L - 14, R = +P.bsHoopR, x = xb + r, zt = zhi + +P.bsHoopRise - r;
      if (r * 2 < 4) chk("warn", `Hoop tube Ø${(2 * r).toFixed(1)} is thin for PETG; 4 mm or more is stiffer.`);
      if (S / 2 + r > L / 2) chk("bad", `The hoop legs (${S.toFixed(1)} apart) are wider than the beam (${L.toFixed(1)}).`);
      if (2 * r > D) chk("warn", "The hoop tube is wider than the beam is deep.");
      const sink = Math.min(r, 1.5); // the legs go 1.5 mm into the beam's top (a separate shell: see soupOf)
      shells.push(SH.sweepTube(SH.filletPath([[x, -S / 2, zhi - sink], [x, -S / 2, zt], [x, S / 2, zt], [x, S / 2, zhi - sink]], R, 8), r, 20)); }
    const m = soupOf([s].concat(shells));
    out.parts.push(Object.assign({ id: "beam", kind: "bumperbeam", label: "Beam", print: poseOf(m.pos, (x, y, z) => [y, z, x - xb]).pos,
      tokens: [`bm${fT(D)}x${fT(H)}`].concat(P.bsHoop ? [`hp${fT(P.bsHoopOD)}r${fT(P.bsHoopRise)}`] : [], P.bsFair ? ["fl"] : [], P.bsDring ? ["dr"] : [], P.bsLight ? ["lp"] : []) }, m));
    out.info.beam = { D, H, xf, xb, zlo, zhi, wall, modulus: D * H * H / 6 };
    face = { xf, xb, zlo, zhi };
  }

  if (P.bsStyle === "tube") {
    const r = +P.bsTubeOD / 2, F = +P.bsTubeF, th = (+P.bsTubeAng) * Math.PI / 180, R = +P.bsTubeR, flat = Math.max(0, +P.bsTubeFlat || 0), bw = depth + 1;
    const zt = lo.y, zbot = zt - r + flat, ztop = Math.max(zMax + BS_MARGIN, zt + r), Y0 = L / 2 - bw;
    if (R < r + 1) chk("bad", `Tube bend radius ${R} is under its radius + 1 (${(r + 1).toFixed(1)}): the inside of the bend folds.`);
    // the end blocks wrap the tube with 1 mm to spare; the tubes are separate shells (soupOf) that end 0.4 mm inside the blocks, short of the bores
    const xa = (Math.min(...xs) + Math.max(...xs)) / 2, x0 = Math.min(Math.min(...xs) - BS_MARGIN, xa - r - 1), x1 = Math.max(Math.max(...xs) + BS_MARGIN, xa + r + 1);
    const zb = flat > 0 ? zbot : zt - r;
    let s = Solid.box(x0, x1, -L / 2, -L / 2 + bw, zb, ztop).union(Solid.box(x0, x1, L / 2 - bw, L / 2, zb, ztop));
    const COV = bsCoveredHoles(P, BM, uses, [bsBoxFace(x0, x1, zb, ztop)], boreR); bsCoverReport(out, COV, "tube's end block", chk);
    if (COV.hookCovered && !BM.hookOff) chk("info", "The tube's end blocks cover the hook hole: the hook can't be reached. Remove the hook (Rail fixing & hook → Recovery hook: None).", "hookMode");
    s = boresIn(s, [lo, hi].concat(COV.full.map(c => c.h)), L, boreR, depth);
    const e = Math.max(R, 2 * r), yc = Y0 - 0.5 - e, dyF = F * Math.tan(th);
    if (yc - dyF < r + 1) chk("bad", "The tube's legs meet before the centre: less set-forward, a smaller angle or a smaller bend radius.");
    const tubeAt = (z, fl) => { const pts = [[xa, -(Y0 + 0.4), z], [xa, -yc, z], [xa + F, -yc + dyF, z], [xa + F, yc - dyF, z], [xa, yc, z], [xa, Y0 + 0.4, z]];
      const path = SH.filletPath(pts, R, 6);
      return fl > 0 ? SH.sweepOval(path, () => r, () => r, 16, z - r + fl) : SH.sweepTube(path, r, 16); };
    const shells = [tubeAt(zt, flat)];
    if (P.bsTube2) { shells.push(tubeAt(hi.y, 0)); chk("info", "The second tube runs at the upper anchor's height: print with supports under it."); }
    if (F > 0 && BM.ear && Math.abs(BM.hook.y - zt) < r + BM.hook.r + 1) chk("info", "The tube's front run passes in front of the hook ear: the hook may be blocked.");
    const m = soupOf([s].concat(shells));
    out.parts.push(Object.assign({ id: "tube", kind: "bumpertube", label: "Prerunner tube", print: poseOf(m.pos, (x, y, z) => [x, y, z]).pos,
      tokens: [`pt${fT(2 * r)}f${fT(F)}`].concat(P.bsTube2 ? ["t2"] : []) }, m));
    face = { xf: xa + F + r, xb: x0, zlo: zb, zhi: ztop };
  }

  if (P.bsStyle === "plate") {
    const ang = +P.bsPlAng || 0, Lp = Math.max(5, +P.bsPlL), t = Math.max(1.5, +P.bsPlT), fw = depth + 1;
    const x0 = Math.min(...xs) - BS_MARGIN, x1 = Math.max(...xs) + BS_MARGIN, zf0 = zMin - BS_MARGIN, zf1 = zMax + BS_MARGIN;
    let s = Solid.box(x0, x1, -L / 2, -L / 2 + fw, zf0, zf1).union(Solid.box(x0, x1, L / 2 - fw, L / 2, zf0, zf1));
    // the plate: from under the flanges, forward (angle ≥ 0, a winch plate) or back and down (angle < 0, a bash plate)
    const a = Math.abs(ang) * Math.PI / 180, dir = ang >= 0 ? [Math.cos(a), Math.sin(a)] : [-Math.cos(a), -Math.sin(a)], nrm = [-dir[1], dir[0]];
    const root = ang >= 0 ? [x0, zf0] : [x1, zf0], s0 = -0.01, s1 = Lp;
    const P2 = (sv, nv) => [root[1] + dir[1] * sv + nrm[1] * nv, root[0] + dir[0] * sv + nrm[0] * nv]; // (u = z, v = x)
    const sec = ang >= 0 ? [P2(s0, -t), P2(s1, -t), P2(s1, 0), P2(s0, 0)] : [P2(s0, 0), P2(s1, 0), P2(s1, t), P2(s0, t)];
    s = s.union(Solid.prism(sec, [], -L / 2, L / 2, "y"));
    const xend = root[0] + dir[0] * Lp;
    if (P.bsWinch && ang === 0) { const wa = +P.bsWa, wb = +P.bsWb, wr = +P.bsWd / 2, Ey = +P.bsWEy, lipT = P.bsLip ? 3 : 0;
      // the winch sits across the truck in front of the end flanges (it is as wide as the gap between the mounts), its holes under its middle
      const xm = Math.min(x1 + 0.5 + Ey / 2, xend - lipT - wb / 2 - wr - 1.2);
      if (x1 + 0.5 + Ey + lipT > xend + 0.01) chk("warn", `The plate is too short for the winch: ${fT(Lp)} long, and the winch wants ${fT(x1 + 0.5 + Ey + lipT - x0)} (the flanges ${fT(x1 - x0)} + the winch ${fT(Ey)}${lipT ? " + the lip " + lipT : ""}).`);
      [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([i, j]) => { s = s.subtract(Solid.cylinder("z", [xm + i * wb / 2, j * wa / 2, zf0 - t / 2], wr, t + 2, 20)); });
      if (wa / 2 + wr > L / 2 - 0.8) chk("bad", `The winch holes (${wa} apart) don't fit across the plate (${L.toFixed(1)} wide).`);
      if (xm - wb / 2 - wr < x1 + 0.4) chk("bad", "The winch hole pattern runs into the end flanges: make the plate longer.");
      const E = { x0: xm - Ey / 2, x1: xm + Ey / 2, y0: -P.bsWEx / 2, y1: +P.bsWEx / 2, z0: zf0, z1: zf0 + +P.bsWEz }; out.envelope = E;
      (bars || []).forEach(b => { const rr = b.h.od / 2; if (b.h.x + rr > E.x0 && b.h.x - rr < E.x1 && b.h.y + rr > E.z0 && b.h.y - rr < E.z1) chk("warn", `The winch body hits bar B${b.h.i + 1}: move the plate to a lower pair of holes or use a smaller winch.`); });
      if (+P.bsWEx > L) chk("info", `The winch (${P.bsWEx} across) is wider than the gap between the mounts (${L.toFixed(1)}): it overhangs by ${((+P.bsWEx - L) / 2).toFixed(1)} each side.`);
    } else if (P.bsWinch) chk("info", "The winch pattern is only cut in a level plate (angle 0).");
    if (P.bsLip && ang >= 0) { const lh = 14, lt = 3, zb = zf0 - t + Math.sin(a) * Lp;
      let lip = Solid.box(xend - lt, xend, -L / 2, L / 2, zb, zb + lh);
      lip = lip.subtract(Solid.prism(SH.stadium2(15, 3, 10).map(([u, v]) => [u, v + zb + lh / 2 + 1]), [], xend - lt - 1, xend + 1, "x"));
      [-1, 1].forEach(sg => { lip = lip.subtract(Solid.cylinder("x", [xend - lt / 2, sg * 10, zb + lh / 2 + 1], 1.1, lt + 2, 16)); });
      s = s.union(lip); }
    const COV = bsCoveredHoles(P, BM, uses, [bsBoxFace(x0, x1, zf0, zf1)], boreR); bsCoverReport(out, COV, "plate's end flange", chk);
    if (COV.hookCovered && !BM.hookOff) chk("info", "The plate's end flanges cover the hook hole: the hook can't be reached. Remove the hook (Rail fixing & hook → Recovery hook: None).", "hookMode");
    s = boresIn(s, [lo, hi].concat(COV.full.map(c => c.h)), L, boreR, depth);
    const m = soupOf(s), ca = Math.cos(ang >= 0 ? -a : a), sa = Math.sin(ang >= 0 ? -a : a);
    out.parts.push(Object.assign({ id: "plate", kind: "bumperplate", label: ang >= 0 ? "Winch plate" : "Bash plate", print: poseOf(m.pos, (x, y, z) => [x * ca - z * sa, y, x * sa + z * ca]).pos,
      tokens: [`pl${fT(ang)}`].concat(P.bsWinch && ang === 0 ? [`w${fT(P.bsWa)}x${fT(P.bsWb)}`] : [], P.bsLip ? ["fl"] : []) }, m));
    out.info.plate = { ang, Lp, t, lowest: Math.min(zf0 - t, zf0 - t + (ang < 0 ? -Math.sin(a) * Lp : 0)) };
    face = { xf: Math.max(x1, xend), xb: x0, zlo: zf0 - t, zhi: zf1 };
  }

  // a crossing bar must not run through a span part: each part's solid (x, z) boxes against each bar's circle
  const boxes = [];
  if (face && P.bsStyle === "beam") boxes.push([face.xb, face.xf, face.zlo, face.zhi]);
  if (P.bsStyle === "tube" || P.bsStyle === "plate") boxes.push([Math.min(...xs) - BS_MARGIN, Math.max(...xs) + BS_MARGIN, P.bsStyle === "tube" ? face.zlo : zMin - BS_MARGIN, P.bsStyle === "tube" ? face.zhi : zMax + BS_MARGIN]);
  (bars || []).forEach(b => { const r = b.h.od / 2; boxes.forEach(B => { const dx = Math.max(B[0] - b.h.x, 0, b.h.x - B[1]), dz = Math.max(B[2] - b.h.y, 0, b.h.y - B[3]);
    if (Math.hypot(dx, dz) < r - 1e-6) chk("bad", `Bar B${b.h.i + 1} runs into the ${P.bsStyle}: set its hole to Spare, or anchor the ${P.bsStyle} on other holes.`); }); });
  if (P.bsWing) {
    const W = +P.bsWingW, sw = (+P.bsWingS) * Math.PI / 180, boss = +P.bsWingBoss, Dw = Math.max(2, +P.bsWingD);
    const y0 = L / 2 + T, y1 = W / 2;
    const wl = (W - L - 2 * T) / 2;
    if (y1 <= y0 + boss) chk("bad", `The overall width ${W} leaves no wing beyond the mounts (they reach ${(2 * (y0 + boss)).toFixed(1)}).`);
    else {
      const ws = A && A.ok ? [A.lo, A.hi] : [BM.holes[0], BM.holes[1] || BM.holes[0]];
      const zlo = face ? face.zlo : Math.min(...ws.map(h => h.y)) - BS_MARGIN, zhi = face ? face.zhi : Math.max(...ws.map(h => h.y)) + BS_MARGIN;
      const xf = face ? face.xf : Math.max(...ws.map(h => h.x)) + BS_MARGIN, bx0 = Math.min(...ws.map(h => h.x)) - BS_MARGIN;
      const dy = y1 - y0, back = dy * Math.tan(sw);
      if (+P.bsWingS > 45) chk("info", `A ${P.bsWingS}° sweep: check the tires clear the wing tips at full lock.`);
      const plan = [[xf, y0], [xf - back, y1 - Dw * 0.4], [xf - back - Dw * 0.6, y1], [xf - back - Dw, y1], [xf - Dw, y0]]; // (u = x, v = y), 45° end chamfer
      let w = Solid.prism(plan, [], zlo, zhi, "z").union(Solid.box(Math.min(bx0, xf - Dw), xf, y0 - 0.01, y0 + boss, zlo, zhi));
      ws.forEach(h => { w = w.subtract(Solid.cylinder("y", [h.x, y0 + boss / 2, h.y], 1.7, boss + 2, 24)); }); // Ø3.4 clearance: the screw passes through
      const wR = soupOf(w), wL = soupOf(w.mirrorY());
      const sc = screwSuggest(boss + T + eng);
      out.info.wing = { W, wl, screw: sc, len: boss + T + eng };
      chk("info", `Wing screws: ${sc.txt} (wing boss ${fT(boss)} + plate ${fT(T)} + ${fT(eng)} into the part).`);
      const both = new Float32Array(wR.pos.length + wL.pos.length); both.set(wR.pos); both.set(wL.pos, wR.pos.length);
      const pr = poseOf(wR.pos, (x, y, z) => [y, z, xf - x]), pl = poseOf(wL.pos, (x, y, z) => [y, z, xf - x]), gap = pr.size[1] + 4;
      const print = new Float32Array(pr.pos.length + pl.pos.length); print.set(pr.pos);
      for (let i = 0; i < pl.pos.length; i += 3) { print[pr.pos.length + i] = -pl.pos[i]; print[pr.pos.length + i + 1] = pl.pos[i + 1] + gap; print[pr.pos.length + i + 2] = pl.pos[i + 2]; }
      for (let i = pr.pos.length; i < print.length; i += 9) for (let k = 0; k < 3; k++) { const tt = print[i + 3 + k]; print[i + 3 + k] = print[i + 6 + k]; print[i + 6 + k] = tt; } // x mirrored: re-wind
      out.parts.push({ id: "wings", kind: "bumperwing", label: "Wings (pair)", pos: both, watertight: wR.watertight && wL.watertight, openEdges: wR.openEdges + wL.openEdges, vol: wR.vol + wL.vol,
        print, tokens: [`wg${fT(W)}s${fT(P.bsWingS)}`, "x2"] });
    }
  }
  return out;
}

/* ---------- checks and readouts on the mount options ---------- */
function bsMountChecks(P, BM, core) { // core: the plate as printed (v0.42.0: the angle's checks)
  const L = [];
  if (P.bpArmDir === "down") {
    const below = Math.max(0, ...BM.holes.map(h => -h.y)) + +P.bpTopM;
    if (below > 3 * +P.bpRailH && +P.bpT < 3.2) L.push({ lvl: "warn", msg: `The bumper hangs ${below.toFixed(1)} mm below the rail arm, over 3 × its height: use a thicker plate (3.2 or more) to stop it flexing.` });
  }
  baChecks(P, core || BM).forEach(c => L.push(c));
  const used = bsUses(P, BM), A = bsAnchors(P, BM);
  if (A && A.ok) used.forEach((u, i) => { if (u === "bar" && A.ids.includes(i)) L.push({ lvl: "bad", msg: `B${i + 1} is used by a bar and the ${P.bsStyle}.` }); });
  return L;
}
// the lowest point of the whole bumper below B1 (the approach-angle number): mount outline, bars, parts
function bsLowest(BM, bars, parts) {
  let z = Infinity;
  (BM.outline && BM.outline.pts || []).forEach(p => { z = Math.min(z, p[1]); });
  (bars || []).forEach(b => { z = Math.min(z, b.h.y - b.h.od / 2); });
  (parts || []).forEach(p => { for (let i = 2; i < p.pos.length; i += 3) z = Math.min(z, p.pos[i]); });
  return z;
}
// the relevance of the new keys (greyed controls)
function bsRelevance(P) {
  const R = {}, un = (id, why) => { if (!R[id]) R[id] = { why, kind: "unused" }; };
  const st = P.bsStyle;
  if (st === "bars") un("bsA", "Bars only: every hole takes a crossing bar.");
  const bw = bwOn(P); // v0.67.0: the winch mount in the body reads the winch's size, its holes and the slot
  if (st !== "beam" && !bw) ["bsFairW", "bsFairH"].forEach(id => un(id, "Only used by the beam and the winch mount."));
  if (st !== "beam") ["bsBeamD", "bsBeamH", "bsBeamOff", "bsBeamCh", "bsHoop", "bsHoopOD", "bsHoopRise", "bsHoopS", "bsHoopR", "bsFair", "bsDring", "bsDrS", "bsDrHole", "bsDrT", "bsLight", "bsLightW", "bsLightH", "bsLightD"].forEach(id => un(id, "Only used by the beam."));
  else {
    if (!P.bsHoop) ["bsHoopOD", "bsHoopRise", "bsHoopS", "bsHoopR"].forEach(id => un(id, "The hoop is off."));
    if (!P.bsFair) ["bsFairW", "bsFairH"].forEach(id => un(id, "The fairlead slot is off."));
    if (!P.bsDring) ["bsDrS", "bsDrHole", "bsDrT"].forEach(id => un(id, "The D-ring tabs are off."));
    if (!P.bsLight) ["bsLightW", "bsLightH", "bsLightD"].forEach(id => un(id, "The light pocket is off."));
  }
  if (st !== "tube") ["bsTubeOD", "bsTubeF", "bsTubeAng", "bsTubeR", "bsTubeFlat", "bsTube2"].forEach(id => un(id, "Only used by the prerunner tube."));
  if (st !== "plate") { ["bsPlAng", "bsPlL", "bsPlT", "bsWinch", "bsLip"].forEach(id => un(id, "Only used by the plate."));
    if (!bw) ["bsWa", "bsWb", "bsWd", "bsWEx", "bsWEy", "bsWEz"].forEach(id => un(id, st === "body" && !BP_REAR ? "The winch mount is off." : "Only used by the plate.")); }
  else if (!P.bsWinch || +P.bsPlAng !== 0) ["bsWa", "bsWb", "bsWd", "bsWEx", "bsWEy", "bsWEz"].forEach(id => un(id, +P.bsPlAng !== 0 ? "The winch pattern is only cut in a level plate." : "The winch pattern is off."));
  if (st === "body") un("bsWing", "The body has its own wings (overall width).");
  if (!P.bsWing || st === "body") ["bsWingW", "bsWingS", "bsWingBoss", "bsWingD"].forEach(id => un(id, st === "body" ? "The body has its own wings (overall width)." : "The wings are off."));
  if (st !== "body") BF_KEYS.forEach(id => un(id, "Only used by the bumper body (Style → Full-width body)."));
  else {
    if (P.bfKickMode === "bevel") un("bfKickFrom", "A 45° bevel rises at the tips.");
    if (!P.bfWinch) BW_KEYS.forEach(id => { if (id !== "bfWinch") un(id, "The winch mount is off."); });
    if (P.bfBossSolid) un("bfBoss", "The solid mount block fills the whole width between the plates.");
    // v0.5.5: the license-plate recess
    if (!P.bfPlateOn) ["bfPlateScale", "bfPlateW", "bfPlateH", "bfPlateR", "bfPlateT", "bfPlateDepth", "bfPlateFit", "bfPlatePos", "bfPlateY", "bfPlateZ", "bfPlateHoles"].forEach(id => un(id, "The license-plate recess is off."));
    else { if (String(P.bfPlateScale) !== "custom") ["bfPlateW", "bfPlateH"].forEach(id => un(id, "A scale sizes the plate (Plate size → Custom to type it).")); if (P.bfPlatePos !== "offset") un("bfPlateY", "The plate is centred."); }
    if (!(+P.bfKick > 0)) ["bfKickFrom", "bfKickMode"].forEach(id => un(id, "No wing lift."));
    if (!P.bkOn) ["bkS", "bkP", "bkT", "bkHole", "bkH"].forEach(id => un(id, "The shackle tabs are off."));
    const g = P.bgKind;
    if (g === "none") ["bgOD", "bgH", "bgSpan", "bgSpanTop", "bgInner", "bgMid", "bgSide1", "bgSide2", "bgSideH", "bgLean", "bgR", "bgPin", "bgFix"].forEach(id => un(id, "No guard."));
    if (g !== "prerunner") un("bgSpanTop", "Only the prerunner frame narrows at the top.");
    if (g !== "ranch") ["bgInner", "bgMid"].forEach(id => un(id, "Only the grille guard has inner uprights and a middle bar."));
    if (g !== "bull") ["bgSide1", "bgSide2", "bgSideH"].forEach(id => un(id, "Only the bull bar has light loops."));
  }
  if (!(+P.bpLadderN > 0)) un("bpLadderP", "No ladder holes.");
  // v0.42.0: the bumper's angle
  { const A = baPlan(P), hand = A.way === "hand";
    if (!A.set && A.way === "tab") un("bpTiltBy", "Nothing to correct: the slope, the aim and the lift are 0.");
    if (A.way !== "tab") un("bpLift", "Only the taller tab raises the bumper.");
    if (hand) un("bpAim", "By hand: the points and the bores set it."); else ["bpRailYs", "bpBoreAng", "bpRailHBy"].forEach(id => un(id, "Only used by hand."));
    if (hand && A.pts && P.bpRailHBy !== "typed") un("bpRailH", "Auto: the arm grows to cover the rail points.");
    if (A.pts && hand) un("bpSlotY", "By hand: each rail point has its own height.");
    if (!baFineOk(P)) un("bpFine", "Only for a bumper held by B1 and B2."); }
  if (P.bpRailFix === "holes") { ["bpSlotL", "bpSlotW"].forEach(id => un(id, "Rail fixing: round holes.")); if (String(P.bpRailXs || "").trim()) ["bpRailN", "bpRailP"].forEach(id => un(id, "The hole positions are typed (Custom positions).")); }
  else ["bpRailN", "bpRailD", "bpRailP", "bpRailXs"].forEach(id => un(id, "Rail fixing: the slot."));
  return R;
}
// quick builds (generic names). v0.5.1: Measured bar stack (unchanged) + the body styles (bumper-body.js, BF_STYLES). Each starts
// from the style defaults (the UI resets every style key first), anchors the body on B1 + B2 and leaves B3 spare.
// v0.6.0: the Rear bumper tab lists the rear styles (bumper-rear.js, BR_STYLES) instead
const BS_QUICK = Object.assign({ measured: { label: "Measured bar stack", set: {} } },
  Object.fromEntries(Object.entries(typeof BP_REAR !== "undefined" && BP_REAR ? BR_STYLES : BF_STYLES).map(([k, v]) => [k, { label: v.label, set: Object.assign({ bpUse: ",,spare", bsStyle: "body", bsA: "1,2" }, v.set) }])));
// the v0.4.1–v0.4.3 quick builds, retired from the list in v0.5.1 (their styles stay: Style → Beam / Tube / Plate, Wings); the tests keep them
const BS_LEGACY_SETS = {
  comp: { label: "Comp beam + hoop", set: { bsStyle: "beam", bsA: "1,2", bsBeamD: 8, bsBeamH: 0, bsHoop: true, bsHoopOD: 5, bsHoopRise: 22.5, bsHoopS: 0, bsFair: true } },
  lowered: { label: "Lowered comp bumper", set: { bpT: 3.2, bpArmDir: "down", bpLadderN: 2, bpLadderP: 7, bpUse: ",,spare", bsStyle: "beam", bsA: "4,5", bsBeamD: 8, bsBeamH: 0, bsHoop: false, bsFair: true } },
  prerunner: { label: "Prerunner tube", set: { bsStyle: "tube", bsA: "1,2", bsTubeOD: 8, bsTubeF: 12, bsTubeAng: 30, bsTubeR: 6 } },
  winch: { label: "Winch plate", set: { bpUse: ",,spare", bsStyle: "plate", bsA: "1,2", bsPlAng: 0, bsPlL: 48, bsPlT: 3, bsWinch: true, bsLip: true } },
  wide: { label: "Wide wings (125)", set: { bsStyle: "beam", bsA: "1,2", bsBeamD: 8, bsBeamH: 0, bsWing: true, bsWingW: 125, bsWingS: 30 } }
};
