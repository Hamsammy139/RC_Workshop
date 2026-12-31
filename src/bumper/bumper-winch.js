/* ============================================================================
   src/bumper/bumper-winch.js: a winch mount in the full-width body (Next_Level_Roadmap_Spec.md §6, R4.1 to R4.3).
   Loaded in both bumper IIFEs after bumper-rear.js; only the front builds it. Pure.

   The winch stands in a pocket cut into the body from above: a floor flush with the body's bottom (so the part prints right way
   up without supports), a wall in front with the fairlead slot, and the body's own ends beside it. The pocket may run back
   between the mount bosses, but never into an anchor bore or a mount plate. The winch's size and bolts are the Plate span's keys
   (bsWEx / bsWEy / bsWEz, bsWa / bsWb / bsWd), the slot is the beam's (bsFairW / bsFairH). bfWinch false = the body as before.
   ========================================================================== */
const BW_DEFAULTS = { bfWinch: false, bfWinchT: 3, bfWinchX: 0, bfWinchZ: "" };
const BW_KEYS = Object.keys(BW_DEFAULTS);
const BW_CLR = 0.5, BW_WALL = 3, BW_SIDE = 1.6; // round the winch; in front of it; the least wall between the pocket and a mount plate
// across × front to back × height; [holes across, holes front to back] (the UI's lists; "" there = typed)
const BW_SIZES = [[65, 30, 26], [78, 27, 30], [65, 45, 36], [76, 30, 36]];
const BW_HOLES = [[41, 9, "41 × 9"], [25.4, 11.4, "25.4 × 11.4 (10 × 4.5 in at 1:10)"]];
const bwOn = P => !!P.bfWinch && P.bsStyle === "body" && !(typeof BP_REAR !== "undefined" && BP_REAR);
const bwHead = d => d >= 3 ? 5.5 : d >= 2.5 ? 4.5 : 3.8; // the screw head for a clearance hole

// where the winch stands in body B. need: the least x its pocket may start at, and why
function bwPlace(P, B, A, BM, L, boreR) {
  const S = bfSection(B, 0), Ex = Math.max(5, +P.bsWEx || 0), Ey = Math.max(5, +P.bsWEy || 0), Ez = Math.max(5, +P.bsWEz || 0), t = Math.max(1, +P.bfWinchT || 3);
  const half = Ex / 2 + BW_CLR, zf = S.zb + t, eng = +P.bbEngage || 8;
  // the pocket's front: BW_WALL behind the face, and as much square to the approach chamfer
  const k = S.cbz > 1e-9 ? S.cbx / S.cbz : 0, x1 = Math.min(S.xf - BW_WALL, S.cbz > t ? S.xf - S.cbx + t * k - BW_WALL * Math.hypot(1, k) : Infinity);
  let x0 = x1 - Ey - 2 * BW_CLR, need = -Infinity, why = "";
  const at = (x, w) => { if (x > need) { need = x; why = w; } };
  if (half > L / 2 - eng + 1e-9) [A.lo, A.hi].forEach(h => { if (h.y + boreR + BW_SIDE > zf) at(h.x + boreR + BW_SIDE, `B${h.i + 1}'s screw`); });
  if (half > L / 2 - BW_SIDE + 1e-9) { // no wall left beside it between the plates: it stands wholly in the body, which keeps a back wall
    at(B.xb + 2, "the body's back wall");
    const pm = bfPlateMaxX(BM.outline.pts, zf, zf + Ez); if (pm > -Infinity) at(pm + BW_CLR, "the mount plates"); }
  const short = Math.max(0, need - x0);
  if (x0 > B.xb && x0 < B.xb + BW_SIDE) x0 = B.xb - 0.01; // no sliver of a back wall
  return { S, Ex, Ey, Ez, t, half, zf, x0, x1, xm: x1 - BW_CLR - Ey / 2, short, why };
}
// the body's depth (bfD) that gives the winch its room, in 0.5 steps
function bwDepth(P, A, BM, L, boreR, pose) {
  for (let d = Math.ceil(+P.bfD * 2) / 2; d <= 80; d += 0.5) { const B = bfResolve(P, bfSpecEnd(Object.assign({}, P, { bfD: d })), pose).B; if (bwPlace(P, B, A, BM, L, boreR).short < 1e-9) return d; }
  return null;
}
function bwBuild(P, B, PO, BM, A, L, T, boreR, chk) {
  if (!bwOn(P)) return null;
  const { Solid } = csgK(), W = bwPlace(P, B, A, BM, L, boreR), S = W.S, r = Math.max(0.5, +P.bsWd / 2), a = +P.bsWa, b = +P.bsWb;
  const hx = W.xm + (+P.bfWinchX || 0), holes = [[-1, -1], [-1, 1], [1, -1], [1, 1]].filter(q => b > 0 || q[0] < 0).map(([i, j]) => [hx + i * b / 2, j * a / 2]);
  const lo = S.zb + S.cbz, hi = S.zt - S.ctz, sw = Math.max(1, +P.bsFairW), sh = Math.max(0.5, +P.bsFairH), auto = bfBlank(P.bfWinchZ);
  const zs = auto ? Math.max(lo + sh / 2, W.zf + sh / 2, Math.min(hi - sh / 2, W.zf + W.Ez / 2)) : +P.bfWinchZ;
  const top = Math.max(S.zt, PO.z1) + 1, x0b = Math.min(A.lo.x, A.hi.x) - BS_MARGIN, fx0 = Math.min(x0b, hx - b / 2 - r - 2);
  const pocket = Solid.box(W.x0, W.x1, -W.half, W.half, W.zf, top);
  const bolt = holes.map(([x, y]) => Solid.cylinder("z", [x, y, S.zb + W.t / 2], r, W.t + 2, 20));
  const slot = Solid.prism(shK().stadium2(sw, sh, 10).map(([u, v]) => [u, v + zs]), [], W.x1 - 1, S.xf + 1, "x");
  // checks
  if (W.short > 1e-9) { const d = bwDepth(P, A, BM, L, boreR, PO.pose); W.depth = d;
    chk("bad", `The winch (${fT(W.Ex)} × ${fT(W.Ey)}) runs into ${W.why}: ${d ? `make the body ${fT(d)} deep` : "use a smaller winch"}.`, "bfD"); }
  if (W.half + 2 > B.Wc / 2 + 1e-9) chk("bad", `The winch is ${fT(W.Ex)} across: make the centre ${fT(Math.ceil(2 * W.half + 4))} wide or more.`, "bfWc");
  if (P.bfGapOn) chk("bad", "The body-panel gap would cut the winch mount off the bosses: turn one of them off.", "bfGapOn");
  if (PO.pose === "top") chk("info", "Printed upside down, the winch mount's floor needs supports: lower the bumper so it prints right way up.", "bfWinch");
  if (W.t < 3 - 1e-9) chk("warn", `The winch mount's floor is ${fT(W.t)} thick: use 3 or more, it carries the pull.`, "bfWinchT");
  const hd = bwHead(2 * r) / 2, xs = holes.map(h => h[0]), hMax = Math.max(...xs), hMin = Math.min(...xs);
  if (hMax + r > W.x1 - 0.5 || hMin - r < W.xm - W.Ey / 2 - 1e-9 || a / 2 + r > W.half - 0.5) chk("bad", `The winch holes (${fT(a)} × ${fT(b)}) don't fit under a ${fT(W.Ex)} × ${fT(W.Ey)} winch here.`, "bsWa");
  else if (hMax + hd > S.xf - S.cbx + 1e-9) chk("warn", "A winch screw's head lands on the approach chamfer: move the holes back, or use a smaller chamfer.", "bfWinchX");
  if (b > 0 && b < 2 * r + 1.6) chk("warn", `The winch holes are ${fT(b)} apart front to back: under 1.6 mm between them.`, "bsWb");
  if (zs - sh / 2 < Math.max(lo, W.zf) - 1e-6 || zs + sh / 2 > hi + 1e-6) chk("bad", "The fairlead slot runs off the flat of the face: use Auto, or a lower slot.", "bfWinchZ");
  if (sw / 2 > W.half) chk("bad", "The fairlead slot is wider than the winch's pocket.", "bsFairW");
  const over = W.zf + W.Ez - S.zt, back = x0b - (W.x0 + BW_CLR);
  if (back > 0.5) chk("info", `The winch reaches ${f2(back)} behind the mounts: check it clears the steering servo.`, "bsWEy");
  const E = { x0: W.xm - W.Ey / 2, x1: W.xm + W.Ey / 2, y0: -W.Ex / 2, y1: W.Ex / 2, z0: W.zf, z1: W.zf + W.Ez };
  return Object.assign(W, { pocket, bolt, slot, cutters: [pocket, slot].concat(bolt), slab: Solid.box(fx0, B.xb + 1.5, -L / 2, L / 2, S.zb, W.zf), holes, zs, auto, sw, sh, over, back, E, r,
    hits: h => W.half > L / 2 - (+P.bbEngage || 8) - 1 && h.x + boreR + 0.8 > W.x0 && h.x - boreR - 0.8 < W.x1 && h.y + boreR + 0.8 > W.zf, // a spare hole's bore that would open into the pocket
    info: { size: [W.Ex, W.Ey, W.Ez], floor: W.zf, floorT: W.t, holes: [a, b, 2 * r], n: holes.length, slot: [sw, sh], slotZ: zs, auto, over, back, sides: L / 2 - W.half, x0: W.x0, x1: W.x1, depth: W.depth || null } });
}
// the mount screws' bores where they cross the winch's floor
const bwBores = (bored, through, L, depth, r) => bored.flatMap(h => (through ? [[0, L + 2]] : [-1, 1].map(s => [s * (L / 2 - depth / 2 + 0.5), depth + 1])).map(([y, len]) => csgK().Solid.cylinder("y", [h.x, y, h.y], r, len, 28)));
// does a mesh (world triangles) reach into the box? Each triangle is clipped by the box's six sides
function bwTouches(pos, E) {
  const lim = [[0, 1, E.x0], [0, -1, -E.x1], [1, 1, E.y0], [1, -1, -E.y1], [2, 1, E.z0], [2, -1, -E.z1]];
  for (let i = 0; i < pos.length; i += 9) {
    let p = [0, 3, 6].map(k => [pos[i + k], pos[i + k + 1], pos[i + k + 2]]);
    for (const [a, s, d] of lim) { const q = []; p.forEach((v, k) => { const w = p[(k + 1) % p.length], dv = s * v[a] - d, dw = s * w[a] - d; if (dv > 0) q.push(v); if (dv > 0 !== dw > 0) { const t = dv / (dv - dw); q.push(v.map((c, j) => c + t * (w[j] - c))); } }); p = q; if (!p.length) break; }
    if (p.length) return true; }
  return false;
}
// what else is cut into the body round the pocket, and what else stands where the winch goes
function bwChecks(W, B, G, PL, bars, tabs, chk) {
  const E = W.E;
  (bars || []).forEach(b => { const rr = b.h.od / 2; if (b.h.x + rr > E.x0 && b.h.x - rr < E.x1 && b.h.y + rr > E.z0 && b.h.y - rr < E.z1) chk("bad", `The winch hits bar B${b.h.i + 1}: set its hole to Spare.`, "bpUse"); });
  if (G && G.pieces.some(p => bwTouches(p.world, { x0: E.x0, x1: E.x1, y0: E.y0, y1: E.y1, z0: Math.max(E.z0, W.S.zt + 0.05), z1: E.z1 }))) chk("bad", "The guard's tubes run through the winch: raise the guard or its middle bar, lean it less, or use a smaller winch.", "bgH");
  if (G) { const bad = G.legs.filter(l => Math.abs(l.y) < W.half + G.r + BF_GAP + 1 && l.foot[0] - G.r < W.x1 + 1.5);
    if (bad.length) chk("bad", `The guard's leg${bad.length > 1 ? "s" : ""} at ${bad.map(l => fT(l.y)).join(" and ")} land${bad.length > 1 ? "" : "s"} on the winch: keep the legs ${fT(Math.ceil(2 * (W.half + G.r + BF_GAP + 1)))} or more apart.`, Math.abs(bad[0].y) * 2 < G.span - 1e-6 ? "bgInner" : "bgSpan"); }
  if (PL) { const left = W.S.xf - W.x1 - PL.depth - (PL.holes.length ? 2 : 0);
    if (Math.abs(PL.y) < (PL.Wp + W.sw) / 2 + 1 && Math.abs(PL.z - W.zs) < (PL.Hp + W.sh) / 2 + 1) chk("bad", "The license-plate recess runs into the fairlead slot: move the plate to one side (Position: Offset).", "bfPlatePos");
    if (Math.abs(PL.y) < PL.Wp / 2 + W.half && left < 1.2) chk("warn", `The plate recess${PL.holes.length ? " and its holes leave" : " leaves"} ${f2(Math.max(0, left))} mm in front of the winch: use a shallower recess${PL.holes.length ? " or no holes" : ""}.`, "bfPlateDepth"); }
  if (tabs) tabs.forEach(t => { if (t[0] < W.half + 0.4 && t[1] > -W.half - 0.4 && W.S.xf - Math.max(W.S.ctx, W.S.cbx) - 1 < W.x1 - 1e-6) chk("warn", `The shackle tab at ${fT((t[0] + t[1]) / 2)} reaches into the winch's pocket: move the tabs out.`, "bkS"); });
}
